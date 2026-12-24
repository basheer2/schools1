import { apiFetch } from '../api/client';
import type { AuthSession, UserRole } from '../types';

const DB_NAME = 'najah_biometric_keys';
const STORE_NAME = 'device_keys';
const DB_VERSION = 1;

interface StoredBiometricRecord {
  keyId: string;
  credentialId: string;
  privateKey: CryptoKey;
  publicKeySpkiBase64: string;
  registeredAt: string;
}

export function buildBiometricKeyId(schoolName: string, role: UserRole, identifier: string): string {
  return `${schoolName.trim()}::${role}::${identifier.trim().toLowerCase()}`;
}

export function isBiometricSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.indexedDB !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined'
  );
}

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function openKeysDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'keyId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('تعذر فتح مخزن مفاتيح البصمة المحلي.'));
  });
}

async function putKeyRecord(record: StoredBiometricRecord): Promise<void> {
  const db = await openKeysDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('تعذر حفظ مفتاح البصمة المحلي.'));
    };
  });
}

async function getKeyRecord(keyId: string): Promise<StoredBiometricRecord | null> {
  if (!isBiometricSupported()) return null;
  const db = await openKeysDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(keyId);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StoredBiometricRecord | undefined) || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('تعذر قراءة مفتاح البصمة المحلي.'));
    };
  });
}

export async function hasLocalBiometricKey(
  schoolName: string,
  role: UserRole,
  identifier: string
): Promise<boolean> {
  try {
    const rec = await getKeyRecord(buildBiometricKeyId(schoolName, role, identifier));
    return Boolean(rec?.privateKey);
  } catch {
    return false;
  }
}

export async function enrollDeviceBiometric(
  token: string,
  session: AuthSession,
  deviceLabel = 'بصمة المتصفح والجهاز الموثق'
): Promise<AuthSession> {
  if (!isBiometricSupported()) {
    throw new Error('المتصفح الحالي لا يدعم التشفير الحيوي WebCrypto / IndexedDB.');
  }

  // Request registration challenge from server
  const options = await apiFetch<{ challengeId: string; challenge: string }>(
    '/api/auth/biometric/register/options',
    { method: 'POST' },
    token
  );

  // Generate non-extractable ECDSA P-256 keypair in browser WebCrypto
  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign', 'verify']
  );

  const spkiBuffer = await window.crypto.subtle.exportKey('spki', keyPair.publicKey);
  const publicKeySpkiBase64 = bufferToBase64(spkiBuffer);

  const challengeBytes = new TextEncoder().encode(options.challenge);
  const signatureBuffer = await window.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keyPair.privateKey,
    challengeBytes
  );
  const signatureBase64 = bufferToBase64(signatureBuffer);
  const credentialId = `cred-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const res = await apiFetch<{ ok: boolean; user: AuthSession }>(
    '/api/auth/biometric/register/verify',
    {
      method: 'POST',
      body: JSON.stringify({
        challengeId: options.challengeId,
        credentialId,
        publicKeySpkiBase64,
        signatureBase64,
        deviceLabel,
      }),
    },
    token
  );

  await putKeyRecord({
    keyId: buildBiometricKeyId(session.schoolName, session.role, session.email),
    credentialId,
    privateKey: keyPair.privateKey,
    publicKeySpkiBase64,
    registeredAt: new Date().toISOString().slice(0, 10),
  });

  return res.user;
}

export async function authenticateWithBiometric(params: {
  schoolName: string;
  role: UserRole;
  identifier: string;
}): Promise<{ token: string; user: AuthSession }> {
  if (!isBiometricSupported()) {
    throw new Error('هذا المتصفح لا يدعم الدخول عبر البصمة المشفرة.');
  }

  const keyId = buildBiometricKeyId(params.schoolName, params.role, params.identifier);
  const localRecord = await getKeyRecord(keyId);
  if (!localRecord) {
    throw new Error(
      'لم يتم ربط بصمة هذا الجهاز بهذا الحساب بعد. سجّل الدخول بكلمة المرور أولاً ثم فعّل البصمة من داخل لوحتك.'
    );
  }

  const challengeRes = await apiFetch<{
    challengeId: string;
    challenge: string;
    credentialId: string;
  }>('/api/auth/biometric/challenge', {
    method: 'POST',
    body: JSON.stringify(params),
  });

  if (challengeRes.credentialId !== localRecord.credentialId) {
    throw new Error(
      'مفتاح البصمة على هذا الجهاز لا يطابق آخر بصمة مسجلة للحساب. أعد التفعيل من داخل الحساب.'
    );
  }

  const challengeBytes = new TextEncoder().encode(challengeRes.challenge);
  const signatureBuffer = await window.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    localRecord.privateKey,
    challengeBytes
  );
  const signatureBase64 = bufferToBase64(signatureBuffer);

  return apiFetch<{ token: string; user: AuthSession }>('/api/auth/biometric/verify', {
    method: 'POST',
    body: JSON.stringify({
      challengeId: challengeRes.challengeId,
      signatureBase64,
    }),
  });
}
