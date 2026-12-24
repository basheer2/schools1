import React from 'react';
import { Globe } from 'lucide-react';
import { useLocale } from '../contexts/LocaleContext';
import { CURRENCY_ORDER, type CurrencyCode } from '../utils/localization';

interface LanguageSwitcherProps {
  variant?: 'dark' | 'light';
  showCurrency?: boolean;
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'dark',
  showCurrency = false,
  compact = false,
}) => {
  const { lang, setLang, currency, setCurrency, t } = useLocale();

  const isDark = variant === 'dark';

  const containerCls = isDark
    ? 'bg-dark-surface-container border border-dark-outline-variant'
    : 'bg-light-surface-container-low border border-light-outline-variant';

  const activeBtnCls = isDark
    ? 'bg-dark-primary text-dark-on-primary'
    : 'bg-light-primary text-light-on-primary';

  const idleBtnCls = isDark
    ? 'text-dark-on-surface-variant hover:text-dark-on-surface'
    : 'text-light-on-surface-variant hover:text-light-on-surface';

  const selectCls = isDark
    ? 'bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface'
    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface';

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      {showCurrency && (
        <select
          aria-label={t('app.currencyLabel')}
          title={t('app.currencyConvertedHint')}
          value={currency}
          onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
          className={`h-7 px-2 rounded-md font-label text-label-sm tabular-nums cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus:ring-1 focus:ring-light-primary ${selectCls}`}
        >
          {CURRENCY_ORDER.map((code) => (
            <option key={code} value={code} className="text-slate-900 bg-white">
              {code === 'YER'
                ? lang === 'ar'
                  ? 'ر.ي (YER)'
                  : 'YER'
                : code === 'SAR'
                  ? lang === 'ar'
                    ? 'ر.س (SAR)'
                    : 'SAR'
                  : lang === 'ar'
                    ? '$ (USD)'
                    : 'USD'}
            </option>
          ))}
        </select>
      )}

      <div
        role="group"
        aria-label={lang === 'ar' ? 'تغيير اللغة' : 'Switch language'}
        className={`inline-flex items-center rounded-md p-0.5 whitespace-nowrap shrink-0 ${containerCls}`}
      >
        <Globe
          className={`w-3.5 h-3.5 mx-1 shrink-0 ${isDark ? 'text-dark-secondary' : 'text-light-primary'} ${compact ? 'hidden sm:block' : ''}`}
          aria-hidden="true"
        />
        <button
          type="button"
          onClick={() => setLang('ar')}
          aria-pressed={lang === 'ar'}
          className={`px-2 py-0.5 rounded text-[11px] font-bold leading-5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            lang === 'ar' ? activeBtnCls : idleBtnCls
          }`}
        >
          العربية
        </button>
        <button
          type="button"
          onClick={() => setLang('en')}
          aria-pressed={lang === 'en'}
          className={`px-2 py-0.5 rounded text-[11px] font-bold leading-5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            lang === 'en' ? activeBtnCls : idleBtnCls
          }`}
        >
          English
        </button>
      </div>
    </div>
  );
};
