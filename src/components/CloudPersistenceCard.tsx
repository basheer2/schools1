import React, { useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import {
  SCHEDULE_INTERVAL_OPTIONS,
  applyScopedBackupToServer,
  authorizeGoogleDrive,
  buildScopedBackupPayload,
  clearDriveAccessToken,
  downloadScopedBackupFromGoogleDrive,
  findDriveBackupFileForScope,
  formatSyncDateTime,
  getScopeDriveRuntimeState,
  getScopeTarget,
  loadDriveBackupSettings,
  saveDriveBackupSettings,
  saveScopedBackupToGoogleDrive,
  subscribeScopeDriveState,
  validateScopedBackupObject,
  type BackupScheduleInterval,
  type BackupScope,
  type DriveBackupSettings,
  type DriveFileMetadata,
  type DriveSyncSummary,
  type ScopedBackupPayload,
} from '../services/googleDriveSync';
import { emitSaveFeedback } from '../utils/feedbackBus';

interface CloudPersistenceCardProps {
  token: string;
  scope: BackupScope;
  onRestored: () => Promise<void> | void;
}

type PendingConfirmation =
  | {
      kind: 'overwrite-drive';
      existingFile: DriveFileMetadata;
      accessToken: string;
    }
  | {
      kind: 'restore-from-drive';
      file: DriveFileMetadata;
      backup: ScopedBackupPayload;
      summaryText: string;
    }
  | {
      kind: 'restore-from-file';
      fileName: string;
      backup: ScopedBackupPayload;
      summaryText: string;
    };

function summarizeScopedPayload(payload: ScopedBackupPayload): string {
  if (payload.scope === 'owner') {
    const schoolsCount = Array.isArray(payload.schools) ? payload.schools.length : 0;
    const principalsCount = Array.isArray(payload.principalUsers)
      ? payload.principalUsers.length
      : 0;
    return `${schoolsCount} مدارس · ${principalsCount} حساب مدير مدرسة`;
  }
  const studentsCount = Array.isArray(payload.students) ? payload.students.length : 0;
  const teachersCount = Array.isArray(payload.schoolUsers)
    ? payload.schoolUsers.filter(
        (u) => u && typeof u === 'object' && (u as { role?: string }).role === 'teacher'
      ).length
    : 0;
  return `${studentsCount} طالباً · ${teachersCount} معلماً`;
}

export const CloudPersistenceCard: React.FC<CloudPersistenceCardProps> = ({
  token,
  scope,
  onRestored,
}) => {
  const target = getScopeTarget(scope);
  const [runtime, setRuntime] = useState(() => getScopeDriveRuntimeState(scope));
  const [settingsDraft, setSettingsDraft] = useState<DriveBackupSettings>(() =>
    loadDriveBackupSettings(scope)
  );
  const [lastSync, setLastSync] = useState<DriveSyncSummary | null>(null);
  const [existingDriveFile, setExistingDriveFile] = useState<DriveFileMetadata | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRuntime(getScopeDriveRuntimeState(scope));
    setSettingsDraft(loadDriveBackupSettings(scope));
    setExistingDriveFile(null);
    setLastSync(null);
    return subscribeScopeDriveState(scope, () => {
      const latest = getScopeDriveRuntimeState(scope);
      setRuntime(latest);
      setSettingsDraft((prev) => ({
        ...prev,
        lastSuccessfulBackupIso: latest.settings.lastSuccessfulBackupIso,
        lastSuccessfulBackupLabel: latest.settings.lastSuccessfulBackupLabel,
        lastAccountEmail: latest.settings.lastAccountEmail,
      }));
    });
  }, [target.scopeKey]);

  const handleSaveBackupSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const latestStored = loadDriveBackupSettings(scope);
    const saved = saveDriveBackupSettings(scope, {
      ...latestStored,
      autoSyncOnChange: settingsDraft.autoSyncOnChange,
      scheduledBackupEnabled: settingsDraft.scheduledBackupEnabled,
      scheduleInterval: settingsDraft.scheduleInterval,
      dailyBackupTime: settingsDraft.dailyBackupTime || '23:00',
      scheduleEnabledAtIso: settingsDraft.scheduledBackupEnabled
        ? latestStored.scheduleEnabledAtIso || new Date().toISOString()
        : null,
    });
    setSettingsDraft(saved);
    const msg = 'تم حفظ إعدادات النسخ الاحتياطي التلقائي والمجدول في المتصفح بنجاح.';
    setErrorMessage('');
    setStatusMessage(msg);
    emitSaveFeedback('success', msg);
  };

  const handleConnectOrRenewDrive = async () => {
    setBusy(true);
    setErrorMessage('');
    try {
      const accessToken = await authorizeGoogleDrive(scope, true);
      const found = await findDriveBackupFileForScope(accessToken, scope);
      setExistingDriveFile(found);
      const msg = found
        ? `تم ربط وتجديد جلسة Google Drive بنجاح — توجد نسخة (${target.fileName}) بتاريخ ${formatSyncDateTime(found.modifiedTime)}.`
        : `تم ربط وتجديد جلسة Google Drive بنجاح في نطاق (${target.folderName}).`;
      setStatusMessage(msg);
      emitSaveFeedback('success', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إتمام الربط مع Google Drive.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectGoogleDrive = () => {
    clearDriveAccessToken(scope);
    setExistingDriveFile(null);
    setPendingConfirmation(null);
    setErrorMessage('');
    setStatusMessage('تم فصل ارتباط حساب Google Drive من هذه الجلسة.');
  };

  const executeDriveSave = async (accessToken: string, fileIdToPatch?: string | null) => {
    const summary = await saveScopedBackupToGoogleDrive(token, accessToken, scope, fileIdToPatch);
    setLastSync(summary);
    setExistingDriveFile({
      id: summary.fileId,
      name: summary.fileName,
      modifiedTime: summary.modifiedTime,
    });
    const opLabel = summary.operation === 'updated' ? 'تحديث' : 'إنشاء وحفظ';
    const msg = `تم ${opLabel} ملف ${summary.fileName} داخل مجلد "${summary.folderName}" على Google Drive بنجاح · وقت المزامنة: ${summary.formattedTime} (${summary.detailLabel}).`;
    setStatusMessage(msg);
    emitSaveFeedback('success', msg);
  };

  const handleManualSyncToDrive = async () => {
    setBusy(true);
    setErrorMessage('');
    try {
      const accessToken = await authorizeGoogleDrive(scope, false);
      const found = await findDriveBackupFileForScope(accessToken, scope);
      setExistingDriveFile(found);

      if (found) {
        setPendingConfirmation({
          kind: 'overwrite-drive',
          existingFile: found,
          accessToken,
        });
        return;
      }

      await executeDriveSave(accessToken, null);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'تعذر حفظ ومزامنة البيانات في Google Drive.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    setBusy(true);
    setErrorMessage('');
    try {
      const accessToken = await authorizeGoogleDrive(scope, false);
      const found = await findDriveBackupFileForScope(accessToken, scope);
      setExistingDriveFile(found);

      if (!found) {
        const msg = `لم يتم العثور على ملف ${target.fileName} في حساب Google Drive المرتبط بعد.`;
        setErrorMessage(msg);
        emitSaveFeedback('error', msg);
        return;
      }

      const backup = await downloadScopedBackupFromGoogleDrive(accessToken, found.id, scope);
      setPendingConfirmation({
        kind: 'restore-from-drive',
        file: found,
        backup,
        summaryText: summarizeScopedPayload(backup),
      });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'تعذرت قراءة النسخة الاحتياطية من Google Drive.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPendingAction = async () => {
    if (!pendingConfirmation) return;
    const action = pendingConfirmation;
    setBusy(true);
    setErrorMessage('');
    try {
      if (action.kind === 'overwrite-drive') {
        await executeDriveSave(action.accessToken, action.existingFile.id);
        setPendingConfirmation(null);
      } else if (action.kind === 'restore-from-drive') {
        const res = await applyScopedBackupToServer(token, scope, action.backup);
        setPendingConfirmation(null);
        const restoredAt = formatSyncDateTime(new Date());
        const msg = `تمت استعادة البيانات من Google Drive بنجاح (${res.summaryText}) · وقت الاستعادة: ${restoredAt}.`;
        setStatusMessage(msg);
        emitSaveFeedback('success', msg);
        await onRestored();
      } else if (action.kind === 'restore-from-file') {
        const res = await applyScopedBackupToServer(token, scope, action.backup);
        setPendingConfirmation(null);
        const msg = `تم استيراد واستعادة الملف (${action.fileName}) بنجاح (${res.summaryText}).`;
        setStatusMessage(msg);
        emitSaveFeedback('success', msg);
        await onRestored();
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'تعذر إتمام العملية المطلوبة.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBusy(true);
    setErrorMessage('');
    try {
      const snapshot = await buildScopedBackupPayload(token, scope);
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = target.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      emitSaveFeedback('success', `تم تنزيل ملف ${target.fileName} بنجاح.`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'تعذر تصدير النسخة الاحتياطية.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage('');
    try {
      const text = await file.text();
      const rawParsed = JSON.parse(text) as unknown;
      const validated = validateScopedBackupObject(rawParsed, scope);
      setPendingConfirmation({
        kind: 'restore-from-file',
        fileName: file.name,
        backup: validated,
        summaryText: summarizeScopedPayload(validated),
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ملف النسخة الاحتياطية غير صالح أو لا يطابق نطاق صلاحياتك.';
      setErrorMessage(msg);
      emitSaveFeedback('error', msg);
    }
  };

  const connectionStatusBadge = runtime.connected
    ? {
        label: runtime.accountInfo?.emailAddress
          ? `متصل (${runtime.accountInfo.emailAddress})`
          : runtime.settings.lastAccountEmail
            ? `متصل (${runtime.settings.lastAccountEmail})`
            : 'متصل بحساب Google Drive',
        cls: 'bg-light-secondary-container text-light-on-secondary-container border-light-secondary/30',
        icon: 'cloud_done',
      }
    : runtime.expired
      ? {
          label: 'انتهت الجلسة — يلزم التجديد',
          cls: 'bg-amber-100 text-amber-900 border-amber-300',
          icon: 'warning',
        }
      : {
          label: 'غير متصل بعد',
          cls: 'bg-light-surface-container-low text-light-on-surface-variant border-light-outline-variant',
          icon: 'cloud_off',
        };

  return (
    <section
      aria-label="إعدادات النسخ الاحتياطي التلقائي (Google Drive)"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
    >
      {/* Header & Status Badges */}
      <div className="flex flex-wrap items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
        <div className="flex flex-col gap-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-headline-sm text-light-primary" aria-hidden="true">
              add_to_drive
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              إعدادات النسخ الاحتياطي التلقائي (Google Drive)
            </h2>
          </div>

          <p className="font-body text-body-sm text-light-on-surface-variant">
            {scope.role === 'owner'
              ? 'نطاق معزول لمالك المنصة فقط: يحفظ قائمة المدارس، باقات الاشتراك، الإعدادات العامة، وحسابات مدراء المدارس الأساسية (مع حجب تام لبيانات الطلاب والدرجات والمعلمين الداخلية).'
              : `نطاق معزول لمدرسة (${scope.schoolName}) فقط: يحفظ الطلاب، المعلمين، الفصول، الدرجات، وسجلات الحضور الخاصة بهذه المدرسة حصراً عبر حساب Google Drive المستقل للمدرسة.`}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-label text-label-sm ${connectionStatusBadge.cls}`}
            >
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                {connectionStatusBadge.icon}
              </span>
              <span>{connectionStatusBadge.label}</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm tabular-nums">
              <span className="material-symbols-outlined text-label-lg text-light-primary" aria-hidden="true">
                schedule
              </span>
              <span>آخر نسخة ناجحة: {runtime.settings.lastSuccessfulBackupLabel}</span>
            </span>

            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-light-surface-container-low text-light-on-surface-variant font-label text-label-sm">
              <span>المجلد: {target.folderName}</span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-mono text-xs">
                {target.fileName}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConnectOrRenewDrive()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-light-outline bg-white text-slate-800 hover:bg-slate-50 shadow-xs font-label text-label-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span>ربط / تجديد جلسة Google Drive</span>
          </button>

          {runtime.connected && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDisconnectGoogleDrive}
              className="px-3 py-2 rounded-lg border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap"
            >
              فك الارتباط
            </button>
          )}
        </div>
      </div>

      {/* Auto-Sync & Scheduled Backup Configuration Form */}
      <form
        onSubmit={handleSaveBackupSettings}
        className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-md"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {/* Toggle 1: Auto-sync on change (10s debounce) */}
          <div className="p-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-title-sm text-light-on-surface">
                تفعيل النسخ الاحتياطي التلقائي عند إضافة أو تعديل البيانات
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                يرفع النسخة تلقائياً في الخلفية بعد 10 ثوانٍ من آخر تعديل دون نوافذ منبثقة.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settingsDraft.autoSyncOnChange}
              onClick={() =>
                setSettingsDraft((prev) => ({
                  ...prev,
                  autoSyncOnChange: !prev.autoSyncOnChange,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                settingsDraft.autoSyncOnChange ? 'bg-light-primary' : 'bg-light-outline'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  settingsDraft.autoSyncOnChange ? '-translate-x-6' : '-translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Toggle 2: Scheduled Backup */}
          <div className="p-3 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-title-sm text-light-on-surface">
                تفعيل النسخ الاحتياطي المجدول حسب الوقت
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                يفحص التوقيت دورياً ويرفع النسخة تلقائياً عند حلول الموعد المحدد.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settingsDraft.scheduledBackupEnabled}
              onClick={() =>
                setSettingsDraft((prev) => ({
                  ...prev,
                  scheduledBackupEnabled: !prev.scheduledBackupEnabled,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                settingsDraft.scheduledBackupEnabled ? 'bg-light-primary' : 'bg-light-outline'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  settingsDraft.scheduledBackupEnabled ? '-translate-x-6' : '-translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Schedule Interval Dropdown & Daily Time Picker */}
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="flex flex-wrap items-end gap-gutter-md">
            <label className="flex flex-col gap-1 min-w-[200px]">
              <span className="font-label text-label-sm text-light-on-surface">
                الفاصل الزمني للجدولة
              </span>
              <select
                value={settingsDraft.scheduleInterval}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    scheduleInterval: e.target.value as BackupScheduleInterval,
                  }))
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                {SCHEDULE_INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {settingsDraft.scheduleInterval === 'daily' && (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface">
                  وقت النسخ اليومي المحدد
                </span>
                <input
                  type="time"
                  dir="ltr"
                  value={settingsDraft.dailyBackupTime}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({
                      ...prev,
                      dailyBackupTime: e.target.value || '23:00',
                    }))
                  }
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-mono text-sm tabular-nums"
                />
              </label>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-light-secondary text-light-on-secondary hover:opacity-95 font-label text-label-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              save
            </span>
            <span>حفظ الإعدادات</span>
          </button>
        </div>
      </form>

      {/* Manual Sync / Restore & Local JSON Controls */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleManualSyncToDrive()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cloud_upload
            </span>
            <span>حفظ ومزامنة في Google Drive</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRestoreFromDrive()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cloud_download
            </span>
            <span>استعادة النسخة من Google Drive</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              download
            </span>
            <span>تصدير نسخة محلية (JSON)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleImportBackup(e)}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              upload_file
            </span>
            <span>استيراد ملف JSON</span>
          </button>
        </div>
      </div>

      {lastSync && (
        <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant tabular-nums">
          <span>
            تفاصيل آخر نسخة مرفوعة: <strong className="text-light-on-surface">{lastSync.detailLabel}</strong>
          </span>
          {existingDriveFile?.modifiedTime && (
            <>
              <span aria-hidden="true">·</span>
              <span>تاريخ الملف على Drive: {formatSyncDateTime(existingDriveFile.modifiedTime)}</span>
            </>
          )}
        </div>
      )}

      {statusMessage && !errorMessage && (
        <div
          role="status"
          className="px-3 py-2.5 rounded-lg bg-light-secondary-container/40 border border-light-secondary/30 font-body text-body-sm text-light-secondary flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
            check_circle
          </span>
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-3 py-2.5 rounded-lg bg-error-container text-on-error-container font-body text-body-sm flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
            error
          </span>
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Confirmation Dialog before Overwriting Drive Backup or Restoring Live Data */}
      {pendingConfirmation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد عملية النسخ الاحتياطي"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xl p-5 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="material-symbols-outlined text-headline-sm text-light-primary shrink-0" aria-hidden="true">
                {pendingConfirmation.kind === 'overwrite-drive' ? 'cloud_sync' : 'restore'}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md text-light-on-surface">
                  {pendingConfirmation.kind === 'overwrite-drive'
                    ? 'تأكيد تحديث النسخة في Google Drive'
                    : 'تأكيد استعادة البيانات'}
                </h3>
                {pendingConfirmation.kind === 'overwrite-drive' ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    يوجد ملف سابق باسم{' '}
                    <strong dir="ltr" className="font-mono text-xs text-light-on-surface">
                      {pendingConfirmation.existingFile.name}
                    </strong>{' '}
                    في Google Drive (آخر تعديل:{' '}
                    {formatSyncDateTime(pendingConfirmation.existingFile.modifiedTime)}). هل تريد
                    تحديثه واستبدال محتواه بالبيانات الحالية ضمن هذا النطاق؟
                  </p>
                ) : (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    سيتم استعادة البيانات من{' '}
                    <strong>
                      {pendingConfirmation.kind === 'restore-from-drive'
                        ? `Google Drive (${formatSyncDateTime(pendingConfirmation.file.modifiedTime)})`
                        : pendingConfirmation.fileName}
                    </strong>{' '}
                    والتي تحتوي على ({pendingConfirmation.summaryText}). هل تريد المتابعة؟
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPendingConfirmation(null)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-sm cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmPendingAction()}
                className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer disabled:opacity-50"
              >
                {busy
                  ? 'جاري التنفيذ...'
                  : pendingConfirmation.kind === 'overwrite-drive'
                    ? 'تأكيد التحديث والمزامنة'
                    : 'تأكيد الاستعادة الفورية'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
