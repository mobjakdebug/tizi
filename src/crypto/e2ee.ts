import type { EncryptedWirePayload, SasEmojiItem } from '../shared/types.js';

const webcrypto = globalThis.crypto;

export interface DecryptedEventResult {
  plaintext: string;
  verified: boolean;
  sessionId: string;
  ratchetIndex: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBuffer = await webcrypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(hashBuffer));
}

export function formatKeyFingerprint(rawHex: string): string {
  const clean = rawHex.replace(/[^a-fA-F0-9]/g, '').toUpperCase().padEnd(32, '0').slice(0, 32);
  const blocks: string[] = [];
  for (let i = 0; i < 32; i += 4) {
    blocks.push(clean.slice(i, i + 4));
  }
  return blocks.join(' ');
}

export async function rotateMegolmSessionId(
  roomId: string,
  ratchetIndex: number,
  seed: string
): Promise<string> {
  const digest = await sha256Hex(`megolm-session:${roomId}:${seed}:${ratchetIndex}`);
  return `megolm_${digest.slice(0, 14)}`;
}

export async function deriveMegolmRoomKey(
  roomId: string,
  sessionId: string,
  ratchetIndex: number
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await webcrypto.subtle.importKey(
    'raw',
    encoder.encode(`tizi-megolm-key:${roomId}:${sessionId}:${ratchetIndex}`),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return webcrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`tizi-megolm-salt:${roomId}:${ratchetIndex}`),
      iterations: 1000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptRoomEvent(params: {
  plaintext: string;
  roomId: string;
  senderId: string;
  sessionId: string;
  ratchetIndex: number;
  senderDeviceId: string;
  senderKeyFingerprint: string;
}): Promise<EncryptedWirePayload> {
  const {
    plaintext,
    roomId,
    senderId,
    sessionId,
    ratchetIndex,
    senderDeviceId,
    senderKeyFingerprint,
  } = params;
  const encoder = new TextEncoder();
  const aesKey = await deriveMegolmRoomKey(roomId, sessionId, ratchetIndex);

  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aad = `${roomId}|${senderId}|${sessionId}|${ratchetIndex}`;

  const ciphertextBuf = await webcrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(aad),
      tagLength: 128,
    },
    aesKey,
    encoder.encode(plaintext)
  );

  const ciphertext = bytesToBase64(new Uint8Array(ciphertextBuf));
  const ivBase64 = bytesToBase64(iv);
  const mac = (await sha256Hex(`${ciphertext}|${ivBase64}|${aad}`)).slice(0, 32);

  return {
    algorithm: 'm.megolm.v1.aes-sha2',
    sessionId,
    ratchetIndex,
    senderDeviceId,
    senderKeyFingerprint,
    iv: ivBase64,
    ciphertext,
    aad,
    mac,
  };
}

export async function decryptRoomEvent(params: {
  payload: EncryptedWirePayload;
  roomId: string;
  senderId: string;
}): Promise<DecryptedEventResult> {
  const { payload, roomId, senderId } = params;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  try {
    const expectedAad = `${roomId}|${senderId}|${payload.sessionId}|${payload.ratchetIndex}`;
    const expectedMac = (
      await sha256Hex(`${payload.ciphertext}|${payload.iv}|${expectedAad}`)
    ).slice(0, 32);

    if (payload.aad !== expectedAad || payload.mac !== expectedMac) {
      return {
        plaintext: '[Decryption Error: AAD or MAC mismatch]',
        verified: false,
        sessionId: payload.sessionId,
        ratchetIndex: payload.ratchetIndex,
      };
    }

    const aesKey = await deriveMegolmRoomKey(roomId, payload.sessionId, payload.ratchetIndex);
    const ivBytes = base64ToBytes(payload.iv);
    const cipherBytes = base64ToBytes(payload.ciphertext);

    const decryptedBuf = await webcrypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes,
        additionalData: encoder.encode(expectedAad),
        tagLength: 128,
      },
      aesKey,
      cipherBytes
    );

    return {
      plaintext: decoder.decode(decryptedBuf),
      verified: true,
      sessionId: payload.sessionId,
      ratchetIndex: payload.ratchetIndex,
    };
  } catch {
    return {
      plaintext: '[Decryption Error: Invalid AES-256-GCM authentication tag]',
      verified: false,
      sessionId: payload.sessionId,
      ratchetIndex: payload.ratchetIndex,
    };
  }
}

const SAS_EMOJI_TABLE: Array<{ emoji: string; name: string }> = [
  { emoji: '🐶', name: 'Dog' },
  { emoji: '🐱', name: 'Cat' },
  { emoji: '🦁', name: 'Lion' },
  { emoji: '🐎', name: 'Horse' },
  { emoji: '🦄', name: 'Unicorn' },
  { emoji: '🐷', name: 'Pig' },
  { emoji: '🐘', name: 'Elephant' },
  { emoji: '🐰', name: 'Rabbit' },
  { emoji: '🐼', name: 'Panda' },
  { emoji: '🐓', name: 'Rooster' },
  { emoji: '🐧', name: 'Penguin' },
  { emoji: '🐢', name: 'Turtle' },
  { emoji: '🐟', name: 'Fish' },
  { emoji: '🐙', name: 'Octopus' },
  { emoji: '🦋', name: 'Butterfly' },
  { emoji: '🌷', name: 'Flower' },
  { emoji: '🌳', name: 'Tree' },
  { emoji: '🌵', name: 'Cactus' },
  { emoji: '🍄', name: 'Mushroom' },
  { emoji: '🌐', name: 'Globe' },
  { emoji: '🌙', name: 'Moon' },
  { emoji: '☁️', name: 'Cloud' },
  { emoji: '🔥', name: 'Fire' },
  { emoji: '🍌', name: 'Banana' },
  { emoji: '🍎', name: 'Apple' },
  { emoji: '🍓', name: 'Strawberry' },
  { emoji: '🌽', name: 'Corn' },
  { emoji: '🍕', name: 'Pizza' },
  { emoji: '🎂', name: 'Cake' },
  { emoji: '🍬', name: 'Candy' },
  { emoji: '🚀', name: 'Rocket' },
  { emoji: '✈️', name: 'Aeroplane' },
  { emoji: '🚂', name: 'Train' },
  { emoji: '⚓', name: 'Anchor' },
  { emoji: '🎸', name: 'Guitar' },
  { emoji: '🎺', name: 'Trumpet' },
  { emoji: '🔔', name: 'Bell' },
  { emoji: '🔑', name: 'Key' },
  { emoji: '🔒', name: 'Lock' },
  { emoji: '🛡️', name: 'Shield' },
  { emoji: '💎', name: 'Gem' },
  { emoji: '⚡', name: 'Lightning' },
  { emoji: '🧲', name: 'Magnet' },
  { emoji: '🧭', name: 'Compass' },
  { emoji: '🔭', name: 'Telescope' },
  { emoji: '🧬', name: 'DNA' },
  { emoji: '🔮', name: 'Crystal' },
  { emoji: '🏆', name: 'Trophy' },
];

export async function computeSasEmojis(
  fingerprintA: string,
  fingerprintB: string
): Promise<SasEmojiItem[]> {
  const sorted = [fingerprintA.trim(), fingerprintB.trim()].sort().join('::');
  const hex = await sha256Hex(`matrix-sas-v1:${sorted}`);
  const result: SasEmojiItem[] = [];
  for (let i = 0; i < 7; i += 1) {
    const byteVal = parseInt(hex.slice(i * 4, i * 4 + 4), 16);
    const idx = byteVal % SAS_EMOJI_TABLE.length;
    const item = SAS_EMOJI_TABLE[idx];
    result.push({
      emoji: item.emoji,
      name: item.name,
      code: idx,
    });
  }
  return result;
}

export function parseSlashCommand(
  rawInput: string
): {
  command: 'ratchet' | 'verify' | 'shrug' | 'tableflip' | 'unflip' | 'me' | 'notice' | 'topic';
  arg: string;
} | null {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('/')) return null;

  if (trimmed === '/ratchet' || trimmed === '/rotate') {
    return { command: 'ratchet', arg: '' };
  }
  if (trimmed.startsWith('/verify')) {
    return { command: 'verify', arg: trimmed.slice(7).trim() };
  }
  if (trimmed.startsWith('/shrug')) {
    const rest = trimmed.slice(6).trim();
    return { command: 'shrug', arg: rest ? `${rest} ¯\\_(ツ)_/¯` : '¯\\_(ツ)_/¯' };
  }
  if (trimmed.startsWith('/tableflip')) {
    const rest = trimmed.slice(10).trim();
    return { command: 'tableflip', arg: rest ? `${rest} (╯°□°）╯︵ ┻━┻` : '(╯°□°）╯︵ ┻━┻' };
  }
  if (trimmed.startsWith('/unflip')) {
    const rest = trimmed.slice(7).trim();
    return { command: 'unflip', arg: rest ? `${rest} ┬─┬ ノ( ゜-゜ノ)` : '┬─┬ ノ( ゜-゜ノ)' };
  }
  if (trimmed.startsWith('/me ')) {
    return { command: 'me', arg: trimmed.slice(4).trim() };
  }
  if (trimmed.startsWith('/notice ')) {
    return { command: 'notice', arg: trimmed.slice(8).trim() };
  }
  if (trimmed.startsWith('/topic ')) {
    return { command: 'topic', arg: trimmed.slice(7).trim() };
  }
  return null;
}

export async function generateDeviceEcdhKeyBundle(
  deviceId: string
): Promise<{
  deviceId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  fingerprint: string;
  createdAt: number;
}> {
  const keyPair = await webcrypto.subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    ['deriveKey', 'deriveBits']
  );

  const publicKeyJwk = await webcrypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await webcrypto.subtle.exportKey('jwk', keyPair.privateKey);
  const canonicalPub = `${publicKeyJwk.crv}|${publicKeyJwk.x}|${publicKeyJwk.y}`;
  const rawFp = await sha256Hex(`ecdh-p256:${deviceId}:${canonicalPub}`);

  return {
    deviceId,
    publicKeyJwk,
    privateKeyJwk,
    fingerprint: formatKeyFingerprint(rawFp),
    createdAt: Date.now(),
  };
}

export async function deriveEcdhSharedAesKey(
  localPrivateKeyJwk: JsonWebKey,
  remotePublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const privateKey = await webcrypto.subtle.importKey(
    'jwk',
    localPrivateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey', 'deriveBits']
  );

  const publicKey = await webcrypto.subtle.importKey(
    'jwk',
    remotePublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  return webcrypto.subtle.deriveKey(
    {
      name: 'ECDH',
      public: publicKey,
    },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapRoomKeyForRecipient(params: {
  roomId: string;
  sessionId: string;
  ratchetIndex: number;
  roomKeySecret: string;
  senderUserId: string;
  senderDeviceId: string;
  senderPrivateKeyJwk: JsonWebKey;
  senderPublicKeyJwk: JsonWebKey;
  recipientUserId: string;
  recipientDeviceId: string;
  recipientPublicKeyJwk: JsonWebKey;
}): Promise<{
  roomId: string;
  sessionId: string;
  ratchetIndex: number;
  senderUserId: string;
  senderDeviceId: string;
  senderPublicKeyJwk: JsonWebKey;
  recipientUserId: string;
  recipientDeviceId: string;
  iv: string;
  wrappedKeyCiphertext: string;
  mac: string;
  timestamp: number;
}> {
  const sharedAesKey = await deriveEcdhSharedAesKey(
    params.senderPrivateKeyJwk,
    params.recipientPublicKeyJwk
  );
  const encoder = new TextEncoder();
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aad = `${params.roomId}|${params.sessionId}|${params.ratchetIndex}|${params.senderDeviceId}|${params.recipientDeviceId}`;

  const cipherBuf = await webcrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: encoder.encode(aad),
      tagLength: 128,
    },
    sharedAesKey,
    encoder.encode(params.roomKeySecret)
  );

  const wrappedKeyCiphertext = bytesToBase64(new Uint8Array(cipherBuf));
  const ivBase64 = bytesToBase64(iv);
  const mac = (await sha256Hex(`${wrappedKeyCiphertext}|${ivBase64}|${aad}`)).slice(0, 32);

  return {
    roomId: params.roomId,
    sessionId: params.sessionId,
    ratchetIndex: params.ratchetIndex,
    senderUserId: params.senderUserId,
    senderDeviceId: params.senderDeviceId,
    senderPublicKeyJwk: params.senderPublicKeyJwk,
    recipientUserId: params.recipientUserId,
    recipientDeviceId: params.recipientDeviceId,
    iv: ivBase64,
    wrappedKeyCiphertext,
    mac,
    timestamp: Date.now(),
  };
}

export async function unwrapRoomKeyFromSender(params: {
  envelope: {
    roomId: string;
    sessionId: string;
    ratchetIndex: number;
    senderDeviceId: string;
    senderPublicKeyJwk: JsonWebKey;
    recipientDeviceId: string;
    iv: string;
    wrappedKeyCiphertext: string;
    mac: string;
  };
  recipientPrivateKeyJwk: JsonWebKey;
}): Promise<{ ok: boolean; roomKeySecret: string }> {
  try {
    const { envelope, recipientPrivateKeyJwk } = params;
    const aad = `${envelope.roomId}|${envelope.sessionId}|${envelope.ratchetIndex}|${envelope.senderDeviceId}|${envelope.recipientDeviceId}`;
    const expectedMac = (
      await sha256Hex(`${envelope.wrappedKeyCiphertext}|${envelope.iv}|${aad}`)
    ).slice(0, 32);

    if (expectedMac !== envelope.mac) {
      return { ok: false, roomKeySecret: '' };
    }

    const sharedAesKey = await deriveEcdhSharedAesKey(
      recipientPrivateKeyJwk,
      envelope.senderPublicKeyJwk
    );
    const decryptedBuf = await webcrypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: base64ToBytes(envelope.iv),
        additionalData: new TextEncoder().encode(aad),
        tagLength: 128,
      },
      sharedAesKey,
      base64ToBytes(envelope.wrappedKeyCiphertext)
    );

    return {
      ok: true,
      roomKeySecret: new TextDecoder().decode(decryptedBuf),
    };
  } catch {
    return { ok: false, roomKeySecret: '' };
  }
}
