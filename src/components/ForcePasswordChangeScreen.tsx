import React, { useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type { AuthSession } from '../types';
import { BrandLogo } from './BrandLogo';

interface ForcePasswordChangeScreenProps {
  token: string;
  session: AuthSession;
  onPasswordChanged: (nextToken: string, updatedSession: AuthSession) => void;
  onLogout: () => void;
}

export const ForcePasswordChangeScreen: React.FC<ForcePasswordChangeScreenProps> = ({
  token,
  session,
  onPasswordChanged,
  onLogout,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isTemporaryReset = session.passwordResetReason === 'temporary_reset';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentPassword) {
      setErrorMsg(
        isTemporaryReset
          ? 'يرجى إدخال كلمة المرور المؤقتة الحالية.'
          : 'يرجى إدخال كلمة المرور المبدئية الحالية.'
      );
      return;
    }
    if (
      newPassword.length < 8 ||
      !/[A-Za-z\u0600-\u06FF]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      setErrorMsg('يجب أن تكون كلمة المرور الجديدة 8 أحرف على الأقل وتحتوي على حروف وأرقام.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('تأكيد كلمة المرور غير متطابق.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg(
        isTemporaryReset
          ? 'كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور المؤقتة.'
          : 'كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور المبدئية.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; token: string; user: AuthSession }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            currentPassword,
            newPassword,
          }),
        },
        token
      );
      onPasswordChanged(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'تعذر تحديث كلمة المرور.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] bg-light-surface flex items-center justify-center p-gutter-lg">
      <div className="w-full max-w-xl bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl shadow-md flex flex-col gap-gutter-lg">
        <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <BrandLogo />
            <div className="flex flex-col">
              <span className="font-title text-title-lg text-light-primary">
                تأمين حساب {session.role === 'principal' ? 'مدير المدرسة' : session.title}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {session.schoolName} · {session.email}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-headline-md text-light-secondary" aria-hidden="true">
            password
          </span>
        </div>

        <div
          role="status"
          className="p-gutter-md rounded-lg bg-light-primary-container text-light-on-primary-container flex items-start gap-gutter-sm"
        >
          <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
            verified_user
          </span>
          <div className="flex flex-col gap-1">
            <span className="font-title text-title-md">
              {isTemporaryReset
                ? 'تم تسجيل الدخول بكلمة مرور مؤقتة — تعيين كلمة مرور جديدة إجباري'
                : 'تغيير كلمة المرور المبدئية إجباري عند الدخول الأول'}
            </span>
            <p className="font-body text-body-sm">
              {isTemporaryReset
                ? 'سجّلت الدخول باستخدام كلمة المرور المؤقتة الصادرة من مالك المنصة. يرجى تعيين كلمة مرور جديدة دائمة الآن لتأمين حساب مدرستك قبل المتابعة.'
                : 'لضمان استقلالية وخصوصية مدرستك بالكامل، يجب تعيين كلمة مرور خاصة بك الآن؛ ولا يحق لمالك المنصة الاطلاع عليها أو تعديلها بعد هذه الخطوة.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface">
              {isTemporaryReset ? 'كلمة المرور المؤقتة الحالية' : 'كلمة المرور المبدئية الحالية'}
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="أدخل كلمة المرور التي سجلت بها الدخول الآن"
              className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface">
              كلمة المرور الجديدة (8 أحرف فأكثر · حروف وأرقام)
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="مثال: Najah#2026School"
              className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md text-light-on-surface">
              تأكيد كلمة المرور الجديدة
            </span>
            <input
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="أعد كتابة كلمة المرور الجديدة"
              className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
              className="w-4 h-4 rounded text-light-primary"
            />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              إظهار كلمات المرور أثناء الكتابة
            </span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm">
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                lock_reset
              </span>
              <span>{submitting ? 'جاري التشفير والحفظ...' : 'حفظ كلمة المرور ودخول لوحة التحكم'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-gutter-md py-3 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
            >
              تسجيل الخروج
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
