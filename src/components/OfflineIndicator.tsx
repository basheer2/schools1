import React from 'react';
import { useLocale } from '../contexts/LocaleContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { lang, dir } = useLocale();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      dir={dir}
      className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:start-4 z-50 safe-area-bottom-offset no-print flex items-center justify-center sm:justify-start gap-2 rounded-xl bg-amber-600 px-4 py-2.5 font-label text-label-sm text-white shadow-lg"
    >
      <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse shrink-0" aria-hidden="true" />
      <span>
        {lang === 'ar'
          ? 'وضع عدم الاتصال — يتم استخدام البيانات المحفوظة مؤقتاً.'
          : 'Offline mode — showing cached data.'}
      </span>
    </div>
  );
};
