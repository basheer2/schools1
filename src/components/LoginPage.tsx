import React, { useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type { AuthSession, UserRole } from '../types';
import { authenticateWithBiometric, hasLocalBiometricKey } from '../utils/biometrics';
import { BrandLogo } from './BrandLogo';
import { useLocale } from '../contexts/LocaleContext';

interface LoginPageProps {
  authNotice?: string;
  resetToken?: string;
  onClearResetToken?: () => void;
  onPasswordResetComplete?: (message: string) => void;
  onLoginSuccess: (token: string, session: AuthSession) => void;
  onBackToPortal: () => void;
}

interface AuthStatusResponse {
  initialized: boolean;
  envPasscodeConfigured: boolean;
  schools: { id: string; name: string }[];
}

const ROLE_META: Record<
  UserRole,
  {
    label: string;
    icon: string;
    defaultIdentifier: string;
    description: string;
    hint: string;
  }
> = {
  student: {
    label: 'طالب',
    icon: 'person',
    defaultIdentifier: 'STU-2024-88412',
    description: 'دخول الطالب: يوسف بن خالد المنصور',
    hint: 'الرقم الأكاديمي أو البريد المدرسي',
  },
  parent: {
    label: 'ولي الأمر',
    icon: 'family_restroom',
    defaultIdentifier: 'parent.mansour@najah-edu.sa',
    description: 'متابعة الأبناء: أ. خالد بن عبدالله المنصور',
    hint: 'البريد الإلكتروني المسجل لولي الأمر',
  },
  teacher: {
    label: 'معلم',
    icon: 'cast_for_education',
    defaultIdentifier: 'tariq.physics@alnoor.najah-edu.sa',
    description: 'دخول المعلم: أ. طارق الحربي (الفيزياء)',
    hint: 'البريد الوظيفي للمعلم',
  },
  control: {
    label: 'الكنترول',
    icon: 'fact_check',
    defaultIdentifier: 'fahad.control@alnoor.najah-edu.sa',
    description: 'دخول مدير الكنترول: أ. فهد الدوسري',
    hint: 'بريد مسؤول الكنترول والاختبارات',
  },
  principal: {
    label: 'مدير المدرسة',
    icon: 'admin_panel_settings',
    defaultIdentifier: 'principal@alnoor.najah-edu.sa',
    description: 'إدارة المدرسة: أ. سليمان بن عبدالعزيز العلي',
    hint: 'بريد مدير المدرسة أو الوكيل المعتمد',
  },
  owner: {
    label: 'مالك المنصة',
    icon: 'domain',
    defaultIdentifier: 'owner@najah-edu.sa',
    description: 'الإدارة العليا للمنصة السحابية',
    hint: 'بريد مالك المنصة المركزي',
  },
};

export const LoginPage: React.FC<LoginPageProps> = ({
  authNotice,
  resetToken,
  onClearResetToken,
  onPasswordResetComplete,
  onLoginSuccess,
  onBackToPortal,
}) => {
  const { t, isEn, localizeRoleShort } = useLocale();
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [activeSchools, setActiveSchools] = useState<{ id: string; name: string }[]>([]);

  // First-run setup state
  const [useUnifiedSetupPass, setUseUnifiedSetupPass] = useState(true);
  const [unifiedPass, setUnifiedPass] = useState('');
  const [ownerPass, setOwnerPass] = useState('');
  const [principalPass, setPrincipalPass] = useState('');
  const [controlPass, setControlPass] = useState('');
  const [teacherPass, setTeacherPass] = useState('');
  const [parentPass, setParentPass] = useState('');
  const [studentPass, setStudentPass] = useState('');
  const [setupError, setSetupError] = useState('');
  const [setupSubmitting, setSetupSubmitting] = useState(false);

  // Login form state
  const [role, setRole] = useState<UserRole>('student');
  const [selectedSchoolName, setSelectedSchoolName] = useState('مدرسة النور النموذجية الثانوية');
  const [identifier, setIdentifier] = useState(ROLE_META.student.defaultIdentifier);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Biometric auth mode state
  const [authMode, setAuthMode] = useState<'password' | 'biometric'>('password');
  const [bioPolicy, setBioPolicy] = useState<{ allowBiometricLogin: boolean; roleAllowed: boolean }>({
    allowBiometricLogin: true,
    roleAllowed: true,
  });
  const [localBioReady, setLocalBioReady] = useState(false);

  // Forgot password state (Gmail SMTP reset link + optional principal->owner notice)
  const [forgotMode, setForgotMode] = useState(false);
  const [recoveryMethod, setRecoveryMethod] = useState<'email' | 'owner_notice'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetResponseMsg, setResetResponseMsg] = useState('');

  // Token-based Set New Password state (?reset_token=...)
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPasswords, setShowResetPasswords] = useState(false);
  const [resetTokenSubmitting, setResetTokenSubmitting] = useState(false);
  const [resetTokenError, setResetTokenError] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch<AuthStatusResponse>('/api/auth/status')
      .then((res) => {
        if (!active) return;
        setInitialized(res.initialized);
        setActiveSchools(res.schools);
        if (res.schools[0]) {
          setSelectedSchoolName(res.schools[0].name);
        }
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('تعذر الاتصال بخادم المصادقة.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (role === 'owner') {
      setBioPolicy({ allowBiometricLogin: false, roleAllowed: false });
      setAuthMode('password');
      return;
    }
    let active = true;
    const qs = new URLSearchParams({ schoolName: selectedSchoolName, role });
    apiFetch<{ allowBiometricLogin: boolean; roleAllowed: boolean }>(
      `/api/auth/biometric/policy?${qs.toString()}`
    )
      .then((res) => {
        if (!active) return;
        setBioPolicy(res);
        if (!res.roleAllowed) {
          setAuthMode('password');
        }
      })
      .catch(() => {
        if (active) setBioPolicy({ allowBiometricLogin: false, roleAllowed: false });
      });
    return () => {
      active = false;
    };
  }, [selectedSchoolName, role]);

  useEffect(() => {
    if (role === 'owner') {
      setLocalBioReady(false);
      return;
    }
    let active = true;
    void hasLocalBiometricKey(selectedSchoolName, role, identifier).then((ok) => {
      if (active) setLocalBioReady(ok);
    });
    return () => {
      active = false;
    };
  }, [selectedSchoolName, role, identifier]);

  const handleSelectRole = (nextRole: UserRole) => {
    setRole(nextRole);
    setIdentifier(ROLE_META[nextRole].defaultIdentifier);
    setPassword('');
    setErrorMsg('');
    setForgotMode(false);
    setResetSent(false);
    setResetError('');
    setResetResponseMsg('');
    if (nextRole !== 'principal') {
      setRecoveryMethod('email');
    }
    if (nextRole === 'owner') {
      setAuthMode('password');
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError('');

    const payload = useUnifiedSetupPass
      ? {
          ownerPassword: unifiedPass.trim(),
          principalPassword: unifiedPass.trim(),
          controlPassword: unifiedPass.trim(),
          teacherPassword: unifiedPass.trim(),
          parentPassword: unifiedPass.trim(),
          studentPassword: unifiedPass.trim(),
        }
      : {
          ownerPassword: ownerPass.trim(),
          principalPassword: principalPass.trim(),
          controlPassword: controlPass.trim(),
          teacherPassword: teacherPass.trim(),
          parentPassword: parentPass.trim(),
          studentPassword: studentPass.trim(),
        };

    if (
      payload.ownerPassword.length < 6 ||
      payload.principalPassword.length < 6 ||
      payload.controlPassword.length < 6 ||
      payload.teacherPassword.length < 6 ||
      payload.parentPassword.length < 6 ||
      payload.studentPassword.length < 6
    ) {
      setSetupError('يجب أن تكون كلمة المرور 6 أحرف على الأقل لكل حساب.');
      return;
    }

    setSetupSubmitting(true);
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInitialized(true);
      setPassword('');
    } catch (err) {
      setSetupError(err instanceof ApiError ? err.message : 'تعذر إتمام الإعداد الأولي.');
    } finally {
      setSetupSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorMsg('يرجى إدخال المعرف الأكاديمي أو البريد الإلكتروني.');
      return;
    }

    if (authMode === 'biometric') {
      setErrorMsg('');
      setSubmitting(true);
      try {
        const res = await authenticateWithBiometric({
          schoolName: selectedSchoolName,
          role,
          identifier: cleanId,
        });
        onLoginSuccess(res.token, res.user);
      } catch (err) {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'تعذر التحقق عبر بصمة الإصبع.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setErrorMsg('يرجى إدخال كلمة المرور.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthSession }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          password,
          role,
          schoolName: selectedSchoolName,
        }),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'تعذر التحقق من بيانات الدخول.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanResetInput = resetEmail.trim();

    if (role === 'principal' && recoveryMethod === 'owner_notice') {
      if (!cleanResetInput) {
        setResetError('يرجى إدخال معرف مدير المدرسة.');
        return;
      }
      setResetError('');
      setResetSubmitting(true);
      try {
        const res = await apiFetch<{ ok: boolean; routedTo: string; message: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({
              mode: 'owner_notice',
              identifier: cleanResetInput,
              role,
              schoolName: selectedSchoolName,
              note: resetNote.trim(),
            }),
          }
        );
        setResetResponseMsg(res.message);
        setResetSent(true);
      } catch (err) {
        setResetError(
          err instanceof ApiError ? err.message : 'تعذر إرسال الإشعار لمالك المنصة.'
        );
      } finally {
        setResetSubmitting(false);
      }
      return;
    }

    if (!cleanResetInput || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanResetInput)) {
      setResetError('يرجى إدخال البريد الإلكتروني المسجل بشكل صحيح.');
      return;
    }

    setResetError('');
    setResetSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          email: cleanResetInput,
        }),
      });
      setResetResponseMsg(
        res.message || 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين'
      );
      setResetSent(true);
    } catch (err) {
      setResetError(
        err instanceof ApiError ? err.message : 'تعذر إرسال رابط إعادة تعيين كلمة المرور.'
      );
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleResetTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetToken) return;
    const cleanNewPass = resetNewPassword.trim();
    const cleanConfirmPass = resetConfirmPassword.trim();

    if (
      cleanNewPass.length < 8 ||
      !/[A-Za-z\u0600-\u06FF]/.test(cleanNewPass) ||
      !/[0-9]/.test(cleanNewPass)
    ) {
      setResetTokenError('كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.');
      return;
    }
    if (cleanNewPass !== cleanConfirmPass) {
      setResetTokenError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setResetTokenError('');
    setResetTokenSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken,
          newPassword: cleanNewPass,
        }),
      });
      setResetNewPassword('');
      setResetConfirmPassword('');
      setShowResetPasswords(false);
      setForgotMode(false);
      setResetSent(false);
      setPassword('');
      onPasswordResetComplete?.(
        res.message || 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.'
      );
    } catch (err) {
      setResetTokenError(
        err instanceof ApiError
          ? err.message
          : 'تعذر تحديث كلمة المرور. يرجى التأكد من صلاحية الرابط.'
      );
    } finally {
      setResetTokenSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-45px)] bg-light-surface grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Right Column (RTL): Login / First-Run Setup Form */}
      <div className="lg:col-span-6 bg-light-surface-container-lowest flex flex-col justify-between p-gutter-lg md:p-12 lg:p-16 border-l border-light-outline-variant">
        {/* Top Row: Brand + Back to Portal */}
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <BrandLogo />
            <div className="flex flex-col">
              <span className="font-title text-title-lg text-light-primary leading-tight">
                {isEn ? 'Najah Platform' : 'منصة نجاح'}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {isEn ? 'Secure Sign-In Portal' : 'بوابة الدخول المحمية'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToPortal}
            className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container-low font-label text-label-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isEn ? 'arrow_back' : 'arrow_forward'}
            </span>
            <span>{isEn ? 'Back to Portal' : 'العودة لبوابة النتائج'}</span>
          </button>
        </div>

        {/* Center Form Container */}
        <div className="w-full max-w-md mx-auto my-gutter-xl flex flex-col gap-gutter-lg">
          {authNotice && (
            <div
              role="status"
              className="px-gutter-md py-3 rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-label-sm flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">lock</span>
              <span>{authNotice}</span>
            </div>
          )}

          {resetToken ? (
            /* Reset Password via Single-Use Email Token */
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm">
                  <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                    lock_reset
                  </span>
                  <span>رابط استعادة آمن لمرة واحدة</span>
                </div>
                <h1 className="font-headline text-headline-md text-light-on-surface mt-1">
                  إعادة تعيين كلمة المرور الجديدة
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  أدخل كلمة المرور الجديدة لحسابك. يُشترط أن لا تقل عن 8 أحرف وتحتوي على حروف وأرقام.
                </p>
              </div>

              <form onSubmit={(e) => void handleResetTokenSubmit(e)} className="flex flex-col gap-gutter-md" noValidate>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    كلمة المرور الجديدة
                  </span>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                    <input
                      type={showResetPasswords ? 'text' : 'password'}
                      required
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="8 أحرف فأكثر (حروف وأرقام)"
                      className="w-full pr-10 pl-11 py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPasswords((prev) => !prev)}
                      aria-label={showResetPasswords ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-3 text-light-outline hover:text-light-on-surface cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {showResetPasswords ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    تأكيد كلمة المرور الجديدة
                  </span>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                      aria-hidden="true"
                    >
                      verified_user
                    </span>
                    <input
                      type={showResetPasswords ? 'text' : 'password'}
                      required
                      value={resetConfirmPassword}
                      onChange={(e) => setResetConfirmPassword(e.target.value)}
                      placeholder="أعد إدخال كلمة المرور الجديدة"
                      className="w-full pr-10 pl-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                    />
                  </div>
                </label>

                {resetTokenError && (
                  <div
                    role="alert"
                    className="px-gutter-md py-3 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">error</span>
                      <span>{resetTokenError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClearResetToken?.();
                        setResetTokenError('');
                        setForgotMode(true);
                        setRecoveryMethod('email');
                        setResetSent(false);
                      }}
                      className="self-start underline font-label text-label-sm cursor-pointer"
                    >
                      طلب رابط إعادة تعيين جديد
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-gutter-sm pt-1">
                  <button
                    type="submit"
                    disabled={resetTokenSubmitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-gutter-lg py-3 rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">check_circle</span>
                    <span>{resetTokenSubmitting ? 'جاري التحديث والحفظ...' : 'حفظ كلمة المرور الجديدة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResetTokenError('');
                      setResetNewPassword('');
                      setResetConfirmPassword('');
                      onClearResetToken?.();
                    }}
                    className="px-gutter-md py-3 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </div>
          ) : loadingStatus ? (
            <div className="py-12 text-center font-body text-body-md text-light-on-surface-variant">
              جاري التحقق من حالة الأمان...
            </div>
          ) : !initialized ? (
            /* First-Run Server Bootstrap Form */
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  تفعيل حسابات المنصة (الإعداد الأولي)
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لضمان عدم وصول أي مستخدم إلى لوحات التحكم تلقائياً، عيّن كلمات المرور المشفرة للحسابات قبل بدء التشغيل. يُقفل هذا الإعداد تلقائياً بعد الحفظ.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useUnifiedSetupPass}
                  onChange={(e) => setUseUnifiedSetupPass(e.target.checked)}
                  className="w-4 h-4 rounded text-light-primary"
                />
                <span className="font-label text-label-sm text-light-on-surface">
                  تعيين كلمة مرور واحدة مبدئياً للأدوار الأربعة (يمكن تغييرها لاحقاً من لوحة الإدارة)
                </span>
              </label>

              <form onSubmit={handleSetupSubmit} className="flex flex-col gap-gutter-md">
                {useUnifiedSetupPass ? (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md">كلمة المرور المبدئية (6 أحرف فأكثر)</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={unifiedPass}
                      onChange={(e) => setUnifiedPass(e.target.value)}
                      placeholder="أدخل كلمة مرور قوية"
                      className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                    />
                  </label>
                ) : (
                  <>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور مالك المنصة (owner@najah-edu.sa)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={ownerPass}
                        onChange={(e) => setOwnerPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور مدير المدرسة (principal@alnoor.najah-edu.sa)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={principalPass}
                        onChange={(e) => setPrincipalPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور مدير الكنترول (fahad.control@alnoor.najah-edu.sa)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={controlPass}
                        onChange={(e) => setControlPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور المعلم (tariq.physics@alnoor.najah-edu.sa)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={teacherPass}
                        onChange={(e) => setTeacherPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور ولي الأمر (parent.mansour@najah-edu.sa)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={parentPass}
                        onChange={(e) => setParentPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm">كلمة مرور الطالب (STU-2024-88412)</span>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={studentPass}
                        onChange={(e) => setStudentPass(e.target.value)}
                        className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                  </>
                )}

                {setupError && (
                  <div
                    role="alert"
                    className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm"
                  >
                    {setupError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={setupSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-3.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">verified_user</span>
                  <span>{setupSubmitting ? 'جاري التشفير والحفظ...' : 'تفعيل الحسابات والمتابعة لتسجيل الدخول'}</span>
                </button>
              </form>
            </div>
          ) : !forgotMode ? (
            <>
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                  {t('login.title')}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {isEn
                    ? 'The server verifies your credentials and role permissions before granting dashboard access.'
                    : 'يتحقق النظام من صحة بياناتك وصلاحيتك على الخادم قبل السماح بدخول أي لوحة تحكم.'}
                </p>
              </div>

              {/* Role Switcher */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  {isEn ? 'Select Role' : 'الصلاحية المطلوبة'}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-xs p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  {(['student', 'parent', 'teacher', 'control', 'principal', 'owner'] as UserRole[]).map((item) => {
                    const active = role === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handleSelectRole(item)}
                        className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md font-label text-label-sm transition-colors cursor-pointer ${
                          active
                            ? 'bg-light-primary text-light-on-primary shadow-sm'
                            : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-lowest'
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {ROLE_META[item].icon}
                        </span>
                        <span className="whitespace-nowrap">{localizeRoleShort(item)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Auth Method Toggle (Password vs Fingerprint) */}
              {role !== 'owner' && (
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('password');
                        setErrorMsg('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md font-label text-label-sm cursor-pointer transition-colors ${
                        authMode === 'password'
                          ? 'bg-light-primary text-light-on-primary shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">lock</span>
                      <span>{t('login.password')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!bioPolicy.roleAllowed}
                      onClick={() => {
                        setAuthMode('biometric');
                        setErrorMsg('');
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md font-label text-label-sm transition-colors ${
                        !bioPolicy.roleAllowed
                          ? 'opacity-45 cursor-not-allowed text-light-on-surface-variant'
                          : authMode === 'biometric'
                            ? 'bg-light-secondary text-light-on-secondary shadow-sm cursor-pointer'
                            : 'text-light-on-surface-variant hover:text-light-on-surface cursor-pointer'
                      }`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">fingerprint</span>
                      <span>{isEn ? 'Biometric' : 'بصمة الإصبع'}</span>
                    </button>
                  </div>
                  {!bioPolicy.roleAllowed && (
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      الدخول ببصمة الإصبع لهذا الدور متوقف حالياً من إعدادات مدير المدرسة.
                    </span>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
                {role !== 'owner' && (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">{t('lookup.school')}</span>
                    <div className="relative flex items-center">
                      <span
                        className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                        aria-hidden="true"
                      >
                        domain
                      </span>
                      <select
                        value={selectedSchoolName}
                        onChange={(e) => setSelectedSchoolName(e.target.value)}
                        className="w-full pr-10 pl-8 py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                      >
                        {activeSchools.map((school) => (
                          <option key={school.id} value={school.name}>
                            {school.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                )}

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface">
                    {ROLE_META[role].hint}
                  </span>
                  <div className="relative flex items-center">
                    <span
                      className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                      aria-hidden="true"
                    >
                      badge
                    </span>
                    <input
                      type="text"
                      dir="ltr"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={ROLE_META[role].defaultIdentifier}
                      className="w-full pr-10 pl-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md text-right focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                    />
                  </div>
                </label>

                {authMode === 'password' ? (
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-light-on-surface">{t('login.password')}</span>
                    <div className="relative flex items-center">
                      <span
                        className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                        aria-hidden="true"
                      >
                        lock
                      </span>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="أدخل كلمة المرور الخاصة بالحساب"
                        className="w-full pr-10 pl-11 py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-3 text-light-outline hover:text-light-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                          {showPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </label>
                ) : (
                  <div className="p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-start gap-gutter-sm">
                    <span
                      className={`material-symbols-outlined text-headline-sm shrink-0 ${
                        localBioReady ? 'text-light-secondary' : 'text-light-primary'
                      }`}
                      aria-hidden="true"
                    >
                      fingerprint
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-light-on-surface">
                        {localBioReady
                          ? 'مفتاح بصمة هذا الجهاز جاهز للتحقق'
                          : 'التحقق عبر بصمة الجهاز المربوط'}
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {localBioReady
                          ? 'سيتم توقيع التحدي التشفيري من مفتاح الجهاز المخزن بأمان والتحقق منه على الخادم.'
                          : 'تأكد من تفعيل بصمة الإصبع أولاً من داخل حسابك بعد تسجيل الدخول بكلمة المرور لمرة واحدة.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {ROLE_META[role].description}
                  </span>
                  {authMode === 'password' && (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setRecoveryMethod('email');
                        setResetEmail(identifier.includes('@') ? identifier : '');
                        setResetNote('');
                        setResetError('');
                        setResetResponseMsg('');
                        setResetSent(false);
                      }}
                      className="font-label text-label-sm text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {t('login.forgot')}
                    </button>
                  )}
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">error</span>
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3.5 rounded-lg font-label text-label-lg shadow-sm disabled:opacity-50 transition-colors cursor-pointer ${
                    authMode === 'biometric'
                      ? 'bg-light-secondary text-light-on-secondary hover:bg-light-primary'
                      : 'bg-light-primary text-light-on-primary hover:bg-light-secondary'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {authMode === 'biometric' ? 'fingerprint' : 'login'}
                  </span>
                  <span>
                    {submitting
                      ? isEn ? 'Verifying...' : 'جاري التحقق...'
                      : authMode === 'biometric'
                        ? isEn
                          ? `Biometric Sign In (${localizeRoleShort(role)})`
                          : `الدخول بالبصمة (${localizeRoleShort(role)})`
                        : `${t('login.submit')} (${localizeRoleShort(role)})`}
                  </span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <h1 className="font-headline text-headline-md text-light-on-surface">استعادة كلمة المرور</h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {recoveryMethod === 'owner_notice' && role === 'principal'
                    ? 'إرسال إشعار مباشر إلى لوحة تحكم مالك المنصة لإصدار كلمة مرور مؤقتة لمدير المدرسة.'
                    : 'أدخل بريدك الإلكتروني المسجل وسنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور صالحاً لمدة 30 دقيقة.'}
                </p>
              </div>

              {role === 'principal' && !resetSent && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('email');
                      setResetEmail(identifier.includes('@') ? identifier : '');
                      setResetError('');
                    }}
                    className={`py-2 px-2 rounded-md font-label text-label-sm cursor-pointer transition-colors ${
                      recoveryMethod === 'email'
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    رابط عبر البريد الإلكتروني
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('owner_notice');
                      setResetEmail(identifier || ROLE_META.principal.defaultIdentifier);
                      setResetError('');
                    }}
                    className={`py-2 px-2 rounded-md font-label text-label-sm cursor-pointer transition-colors ${
                      recoveryMethod === 'owner_notice'
                        ? 'bg-light-primary text-light-on-primary shadow-sm'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    إشعار مالك المنصة
                  </button>
                </div>
              )}

              {resetSent ? (
                <div
                  role="status"
                  className="p-gutter-lg rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant flex flex-col gap-gutter-sm"
                >
                  <div className="flex items-center gap-2 font-title text-title-md">
                    <span className="material-symbols-outlined" aria-hidden="true">mark_email_read</span>
                    <span>
                      {recoveryMethod === 'owner_notice' && role === 'principal'
                        ? 'تم إرسال الإشعار إلى لوحة مالك المنصة'
                        : 'تحقق من بريدك الإلكتروني'}
                    </span>
                  </div>
                  <p className="font-body text-body-md">
                    {resetResponseMsg || 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين'}
                  </p>
                  {recoveryMethod === 'email' && (
                    <p className="font-body text-body-sm opacity-90">
                      يرجى مراجعة صندوق الوارد أو مجلد الرسائل غير المرغوب فيها (Spam) والضغط على الرابط خلال 30 دقيقة.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setResetSent(false);
                      setPassword('');
                    }}
                    className="self-start mt-2 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    العودة لتسجيل الدخول
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleForgotSubmit(e)} className="flex flex-col gap-gutter-md">
                  {role === 'principal' && recoveryMethod === 'owner_notice' ? (
                    <>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">المدرسة</span>
                        <select
                          value={selectedSchoolName}
                          onChange={(e) => setSelectedSchoolName(e.target.value)}
                          className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                        >
                          {activeSchools.map((school) => (
                            <option key={school.id} value={school.name}>
                              {school.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          البريد أو معرف مدير المدرسة
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder={ROLE_META.principal.defaultIdentifier}
                          className="w-full px-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-right focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-md text-light-on-surface">
                          ملاحظة لمالك المنصة (اختياري)
                        </span>
                        <input
                          type="text"
                          maxLength={240}
                          value={resetNote}
                          onChange={(e) => setResetNote(e.target.value)}
                          placeholder="مثال: أرجو إصدار كلمة مرور مؤقتة لحساب مدير المدرسة"
                          className="w-full px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md focus:border-light-primary focus:outline-none"
                        />
                      </label>
                    </>
                  ) : (
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-md text-light-on-surface">
                        البريد الإلكتروني المسجل للحساب
                      </span>
                      <div className="relative flex items-center">
                        <span
                          className="material-symbols-outlined absolute right-3 text-light-outline text-title-lg pointer-events-none"
                          aria-hidden="true"
                        >
                          mail
                        </span>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="name@najah-edu.sa"
                          className="w-full pr-10 pl-gutter-md py-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-md text-right focus:border-light-primary focus:ring-2 focus:ring-light-primary-container focus:outline-none"
                        />
                      </div>
                    </label>
                  )}

                  {resetError && (
                    <div
                      role="alert"
                      className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">error</span>
                      <span>{resetError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="submit"
                      disabled={resetSubmitting}
                      className="flex-1 inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        {role === 'principal' && recoveryMethod === 'owner_notice' ? 'campaign' : 'send'}
                      </span>
                      <span>
                        {resetSubmitting
                          ? 'جاري التحقق والإرسال...'
                          : role === 'principal' && recoveryMethod === 'owner_notice'
                            ? 'إرسال إشعار لمالك المنصة'
                            : 'إرسال رابط إعادة التعيين'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotMode(false)}
                      className="px-gutter-md py-3 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-md cursor-pointer"
                    >
                      رجوع
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-center sm:text-right font-body text-body-sm text-light-on-surface-variant">
          © 2026 منصة نجاح التعليمية — جميع اللوحات محمية بالتحقق من الهوية والصلاحية.
        </div>
      </div>

      {/* Left Column (RTL): Institutional Showcase Panel */}
      <div className="lg:col-span-6 bg-dark-surface text-dark-on-surface p-gutter-lg md:p-12 lg:p-16 flex flex-col justify-between gap-gutter-xl">
        <div className="flex flex-col gap-gutter-lg my-auto">
          <div className="inline-flex items-center gap-2 self-start font-label text-label-sm text-dark-secondary">
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">shield_lock</span>
            <span>نظام صلاحيات متعدد الأدوار (RBAC)</span>
          </div>

          <h2 className="font-display text-headline-lg md:text-display-lg-mobile text-dark-on-surface text-balance">
            وصول مخصص وآمن لكل مستخدم حسب دوره في المدرسة والمنصة
          </h2>
          <p className="font-body text-body-lg text-dark-on-surface-variant max-w-prose">
            لا يمكن لأي مستخدم فتح لوحة الطالب أو المعلم أو الكنترول أو مالك المنصة إلا بعد التحقق من بيانات الدخول وتطابق الصلاحية على الخادم.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-md">
            {[
              {
                icon: 'admin_panel_settings',
                title: 'لوحة مدير المدرسة الشاملة',
                desc: 'إدارة حسابات وصلاحيات المدرسة، الشعب الدراسية، وإعدادات الطالب والفصل.',
              },
              {
                icon: 'family_restroom',
                title: 'بوابة أولياء الأمور',
                desc: 'متابعة نتائج الأبناء، الحضور، السلوك، وتقديم الأعذار ومراسلة المدرسة.',
              },
              {
                icon: 'cast_for_education',
                title: 'صلاحية المعلم والكنترول',
                desc: 'إدارة الفصول المباشرة، التحضير، ورصد محصلة أعمال السنة والاختبارات.',
              },
              {
                icon: 'domain',
                title: 'صلاحية مالك المنصة',
                desc: 'إدارة المدارس المشتركة، الحسابات المركزية، الصلاحيات، وإعدادات المنصة.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="p-gutter-md rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-gutter-xs"
              >
                <span className="material-symbols-outlined text-headline-sm text-dark-secondary" aria-hidden="true">
                  {feat.icon}
                </span>
                <h3 className="font-title text-title-md text-dark-on-surface">{feat.title}</h3>
                <p className="font-body text-body-sm text-dark-on-surface-variant">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-gutter-lg border-t border-dark-outline-variant grid grid-cols-3 gap-gutter-md">
          <div className="flex flex-col">
            <span className="font-headline text-headline-md text-dark-primary tabular-nums">scrypt</span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">تشفير كلمات المرور</span>
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-headline-md text-dark-secondary tabular-nums">RBAC</span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">فصل كامل للصلاحيات</span>
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-headline-md text-dark-primary tabular-nums">HMAC</span>
            <span className="font-body text-body-sm text-dark-on-surface-variant">جلسات موثقة بالذاكرة</span>
          </div>
        </div>
      </div>
    </div>
  );
};
