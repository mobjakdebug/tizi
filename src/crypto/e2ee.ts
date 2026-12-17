import { ml_kem1024_p384 } from '@noble/post-quantum/hybrid.js';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import type {
  DeviceEcdhKeyBundle,
  EncryptedWirePayload,
  SasEmojiItem,
  WrappedRoomKeyEnvelope,
} from '../shared/types.js';

const webcrypto = globalThis.crypto;

export const PQ_SUITE_LABEL = 'ML-KEM-1024 + ECDH P-384 · ML-DSA-87 · AES-256-GCM · HKDF-SHA-512';

export interface DecryptedEventResult {
  plaintext: string;
  verified: boolean;
  pqVerified?: boolean;
  sessionId: string;
  ratchetIndex: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.byteLength));
    binary += String.fromCharCode(...Array.from(slice));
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

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength
  ) {
    return bytes.buffer;
  }
  return bytes.slice().buffer;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const hashBuffer = await webcrypto.subtle.digest('SHA-256', toArrayBuffer(encoded));
  return bytesToHex(new Uint8Array(hashBuffer));
}

export async function sha512Hex(input: string | Uint8Array): Promise<string> {
  const encoded = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const hashBuffer = await webcrypto.subtle.digest('SHA-512', toArrayBuffer(encoded));
  return bytesToHex(new Uint8Array(hashBuffer));
}

export function formatKeyFingerprint(rawHex: string): string {
  const clean = rawHex.replace(/[^a-fA-F0-9]/g, '').toUpperCase().padEnd(64, '0').slice(0, 64);
  const blocks: string[] = [];
  for (let i = 0; i < 64; i += 4) {
    blocks.push(clean.slice(i, i + 4));
  }
  return blocks.join(' ');
}

export function generateRandomRoomSecret(): string {
  const bytes = webcrypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64(bytes);
}

export async function rotateMegolmSessionId(
  roomId: string,
  ratchetIndex: number,
  seed: string
): Promise<string> {
  const digest = await sha512Hex(`tizi-pq-ratchet-v2:${roomId}:${seed}:${ratchetIndex}`);
  return `pq_ratchet_${digest.slice(0, 16)}`;
}

async function hkdfSha512Expand(params: {
  ikm: Uint8Array;
  salt: Uint8Array;
  info: string;
  lengthBytes: number;
}): Promise<Uint8Array> {
  const keyMaterial = await webcrypto.subtle.importKey(
    'raw',
    toArrayBuffer(params.ikm),
    { name: 'HKDF' },
    false,
    ['deriveBits']
  );
  const bits = await webcrypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-512',
      salt: toArrayBuffer(params.salt),
      info: toArrayBuffer(new TextEncoder().encode(params.info)),
    },
    keyMaterial,
    params.lengthBytes * 8
  );
  return new Uint8Array(bits);
}

async function derivePqMessageKeys(params: {
  roomSecret: string;
  roomId: string;
  senderId: string;
  sessionId: string;
  ratchetIndex: number;
  msgSaltB64: string;
}): Promise<{ aesKey: CryptoKey; hmacKey: CryptoKey }> {
  const encoder = new TextEncoder();
  const ikm = base64ToBytes(params.roomSecret);
  const saltBytes = concatBytes(
    base64ToBytes(params.msgSaltB64),
    encoder.encode(`|${params.roomId}|${params.sessionId}|${params.ratchetIndex}`)
  );
  const expanded = await hkdfSha512Expand({
    ikm,
    salt: saltBytes,
    info: `tizi.pq.hybrid.v2|${params.roomId}|${params.senderId}|${params.sessionId}|${params.ratchetIndex}`,
    lengthBytes: 96, // 32 bytes AES-256 + 64 bytes HMAC-SHA-512
  });

  const aesRaw = expanded.subarray(0, 32);
  const hmacRaw = expanded.subarray(32, 96);

  const aesKey = await webcrypto.subtle.importKey(
    'raw',
    toArrayBuffer(aesRaw),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  const hmacKey = await webcrypto.subtle.importKey(
    'raw',
    toArrayBuffer(hmacRaw),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign', 'verify']
  );

  return { aesKey, hmacKey };
}

export async function deriveMegolmRoomKey(
  roomId: string,
  sessionId: string,
  ratchetIndex: number
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await webcrypto.subtle.importKey(
    'raw',
    toArrayBuffer(encoder.encode(`tizi-megolm-key:${roomId}:${sessionId}:${ratchetIndex}`)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return webcrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(encoder.encode(`tizi-megolm-salt:${roomId}:${ratchetIndex}`)),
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
  roomSecret?: string;
  senderDsaSecretKeyB64?: string;
  senderDsaPublicKeyB64?: string;
}): Promise<EncryptedWirePayload> {
  const {
    plaintext,
    roomId,
    senderId,
    sessionId,
    ratchetIndex,
    senderDeviceId,
    senderKeyFingerprint,
    roomSecret,
    senderDsaSecretKeyB64,
    senderDsaPublicKeyB64,
  } = params;
  const encoder = new TextEncoder();

  // Preferred Post-Quantum Hybrid + HKDF-SHA-512 + AES-256-GCM + HMAC-SHA-512 + ML-DSA-87
  if (roomSecret) {
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const msgSalt = webcrypto.getRandomValues(new Uint8Array(16));
    const msgSaltB64 = bytesToBase64(msgSalt);
    const aad = `${roomId}|${senderId}|${sessionId}|${ratchetIndex}|${msgSaltB64}`;

    const { aesKey, hmacKey } = await derivePqMessageKeys({
      roomSecret,
      roomId,
      senderId,
      sessionId,
      ratchetIndex,
      msgSaltB64,
    });

    const ciphertextBuf = await webcrypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(encoder.encode(aad)),
        tagLength: 128,
      },
      aesKey,
      toArrayBuffer(encoder.encode(plaintext))
    );

    const ciphertext = bytesToBase64(new Uint8Array(ciphertextBuf));
    const ivBase64 = bytesToBase64(iv);
    const macInput = encoder.encode(`${ciphertext}|${ivBase64}|${aad}`);
    const macBuf = await webcrypto.subtle.sign('HMAC', hmacKey, toArrayBuffer(macInput));
    const mac = bytesToBase64(new Uint8Array(macBuf));

    let pqSignatureB64: string | undefined;
    if (senderDsaSecretKeyB64) {
      const sigMsg = encoder.encode(`tizi.pq.sig.v2|${aad}|${ivBase64}|${ciphertext}|${mac}`);
      const sigBytes = ml_dsa87.sign(sigMsg, base64ToBytes(senderDsaSecretKeyB64));
      pqSignatureB64 = bytesToBase64(sigBytes);
    }

    return {
      algorithm: 'tizi.pq.hybrid.v2',
      sessionId,
      ratchetIndex,
      senderDeviceId,
      senderKeyFingerprint,
      iv: ivBase64,
      ciphertext,
      aad,
      mac,
      msgSalt: msgSaltB64,
      pqSignatureB64,
      senderDsaPublicKeyB64: pqSignatureB64 ? senderDsaPublicKeyB64 : undefined,
      keyExchangeSuite: PQ_SUITE_LABEL,
    };
  }

  // Legacy fallback (compatibility with existing tests / non-PQ callers)
  const aesKey = await deriveMegolmRoomKey(roomId, sessionId, ratchetIndex);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aad = `${roomId}|${senderId}|${sessionId}|${ratchetIndex}`;

  const ciphertextBuf = await webcrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(encoder.encode(aad)),
      tagLength: 128,
    },
    aesKey,
    toArrayBuffer(encoder.encode(plaintext))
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
  roomSecret?: string;
  expectedSenderDsaPublicKeyB64?: string;
}): Promise<DecryptedEventResult> {
  const { payload, roomId, senderId, roomSecret, expectedSenderDsaPublicKeyB64 } = params;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  if (payload.algorithm === 'tizi.pq.hybrid.v2') {
    if (!roomSecret || !payload.msgSalt) {
      return {
        plaintext: '[Encrypted with ML-KEM-1024 · Waiting for room key]',
        verified: false,
        pqVerified: false,
        sessionId: payload.sessionId,
        ratchetIndex: payload.ratchetIndex,
      };
    }

    try {
      const expectedAad = `${roomId}|${senderId}|${payload.sessionId}|${payload.ratchetIndex}|${payload.msgSalt}`;
      if (payload.aad !== expectedAad) {
        return {
          plaintext: '[Decryption Error: Post-Quantum AAD mismatch]',
          verified: false,
          pqVerified: false,
          sessionId: payload.sessionId,
          ratchetIndex: payload.ratchetIndex,
        };
      }

      const { aesKey, hmacKey } = await derivePqMessageKeys({
        roomSecret,
        roomId,
        senderId,
        sessionId: payload.sessionId,
        ratchetIndex: payload.ratchetIndex,
        msgSaltB64: payload.msgSalt,
      });

      const macInput = encoder.encode(`${payload.ciphertext}|${payload.iv}|${expectedAad}`);
      const macOk = await webcrypto.subtle.verify(
        'HMAC',
        hmacKey,
        toArrayBuffer(base64ToBytes(payload.mac)),
        toArrayBuffer(macInput)
      );

      if (!macOk) {
        return {
          plaintext: '[Decryption Error: HMAC-SHA-512 verification failed]',
          verified: false,
          pqVerified: false,
          sessionId: payload.sessionId,
          ratchetIndex: payload.ratchetIndex,
        };
      }

      let pqVerified = false;
      const dsaPub = expectedSenderDsaPublicKeyB64 || payload.senderDsaPublicKeyB64;
      if (payload.pqSignatureB64 && dsaPub) {
        const sigMsg = encoder.encode(
          `tizi.pq.sig.v2|${expectedAad}|${payload.iv}|${payload.ciphertext}|${payload.mac}`
        );
        const sigOk = ml_dsa87.verify(
          base64ToBytes(payload.pqSignatureB64),
          sigMsg,
          base64ToBytes(dsaPub)
        );
        if (!sigOk) {
          return {
            plaintext: '[Decryption Error: Invalid ML-DSA-87 post-quantum signature]',
            verified: false,
            pqVerified: false,
            sessionId: payload.sessionId,
            ratchetIndex: payload.ratchetIndex,
          };
        }
        pqVerified = true;
      }

      const decryptedBuf = await webcrypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: toArrayBuffer(base64ToBytes(payload.iv)),
          additionalData: toArrayBuffer(encoder.encode(expectedAad)),
          tagLength: 128,
        },
        aesKey,
        toArrayBuffer(base64ToBytes(payload.ciphertext))
      );

      return {
        plaintext: decoder.decode(decryptedBuf),
        verified: true,
        pqVerified,
        sessionId: payload.sessionId,
        ratchetIndex: payload.ratchetIndex,
      };
    } catch {
      return {
        plaintext: '[Decryption Error: Invalid AES-256-GCM authentication tag]',
        verified: false,
        pqVerified: false,
        sessionId: payload.sessionId,
        ratchetIndex: payload.ratchetIndex,
      };
    }
  }

  // Legacy m.megolm.v1.aes-sha2 path
  try {
    const expectedAad = `${roomId}|${senderId}|${payload.sessionId}|${payload.ratchetIndex}`;
    const expectedMac = (
      await sha256Hex(`${payload.ciphertext}|${payload.iv}|${expectedAad}`)
    ).slice(0, 32);

    if (payload.aad !== expectedAad || !constantTimeEqual(payload.mac, expectedMac)) {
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
        iv: toArrayBuffer(ivBytes),
        additionalData: toArrayBuffer(encoder.encode(expectedAad)),
        tagLength: 128,
      },
      aesKey,
      toArrayBuffer(cipherBytes)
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
  const hex = await sha512Hex(`tizi-sas-pq-v2:${sorted}`);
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

export async function generateDeviceEcdhKeyBundle(deviceId: string): Promise<DeviceEcdhKeyBundle> {
  // 1. Classical ECDH P-256 identity keypair (backward compatibility + hybrid defense)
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

  // 2. Post-Quantum Hybrid KEM: ML-KEM-1024 + ECDH P-384 (NIST FIPS 203 Category 5)
  const kemPair = ml_kem1024_p384.keygen();
  const pqKemPublicKeyB64 = bytesToBase64(kemPair.publicKey);
  const pqKemSecretKeyB64 = bytesToBase64(kemPair.secretKey);

  // 3. Post-Quantum Digital Signatures: ML-DSA-87 (NIST FIPS 204 Category 5)
  const dsaPair = ml_dsa87.keygen();
  const pqDsaPublicKeyB64 = bytesToBase64(dsaPair.publicKey);
  const pqDsaSecretKeyB64 = bytesToBase64(dsaPair.secretKey);

  const canonicalPub = `${publicKeyJwk.crv}|${publicKeyJwk.x}|${publicKeyJwk.y}|${pqKemPublicKeyB64}|${pqDsaPublicKeyB64}`;
  const rawFp = await sha512Hex(`tizi-pq-identity-v2:${deviceId}:${canonicalPub}`);

  return {
    deviceId,
    publicKeyJwk,
    privateKeyJwk,
    pqKemPublicKeyB64,
    pqKemSecretKeyB64,
    pqDsaPublicKeyB64,
    pqDsaSecretKeyB64,
    pqAlgorithm: PQ_SUITE_LABEL,
    fingerprint: formatKeyFingerprint(rawFp),
    createdAt: Date.now(),
  };
}

export const generateDevicePqKeyBundle = generateDeviceEcdhKeyBundle;

async function deriveEcdhSharedBits(
  localPrivateKeyJwk: JsonWebKey,
  remotePublicKeyJwk: JsonWebKey
): Promise<Uint8Array> {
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

  const bits = await webcrypto.subtle.deriveBits(
    {
      name: 'ECDH',
      public: publicKey,
    },
    privateKey,
    256
  );
  return new Uint8Array(bits);
}

export async function deriveEcdhSharedAesKey(
  localPrivateKeyJwk: JsonWebKey,
  remotePublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const bits = await deriveEcdhSharedBits(localPrivateKeyJwk, remotePublicKeyJwk);
  return webcrypto.subtle.importKey(
    'raw',
    toArrayBuffer(bits),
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
  senderDsaSecretKeyB64?: string;
  senderDsaPublicKeyB64?: string;
  recipientUserId: string;
  recipientDeviceId: string;
  recipientPublicKeyJwk?: JsonWebKey;
  recipientPqKemPublicKeyB64?: string;
}): Promise<WrappedRoomKeyEnvelope> {
  const encoder = new TextEncoder();
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const aad = `${params.roomId}|${params.sessionId}|${params.ratchetIndex}|${params.senderDeviceId}|${params.recipientDeviceId}`;

  // Hybrid key derivation combining ML-KEM-1024+P-384 AND classical ECDH P-256 when available
  if (params.recipientPqKemPublicKeyB64) {
    const kemResult = ml_kem1024_p384.encapsulate(
      base64ToBytes(params.recipientPqKemPublicKeyB64)
    );
    const pqCiphertextB64 = bytesToBase64(kemResult.cipherText);

    let ecdhBits: Uint8Array = new Uint8Array(0);
    if (params.recipientPublicKeyJwk?.x && params.senderPrivateKeyJwk?.d) {
      try {
        ecdhBits = await deriveEcdhSharedBits(
          params.senderPrivateKeyJwk,
          params.recipientPublicKeyJwk
        );
      } catch {
        ecdhBits = new Uint8Array(0);
      }
    }

    const combinedIkm = concatBytes(kemResult.sharedSecret, ecdhBits);
    const derived = await hkdfSha512Expand({
      ikm: combinedIkm,
      salt: iv,
      info: `tizi.pq.keywrap.v2|${aad}`,
      lengthBytes: 96,
    });

    const wrapAesKey = await webcrypto.subtle.importKey(
      'raw',
      toArrayBuffer(derived.subarray(0, 32)),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );
    const wrapHmacKey = await webcrypto.subtle.importKey(
      'raw',
      toArrayBuffer(derived.subarray(32, 96)),
      { name: 'HMAC', hash: 'SHA-512' },
      false,
      ['sign']
    );

    const cipherBuf = await webcrypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(encoder.encode(aad)),
        tagLength: 128,
      },
      wrapAesKey,
      toArrayBuffer(encoder.encode(params.roomKeySecret))
    );

    const wrappedKeyCiphertext = bytesToBase64(new Uint8Array(cipherBuf));
    const ivBase64 = bytesToBase64(iv);
    const macBuf = await webcrypto.subtle.sign(
      'HMAC',
      wrapHmacKey,
      toArrayBuffer(encoder.encode(`${wrappedKeyCiphertext}|${pqCiphertextB64}|${ivBase64}|${aad}`))
    );
    const mac = bytesToBase64(new Uint8Array(macBuf));

    let pqSignatureB64: string | undefined;
    if (params.senderDsaSecretKeyB64) {
      const sigMsg = encoder.encode(
        `tizi.pq.wrap.sig.v2|${aad}|${pqCiphertextB64}|${ivBase64}|${wrappedKeyCiphertext}|${mac}`
      );
      pqSignatureB64 = bytesToBase64(
        ml_dsa87.sign(sigMsg, base64ToBytes(params.senderDsaSecretKeyB64))
      );
    }

    return {
      roomId: params.roomId,
      sessionId: params.sessionId,
      ratchetIndex: params.ratchetIndex,
      senderUserId: params.senderUserId,
      senderDeviceId: params.senderDeviceId,
      senderPublicKeyJwk: params.senderPublicKeyJwk,
      senderDsaPublicKeyB64: pqSignatureB64 ? params.senderDsaPublicKeyB64 : undefined,
      recipientUserId: params.recipientUserId,
      recipientDeviceId: params.recipientDeviceId,
      iv: ivBase64,
      wrappedKeyCiphertext,
      pqCiphertextB64,
      pqSignatureB64,
      keyExchangeSuite: PQ_SUITE_LABEL,
      mac,
      timestamp: Date.now(),
    };
  }

  // Classical ECDH P-256 fallback if recipient has no PQ public key yet
  if (!params.recipientPublicKeyJwk) {
    throw new Error('Recipient public key is required to wrap room key');
  }
  const sharedAesKey = await deriveEcdhSharedAesKey(
    params.senderPrivateKeyJwk,
    params.recipientPublicKeyJwk
  );

  const cipherBuf = await webcrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(encoder.encode(aad)),
      tagLength: 128,
    },
    sharedAesKey,
    toArrayBuffer(encoder.encode(params.roomKeySecret))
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
  envelope: WrappedRoomKeyEnvelope;
  recipientPrivateKeyJwk: JsonWebKey;
  recipientPqKemSecretKeyB64?: string;
  expectedSenderDsaPublicKeyB64?: string;
}): Promise<{ ok: boolean; roomKeySecret: string; pqVerified?: boolean }> {
  try {
    const {
      envelope,
      recipientPrivateKeyJwk,
      recipientPqKemSecretKeyB64,
      expectedSenderDsaPublicKeyB64,
    } = params;
    const encoder = new TextEncoder();
    const aad = `${envelope.roomId}|${envelope.sessionId}|${envelope.ratchetIndex}|${envelope.senderDeviceId}|${envelope.recipientDeviceId}`;

    // Post-Quantum Hybrid unwrap path
    if (envelope.pqCiphertextB64) {
      if (!recipientPqKemSecretKeyB64) {
        return { ok: false, roomKeySecret: '', pqVerified: false };
      }

      let pqVerified = false;
      const dsaPub = expectedSenderDsaPublicKeyB64 || envelope.senderDsaPublicKeyB64;
      if (envelope.pqSignatureB64 && dsaPub) {
        const sigMsg = encoder.encode(
          `tizi.pq.wrap.sig.v2|${aad}|${envelope.pqCiphertextB64}|${envelope.iv}|${envelope.wrappedKeyCiphertext}|${envelope.mac}`
        );
        const sigOk = ml_dsa87.verify(
          base64ToBytes(envelope.pqSignatureB64),
          sigMsg,
          base64ToBytes(dsaPub)
        );
        if (!sigOk) {
          return { ok: false, roomKeySecret: '', pqVerified: false };
        }
        pqVerified = true;
      }

      const pqSharedSecret = ml_kem1024_p384.decapsulate(
        base64ToBytes(envelope.pqCiphertextB64),
        base64ToBytes(recipientPqKemSecretKeyB64)
      );

      let ecdhBits: Uint8Array = new Uint8Array(0);
      if (envelope.senderPublicKeyJwk?.x && recipientPrivateKeyJwk?.d) {
        try {
          ecdhBits = await deriveEcdhSharedBits(
            recipientPrivateKeyJwk,
            envelope.senderPublicKeyJwk
          );
        } catch {
          ecdhBits = new Uint8Array(0);
        }
      }

      const ivBytes = base64ToBytes(envelope.iv);
      const combinedIkm = concatBytes(pqSharedSecret, ecdhBits);
      const derived = await hkdfSha512Expand({
        ikm: combinedIkm,
        salt: ivBytes,
        info: `tizi.pq.keywrap.v2|${aad}`,
        lengthBytes: 96,
      });

      const wrapAesKey = await webcrypto.subtle.importKey(
        'raw',
        toArrayBuffer(derived.subarray(0, 32)),
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
      );
      const wrapHmacKey = await webcrypto.subtle.importKey(
        'raw',
        toArrayBuffer(derived.subarray(32, 96)),
        { name: 'HMAC', hash: 'SHA-512' },
        false,
        ['verify']
      );

      const macOk = await webcrypto.subtle.verify(
        'HMAC',
        wrapHmacKey,
        toArrayBuffer(base64ToBytes(envelope.mac)),
        toArrayBuffer(
          encoder.encode(
            `${envelope.wrappedKeyCiphertext}|${envelope.pqCiphertextB64}|${envelope.iv}|${aad}`
          )
        )
      );
      if (!macOk) {
        return { ok: false, roomKeySecret: '', pqVerified: false };
      }

      const decryptedBuf = await webcrypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: toArrayBuffer(ivBytes),
          additionalData: toArrayBuffer(encoder.encode(aad)),
          tagLength: 128,
        },
        wrapAesKey,
        toArrayBuffer(base64ToBytes(envelope.wrappedKeyCiphertext))
      );

      return {
        ok: true,
        roomKeySecret: new TextDecoder().decode(decryptedBuf),
        pqVerified,
      };
    }

    // Legacy ECDH P-256 unwrap path
    const expectedMac = (
      await sha256Hex(`${envelope.wrappedKeyCiphertext}|${envelope.iv}|${aad}`)
    ).slice(0, 32);

    if (!constantTimeEqual(expectedMac, envelope.mac)) {
      return { ok: false, roomKeySecret: '' };
    }

    const sharedAesKey = await deriveEcdhSharedAesKey(
      recipientPrivateKeyJwk,
      envelope.senderPublicKeyJwk
    );
    const decryptedBuf = await webcrypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(base64ToBytes(envelope.iv)),
        additionalData: toArrayBuffer(encoder.encode(aad)),
        tagLength: 128,
      },
      sharedAesKey,
      toArrayBuffer(base64ToBytes(envelope.wrappedKeyCiphertext))
    );

    return {
      ok: true,
      roomKeySecret: new TextDecoder().decode(decryptedBuf),
    };
  } catch {
    return { ok: false, roomKeySecret: '', pqVerified: false };
  }
}
