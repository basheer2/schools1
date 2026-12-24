import React, { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import type { AuthSession } from '../types';
import {
  enrollDeviceBiometric,
  hasLocalBiometricKey,
  isBiometricSupported,
} from '../utils/biometrics';

interface BiometricEnrollCardProps {
  token: string;
  session: AuthSession;
  policyAllowed: boolean;
  serverRegistered?: boolean;
  onEnrolled?: (updatedSession: AuthSession) => void;
}

export const BiometricEnrollCard: React.FC<BiometricEnrollCardProps> = ({
  token,
  session,
  policyAllowed,
  serverRegistered,
  onEnrolled,
}) => {
  const [localReady, setLocalReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const supported = isBiometricSupported();

  useEffect(() => {
    let active = true;
    void hasLocalBiometricKey(session.schoolName, session.role, session.email).then((ok) => {
      if (active) setLocalReady(ok);
    });
    return () => {
      active = false;
    };
  }, [session.schoolName, session.role, session.email]);

  const isRegistered = Boolean((serverRegistered ?? session.biometricRegistered) && localReady);

  const handleEnroll = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const updatedUser = await enrollDeviceBiometric(
        token,
        session,
        `بصمة موثقة (${navigator.platform || 'المتصفح الحالي'})`
      );
      setLocalReady(true);
      setFeedback({
        type: 'ok',
        text: 'تم تفعيل وربط الدخول ببصمة الإصبع على هذا الجهاز بنجاح.',
      });
      onEnrolled?.(updatedUser);
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'تعذر تفعيل بصمة الإصبع على هذا الجهاز.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
      <div className="flex items-start gap-gutter-md">
        <div
          className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
            isRegistered
              ? 'bg-success-container text-on-success-container'
              : policyAllowed
                ? 'bg-light-primary-container text-light-on-primary-container'
                : 'bg-light-surface-container text-light-on-surface-variant'
          }`}
          aria-hidden="true"
        >
          <span className="material-symbols-outlined text-headline-sm">fingerprint</span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-title text-title-md text-light-on-surface">
              الدخول السريع ببصمة الإصبع
            </h3>
            <span
              className={`font-label text-label-sm ${
                !policyAllowed
                  ? 'text-error'
                  : isRegistered
                    ? 'text-light-secondary'
                    : 'text-light-on-surface-variant'
              }`}
            >
              {!policyAllowed
                ? 'معطل من إدارة المدرسة'
                : isRegistered
                  ? 'مفعلة على هذا الجهاز'
                  : 'متاحة للتفعيل'}
            </span>
          </div>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {!policyAllowed
              ? 'أوقف مدير المدرسة صلاحية الدخول بالبصمة لهذا الدور حالياً.'
              : isRegistered
                ? 'مفتاح التشفير غير القابل للاستخراج مخزن بأمان على جهازك ويمكنك تسجيل الدخول مباشرة بالبصمة.'
                : 'اربط جهازك الحالي بمفتاح تشفير حيوي (ECDSA P-256) لتسجيل الدخول دون كتابة كلمة المرور.'}
          </p>
          {feedback && (
            <p
              role="status"
              className={`font-label text-label-sm mt-1 ${
                feedback.type === 'ok' ? 'text-light-secondary' : 'text-error'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      </div>

      {policyAllowed && supported && (
        <button
          type="button"
          onClick={() => void handleEnroll()}
          disabled={busy}
          className={`inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
            isRegistered
              ? 'border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
              : 'bg-light-primary text-light-on-primary hover:bg-light-secondary'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            {isRegistered ? 'refresh' : 'fingerprint'}
          </span>
          <span>
            {busy
              ? 'جاري الربط المشفر...'
              : isRegistered
                ? 'إعادة ربط البصمة على هذا الجهاز'
                : 'تفعيل الدخول بالبصمة'}
          </span>
        </button>
      )}
    </section>
  );
};
