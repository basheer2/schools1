import { apiFetch } from '../api/client';

export const GOOGLE_CLIENT_ID =
  '1016156349564-7kseeqj7sj9nr90eq7cm8nf1hdbnbadu.apps.googleusercontent.com';
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export type BackupScope =
  | { role: 'owner' }
  | { role: 'school'; schoolId: string; schoolName: string };

export type BackupScheduleInterval = '15m' | '30m' | '1h' | '6h' | 'daily';

export const SCHEDULE_INTERVAL_OPTIONS: { value: BackupScheduleInterval; label: string }[] = [
  { value: '15m', label: 'كل 15 دقيقة' },
  { value: '30m', label: 'كل 30 دقيقة' },
  { value: '1h', label: 'كل ساعة' },
  { value: '6h', label: 'كل 6 ساعات' },
  { value: 'daily', label: 'يومياً' },
];

export interface DriveBackupSettings {
  autoSyncOnChange: boolean;
  scheduledBackupEnabled: boolean;
  scheduleInterval: BackupScheduleInterval;
  dailyBackupTime: string;
  lastSuccessfulBackupIso: string | null;
  lastSuccessfulBackupLabel: string;
  scheduleEnabledAtIso: string | null;
  lastAccountEmail: string | null;
}

export interface OwnerBackupPayload {
  scope: 'owner';
  snapshotVersion: number;
  authInitialized: boolean;
  schools: unknown[];
  platformSettings: Record<string, unknown>;
  ownerUsers: unknown[];
  principalUsers: unknown[];
  principalResetRequests: unknown[];
  platformAuditLogs: unknown[];
  revokedTokenIds: string[];
  backupFormat?: string;
  exportedAt?: string;
  summary?: {
    schoolsCount: number;
    principalsCount: number;
    ownersCount: number;
  };
}

export interface SchoolBackupPayload {
  scope: 'school';
  schoolId: string;
  schoolName: string;
  snapshotVersion: number;
  schoolSettings: Record<string, unknown>;
  schoolHomepage: Record<string, unknown> | null;
  schoolAcademicYears: unknown[];
  schoolGrades: unknown[];
  classSections: unknown[];
  students: unknown[];
  schoolUsers: unknown[];
  attendanceLogs: unknown[];
  attendance: Record<string, boolean>;
  parentNotices: unknown[];
  schoolNews: unknown[];
  virtualClasses: unknown[];
  schoolAuditLogs: unknown[];
  backupFormat?: string;
  exportedAt?: string;
  summary?: {
    studentsCount: number;
    teachersCount: number;
    classesCount: number;
  };
}

export type ScopedBackupPayload = OwnerBackupPayload | SchoolBackupPayload;

export interface DriveFileMetadata {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
}

export interface DriveAccountInfo {
  displayName?: string;
  emailAddress?: string;
}

export interface DriveSyncSummary {
  scopeRole: 'owner' | 'school';
  fileId: string;
  fileName: string;
  folderName: string;
  operation: 'created' | 'updated';
  modifiedTime: string;
  formattedTime: string;
  primaryCount: number;
  secondaryCount: number;
  detailLabel: string;
}

export const DRIVE_TOKEN_REFRESH_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
export const DRIVE_TOKEN_CHECK_INTERVAL_MS = 60 * 1000; // 1 minute

export interface ScopeDriveRuntimeState {
  connected: boolean;
  expired: boolean;
  silentRefreshBlocked: boolean;
  expiresAtMs: number;
  remainingMs: number;
  savedEmail: string | null;
  accountInfo: DriveAccountInfo | null;
  settings: DriveBackupSettings;
}

interface PersistedDriveSession {
  accessToken: string | null;
  expiresAt: number;
  email: string | null;
  displayName?: string;
}

interface ScopeSessionStore {
  hydrated: boolean;
  accessToken: string | null;
  expiresAtMs: number;
  expired: boolean;
  silentRefreshBlocked: boolean;
  hasStalePersistedToken: boolean;
  accountInfo: DriveAccountInfo | null;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    login_hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              locale?: string;
              width?: number;
            }
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

export function getScopeTarget(scope: BackupScope): {
  scopeKey: string;
  folderName: string;
  fileName: string;
  snapshotEndpoint: string;
  restoreEndpoint: string;
  storageKey: string;
  sessionStorageKey: string;
} {
  if (scope.role === 'owner') {
    return {
      scopeKey: 'owner',
      folderName: 'نسخ إدارة المنصة',
      fileName: 'najah_platform_owner_backup.json',
      snapshotEndpoint: '/api/owner/cloud-snapshot',
      restoreEndpoint: '/api/owner/cloud-restore',
      storageKey: 'najah_drive_backup_cfg_owner',
      sessionStorageKey: 'najah_drive_session_owner',
    };
  }
  const safeId = scope.schoolId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'default';
  return {
    scopeKey: `school:${safeId}`,
    folderName: 'نسخ المدرسة الاحتياطية',
    fileName: `najah_school_${safeId}_backup.json`,
    snapshotEndpoint: '/api/principal/cloud-snapshot',
    restoreEndpoint: '/api/principal/cloud-restore',
    storageKey: `najah_drive_backup_cfg_school_${safeId}`,
    sessionStorageKey: `najah_drive_session_school_${safeId}`,
  };
}

// Per-scope OAuth access token cache synchronized with localStorage
const scopeSessions = new Map<string, ScopeSessionStore>();
const scopeListeners = new Map<string, Set<() => void>>();
const inFlightSilentRefreshes = new Map<string, Promise<string | null>>();

function getSessionStorageKeyByScopeKey(scopeKey: string): string {
  if (scopeKey === 'owner') return 'najah_drive_session_owner';
  const safeId = scopeKey.startsWith('school:') ? scopeKey.slice('school:'.length) : scopeKey;
  return `najah_drive_session_school_${safeId}`;
}

function readPersistedSession(scopeKey: string): PersistedDriveSession | null {
  try {
    const raw = localStorage.getItem(getSessionStorageKeyByScopeKey(scopeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDriveSession>;
    return {
      accessToken:
        typeof parsed.accessToken === 'string' && parsed.accessToken.trim()
          ? parsed.accessToken.trim()
          : null,
      expiresAt:
        typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt)
          ? parsed.expiresAt
          : 0,
      email:
        typeof parsed.email === 'string' && parsed.email.trim()
          ? parsed.email.trim()
          : null,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : undefined,
    };
  } catch {
    return null;
  }
}

function writePersistedSession(scopeKey: string, session: PersistedDriveSession): void {
  try {
    localStorage.setItem(getSessionStorageKeyByScopeKey(scopeKey), JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

function removePersistedSession(scopeKey: string): void {
  try {
    localStorage.removeItem(getSessionStorageKeyByScopeKey(scopeKey));
  } catch {
    // ignore storage errors
  }
}

function getOrCreateSession(scopeKey: string): ScopeSessionStore {
  let entry = scopeSessions.get(scopeKey);
  if (!entry) {
    const persisted = readPersistedSession(scopeKey);
    const now = Date.now();
    const hasValidPersistedToken =
      Boolean(persisted?.accessToken) &&
      Boolean(persisted?.expiresAt) &&
      now < (persisted?.expiresAt || 0) - 15_000;

    entry = {
      hydrated: true,
      accessToken: hasValidPersistedToken ? persisted!.accessToken : null,
      expiresAtMs: hasValidPersistedToken ? persisted!.expiresAt : 0,
      expired: false,
      silentRefreshBlocked: false,
      hasStalePersistedToken: Boolean(persisted?.accessToken && !hasValidPersistedToken),
      accountInfo: persisted?.email
        ? {
            emailAddress: persisted.email,
            displayName: persisted.displayName,
          }
        : null,
    };
    scopeSessions.set(scopeKey, entry);
  }
  return entry;
}

function notifyScopeListeners(scopeKey: string): void {
  const listeners = scopeListeners.get(scopeKey);
  if (!listeners) return;
  for (const fn of listeners) {
    fn();
  }
}

export function subscribeScopeDriveState(scope: BackupScope, listener: () => void): () => void {
  const { scopeKey } = getScopeTarget(scope);
  let set = scopeListeners.get(scopeKey);
  if (!set) {
    set = new Set();
    scopeListeners.set(scopeKey, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

export function loadDriveBackupSettings(scope: BackupScope): DriveBackupSettings {
  const { storageKey } = getScopeTarget(scope);
  const defaults: DriveBackupSettings = {
    autoSyncOnChange: false,
    scheduledBackupEnabled: false,
    scheduleInterval: '1h',
    dailyBackupTime: '23:00',
    lastSuccessfulBackupIso: null,
    lastSuccessfulBackupLabel: 'لم يتم النسخ بعد',
    scheduleEnabledAtIso: null,
    lastAccountEmail: null,
  };

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DriveBackupSettings>;
    const validInterval = SCHEDULE_INTERVAL_OPTIONS.some((o) => o.value === parsed.scheduleInterval)
      ? (parsed.scheduleInterval as BackupScheduleInterval)
      : defaults.scheduleInterval;
    const validTime =
      typeof parsed.dailyBackupTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.dailyBackupTime)
        ? parsed.dailyBackupTime
        : defaults.dailyBackupTime;

    return {
      autoSyncOnChange: Boolean(parsed.autoSyncOnChange),
      scheduledBackupEnabled: Boolean(parsed.scheduledBackupEnabled),
      scheduleInterval: validInterval,
      dailyBackupTime: validTime,
      lastSuccessfulBackupIso:
        typeof parsed.lastSuccessfulBackupIso === 'string' ? parsed.lastSuccessfulBackupIso : null,
      lastSuccessfulBackupLabel:
        typeof parsed.lastSuccessfulBackupLabel === 'string' && parsed.lastSuccessfulBackupLabel
          ? parsed.lastSuccessfulBackupLabel
          : defaults.lastSuccessfulBackupLabel,
      scheduleEnabledAtIso:
        typeof parsed.scheduleEnabledAtIso === 'string' ? parsed.scheduleEnabledAtIso : null,
      lastAccountEmail: typeof parsed.lastAccountEmail === 'string' ? parsed.lastAccountEmail : null,
    };
  } catch {
    return defaults;
  }
}

export function saveDriveBackupSettings(
  scope: BackupScope,
  next: DriveBackupSettings
): DriveBackupSettings {
  const { scopeKey, storageKey } = getScopeTarget(scope);
  const normalized: DriveBackupSettings = {
    ...next,
    scheduleEnabledAtIso: next.scheduledBackupEnabled
      ? next.scheduleEnabledAtIso || new Date().toISOString()
      : null,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // ignore storage quota failure
  }
  notifyScopeListeners(scopeKey);
  return normalized;
}

export function getSavedDriveEmail(scope: BackupScope): string | null {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  if (entry.accountInfo?.emailAddress) {
    return entry.accountInfo.emailAddress;
  }
  const persisted = readPersistedSession(scopeKey);
  if (persisted?.email) {
    return persisted.email;
  }
  const settings = loadDriveBackupSettings(scope);
  return settings.lastAccountEmail || null;
}

export function getDriveTokenRemainingMs(scope: BackupScope): number {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  if (!entry.accessToken || !entry.expiresAtMs) return 0;
  return Math.max(0, entry.expiresAtMs - Date.now());
}

export function hasStalePersistedDriveSession(scope: BackupScope): boolean {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  return entry.hasStalePersistedToken && !entry.accessToken;
}

export function getCachedDriveAccessToken(scope: BackupScope): string | null {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  if (!entry.accessToken) return null;
  if (Date.now() >= entry.expiresAtMs - 15_000) {
    entry.accessToken = null;
    entry.expiresAtMs = 0;
    entry.expired = true;
    const savedEmail = getSavedDriveEmail(scope);
    writePersistedSession(scopeKey, {
      accessToken: null,
      expiresAt: 0,
      email: savedEmail,
      displayName: entry.accountInfo?.displayName,
    });
    notifyScopeListeners(scopeKey);
    return null;
  }
  return entry.accessToken;
}

export function markDriveSessionExpired(
  scope: BackupScope,
  silentRefreshBlocked = false
): void {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  entry.accessToken = null;
  entry.expiresAtMs = 0;
  entry.expired = true;
  if (silentRefreshBlocked) {
    entry.silentRefreshBlocked = true;
  }
  const savedEmail = entry.accountInfo?.emailAddress || readPersistedSession(scopeKey)?.email || null;
  writePersistedSession(scopeKey, {
    accessToken: null,
    expiresAt: 0,
    email: savedEmail,
    displayName: entry.accountInfo?.displayName,
  });
  notifyScopeListeners(scopeKey);
}

export function getScopeDriveRuntimeState(scope: BackupScope): ScopeDriveRuntimeState {
  const { scopeKey } = getScopeTarget(scope);
  const token = getCachedDriveAccessToken(scope);
  const entry = getOrCreateSession(scopeKey);
  const settings = loadDriveBackupSettings(scope);
  const savedEmail = entry.accountInfo?.emailAddress || settings.lastAccountEmail || null;
  const remainingMs = token && entry.expiresAtMs ? Math.max(0, entry.expiresAtMs - Date.now()) : 0;
  return {
    connected: Boolean(token),
    expired: entry.expired && !token,
    silentRefreshBlocked: entry.silentRefreshBlocked && !token,
    expiresAtMs: token ? entry.expiresAtMs : 0,
    remainingMs,
    savedEmail,
    accountInfo: entry.accountInfo,
    settings,
  };
}

export function clearDriveAccessToken(scope: BackupScope): void {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  const tokenToRevoke = entry.accessToken;
  entry.accessToken = null;
  entry.expiresAtMs = 0;
  entry.expired = false;
  entry.silentRefreshBlocked = false;
  entry.hasStalePersistedToken = false;
  entry.accountInfo = null;
  removePersistedSession(scopeKey);
  notifyScopeListeners(scopeKey);

  if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(tokenToRevoke);
    } catch {
      // Ignore revoke errors
    }
  }
}

export function formatSyncDateTime(isoOrDate?: string | Date): string {
  const d =
    isoOrDate instanceof Date
      ? isoOrDate
      : isoOrDate
        ? new Date(isoOrDate)
        : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleString('ar-SA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  return d.toLocaleString('ar-SA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function isScheduledBackupDue(settings: DriveBackupSettings, nowMs = Date.now()): boolean {
  if (!settings.scheduledBackupEnabled) return false;

  if (settings.scheduleInterval === 'daily') {
    const [hhRaw, mmRaw] = settings.dailyBackupTime.split(':');
    const hh = Math.min(23, Math.max(0, Number(hhRaw) || 23));
    const mm = Math.min(59, Math.max(0, Number(mmRaw) || 0));
    const now = new Date(nowMs);
    const todayTarget = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hh,
      mm,
      0,
      0
    ).getTime();

    if (nowMs < todayTarget) return false;
    if (!settings.lastSuccessfulBackupIso) return true;
    const lastMs = Date.parse(settings.lastSuccessfulBackupIso);
    if (Number.isNaN(lastMs)) return true;
    return lastMs < todayTarget;
  }

  const intervalMsMap: Record<Exclude<BackupScheduleInterval, 'daily'>, number> = {
    '15m': 15 * 60 * 1000,
    '30m': 30 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '6h': 6 * 60 * 60 * 1000,
  };
  const intervalMs = intervalMsMap[settings.scheduleInterval];
  const anchorIso = settings.lastSuccessfulBackupIso || settings.scheduleEnabledAtIso;
  if (!anchorIso) return false;
  const anchorMs = Date.parse(anchorIso);
  if (Number.isNaN(anchorMs)) return false;
  return nowMs - anchorMs >= intervalMs;
}

async function waitForGisLoaded(timeoutMs = 8000): Promise<void> {
  if (window.google?.accounts?.oauth2?.initTokenClient) return;

  const existingScript = document.querySelector<HTMLScriptElement>(
    'script[src="https://accounts.google.com/gsi/client"]'
  );
  if (!existingScript) {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (window.google?.accounts?.oauth2?.initTokenClient) return;
    await new Promise((resolve) => window.setTimeout(resolve, 120));
  }
  throw new Error('تعذر تحميل مكتبة تسجيل الدخول من Google (GIS). تحقق من اتصال الإنترنت.');
}

function persistGrantedDriveToken(
  scope: BackupScope,
  accessToken: string,
  expiresSec: number,
  existingEmail: string | null
): void {
  const { scopeKey } = getScopeTarget(scope);
  const entry = getOrCreateSession(scopeKey);
  const expiresAtMs = Date.now() + expiresSec * 1000;
  entry.accessToken = accessToken;
  entry.expiresAtMs = expiresAtMs;
  entry.expired = false;
  entry.silentRefreshBlocked = false;
  entry.hasStalePersistedToken = false;

  writePersistedSession(scopeKey, {
    accessToken,
    expiresAt: expiresAtMs,
    email: existingEmail,
    displayName: entry.accountInfo?.displayName,
  });
  notifyScopeListeners(scopeKey);
}

export async function refreshDriveAccessTokenSilently(
  scope: BackupScope
): Promise<string | null> {
  const { scopeKey } = getScopeTarget(scope);
  const existingInFlight = inFlightSilentRefreshes.get(scopeKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const refreshPromise = (async (): Promise<string | null> => {
    const savedEmail = getSavedDriveEmail(scope);
    const entry = getOrCreateSession(scopeKey);

    try {
      await waitForGisLoaded(5000);
    } catch {
      return null;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2?.initTokenClient) {
      return null;
    }

    const token = await new Promise<string | null>((resolve) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(null);
      }, 10_000);

      const finish = (result: string | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(result);
      };

      try {
        const client = oauth2.initTokenClient({
          client_id: GOOGLE_CLIENT_ID,
          scope: GOOGLE_DRIVE_SCOPE,
          hint: savedEmail || undefined,
          callback: (resp: GisTokenResponse) => {
            if (resp.error || !resp.access_token) {
              finish(null);
              return;
            }
            const expiresSec = Math.max(60, Number(resp.expires_in) || 3500);
            persistGrantedDriveToken(scope, resp.access_token, expiresSec, savedEmail);
            finish(resp.access_token);
          },
          error_callback: () => {
            finish(null);
          },
        });

        if (savedEmail) {
          client.requestAccessToken({ prompt: '', login_hint: savedEmail });
        } else {
          client.requestAccessToken({ prompt: '' });
        }
      } catch {
        finish(null);
      }
    });

    if (!token) {
      // Browser blocked silent background refresh OR user revoked Drive access
      entry.accessToken = null;
      entry.expiresAtMs = 0;
      entry.expired = true;
      entry.silentRefreshBlocked = true;
      writePersistedSession(scopeKey, {
        accessToken: null,
        expiresAt: 0,
        email: savedEmail,
        displayName: entry.accountInfo?.displayName,
      });
      notifyScopeListeners(scopeKey);
      return null;
    }

    const info = await fetchDriveAccountInfo(scope, token);
    if (info?.emailAddress) {
      const currentSettings = loadDriveBackupSettings(scope);
      if (currentSettings.lastAccountEmail !== info.emailAddress) {
        saveDriveBackupSettings(scope, {
          ...currentSettings,
          lastAccountEmail: info.emailAddress,
        });
      }
    }
    return token;
  })().finally(() => {
    inFlightSilentRefreshes.delete(scopeKey);
  });

  inFlightSilentRefreshes.set(scopeKey, refreshPromise);
  return refreshPromise;
}

export async function authorizeGoogleDrive(
  scope: BackupScope,
  forceConsent = false
): Promise<string> {
  if (!forceConsent) {
    const cached = getCachedDriveAccessToken(scope);
    if (cached) return cached;
  }

  await waitForGisLoaded();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('مكتبة Google Identity Services غير جاهزة حالياً.');
  }

  const savedEmail = getSavedDriveEmail(scope);

  const token = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_DRIVE_SCOPE,
      hint: savedEmail || undefined,
      callback: (resp: GisTokenResponse) => {
        if (settled) return;
        settled = true;
        if (resp.error || !resp.access_token) {
          const reason =
            resp.error === 'access_denied'
              ? 'تم رفض منح صلاحية الوصول إلى Google Drive.'
              : resp.error_description || resp.error || 'فشل الحصول على رمز الوصول من Google.';
          reject(new Error(reason));
          return;
        }
        const expiresSec = Math.max(60, Number(resp.expires_in) || 3500);
        persistGrantedDriveToken(scope, resp.access_token, expiresSec, savedEmail);
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('تم إغلاق نافذة تسجيل دخول Google قبل إتمام التصريح.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('تعذر فتح نافذة تسجيل دخول Google. يرجى السماح بالنوافذ المنبثقة.'));
        } else {
          reject(new Error(err?.message || 'حدث خطأ أثناء الاتصال بخدمة مصادقة Google.'));
        }
      },
    });

    if (savedEmail) {
      client.requestAccessToken({
        prompt: forceConsent ? 'consent' : '',
        login_hint: savedEmail,
      });
    } else {
      client.requestAccessToken({ prompt: forceConsent ? 'consent' : '' });
    }
  });

  const info = await fetchDriveAccountInfo(scope, token);
  if (info?.emailAddress) {
    const currentSettings = loadDriveBackupSettings(scope);
    saveDriveBackupSettings(scope, {
      ...currentSettings,
      lastAccountEmail: info.emailAddress,
    });
  }
  return token;
}

async function driveJsonFetch<T>(
  scope: BackupScope,
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    markDriveSessionExpired(scope, true);
    throw new Error('انتهت صلاحية جلسة Google Drive. يرجى تجديد الربط للمتابعة.');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      detail = errBody.error?.message || '';
    } catch {
      detail = '';
    }
    throw new Error(detail ? `خطأ من Google Drive: ${detail}` : `تعذر تنفيذ طلب Google Drive (${res.status}).`);
  }

  return (await res.json()) as T;
}

export async function fetchDriveAccountInfo(
  scope: BackupScope,
  accessToken: string
): Promise<DriveAccountInfo | null> {
  const { scopeKey } = getScopeTarget(scope);
  try {
    const data = await driveJsonFetch<{ user?: DriveAccountInfo }>(
      scope,
      'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
      accessToken
    );
    const entry = getOrCreateSession(scopeKey);
    entry.accountInfo = data.user || null;
    if (data.user?.emailAddress && entry.accessToken) {
      writePersistedSession(scopeKey, {
        accessToken: entry.accessToken,
        expiresAt: entry.expiresAtMs,
        email: data.user.emailAddress,
        displayName: data.user.displayName,
      });
    }
    notifyScopeListeners(scopeKey);
    return entry.accountInfo;
  } catch {
    return null;
  }
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findFolderIdByName(
  scope: BackupScope,
  accessToken: string,
  folderName: string
): Promise<string | null> {
  const q = `name = '${escapeDriveQueryValue(folderName)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&spaces=drive&fields=files(id,name)&orderBy=modifiedTime desc&pageSize=5`;
  const data = await driveJsonFetch<{ files?: { id: string; name: string }[] }>(scope, url, accessToken);
  return data.files?.[0]?.id || null;
}

async function ensureFolderIdByName(
  scope: BackupScope,
  accessToken: string,
  folderName: string
): Promise<string> {
  const existing = await findFolderIdByName(scope, accessToken, folderName);
  if (existing) return existing;

  const created = await driveJsonFetch<{ id: string }>(
    scope,
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  return created.id;
}

export async function findDriveBackupFileForScope(
  accessToken: string,
  scope: BackupScope
): Promise<DriveFileMetadata | null> {
  const { folderName, fileName } = getScopeTarget(scope);
  const folderId = await findFolderIdByName(scope, accessToken, folderName);
  if (folderId) {
    const scopedQ = `name = '${escapeDriveQueryValue(fileName)}' and '${escapeDriveQueryValue(folderId)}' in parents and trashed = false`;
    const scopedUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(scopedQ)}&spaces=drive&fields=files(id,name,modifiedTime,size,parents)&orderBy=modifiedTime desc&pageSize=5`;
    const scopedData = await driveJsonFetch<{ files?: DriveFileMetadata[] }>(
      scope,
      scopedUrl,
      accessToken
    );
    if (scopedData.files && scopedData.files.length > 0) {
      return scopedData.files[0];
    }
  }

  const globalQ = `name = '${escapeDriveQueryValue(fileName)}' and trashed = false`;
  const globalUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(globalQ)}&spaces=drive&fields=files(id,name,modifiedTime,size,parents)&orderBy=modifiedTime desc&pageSize=5`;
  const globalData = await driveJsonFetch<{ files?: DriveFileMetadata[] }>(
    scope,
    globalUrl,
    accessToken
  );
  return globalData.files?.[0] || null;
}

export async function buildScopedBackupPayload(
  authToken: string,
  scope: BackupScope
): Promise<ScopedBackupPayload> {
  const { snapshotEndpoint } = getScopeTarget(scope);

  if (scope.role === 'owner') {
    const raw = await apiFetch<OwnerBackupPayload>(snapshotEndpoint, {}, authToken);
    const schoolsCount = Array.isArray(raw.schools) ? raw.schools.length : 0;
    const principalsCount = Array.isArray(raw.principalUsers) ? raw.principalUsers.length : 0;
    const ownersCount = Array.isArray(raw.ownerUsers) ? raw.ownerUsers.length : 0;

    return {
      scope: 'owner',
      snapshotVersion: raw.snapshotVersion,
      authInitialized: raw.authInitialized,
      schools: Array.isArray(raw.schools) ? raw.schools : [],
      platformSettings: raw.platformSettings || {},
      ownerUsers: Array.isArray(raw.ownerUsers) ? raw.ownerUsers : [],
      principalUsers: Array.isArray(raw.principalUsers) ? raw.principalUsers : [],
      principalResetRequests: Array.isArray(raw.principalResetRequests)
        ? raw.principalResetRequests
        : [],
      platformAuditLogs: Array.isArray(raw.platformAuditLogs) ? raw.platformAuditLogs : [],
      revokedTokenIds: Array.isArray(raw.revokedTokenIds) ? raw.revokedTokenIds : [],
      backupFormat: 'najah-owner-drive-v2',
      exportedAt: new Date().toISOString(),
      summary: {
        schoolsCount,
        principalsCount,
        ownersCount,
      },
    };
  }

  const raw = await apiFetch<SchoolBackupPayload>(snapshotEndpoint, {}, authToken);
  const schoolUsers = Array.isArray(raw.schoolUsers) ? raw.schoolUsers : [];
  const teachersCount = schoolUsers.filter(
    (u) => u && typeof u === 'object' && (u as { role?: string }).role === 'teacher'
  ).length;
  const studentsCount = Array.isArray(raw.students) ? raw.students.length : 0;
  const classesCount = Array.isArray(raw.classSections) ? raw.classSections.length : 0;

  return {
    scope: 'school',
    schoolId: raw.schoolId || scope.schoolId,
    schoolName: raw.schoolName || scope.schoolName,
    snapshotVersion: raw.snapshotVersion,
    schoolSettings: raw.schoolSettings || {},
    schoolHomepage: raw.schoolHomepage || null,
    schoolAcademicYears: Array.isArray(raw.schoolAcademicYears) ? raw.schoolAcademicYears : [],
    schoolGrades: Array.isArray(raw.schoolGrades) ? raw.schoolGrades : [],
    classSections: Array.isArray(raw.classSections) ? raw.classSections : [],
    students: Array.isArray(raw.students) ? raw.students : [],
    schoolUsers,
    attendanceLogs: Array.isArray(raw.attendanceLogs) ? raw.attendanceLogs : [],
    attendance: raw.attendance || {},
    parentNotices: Array.isArray(raw.parentNotices) ? raw.parentNotices : [],
    schoolNews: Array.isArray(raw.schoolNews) ? raw.schoolNews : [],
    virtualClasses: Array.isArray(raw.virtualClasses) ? raw.virtualClasses : [],
    schoolAuditLogs: Array.isArray(raw.schoolAuditLogs) ? raw.schoolAuditLogs : [],
    backupFormat: 'najah-school-drive-v2',
    exportedAt: new Date().toISOString(),
    summary: {
      studentsCount,
      teachersCount,
      classesCount,
    },
  };
}

function buildMultipartUploadBody(
  metadata: Record<string, unknown>,
  jsonContent: string
): { contentType: string; body: string } {
  const boundary = `najah_drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${jsonContent}\r\n` +
    `--${boundary}--`;
  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body,
  };
}

export async function saveScopedBackupToGoogleDrive(
  authToken: string,
  accessToken: string,
  scope: BackupScope,
  knownFileId?: string | null
): Promise<DriveSyncSummary> {
  const { folderName, fileName } = getScopeTarget(scope);
  const payload = await buildScopedBackupPayload(authToken, scope);
  const jsonContent = JSON.stringify(payload, null, 2);

  let targetFileId = knownFileId || null;
  if (!targetFileId) {
    const existing = await findDriveBackupFileForScope(accessToken, scope);
    targetFileId = existing?.id || null;
  }

  let savedFile: DriveFileMetadata;
  let operation: 'created' | 'updated';

  if (targetFileId) {
    const multipart = buildMultipartUploadBody(
      {
        name: fileName,
        mimeType: 'application/json',
      },
      jsonContent
    );
    savedFile = await driveJsonFetch<DriveFileMetadata>(
      scope,
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(targetFileId)}?uploadType=multipart&fields=id,name,modifiedTime,size`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': multipart.contentType },
        body: multipart.body,
      }
    );
    operation = 'updated';
  } else {
    const folderId = await ensureFolderIdByName(scope, accessToken, folderName);
    const multipart = buildMultipartUploadBody(
      {
        name: fileName,
        mimeType: 'application/json',
        parents: [folderId],
      },
      jsonContent
    );
    savedFile = await driveJsonFetch<DriveFileMetadata>(
      scope,
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size,parents',
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': multipart.contentType },
        body: multipart.body,
      }
    );
    operation = 'created';
  }

  const modifiedTime = savedFile.modifiedTime || new Date().toISOString();
  const formattedTime = formatSyncDateTime(modifiedTime);

  // Persist last successful sync timestamp in localStorage
  const currentSettings = loadDriveBackupSettings(scope);
  saveDriveBackupSettings(scope, {
    ...currentSettings,
    lastSuccessfulBackupIso: modifiedTime,
    lastSuccessfulBackupLabel: formattedTime,
  });

  if (payload.scope === 'owner') {
    const schoolsCount = payload.summary?.schoolsCount ?? payload.schools.length;
    const principalsCount = payload.summary?.principalsCount ?? payload.principalUsers.length;
    return {
      scopeRole: 'owner',
      fileId: savedFile.id,
      fileName: savedFile.name || fileName,
      folderName,
      operation,
      modifiedTime,
      formattedTime,
      primaryCount: schoolsCount,
      secondaryCount: principalsCount,
      detailLabel: `${schoolsCount} مدارس · ${principalsCount} حساب مدير مدرسة`,
    };
  }

  const studentsCount = payload.summary?.studentsCount ?? payload.students.length;
  const teachersCount = payload.summary?.teachersCount ?? 0;
  return {
    scopeRole: 'school',
    fileId: savedFile.id,
    fileName: savedFile.name || fileName,
    folderName,
    operation,
    modifiedTime,
    formattedTime,
    primaryCount: studentsCount,
    secondaryCount: teachersCount,
    detailLabel: `${studentsCount} طالباً · ${teachersCount} معلماً`,
  };
}

export async function downloadScopedBackupFromGoogleDrive(
  accessToken: string,
  fileId: string,
  scope: BackupScope
): Promise<ScopedBackupPayload> {
  const { fileName } = getScopeTarget(scope);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (res.status === 401) {
    markDriveSessionExpired(scope, true);
    throw new Error('انتهت صلاحية جلسة Google Drive. يرجى تجديد الربط للمتابعة.');
  }

  if (!res.ok) {
    throw new Error(`تعذر تنزيل ملف ${fileName} من Google Drive (${res.status}).`);
  }

  let parsed: unknown;
  try {
    parsed = await res.json();
  } catch {
    throw new Error(`محتوى ملف ${fileName} غير صالح أو تالف.`);
  }

  return validateScopedBackupObject(parsed, scope);
}

export function validateScopedBackupObject(
  parsed: unknown,
  scope: BackupScope
): ScopedBackupPayload {
  const { fileName } = getScopeTarget(scope);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`محتوى ملف ${fileName} غير صالح.`);
  }

  const obj = parsed as Record<string, unknown>;

  if (scope.role === 'owner') {
    if (obj.scope === 'school') {
      throw new Error('غير مصرح باستعادة نسخة مدرسة داخل لوحة مالك المنصة.');
    }
    if (!Array.isArray(obj.schools)) {
      throw new Error(`بنية ملف ${fileName} لا تطابق نسخة مالك المنصة.`);
    }
    return parsed as OwnerBackupPayload;
  }

  if (obj.scope === 'owner') {
    throw new Error('ملف النسخة الاحتياطية يخص مالك المنصة ولا يمكن استعادته داخل المدرسة.');
  }
  if (
    (typeof obj.schoolId === 'string' && obj.schoolId !== scope.schoolId) ||
    (typeof obj.schoolName === 'string' && obj.schoolName !== scope.schoolName)
  ) {
    throw new Error('ملف النسخة الاحتياطية يخص مدرسة أخرى ولا يطابق مدرستك.');
  }
  if (!Array.isArray(obj.students) || !Array.isArray(obj.schoolUsers)) {
    throw new Error(`بنية ملف ${fileName} لا تطابق بيانات المدرسة.`);
  }
  return parsed as SchoolBackupPayload;
}

export async function applyScopedBackupToServer(
  authToken: string,
  scope: BackupScope,
  backup: ScopedBackupPayload
): Promise<{
  primaryCount: number;
  secondaryCount: number;
  summaryText: string;
}> {
  const { restoreEndpoint } = getScopeTarget(scope);

  if (scope.role === 'owner') {
    const res = await apiFetch<{
      ok: boolean;
      schoolsCount: number;
      principalsCount: number;
    }>(
      restoreEndpoint,
      {
        method: 'POST',
        body: JSON.stringify(backup),
      },
      authToken
    );
    return {
      primaryCount: res.schoolsCount,
      secondaryCount: res.principalsCount,
      summaryText: `${res.schoolsCount} مدارس · ${res.principalsCount} حساب مدير مدرسة`,
    };
  }

  const res = await apiFetch<{
    ok: boolean;
    studentsCount: number;
    teachersCount: number;
  }>(
    restoreEndpoint,
    {
      method: 'POST',
      body: JSON.stringify(backup),
    },
    authToken
  );
  return {
    primaryCount: res.studentsCount,
    secondaryCount: res.teachersCount,
    summaryText: `${res.studentsCount} طالباً · ${res.teachersCount} معلماً`,
  };
}
