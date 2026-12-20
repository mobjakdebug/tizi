import type { EncryptedWirePayload, WrappedRoomKeyEnvelope } from '../shared/types.js';
import { decryptRoomEvent, type DecryptedEventResult } from './e2ee.js';

export function makeRoomKeyPrimary(
  roomId: string,
  sessionId: string,
  ratchetIndex: number
): string {
  return `${roomId}:${sessionId}:${ratchetIndex}`;
}

export function makeRoomKeyFallback(roomId: string, sessionId: string): string {
  return `${roomId}:${sessionId}`;
}

export function makeRoomKeySenderSlot(
  roomId: string,
  sessionId: string,
  ratchetIndex: number,
  senderUserId: string
): string {
  return `${roomId}:${sessionId}:${ratchetIndex}:sender:${senderUserId}`;
}

function shortSecretHash(secret: string): string {
  // Non-cryptographic deterministic tag strictly for local map deduplication
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < secret.length; i++) {
    const ch = secret.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function makeWrappedEnvelopeKey(
  env: Pick<
    WrappedRoomKeyEnvelope,
    | 'roomId'
    | 'sessionId'
    | 'ratchetIndex'
    | 'senderUserId'
    | 'recipientUserId'
    | 'recipientDeviceId'
  >
): string {
  return `${env.roomId}:${env.sessionId}:${env.ratchetIndex}:${env.senderUserId}:${env.recipientUserId}:${env.recipientDeviceId}`;
}

export function makeWrappedEnvelopeDedupTag(env: WrappedRoomKeyEnvelope): string {
  return `${makeWrappedEnvelopeKey(env)}:${env.wrappedKeyCiphertext.slice(0, 24)}:${env.wrappedKeyCiphertext.length}`;
}

/**
 * Records a room secret in the flat Record<string, string> vault map WITHOUT
 * discarding previously known secrets from other senders or earlier devices.
 * Prevents split-brain room key collisions from permanently triggering
 * "[Decryption Error: HMAC-SHA-512 verification failed]".
 */
export function recordRoomSecretInMap(
  map: Record<string, string>,
  params: {
    roomId: string;
    sessionId: string;
    ratchetIndex: number;
    senderUserId?: string;
    secret: string;
    setAsPrimary?: boolean;
  }
): boolean {
  const { roomId, sessionId, ratchetIndex, senderUserId, secret, setAsPrimary } = params;
  if (!secret || !roomId) return false;

  const primaryKey = makeRoomKeyPrimary(roomId, sessionId, ratchetIndex);
  const fallbackKey = makeRoomKeyFallback(roomId, sessionId);
  const candidateKey = `${primaryKey}:c:${shortSecretHash(secret)}`;
  let changed = false;

  if (map[candidateKey] !== secret) {
    map[candidateKey] = secret;
    changed = true;
  }

  if (senderUserId) {
    const senderSlot = makeRoomKeySenderSlot(roomId, sessionId, ratchetIndex, senderUserId);
    if (map[senderSlot] !== secret) {
      map[senderSlot] = secret;
      changed = true;
    }
  }

  if (setAsPrimary || !map[primaryKey]) {
    if (map[primaryKey] !== secret) {
      map[primaryKey] = secret;
      changed = true;
    }
  }

  // Only seed legacy fallbackKey if empty so ratchet rotations never overwrite older keys
  if (!map[fallbackKey]) {
    map[fallbackKey] = secret;
    changed = true;
  }

  return changed;
}

/**
 * Returns deduplicated candidate room secrets ordered from most specific to least specific:
 * 1. Exact sender slot for (roomId, sessionId, ratchetIndex, senderId)
 * 2. Exact primary slot for (roomId, sessionId, ratchetIndex)
 * 3. All other recorded candidates for (roomId, sessionId, ratchetIndex) (handles split-brain & rotation)
 * 4. Legacy fallback slot (roomId, sessionId) only as a last resort
 */
export function getCandidateRoomSecrets(
  map: Record<string, string>,
  roomId: string,
  sessionId: string,
  ratchetIndex: number,
  senderId?: string
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (val?: string) => {
    if (val && !seen.has(val)) {
      seen.add(val);
      out.push(val);
    }
  };

  const primaryKey = makeRoomKeyPrimary(roomId, sessionId, ratchetIndex);
  const candidatePrefix = `${primaryKey}:c:`;
  const senderPrefix = `${primaryKey}:sender:`;

  if (senderId) {
    push(map[makeRoomKeySenderSlot(roomId, sessionId, ratchetIndex, senderId)]);
  }
  push(map[primaryKey]);

  for (const [k, v] of Object.entries(map)) {
    if (k.startsWith(candidatePrefix) || k.startsWith(senderPrefix)) {
      push(v);
    }
  }

  push(map[makeRoomKeyFallback(roomId, sessionId)]);
  return out;
}

export async function decryptRoomEventWithCandidates(params: {
  payload: EncryptedWirePayload;
  roomId: string;
  senderId: string;
  candidateSecrets: string[];
  expectedSenderDsaPublicKeyB64?: string;
}): Promise<DecryptedEventResult> {
  const { payload, roomId, senderId, candidateSecrets, expectedSenderDsaPublicKeyB64 } = params;

  if (payload.algorithm !== 'tizi.pq.hybrid.v2' || candidateSecrets.length === 0) {
    return decryptRoomEvent({
      payload,
      roomId,
      senderId,
      roomSecret: candidateSecrets[0],
      expectedSenderDsaPublicKeyB64,
    });
  }

  let lastResult: DecryptedEventResult | null = null;
  for (const secret of candidateSecrets) {
    const res = await decryptRoomEvent({
      payload,
      roomId,
      senderId,
      roomSecret: secret,
      expectedSenderDsaPublicKeyB64,
    });
    if (res.verified) {
      return res;
    }
    lastResult = res;
  }

  return (
    lastResult || {
      plaintext: '[Encrypted with ML-KEM-1024 · Waiting for room key]',
      verified: false,
      pqVerified: false,
      sessionId: payload.sessionId,
      ratchetIndex: payload.ratchetIndex,
    }
  );
}
