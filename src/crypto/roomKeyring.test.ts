import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptRoomEvent,
  encryptRoomEvent,
  generateDeviceEcdhKeyBundle,
  generateRandomRoomSecret,
} from './e2ee.js';
import {
  decryptRoomEventWithCandidates,
  getCandidateRoomSecrets,
  makeWrappedEnvelopeKey,
  recordRoomSecretInMap,
} from './roomKeyring.js';

test('split-brain room secrets: old single-slot lookup hits HMAC error, keyring cleanly decrypts both peers', async () => {
  const aliceBundle = await generateDeviceEcdhKeyBundle('ALICE_DEV');
  const bobBundle = await generateDeviceEcdhKeyBundle('BOB_DEV');

  const roomId = 'room_split_brain';
  const sessionId = 'megolm_shared';
  const ratchetIndex = 1;

  // Alice and Bob concurrently generate DIFFERENT random room secrets before syncing
  const aliceSecret = generateRandomRoomSecret();
  const bobSecret = generateRandomRoomSecret();
  assert.notEqual(aliceSecret, bobSecret);

  const aliceWire = await encryptRoomEvent({
    plaintext: 'hello from alice',
    roomId,
    senderId: 'u_alice',
    sessionId,
    ratchetIndex,
    senderDeviceId: aliceBundle.deviceId,
    senderKeyFingerprint: aliceBundle.fingerprint,
    roomSecret: aliceSecret,
    senderDsaSecretKeyB64: aliceBundle.pqDsaSecretKeyB64,
    senderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });

  const bobWire = await encryptRoomEvent({
    plaintext: 'hello from bob',
    roomId,
    senderId: 'u_bob',
    sessionId,
    ratchetIndex,
    senderDeviceId: bobBundle.deviceId,
    senderKeyFingerprint: bobBundle.fingerprint,
    roomSecret: bobSecret,
    senderDsaSecretKeyB64: bobBundle.pqDsaSecretKeyB64,
    senderDsaPublicKeyB64: bobBundle.pqDsaPublicKeyB64,
  });

  // Prove the exact failure mode the user asked about:
  // using Bob's secret to decrypt Alice's ciphertext returns HMAC-SHA-512 verification failed.
  const brokenSingleSlot = await decryptRoomEvent({
    payload: aliceWire,
    roomId,
    senderId: 'u_alice',
    roomSecret: bobSecret,
    expectedSenderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });
  assert.equal(brokenSingleSlot.verified, false);
  assert.equal(
    brokenSingleSlot.plaintext,
    '[Decryption Error: HMAC-SHA-512 verification failed]'
  );

  // Now Bob uses the split-brain-safe keyring and receives Alice's wrapped secret AFTER his own
  const bobKeyring: Record<string, string> = {};
  recordRoomSecretInMap(bobKeyring, {
    roomId,
    sessionId,
    ratchetIndex,
    senderUserId: 'u_bob',
    secret: bobSecret,
    setAsPrimary: true,
  });
  recordRoomSecretInMap(bobKeyring, {
    roomId,
    sessionId,
    ratchetIndex,
    senderUserId: 'u_alice',
    secret: aliceSecret,
  });

  const decAlice = await decryptRoomEventWithCandidates({
    payload: aliceWire,
    roomId,
    senderId: 'u_alice',
    candidateSecrets: getCandidateRoomSecrets(bobKeyring, roomId, sessionId, ratchetIndex, 'u_alice'),
    expectedSenderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });
  assert.equal(decAlice.verified, true);
  assert.equal(decAlice.pqVerified, true);
  assert.equal(decAlice.plaintext, 'hello from alice');

  const decBob = await decryptRoomEventWithCandidates({
    payload: bobWire,
    roomId,
    senderId: 'u_bob',
    candidateSecrets: getCandidateRoomSecrets(bobKeyring, roomId, sessionId, ratchetIndex, 'u_bob'),
    expectedSenderDsaPublicKeyB64: bobBundle.pqDsaPublicKeyB64,
  });
  assert.equal(decBob.verified, true);
  assert.equal(decBob.pqVerified, true);
  assert.equal(decBob.plaintext, 'hello from bob');
});

test('keyring preserves ratchet history and still rejects genuinely tampered ciphertext', async () => {
  const aliceBundle = await generateDeviceEcdhKeyBundle('ALICE_DEV');
  const roomId = 'room_ratchet';
  const sessionId = 'megolm_s1';

  const secretGen1 = generateRandomRoomSecret();
  const secretGen2 = generateRandomRoomSecret();

  const wireGen1 = await encryptRoomEvent({
    plaintext: 'message gen 1',
    roomId,
    senderId: 'u_alice',
    sessionId,
    ratchetIndex: 1,
    senderDeviceId: aliceBundle.deviceId,
    senderKeyFingerprint: aliceBundle.fingerprint,
    roomSecret: secretGen1,
    senderDsaSecretKeyB64: aliceBundle.pqDsaSecretKeyB64,
    senderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });

  const keyring: Record<string, string> = {};
  recordRoomSecretInMap(keyring, {
    roomId,
    sessionId,
    ratchetIndex: 1,
    senderUserId: 'u_alice',
    secret: secretGen1,
    setAsPrimary: true,
  });
  recordRoomSecretInMap(keyring, {
    roomId,
    sessionId,
    ratchetIndex: 2,
    senderUserId: 'u_alice',
    secret: secretGen2,
    setAsPrimary: true,
  });

  // Fallback slot MUST remain secretGen1 instead of being clobbered by secretGen2
  assert.equal(keyring[`${roomId}:${sessionId}`], secretGen1);

  const decGen1 = await decryptRoomEventWithCandidates({
    payload: wireGen1,
    roomId,
    senderId: 'u_alice',
    candidateSecrets: getCandidateRoomSecrets(keyring, roomId, sessionId, 1, 'u_alice'),
    expectedSenderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });
  assert.equal(decGen1.verified, true);
  assert.equal(decGen1.plaintext, 'message gen 1');

  // Tampered MAC must STILL fail with HMAC-SHA-512 verification failed
  const tampered = { ...wireGen1, mac: wireGen1.mac.slice(0, -2) + (wireGen1.mac.endsWith('AA') ? 'BB' : 'AA') };
  const decTampered = await decryptRoomEventWithCandidates({
    payload: tampered,
    roomId,
    senderId: 'u_alice',
    candidateSecrets: getCandidateRoomSecrets(keyring, roomId, sessionId, 1, 'u_alice'),
    expectedSenderDsaPublicKeyB64: aliceBundle.pqDsaPublicKeyB64,
  });
  assert.equal(decTampered.verified, false);
  assert.equal(decTampered.plaintext, '[Decryption Error: HMAC-SHA-512 verification failed]');
});

test('wrapped envelope dedup key distinguishes different senders for same recipient', () => {
  const fromAlice = makeWrappedEnvelopeKey({
    roomId: 'r1',
    sessionId: 's1',
    ratchetIndex: 1,
    senderUserId: 'u_alice',
    recipientUserId: 'u_carol',
    recipientDeviceId: 'DEV_C',
  });
  const fromBob = makeWrappedEnvelopeKey({
    roomId: 'r1',
    sessionId: 's1',
    ratchetIndex: 1,
    senderUserId: 'u_bob',
    recipientUserId: 'u_carol',
    recipientDeviceId: 'DEV_C',
  });
  assert.notEqual(fromAlice, fromBob);
});
