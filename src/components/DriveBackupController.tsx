import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DRIVE_TOKEN_CHECK_INTERVAL_MS,
  DRIVE_TOKEN_REFRESH_THRESHOLD_MS,
  authorizeGoogleDrive,
  getCachedDriveAccessToken,
  getDriveTokenRemainingMs,
  getSavedDriveEmail,
  getScopeDriveRuntimeState,
  getScopeTarget,
  hasStalePersistedDriveSession,
  isScheduledBackupDue,
  markDriveSessionExpired,
  refreshDriveAccessTokenSilently,
  saveScopedBackupToGoogleDrive,
  subscribeScopeDriveState,
  type BackupScope,
} from '../services/googleDriveSync';
import { emitSaveFeedback, subscribeSaveFeedback } from '../utils/feedbackBus';

interface DriveBackupControllerProps {
  token: string;
  scope: BackupScope;
}

export const DriveBackupController: React.FC<DriveBackupControllerProps> = ({
  token,
  scope,
}) => {
  const target = getScopeTarget(scope);
  const [runtime, setRuntime] = useState(() => getScopeDriveRuntimeState(scope));
  const [needsRenewAlert, setNeedsRenewAlert] = useState(false);
  const [pendingMissedBackup, setPendingMissedBackup] = useState(false);
  const [renewBusy, setRenewBusy] = useState(false);

  const debounceTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef(false);
  const pendingMissedBackupRef = useRef(false);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const markBackupPendingAndAlert = useCallback(() => {
    pendingMissedBackupRef.current = true;
    setPendingMissedBackup(true);
    setNeedsRenewAlert(true);
  }, []);

  const clearPendingBackupAndAlert = useCallback(() => {
    pendingMissedBackupRef.current = false;
    setPendingMissedBackup(false);
    setNeedsRenewAlert(false);
  }, []);

  // Keep runtime state synced with localStorage token cache & settings
  useEffect(() => {
    const initial = getScopeDriveRuntimeState(scope);
    setRuntime(initial);
    if (initial.connected) {
      setNeedsRenewAlert(false);
    }

    return subscribeScopeDriveState(scope, () => {
      const nextState = getScopeDriveRuntimeState(scope);
      setRuntime(nextState);
      if (nextState.connected) {
        setNeedsRenewAlert(false);
      } else if (nextState.silentRefreshBlocked) {
        setNeedsRenewAlert(true);
      }
    });
  }, [target.scopeKey]);

  const ensureValidAccessToken = useCallback(async (): Promise<string | null> => {
    const activeScope = scopeRef.current;
    const cached = getCachedDriveAccessToken(activeScope);
    if (cached) {
      const remaining = getDriveTokenRemainingMs(activeScope);
      if (remaining >= DRIVE_TOKEN_REFRESH_THRESHOLD_MS) {
        return cached;
      }
      // Proactively refresh silently if < 5 minutes left
      const state = getScopeDriveRuntimeState(activeScope);
      if (!state.silentRefreshBlocked) {
        const refreshed = await refreshDriveAccessTokenSilently(activeScope);
        return refreshed || cached;
      }
      return cached;
    }

    const state = getScopeDriveRuntimeState(activeScope);
    const savedEmail = getSavedDriveEmail(activeScope);
    if (!state.silentRefreshBlocked && savedEmail) {
      return await refreshDriveAccessTokenSilently(activeScope);
    }

    return null;
  }, []);

  const runSilentBackgroundBackup = useCallback(
    async (reason: 'auto-change' | 'scheduled' | 'resume') => {
      if (syncInFlightRef.current) return;
      const activeScope = scopeRef.current;

      syncInFlightRef.current = true;
      try {
        let accessToken = await ensureValidAccessToken();

        if (!accessToken) {
          markBackupPendingAndAlert();
          return;
        }

        try {
          await saveScopedBackupToGoogleDrive(token, accessToken, activeScope, null);
        } catch (err) {
          const isAuthError =
            getScopeDriveRuntimeState(activeScope).expired ||
            (err instanceof Error && err.message.includes('انتهت صلاحية'));

          if (!isAuthError) {
            throw err;
          }

          // Token may have just been invalidated externally: try one silent refresh before alerting
          const retryToken = await refreshDriveAccessTokenSilently(activeScope);
          if (!retryToken) {
            markDriveSessionExpired(activeScope, true);
            markBackupPendingAndAlert();
            return;
          }
          accessToken = retryToken;
          await saveScopedBackupToGoogleDrive(token, accessToken, activeScope, null);
        }

        clearPendingBackupAndAlert();
        emitSaveFeedback('success', 'تمت المزامنة التلقائية مع Google Drive', {
          title:
            reason === 'scheduled'
              ? 'نسخ احتياطي مجدول'
              : reason === 'resume'
                ? 'استئناف المزامنة السحابية'
                : 'مزامنة سحابية تلقائية',
          playSound: false,
        });
      } catch (err) {
        const latest = getScopeDriveRuntimeState(activeScope);
        if (
          latest.silentRefreshBlocked ||
          (err instanceof Error && err.message.includes('انتهت صلاحية'))
        ) {
          markBackupPendingAndAlert();
        }
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [clearPendingBackupAndAlert, ensureValidAccessToken, markBackupPendingAndAlert, token]
  );

  // 1. Proactive Silent Renewal Timer (checks every 1 minute; refreshes if < 5 min left or expired with saved email)
  useEffect(() => {
    const checkTokenExpiration = async () => {
      const activeScope = scopeRef.current;
      const state = getScopeDriveRuntimeState(activeScope);

      if (state.silentRefreshBlocked) {
        return;
      }

      if (state.connected) {
        const remainingMs = getDriveTokenRemainingMs(activeScope);
        if (remainingMs < DRIVE_TOKEN_REFRESH_THRESHOLD_MS) {
          await refreshDriveAccessTokenSilently(activeScope);
        }
        return;
      }

      const savedEmail = getSavedDriveEmail(activeScope);
      if (
        savedEmail &&
        (state.settings.autoSyncOnChange ||
          state.settings.scheduledBackupEnabled ||
          hasStalePersistedDriveSession(activeScope))
      ) {
        await refreshDriveAccessTokenSilently(activeScope);
      }
    };

    void checkTokenExpiration();
    const intervalId = window.setInterval(() => {
      void checkTokenExpiration();
    }, DRIVE_TOKEN_CHECK_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [target.scopeKey]);

  // 2. Smart Auto-Sync with 10-second Debounce on matching scope mutations
  useEffect(() => {
    const unsubscribe = subscribeSaveFeedback((ev) => {
      if (ev.type !== 'success' || !ev.mutationPath) return;

      // Strictly filter mutations matching ONLY the active role's scope
      const path = ev.mutationPath;
      if (path.includes('/cloud-')) return;

      const activeScope = scopeRef.current;
      const matchesScope =
        activeScope.role === 'owner'
          ? path.startsWith('/api/owner/')
          : path.startsWith('/api/principal/') ||
            path.startsWith('/api/teacher/') ||
            path.startsWith('/api/control/');

      if (!matchesScope) return;

      const state = getScopeDriveRuntimeState(activeScope);
      if (!state.settings.autoSyncOnChange) return;

      if (state.silentRefreshBlocked && !getCachedDriveAccessToken(activeScope)) {
        markBackupPendingAndAlert();
        return;
      }

      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        void runSilentBackgroundBackup('auto-change');
      }, 10_000);
    });

    return () => {
      unsubscribe();
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [markBackupPendingAndAlert, runSilentBackgroundBackup, target.scopeKey]);

  // 3. Scheduled Backup Timer (checks every 20 seconds while dashboard is open)
  useEffect(() => {
    const checkSchedule = () => {
      const activeScope = scopeRef.current;
      const state = getScopeDriveRuntimeState(activeScope);
      if (!state.settings.scheduledBackupEnabled) return;

      if (!isScheduledBackupDue(state.settings, Date.now())) return;

      if (state.silentRefreshBlocked && !getCachedDriveAccessToken(activeScope)) {
        markBackupPendingAndAlert();
        return;
      }

      void runSilentBackgroundBackup('scheduled');
    };

    checkSchedule();
    const intervalId = window.setInterval(checkSchedule, 20_000);
    return () => window.clearInterval(intervalId);
  }, [markBackupPendingAndAlert, runSilentBackgroundBackup, target.scopeKey]);

  const handleRenewSession = async () => {
    const activeScope = scopeRef.current;
    const hadPendingBackup =
      pendingMissedBackupRef.current ||
      pendingMissedBackup ||
      (runtime.settings.scheduledBackupEnabled &&
        isScheduledBackupDue(runtime.settings, Date.now()));

    setRenewBusy(true);
    try {
      await authorizeGoogleDrive(activeScope, true);
      setNeedsRenewAlert(false);

      if (hadPendingBackup) {
        await runSilentBackgroundBackup('resume');
      } else {
        emitSaveFeedback('success', 'تم تجديد جلسة Google Drive واستئناف النسخ التلقائي بنجاح.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تجديد جلسة Google Drive.';
      emitSaveFeedback('error', msg);
    } finally {
      setRenewBusy(false);
    }
  };

  // Display fallback warning banner ONLY if silent refresh was blocked, access revoked,
  // or a pending auto-backup could not refresh silently
  const showExpiredBanner = runtime.silentRefreshBlocked || needsRenewAlert;

  if (!showExpiredBanner) return null;

  return (
    <div
      role="alert"
      className="w-full bg-amber-50 border-b border-amber-300 text-amber-950 px-gutter-md py-2.5 shadow-xs no-print"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={renewBusy}
          onClick={() => void handleRenewSession()}
          className="flex items-center gap-2 text-right font-label text-label-md hover:underline cursor-pointer disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-title-lg text-amber-700 shrink-0" aria-hidden="true">
            warning
          </span>
          <span>
            انتهت جلسة Google Drive، اضغط هنا لتجديد الربط واستئناف النسخ التلقائي
          </span>
        </button>

        <button
          type="button"
          disabled={renewBusy}
          onClick={() => void handleRenewSession()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white hover:bg-amber-700 font-label text-label-sm cursor-pointer disabled:opacity-60 shrink-0"
        >
          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
            refresh
          </span>
          <span>{renewBusy ? 'جاري التجديد...' : 'تجديد الربط الآن'}</span>
        </button>
      </div>
    </div>
  );
};
