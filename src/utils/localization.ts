export type AppLanguage = 'ar' | 'en';
export type CurrencyCode = 'YER' | 'SAR' | 'USD';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbolAr: string;
  symbolEn: string;
  labelAr: string;
  labelEn: string;
  /** Conversion factor from 1 YER to this currency (display conversion). */
  rateFromYer: number;
  decimals: number;
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  YER: {
    code: 'YER',
    symbolAr: 'ر.ي',
    symbolEn: 'YER',
    labelAr: 'ريال يمني (YER)',
    labelEn: 'Yemeni Riyal (YER)',
    rateFromYer: 1,
    decimals: 0,
  },
  SAR: {
    code: 'SAR',
    symbolAr: 'ر.س',
    symbolEn: 'SAR',
    labelAr: 'ريال سعودي (SAR)',
    labelEn: 'Saudi Riyal (SAR)',
    // Approximate reference rate: 1 SAR ≈ 142 YER
    rateFromYer: 1 / 142,
    decimals: 0,
  },
  USD: {
    code: 'USD',
    symbolAr: '$',
    symbolEn: 'USD',
    labelAr: 'دولار أمريكي (USD)',
    labelEn: 'US Dollar (USD)',
    // Approximate reference rate: 1 USD ≈ 535 YER
    rateFromYer: 1 / 535,
    decimals: 0,
  },
};

export const CURRENCY_ORDER: CurrencyCode[] = ['YER', 'SAR', 'USD'];

export function convertFromYer(amountYer: number, targetCurrency: CurrencyCode): number {
  const safe = Number.isFinite(amountYer) ? amountYer : 0;
  if (targetCurrency === 'YER') return Math.round(safe);
  const meta = CURRENCY_META[targetCurrency];
  const converted = safe * meta.rateFromYer;
  if (meta.decimals === 0) return Math.round(converted);
  const factor = 10 ** meta.decimals;
  return Math.round(converted * factor) / factor;
}

export function getCurrencySymbol(currency: CurrencyCode, lang: AppLanguage): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.YER;
  return lang === 'ar' ? meta.symbolAr : meta.symbolEn;
}

export function formatMoney(
  amountYer: number,
  currency: CurrencyCode = 'YER',
  lang: AppLanguage = 'ar'
): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.YER;
  const converted = convertFromYer(amountYer, currency);
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  const symbol = getCurrencySymbol(currency, lang);
  if (currency === 'USD' && lang === 'en') {
    return `$${formatted}`;
  }
  return `${formatted} ${symbol}`;
}

export const YEMEN_MOBILE_PREFIXES = ['77', '78', '73', '71', '70'] as const;

export function normalizeYemeniPhone(rawPhone: string | undefined): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('967') && digits.length >= 11) return digits;
  // Local 10-digit mobile with leading 0 (e.g., 0771234567)
  if (digits.length === 10 && digits.startsWith('0') && /^07[01378]/.test(digits)) {
    return `967${digits.slice(1)}`;
  }
  // Local 9-digit Yemeni mobile (e.g., 771234567, 78..., 73..., 71..., 70...)
  if (digits.length === 9 && /^7[01378]/.test(digits)) {
    return `967${digits}`;
  }
  // Local landline starting with 01-07 (8 digits)
  if (digits.length === 8 && /^0[1-7]/.test(digits)) {
    return `967${digits.slice(1)}`;
  }
  return digits;
}

export function isValidYemeniMobile(rawPhone: string | undefined): boolean {
  if (!rawPhone) return false;
  const intl = normalizeYemeniPhone(rawPhone);
  return /^9677[01378]\d{7}$/.test(intl);
}

export function formatYemeniPhoneDisplay(rawPhone: string | undefined): string {
  if (!rawPhone) return '';
  const intl = normalizeYemeniPhone(rawPhone);
  if (/^9677[01378]\d{7}$/.test(intl)) {
    const local = intl.slice(3);
    return `+967 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return rawPhone.trim();
}

export interface YemenGradeTemplate {
  nameAr: string;
  nameEn: string;
  stageAr: 'الابتدائية' | 'المتوسطة' | 'الثانوية';
  stageEn: string;
  order: number;
}

/**
 * Full Yemeni Ministry of Education K-12 grade ladder:
 * Basic Education (Grades 1–9) + Secondary Education (Grades 10–12, Scientific & Literary tracks).
 */
export const YEMEN_GRADE_LEVELS: YemenGradeTemplate[] = [
  { nameAr: 'الصف الأول الأساسي', nameEn: 'Grade 1 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 1 },
  { nameAr: 'الصف الثاني الأساسي', nameEn: 'Grade 2 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 2 },
  { nameAr: 'الصف الثالث الأساسي', nameEn: 'Grade 3 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 3 },
  { nameAr: 'الصف الرابع الأساسي', nameEn: 'Grade 4 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 4 },
  { nameAr: 'الصف الخامس الأساسي', nameEn: 'Grade 5 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 5 },
  { nameAr: 'الصف السادس الأساسي', nameEn: 'Grade 6 (Basic)', stageAr: 'الابتدائية', stageEn: 'Basic', order: 6 },
  { nameAr: 'الصف السابع الأساسي', nameEn: 'Grade 7 (Basic)', stageAr: 'المتوسطة', stageEn: 'Basic (Upper)', order: 7 },
  { nameAr: 'الصف الثامن الأساسي', nameEn: 'Grade 8 (Basic)', stageAr: 'المتوسطة', stageEn: 'Basic (Upper)', order: 8 },
  { nameAr: 'الصف التاسع الأساسي', nameEn: 'Grade 9 (Basic)', stageAr: 'المتوسطة', stageEn: 'Basic (Upper)', order: 9 },
  { nameAr: 'الأول الثانوي', nameEn: 'Grade 10 (1st Secondary)', stageAr: 'الثانوية', stageEn: 'Secondary', order: 10 },
  { nameAr: 'الثاني الثانوي — علمي', nameEn: 'Grade 11 (2nd Sec - Science)', stageAr: 'الثانوية', stageEn: 'Secondary', order: 11 },
  { nameAr: 'الثاني الثانوي — أدبي', nameEn: 'Grade 11 (2nd Sec - Literary)', stageAr: 'الثانوية', stageEn: 'Secondary', order: 12 },
  { nameAr: 'الثالث الثانوي — علمي', nameEn: 'Grade 12 (3rd Sec - Science)', stageAr: 'الثانوية', stageEn: 'Secondary', order: 13 },
  { nameAr: 'الثالث الثانوي — أدبي', nameEn: 'Grade 12 (3rd Sec - Literary)', stageAr: 'الثانوية', stageEn: 'Secondary', order: 14 },
];

export const GRADE_LABELS_EN: Record<string, string> = {
  'الصف الأول الأساسي': 'Grade 1 (Basic)',
  'الصف الثاني الأساسي': 'Grade 2 (Basic)',
  'الصف الثالث الأساسي': 'Grade 3 (Basic)',
  'الصف الرابع الأساسي': 'Grade 4 (Basic)',
  'الصف الخامس الأساسي': 'Grade 5 (Basic)',
  'الصف السادس الأساسي': 'Grade 6 (Basic)',
  'الصف السابع الأساسي': 'Grade 7 (Basic)',
  'الصف الثامن الأساسي': 'Grade 8 (Basic)',
  'الصف التاسع الأساسي': 'Grade 9 (Basic)',
  'الأول الثانوي': 'Grade 10 (1st Secondary)',
  'الثاني الثانوي — علمي': 'Grade 11 (2nd Sec - Science)',
  'الثاني الثانوي — أدبي': 'Grade 11 (2nd Sec - Literary)',
  'الثالث الثانوي — علمي': 'Grade 12 (3rd Sec - Science)',
  'الثالث الثانوي — أدبي': 'Grade 12 (3rd Sec - Literary)',
  all: 'All Grades',
};

export const APPRECIATION_LABELS_EN: Record<string, string> = {
  'ممتاز': 'Excellent',
  'جيد جداً': 'Very Good',
  'جيد جدًا': 'Very Good',
  'جيد': 'Good',
  'مقبول': 'Pass',
  'راسب': 'Fail',
  'ضعيف': 'Pass',
  'ناجح': 'Passed',
};

export const STAGE_LABELS_EN: Record<string, string> = {
  'الابتدائية': 'Basic (Lower)',
  'المتوسطة': 'Basic (Upper)',
  'الثانوية': 'Secondary',
};

export const SEMESTER_LABELS_EN: Record<string, string> = {
  'الفصل الدراسي الأول': 'First Semester',
  'الفصل الدراسي الثاني': 'Second Semester',
  all: 'Full Year (Both Semesters)',
};

export const PAYMENT_TYPE_LABELS_EN: Record<string, string> = {
  'تحويل بنكي': 'Bank Transfer',
  'محفظة إلكترونية': 'Mobile Wallet',
  'دفع نقدي': 'Cash Payment',
};

export const DURATION_LABELS_EN: Record<string, string> = {
  'شهري': 'Monthly',
  'فصلي': 'Per Semester',
  'سنوي': 'Yearly',
};

export const ROLE_LABELS_EN: Record<string, string> = {
  student: 'Student Dashboard',
  parent: 'Parent Portal',
  teacher: 'Teacher Dashboard',
  control: 'Exam Control',
  principal: 'Principal Dashboard',
  owner: 'Platform Owner',
};

export const ROLE_SHORT_EN: Record<string, string> = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  control: 'Exam Control',
  principal: 'Principal',
  owner: 'Owner',
};

export const SUBJECT_LABELS_EN: Record<string, string> = {
  'اللغة العربية': 'Arabic Language',
  'الرياضيات': 'Mathematics',
  'الفيزياء': 'Physics',
  'الكيمياء': 'Chemistry',
  'اللغة الإنجليزية': 'English Language',
  'الأحياء': 'Biology',
  'القرآن الكريم': 'Holy Quran',
  'التربية الإسلامية': 'Islamic Studies',
  'الاجتماعيات': 'Social Studies',
  'الحاسوب': 'Computer Science',
};

export function localizeGrade(grade: string, lang: AppLanguage): string {
  if (lang === 'ar') return grade;
  return GRADE_LABELS_EN[grade] || grade;
}

export function localizeAppreciation(label: string, lang: AppLanguage): string {
  if (lang === 'ar') return label;
  return APPRECIATION_LABELS_EN[label] || label;
}

export function localizeStage(stage: string, lang: AppLanguage): string {
  if (lang === 'ar') return stage;
  return STAGE_LABELS_EN[stage] || stage;
}

export function localizeSemester(semester: string, lang: AppLanguage): string {
  if (lang === 'ar') {
    return semester === 'all' ? 'العام الدراسي الكامل (ف1 + ف2)' : semester;
  }
  return SEMESTER_LABELS_EN[semester] || semester;
}

export function localizePaymentType(type: string, lang: AppLanguage): string {
  if (lang === 'ar') return type;
  return PAYMENT_TYPE_LABELS_EN[type] || type;
}

export function localizeDuration(duration: string, lang: AppLanguage): string {
  if (lang === 'ar') return duration;
  return DURATION_LABELS_EN[duration] || duration;
}

export function localizeSubject(subject: string, lang: AppLanguage): string {
  if (lang === 'ar') return subject;
  return SUBJECT_LABELS_EN[subject] || subject;
}
