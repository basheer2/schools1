import type {
  DesignBorderRadius,
  DesignFontFamily,
  PlatformSectionConfig,
  PlatformSocialLinks,
  PlatformThemeConfig,
  SchoolSectionConfig,
  SocialPlatformKey,
} from '../types.ts';

export const ALLOWED_FONT_FAMILIES: DesignFontFamily[] = [
  'Cairo',
  'Tajawal',
  'IBM Plex Sans Arabic',
  'Readex Pro',
];

export const DEFAULT_PLATFORM_SECTIONS: PlatformSectionConfig[] = [
  { id: 'hero', type: 'hero', label: 'الواجهة الافتتاحية وإحصائيات الثقة', visible: true, order: 1 },
  { id: 'announcements', type: 'announcements', label: 'الإعلانات والعروض الترويجية', visible: true, order: 2 },
  { id: 'platform-features', type: 'platform-features', label: 'لماذا تختار منصة نجاح؟', visible: true, order: 3 },
  { id: 'results-lookup', type: 'results-lookup', label: 'الاستعلام عن نتائج الطلاب', visible: true, order: 4 },
  { id: 'honor-roll', type: 'honor-roll', label: 'لوحة شرف أوائل الطلبة', visible: true, order: 5 },
  { id: 'subscription-plans', type: 'subscription-plans', label: 'باقات الاشتراك للمدارس', visible: true, order: 6 },
  { id: 'school-registration', type: 'school-registration', label: 'نموذج تسجيل مدرسة جديدة', visible: true, order: 7 },
  { id: 'faq', type: 'faq', label: 'الأسئلة الشائعة', visible: true, order: 8 },
  { id: 'contact-directory', type: 'contact-directory', label: 'التحقق من الشهادات ودليل المدارس', visible: true, order: 9 },
];

export const DEFAULT_SCHOOL_SECTIONS: SchoolSectionConfig[] = [
  { id: 'hero', type: 'hero', label: 'القسم الافتتاحي وهوية المدرسة', visible: true, order: 1 },
  { id: 'principal-welcome', type: 'principal-welcome', label: 'كلمة مدير المدرسة', visible: true, order: 2 },
  { id: 'results-lookup', type: 'results-lookup', label: 'الاستعلام عن نتائج الطلاب', visible: true, order: 3 },
  { id: 'honor-roll', type: 'honor-roll', label: 'لوحة شرف أوائل المدرسة', visible: true, order: 4 },
  { id: 'admissions', type: 'admissions', label: 'طلب التحاق طالب جديد', visible: true, order: 5 },
  { id: 'news-announcements', type: 'news-announcements', label: 'إعلانات وأخبار المدرسة', visible: true, order: 6 },
  { id: 'gallery', type: 'gallery', label: 'معرض الصور والأنشطة', visible: true, order: 7 },
  { id: 'faculty', type: 'faculty', label: 'الهيئة التعليمية والإدارية', visible: true, order: 8 },
  { id: 'contact', type: 'contact', label: 'بيانات التواصل والموقع', visible: true, order: 9 },
];

export const DEFAULT_PLATFORM_THEME: PlatformThemeConfig = {
  primaryColor: '#1E3A8A',
  accentColor: '#006A61',
  backgroundColor: '#F8FAFC',
  fontFamily: 'Cairo',
  heroStyle: 'split',
  cardLayout: 'grid',
  borderRadius: 'medium',
  sections: DEFAULT_PLATFORM_SECTIONS,
  customSections: [],
};

export const SOCIAL_PLATFORM_ORDER: SocialPlatformKey[] = [
  'whatsapp',
  'facebook',
  'x',
  'instagram',
  'telegram',
  'youtube',
  'email',
  'phone',
];

export const SOCIAL_CHANNEL_META: Record<
  SocialPlatformKey,
  {
    label: string;
    placeholder: string;
    dir: 'ltr' | 'rtl';
    inputType: 'url' | 'email' | 'tel' | 'text';
    brandColor: string;
  }
> = {
  whatsapp: {
    label: 'واتساب (WhatsApp)',
    placeholder: '770099441 أو +967770099441',
    dir: 'ltr',
    inputType: 'text',
    brandColor: '#16A34A',
  },
  facebook: {
    label: 'فيسبوك (Facebook)',
    placeholder: 'https://facebook.com/najahedu',
    dir: 'ltr',
    inputType: 'url',
    brandColor: '#1877F2',
  },
  x: {
    label: 'إكس (X / Twitter)',
    placeholder: 'https://x.com/najahedu',
    dir: 'ltr',
    inputType: 'url',
    brandColor: '#0F172A',
  },
  instagram: {
    label: 'إنستغرام (Instagram)',
    placeholder: 'https://instagram.com/najahedu',
    dir: 'ltr',
    inputType: 'url',
    brandColor: '#E1306C',
  },
  telegram: {
    label: 'تيليجرام (Telegram)',
    placeholder: 'https://t.me/najahedu',
    dir: 'ltr',
    inputType: 'url',
    brandColor: '#0088CC',
  },
  youtube: {
    label: 'يوتيوب (YouTube)',
    placeholder: 'https://youtube.com/@najahedu',
    dir: 'ltr',
    inputType: 'url',
    brandColor: '#DC2626',
  },
  email: {
    label: 'البريد الإلكتروني (Email)',
    placeholder: 'support@najah-edu.ye',
    dir: 'ltr',
    inputType: 'email',
    brandColor: '#1E3A8A',
  },
  phone: {
    label: 'رقم الهاتف الموحد',
    placeholder: '+967 770 099 441',
    dir: 'ltr',
    inputType: 'tel',
    brandColor: '#006A61',
  },
};

export const DEFAULT_PLATFORM_SOCIAL_LINKS: PlatformSocialLinks = {
  whatsapp: { value: '967770099441', visible: true },
  facebook: { value: '', visible: true },
  x: { value: 'https://x.com/najahedu', visible: true },
  instagram: { value: '', visible: true },
  telegram: { value: 'https://t.me/najahedu', visible: true },
  youtube: { value: 'https://youtube.com/@najahedu', visible: true },
  email: { value: 'support@najah-edu.ye', visible: true },
  phone: { value: '+967770099441', visible: true },
};

export function sanitizeSocialLinkValue(key: SocialPlatformKey, raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (key === 'email' || key === 'phone' || key === 'whatsapp') {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function sanitizePlatformSocialLinks(
  raw: unknown,
  fallback: PlatformSocialLinks = DEFAULT_PLATFORM_SOCIAL_LINKS
): PlatformSocialLinks {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result = {} as PlatformSocialLinks;
  for (const key of SOCIAL_PLATFORM_ORDER) {
    const baseEntry = fallback[key] || { value: '', visible: true };
    const candidate = src[key];
    if (candidate && typeof candidate === 'object') {
      const obj = candidate as Record<string, unknown>;
      result[key] = {
        value:
          typeof obj.value === 'string'
            ? sanitizeSocialLinkValue(key, obj.value)
            : baseEntry.value,
        visible: typeof obj.visible === 'boolean' ? obj.visible : baseEntry.visible,
      };
    } else {
      result[key] = { ...baseEntry };
    }
  }
  return result;
}

export function buildSocialHref(key: SocialPlatformKey, rawValue: string): string {
  const val = rawValue.trim();
  if (!val) return '';
  if (key === 'email') return `mailto:${val}`;
  if (key === 'phone') {
    const clean = val.replace(/[^0-9+]/g, '');
    return clean ? `tel:${clean}` : '';
  }
  if (key === 'whatsapp') {
    if (/^https?:\/\//i.test(val)) return val;
    const intl = normalizePhoneForWhatsApp(val);
    return intl ? `https://wa.me/${intl}` : '';
  }
  if (/^(javascript|data|vbscript):/i.test(val)) return '';
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
}

export function sanitizeHexColor(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function getContrastForeground(hexColor: string): string {
  const safe = sanitizeHexColor(hexColor, '#1E3A8A');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

export function getFontCssValue(font: DesignFontFamily | undefined): string {
  switch (font) {
    case 'Tajawal':
      return '"Tajawal", "Cairo", sans-serif';
    case 'IBM Plex Sans Arabic':
      return '"IBM Plex Sans Arabic", "Cairo", sans-serif';
    case 'Readex Pro':
      return '"Readex Pro", "Cairo", sans-serif';
    default:
      return '"Cairo", sans-serif';
  }
}

export function getRadiusClass(radius: DesignBorderRadius | undefined): string {
  switch (radius) {
    case 'sharp':
      return 'rounded-sm';
    case 'rounded':
      return 'rounded-2xl';
    default:
      return 'rounded-xl';
  }
}

export function getButtonRadiusClass(radius: DesignBorderRadius | undefined): string {
  switch (radius) {
    case 'sharp':
      return 'rounded-sm';
    case 'rounded':
      return 'rounded-full';
    default:
      return 'rounded-lg';
  }
}

export function normalizePhoneForWhatsApp(rawPhone: string | undefined): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('967') && digits.length >= 11) return digits;
  // Yemeni local 10-digit mobile with leading 0 (077, 078, 073, 071, 070)
  if (digits.length === 10 && /^07[01378]/.test(digits)) return `967${digits.slice(1)}`;
  // Yemeni local 9-digit mobile (77, 78, 73, 71, 70)
  if (digits.length === 9 && /^7[01378]/.test(digits)) return `967${digits}`;
  // Yemeni local landline (01-07 + 6 digits)
  if (digits.length === 8 && /^0[1-7]/.test(digits)) return `967${digits.slice(1)}`;
  return digits;
}

export function normalizePhoneForSms(rawPhone: string | undefined): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/[^0-9+]/g, '');
  return digits;
}

export function buildWhatsAppHref(rawPhone: string | undefined, message: string): string {
  const intlPhone = normalizePhoneForWhatsApp(rawPhone);
  if (!intlPhone) return '#';
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildSmsHref(rawPhone: string | undefined, message: string): string {
  const cleanPhone = normalizePhoneForSms(rawPhone);
  if (!cleanPhone) return '#';
  return `sms:${cleanPhone}?body=${encodeURIComponent(message)}`;
}
