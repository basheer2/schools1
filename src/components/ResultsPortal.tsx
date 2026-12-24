import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import {
  ACADEMIC_YEARS,
  INITIAL_FAQS,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PLATFORM_ANNOUNCEMENTS,
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_SUBSCRIPTION_PLANS,
  INITIAL_TRUST_STATS,
  INITIAL_VALUE_PROPOSITIONS,
} from '../data/platformData';
import type {
  AuthSession,
  CustomContentSection,
  FaqItem,
  PaymentMethodConfig,
  PlatformAnnouncement,
  PlatformSocialLinks,
  PlatformThemeConfig,
  PublicSchoolSummary,
  SchoolJoinRequest,
  SubscriptionPlanConfig,
  TrustStatItem,
  ValuePropositionItem,
} from '../types';
import {
  DEFAULT_PLATFORM_SOCIAL_LINKS,
  DEFAULT_PLATFORM_THEME,
  getButtonRadiusClass,
  getContrastForeground,
  getFontCssValue,
  getRadiusClass,
  sanitizeHexColor,
  SOCIAL_PLATFORM_ORDER,
} from '../utils/themeDesign';
import { useLocale } from '../contexts/LocaleContext';
import { BrandLogo } from './BrandLogo';
import {
  PublicGradingRulesSummary,
  PublicResultLookupSection,
} from './PublicResultLookupSection';
import { SocialLinksHub } from './SocialLinksHub';
import { TopHonorRollCard } from './TopHonorRollCard';
import { PromoVideoShowcase } from './PromoVideoShowcase';
import { PlatformEbookModal } from './PlatformEbookModal';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PWAInstallButton } from './PWAInstallButton';
import { SchoolsDirectorySection } from './SchoolsDirectorySection';
import { SubscriptionCalculator } from './SubscriptionCalculator';
import { AIChatWidget } from './AIChatWidget';
import { sanitizeExternalPdfUrl } from '../utils/platformEnhancements';
import { recommendSubscriptionPlan } from '../utils/portalEnhancements';
import { buildWhatsAppHref } from '../utils/themeDesign';

interface ResultsPortalProps {
  session: AuthSession | null;
  onOpenLogin: () => void;
  onGoToDashboard: () => void;
  onOpenSchoolSite?: (slug: string) => void;
}

interface PublicContextResponse {
  platformName: string;
  platformTagline: string;
  logoUrl?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  brochurePdfUrl?: string;
  promoVoiceoverUrl?: string;
  contactAddress?: string;
  supportEmail: string;
  supportPhone: string;
  activeAcademicYear: string;
  allowSelfRegistration?: boolean;
  maintenanceMode: boolean;
  announcementBanner: string;
  showHomeLeaderboard: boolean;
  allowPublicResultLookup: boolean;
  allowCertificatePrinting: boolean;
  trustStats?: TrustStatItem[];
  valuePropositions?: ValuePropositionItem[];
  faqs?: FaqItem[];
  socialLinks?: Partial<PlatformSocialLinks>;
  themeConfig?: PlatformThemeConfig;
  gradingRules: PublicGradingRulesSummary;
  academicYears: string[];
  grades?: string[];
  announcements?: PlatformAnnouncement[];
  plans?: SubscriptionPlanConfig[];
  paymentMethods?: PaymentMethodConfig[];
  aiChat?: {
    enabled: boolean;
    welcomeMessage?: string;
    whatsappPhone?: string;
  };
  schools: PublicSchoolSummary[];
}

const MAX_RECEIPT_FILE_BYTES = 2 * 1024 * 1024;
const DEFAULT_HERO_IMAGE_URL = '/src/assets/images/saas_smart_school_hero_1797538332611.jpg';

export const ResultsPortal: React.FC<ResultsPortalProps> = ({
  session,
  onOpenLogin,
  onGoToDashboard,
  onOpenSchoolSite,
}) => {
  const { lang, t, formatMoney, localizeDuration, localizePaymentType } = useLocale();
  const [context, setContext] = useState<PublicContextResponse | null>(null);
  const [schools, setSchools] = useState<PublicSchoolSummary[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>(ACADEMIC_YEARS[0]);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  // External trigger signal for PublicResultLookupSection
  const [lookupSignal, setLookupSignal] = useState<{
    schoolName: string;
    year: string;
    seat: string;
    grade?: string;
    semester?: string;
    nonce: number;
  } | null>(null);

  // Hero Announcements Slider & Hero Image state
  const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
  const [sliderPaused, setSliderPaused] = useState<boolean>(false);
  const [brokenSlideIds, setBrokenSlideIds] = useState<Record<string, boolean>>({});
  const [heroImageBroken, setHeroImageBroken] = useState<boolean>(false);
  const [ebookOpen, setEbookOpen] = useState<boolean>(false);
  const [openFaqId, setOpenFaqId] = useState<string>(INITIAL_FAQS[0]?.id || '');
  const [calcStudentCount, setCalcStudentCount] = useState<number>(600);
  const [resultsHubTab, setResultsHubTab] = useState<'lookup' | 'honor'>('lookup');

  const handleDownloadBrochure = useCallback(() => {
    const customUrl = sanitizeExternalPdfUrl(context?.brochurePdfUrl);
    if (customUrl) {
      const a = document.createElement('a');
      a.href = customUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    setEbookOpen(true);
  }, [context?.brochurePdfUrl]);

  // Certificate verification state
  const [verifyCode, setVerifyCode] = useState<string>('VER-2026-88412');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  // New School Join / Registration Form state
  const [regSchoolName, setRegSchoolName] = useState('');
  const [regSubdomain, setRegSubdomain] = useState('');
  const [regPrincipalName, setRegPrincipalName] = useState('');
  const [regPrincipalEmail, setRegPrincipalEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regPlanId, setRegPlanId] = useState<string>(
    INITIAL_SUBSCRIPTION_PLANS[1]?.id || 'plan-excellence'
  );
  const [regPaymentMethodId, setRegPaymentMethodId] = useState<string>(
    INITIAL_PAYMENT_METHODS[0]?.id || 'pm-wallet-kuraimi'
  );
  const [regPaymentRef, setRegPaymentRef] = useState('');
  const [regReceiptDataUrl, setRegReceiptDataUrl] = useState<string>('');
  const [regReceiptFileName, setRegReceiptFileName] = useState<string>('');
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState('');
  const [regSuccess, setRegSuccess] = useState<SchoolJoinRequest | null>(null);

  const registrationSectionRef = useRef<HTMLElement | null>(null);

  const scrollToTarget = useCallback((elementId: string) => {
    const cleanId = elementId.replace(/^#/, '');
    const target = document.getElementById(cleanId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<PublicContextResponse>('/api/public/context')
      .then((ctx) => {
        if (!active) return;
        setContext(ctx);
        setSchools(ctx.schools);
        if (ctx.plans && ctx.plans.length > 0) {
          const highlighted = ctx.plans.find((p) => p.highlighted) || ctx.plans[0];
          setRegPlanId(highlighted.id);
        }
        if (ctx.paymentMethods && ctx.paymentMethods.length > 0) {
          setRegPaymentMethodId(ctx.paymentMethods[0].id);
        }
        const defaultYear = ctx.activeAcademicYear || ACADEMIC_YEARS[0];
        setSelectedYear(defaultYear);
      })
      .catch(() => {
        // fallback defaults
      });
    return () => {
      active = false;
    };
  }, []);

  const theme = useMemo<PlatformThemeConfig>(
    () => context?.themeConfig || DEFAULT_PLATFORM_THEME,
    [context]
  );

  const safePrimary = sanitizeHexColor(theme.primaryColor, '#1E3A8A');
  const safeAccent = sanitizeHexColor(theme.accentColor, '#006A61');
  const safeBg = sanitizeHexColor(theme.backgroundColor, '#F8FAFC');
  const onPrimary = getContrastForeground(safePrimary);
  const onAccent = getContrastForeground(safeAccent);
  const cardRadius = getRadiusClass(theme.borderRadius);
  const btnRadius = getButtonRadiusClass(theme.borderRadius);
  const fontCss = getFontCssValue(theme.fontFamily);
  const isListLayout = theme.cardLayout === 'list';

  const announcements = useMemo(() => {
    const items = context?.announcements;
    if (items && items.length > 0) return items;
    return INITIAL_PLATFORM_ANNOUNCEMENTS;
  }, [context]);

  const subscriptionPlans = useMemo(() => {
    const items = context?.plans;
    if (items && items.length > 0) return items;
    return INITIAL_SUBSCRIPTION_PLANS;
  }, [context]);

  const recommendedPlan = useMemo(
    () => recommendSubscriptionPlan(subscriptionPlans, calcStudentCount),
    [subscriptionPlans, calcStudentCount]
  );

  const paymentMethods = useMemo(() => {
    const items = context?.paymentMethods;
    if (items && items.length > 0) return items;
    return INITIAL_PAYMENT_METHODS;
  }, [context]);

  const trustStats = useMemo(() => {
    const items = context?.trustStats;
    if (items && items.length > 0) return items;
    return INITIAL_TRUST_STATS;
  }, [context]);

  const valuePropositions = useMemo(() => {
    const items = context?.valuePropositions;
    if (items && items.length > 0) return items;
    return INITIAL_VALUE_PROPOSITIONS;
  }, [context]);

  const faqs = useMemo(() => {
    if (context?.faqs !== undefined) return context.faqs;
    return INITIAL_FAQS;
  }, [context]);

  const heroTitle =
    lang === 'en' &&
    (!context?.heroTitle ||
      context.heroTitle === INITIAL_PLATFORM_SETTINGS.heroTitle)
      ? 'Najah Educational Platform.. Turn your school into a smart digital institution in minutes!'
      : context?.heroTitle || INITIAL_PLATFORM_SETTINGS.heroTitle;
  const heroSubtitle =
    lang === 'en' &&
    (!context?.heroSubtitle ||
      context.heroSubtitle === INITIAL_PLATFORM_SETTINGS.heroSubtitle)
      ? 'An all-in-one cloud suite combining smart school management, low-bandwidth virtual classrooms, an official results & certificates portal, and a standalone website tailored for your school in Yemen.'
      : context?.heroSubtitle || INITIAL_PLATFORM_SETTINGS.heroSubtitle;
  const heroImageUrl = context?.heroImageUrl || DEFAULT_HERO_IMAGE_URL;

  useEffect(() => {
    if (announcements.length <= 1 || sliderPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % announcements.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [announcements.length, sliderPaused]);

  const safeSlideIdx = announcements.length > 0 ? activeSlideIdx % announcements.length : 0;
  const activeSlide = announcements[safeSlideIdx] || INITIAL_PLATFORM_ANNOUNCEMENTS[0];

  const selectedPlan = useMemo(
    () => subscriptionPlans.find((p) => p.id === regPlanId) || subscriptionPlans[0],
    [subscriptionPlans, regPlanId]
  );

  const selectedPaymentMethod = useMemo(
    () => paymentMethods.find((m) => m.id === regPaymentMethodId) || paymentMethods[0],
    [paymentMethods, regPaymentMethodId]
  );

  const gradingRules: PublicGradingRulesSummary = context?.gradingRules || {
    maxCourseworkPerTerm: 20,
    maxExamPerTerm: 30,
    termPassThreshold: 25,
    honorRollTopCount: 10,
    homeLeaderboardLimit: 5,
    allowCertificatePrinting: true,
  };

  const effectiveSocialLinks = useMemo<Partial<PlatformSocialLinks>>(
    () => context?.socialLinks || DEFAULT_PLATFORM_SOCIAL_LINKS,
    [context]
  );

  const hasVisibleSocialLinks = useMemo(
    () =>
      SOCIAL_PLATFORM_ORDER.some((key) => {
        const entry = effectiveSocialLinks[key];
        return Boolean(entry && entry.visible && entry.value.trim());
      }),
    [effectiveSocialLinks]
  );

  const orderedVisibleSections = useMemo(() => {
    const list =
      theme.sections && theme.sections.length > 0
        ? theme.sections
        : DEFAULT_PLATFORM_THEME.sections;
    return [...list].filter((s) => s.visible).sort((a, b) => a.order - b.order);
  }, [theme.sections]);

  const customSectionMap = useMemo(() => {
    const map = new Map<string, CustomContentSection>();
    for (const cs of theme.customSections || []) {
      map.set(cs.id, cs);
    }
    return map;
  }, [theme.customSections]);

  const handleYearChange = (nextYear: string) => {
    setSelectedYear(nextYear);
  };

  const handleSelectTopStudent = (
    seat: string,
    schoolName: string,
    academicYear: string,
    grade: string,
    semester: string
  ) => {
    setResultsHubTab('lookup');
    setLookupSignal({
      schoolName,
      year: academicYear,
      seat,
      grade,
      semester,
      nonce: Date.now(),
    });
    window.setTimeout(() => scrollToTarget('lookup-section'), 60);
  };

  const handleSelectPartnerSchool = (schoolName: string) => {
    setResultsHubTab('lookup');
    setLookupSignal({
      schoolName,
      year: selectedYear,
      seat: '',
      grade: 'all',
      semester: 'all',
      nonce: Date.now(),
    });
    window.setTimeout(() => scrollToTarget('lookup-section'), 60);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = verifyCode.trim();
    if (!code) return;
    try {
      const data = await apiFetch<{ valid: boolean; message: string }>(
        `/api/public/verify?code=${encodeURIComponent(code)}`
      );
      setVerifyResult(data);
    } catch (err) {
      setVerifyResult({
        valid: false,
        message: err instanceof ApiError ? err.message : 'تعذر التحقق من الشهادة.',
      });
    }
  };

  const handleChoosePlanForSignup = (planId: string) => {
    setRegPlanId(planId);
    setRegSuccess(null);
    setRegError('');
    registrationSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRegError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setRegError('صيغة صورة الإيصال غير مدعومة. يرجى اختيار صورة PNG أو JPG أو WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_RECEIPT_FILE_BYTES) {
      setRegError('حجم صورة الإيصال يجب ألا يتجاوز 2 ميجابايت.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRegReceiptDataUrl(reader.result);
        setRegReceiptFileName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSchoolJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    const cleanSlug = regSubdomain
      .trim()
      .toLowerCase()
      .replace(/\.najah-edu\.sa$/i, '')
      .replace(/[^a-z0-9-]/g, '');

    if (!regSchoolName.trim() || regSchoolName.trim().length < 3) {
      setRegError('يرجى إدخال اسم المدرسة الكامل (3 أحرف على الأقل).');
      return;
    }
    if (!cleanSlug || cleanSlug.length < 3) {
      setRegError('يرجى إدخال اسم النطاق الفرعي بالإنجليزية (3 أحرف أو أرقام على الأقل).');
      return;
    }
    if (!regPrincipalName.trim() || !regPrincipalEmail.trim()) {
      setRegError('يرجى إدخال اسم مدير المدرسة والبريد الإلكتروني.');
      return;
    }
    if (regPhone.trim().length < 8) {
      setRegError('يرجى إدخال رقم جوال تواصل صحيح.');
      return;
    }
    if (
      regPassword.trim().length < 8 ||
      !/[A-Za-z\u0600-\u06FF]/.test(regPassword) ||
      !/[0-9]/.test(regPassword)
    ) {
      setRegError('كلمة مرور مدير المدرسة يجب أن لا تقل عن 8 أحرف وتحتوي على حروف وأرقام.');
      return;
    }
    if (!regPaymentRef.trim()) {
      setRegError('يرجى إدخال الرقم المرجعي للحوالة أو إيصال السداد.');
      return;
    }

    setRegSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; request: SchoolJoinRequest; message: string }>(
        '/api/public/school-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            schoolName: regSchoolName.trim(),
            subdomain: cleanSlug,
            principalName: regPrincipalName.trim(),
            principalEmail: regPrincipalEmail.trim(),
            phone: regPhone.trim(),
            principalPassword: regPassword.trim(),
            planId: regPlanId,
            paymentMethodId: regPaymentMethodId,
            paymentReference: regPaymentRef.trim(),
            receiptImageDataUrl: regReceiptDataUrl || undefined,
          }),
        }
      );
      setRegSuccess(res.request);
      setRegSchoolName('');
      setRegSubdomain('');
      setRegPrincipalName('');
      setRegPrincipalEmail('');
      setRegPhone('');
      setRegPassword('');
      setRegPaymentRef('');
      setRegReceiptDataUrl('');
      setRegReceiptFileName('');
    } catch (err) {
      setRegError(err instanceof ApiError ? err.message : 'تعذر إرسال طلب تسجيل المدرسة.');
    } finally {
      setRegSubmitting(false);
    }
  };

  const allowRegistration = context?.allowSelfRegistration !== false;

  const renderHeroSliderWidget = () => (
    <div
      onMouseEnter={() => setSliderPaused(true)}
      onMouseLeave={() => setSliderPaused(false)}
      className={`relative ${cardRadius} overflow-hidden border border-light-outline-variant shadow-md min-h-[320px] sm:min-h-[370px] flex flex-col justify-end`}
      style={{ backgroundColor: safePrimary, color: onPrimary }}
    >
      {activeSlide.imageUrl && !brokenSlideIds[activeSlide.id] ? (
        <img
          src={activeSlide.imageUrl}
          alt={activeSlide.title}
          referrerPolicy="no-referrer"
          onError={() =>
            setBrokenSlideIds((prev) => ({ ...prev, [activeSlide.id]: true }))
          }
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : null}

      <div
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/25"
        aria-hidden="true"
      />

      <div className="relative z-10 p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-sm text-white">
        {activeSlide.badgeText && (
          <span className="font-label text-label-sm tracking-wide text-white/90">
            {activeSlide.badgeText}
          </span>
        )}
        <h2 className="font-headline text-headline-md sm:text-headline-lg text-white text-balance">
          {activeSlide.title}
        </h2>
        <p className="font-body text-body-md text-white/90 max-w-xl">
          {activeSlide.subtitle}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-2">
          <a
            href={activeSlide.ctaTarget}
            className={`inline-flex items-center gap-2 px-gutter-md py-2.5 ${btnRadius} bg-white text-slate-900 font-label text-label-md hover:opacity-90 transition-opacity`}
          >
            <span>{activeSlide.ctaLabel}</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
          </a>

          {announcements.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveSlideIdx(
                    (prev) => (prev - 1 + announcements.length) % announcements.length
                  )
                }
                aria-label="الإعلان السابق"
                className="w-9 h-9 rounded-lg bg-black/45 text-white hover:bg-black/70 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  chevron_right
                </span>
              </button>
              <div className="flex items-center gap-1.5" role="tablist" aria-label="شرائح الإعلانات">
                {announcements.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === safeSlideIdx}
                    aria-label={`إعلان ${idx + 1}: ${item.title}`}
                    onClick={() => setActiveSlideIdx(idx)}
                    className={`h-2 rounded-sm transition-all cursor-pointer ${
                      idx === safeSlideIdx
                        ? 'w-7 bg-white'
                        : 'w-2.5 bg-white/45 hover:bg-white/75'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  setActiveSlideIdx((prev) => (prev + 1) % announcements.length)
                }
                aria-label="الإعلان التالي"
                className="w-9 h-9 rounded-lg bg-black/45 text-white hover:bg-black/70 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  chevron_left
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderSection = (sectionId: string, sectionType: string) => {
    if (sectionType === 'custom') {
      const custom = customSectionMap.get(sectionId);
      if (!custom || !custom.visible) return null;
      return (
        <section
          key={custom.id}
          id={custom.id}
          className="py-12 border-b border-light-outline-variant bg-light-surface-container-lowest no-print"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <article
              className={`border border-light-outline-variant bg-light-surface ${cardRadius} p-gutter-lg md:p-gutter-xl grid grid-cols-1 ${
                custom.imageUrl ? 'lg:grid-cols-12' : ''
              } gap-gutter-lg items-center shadow-sm`}
            >
              <div className={`${custom.imageUrl ? 'lg:col-span-7' : ''} flex flex-col gap-gutter-md`}>
                <h2
                  className="font-headline text-headline-md text-balance"
                  style={{ color: safePrimary }}
                >
                  {custom.title}
                </h2>
                <p className="font-body text-body-lg text-light-on-surface leading-relaxed whitespace-pre-line">
                  {custom.body}
                </p>
                {custom.ctaLabel && custom.ctaTarget && (
                  <div>
                    <a
                      href={custom.ctaTarget}
                      className={`inline-flex items-center gap-2 px-gutter-lg py-2.5 ${btnRadius} font-label text-label-md hover:opacity-90`}
                      style={{ backgroundColor: safeAccent, color: onAccent }}
                    >
                      <span>{custom.ctaLabel}</span>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        arrow_back
                      </span>
                    </a>
                  </div>
                )}
              </div>
              {custom.imageUrl && (
                <div className="lg:col-span-5">
                  <div className={`${cardRadius} overflow-hidden border border-light-outline-variant aspect-[16/10] bg-light-surface-container-low`}>
                    <img
                      src={custom.imageUrl}
                      alt={custom.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}
            </article>
          </div>
        </section>
      );
    }

    const renderTrustStatsStrip = () => (
      <div className="bg-light-surface-container-lowest border-y border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg py-6 sm:py-7">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-0 lg:divide-x lg:divide-x-reverse lg:divide-light-outline-variant">
            {trustStats.map((stat, idx) => (
              <div
                key={stat.id}
                className="flex flex-col items-center lg:items-start text-center lg:text-right lg:px-6 first:lg:pr-0 last:lg:pl-0 gap-1"
              >
                <span
                  className="font-display text-headline-md sm:text-headline-lg font-bold tabular-nums leading-tight"
                  style={{ color: idx % 2 === 0 ? safePrimary : safeAccent }}
                >
                  {stat.value}
                </span>
                <span className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant">
                  {stat.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );

    const renderHeroVisualFrame = () => (
      <div
        className={`relative ${cardRadius} overflow-hidden border border-light-outline-variant shadow-md aspect-[16/10] lg:aspect-auto lg:min-h-[380px] lg:h-full w-full flex flex-col justify-end`}
        style={{ backgroundColor: safePrimary }}
      >
        {!heroImageBroken ? (
          <img
            src={heroImageUrl}
            alt="منصة نجاح التعليمية للمدارس الذكية والفصول الافتراضية"
            referrerPolicy="no-referrer"
            onError={() => setHeroImageBroken(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-white"
            style={{
              background: `linear-gradient(135deg, ${safePrimary} 0%, ${safeAccent} 100%)`,
            }}
          >
            <span className="material-symbols-outlined text-display-md opacity-85" aria-hidden="true">
              school
            </span>
            <span className="font-title text-title-lg text-center">
              {context?.platformName || 'منصة نجاح التعليمية'}
            </span>
          </div>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 p-5 sm:p-6 text-white flex flex-col gap-1">
          <span className="font-label text-label-sm text-white/85">
            بيئة رقمية متكاملة · بث مباشر · شهادات إلكترونية
          </span>
          <p className="font-title text-title-md text-white">
            بوابة مستقلة وهوية متكاملة لكل مدرسة خلال دقائق
          </p>
        </div>
      </div>
    );

    switch (sectionType) {
      case 'hero': {
        return (
          <section key="hero" className="no-print">
            {theme.heroStyle === 'gradient' ? (
              <div
                className="py-12 sm:py-16 lg:py-20"
                style={{
                  background: `linear-gradient(135deg, ${safePrimary} 0%, ${safeAccent} 100%)`,
                  color: '#FFFFFF',
                }}
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center gap-5 sm:gap-6 text-white min-w-0">
                    <span className="font-label text-label-sm tracking-wide text-white/85">
                      {t('hero.defaultBadge')}
                    </span>
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-white text-balance leading-[1.2]">
                      {heroTitle}
                    </h1>
                    <p className="font-body text-body-md sm:text-body-lg text-white/90 max-w-prose leading-relaxed">
                      {heroSubtitle}
                    </p>
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => scrollToTarget('school-registration')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} bg-white text-slate-900 font-label text-label-md shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          rocket_launch
                        </span>
                        <span>{t('hero.primaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollToTarget('lookup-section')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} border border-white/60 text-white font-label text-label-md hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          search
                        </span>
                        <span>{t('hero.tertiaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBrochure}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] ${btnRadius} bg-white/15 border border-white/40 text-white font-label text-label-md hover:bg-white/25 transition-colors cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          picture_as_pdf
                        </span>
                        <span>
                          {lang === 'en'
                            ? 'Download Platform Brochure (PDF)'
                            : 'تحميل الدليل التعريفي للمنصة (كتاب إلكتروني PDF)'}
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="lg:col-span-6 min-w-0 flex items-center">
                    <PromoVideoShowcase
                      embedded
                      platformName={
                        lang === 'en' &&
                        (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
                          ? t('app.name')
                          : context?.platformName || t('app.name')
                      }
                      logoUrl={context?.logoUrl}
                      primaryColor={safePrimary}
                      accentColor={safeAccent}
                      borderRadius={theme.borderRadius}
                      voiceoverUrl={context?.promoVoiceoverUrl}
                      onRegisterClick={() => scrollToTarget('school-registration')}
                      onOpenBrochure={handleDownloadBrochure}
                    />
                  </div>
                </div>
              </div>
            ) : theme.heroStyle === 'full-image' ? (
              <div
                className="relative py-12 sm:py-16 lg:py-20 overflow-hidden"
                style={{ backgroundColor: safePrimary }}
              >
                {!heroImageBroken && (
                  <img
                    src={heroImageUrl}
                    alt={heroTitle}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImageBroken(true)}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/70 to-black/85"
                  aria-hidden="true"
                />
                <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center text-white">
                  <div className="lg:col-span-6 flex flex-col gap-5 min-w-0">
                    <span className="font-label text-label-sm tracking-wide text-white/85">
                      {t('hero.defaultBadge')}
                    </span>
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-white text-balance leading-[1.2]">
                      {heroTitle}
                    </h1>
                    <p className="font-body text-body-md sm:text-body-lg text-white/90 max-w-2xl leading-relaxed">
                      {heroSubtitle}
                    </p>
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                      <button
                        type="button"
                        onClick={() => scrollToTarget('school-registration')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} font-label text-label-md shadow-sm hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer`}
                        style={{ backgroundColor: safeAccent, color: onAccent }}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          rocket_launch
                        </span>
                        <span>{t('hero.primaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollToTarget('lookup-section')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} bg-white text-slate-900 font-label text-label-md hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          search
                        </span>
                        <span>{t('hero.tertiaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBrochure}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] ${btnRadius} bg-white/15 border border-white/40 text-white font-label text-label-md hover:bg-white/25 transition-colors cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          picture_as_pdf
                        </span>
                        <span>
                          {lang === 'en'
                            ? 'Download Platform Brochure (PDF)'
                            : 'تحميل الدليل التعريفي للمنصة (كتاب إلكتروني PDF)'}
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="lg:col-span-6 min-w-0">
                    <PromoVideoShowcase
                      embedded
                      platformName={
                        lang === 'en' &&
                        (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
                          ? t('app.name')
                          : context?.platformName || t('app.name')
                      }
                      logoUrl={context?.logoUrl}
                      primaryColor={safePrimary}
                      accentColor={safeAccent}
                      borderRadius={theme.borderRadius}
                      voiceoverUrl={context?.promoVoiceoverUrl}
                      onRegisterClick={() => scrollToTarget('school-registration')}
                      onOpenBrochure={handleDownloadBrochure}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-gradient-to-b from-light-surface-container-lowest to-light-surface py-10 sm:py-14 lg:py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                  <div className="lg:col-span-5 flex flex-col justify-center gap-5 min-w-0">
                    <span
                      className="font-label text-label-sm tracking-wide"
                      style={{ color: safeAccent }}
                    >
                      {t('hero.defaultBadge')}
                    </span>
                    <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface text-balance leading-[1.2]">
                      {heroTitle}
                    </h1>
                    <p className="font-body text-body-md sm:text-body-lg text-light-on-surface-variant max-w-prose leading-relaxed">
                      {heroSubtitle}
                    </p>
                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => scrollToTarget('school-registration')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} font-label text-label-md shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer`}
                        style={{ backgroundColor: safePrimary, color: onPrimary }}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          rocket_launch
                        </span>
                        <span>{t('hero.primaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollToTarget('lookup-section')}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[46px] ${btnRadius} border font-label text-label-md transition-colors hover:bg-light-surface-container-low whitespace-nowrap cursor-pointer`}
                        style={{ borderColor: safePrimary, color: safePrimary }}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          search
                        </span>
                        <span>{t('hero.tertiaryCta')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadBrochure}
                        className={`inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] ${btnRadius} border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer`}
                      >
                        <span className="material-symbols-outlined text-title-md" style={{ color: safeAccent }} aria-hidden="true">
                          picture_as_pdf
                        </span>
                        <span>
                          {lang === 'en'
                            ? 'Download Platform Brochure (PDF)'
                            : 'تحميل الدليل التعريفي للمنصة (كتاب إلكتروني PDF)'}
                        </span>
                      </button>
                    </div>
                  </div>
                  <div className="lg:col-span-7 min-w-0">
                    <PromoVideoShowcase
                      embedded
                      platformName={
                        lang === 'en' &&
                        (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
                          ? t('app.name')
                          : context?.platformName || t('app.name')
                      }
                      logoUrl={context?.logoUrl}
                      primaryColor={safePrimary}
                      accentColor={safeAccent}
                      borderRadius={theme.borderRadius}
                      voiceoverUrl={context?.promoVoiceoverUrl}
                      onRegisterClick={() => scrollToTarget('school-registration')}
                      onOpenBrochure={handleDownloadBrochure}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Trust & Impact Counters Strip directly below Hero */}
            {renderTrustStatsStrip()}
          </section>
        );
      }

      case 'announcements': {
        return (
          <section
            key="announcements"
            id="announcements-showcase"
            className="py-12 lg:py-16 border-b border-light-outline-variant bg-light-surface no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div className="flex flex-col gap-1 max-w-2xl">
                  <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                    أحدث الإعلانات والعروض الترويجية
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                    مستجدات المنصة وبرامج انضمام المدارس
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className={announcements.length > 1 ? 'lg:col-span-8 min-w-0' : 'lg:col-span-12 min-w-0'}>
                  {renderHeroSliderWidget()}
                </div>

                {announcements.length > 1 && (
                  <div className="lg:col-span-4 flex flex-col gap-3 justify-between">
                    {announcements.map((item, idx) => {
                      const active = idx === safeSlideIdx;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveSlideIdx(idx)}
                          className={`text-right p-4 ${cardRadius} border transition-colors cursor-pointer flex flex-col gap-1 ${
                            active
                              ? 'bg-light-surface-container-lowest shadow-sm'
                              : 'bg-light-surface-container-low/60 border-light-outline-variant hover:bg-light-surface-container-lowest'
                          }`}
                          style={active ? { borderColor: safePrimary } : undefined}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="font-label text-label-sm"
                              style={{ color: active ? safePrimary : safeAccent }}
                            >
                              {item.badgeText || `إعلان ${idx + 1}`}
                            </span>
                            <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                              0{idx + 1}
                            </span>
                          </div>
                          <h3 className="font-title text-title-sm text-light-on-surface line-clamp-1">
                            {item.title}
                          </h3>
                          <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                            {item.subtitle}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'results-lookup': {
        const showHonorInHub = context?.showHomeLeaderboard !== false;
        return (
          <React.Fragment key="results-lookup-bundle">
            <SchoolsDirectorySection
              schools={schools}
              primaryColor={safePrimary}
              accentColor={safeAccent}
              borderRadius={theme.borderRadius}
              onVisitSchool={(slug) => onOpenSchoolSite?.(slug)}
              onLookupSchoolResults={handleSelectPartnerSchool}
            />

            <section
              id="lookup-section"
              className="py-12 lg:py-16 border-b border-light-outline-variant bg-light-surface-container-lowest no-print"
            >
              <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-6">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="flex flex-col gap-1.5 max-w-2xl">
                    <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                      {lang === 'en' ? 'Official Results & Honor Roll Hub' : 'بوابة النتائج ولوحة شرف الأوائل'}
                    </span>
                    <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                      {lang === 'en'
                        ? 'Search Exam Results or Browse Top Students'
                        : 'الاستعلام عن النتائج وأوائل الطلبة'}
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {lang === 'en'
                        ? 'Switch cleanly between instant seat-number certificate lookup and the Top 5 school honor roll.'
                        : 'استعرض شهادتك الرسمية برقم الجلوس (تُطبع على صفحة A4 واحدة) أو تصفّح لوحة شرف أوائل الطلبة في المدارس المعتمدة.'}
                    </p>
                  </div>

                  {showHonorInHub && (
                    <div
                      role="tablist"
                      aria-label={lang === 'en' ? 'Results hub tabs' : 'تبويبات النتائج والأوائل'}
                      className="inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container-low border border-light-outline-variant self-start md:self-auto shrink-0"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={resultsHubTab === 'lookup'}
                        onClick={() => setResultsHubTab('lookup')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                          resultsHubTab === 'lookup'
                            ? 'shadow-sm'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                        style={
                          resultsHubTab === 'lookup'
                            ? { backgroundColor: safePrimary, color: onPrimary }
                            : undefined
                        }
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          search
                        </span>
                        <span>{lang === 'en' ? 'Seat Number Lookup' : 'الاستعلام برقم الجلوس'}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={resultsHubTab === 'honor'}
                        onClick={() => setResultsHubTab('honor')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                          resultsHubTab === 'honor'
                            ? 'shadow-sm'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                        style={
                          resultsHubTab === 'honor'
                            ? { backgroundColor: safePrimary, color: onPrimary }
                            : undefined
                        }
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          workspace_premium
                        </span>
                        <span>{lang === 'en' ? 'Top 5 Honor Roll' : 'لوحة شرف أوائل الطلبة'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {resultsHubTab === 'lookup' || !showHonorInHub ? (
                  <PublicResultLookupSection
                    schools={schools}
                    academicYears={context?.academicYears || ACADEMIC_YEARS}
                    grades={context?.grades || []}
                    initialSchoolName={schools[0]?.name}
                    initialYear={selectedYear}
                    allowCertificatePrinting={gradingRules.allowCertificatePrinting}
                    primaryColor={safePrimary}
                    accentColor={safeAccent}
                    borderRadius={theme.borderRadius}
                    externalLookupSignal={lookupSignal}
                    onYearChange={handleYearChange}
                  />
                ) : (
                  <TopHonorRollCard
                    schools={schools}
                    defaultAcademicYears={context?.academicYears || ACADEMIC_YEARS}
                    defaultGrades={context?.grades || []}
                    primaryColor={safePrimary}
                    accentColor={safeAccent}
                    borderRadius={theme.borderRadius}
                    onViewStudentResult={handleSelectTopStudent}
                  />
                )}
              </div>
            </section>
          </React.Fragment>
        );
      }

      case 'platform-features':
        return (
          <section
            key="platform-features"
            id="platform-features"
            className="py-14 lg:py-16 border-b border-light-outline-variant bg-light-surface-container-lowest no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-xl">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex flex-col gap-2 max-w-2xl">
                  <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                    {t('features.eyebrow')}
                  </span>
                  <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                    {t('features.title')}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {t('features.subtitle')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadBrochure}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] ${btnRadius} font-label text-label-md shadow-xs hover:opacity-95 transition-opacity shrink-0 cursor-pointer`}
                  style={{ backgroundColor: safePrimary, color: onPrimary }}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    picture_as_pdf
                  </span>
                  <span>
                    {lang === 'en'
                      ? 'Download Platform Brochure (PDF)'
                      : 'تحميل الدليل التعريفي للمنصة (كتاب إلكتروني PDF)'}
                  </span>
                </button>
              </div>

              <div
                className={
                  isListLayout
                    ? 'flex flex-col gap-gutter-md'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md'
                }
              >
                {valuePropositions.map((feat, idx) => (
                  <article
                    key={feat.id}
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface p-6 flex ${
                      isListLayout ? 'flex-col sm:flex-row sm:items-center' : 'flex-col'
                    } gap-4 shadow-xs`}
                  >
                    <div className="flex items-center justify-between gap-3 shrink-0">
                      <div
                        className={`w-12 h-12 ${cardRadius} flex items-center justify-center shrink-0`}
                        style={{ backgroundColor: `${safePrimary}14`, color: safePrimary }}
                        aria-hidden="true"
                      >
                        <span className="material-symbols-outlined text-headline-sm">
                          {feat.icon}
                        </span>
                      </div>
                      {!isListLayout && (
                        <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
                          0{idx + 1}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        {feat.title}
                      </h3>
                      <p className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant leading-relaxed">
                        {feat.description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'subscription-plans':
        return (
          <section
            key="subscription-plans"
            id="subscription-plans"
            className="py-14 lg:py-16 bg-light-surface-container-lowest border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-xl">
              <div className="flex flex-col gap-2 max-w-2xl">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  {t('plans.eyebrow')}
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                  {t('plans.title')}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {t('plans.subtitle')}
                </p>
              </div>

              <SubscriptionCalculator
                studentCount={calcStudentCount}
                onStudentCountChange={setCalcStudentCount}
                recommendedPlan={recommendedPlan}
                primaryColor={safePrimary}
                accentColor={safeAccent}
                borderRadius={theme.borderRadius}
                onChooseRecommended={handleChoosePlanForSignup}
              />

              <div
                className={
                  isListLayout
                    ? 'flex flex-col gap-gutter-md'
                    : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch'
                }
              >
                {subscriptionPlans.map((plan) => {
                  const isRecommended = recommendedPlan?.id === plan.id;
                  const cleanPlanName = plan.name.replace(/^باقة\s+/, '');
                  const capacityText =
                    plan.unlimitedStudents || plan.maxStudents >= 10000
                      ? t('plans.unlimitedStudents')
                      : t('plans.upToStudents', {
                          count: plan.maxStudents.toLocaleString('en-US'),
                        });
                  return (
                    <article
                      key={plan.id}
                      data-recommended={isRecommended ? 'true' : 'false'}
                      className={`${cardRadius} p-6 sm:p-gutter-lg flex ${
                        isListLayout
                          ? 'flex-col md:flex-row md:items-center'
                          : 'flex-col'
                      } justify-between gap-gutter-lg border transition-all ${
                        isRecommended
                          ? 'bg-light-surface shadow-md border-2'
                          : 'bg-light-surface-container-lowest border-light-outline-variant shadow-sm'
                      }`}
                      style={isRecommended ? { borderColor: safePrimary } : undefined}
                    >
                      <div className="flex flex-col gap-gutter-md flex-1">
                        <div className="flex items-start justify-between gap-gutter-sm">
                          <div className="flex flex-col gap-1">
                            <h3 className="font-headline text-headline-sm text-light-on-surface">
                              {lang === 'ar' ? `باقة ${cleanPlanName}` : cleanPlanName}
                            </h3>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {plan.targetAudience || capacityText}
                            </span>
                          </div>
                          {isRecommended ? (
                            <span
                              className="font-label text-label-sm whitespace-nowrap shrink-0"
                              style={{ color: safeAccent }}
                            >
                              {lang === 'en' ? 'Recommended for you' : 'الباقة الأنسب لمدرستك'}
                            </span>
                          ) : plan.highlighted ? (
                            <span
                              className="font-label text-label-sm whitespace-nowrap shrink-0"
                              style={{ color: safePrimary }}
                            >
                              {lang === 'en' ? t('plans.mostPopular') : plan.badgeText || t('plans.mostPopular')}
                            </span>
                          ) : null}
                        </div>

                        <div className="pb-gutter-md border-b border-light-outline-variant flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2">
                            <span
                              className="font-display text-display-md tabular-nums"
                              style={{ color: safePrimary }}
                            >
                              {formatMoney(plan.priceSar)}
                            </span>
                            <span className="font-label text-label-md text-light-on-surface-variant">
                              / {localizeDuration(plan.durationLabel)}
                            </span>
                          </div>
                          <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                            {capacityText}
                          </span>
                        </div>

                        <ul className="flex flex-col gap-2.5">
                          {plan.features.map((feat, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 font-body text-body-md text-light-on-surface"
                            >
                              <span
                                className="material-symbols-outlined text-title-md shrink-0 mt-0.5"
                                style={{ color: safeAccent }}
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleChoosePlanForSignup(plan.id)}
                        className={`${
                          isListLayout ? 'md:w-auto px-gutter-lg' : 'w-full'
                        } py-3 min-h-[44px] ${btnRadius} font-label text-label-md transition-opacity hover:opacity-90 cursor-pointer shrink-0`}
                        style={
                          isRecommended
                            ? { backgroundColor: safePrimary, color: onPrimary }
                            : {
                                border: `1px solid ${safePrimary}`,
                                color: safePrimary,
                                backgroundColor: 'transparent',
                              }
                        }
                      >
                        {t('plans.choosePlan', { name: cleanPlanName })}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'school-registration':
        return (
          <section
            key="school-registration"
            ref={registrationSectionRef}
            id="school-registration"
            className="py-14 border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
              <div className="lg:col-span-5 flex flex-col gap-gutter-md">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  {t('reg.eyebrow')}
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                  {t('reg.title')}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {t('reg.subtitle')}
                </p>
                <p className="font-label text-label-sm text-light-secondary">
                  {t('reg.supportedWalletsHint')}
                </p>

                {selectedPaymentMethod && (
                  <div
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-sm shadow-sm`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-2">
                      <span className="font-title text-title-md" style={{ color: safePrimary }}>
                        {t('reg.selectedPaymentTitle')}
                      </span>
                      <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                        {localizePaymentType(selectedPaymentMethod.type)}
                      </span>
                    </div>
                    <span className="font-title text-title-md text-light-on-surface">
                      {selectedPaymentMethod.title}
                    </span>
                    <div className="flex flex-col gap-1 text-body-sm font-body text-light-on-surface-variant">
                      <div>
                        {t('reg.beneficiary')}{' '}
                        <strong className="text-light-on-surface">
                          {selectedPaymentMethod.beneficiaryName}
                        </strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{t('reg.accountNumber')}</span>
                        <code
                          dir="ltr"
                          className="px-2 py-1 rounded bg-light-surface-container-low border border-light-outline-variant font-mono tabular-nums select-all"
                          style={{ color: safePrimary }}
                        >
                          {selectedPaymentMethod.accountNumber}
                        </code>
                      </div>
                    </div>
                    {selectedPaymentMethod.instructions && (
                      <p className="font-body text-body-sm text-light-on-surface-variant pt-1">
                        {selectedPaymentMethod.instructions}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7">
                {!allowRegistration ? (
                  <div
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-sm`}
                  >
                    <span
                      className="material-symbols-outlined text-headline-lg text-light-outline"
                      aria-hidden="true"
                    >
                      domain_disabled
                    </span>
                    <h3 className="font-title text-title-lg text-light-on-surface">
                      {t('reg.closedTitle')}
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      {context?.supportPhone || '+967 770 099 441'} · {context?.supportEmail || 'support@najah-edu.ye'}
                    </p>
                  </div>
                ) : regSuccess ? (
                  <div
                    role="status"
                    className={`${cardRadius} border border-light-secondary/40 bg-light-surface-container-lowest p-gutter-xl shadow-sm flex flex-col gap-gutter-md`}
                  >
                    <div className="flex items-center gap-3" style={{ color: safeAccent }}>
                      <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                        task_alt
                      </span>
                      <h3 className="font-headline text-headline-sm text-light-on-surface">
                        {t('reg.successTitle')}
                      </h3>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      وصل طلب انضمام <strong>{regSuccess.schoolName}</strong> ({regSuccess.subdomain}) وإيصال السداد المرجعي (
                      <span dir="ltr" className="tabular-nums">
                        {regSuccess.paymentReference}
                      </span>
                      ) إلى لوحة تحكم مالك المنصة. فور مراجعة الإيصال واعتماد الطلب، سيتم تفعيل حساب مدير المدرسة ({regSuccess.principalEmail}) تلقائياً.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setRegSuccess(null)}
                        className={`px-gutter-lg py-2.5 ${btnRadius} border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer`}
                        style={{ color: safePrimary }}
                      >
                        تقديم طلب مدرسة أخرى
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleSchoolJoinSubmit(e)}
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-gutter-md`}
                    noValidate
                  >
                    <h3 className="font-title text-title-lg text-light-on-surface border-b border-light-outline-variant pb-3">
                      {t('reg.formTitle')}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.schoolName')}
                        </span>
                        <input
                          type="text"
                          required
                          value={regSchoolName}
                          onChange={(e) => setRegSchoolName(e.target.value)}
                          placeholder={t('reg.schoolNamePh')}
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.subdomain')}
                        </span>
                        <div
                          className="flex items-center rounded-lg border border-light-outline-variant overflow-hidden bg-light-surface-container-lowest min-w-0"
                          dir="ltr"
                        >
                          <input
                            type="text"
                            required
                            value={regSubdomain}
                            onChange={(e) => setRegSubdomain(e.target.value)}
                            placeholder="albayan"
                            className="flex-1 min-w-0 min-h-[44px] px-3 py-2.5 outline-none text-left font-body text-body-md"
                          />
                          <span className="px-2.5 sm:px-3 py-2.5 bg-light-surface-container-low text-light-on-surface-variant font-body text-body-sm border-l border-light-outline-variant shrink-0">
                            .najah-edu.ye
                          </span>
                        </div>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.principalName')}
                        </span>
                        <input
                          type="text"
                          required
                          value={regPrincipalName}
                          onChange={(e) => setRegPrincipalName(e.target.value)}
                          placeholder={t('reg.principalNamePh')}
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.principalEmail')}
                        </span>
                        <input
                          type="email"
                          dir="ltr"
                          required
                          value={regPrincipalEmail}
                          onChange={(e) => setRegPrincipalEmail(e.target.value)}
                          placeholder="principal@school.ye"
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.phone')}
                        </span>
                        <input
                          type="tel"
                          dir="ltr"
                          required
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder={t('reg.phonePh')}
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.password')}
                        </span>
                        <div className="relative flex items-center">
                          <input
                            type={showRegPassword ? 'text' : 'password'}
                            required
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder={t('reg.passwordPh')}
                            className="w-full px-gutter-md pl-10 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((prev) => !prev)}
                            aria-label={showRegPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                            className="absolute left-2.5 text-light-outline hover:text-light-on-surface cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              {showRegPassword ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                        </div>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-2 border-t border-light-outline-variant">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.plan')}
                        </span>
                        <select
                          value={regPlanId}
                          onChange={(e) => setRegPlanId(e.target.value)}
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        >
                          {subscriptionPlans.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {formatMoney(p.priceSar)} / {localizeDuration(p.durationLabel)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          {t('reg.paymentMethod')}
                        </span>
                        <select
                          value={regPaymentMethodId}
                          onChange={(e) => setRegPaymentMethodId(e.target.value)}
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        >
                          {paymentMethods.map((m) => (
                            <option key={m.id} value={m.id}>
                              {localizePaymentType(m.type)} — {m.title}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          رقم مرجع التحويل / السند *
                        </span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={regPaymentRef}
                          onChange={(e) => setRegPaymentRef(e.target.value)}
                          placeholder="TRX-2026-99102"
                          className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <div className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          إرفاق صورة إيصال التحويل (PNG/JPG/WEBP)
                        </span>
                        <div className="flex items-center gap-2">
                          <label
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-low hover:border-light-primary cursor-pointer font-label text-label-sm"
                            style={{ color: safePrimary }}
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              upload_file
                            </span>
                            <span className="truncate">
                              {regReceiptFileName || 'اختر صورة الإيصال (اختياري)'}
                            </span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handleReceiptUpload}
                              className="sr-only"
                            />
                          </label>
                          {regReceiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                setRegReceiptDataUrl('');
                                setRegReceiptFileName('');
                              }}
                              aria-label="إزالة صورة الإيصال"
                              className="p-2 rounded-lg border border-light-outline-variant text-error hover:bg-error-container cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {regReceiptDataUrl && (
                      <div className="flex items-center gap-3 p-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                        <img
                          src={regReceiptDataUrl}
                          alt="معاينة إيصال التحويل"
                          className="w-16 h-16 rounded object-cover border border-light-outline-variant"
                        />
                        <div className="flex flex-col">
                          <span className="font-label text-label-sm text-light-on-surface">
                            تم إرفاق صورة الإيصال بنجاح
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {regReceiptFileName}
                          </span>
                        </div>
                      </div>
                    )}

                    {selectedPlan && (
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-2 font-body text-body-sm">
                        <span>
                          {t('reg.selectedPlanSummary')} <strong>{selectedPlan.name}</strong> ({selectedPlan.maxStudents.toLocaleString('en-US')})
                        </span>
                        <span
                          className="font-title text-title-md tabular-nums"
                          style={{ color: safePrimary }}
                        >
                          {t('reg.amountDue')} {formatMoney(selectedPlan.priceSar)} /{' '}
                          {localizeDuration(selectedPlan.durationLabel)}
                        </span>
                      </div>
                    )}

                    {regError && (
                      <div
                        role="alert"
                        className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          error
                        </span>
                        <span>{regError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={regSubmitting}
                      className={`w-full inline-flex items-center justify-center gap-2 px-gutter-lg py-3.5 ${btnRadius} font-label text-label-lg shadow-sm disabled:opacity-50 hover:opacity-90 transition-opacity cursor-pointer`}
                      style={{ backgroundColor: safePrimary, color: onPrimary }}
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        send
                      </span>
                      <span>
                        {regSubmitting
                          ? t('reg.submitting')
                          : t('reg.submitBtn')}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        );

      case 'honor-roll':
        // Merged into the unified #lookup-section hub when results-lookup is visible
        if (orderedVisibleSections.some((s) => s.type === 'results-lookup')) return null;
        if (context?.showHomeLeaderboard === false) return null;
        return (
          <TopHonorRollCard
            key="honor-roll"
            schools={schools}
            defaultAcademicYears={context?.academicYears || ACADEMIC_YEARS}
            defaultGrades={context?.grades || []}
            primaryColor={safePrimary}
            accentColor={safeAccent}
            borderRadius={theme.borderRadius}
            onViewStudentResult={handleSelectTopStudent}
          />
        );

      case 'contact-directory':
        return (
          <section
            key="contact-directory"
            className="py-12 lg:py-16 border-t border-light-outline-variant bg-light-surface no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div
                id="verify-certificate"
                className={`${hasVisibleSocialLinks ? 'lg:col-span-6' : 'lg:col-span-12'} p-6 ${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-gutter-md min-w-0`}
              >
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    {t('verify.title')}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {t('verify.subtitle')}
                  </p>
                </div>

                <form onSubmit={handleVerifySubmit} className="flex flex-col sm:flex-row gap-gutter-sm">
                  <input
                    type="text"
                    dir="ltr"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="VER-2026-88412"
                    className="flex-1 min-h-[44px] px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md tabular-nums text-right focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    className={`min-h-[44px] px-gutter-lg py-2.5 ${btnRadius} font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer`}
                    style={{ backgroundColor: safePrimary, color: onPrimary }}
                  >
                    {t('verify.btn')}
                  </button>
                </form>

                {verifyResult && (
                  <div
                    role="status"
                    className={`p-gutter-md ${cardRadius} border font-body text-body-sm flex items-start gap-2 ${
                      verifyResult.valid
                        ? 'bg-success-container text-on-success-container border-success/30'
                        : 'bg-error-container text-on-error-container border-error/30'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                      {verifyResult.valid ? 'verified' : 'error'}
                    </span>
                    <span>{verifyResult.message}</span>
                  </div>
                )}
              </div>

              {hasVisibleSocialLinks && (
                <div
                  id="platform-social-hub"
                  className={`lg:col-span-6 p-6 ${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-4 min-w-0`}
                >
                  <div className="flex flex-col gap-0.5 border-b border-light-outline-variant pb-3">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      {t('social.title')}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {t('social.subtitle')}
                    </p>
                  </div>
                  <SocialLinksHub
                    socialLinks={effectiveSocialLinks}
                    variant="contact"
                    primaryColor={safePrimary}
                    accentColor={safeAccent}
                    borderRadius={theme.borderRadius}
                  />
                </div>
              )}
            </div>
          </section>
        );

      case 'faq':
        if (faqs.length === 0) return null;
        return (
          <section
            key="faq"
            id="faq-section"
            className="py-14 lg:py-16 border-t border-light-outline-variant bg-light-surface-container-lowest no-print"
          >
            <div className="max-w-4xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-xl">
              <div className="flex flex-col gap-2 text-center items-center">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  {t('faq.eyebrow')}
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
                  {t('faq.title')}
                </h2>
              </div>

              <div className="flex flex-col gap-3">
                {faqs.map((item) => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`${cardRadius} border transition-colors ${
                        isOpen
                          ? 'bg-light-surface shadow-xs'
                          : 'bg-light-surface-container-lowest border-light-outline-variant'
                      }`}
                      style={isOpen ? { borderColor: safePrimary } : undefined}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                        className="w-full px-5 sm:px-6 py-4 min-h-[54px] flex items-center justify-between gap-4 text-right cursor-pointer"
                      >
                        <span className="font-title text-title-md text-light-on-surface">
                          {item.question}
                        </span>
                        <span
                          className={`material-symbols-outlined text-title-lg shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          style={{ color: safePrimary }}
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </button>
                      {isOpen && (
                        <div className="px-5 sm:px-6 pb-5 pt-1 border-t border-light-outline-variant/60">
                          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                            {item.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col overflow-x-hidden"
      style={{ backgroundColor: safeBg, fontFamily: fontCss }}
    >
      {/* Breaking News Ticker */}
      <div
        role="status"
        className="border-b border-black/10 no-print"
        style={{ backgroundColor: safeAccent, color: onAccent }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1 font-label text-label-sm whitespace-nowrap shrink-0 opacity-95">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                campaign
              </span>
              <span>{lang === 'en' ? 'Latest:' : 'أخبار عاجلة:'}</span>
            </span>
            <p className="font-body text-body-sm truncate">
              {context?.announcementBanner ||
                announcements[0]?.title ||
                (lang === 'en'
                  ? 'Official exam results and school portals are live for the current academic year.'
                  : 'تم تفعيل بوابات المدارس الرسمية ونشر نتائج الاختبارات المعتمدة للعام الدراسي الحالي.')}
            </p>
          </div>
          <a
            href="#lookup-section"
            className="hidden sm:inline-flex items-center gap-1 font-label text-label-sm underline underline-offset-4 whitespace-nowrap shrink-0 hover:opacity-85"
          >
            <span>{lang === 'en' ? 'Check results' : 'استعلام سريع'}</span>
          </a>
        </div>
      </div>

      {/* Sticky Glassmorphism Navigation */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-light-outline-variant/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg py-2.5 flex items-center justify-between gap-3 lg:gap-5">
          <a
            href="#top"
            className="flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded min-w-0 shrink-0"
          >
            <BrandLogo logoUrl={context?.logoUrl} size="sm" />
            <span
              className="font-title text-title-md leading-tight whitespace-nowrap truncate"
              style={{ color: safePrimary }}
            >
              {lang === 'en' &&
              (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
                ? t('app.name')
                : context?.platformName || t('app.name')}
            </span>
          </a>

          <nav
            aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'}
            className="hidden lg:flex items-center gap-5 min-w-0"
          >
            <a
              href="#top"
              className="font-label text-label-sm hover:underline whitespace-nowrap shrink-0"
              style={{ color: safePrimary }}
            >
              {t('nav.home')}
            </a>
            <a
              href="#platform-features"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.features')}
            </a>
            <a
              href="#schools-directory"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'en' ? 'Schools' : 'دليل المدارس'}
            </a>
            <a
              href="#lookup-section"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'en' ? 'Results' : 'النتائج وأوائل الطلبة'}
            </a>
            <a
              href="#subscription-plans"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.plans')}
            </a>
            <a
              href="#faq-section"
              className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              {t('nav.faq')}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden lg:flex items-center gap-2">
              <LanguageSwitcher variant="light" compact />
              <PWAInstallButton variant="light" compact />
            </div>

            {session ? (
              <button
                type="button"
                onClick={onGoToDashboard}
                className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 min-h-[40px] py-2 ${btnRadius} font-label text-label-sm shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer`}
                style={{ backgroundColor: safePrimary, color: onPrimary }}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  dashboard
                </span>
                <span>{t('app.myDashboard')} ({session.name.split(' ')[0]})</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[40px] py-2 ${btnRadius} border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
                >
                  <span>{t('app.login')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToTarget('school-registration')}
                  className={`hidden sm:inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] py-2 ${btnRadius} font-label text-label-sm shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer`}
                  style={{ backgroundColor: safePrimary, color: onPrimary }}
                >
                  <span>{lang === 'en' ? 'Register School' : 'سجّل مدرستك'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={t('nav.openMenu')}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-low text-light-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {mobileNavOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="lg:hidden border-t border-light-outline-variant bg-white/95 backdrop-blur-md px-4 sm:px-gutter-lg py-3 flex flex-col gap-1">
            <a
              href="#top"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md hover:bg-light-surface-container-low"
              style={{ color: safePrimary }}
            >
              {t('nav.home')}
            </a>
            <a
              href="#platform-features"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {t('nav.whyUs')}
            </a>
            <a
              href="#schools-directory"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {lang === 'en' ? 'Verified Schools' : 'دليل المدارس المعتمدة'}
            </a>
            <a
              href="#lookup-section"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {lang === 'en' ? 'Results & Honor Roll' : 'النتائج وأوائل الطلبة'}
            </a>
            <a
              href="#subscription-plans"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {t('nav.subscriptionPlans')}
            </a>
            <a
              href="#school-registration"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {t('nav.registerSchool')}
            </a>
            <a
              href="#faq-section"
              onClick={() => setMobileNavOpen(false)}
              className="py-2.5 px-2 rounded-lg font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low"
            >
              {t('nav.faq')}
            </a>
            <div className="pt-2 border-t border-light-outline-variant/60 flex items-center justify-between gap-2">
              <LanguageSwitcher variant="light" compact />
              <PWAInstallButton variant="light" />
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {orderedVisibleSections.map((sec) => renderSection(sec.id, sec.type))}
      </main>

      <footer
        id="about-platform"
        className="bg-light-surface-container-lowest border-t border-light-outline-variant py-8 sm:py-gutter-xl no-print"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2.5">
                <BrandLogo logoUrl={context?.logoUrl} size="sm" />
                <span className="font-title text-title-lg" style={{ color: safePrimary }}>
                  {lang === 'en' &&
                  (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
                    ? t('app.name')
                    : context?.platformName || t('app.name')}
                </span>
              </div>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {context?.contactAddress || t('footer.yemenDefaultAddress')} · {t('footer.phone')}{' '}
                <span dir="ltr" className="tabular-nums">{context?.supportPhone || '+967 770 099 441'}</span> · {t('footer.email')}{' '}
                <span dir="ltr">{context?.supportEmail || 'support@najah-edu.ye'}</span>
              </span>
            </div>

            {hasVisibleSocialLinks && (
              <SocialLinksHub
                socialLinks={effectiveSocialLinks}
                variant="footer"
                primaryColor={safePrimary}
                accentColor={safeAccent}
                borderRadius={theme.borderRadius}
              />
            )}
          </div>

          <div className="pt-4 border-t border-light-outline-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-body-sm font-body text-light-on-surface-variant">
            <p>© 2026 {lang === 'en' ? t('app.name') : context?.platformName || t('app.name')}. {t('footer.rights')}</p>
            <div className="flex flex-wrap items-center gap-4">
              <a href="#platform-features" className="hover:text-light-on-surface">
                {t('nav.features')}
              </a>
              <a href="#lookup-section" className="hover:text-light-on-surface">
                {t('nav.lookup')}
              </a>
              <a href="#subscription-plans" className="hover:text-light-on-surface">
                {t('nav.plans')}
              </a>
              <a href="#school-registration" className="hover:text-light-on-surface">
                {t('nav.registerSchool')}
              </a>
              <a href="#faq-section" className="hover:text-light-on-surface">
                {t('nav.faq')}
              </a>
            </div>
          </div>
        </div>
      </footer>

      <PlatformEbookModal
        isOpen={ebookOpen}
        onClose={() => setEbookOpen(false)}
        platformName={
          lang === 'en' &&
          (!context?.platformName || context.platformName === 'منصة نجاح التعليمية')
            ? t('app.name')
            : context?.platformName || t('app.name')
        }
        platformTagline={context?.platformTagline || INITIAL_PLATFORM_SETTINGS.platformTagline}
        logoUrl={context?.logoUrl}
        primaryColor={safePrimary}
        accentColor={safeAccent}
        contactAddress={context?.contactAddress || t('footer.yemenDefaultAddress')}
        supportEmail={context?.supportEmail || 'support@najah-edu.ye'}
        supportPhone={context?.supportPhone || '+967 770 099 441'}
        plans={subscriptionPlans}
      />

      <AIChatWidget
        scope="platform"
        enabled={context?.aiChat?.enabled !== false}
        welcomeMessage={context?.aiChat?.welcomeMessage}
        primaryColor={safePrimary}
        accentColor={safeAccent}
        onAction={(action) => {
          if (action === 'lookup_results') {
            document.getElementById('lookup-section')?.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'register_school') {
            document.getElementById('school-registration')?.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'whatsapp') {
            const phone =
              context?.aiChat?.whatsappPhone ||
              context?.supportPhone ||
              '+967770099441';
            const href = buildWhatsAppHref(phone, 'مرحباً، أود الاستفسار عن منصة نجاح التعليمية');
            if (href && href !== '#') {
              const link = document.createElement('a');
              link.href = href;
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }
          }
        }}
      />
    </div>
  );
};
