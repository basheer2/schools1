import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import { ACADEMIC_YEARS } from '../data/platformData';
import type {
  DesignBorderRadius,
  PublicSchoolSummary,
  PublishedPeriodSummary,
  StudentEvaluation,
  StudentRecord,
} from '../types';
import {
  getButtonRadiusClass,
  getContrastForeground,
  getRadiusClass,
  sanitizeHexColor,
} from '../utils/themeDesign';
import { useLocale } from '../contexts/LocaleContext';
import {
  computeCertificateSummary,
  getAvailableSemestersForLookup,
  getSubjectRatingAr,
  getSubjectRatingEn,
} from '../utils/assessmentCalc';
import { PrintCertificateModal } from './PrintCertificateModal';

export interface PublicGradingRulesSummary {
  maxCourseworkPerTerm: number;
  maxExamPerTerm: number;
  termPassThreshold: number;
  honorRollTopCount: number;
  homeLeaderboardLimit: number;
  allowCertificatePrinting: boolean;
}

export interface PublicResultResponse {
  published: boolean;
  suspended: boolean;
  lookupDisabled: boolean;
  notFound?: boolean;
  periodPublished?: boolean;
  periodLocked?: boolean;
  schoolName: string;
  selectedSemester?: string;
  selectedGrade?: string;
  message?: string;
  student: StudentRecord | null;
  evaluation: StudentEvaluation | null;
  gradingRules: PublicGradingRulesSummary;
}

interface PublicResultLookupSectionProps {
  schools?: PublicSchoolSummary[];
  lockedSchoolName?: string;
  publishedPeriods?: PublishedPeriodSummary[];
  academicYears: string[];
  grades: string[];
  initialSchoolName?: string;
  initialYear?: string;
  allowCertificatePrinting?: boolean;
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: DesignBorderRadius;
  externalLookupSignal?: {
    schoolName: string;
    year: string;
    seat: string;
    grade?: string;
    semester?: string;
    nonce: number;
  } | null;
  onYearChange?: (year: string) => void;
}

export const PublicResultLookupSection: React.FC<PublicResultLookupSectionProps> = ({
  schools = [],
  lockedSchoolName,
  publishedPeriods,
  academicYears,
  grades,
  initialSchoolName,
  initialYear,
  allowCertificatePrinting = true,
  primaryColor = '#1E3A8A',
  accentColor = '#006A61',
  borderRadius = 'medium',
  externalLookupSignal,
  onYearChange,
}) => {
  const { t, localizeGrade, localizeAppreciation, localizeSubject, lang, isEn } =
    useLocale();
  const safePrimary = sanitizeHexColor(primaryColor, '#1E3A8A');
  const safeAccent = sanitizeHexColor(accentColor, '#006A61');
  const onPrimary = getContrastForeground(safePrimary);
  const onAccent = getContrastForeground(safeAccent);
  const cardRadius = getRadiusClass(borderRadius);
  const btnRadius = getButtonRadiusClass(borderRadius);

  const defaultSchool =
    lockedSchoolName ||
    initialSchoolName ||
    schools[0]?.name ||
    'مدرسة النور النموذجية الثانوية';
  const availableYears = academicYears.length > 0 ? academicYears : ACADEMIC_YEARS;
  const defaultYear = initialYear || availableYears[0];

  const [selectedSchoolName, setSelectedSchoolName] = useState<string>(defaultSchool);
  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [selectedSemester, setSelectedSemester] = useState<string>('الفصل الدراسي الأول');
  const [selectedGrade, setSelectedGrade] = useState<string>('all');
  const [seatInput, setSeatInput] = useState<string>('');

  const [resultState, setResultState] = useState<PublicResultResponse | null>(null);
  const [loadingResult, setLoadingResult] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<string>('');
  const [printNoticeVisible, setPrintNoticeVisible] = useState<boolean>(false);
  const [printModalOpen, setPrintModalOpen] = useState<boolean>(false);

  const sectionRef = useRef<HTMLElement | null>(null);
  const seatInputRef = useRef<HTMLInputElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const fetchLookup = useCallback(
    async (
      school: string,
      year: string,
      semester: string,
      grade: string,
      seat: string
    ) => {
      setLoadingResult(true);
      setLookupError('');
      try {
        const qs = new URLSearchParams({
          school,
          year,
          semester,
          grade,
          seat,
        });
        const data = await apiFetch<PublicResultResponse>(
          `/api/public/results?${qs.toString()}`
        );
        setResultState(data);
      } catch (err) {
        setLookupError(err instanceof ApiError ? err.message : 'تعذر تحميل النتيجة.');
      } finally {
        setLoadingResult(false);
      }
    },
    []
  );

  const effectiveSchoolName = lockedSchoolName || selectedSchoolName;
  const selectedSchoolSummary = schools.find((s) => s.name === effectiveSchoolName);
  const effectivePublishedPeriods =
    selectedSchoolSummary?.publishedPeriods ?? publishedPeriods ?? [];
  const availableSemesters = getAvailableSemestersForLookup(
    effectivePublishedPeriods,
    selectedYear,
    selectedGrade
  );

  // Sync default school/year options only (NO automatic dummy student fetch on mount)
  useEffect(() => {
    const nextSchool =
      lockedSchoolName || initialSchoolName || schools[0]?.name || defaultSchool;
    const nextYear = initialYear || availableYears[0];
    setSelectedSchoolName(nextSchool);
    setSelectedYear(nextYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedSchoolName, initialSchoolName, initialYear]);

  // Keep selectedSemester strictly within available options (Term 2/Final only when published)
  useEffect(() => {
    const allowedValues = new Set(availableSemesters.map((opt) => opt.value));
    if (!allowedValues.has(selectedSemester)) {
      setSelectedSemester(availableSemesters[0]?.value || 'الفصل الدراسي الأول');
    }
  }, [availableSemesters, selectedSemester]);

  // Respond to external lookup triggers (e.g., Honor Roll "View Result" or Partner School click)
  useEffect(() => {
    if (!externalLookupSignal) return;
    const targetSchool = lockedSchoolName || externalLookupSignal.schoolName;
    const targetYear = externalLookupSignal.year || selectedYear;
    const targetGrade = externalLookupSignal.grade || 'all';
    const targetSemester = externalLookupSignal.semester || selectedSemester;
    const targetSeat = externalLookupSignal.seat.trim();

    setSelectedSchoolName(targetSchool);
    setSelectedYear(targetYear);
    setSelectedGrade(targetGrade);
    setSelectedSemester(targetSemester);
    setSeatInput(targetSeat);
    setLookupError('');
    setPrintNoticeVisible(false);

    if (!targetSeat) {
      setResultState(null);
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => seatInputRef.current?.focus(), 250);
      return;
    }

    void fetchLookup(targetSchool, targetYear, targetSemester, targetGrade, targetSeat).then(
      () => {
        window.setTimeout(() => {
          previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalLookupSignal?.nonce]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = seatInput.trim();
    if (!trimmed) {
      setLookupError('يرجى إدخال رقم الجلوس بشكل صحيح لعرض النتيجة.');
      seatInputRef.current?.focus();
      return;
    }
    const targetSchool = lockedSchoolName || selectedSchoolName;
    setPrintNoticeVisible(false);
    await fetchLookup(targetSchool, selectedYear, selectedSemester, selectedGrade, trimmed);
    window.setTimeout(() => {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleResetSearch = () => {
    setResultState(null);
    setSeatInput('');
    setLookupError('');
    setPrintNoticeVisible(false);
    setPrintModalOpen(false);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => seatInputRef.current?.focus(), 200);
  };

  const handleYearSelectChange = (nextYear: string) => {
    setSelectedYear(nextYear);
    onYearChange?.(nextYear);
  };

  const displayedStudent = resultState?.student || null;
  const evaluation = resultState?.evaluation || null;
  const gradingRules: PublicGradingRulesSummary = resultState?.gradingRules || {
    maxCourseworkPerTerm: 20,
    maxExamPerTerm: 30,
    termPassThreshold: 25,
    honorRollTopCount: 10,
    homeLeaderboardLimit: 5,
    allowCertificatePrinting,
  };

  const isSchoolPublished = Boolean(
    resultState?.published && !resultState?.notFound && displayedStudent && evaluation
  );
  const activeSemesterView = resultState?.selectedSemester || selectedSemester;
  const canPrint = allowCertificatePrinting && gradingRules.allowCertificatePrinting;
  const showResultPanel = loadingResult || resultState !== null;

  return (
    <section
      ref={sectionRef}
      id="lookup-section"
      className="py-10 lg:py-14 border-b border-light-outline-variant bg-light-surface"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-xl">
        {/* 5-Field Search Form Card */}
        <article
          className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} p-5 sm:p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg no-print`}
        >
          <header className="flex items-start justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
            <div className="flex flex-col gap-1 min-w-0">
              <h2 className="font-headline text-headline-sm sm:text-headline-md text-light-on-surface">
                {t('lookup.title')}
              </h2>
              <p className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant">
                {lockedSchoolName
                  ? lang === 'ar'
                    ? `ابحث عن نتيجة الطالب في ${lockedSchoolName} باختيار العام والفصل والصف ورقم الجلوس.`
                    : `Search student results at ${lockedSchoolName} by year, semester, grade level, and seat number.`
                  : t('lookup.subtitle')}
              </p>
              <span className="font-label text-label-sm text-light-secondary mt-1">
                {t('lookup.gradingStandardTitle')}: {t('lookup.gradeScaleSummary')}
              </span>
            </div>
            <div
              className={`w-11 h-11 ${cardRadius} flex items-center justify-center shrink-0`}
              style={{ backgroundColor: `${safePrimary}18`, color: safePrimary }}
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-headline-sm">fact_check</span>
            </div>
          </header>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex flex-col gap-gutter-md"
            noValidate
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-gutter-sm">
              {/* 1. School Selector */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">{t('lookup.school')}</span>
                {lockedSchoolName ? (
                  <div className="min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md truncate flex items-center gap-1.5">
                    <span
                      className="material-symbols-outlined text-title-md text-light-secondary shrink-0"
                      aria-hidden="true"
                    >
                      domain
                    </span>
                    <span className="truncate">{lockedSchoolName}</span>
                  </div>
                ) : (
                  <select
                    name="school"
                    value={selectedSchoolName}
                    onChange={(e) => setSelectedSchoolName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                  >
                    {schools.map((school) => (
                      <option key={school.id} value={school.name}>
                        {school.name}
                      </option>
                    ))}
                  </select>
                )}
              </label>

              {/* 2. Academic Year */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">{t('lookup.academicYear')}</span>
                <select
                  name="year"
                  value={selectedYear}
                  onChange={(e) => handleYearSelectChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md tabular-nums focus:border-light-primary focus:outline-none"
                >
                  {availableYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>

              {/* 3. Smart Dynamic Semester Selector */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">{t('lookup.semester')}</span>
                <select
                  name="semester"
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  {availableSemesters.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isEn ? opt.labelEn : opt.labelAr}
                    </option>
                  ))}
                </select>
              </label>

              {/* 4. Grade Level */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">{t('lookup.grade')}</span>
                <select
                  name="grade"
                  value={selectedGrade}
                  onChange={(e) => setSelectedGrade(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  <option value="all">{t('lookup.allGrades')}</option>
                  {grades.map((g) => (
                    <option key={g} value={g}>
                      {localizeGrade(g)}
                    </option>
                  ))}
                </select>
              </label>

              {/* 5. Seat Number */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">{t('lookup.seatNumber')} *</span>
                <input
                  ref={seatInputRef}
                  type="text"
                  inputMode="numeric"
                  value={seatInput}
                  onChange={(e) => setSeatInput(e.target.value)}
                  placeholder={t('lookup.seatPh')}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md tabular-nums placeholder:text-light-outline focus:border-light-primary focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {lang === 'ar'
                  ? 'تُعرض شهادة الطالب التفصيلية بعد التحقق الفوري من رقم الجلوس المعتمد.'
                  : 'The official certificate appears only after submitting a valid seat number.'}
              </span>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
                {showResultPanel && (
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[44px] ${btnRadius} border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap`}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      close
                    </span>
                    <span>{t('lookup.closeReset')}</span>
                  </button>
                )}

                <button
                  type="submit"
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-gutter-xl py-3 min-h-[44px] ${btnRadius} font-label text-label-lg shadow-sm transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap`}
                  style={{ backgroundColor: safePrimary, color: onPrimary }}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    search
                  </span>
                  <span>{loadingResult ? t('lookup.searching') : t('lookup.searchBtn')}</span>
                </button>
              </div>
            </div>

            {lookupError && (
              <div
                role="alert"
                className="px-gutter-md py-2.5 rounded-lg bg-error-container text-on-error-container font-label text-label-sm"
              >
                {lookupError}
              </div>
            )}
          </form>
        </article>

        {/* On-Demand Official Result / Certificate Card (Rendered ONLY after search submit) */}
        {showResultPanel && (
          <div ref={previewRef} id="result-preview-section" className="flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex flex-col gap-1 min-w-0">
                <h3 className="font-headline text-headline-sm md:text-headline-md text-light-on-surface">
                  بطاقة درجات الطالب الرسمية
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تشمل درجات الأعمال والاختبارات، المجموع الكلي، النسبة المئوية، التقدير العام، والترتيب.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={handleResetSearch}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] ${btnRadius} border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                  <span>إغلاق / بحث جديد</span>
                </button>

                {canPrint && isSchoolPublished && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrintNoticeVisible(true);
                      setPrintModalOpen(true);
                    }}
                    className={`inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 min-h-[44px] ${btnRadius} font-label text-label-md shadow-sm transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap`}
                    style={{ backgroundColor: safeAccent, color: onAccent }}
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      print
                    </span>
                    <span>طباعة الشهادة / حفظ PDF</span>
                  </button>
                )}
              </div>
            </div>

            {printNoticeVisible && (
              <div
                role="status"
                className="flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant no-print"
              >
                <div className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                  <span className="font-label text-label-md">
                    تم تجهيز الشهادة الرسمية للطباعة أو الحفظ بصيغة PDF.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintNoticeVisible(false)}
                  aria-label="إغلاق التنبيه"
                  className="cursor-pointer p-1"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>
            )}

            {loadingResult ? (
              <div
                className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant`}
              >
                جاري البحث والتحقق من سجل الدرجات...
              </div>
            ) : resultState?.lookupDisabled ? (
              <div
                className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md`}
              >
                <div className="w-14 h-14 rounded-lg bg-error-container text-on-error-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    visibility_off
                  </span>
                </div>
                <h4 className="font-headline text-headline-sm text-light-on-surface">
                  الاستعلام العام عن النتائج متوقف حالياً من إدارة المنصة
                </h4>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  يمكن للطلاب وأولياء الأمور تسجيل الدخول لعرض السجل الأكاديمي.
                </p>
              </div>
            ) : !resultState?.published ? (
              <div
                className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md`}
              >
                <div className="w-14 h-14 rounded-lg bg-error-container text-on-error-container flex items-center justify-center">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    lock_clock
                  </span>
                </div>
                <div className="flex flex-col gap-1 max-w-lg">
                  <h4 className="font-headline text-headline-sm text-light-on-surface">
                    {resultState?.suspended
                      ? `اشتراك ${resultState.schoolName} معلق مؤقتاً`
                      : 'نتائج هذه المدرسة غير متاحة للعرض حالياً من قبل إدارة المدرسة'}
                  </h4>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {resultState?.message ||
                      'نتائج هذه المدرسة غير متاحة للعرض حالياً من قبل إدارة المدرسة'}
                  </p>
                </div>
              </div>
            ) : resultState.notFound || !displayedStudent || !evaluation ? (
              <div
                className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md`}
              >
                <div className="w-14 h-14 rounded-lg bg-light-surface-container-low text-light-on-surface-variant flex items-center justify-center">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    search_off
                  </span>
                </div>
                <div className="flex flex-col gap-1 max-w-lg">
                  <h4 className="font-headline text-headline-sm text-light-on-surface">
                    لا توجد نتيجة مطابقة لمعايير البحث
                  </h4>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {resultState.message ||
                      'يرجى التأكد من رقم الجلوس والصف والعام الدراسي والمحاولة مرة أخرى.'}
                  </p>
                </div>
              </div>
            ) : (
              <article
                id="student-result-card"
                className={`bg-light-surface-container-lowest border border-light-outline-variant ${cardRadius} shadow-sm overflow-hidden`}
              >
                <div
                  className="cert-compact-pad px-4 py-4 sm:px-gutter-lg sm:py-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ backgroundColor: safePrimary, color: onPrimary }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 ${cardRadius} bg-white/95 flex items-center justify-center shrink-0`}
                      style={{ color: safePrimary }}
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-headline-sm">
                        workspace_premium
                      </span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <h4 className="font-title text-title-md sm:text-title-lg truncate">
                        شهادة وبيان درجات الطالب الرسمي
                      </h4>
                      <span className="font-body text-body-sm opacity-90 truncate">
                        {displayedStudent.schoolName} · {displayedStudent.grade}
                        {activeSemesterView !== 'all' ? ` · ${activeSemesterView}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="flex items-center gap-2 bg-white/95 text-slate-900 px-3 py-1.5 rounded-lg">
                      <span className="font-label text-label-sm">العام:</span>
                      <span className="font-label text-label-md tabular-nums">
                        {displayedStudent.academicYear}
                      </span>
                      {resultState.periodLocked && (
                        <span className="font-label text-label-sm text-light-secondary">
                          (معتمد ومغلق)
                        </span>
                      )}
                    </div>
                    {evaluation.topRank !== null && (
                      <div
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-md"
                        style={{ backgroundColor: safeAccent, color: onAccent }}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          emoji_events
                        </span>
                        <span>الترتيب: {evaluation.rankLabel}</span>
                      </div>
                    )}
                  </div>
                </div>

                {(() => {
                  const certSummary = computeCertificateSummary(
                    evaluation.subjects,
                    activeSemesterView,
                    gradingRules.termPassThreshold
                  );
                  return (
                    <>
                      {/* Summary Grid */}
                      <div className="cert-compact-pad p-4 sm:p-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                        <div className="flex flex-col gap-1 lg:col-span-2 min-w-0">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {t('lookup.studentName')} · {t('lookup.seatNumber')}
                          </span>
                          <span className="font-title text-title-md text-light-on-surface break-words">
                            {displayedStudent.name} ·{' '}
                            <strong className="tabular-nums" style={{ color: safePrimary }}>
                              {displayedStudent.seatNumber}
                            </strong>
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {certSummary.isSingleSemester
                              ? isEn
                                ? 'Semester Total'
                                : 'المجموع الفصلي'
                              : isEn
                                ? 'Annual Grand Total'
                                : 'المجموع السنوي الكلي'}
                          </span>
                          <span
                            className="font-headline text-headline-sm tabular-nums"
                            style={{ color: safePrimary }}
                          >
                            {certSummary.totalScore} / {certSummary.maxScore}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {certSummary.isSingleSemester
                              ? t('lookup.percentage')
                              : isEn
                                ? 'Final Percentage'
                                : 'النسبة المئوية النهائية'}
                          </span>
                          <span
                            className="font-headline text-headline-sm tabular-nums"
                            style={{ color: safeAccent }}
                          >
                            {certSummary.percentage}%
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {t('lookup.appreciation')}
                          </span>
                          <span
                            className={`font-title text-title-lg ${
                              certSummary.overallPassed ? '' : 'text-error'
                            }`}
                            style={certSummary.overallPassed ? { color: safeAccent } : undefined}
                          >
                            {localizeAppreciation(certSummary.appreciationAr)}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            {t('honor.rank')}
                          </span>
                          <span className="font-title text-title-md" style={{ color: safePrimary }}>
                            {evaluation.topRank !== null
                              ? `${evaluation.topRank} — ${evaluation.rankLabel.split(' ')[0]}`
                              : evaluation.rankLabel}
                          </span>
                        </div>
                      </div>

                      <div className="cert-compact-pad p-3 sm:p-gutter-md lg:p-gutter-lg">
                        {/* Mobile Stacked Subject Cards (360px+) — NO internal monthly sub-scores */}
                        <div className="md:hidden flex flex-col gap-2.5">
                          {evaluation.subjects.map((subj) => {
                            if (certSummary.isSingleSemester) {
                              const cw = certSummary.isTerm1
                                ? subj.term1Coursework
                                : subj.term2Coursework;
                              const ex = certSummary.isTerm1 ? subj.term1Exam : subj.term2Exam;
                              const tot = certSummary.isTerm1 ? subj.term1Total : subj.term2Total;
                              const passed = certSummary.isTerm1
                                ? subj.term1Passed
                                : subj.term2Passed;
                              const rating = isEn
                                ? getSubjectRatingEn(tot, 50, passed)
                                : getSubjectRatingAr(tot, 50, passed);
                              return (
                                <div
                                  key={subj.id}
                                  className={`p-3.5 rounded-lg border border-light-outline-variant flex flex-col gap-2 ${
                                    passed ? 'bg-light-surface' : 'bg-error-container/25'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                                    <span className="font-title text-title-md text-light-on-surface">
                                      {localizeSubject(subj.name)}
                                    </span>
                                    <span
                                      className={`font-label text-label-sm font-bold ${
                                        passed ? '' : 'text-error'
                                      }`}
                                      style={passed ? { color: safeAccent } : undefined}
                                    >
                                      {rating}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-2 text-center font-body text-body-sm tabular-nums">
                                    <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                      <span className="block font-label text-label-sm text-light-on-surface-variant">
                                        {isEn ? 'Assessment (20)' : 'المحصلة (20)'}
                                      </span>
                                      <strong>{cw}</strong>
                                    </div>
                                    <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                      <span className="block font-label text-label-sm text-light-on-surface-variant">
                                        {isEn ? 'Exam (30)' : 'الاختبار (30)'}
                                      </span>
                                      <strong>{ex}</strong>
                                    </div>
                                    <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                      <span className="block font-label text-label-sm text-light-on-surface-variant">
                                        {isEn ? 'Total (50)' : 'المجموع (50)'}
                                      </span>
                                      <strong
                                        className={passed ? '' : 'text-error'}
                                        style={passed ? { color: safePrimary } : undefined}
                                      >
                                        {tot}
                                      </strong>
                                    </div>
                                  </div>
                                </div>
                              );
                            }

                            const annualRating = isEn
                              ? getSubjectRatingEn(subj.yearTotal, 100, subj.passed)
                              : getSubjectRatingAr(subj.yearTotal, 100, subj.passed);
                            return (
                              <div
                                key={subj.id}
                                className={`p-3.5 rounded-lg border border-light-outline-variant flex flex-col gap-2.5 ${
                                  subj.passed ? 'bg-light-surface' : 'bg-error-container/25'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                                  <span className="font-title text-title-md text-light-on-surface">
                                    {localizeSubject(subj.name)}
                                  </span>
                                  <span
                                    className={`font-label text-label-sm font-bold ${
                                      subj.passed ? '' : 'text-error'
                                    }`}
                                    style={subj.passed ? { color: safeAccent } : undefined}
                                  >
                                    {annualRating}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 font-body text-body-sm tabular-nums">
                                  <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                                      {isEn ? 'Term 1 (50)' : 'درجة الفصل الأول (50)'}
                                    </span>
                                    <strong className={subj.term1Passed ? '' : 'text-error'}>
                                      {subj.term1Total}
                                    </strong>
                                  </div>
                                  <div className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant">
                                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                                      {isEn ? 'Term 2 (50)' : 'مجموع الفصل الثاني (50)'}
                                    </span>
                                    <strong className={subj.term2Passed ? '' : 'text-error'}>
                                      {subj.term2Total}
                                    </strong>
                                    <span className="block text-body-sm text-light-on-surface-variant">
                                      {isEn
                                        ? `Assess ${subj.term2Coursework} + Exam ${subj.term2Exam}`
                                        : `محصلة ${subj.term2Coursework} + اختبار ${subj.term2Exam}`}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between pt-1 font-label text-label-sm tabular-nums">
                                  <span className="text-light-on-surface-variant">
                                    {isEn ? 'Final Year Total (100):' : 'المجموع النهائي للعام (100):'}
                                  </span>
                                  <strong className="text-light-on-surface font-bold">
                                    {subj.yearTotal}
                                  </strong>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop/Tablet Official Certificate Table — zero horizontal scroll */}
                        <div className="hidden md:block w-full overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest">
                          {certSummary.isSingleSemester ? (
                            <table className="w-full table-fixed text-right border-collapse">
                              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                                <tr>
                                  <th className="w-[26%] px-2 py-2.5 font-label text-xs text-light-on-surface leading-snug">
                                    {isEn ? 'Subject' : 'المادة الدراسية'}
                                  </th>
                                  <th className="w-[19%] px-1.5 py-2.5 font-label text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'Assessment (20)' : 'المحصلة النهائية (20)'}
                                  </th>
                                  <th className="w-[18%] px-1.5 py-2.5 font-label text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'Exam (30)' : 'الاختبار (30)'}
                                  </th>
                                  <th
                                    className="w-[19%] px-1.5 py-2.5 font-label text-xs text-center leading-snug"
                                    style={{ color: safePrimary }}
                                  >
                                    {isEn ? 'Term Total (50)' : 'المجموع الفصلي (50)'}
                                  </th>
                                  <th className="w-[18%] px-2 py-2.5 font-label text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'Rating' : 'التقدير'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-light-outline-variant">
                                {evaluation.subjects.map((subj) => {
                                  const cw = certSummary.isTerm1
                                    ? subj.term1Coursework
                                    : subj.term2Coursework;
                                  const ex = certSummary.isTerm1 ? subj.term1Exam : subj.term2Exam;
                                  const tot = certSummary.isTerm1
                                    ? subj.term1Total
                                    : subj.term2Total;
                                  const passed = certSummary.isTerm1
                                    ? subj.term1Passed
                                    : subj.term2Passed;
                                  return (
                                    <tr
                                      key={subj.id}
                                      className={`transition-colors ${
                                        passed
                                          ? 'hover:bg-light-surface-container-low'
                                          : 'bg-error-container/25'
                                      }`}
                                    >
                                      <td className="px-2 py-2.5 font-title text-xs lg:text-sm text-light-on-surface break-words">
                                        {localizeSubject(subj.name)}
                                      </td>
                                      <td className="px-1.5 py-2.5 font-body text-xs lg:text-sm text-light-on-surface-variant text-center tabular-nums">
                                        {cw}
                                      </td>
                                      <td className="px-1.5 py-2.5 font-body text-xs lg:text-sm text-light-on-surface-variant text-center tabular-nums">
                                        {ex}
                                      </td>
                                      <td
                                        className={`px-1.5 py-2.5 font-label text-xs lg:text-sm text-center tabular-nums ${
                                          passed ? 'font-bold' : 'text-error font-bold'
                                        }`}
                                        style={passed ? { color: safePrimary } : undefined}
                                      >
                                        {tot}
                                      </td>
                                      <td
                                        className={`px-2 py-2.5 font-label text-xs text-center break-words ${
                                          passed ? '' : 'text-error font-bold'
                                        }`}
                                        style={passed ? { color: safeAccent } : undefined}
                                      >
                                        {isEn
                                          ? getSubjectRatingEn(tot, 50, passed)
                                          : getSubjectRatingAr(tot, 50, passed)}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          ) : (
                            <table className="w-full table-fixed text-right border-collapse">
                              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                                <tr>
                                  <th className="w-[20%] px-2 py-2.5 font-label text-[11px] lg:text-xs text-light-on-surface leading-snug">
                                    {isEn ? 'Subject' : 'المادة'}
                                  </th>
                                  <th className="w-[13%] px-1 py-2.5 font-label text-[11px] lg:text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'Term 1 (50)' : 'الفصل الأول (50)'}
                                  </th>
                                  <th className="w-[13%] px-1 py-2.5 font-label text-[11px] lg:text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'T2 Assess (20)' : 'محصلة ف2 (20)'}
                                  </th>
                                  <th className="w-[13%] px-1 py-2.5 font-label text-[11px] lg:text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'T2 Exam (30)' : 'اختبار ف2 (30)'}
                                  </th>
                                  <th
                                    className="w-[13%] px-1 py-2.5 font-label text-[11px] lg:text-xs text-center leading-snug"
                                    style={{ color: safePrimary }}
                                  >
                                    {isEn ? 'T2 Total (50)' : 'مجموع ف2 (50)'}
                                  </th>
                                  <th
                                    className="w-[14%] px-1 py-2.5 font-label text-[11px] lg:text-xs text-center leading-snug"
                                    style={{ color: safePrimary }}
                                  >
                                    {isEn ? 'Annual (100)' : 'النهائي (100)'}
                                  </th>
                                  <th className="w-[14%] px-1.5 py-2.5 font-label text-[11px] lg:text-xs text-light-on-surface text-center leading-snug">
                                    {isEn ? 'Rating' : 'التقدير'}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-light-outline-variant">
                                {evaluation.subjects.map((subj) => (
                                  <tr
                                    key={subj.id}
                                    className={`transition-colors ${
                                      subj.passed
                                        ? 'hover:bg-light-surface-container-low'
                                        : 'bg-error-container/25'
                                    }`}
                                  >
                                    <td className="px-2 py-2.5 font-title text-xs lg:text-sm text-light-on-surface break-words">
                                      {localizeSubject(subj.name)}
                                    </td>
                                    <td
                                      className={`px-1 py-2.5 font-body text-xs lg:text-sm text-center tabular-nums ${
                                        subj.term1Passed
                                          ? 'text-light-on-surface-variant'
                                          : 'text-error font-bold'
                                      }`}
                                    >
                                      {subj.term1Total}
                                    </td>
                                    <td className="px-1 py-2.5 font-body text-xs lg:text-sm text-light-on-surface-variant text-center tabular-nums">
                                      {subj.term2Coursework}
                                    </td>
                                    <td className="px-1 py-2.5 font-body text-xs lg:text-sm text-light-on-surface-variant text-center tabular-nums">
                                      {subj.term2Exam}
                                    </td>
                                    <td
                                      className={`px-1 py-2.5 font-label text-xs lg:text-sm text-center tabular-nums ${
                                        subj.term2Passed ? '' : 'text-error font-bold'
                                      }`}
                                      style={subj.term2Passed ? { color: safePrimary } : undefined}
                                    >
                                      {subj.term2Total}
                                    </td>
                                    <td className="px-1 py-2.5 font-label text-xs lg:text-sm text-light-on-surface text-center tabular-nums font-bold">
                                      {subj.yearTotal}
                                    </td>
                                    <td
                                      className={`px-1.5 py-2.5 font-label text-xs text-center break-words ${
                                        subj.passed ? '' : 'text-error font-bold'
                                      }`}
                                      style={subj.passed ? { color: safeAccent } : undefined}
                                    >
                                      {isEn
                                        ? getSubjectRatingEn(subj.yearTotal, 100, subj.passed)
                                        : getSubjectRatingAr(subj.yearTotal, 100, subj.passed)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </div>

                      <footer className="px-4 py-4 sm:px-gutter-lg sm:py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-light-on-surface-variant">
                          <span
                            className="material-symbols-outlined text-title-md shrink-0"
                            style={{ color: certSummary.overallPassed ? safeAccent : undefined }}
                            aria-hidden="true"
                          >
                            {certSummary.overallPassed ? 'verified' : 'warning'}
                          </span>
                          <span className="font-body text-body-sm">
                            {certSummary.isSingleSemester
                              ? isEn
                                ? `Semester Result: ${certSummary.overallPassed ? 'Passed' : 'Failed'} (${certSummary.totalScore}/${certSummary.maxScore} · ${certSummary.percentage}%)`
                                : `نتيجة الفصل: ${certSummary.overallPassed ? 'ناجح' : 'راسب'} (${certSummary.totalScore}/${certSummary.maxScore} · ${certSummary.percentage}%)`
                              : isEn
                                ? `Result Status: ${certSummary.annualStatusEn}`
                                : `حالة النتيجة: ${certSummary.annualStatusAr}`}
                            {resultState.periodLocked
                              ? isEn
                                ? ' · Certified & locked academic record.'
                                : ' · سجل عام دراسي معتمد ومغلق.'
                              : '.'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                            {isEn ? 'Verification Code' : 'رمز التحقق'}: VER-2026-{displayedStudent.seatNumber}
                          </span>
                          {canPrint && (
                            <button
                              type="button"
                              onClick={() => {
                                setPrintNoticeVisible(true);
                                setPrintModalOpen(true);
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 ${btnRadius} font-label text-label-sm cursor-pointer whitespace-nowrap`}
                              style={{ backgroundColor: safeAccent, color: onAccent }}
                            >
                              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                                print
                              </span>
                              <span>{isEn ? 'Print Certificate / Save PDF' : 'طباعة الشهادة / حفظ PDF'}</span>
                            </button>
                          )}
                        </div>
                      </footer>
                    </>
                  );
                })()}
              </article>
            )}
          </div>
        )}
      </div>

      {displayedStudent && (
        <PrintCertificateModal
          isOpen={printModalOpen}
          onClose={() => setPrintModalOpen(false)}
          student={displayedStudent}
          evaluation={evaluation}
          termPassThreshold={gradingRules.termPassThreshold}
          selectedSemester={activeSemesterView}
        />
      )}
    </section>
  );
};
