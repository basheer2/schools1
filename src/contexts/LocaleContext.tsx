import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translate, type TranslationKey } from '../i18n/translations';
import {
  formatMoney,
  getCurrencySymbol,
  localizeAppreciation,
  localizeDuration,
  localizeGrade,
  localizePaymentType,
  localizeSemester,
  localizeStage,
  localizeSubject,
  ROLE_LABELS_EN,
  ROLE_SHORT_EN,
  type AppLanguage,
  type CurrencyCode,
} from '../utils/localization';

const LANG_STORAGE_KEY = 'najah_lang';
const CURRENCY_STORAGE_KEY = 'najah_currency';

const ROLE_LABELS_AR: Record<string, string> = {
  student: 'لوحة الطالب',
  parent: 'بوابة ولي الأمر',
  teacher: 'لوحة المعلم',
  control: 'لوحة الكنترول',
  principal: 'لوحة مدير المدرسة',
  owner: 'لوحة مالك المنصة',
};

const ROLE_SHORT_AR: Record<string, string> = {
  student: 'طالب',
  parent: 'ولي الأمر',
  teacher: 'معلم',
  control: 'الكنترول',
  principal: 'مدير المدرسة',
  owner: 'مالك المنصة',
};

interface LocaleContextValue {
  lang: AppLanguage;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  isEn: boolean;
  currency: CurrencyCode;
  currencySymbol: string;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  setCurrency: (next: CurrencyCode) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  formatMoney: (amountYer: number, overrideCurrency?: CurrencyCode) => string;
  localizeGrade: (grade: string) => string;
  localizeAppreciation: (label: string) => string;
  localizeStage: (stage: string) => string;
  localizeSemester: (semester: string) => string;
  localizePaymentType: (type: string) => string;
  localizeDuration: (duration: string) => string;
  localizeSubject: (subject: string) => string;
  localizeRoleTitle: (role: string) => string;
  localizeRoleShort: (role: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readInitialLang(): AppLanguage {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    // ignore storage errors
  }
  return 'ar';
}

function readInitialCurrency(): CurrencyCode {
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (saved === 'YER' || saved === 'SAR' || saved === 'USD') return saved;
  } catch {
    // ignore storage errors
  }
  return 'YER';
}

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => readInitialLang());
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => readInitialCurrency());

  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    document.body.dir = dir;
  }, [lang, dir]);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const setCurrency = useCallback((next: CurrencyCode) => {
    setCurrencyState(next);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const value = useMemo<LocaleContextValue>(() => {
    const t = (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(lang, key, params);

    return {
      lang,
      dir,
      isRtl: lang === 'ar',
      isEn: lang === 'en',
      currency,
      currencySymbol: getCurrencySymbol(currency, lang),
      setLang,
      toggleLang,
      setCurrency,
      t,
      formatMoney: (amountYer: number, overrideCurrency?: CurrencyCode) =>
        formatMoney(amountYer, overrideCurrency || currency, lang),
      localizeGrade: (grade: string) => localizeGrade(grade, lang),
      localizeAppreciation: (label: string) => localizeAppreciation(label, lang),
      localizeStage: (stage: string) => localizeStage(stage, lang),
      localizeSemester: (semester: string) => localizeSemester(semester, lang),
      localizePaymentType: (type: string) => localizePaymentType(type, lang),
      localizeDuration: (duration: string) => localizeDuration(duration, lang),
      localizeSubject: (subject: string) => localizeSubject(subject, lang),
      localizeRoleTitle: (role: string) =>
        lang === 'ar' ? ROLE_LABELS_AR[role] || role : ROLE_LABELS_EN[role] || role,
      localizeRoleShort: (role: string) =>
        lang === 'ar' ? ROLE_SHORT_AR[role] || role : ROLE_SHORT_EN[role] || role,
    };
  }, [lang, dir, currency, setLang, toggleLang, setCurrency]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error('useLocale must be used inside LocaleProvider');
  }
  return ctx;
}
