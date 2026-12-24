import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { ACADEMIC_YEARS } from '../data/platformData';
import type {
  CustomContentSection,
  GradeLeaderboardGroup,
  PublicSchoolSummary,
  SchoolFacultyMember,
  SchoolGalleryItem,
  SchoolHomepageConfig,
  SchoolNewsCategory,
  SchoolNewsPost,
} from '../types';
import {
  buildWhatsAppHref,
  DEFAULT_SCHOOL_SECTIONS,
  getButtonRadiusClass,
  getContrastForeground,
  getFontCssValue,
  getRadiusClass,
  sanitizeHexColor,
} from '../utils/themeDesign';
import { BrandLogo } from './BrandLogo';
import { AIChatWidget } from './AIChatWidget';
import {
  PublicGradingRulesSummary,
  PublicResultLookupSection,
} from './PublicResultLookupSection';

interface SchoolSubdomainSiteProps {
  slug: string;
  onBackToPortal: () => void;
  onOpenLogin: () => void;
}

interface SchoolSitePayload {
  school: PublicSchoolSummary;
  suspended: boolean;
  homepageConfig: SchoolHomepageConfig;
  newsPosts: SchoolNewsPost[];
  activeAcademicYear: string;
  activeSemester: string;
  academicYears?: string[];
  gradeLevels?: string[];
  schoolAnnouncement: string;
  principalName: string;
  showSchoolHonorRoll: boolean;
  allowParentPortal: boolean;
  gradingRules?: PublicGradingRulesSummary;
  leaderboardGroups: GradeLeaderboardGroup[];
  quickStats?: {
    studentCount: number;
    teacherCount: number;
    passRate: number;
  };
  facultyShowcase?: SchoolFacultyMember[];
  whatsappPhone?: string;
  aiChat?: {
    enabled: boolean;
    welcomeMessage?: string;
    whatsappPhone?: string;
  };
  platformFooter?: {
    name: string;
    logoUrl?: string;
  };
}

const NEWS_CATEGORIES: Array<'الكل' | SchoolNewsCategory> = [
  'الكل',
  'أخبار المدرسة',
  'تعاميم إدارية',
  'أنشطة وفعاليات',
  'جدول اختبارات',
  'إنجازات وتكريم',
];

export const SchoolSubdomainSite: React.FC<SchoolSubdomainSiteProps> = ({
  slug,
  onBackToPortal,
  onOpenLogin,
}) => {
  const [site, setSite] = useState<SchoolSitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'الكل' | SchoolNewsCategory>('الكل');
  const [activePost, setActivePost] = useState<SchoolNewsPost | null>(null);
  const [activeGalleryItem, setActiveGalleryItem] = useState<SchoolGalleryItem | null>(null);

  // Online Student Admission Form state
  const [admStudentName, setAdmStudentName] = useState('');
  const [admGradeLevel, setAdmGradeLevel] = useState('');
  const [admPreviousSchool, setAdmPreviousSchool] = useState('');
  const [admGuardianPhone, setAdmGuardianPhone] = useState('');
  const [admNotes, setAdmNotes] = useState('');
  const [admSubmitting, setAdmSubmitting] = useState(false);
  const [admError, setAdmError] = useState('');
  const [admReceipt, setAdmReceipt] = useState<{
    referenceCode: string;
    studentName: string;
    gradeLevel: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg('');
    apiFetch<SchoolSitePayload>(`/api/public/school-site/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setSite(res);
        if (res.gradeLevels && res.gradeLevels.length > 0) {
          setAdmGradeLevel((prev) => prev || res.gradeLevels![0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof ApiError ? err.message : 'تعذر تحميل بوابة المدرسة.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const filteredPosts = useMemo(() => {
    const posts = site?.newsPosts || [];
    if (selectedCategory === 'الكل') return posts;
    return posts.filter((p) => p.category === selectedCategory);
  }, [site, selectedCategory]);

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-50px)] flex items-center justify-center bg-light-surface">
        <p className="font-body text-body-lg text-light-on-surface-variant">
          جاري تحميل البوابة المستقلة للمدرسة...
        </p>
      </div>
    );
  }

  if (errorMsg || !site) {
    return (
      <div className="min-h-[calc(100vh-50px)] flex items-center justify-center p-gutter-lg bg-light-surface">
        <div className="max-w-md w-full rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center flex flex-col items-center gap-gutter-md shadow-sm">
          <span className="material-symbols-outlined text-display-md text-error" aria-hidden="true">
            domain_disabled
          </span>
          <h1 className="font-headline text-headline-sm text-light-on-surface">
            تعذر العثور على بوابة المدرسة
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            {errorMsg || 'النطاق الفرعي المطلوب غير مسجل في المنصة.'}
          </p>
          <button
            type="button"
            onClick={onBackToPortal}
            className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
          >
            العودة للبوابة الموحدة
          </button>
        </div>
      </div>
    );
  }

  const { school, homepageConfig } = site;
  const safePrimary = sanitizeHexColor(homepageConfig.primaryColor, '#1E3A8A');
  const safeAccent = sanitizeHexColor(homepageConfig.accentColor, '#006A61');
  const safeBg = sanitizeHexColor(homepageConfig.backgroundColor, '#F8FAFC');
  const onPrimary = getContrastForeground(safePrimary);
  const onAccent = getContrastForeground(safeAccent);
  const cardRadius = getRadiusClass(homepageConfig.borderRadius);
  const btnRadius = getButtonRadiusClass(homepageConfig.borderRadius);
  const fontCss = getFontCssValue(homepageConfig.fontFamily);
  const isListLayout = homepageConfig.cardLayout === 'list';

  const orderedSections = (() => {
    const base =
      homepageConfig.sections && homepageConfig.sections.length > 0
        ? [...homepageConfig.sections]
        : [...DEFAULT_SCHOOL_SECTIONS];
    const existingIds = new Set(base.map((s) => s.id));
    const contactIdx = base.findIndex((s) => s.type === 'contact');
    const missing = DEFAULT_SCHOOL_SECTIONS.filter((def) => !existingIds.has(def.id));
    if (missing.length > 0) {
      if (contactIdx >= 0) {
        base.splice(contactIdx, 0, ...missing);
      } else {
        base.push(...missing);
      }
    }
    return base
      .map((s, idx) => ({ ...s, order: idx + 1 }))
      .filter((s) => s.visible)
      .sort((a, b) => a.order - b.order);
  })();

  const customSectionMap = new Map<string, CustomContentSection>();
  for (const cs of homepageConfig.customSections || []) {
    customSectionMap.set(cs.id, cs);
  }

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdmError('');
    if (admStudentName.trim().length < 3) {
      setAdmError('يرجى إدخال اسم الطالب الثلاثي أو الرباعي.');
      return;
    }
    if (!admGradeLevel.trim()) {
      setAdmError('يرجى اختيار الصف الدراسي المطلوب.');
      return;
    }
    if (admPreviousSchool.trim().length < 2) {
      setAdmError('يرجى إدخال اسم المدرسة السابقة (أو كتابة: مستجد).');
      return;
    }
    if (admGuardianPhone.replace(/[^0-9]/g, '').length < 8) {
      setAdmError('يرجى إدخال رقم هاتف ولي أمر صحيح.');
      return;
    }

    setAdmSubmitting(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        referenceCode?: string;
        application: { referenceCode?: string; studentName: string; gradeLevel: string };
      }>(`/api/public/school-site/${encodeURIComponent(slug)}/admissions`, {
        method: 'POST',
        body: JSON.stringify({
          studentName: admStudentName.trim(),
          gradeLevel: admGradeLevel.trim(),
          previousSchool: admPreviousSchool.trim(),
          guardianPhone: admGuardianPhone.trim(),
          notes: admNotes.trim(),
        }),
      });
      setAdmReceipt({
        referenceCode: res.application.referenceCode || res.referenceCode || 'ADM-PENDING',
        studentName: res.application.studentName,
        gradeLevel: res.application.gradeLevel,
      });
      setAdmStudentName('');
      setAdmPreviousSchool('');
      setAdmGuardianPhone('');
      setAdmNotes('');
    } catch (err) {
      setAdmError(err instanceof ApiError ? err.message : 'تعذر إرسال طلب الالتحاق حالياً.');
    } finally {
      setAdmSubmitting(false);
    }
  };

  const renderHeroQuickStats = (darkBg: boolean) => {
    const stats = site.quickStats;
    if (!stats) return null;
    const textCls = darkBg ? 'text-white' : 'text-light-on-surface';
    const subCls = darkBg ? 'text-white/80' : 'text-light-on-surface-variant';
    const borderCls = darkBg ? 'border-white/25' : 'border-light-outline-variant';
    const items = [
      { label: 'عدد الطلاب', value: stats.studentCount.toLocaleString('en-US') },
      { label: 'الهيئة التعليمية', value: stats.teacherCount.toLocaleString('en-US') },
      { label: 'نسبة النجاح', value: `${stats.passRate}%` },
    ];
    return (
      <div
        className={`grid grid-cols-3 divide-x divide-x-reverse border-t ${borderCls} pt-4 mt-2 ${
          darkBg ? 'divide-white/25' : 'divide-light-outline-variant'
        }`}
      >
        {items.map((item) => (
          <div key={item.label} className="px-3 first:pr-0 last:pl-0 flex flex-col gap-0.5">
            <span
              className={`font-display text-headline-sm sm:text-headline-md font-bold tabular-nums leading-tight ${textCls}`}
              style={!darkBg ? { color: safePrimary } : undefined}
            >
              {item.value}
            </span>
            <span className={`font-body text-body-sm ${subCls}`}>{item.label}</span>
          </div>
        ))}
      </div>
    );
  };

  const whatsappHref = buildWhatsAppHref(
    site.whatsappPhone || homepageConfig.contactPhone || '+967770099441',
    `مرحباً إدارة ${school.name}، أود الاستفسار عبر بوابة المدرسة الإلكترونية.`
  );

  const renderSection = (secId: string, secType: string) => {
    if (secType === 'custom') {
      const custom = customSectionMap.get(secId);
      if (!custom || !custom.visible) return null;
      return (
        <section
          key={custom.id}
          id={custom.id}
          className="py-10 lg:py-12 border-b border-light-outline-variant bg-light-surface-container-lowest no-print"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <article
              className={`${cardRadius} border border-light-outline-variant bg-light-surface p-gutter-lg md:p-gutter-xl grid grid-cols-1 ${
                custom.imageUrl ? 'lg:grid-cols-12' : ''
              } gap-gutter-lg items-center shadow-sm`}
            >
              <div className={`${custom.imageUrl ? 'lg:col-span-7' : ''} flex flex-col gap-gutter-sm`}>
                <h2 className="font-headline text-headline-md" style={{ color: safePrimary }}>
                  {custom.title}
                </h2>
                <p className="font-body text-body-lg text-light-on-surface leading-relaxed whitespace-pre-line">
                  {custom.body}
                </p>
              </div>
              {custom.imageUrl && (
                <div className="lg:col-span-5">
                  <div
                    className={`${cardRadius} overflow-hidden border border-light-outline-variant aspect-[16/10] bg-light-surface-container-low`}
                  >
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

    switch (secType) {
      case 'hero': {
        if (homepageConfig.heroStyle === 'full-image') {
          return (
            <section
              key="hero"
              className="relative py-16 lg:py-24 border-b border-light-outline-variant overflow-hidden no-print"
              style={{ backgroundColor: safePrimary }}
            >
              {homepageConfig.heroImageUrl && (
                <img
                  src={homepageConfig.heroImageUrl}
                  alt={school.name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div
                className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/65 to-black/80"
                aria-hidden="true"
              />
              <div className="relative z-10 max-w-5xl mx-auto px-gutter-md lg:px-gutter-lg text-center text-white flex flex-col items-center gap-gutter-md">
                <span className="font-label text-label-md text-white/90">
                  {homepageConfig.locationLabel}
                  {homepageConfig.motto ? ` · «${homepageConfig.motto}»` : ''}
                </span>
                <h2 className="font-display text-headline-lg md:text-display-lg text-white text-balance">
                  {homepageConfig.heroTitle}
                </h2>
                <p className="font-body text-body-lg text-white/90 max-w-2xl leading-relaxed">
                  {homepageConfig.heroSubtitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => scrollToSection('lookup-section')}
                    className={`px-gutter-lg py-3 min-h-[44px] ${btnRadius} font-label text-label-md shadow-sm cursor-pointer`}
                    style={{ backgroundColor: safeAccent, color: onAccent }}
                  >
                    الاستعلام عن نتائج الطلاب
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('school-admissions')}
                    className={`px-gutter-lg py-3 min-h-[44px] ${btnRadius} bg-white text-slate-900 font-label text-label-md hover:opacity-90 cursor-pointer`}
                  >
                    طلب التحاق طالب جديد
                  </button>
                </div>
                <div className="w-full max-w-xl">{renderHeroQuickStats(true)}</div>
              </div>
            </section>
          );
        }

        if (homepageConfig.heroStyle === 'gradient') {
          return (
            <section
              key="hero"
              className="py-12 lg:py-16 border-b border-light-outline-variant no-print"
              style={{
                background: `linear-gradient(135deg, ${safePrimary} 0%, ${safeAccent} 100%)`,
                color: '#FFFFFF',
              }}
            >
              <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
                <div className="lg:col-span-7 flex flex-col gap-gutter-md text-white">
                  <span className="font-label text-label-sm text-white/85">
                    {homepageConfig.locationLabel}
                    {homepageConfig.motto ? ` · «${homepageConfig.motto}»` : ''}
                  </span>
                  <h2 className="font-display text-headline-lg md:text-display-lg text-white text-balance">
                    {homepageConfig.heroTitle}
                  </h2>
                  <p className="font-body text-body-lg text-white/90 max-w-prose leading-relaxed">
                    {homepageConfig.heroSubtitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => scrollToSection('lookup-section')}
                      className={`px-5 py-2.5 min-h-[44px] ${btnRadius} bg-white text-slate-900 font-label text-label-md hover:opacity-90 cursor-pointer`}
                    >
                      الاستعلام عن النتائج
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('school-admissions')}
                      className={`px-5 py-2.5 min-h-[44px] ${btnRadius} border border-white/60 text-white font-label text-label-md hover:bg-white/10 cursor-pointer`}
                    >
                      طلب التحاق طالب جديد
                    </button>
                  </div>
                  {renderHeroQuickStats(true)}
                </div>
                <div className="lg:col-span-5">
                  <div
                    className={`relative ${cardRadius} overflow-hidden border border-white/25 aspect-[16/10] shadow-lg bg-black/20`}
                  >
                    {homepageConfig.heroImageUrl && (
                      <img
                        src={homepageConfig.heroImageUrl}
                        alt={school.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        }

        // Default 'split' hero
        return (
          <section
            key="hero"
            className="bg-light-surface-container-lowest border-b border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
              <div className="lg:col-span-7 flex flex-col gap-gutter-md">
                <div className="inline-flex flex-wrap items-center gap-2 font-label text-label-sm" style={{ color: safeAccent }}>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    verified
                  </span>
                  <span>{homepageConfig.locationLabel}</span>
                  {homepageConfig.motto && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-light-on-surface-variant">«{homepageConfig.motto}»</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-headline-lg md:text-display-lg text-light-on-surface text-balance">
                  {homepageConfig.heroTitle}
                </h2>
                <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose leading-relaxed">
                  {homepageConfig.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('lookup-section')}
                    className={`px-5 py-2.5 min-h-[44px] ${btnRadius} font-label text-label-md hover:opacity-90 cursor-pointer`}
                    style={{ backgroundColor: safePrimary, color: onPrimary }}
                  >
                    الاستعلام عن النتائج
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection('school-admissions')}
                    className={`px-5 py-2.5 min-h-[44px] ${btnRadius} border font-label text-label-md hover:bg-light-surface-container-low cursor-pointer`}
                    style={{ borderColor: safeAccent, color: safeAccent }}
                  >
                    طلب التحاق طالب جديد
                  </button>
                </div>

                {renderHeroQuickStats(false)}
              </div>

              <div className="lg:col-span-5">
                <div
                  className={`relative ${cardRadius} overflow-hidden border border-light-outline-variant aspect-[16/10] shadow-md bg-light-surface-container-low`}
                >
                  {homepageConfig.heroImageUrl && (
                    <img
                      src={homepageConfig.heroImageUrl}
                      alt={school.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      }

      case 'principal-welcome':
        return (
          <section
            key="principal-welcome"
            className="py-gutter-xl bg-light-surface-container-lowest border-b border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <article
                className={`lg:col-span-8 p-gutter-lg ${cardRadius} border border-light-outline-variant bg-light-surface flex flex-col gap-gutter-sm`}
              >
                <div className="flex items-center gap-2" style={{ color: safePrimary }}>
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    campaign
                  </span>
                  <h3 className="font-title text-title-lg">
                    كلمة إدارة المدرسة ({site.principalName})
                  </h3>
                </div>
                <p className="font-body text-body-lg text-light-on-surface leading-relaxed">
                  {homepageConfig.principalWelcome}
                </p>
              </article>

              <aside
                className={`lg:col-span-4 p-gutter-lg ${cardRadius} border border-light-outline-variant bg-light-surface flex flex-col gap-gutter-sm`}
              >
                <h3 className="font-title text-title-md text-light-on-surface">
                  الرؤية والرسالة المختصرة
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  <strong className="text-light-on-surface">الرؤية:</strong>{' '}
                  {homepageConfig.visionStatement}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  <strong className="text-light-on-surface">الرسالة:</strong>{' '}
                  {homepageConfig.missionStatement}
                </p>
              </aside>
            </div>
          </section>
        );

      case 'results-lookup':
        if (!homepageConfig.showResultsWidget) return null;
        return (
          <PublicResultLookupSection
            key="results-lookup"
            lockedSchoolName={school.name}
            publishedPeriods={school.publishedPeriods}
            academicYears={site.academicYears || ACADEMIC_YEARS}
            grades={site.gradeLevels || []}
            initialYear={site.activeAcademicYear}
            allowCertificatePrinting={site.gradingRules?.allowCertificatePrinting ?? true}
            primaryColor={safePrimary}
            accentColor={safeAccent}
            borderRadius={homepageConfig.borderRadius}
          />
        );

      case 'news-announcements':
        if (!homepageConfig.showNewsFeed) return null;
        return (
          <section key="news-announcements" id="school-news" className="py-12 lg:py-14 no-print">
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
                    الأخبار والتعاميم والفعاليات المدرسية
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    آخر الإعلانات والتعاميم الصادرة عن إدارة {school.name}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  {NEWS_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer transition-colors ${
                        selectedCategory === cat
                          ? 'shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                      style={
                        selectedCategory === cat
                          ? { backgroundColor: safePrimary, color: onPrimary }
                          : undefined
                      }
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPosts.length === 0 ? (
                <div
                  className={`p-gutter-xl ${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest text-center font-body text-body-md text-light-on-surface-variant`}
                >
                  لا توجد أخبار منشورة ضمن هذا التصنيف حالياً.
                </div>
              ) : (
                <div
                  className={
                    isListLayout
                      ? 'flex flex-col gap-gutter-md'
                      : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg'
                  }
                >
                  {filteredPosts.map((post) => (
                    <article
                      key={post.id}
                      className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden shadow-sm flex ${
                        isListLayout ? 'flex-col sm:flex-row' : 'flex-col'
                      } justify-between`}
                    >
                      <div className={`${isListLayout ? 'sm:w-56 shrink-0 h-44 sm:h-auto' : 'h-44'} bg-light-surface-container-low overflow-hidden relative`}>
                        {post.imageUrl && (
                          <img
                            src={post.imageUrl}
                            alt={post.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="flex-1 flex flex-col justify-between">
                        <div className="p-gutter-lg flex flex-col gap-gutter-sm">
                          <div
                            className="flex flex-wrap items-center gap-2 font-label text-label-sm"
                            style={{ color: safeAccent }}
                          >
                            <span>{post.category}</span>
                            <span>·</span>
                            <span className="tabular-nums text-light-on-surface-variant">
                              {post.publishedAt}
                            </span>
                            {post.pinned && (
                              <>
                                <span>·</span>
                                <span style={{ color: safePrimary }}>مثبت</span>
                              </>
                            )}
                          </div>
                          <h3 className="font-title text-title-lg text-light-on-surface">
                            {post.title}
                          </h3>
                          <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                            {post.summary}
                          </p>
                        </div>

                        <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
                          <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                            {post.authorName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActivePost(post)}
                            className="font-label text-label-md hover:underline whitespace-nowrap cursor-pointer"
                            style={{ color: safePrimary }}
                          >
                            قراءة التفاصيل
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        );

      case 'gallery':
        if (!homepageConfig.gallery || homepageConfig.gallery.length === 0) return null;
        return (
          <section
            key="gallery"
            id="school-gallery"
            className="py-12 bg-light-surface-container-lowest border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  معرض الصور والمرافق والأنشطة
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  لقطات من مرافق {school.name} وبرامجها التربوية والعلمية.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                {homepageConfig.gallery.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveGalleryItem(item)}
                    className={`group text-right ${cardRadius} overflow-hidden border border-light-outline-variant bg-light-surface shadow-xs hover:shadow-md transition-shadow cursor-pointer`}
                  >
                    <div className="h-48 overflow-hidden bg-light-surface-container-low">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="px-gutter-md py-3 font-title text-title-sm text-light-on-surface">
                      {item.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        );

      case 'honor-roll':
        if (!site.showSchoolHonorRoll || site.leaderboardGroups.length === 0) return null;
        return (
          <section
            key="honor-roll"
            className="py-12 bg-light-surface border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  لوحة شرف أوائل {school.name} ({site.activeAcademicYear})
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  الطلبة المتفوقون في صفوف المدرسة للعام الدراسي الحالي.
                </p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
                {site.leaderboardGroups.map((group) => (
                  <article
                    key={group.grade}
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden`}
                  >
                    <header className="px-gutter-md py-gutter-sm bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        {group.grade}
                      </h3>
                      <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                        أعلى {group.students.length} طلاب
                      </span>
                    </header>
                    <div className="divide-y divide-light-outline-variant">
                      {group.students.map((st) => (
                        <div
                          key={st.seatNumber}
                          className="px-gutter-md py-3 flex items-center justify-between gap-gutter-sm"
                        >
                          <div className="flex items-center gap-gutter-sm">
                            <span
                              className="font-headline text-title-md tabular-nums"
                              style={{ color: safePrimary }}
                            >
                              #{st.rank}
                            </span>
                            <div className="flex flex-col">
                              <span className="font-title text-title-md text-light-on-surface">
                                {st.name}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                                جلوس {st.seatNumber} · {st.rankLabel}
                              </span>
                            </div>
                          </div>
                          <span
                            className="font-label text-label-md tabular-nums"
                            style={{ color: safeAccent }}
                          >
                            {st.percentage}% ({st.totalScore}/{st.maxScore})
                          </span>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'admissions':
        if (homepageConfig.showAdmissionForm === false) return null;
        return (
          <section
            key="admissions"
            id="school-admissions"
            className="py-12 lg:py-16 bg-light-surface-container-lowest border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 flex flex-col gap-3">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  التسجيل والقبول الإلكتروني
                </span>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  طلب التحاق طالب جديد
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                  أرسل بيانات الطالب مبدئياً عبر البوابة ليصل الطلب مباشرة إلى صندوق قبول إدارة {school.name} للتواصل مع ولي الأمر واستكمال إجراءات التسجيل.
                </p>
                <div className={`p-4 ${cardRadius} border border-light-outline-variant bg-light-surface flex flex-col gap-1.5 text-body-sm font-body text-light-on-surface-variant`}>
                  <span className="font-title text-title-sm text-light-on-surface">
                    المستندات المطلوبة عند المراجعة الحضورية
                  </span>
                  <span>• صورة شهادة الميلاد أو البطاقة الشخصية لولي الأمر</span>
                  <span>• شهادة الصف الدراسي السابق (إن لم يكن الطالب مستجداً)</span>
                  <span>• صور شخصية حديثة للطالب</span>
                </div>
              </div>

              <div className="lg:col-span-7">
                {admReceipt ? (
                  <div
                    role="status"
                    className={`${cardRadius} border border-light-secondary/40 bg-light-surface p-6 sm:p-8 flex flex-col gap-4`}
                  >
                    <div className="flex items-center gap-2.5" style={{ color: safeAccent }}>
                      <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                        task_alt
                      </span>
                      <h3 className="font-headline text-headline-sm text-light-on-surface">
                        تم استلام طلب الالتحاق بنجاح
                      </h3>
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                      وصل طلب تسجيل الطالب <strong>{admReceipt.studentName}</strong> للصف ({admReceipt.gradeLevel}) إلى إدارة {school.name}. رقم مرجع الطلب للمتابعة:
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <code
                        dir="ltr"
                        className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-mono text-title-md tabular-nums select-all"
                        style={{ color: safePrimary }}
                      >
                        {admReceipt.referenceCode}
                      </code>
                      <button
                        type="button"
                        onClick={() => setAdmReceipt(null)}
                        className={`px-4 py-2 ${btnRadius} border border-light-outline-variant font-label text-label-sm cursor-pointer`}
                        style={{ color: safePrimary }}
                      >
                        تقديم طلب آخر
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => void handleAdmissionSubmit(e)}
                    className={`${cardRadius} border border-light-outline-variant bg-light-surface p-6 sm:p-7 flex flex-col gap-4 shadow-xs`}
                    noValidate
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          اسم الطالب الرباعي *
                        </span>
                        <input
                          type="text"
                          required
                          value={admStudentName}
                          onChange={(e) => setAdmStudentName(e.target.value)}
                          placeholder="مثال: أحمد محمد علي الحميري"
                          className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          الصف الدراسي المطلوب *
                        </span>
                        <select
                          value={admGradeLevel}
                          onChange={(e) => setAdmGradeLevel(e.target.value)}
                          className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        >
                          {(site.gradeLevels && site.gradeLevels.length > 0
                            ? site.gradeLevels
                            : ['الأول الأساسي', 'السابع الأساسي', 'التاسع الأساسي', 'الأول الثانوي', 'الثالث الثانوي — علمي']
                          ).map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          المدرسة السابقة *
                        </span>
                        <input
                          type="text"
                          required
                          value={admPreviousSchool}
                          onChange={(e) => setAdmPreviousSchool(e.target.value)}
                          placeholder="اسم المدرسة السابقة أو اكتب: مستجد"
                          className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm text-light-on-surface">
                          هاتف ولي الأمر (واتساب) *
                        </span>
                        <input
                          type="tel"
                          dir="ltr"
                          required
                          value={admGuardianPhone}
                          onChange={(e) => setAdmGuardianPhone(e.target.value)}
                          placeholder="+967 77X XXX XXX"
                          className="min-h-[44px] px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums focus:border-light-primary focus:outline-none"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-light-on-surface">
                        ملاحظات إضافية (اختياري)
                      </span>
                      <textarea
                        rows={2}
                        value={admNotes}
                        onChange={(e) => setAdmNotes(e.target.value)}
                        placeholder="أي تفاصيل حول النقل أو الاحتياجات التعليمية..."
                        className="px-3.5 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:outline-none"
                      />
                    </label>

                    {admError && (
                      <div
                        role="alert"
                        className="px-3.5 py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          error
                        </span>
                        <span>{admError}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={admSubmitting}
                      className={`min-h-[46px] px-6 py-3 ${btnRadius} font-label text-label-md hover:opacity-90 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer self-start`}
                      style={{ backgroundColor: safePrimary, color: onPrimary }}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        how_to_reg
                      </span>
                      <span>{admSubmitting ? 'جاري إرسال الطلب...' : 'إرسال طلب الالتحاق'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        );

      case 'faculty':
        if (homepageConfig.showFacultyShowcase === false) return null;
        if (!site.facultyShowcase || site.facultyShowcase.length === 0) return null;
        return (
          <section
            key="faculty"
            id="school-faculty"
            className="py-12 lg:py-14 bg-light-surface border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  نخبة من التربويين والمشرفين
                </span>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  الهيئة التعليمية والإدارية
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  كادر {school.name} المتميز بخبراته في الإشراف والتدريس الحديث.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {site.facultyShowcase.map((member) => {
                  const cleanName = member.name.replace(/^(أ\.|د\.|م\.|الاستاذ|الأستاذ|الدكتور)\s*/g, '').trim();
                  const initials = cleanName ? cleanName.charAt(0) : member.name.trim().charAt(0);
                  return (
                    <article
                      key={member.id}
                      className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-5 flex items-start gap-4`}
                    >
                      {member.photoUrl ? (
                        <img
                          src={member.photoUrl}
                          alt={member.name}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover shrink-0 border border-light-outline-variant"
                        />
                      ) : (
                        <div
                          className="w-12 h-12 rounded-xl flex items-center justify-center font-title text-title-md shrink-0"
                          style={{ backgroundColor: `${safePrimary}15`, color: safePrimary }}
                          aria-hidden="true"
                        >
                          {initials}
                        </div>
                      )}
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <h3 className="font-title text-title-md text-light-on-surface">
                          {member.name}
                        </h3>
                        <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                          {member.role}
                          {member.subject ? ` · ${member.subject}` : ''}
                        </span>
                        {member.bio && (
                          <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed pt-1">
                            {member.bio}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'contact':
        return (
          <section
            key="contact"
            id="school-contact"
            className="py-12 bg-light-surface-container-lowest border-t border-light-outline-variant no-print"
          >
            <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <div className={`p-gutter-lg ${cardRadius} border border-light-outline-variant bg-light-surface flex items-center gap-gutter-md`}>
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${safePrimary}15`, color: safePrimary }}
                >
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    call
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    هاتف التواصل والاستقبال
                  </span>
                  <span dir="ltr" className="font-title text-title-md text-light-on-surface tabular-nums">
                    {homepageConfig.contactPhone}
                  </span>
                </div>
              </div>

              <div className={`p-gutter-lg ${cardRadius} border border-light-outline-variant bg-light-surface flex items-center gap-gutter-md`}>
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${safePrimary}15`, color: safePrimary }}
                >
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    mail
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    البريد الإلكتروني الرسمي
                  </span>
                  <span dir="ltr" className="font-title text-title-md text-light-on-surface truncate block">
                    {homepageConfig.contactEmail}
                  </span>
                </div>
              </div>

              <div className={`p-gutter-lg ${cardRadius} border border-light-outline-variant bg-light-surface flex items-center gap-gutter-md`}>
                <div
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${safeAccent}15`, color: safeAccent }}
                >
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    location_on
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    العنوان والمقر
                  </span>
                  <span className="font-title text-title-md text-light-on-surface">
                    {homepageConfig.locationLabel}
                  </span>
                </div>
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
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: safeBg, fontFamily: fontCss }}
    >
      {/* School Header */}
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant no-print">
        <div className="bg-light-surface-container-low border-b border-light-outline-variant px-gutter-md lg:px-gutter-lg py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="inline-flex items-center gap-2 text-light-on-surface-variant">
              <span
                className="material-symbols-outlined text-title-md"
                style={{ color: safeAccent }}
                aria-hidden="true"
              >
                lock
              </span>
              <span dir="ltr" className="font-label text-label-md" style={{ color: safePrimary }}>
                https://{school.subdomain}
              </span>
              <span className="font-body text-body-sm">· البوابة المستقلة للمدرسة</span>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={onBackToPortal}
                className="font-label text-label-sm text-light-on-surface-variant hover:text-light-primary cursor-pointer"
              >
                العودة لمنصة نجاح
              </button>
              <span>·</span>
              <button
                type="button"
                onClick={onOpenLogin}
                className="font-label text-label-sm hover:underline cursor-pointer"
                style={{ color: safePrimary }}
              >
                دخول الطلاب وأولياء الأمور والمنسوبين
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <BrandLogo logoUrl={homepageConfig.logoUrl} />
            <div className="flex flex-col">
              <h1 className="font-title text-title-lg" style={{ color: safePrimary }}>
                {school.name}
              </h1>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {site.activeAcademicYear} · {site.activeSemester} · الإدارة: {site.principalName}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => scrollToSection('lookup-section')}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-2 ${btnRadius} border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                fact_check
              </span>
              <span>الاستعلام عن النتائج</span>
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className={`inline-flex items-center gap-1.5 px-gutter-md py-2 ${btnRadius} font-label text-label-md hover:opacity-90 cursor-pointer`}
              style={{ backgroundColor: safePrimary, color: onPrimary }}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                login
              </span>
              <span>تسجيل الدخول للمدرسة</span>
            </button>
          </div>
        </div>
      </header>

      {site.suspended && (
        <div
          role="alert"
          className="bg-error-container text-on-error-container px-gutter-lg py-3 text-center font-label text-label-md no-print"
        >
          تنويه: اشتراك المدرسة معلق مؤقتاً من قبل إدارة المنصة السحابية.
        </div>
      )}

      {site.schoolAnnouncement && (
        <div
          role="status"
          className="px-gutter-lg py-2.5 text-center font-label text-label-md no-print"
          style={{ backgroundColor: safeAccent, color: onAccent }}
        >
          {site.schoolAnnouncement}
        </div>
      )}

      <main className="flex-1">
        {orderedSections.map((sec) => renderSection(sec.id, sec.type))}
      </main>

      {/* News Post Detail Modal */}
      {activePost && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md no-print"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg shadow-xl flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm" style={{ color: safeAccent }}>
                  {activePost.category} · {activePost.publishedAt}
                </span>
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  {activePost.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivePost(null)}
                aria-label="إغلاق"
                className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {activePost.imageUrl && (
              <img
                src={activePost.imageUrl}
                alt={activePost.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-cover rounded-lg"
              />
            )}
            <p className="font-body text-body-lg text-light-on-surface leading-relaxed whitespace-pre-line">
              {activePost.body}
            </p>
            <div className="pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                صادر عن: {activePost.authorName}
              </span>
              <button
                type="button"
                onClick={() => setActivePost(null)}
                className={`px-gutter-md py-2 ${btnRadius} font-label text-label-md cursor-pointer`}
                style={{ backgroundColor: safePrimary, color: onPrimary }}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Image Modal */}
      {activeGalleryItem && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveGalleryItem(null)}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-gutter-md no-print"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden shadow-2xl"
          >
            <img
              src={activeGalleryItem.imageUrl}
              alt={activeGalleryItem.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[70vh] object-contain bg-slate-900"
            />
            <div className="p-gutter-md flex items-center justify-between gap-2">
              <span className="font-title text-title-md text-light-on-surface">
                {activeGalleryItem.title}
              </span>
              <button
                type="button"
                onClick={() => setActiveGalleryItem(null)}
                className={`px-gutter-md py-1.5 ${btnRadius} border border-light-outline-variant font-label text-label-sm cursor-pointer`}
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating WhatsApp Quick Chat Button — bottom-right opposite bottom-left AI Assistant */}
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="تواصل معنا عبر واتساب"
        data-testid="school-whatsapp-fab"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 min-h-[48px] rounded-full bg-[#16A34A] text-white shadow-lg hover:bg-[#15803D] transition-colors no-print"
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          chat
        </span>
        <span className="hidden sm:inline font-label text-label-sm whitespace-nowrap">
          واتساب المدرسة
        </span>
      </a>

      {/* Floating School-Scoped AI Assistant Widget — bottom-left */}
      <AIChatWidget
        scope="school"
        enabled={site.aiChat?.enabled !== false}
        welcomeMessage={site.aiChat?.welcomeMessage}
        schoolName={school.name}
        schoolSlug={slug}
        primaryColor={safePrimary}
        accentColor={safeAccent}
        onAction={(action) => {
          if (action === 'lookup_results') {
            document.getElementById('school-results')?.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'open_admissions') {
            document.getElementById('school-admissions')?.scrollIntoView({ behavior: 'smooth' });
          } else if (action === 'whatsapp' && whatsappHref && whatsappHref !== '#') {
            const link = document.createElement('a');
            link.href = whatsappHref;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
        }}
      />

      {/* Fixed Unremovable Platform Attribution Footer (System Enforced) */}
      <footer className="bg-light-surface-container-lowest border-t border-light-outline-variant pt-gutter-lg pb-24 no-print">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md">
          <div className="flex flex-col sm:flex-row items-center gap-2 text-center sm:text-right">
            <span className="font-title text-title-md" style={{ color: safePrimary }}>
              {school.name}
            </span>
            <span className="hidden sm:inline text-light-outline">·</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {homepageConfig.contactEmail}
            </span>
          </div>

          <div
            data-testid="najah-platform-attribution"
            className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant"
          >
            <BrandLogo logoUrl={site.platformFooter?.logoUrl} />
            <div className="flex flex-col text-right">
              <span className="font-label text-label-sm text-light-on-surface">
                مدعوم بواسطة {site.platformFooter?.name || 'منصة نجاح التعليمية'}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                بوابة مدرسية سحابية معتمدة
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
