import React, { useState } from 'react';
import { useLocale } from '../contexts/LocaleContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'light',
  compact = false,
}) => {
  const { lang, dir } = useLocale();
  const { isInstallable, isInstalled, isIOS, isNative, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Hide inside standalone PWA or compiled Capacitor native app
  if (isInstalled || isNative) {
    return null;
  }

  const label = lang === 'ar' ? (compact ? 'تثبيت' : 'تثبيت التطبيق') : (compact ? 'Install' : 'Install App');
  const btnClasses =
    variant === 'dark'
      ? 'inline-flex items-center gap-1.5 rounded-lg bg-[#0f766e] px-2.5 py-1.5 font-label text-label-sm text-white hover:bg-[#115e59] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex items-center gap-1.5 rounded-lg border border-[#0f766e]/40 bg-[#0f766e]/10 px-3 min-h-[40px] py-1.5 font-label text-label-sm text-[#0f766e] hover:bg-[#0f766e] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={() => void install()} className={btnClasses}>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          download_for_offline
        </span>
        <span>{label}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={btnClasses}>
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            ios_share
          </span>
          <span>{label}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-guide-title"
            dir={dir}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-light-outline-variant"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-10 h-10 rounded-xl bg-[#0f766e] text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined" aria-hidden="true">school</span>
                </div>
                <div>
                  <h3 id="ios-install-guide-title" className="font-headline text-title-lg text-light-on-surface">
                    {lang === 'ar' ? 'تثبيت منصة نجاح على iPhone / iPad' : 'Install Najah on iPhone / iPad'}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {lang === 'ar' ? 'خطوات سريعة عبر متصفح Safari' : 'Quick steps via Safari'}
                  </p>
                </div>
              </div>
              <ol className="space-y-2.5 font-body text-body-md text-light-on-surface my-4 list-decimal list-inside">
                <li>
                  {lang === 'ar'
                    ? 'اضغط على زر المشاركة (Share) في شريط أدوات Safari.'
                    : 'Tap the Share button in the Safari toolbar.'}
                </li>
                <li>
                  {lang === 'ar'
                    ? 'مرر للأسفل واختر "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {lang === 'ar'
                    ? 'اضغط على "إضافة" لتشغيل منصة نجاح كتطبيق مستقل.'
                    : 'Tap "Add" to launch Najah as a standalone app.'}
                </li>
              </ol>
              <button
                type="button"
                data-close-modal="true"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[#0f766e] py-2.5 font-label text-label-md text-white hover:bg-[#115e59] transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'فهمت، إغلاق' : 'Got it, Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
