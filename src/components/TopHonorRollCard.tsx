import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  DesignBorderRadius,
  GradeLeaderboardGroup,
  PublicSchoolSummary,
} from '../types';
import {
  getButtonRadiusClass,
  getContrastForeground,
  getRadiusClass,
  sanitizeHexColor,
} from '../utils/themeDesign';
import { useLocale } from '../contexts/LocaleContext';

interface TopHonorRollCardProps {
  schools: PublicSchoolSummary[];
  defaultAcademicYears: string[];
  defaultGrades: string[];
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: DesignBorderRadius;
  onViewStudentResult: (
    seatNumber: string,
    schoolName: string,
    academicYear: string,
    grade: string,
    semester: string
  ) => void;
}

interface HonorRollApiResponse {
  visible: boolean;
  schoolAllowed?: boolean;
  message?: string;
  year: string;
  semester?: string;
  limit: number;
  groups: GradeLeaderboardGroup[];
}

export const TopHonorRollCard: React.FC<TopHonorRollCardProps> = ({
  schools,
  defaultAcademicYears,
  defaultGrades,
  primaryColor = '#1E3A8A',
  accentColor = '#006A61',
  borderRadius = 'medium',
  onViewStudentResult,
}) => {
  const { t, isEn, localizeGrade, localizeSemester } = useLocale();
  const safePrimary = sanitizeHexColor(primaryColor, '#1E3A8A');
  const safeAccent = sanitizeHexColor(accentColor, '#006A61');
  const onPrimary = getContrastForeground(safePrimary);
  const cardRadius = getRadiusClass(borderRadius);
  const btnRadius = getButtonRadiusClass(borderRadius);

  const [selectedSchool, setSelectedSchool] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [selectedGrade, setSelectedGrade] = useState<string>('');
  const [selectedSemester, setSelectedSemester] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [response, setResponse] = useState<HonorRollApiResponse | null>(null);

  const selectedSchoolObj = useMemo(
    () => schools.find((s) => s.name === selectedSchool) || null,
    [schools, selectedSchool]
  );

  const cascadedYears = useMemo(() => {
    if (!selectedSchool) return [];
    const list = selectedSchoolObj?.academicYears;
    return list && list.length > 0 ? list : defaultAcademicYears;
  }, [selectedSchool, selectedSchoolObj, defaultAcademicYears]);

  const cascadedGrades = useMemo(() => {
    if (!selectedSchool) return [];
    const list = selectedSchoolObj?.grades;
    return list && list.length > 0 ? list : defaultGrades;
  }, [selectedSchool, selectedSchoolObj, defaultGrades]);

  const handleSchoolChange = (nextSchool: string) => {
    setSelectedSchool(nextSchool);
    setSelectedYear('');
    setSelectedGrade('');
    setSelectedSemester('');
    setResponse(null);
    setErrorMsg('');
  };

  const handleYearChange = (nextYear: string) => {
    setSelectedYear(nextYear);
    setSelectedGrade('');
    setSelectedSemester('');
    setResponse(null);
    setErrorMsg('');
  };

  const handleGradeChange = (nextGrade: string) => {
    setSelectedGrade(nextGrade);
    setSelectedSemester('');
    setResponse(null);
    setErrorMsg('');
  };

  const allFiltersSelected = Boolean(
    selectedSchool && selectedYear && selectedGrade && selectedSemester
  );

  useEffect(() => {
    if (!allFiltersSelected) {
      setResponse(null);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg('');

    const qs = new URLSearchParams({
      school: selectedSchool,
      year: selectedYear,
      grade: selectedGrade,
      semester: selectedSemester,
    });

    apiFetch<HonorRollApiResponse>(`/api/public/leaderboard?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setResponse(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof ApiError ? err.message : 'تعذر تحميل قائمة أوائل الطلبة حالياً.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [allFiltersSelected, selectedSchool, selectedYear, selectedGrade, selectedSemester]);

  const topStudents = useMemo(() => {
    if (!response || !response.visible || response.schoolAllowed === false) return [];
    const allEntries = response.groups.flatMap((g) => g.students);
    return allEntries.slice(0, 5);
  }, [response]);

  const getRankStyle = (rank: number) => {
    if (rank === 1) {
      return { bg: '#FEF3C7', color: '#B45309', border: '#F59E0B' };
    }
    if (rank === 2) {
      return { bg: '#F1F5F9', color: '#334155', border: '#94A3B8' };
    }
    if (rank === 3) {
      return { bg: '#FFEDD5', color: '#9A3412', border: '#F97316' };
    }
    return { bg: `${safePrimary}12`, color: safePrimary, border: `${safePrimary}35` };
  };

  return (
    <section
      id="honor-roll-leaderboard"
      aria-label="لوحة شرف أوائل الطلبة"
      className="py-12 lg:py-16 bg-light-surface-container-lowest border-b border-light-outline-variant no-print"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg">
        <article
          className={`${cardRadius} border border-light-outline-variant bg-light-surface shadow-sm overflow-hidden`}
        >
          {/* Card Header */}
          <header
            className="px-5 py-5 sm:px-gutter-xl sm:py-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md border-b border-light-outline-variant"
            style={{
              background: `linear-gradient(135deg, ${safePrimary}0D 0%, ${safeAccent}0D 100%)`,
            }}
          >
            <div className="flex items-start sm:items-center gap-3">
              <div
                className={`w-12 h-12 ${cardRadius} flex items-center justify-center shrink-0 shadow-xs`}
                style={{ backgroundColor: safePrimary, color: onPrimary }}
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-headline-sm">emoji_events</span>
              </div>
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2 className="font-headline text-headline-sm sm:text-headline-md text-light-on-surface">
                  {t('honor.title')}
                </h2>
                <p className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant">
                  {isEn
                    ? 'Browse the top 5 achieving students by school, academic year, grade, and semester.'
                    : 'استعرض قائمة الخمسة الأوائل المتفوقين حسب المدرسة والعام والصف والفصل الدراسي.'}
                </p>
              </div>
            </div>

            {allFiltersSelected && (
              <button
                type="button"
                onClick={() => handleSchoolChange('')}
                className={`self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] ${btnRadius} border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  restart_alt
                </span>
                <span>{isEn ? 'Reset' : 'إعادة تعيين'}</span>
              </button>
            )}
          </header>

          {/* 4 Cascading Dropdowns */}
          <div className="p-5 sm:p-gutter-lg bg-light-surface-container-lowest border-b border-light-outline-variant">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-gutter-md">
              {/* 1. School Name */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">
                  1. {t('lookup.school')}
                </span>
                <select
                  aria-label="اختيار المدرسة للوحة الشرف"
                  value={selectedSchool}
                  onChange={(e) => handleSchoolChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  <option value="">{isEn ? 'Select school...' : 'اختر المدرسة...'}</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              {/* 2. Academic Year */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">
                  2. {t('lookup.academicYear')}
                </span>
                <select
                  aria-label="اختيار العام الدراسي للوحة الشرف"
                  value={selectedYear}
                  disabled={!selectedSchool}
                  onChange={(e) => handleYearChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md tabular-nums disabled:opacity-50 disabled:bg-light-surface-container-low focus:border-light-primary focus:outline-none"
                >
                  <option value="">{isEn ? 'Select year...' : 'اختر العام الدراسي...'}</option>
                  {cascadedYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>

              {/* 3. Grade Level */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">
                  3. {t('lookup.grade')}
                </span>
                <select
                  aria-label="اختيار الصف الدراسي للوحة الشرف"
                  value={selectedGrade}
                  disabled={!selectedSchool || !selectedYear}
                  onChange={(e) => handleGradeChange(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md disabled:opacity-50 disabled:bg-light-surface-container-low focus:border-light-primary focus:outline-none"
                >
                  <option value="">{isEn ? 'Select grade...' : 'اختر الصف الدراسي...'}</option>
                  {cascadedGrades.map((g) => (
                    <option key={g} value={g}>
                      {localizeGrade(g)}
                    </option>
                  ))}
                </select>
              </label>

              {/* 4. Semester */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface">
                  4. {t('lookup.semester')}
                </span>
                <select
                  aria-label="اختيار الفصل الدراسي للوحة الشرف"
                  value={selectedSemester}
                  disabled={!selectedSchool || !selectedYear || !selectedGrade}
                  onChange={(e) => setSelectedSemester(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md disabled:opacity-50 disabled:bg-light-surface-container-low focus:border-light-primary focus:outline-none"
                >
                  <option value="">{isEn ? 'Select semester...' : 'اختر الفصل الدراسي...'}</option>
                  <option value="all">{localizeSemester('all')}</option>
                  <option value="الفصل الدراسي الأول">{localizeSemester('الفصل الدراسي الأول')}</option>
                  <option value="الفصل الدراسي الثاني">{localizeSemester('الفصل الدراسي الثاني')}</option>
                </select>
              </label>
            </div>
          </div>

          {/* Dynamic Body Content */}
          <div className="p-5 sm:p-gutter-lg bg-light-surface-container-lowest">
            {!allFiltersSelected ? (
              <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-3">
                <div
                  className={`w-14 h-14 ${cardRadius} flex items-center justify-center`}
                  style={{ backgroundColor: `${safeAccent}14`, color: safeAccent }}
                  aria-hidden="true"
                >
                  <span className="material-symbols-outlined text-headline-md">filter_list</span>
                </div>
                <p className="font-title text-title-md text-light-on-surface max-w-lg text-balance">
                  {isEn
                    ? 'Select school, academic year, grade, and semester to view top students'
                    : 'اختر المدرسة والعام والصف والفصل الدراسي لاستعراض أوائل الطلبة'}
                </p>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  {isEn
                    ? 'The top 5 list loads automatically once all four filters are selected.'
                    : 'ستظهر قائمة أعلى 5 طلاب تلقائياً فور إكمال الخيارات الأربعة أعلاه.'}
                </span>
              </div>
            ) : loading ? (
              <div className="py-10 text-center font-body text-body-md text-light-on-surface-variant">
                {isEn ? 'Loading certified honor roll...' : 'جاري جلب قائمة أوائل الطلبة المعتمدة...'}
              </div>
            ) : errorMsg ? (
              <div
                role="alert"
                className="p-gutter-md rounded-lg bg-error-container text-on-error-container font-label text-label-md text-center"
              >
                {errorMsg}
              </div>
            ) : response && (response.visible === false || response.schoolAllowed === false) ? (
              <div className="py-10 px-4 text-center flex flex-col items-center gap-2">
                <span
                  className="material-symbols-outlined text-headline-md text-light-outline"
                  aria-hidden="true"
                >
                  visibility_off
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  {response.message ||
                    'نتائج أو لوحة شرف هذه المدرسة غير متاحة للعرض حالياً من قبل إدارة المدرسة.'}
                </h3>
              </div>
            ) : topStudents.length === 0 ? (
              <div className="py-10 px-4 text-center flex flex-col items-center gap-2">
                <span
                  className="material-symbols-outlined text-headline-md text-light-outline"
                  aria-hidden="true"
                >
                  school
                </span>
                <h3 className="font-title text-title-md text-light-on-surface">
                  لا توجد نتائج مسجلة للطلاب المتفوقين ضمن هذه التصفية حالياً
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تأكد من اختيار العام الدراسي أو الصف الصحيح لهذه المدرسة.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                  <span className="font-title text-title-md text-light-on-surface">
                    {isEn ? `Top Students — ${localizeGrade(selectedGrade)}` : `أوائل ${selectedGrade}`} — {selectedSchool}
                  </span>
                  <span className="font-label text-label-sm tabular-nums" style={{ color: safeAccent }}>
                    {isEn ? `Top ${topStudents.length} · ${selectedYear}` : `أعلى ${topStudents.length} طلاب · ${selectedYear}`}
                  </span>
                </div>

                <ul className="divide-y divide-light-outline-variant">
                  {topStudents.map((entry) => {
                    const badgeStyle = getRankStyle(entry.rank);
                    return (
                      <li
                        key={`${entry.seatNumber}-${entry.rank}`}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-10 h-10 rounded-lg border flex items-center justify-center font-headline text-title-md tabular-nums shrink-0"
                            style={{
                              backgroundColor: badgeStyle.bg,
                              color: badgeStyle.color,
                              borderColor: badgeStyle.border,
                            }}
                            aria-label={`المركز ${entry.rank}`}
                          >
                            {entry.rank}
                          </span>

                          <div className="flex flex-col min-w-0 gap-0.5">
                            <span className="font-title text-title-md text-light-on-surface truncate">
                              {entry.name}
                            </span>
                            <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                              <span>{isEn ? `Rank #${entry.rank}` : `المركز ${entry.rankLabel}`}</span>
                              <span aria-hidden="true">·</span>
                              <span style={{ color: safeAccent }} className="font-label">
                                {entry.percentage}%
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {isEn ? 'Total' : 'المجموع'}: {entry.totalScore} / {entry.maxScore}
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onViewStudentResult(
                              entry.seatNumber,
                              entry.schoolName,
                              entry.academicYear,
                              entry.grade,
                              selectedSemester
                            )
                          }
                          className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] ${btnRadius} font-label text-label-md shadow-xs hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0`}
                          style={{ backgroundColor: safePrimary, color: onPrimary }}
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            visibility
                          </span>
                          <span>{isEn ? 'View Result' : 'عرض النتيجة'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
};
