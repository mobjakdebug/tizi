import type { DeviceEcdhKeyBundle } from '../shared/types.js';

const IDB_NAME = 'tizi_pq_vault_v2';
const IDB_VERSION = 1;
const STORE_KEYS = 'master_keys';
const STORE_DATA = 'vault_entries';
const MASTER_KEY_ID = 'device_master_aes_gcm_256';

const memoryVault = new Map<string, unknown>();
let cachedMasterKeyPromise: Promise<CryptoKey | null> | null = null;

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KEYS)) {
          db.createObjectStore(STORE_KEYS);
        }
        if (!db.objectStoreNames.contains(STORE_DATA)) {
          db.createObjectStore(STORE_DATA);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbGet<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

function idbPut(db: IDBDatabase, store: string, key: string, value: unknown): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function idbDelete(db: IDBDatabase, store: string, key: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      const req = tx.objectStore(store).delete(key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function getNonExtractableMasterKey(): Promise<CryptoKey | null> {
  if (typeof globalThis.crypto?.subtle === 'undefined') return null;
  if (cachedMasterKeyPromise) return cachedMasterKeyPromise;

  cachedMasterKeyPromise = (async () => {
    const db = await openVaultDb();
    if (db) {
      const existing = await idbGet<CryptoKey>(db, STORE_KEYS, MASTER_KEY_ID);
      if (existing) {
        return existing;
      }
      const generated = await globalThis.crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false, // NON-EXTRACTABLE: raw bytes can never leave WebCrypto
        ['encrypt', 'decrypt']
      );
      await idbPut(db, STORE_KEYS, MASTER_KEY_ID, generated);
      return generated;
    }

    return globalThis.crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  })();

  return cachedMasterKeyPromise;
}

interface SealedEntry {
  v: 2;
  iv: Uint8Array;
  ct: Uint8Array;
}

async function sealVaultEntry(entryKey: string, value: unknown): Promise<void> {
  memoryVault.set(entryKey, value);
  const db = await openVaultDb();
  const masterKey = await getNonExtractableMasterKey();
  if (!db || !masterKey) return;

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  const ctBuf = await globalThis.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv.slice().buffer,
      additionalData: new TextEncoder().encode(`tizi-vault:${entryKey}`).buffer,
      tagLength: 128,
    },
    masterKey,
    encoded.slice().buffer
  );
  const sealed: SealedEntry = {
    v: 2,
    iv,
    ct: new Uint8Array(ctBuf),
  };
  await idbPut(db, STORE_DATA, entryKey, sealed);
}

async function unsealVaultEntry<T>(entryKey: string): Promise<T | null> {
  const db = await openVaultDb();
  const masterKey = await getNonExtractableMasterKey();
  if (db && masterKey) {
    const sealed = await idbGet<SealedEntry>(db, STORE_DATA, entryKey);
    if (sealed && sealed.v === 2 && sealed.iv && sealed.ct) {
      try {
        const plainBuf = await globalThis.crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv: new Uint8Array(sealed.iv).slice().buffer,
            additionalData: new TextEncoder().encode(`tizi-vault:${entryKey}`).buffer,
            tagLength: 128,
          },
          masterKey,
          new Uint8Array(sealed.ct).slice().buffer
        );
        const parsed = JSON.parse(new TextDecoder().decode(plainBuf)) as T;
        memoryVault.set(entryKey, parsed);
        return parsed;
      } catch {
        // Key mismatch or tampered entry
      }
    }
  }
  const mem = memoryVault.get(entryKey);
  return (mem as T | undefined) ?? null;
}

async function deleteVaultEntry(entryKey: string): Promise<void> {
  memoryVault.delete(entryKey);
  const db = await openVaultDb();
  if (db) {
    await idbDelete(db, STORE_DATA, entryKey);
  }
}

export interface VaultSavedAccount {
  token: string;
  userId: string;
  username: string;
  displayName: string;
  avatarColor: string;
}

export interface SessionVaultPayload {
  activeToken: string | null;
  savedAccounts: VaultSavedAccount[];
}

const SESSION_VAULT_KEY = 'session_state_v2';

export async function loadSessionVault(): Promise<SessionVaultPayload> {
  const sealed = await unsealVaultEntry<SessionVaultPayload>(SESSION_VAULT_KEY);
  let activeToken = sealed?.activeToken || null;
  let savedAccounts = sealed && Array.isArray(sealed.savedAccounts) ? sealed.savedAccounts : [];

  // Migrate any legacy plaintext localStorage token/accounts into encrypted IndexedDB vault & scrub plaintext
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const legacyTok = localStorage.getItem('tizi_auth_token');
      const legacyAccsRaw = localStorage.getItem('tizi_saved_accounts');
      if (legacyTok || legacyAccsRaw) {
        if (!activeToken && legacyTok) activeToken = legacyTok;
        if (savedAccounts.length === 0 && legacyAccsRaw) {
          const parsed = JSON.parse(legacyAccsRaw);
          if (Array.isArray(parsed)) savedAccounts = parsed;
        }
        await sealVaultEntry(SESSION_VAULT_KEY, { activeToken, savedAccounts });
        localStorage.removeItem('tizi_auth_token');
        localStorage.removeItem('tizi_saved_accounts');
      }
    } catch {}
  }

  return { activeToken, savedAccounts };
}

export async function saveSessionVault(payload: SessionVaultPayload): Promise<void> {
  await sealVaultEntry(SESSION_VAULT_KEY, payload);
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem('tizi_auth_token');
      localStorage.removeItem('tizi_saved_accounts');
    } catch {}
  }
}

export async function clearActiveSessionTokenVault(): Promise<void> {
  const cur = await loadSessionVault();
  await saveSessionVault({
    activeToken: null,
    savedAccounts: cur.savedAccounts,
  });
}

export async function loadDevicePqVaultBundle(
  userId: string
): Promise<DeviceEcdhKeyBundle | null> {
  const key = `device_pq_bundle_v2_${userId}`;
  const sealed = await unsealVaultEntry<DeviceEcdhKeyBundle>(key);
  if (sealed?.pqKemPublicKeyB64 && sealed?.pqKemSecretKeyB64 && sealed?.pqDsaSecretKeyB64) {
    return sealed;
  }
  // Remove legacy unencrypted localStorage key bundle if present
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(`tizi_device_ecdh_v1_${userId}`);
    } catch {}
  }
  return null;
}

export async function saveDevicePqVaultBundle(
  userId: string,
  bundle: DeviceEcdhKeyBundle
): Promise<void> {
  await sealVaultEntry(`device_pq_bundle_v2_${userId}`, bundle);
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(`tizi_device_ecdh_v1_${userId}`);
    } catch {}
  }
}

export async function loadRoomSecretsVault(
  userId: string
): Promise<Record<string, string>> {
  const res = await unsealVaultEntry<Record<string, string>>(`room_secrets_v2_${userId}`);
  return res && typeof res === 'object' ? res : {};
}

export async function saveRoomSecretsVault(
  userId: string,
  secrets: Record<string, string>
): Promise<void> {
  await sealVaultEntry(`room_secrets_v2_${userId}`, secrets);
}

export async function wipeUserVault(userId: string): Promise<void> {
  await deleteVaultEntry(`device_pq_bundle_v2_${userId}`);
  await deleteVaultEntry(`room_secrets_v2_${userId}`);
}
