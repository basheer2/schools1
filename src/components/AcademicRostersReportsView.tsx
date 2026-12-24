import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Printer,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AcademicPeriodLock,
  AcademicSemester,
  ClassRoomSection,
  PlatformSettings,
  SchoolAcademicYear,
  SchoolGradeLevel,
  StudentEvaluation,
  StudentFinanceSummary,
  StudentRecord,
  SubjectCatalogItem,
} from '../types';
import { matchesStudentSmartSearch } from '../utils/arabicSearch';
import { computeRawTotals, getArabicOrdinal } from '../utils/grading';
import { BrandLogo } from './BrandLogo';
import { useLocale } from '../contexts/LocaleContext';

type ReportViewMode = 'master' | 'roster' | 'print';
type SemesterFilter = AcademicSemester | 'العام الكامل';
type SortKey = 'seatNumber' | 'name' | 'totalScore' | 'percentage' | 'rank' | string;

interface AcademicRostersReportsViewProps {
  schoolName: string;
  schoolLogoUrl?: string;
  principalName?: string;
  students: StudentRecord[];
  academicYears: SchoolAcademicYear[];
  academicPeriodLocks?: AcademicPeriodLock[];
  gradeLevels: SchoolGradeLevel[];
  classSections: ClassRoomSection[];
  subjectCatalog: SubjectCatalogItem[];
  gradingRules: Pick<
    PlatformSettings,
    'maxCourseworkPerTerm' | 'maxExamPerTerm' | 'termPassThreshold'
  >;
  evaluations?: Record<string, StudentEvaluation>;
  financeSummaries?: Record<string, StudentFinanceSummary>;
}

interface ComputedRow {
  student: StudentRecord;
  totalScore: number;
  maxScore: number;
  percentage: number;
  appreciation: string;
  overallPassed: boolean;
  failedSubjectsCount: number;
  subjectScores: Record<string, { score: number; passed: boolean }>;
  rank: number | null;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join(
      '\r\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AcademicRostersReportsView: React.FC<AcademicRostersReportsViewProps> = ({
  schoolName,
  schoolLogoUrl,
  principalName,
  students,
  academicYears,
  academicPeriodLocks = [],
  gradeLevels,
  classSections,
  subjectCatalog,
  gradingRules,
  financeSummaries = {},
}) => {
  const yearOptions = useMemo(() => {
    const map = new Map<string, SchoolAcademicYear>();
    academicYears.forEach((y) => map.set(y.label, y));
    students.forEach((s) => {
      if (s.academicYear && !map.has(s.academicYear)) {
        map.set(s.academicYear, {
          id: `yr-derived-${s.academicYear}`,
          schoolName,
          label: s.academicYear,
          startDate: '',
          endDate: '',
          isActive: false,
          status: 'مؤرشف',
          isPublished: true,
          isLocked: true,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => Number(b.isActive) - Number(a.isActive));
  }, [academicYears, students, schoolName]);

  const { formatMoney, isEn } = useLocale();
  const defaultYear =
    yearOptions.find((y) => y.isActive)?.label || yearOptions[0]?.label || '2025 - 2026';

  const [selectedYear, setSelectedYear] = useState<string>(defaultYear);
  const [selectedSemester, setSelectedSemester] = useState<SemesterFilter>('العام الكامل');
  const [selectedGrade, setSelectedGrade] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ReportViewMode>('master');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    gradeLevels
      .filter((g) => g.active)
      .sort((a, b) => a.order - b.order)
      .forEach((g) => set.add(g.name));
    students
      .filter((s) => s.academicYear === selectedYear)
      .forEach((s) => set.add(s.grade));
    return Array.from(set).filter(Boolean);
  }, [gradeLevels, students, selectedYear]);

  // Cascading section options dependent on selected grade
  const sectionOptions = useMemo(() => {
    const set = new Set<string>();
    classSections
      .filter((c) => c.active && (selectedGrade === 'all' || c.grade === selectedGrade))
      .forEach((c) => set.add(c.sectionName));
    students
      .filter(
        (s) =>
          s.academicYear === selectedYear &&
          (selectedGrade === 'all' || s.grade === selectedGrade)
      )
      .forEach((s) => {
        if (s.classSection) set.add(s.classSection);
      });
    return Array.from(set).filter(Boolean);
  }, [classSections, students, selectedYear, selectedGrade]);

  const effectiveSelectedSection =
    selectedSection === 'all' || sectionOptions.includes(selectedSection) ? selectedSection : 'all';

  const selectedYearMeta = useMemo(
    () => yearOptions.find((y) => y.label === selectedYear),
    [yearOptions, selectedYear]
  );

  const periodLockInfo = useMemo(() => {
    if (selectedYearMeta?.status === 'مؤرشف' || selectedYearMeta?.isLocked) {
      return { isLocked: true, isPublished: true };
    }
    if (selectedSemester !== 'العام الكامل' && selectedGrade !== 'all') {
      const match = academicPeriodLocks.find(
        (l) =>
          l.academicYear === selectedYear &&
          l.semester === selectedSemester &&
          l.grade === selectedGrade
      );
      if (match) {
        return { isLocked: match.isLocked, isPublished: match.isPublished };
      }
    }
    return { isLocked: false, isPublished: Boolean(selectedYearMeta?.isPublished) };
  }, [selectedYearMeta, selectedSemester, selectedGrade, academicPeriodLocks, selectedYear]);

  const semesterParam = selectedSemester === 'العام الكامل' ? undefined : selectedSemester;

  const computedRows = useMemo<ComputedRow[]>(() => {
    const cohortInYear = students.filter((s) => s.academicYear === selectedYear);

    const filtered = cohortInYear.filter((st) => {
      if (selectedGrade !== 'all' && st.grade !== selectedGrade) return false;
      if (effectiveSelectedSection !== 'all' && st.classSection !== effectiveSelectedSection) {
        return false;
      }
      if (searchQuery.trim() && !matchesStudentSmartSearch(st, searchQuery)) return false;
      return true;
    });

    // Compute rank within each (grade) across passing students for the selected year + semester
    const rankMapsByGrade = new Map<string, Map<string, number>>();
    Array.from(new Set(cohortInYear.map((s) => s.grade))).forEach((grd) => {
      const passing = cohortInYear
        .filter((s) => s.grade === grd)
        .map((s) => ({
          seatNumber: s.seatNumber,
          totals: computeRawTotals(s, gradingRules, semesterParam),
        }))
        .filter((item) => item.totals.overallPassed)
        .sort((a, b) => b.totals.totalScore - a.totals.totalScore);

      const m = new Map<string, number>();
      passing.forEach((item, idx) => m.set(item.seatNumber, idx + 1));
      rankMapsByGrade.set(grd, m);
    });

    const rows: ComputedRow[] = filtered.map((st) => {
      const totals = computeRawTotals(st, gradingRules, semesterParam);
      const subjectScores: Record<string, { score: number; passed: boolean }> = {};
      totals.evaluatedSubjects.forEach((es) => {
        const score =
          selectedSemester === 'الفصل الدراسي الأول'
            ? es.term1Total
            : selectedSemester === 'الفصل الدراسي الثاني'
              ? es.term2Total
              : es.yearTotal;
        const passed =
          selectedSemester === 'الفصل الدراسي الأول'
            ? es.term1Passed
            : selectedSemester === 'الفصل الدراسي الثاني'
              ? es.term2Passed
              : es.passed;
        subjectScores[es.id] = { score, passed };
      });
      const rank = rankMapsByGrade.get(st.grade)?.get(st.seatNumber) ?? null;

      return {
        student: st,
        totalScore: totals.totalScore,
        maxScore: totals.maxScore,
        percentage: totals.percentage,
        appreciation: totals.appreciation,
        overallPassed: totals.overallPassed,
        failedSubjectsCount: totals.failedSubjectsCount,
        subjectScores,
        rank,
      };
    });

    rows.sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      if (sortKey === 'seatNumber') {
        return a.student.seatNumber.localeCompare(b.student.seatNumber, 'en') * dir;
      }
      if (sortKey === 'name') {
        return a.student.name.localeCompare(b.student.name, 'ar') * dir;
      }
      if (sortKey === 'totalScore') {
        return (a.totalScore - b.totalScore) * dir;
      }
      if (sortKey === 'percentage') {
        return (a.percentage - b.percentage) * dir;
      }
      if (sortKey === 'rank') {
        const ra = a.rank ?? 9999;
        const rb = b.rank ?? 9999;
        if (ra !== rb) return (ra - rb) * dir;
        return (b.totalScore - a.totalScore) * dir;
      }
      // Subject ID sort
      const sa = a.subjectScores[sortKey]?.score ?? 0;
      const sb = b.subjectScores[sortKey]?.score ?? 0;
      return (sa - sb) * dir;
    });

    return rows;
  }, [
    students,
    selectedYear,
    selectedGrade,
    effectiveSelectedSection,
    searchQuery,
    gradingRules,
    semesterParam,
    selectedSemester,
    sortKey,
    sortAsc,
  ]);

  const summaryStats = useMemo(() => {
    const total = computedRows.length;
    const passedCount = computedRows.filter((r) => r.overallPassed).length;
    const honorsCount = computedRows.filter((r) => r.overallPassed && r.percentage >= 90).length;
    const avgPercentage =
      total > 0
        ? Number((computedRows.reduce((sum, r) => sum + r.percentage, 0) / total).toFixed(1))
        : 0;
    const passRate = total > 0 ? Number(((passedCount / total) * 100).toFixed(1)) : 0;
    const topThree = [...computedRows]
      .filter((r) => r.overallPassed)
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, 3);
    return { total, passedCount, honorsCount, avgPercentage, passRate, topThree };
  }, [computedRows]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'seatNumber' || key === 'name' || key === 'rank');
    }
  };

  const handleExportMasterCsv = () => {
    const headers = [
      'رقم الجلوس',
      'اسم الطالب',
      'الصف',
      'الشعبة',
      ...subjectCatalog.map((s) => s.name),
      'المجموع',
      'الحد الأقصى',
      'النسبة المئوية',
      'التقدير',
      'الترتيب',
    ];
    const rows = computedRows.map((r) => [
      r.student.seatNumber,
      r.student.name,
      r.student.grade,
      r.student.classSection,
      ...subjectCatalog.map((s) => r.subjectScores[s.id]?.score ?? 0),
      r.totalScore,
      r.maxScore,
      `${r.percentage}%`,
      r.appreciation,
      r.rank ? getArabicOrdinal(r.rank) : '—',
    ]);
    triggerCsvDownload(
      `كشف_الدرجات_${selectedYear.replace(/\s+/g, '')}_${selectedSemester}.csv`,
      headers,
      rows
    );
  };

  const handleExportRosterCsv = () => {
    const headers = [
      'رقم الجلوس',
      'الرقم الأكاديمي',
      'اسم الطالب',
      'الصف',
      'الشعبة',
      'نوع القيد',
      'اسم ولي الأمر',
      'جوال ولي الأمر',
      'نسبة الحضور',
      'السلوك',
      'الحالة المالية',
    ];
    const rows = computedRows.map((r) => {
      const fin = financeSummaries[r.student.seatNumber];
      const finLabel = !fin || fin.totalFeeSar === 0
        ? 'غير مسعر'
        : fin.remainingSar === 0
          ? isEn ? 'Paid in full' : 'مسدد بالكامل'
          : isEn ? `Due ${formatMoney(fin.remainingSar)}` : `متبقي ${formatMoney(fin.remainingSar)}`;
      return [
        r.student.seatNumber,
        r.student.academicId,
        r.student.name,
        r.student.grade,
        r.student.classSection,
        r.student.admissionType,
        r.student.guardian.name,
        r.student.guardian.phone,
        `${r.student.attendanceRate}%`,
        r.student.behaviorScore,
        finLabel,
      ];
    });
    triggerCsvDownload(
      `كشف_بيانات_الطلاب_${selectedYear.replace(/\s+/g, '')}.csv`,
      headers,
      rows
    );
  };

  const maxSubjectTotal =
    selectedSemester === 'العام الكامل'
      ? (gradingRules.maxCourseworkPerTerm + gradingRules.maxExamPerTerm) * 2
      : gradingRules.maxCourseworkPerTerm + gradingRules.maxExamPerTerm;

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Control Toolbar & Cascading Filters (hidden during print) */}
      <div className="no-print flex flex-col gap-gutter-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-heading text-heading-lg text-light-on-surface">
              الكشوفات والتقارير الأكاديمية
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              استعراض كشوف الدرجات الشاملة وبيانات الطلاب والطباعة الرسمية مع تصفية مترابطة حسب العام والفصل والصف والشعبة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-light-surface-container p-1 rounded-xl border border-light-outline-variant self-start">
            <button
              type="button"
              onClick={() => setViewMode('master')}
              className={`px-3 py-2 rounded-lg font-label text-label-md whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                viewMode === 'master'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              كشف الدرجات الشامل
            </button>
            <button
              type="button"
              onClick={() => setViewMode('roster')}
              className={`px-3 py-2 rounded-lg font-label text-label-md whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                viewMode === 'roster'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              كشف بيانات الطلاب
            </button>
            <button
              type="button"
              onClick={() => setViewMode('print')}
              className={`px-3 py-2 rounded-lg font-label text-label-md whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                viewMode === 'print'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Printer className="w-4 h-4 shrink-0" />
              الطباعة الرسمية / PDF
            </button>
          </div>
        </div>

        {/* Cascading Filter Bar */}
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
              العام الدراسي
            </label>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setSelectedSection('all');
              }}
              className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm text-light-on-surface"
            >
              {yearOptions.map((y) => (
                <option key={y.id} value={y.label}>
                  {y.label} {y.isActive ? '(نشط)' : y.status === 'مؤرشف' ? '(مؤرشف ومغلق)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
              الفصل الدراسي
            </label>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value as SemesterFilter)}
              className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm text-light-on-surface"
            >
              <option value="العام الكامل">العام الكامل (الفصلان معاً)</option>
              <option value="الفصل الدراسي الأول">الفصل الدراسي الأول</option>
              <option value="الفصل الدراسي الثاني">الفصل الدراسي الثاني</option>
            </select>
          </div>

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
              الصف الدراسي
            </label>
            <select
              value={selectedGrade}
              onChange={(e) => {
                setSelectedGrade(e.target.value);
                setSelectedSection('all');
              }}
              className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm text-light-on-surface"
            >
              <option value="all">جميع الصفوف</option>
              {gradeOptions.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
              الشعبة الدراسية
            </label>
            <select
              value={effectiveSelectedSection}
              onChange={(e) => setSelectedSection(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm text-light-on-surface"
            >
              <option value="all">جميع الشعب</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  شعبة {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
              بحث ذكي فوري (الاسم أو الجلوس)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="مثال: يوسف المنصور أو 204815"
                className="w-full pr-9 pl-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm text-light-on-surface"
              />
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant">إجمالي طلاب الكشف</span>
            <p className="font-heading text-heading-lg text-light-on-surface tabular-nums mt-1">
              {summaryStats.total}
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant">نسبة النجاح العامة</span>
            <p className="font-heading text-heading-lg text-emerald-700 tabular-nums mt-1">
              {summaryStats.passRate}%
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant">متوسط المعدل المئوي</span>
            <p className="font-heading text-heading-lg text-light-primary tabular-nums mt-1">
              {summaryStats.avgPercentage}%
            </p>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4">
            <span className="font-label text-label-sm text-light-on-surface-variant">المتفوقون (90% فأعلى)</span>
            <div className="flex items-center justify-between gap-2 mt-1">
              <p className="font-heading text-heading-lg text-amber-700 tabular-nums">
                {summaryStats.honorsCount}
              </p>
              {periodLockInfo.isLocked && (
                <span className="inline-flex items-center gap-1 font-label text-label-sm text-amber-800 whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  فترة مغلقة
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mode 1: Master Grade Sheet */}
      {viewMode === 'master' && (
        <section className="no-print bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-light-primary shrink-0" />
              <div>
                <h3 className="font-heading text-title-md text-light-on-surface">
                  كشف الدرجات الشامل — {selectedYear} ({selectedSemester})
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  اضغط على رأس أي عمود لفرز الطلاب تصاعدياً أو تنازلياً. الدرجة العظمى للمادة: {maxSubjectTotal} درجة.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportMasterCsv}
                disabled={computedRows.length === 0}
                className="px-3.5 py-2 rounded-lg border border-light-outline text-light-on-surface font-label text-label-md hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-4 h-4 shrink-0" />
                تصدير CSV
              </button>
              <button
                type="button"
                onClick={() => setViewMode('print')}
                className="px-3.5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary/90 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                معاينة الطباعة
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container text-light-on-surface font-label text-label-sm">
                <tr>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('seatNumber')}
                      className="inline-flex items-center gap-1 hover:text-light-primary"
                    >
                      الجلوس
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-light-primary"
                    >
                      اسم الطالب
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">الصف / الشعبة</th>
                  {subjectCatalog.map((subj) => (
                    <th key={subj.id} className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(subj.id)}
                        className="inline-flex items-center gap-1 hover:text-light-primary"
                      >
                        {subj.name}
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  ))}
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalScore')}
                      className="inline-flex items-center gap-1 hover:text-light-primary"
                    >
                      المجموع
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('percentage')}
                      className="inline-flex items-center gap-1 hover:text-light-primary"
                    >
                      النسبة
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">التقدير</th>
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('rank')}
                      className="inline-flex items-center gap-1 hover:text-light-primary"
                    >
                      الترتيب
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 font-body text-body-sm">
                {computedRows.length === 0 ? (
                  <tr>
                    <td colSpan={subjectCatalog.length + 7} className="p-8 text-center text-light-on-surface-variant">
                      لا توجد سجلات طلاب مطابقة للمرشحات المختارة حالياً.
                    </td>
                  </tr>
                ) : (
                  computedRows.map((row) => (
                    <tr
                      key={`${row.student.seatNumber}-${row.student.academicYear}`}
                      className={`hover:bg-light-surface-container/50 ${
                        searchQuery.trim() ? 'bg-light-primary-container/15' : ''
                      }`}
                    >
                      <td className="p-3 font-label text-label-md text-light-primary tabular-nums whitespace-nowrap">
                        {row.student.seatNumber}
                      </td>
                      <td className="p-3 font-label text-label-md text-light-on-surface whitespace-nowrap">
                        {row.student.name}
                      </td>
                      <td className="p-3 text-light-on-surface-variant whitespace-nowrap">
                        {row.student.grade} — {row.student.classSection}
                      </td>
                      {subjectCatalog.map((subj) => {
                        const cell = row.subjectScores[subj.id];
                        return (
                          <td
                            key={subj.id}
                            className={`p-3 text-center tabular-nums font-label text-label-md ${
                              cell && !cell.passed ? 'text-error font-bold' : 'text-light-on-surface'
                            }`}
                          >
                            {cell ? cell.score : '—'}
                          </td>
                        );
                      })}
                      <td className="p-3 text-center tabular-nums font-label text-label-md font-bold text-light-on-surface whitespace-nowrap">
                        {row.totalScore} / {row.maxScore}
                      </td>
                      <td className="p-3 text-center tabular-nums font-label text-label-md text-light-primary whitespace-nowrap">
                        {row.percentage}%
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-label text-label-sm ${
                            row.overallPassed ? 'text-emerald-700' : 'text-error'
                          }`}
                        >
                          {row.overallPassed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          {row.appreciation}
                        </span>
                      </td>
                      <td className="p-3 text-center font-label text-label-sm text-light-on-surface whitespace-nowrap">
                        {row.rank ? (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            {row.rank <= 3 && <Award className="w-3.5 h-3.5 shrink-0" />}
                            {getArabicOrdinal(row.rank)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Mode 2: Student Roster Directory */}
      {viewMode === 'roster' && (
        <section className="no-print bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-light-primary shrink-0" />
              <div>
                <h3 className="font-heading text-title-md text-light-on-surface">
                  كشف بيانات الطلاب والحالة الإدارية والمالية — {selectedYear}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  يتضمن أرقام الجلوس، بيانات التواصل مع ولي الأمر، الانضباط والسلوك، وحالة سداد الرسوم.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportRosterCsv}
              disabled={computedRows.length === 0}
              className="px-3.5 py-2 rounded-lg border border-light-outline text-light-on-surface font-label text-label-md hover:bg-light-surface-container flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto disabled:opacity-50"
            >
              <Download className="w-4 h-4 shrink-0" />
              تصدير دليل الطلاب CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container text-light-on-surface font-label text-label-sm">
                <tr>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">رقم الجلوس</th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">اسم الطالب</th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">الصف والشعبة</th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">ولي الأمر</th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">جوال ولي الأمر</th>
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">الحضور</th>
                  <th className="p-3 border-b border-light-outline-variant text-center whitespace-nowrap">السلوك</th>
                  <th className="p-3 border-b border-light-outline-variant whitespace-nowrap">حالة الرسوم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 font-body text-body-sm">
                {computedRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-light-on-surface-variant">
                      لا يوجد طلاب مطابقون للمرشحات المختارة حالياً.
                    </td>
                  </tr>
                ) : (
                  computedRows.map(({ student }) => {
                    const fin = financeSummaries[student.seatNumber];
                    const finStatus =
                      !fin || fin.totalFeeSar === 0
                        ? { text: 'غير مسعر', cls: 'text-light-on-surface-variant' }
                        : fin.remainingSar === 0
                          ? { text: 'مسدد بالكامل', cls: 'text-emerald-700' }
                          : {
                              text: isEn
                                ? `Due ${formatMoney(fin.remainingSar)}`
                                : `متبقي ${formatMoney(fin.remainingSar)}`,
                              cls: 'text-amber-700',
                            };
                    return (
                      <tr key={`${student.seatNumber}-${student.academicYear}`} className="hover:bg-light-surface-container/50">
                        <td className="p-3 font-label text-label-md text-light-primary tabular-nums whitespace-nowrap">
                          {student.seatNumber}
                          <div className="font-body text-xs text-light-on-surface-variant">
                            {student.academicId}
                          </div>
                        </td>
                        <td className="p-3 font-label text-label-md text-light-on-surface whitespace-nowrap">
                          {student.name}
                          <div className="font-body text-xs text-light-on-surface-variant">
                            قيد: {student.admissionType}
                          </div>
                        </td>
                        <td className="p-3 text-light-on-surface whitespace-nowrap">
                          {student.grade} — {student.classSection}
                        </td>
                        <td className="p-3 text-light-on-surface whitespace-nowrap">
                          {student.guardian.name}
                          <div className="font-body text-xs text-light-on-surface-variant">
                            ({student.guardian.relation})
                          </div>
                        </td>
                        <td className="p-3 tabular-nums whitespace-nowrap" dir="ltr">
                          {student.guardian.phone}
                        </td>
                        <td className="p-3 text-center tabular-nums font-label text-label-md whitespace-nowrap">
                          {student.attendanceRate}%
                        </td>
                        <td className="p-3 text-center tabular-nums font-label text-label-md whitespace-nowrap">
                          {student.behaviorScore} / 100
                        </td>
                        <td className={`p-3 font-label text-label-sm whitespace-nowrap ${finStatus.cls}`}>
                          {finStatus.text}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Mode 3: Official A4 Print / PDF Export Layout */}
      {viewMode === 'print' && (
        <div className="flex flex-col gap-4">
          <div className="no-print bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="font-body text-body-sm text-light-on-surface-variant">
              معاينة تخطيط الطباعة الرسمي A4 — يتم إخفاء القوائم الجانبية وأزرار التحكم تلقائياً عند الطباعة أو الحفظ بصيغة PDF.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary/90 flex items-center gap-2 whitespace-nowrap shadow-xs"
              >
                <Printer className="w-4 h-4 shrink-0" />
                طباعة الكشف / تصدير PDF
              </button>
            </div>
          </div>

          {/* Printable A4 Sheet */}
          <article className="bg-white text-slate-900 border border-slate-300 rounded-xl print:border-0 print:rounded-none p-6 sm:p-8 shadow-sm print:shadow-none max-w-5xl mx-auto w-full">
            {/* Official Header */}
            <header className="border-b-2 border-slate-800 pb-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandLogo size="md" logoUrl={schoolLogoUrl} />
                <div>
                  <p className="font-label text-xs text-slate-500">
                    {isEn
                      ? 'Republic of Yemen — Ministry of Education'
                      : 'الجمهورية اليمنية — وزارة التربية والتعليم'}
                  </p>
                  <h2 className="font-heading text-xl font-bold text-slate-900">{schoolName}</h2>
                  <p className="font-body text-xs text-slate-600">
                    {isEn
                      ? 'Certified Examination & Control System'
                      : 'نظام الكنترول والاختبارات المعتمد'}
                  </p>
                </div>
              </div>

              <div className="text-right sm:text-left">
                <h3 className="font-heading text-lg font-bold text-slate-900">
                  كشف رصد الدرجات الرسمي
                </h3>
                <p className="font-body text-xs text-slate-600 tabular-nums">
                  العام الدراسي: {selectedYear} | {selectedSemester}
                </p>
                <p className="font-body text-xs text-slate-600">
                  الصف: {selectedGrade === 'all' ? 'جميع الصفوف' : selectedGrade} — الشعبة:{' '}
                  {effectiveSelectedSection === 'all' ? 'جميع الشعب' : effectiveSelectedSection}
                </p>
                <p className="font-body text-xs text-slate-500 tabular-nums">
                  تاريخ الإصدار: {new Date().toLocaleDateString('ar-SA')}
                </p>
              </div>
            </header>

            {/* Summary Statistics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                <span className="block text-xs text-slate-500">عدد الطلاب بالكشف</span>
                <strong className="text-lg font-bold tabular-nums">{summaryStats.total}</strong>
              </div>
              <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                <span className="block text-xs text-slate-500">الناجحون ونسبة النجاح</span>
                <strong className="text-lg font-bold tabular-nums">
                  {summaryStats.passedCount} ({summaryStats.passRate}%)
                </strong>
              </div>
              <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                <span className="block text-xs text-slate-500">متوسط المعدل</span>
                <strong className="text-lg font-bold tabular-nums">
                  {summaryStats.avgPercentage}%
                </strong>
              </div>
              <div className="border border-slate-300 rounded-lg p-3 bg-slate-50">
                <span className="block text-xs text-slate-500">الحاصلون على ممتاز (90%+)</span>
                <strong className="text-lg font-bold tabular-nums">{summaryStats.honorsCount}</strong>
              </div>
            </div>

            {/* Top Students Callout */}
            {summaryStats.topThree.length > 0 && (
              <div className="mb-5 border border-slate-300 rounded-lg p-3 bg-slate-50">
                <p className="font-label text-xs font-bold text-slate-700 mb-1.5">
                  أوائل الكشف المعتمد:
                </p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-slate-800">
                  {summaryStats.topThree.map((top, i) => (
                    <span key={top.student.seatNumber} className="tabular-nums">
                      <strong>{getArabicOrdinal(i + 1)}:</strong> {top.student.name} (
                      {top.percentage}%)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Official Printable Table */}
            <div className="overflow-x-auto mb-6">
              <table className="w-full text-right border-collapse border border-slate-400 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-900">
                    <th className="p-2 border border-slate-300 text-center">م</th>
                    <th className="p-2 border border-slate-300">رقم الجلوس</th>
                    <th className="p-2 border border-slate-300">اسم الطالب</th>
                    <th className="p-2 border border-slate-300">الصف / الشعبة</th>
                    {subjectCatalog.map((subj) => (
                      <th key={subj.id} className="p-2 border border-slate-300 text-center">
                        {subj.name}
                      </th>
                    ))}
                    <th className="p-2 border border-slate-300 text-center">المجموع</th>
                    <th className="p-2 border border-slate-300 text-center">النسبة</th>
                    <th className="p-2 border border-slate-300 text-center">التقدير</th>
                    <th className="p-2 border border-slate-300 text-center">الترتيب</th>
                  </tr>
                </thead>
                <tbody>
                  {computedRows.length === 0 ? (
                    <tr>
                      <td colSpan={subjectCatalog.length + 8} className="p-6 text-center text-slate-500">
                        لا توجد بيانات مطابقة للطباعة.
                      </td>
                    </tr>
                  ) : (
                    computedRows.map((row, idx) => (
                      <tr key={`${row.student.seatNumber}-${row.student.academicYear}`}>
                        <td className="p-2 border border-slate-300 text-center tabular-nums">{idx + 1}</td>
                        <td className="p-2 border border-slate-300 tabular-nums font-medium">
                          {row.student.seatNumber}
                        </td>
                        <td className="p-2 border border-slate-300 font-medium">{row.student.name}</td>
                        <td className="p-2 border border-slate-300">
                          {row.student.grade} ({row.student.classSection})
                        </td>
                        {subjectCatalog.map((subj) => {
                          const cell = row.subjectScores[subj.id];
                          return (
                            <td
                              key={subj.id}
                              className={`p-2 border border-slate-300 text-center tabular-nums ${
                                cell && !cell.passed ? 'text-red-700 font-bold' : ''
                              }`}
                            >
                              {cell ? cell.score : '—'}
                            </td>
                          );
                        })}
                        <td className="p-2 border border-slate-300 text-center tabular-nums font-bold">
                          {row.totalScore}/{row.maxScore}
                        </td>
                        <td className="p-2 border border-slate-300 text-center tabular-nums">
                          {row.percentage}%
                        </td>
                        <td className="p-2 border border-slate-300 text-center">{row.appreciation}</td>
                        <td className="p-2 border border-slate-300 text-center">
                          {row.rank ? getArabicOrdinal(row.rank) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Official Signatures & School Stamp */}
            <footer className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-300 text-center text-xs">
              <div className="flex flex-col gap-6">
                <span className="font-bold text-slate-800">مسؤول الكنترول والاختبارات</span>
                <span className="text-slate-500">الاسم والتوقيع: ............................</span>
              </div>
              <div className="flex flex-col items-center justify-center">
                <div className="w-24 h-24 rounded-full border-2 border-dashed border-slate-400 flex items-center justify-center text-slate-400 text-[11px] font-bold">
                  ختم المدرسة الرسمي
                </div>
              </div>
              <div className="flex flex-col gap-6">
                <span className="font-bold text-slate-800">مدير المدرسة</span>
                <span className="text-slate-600">{principalName || 'إدارة المدرسة'}</span>
                <span className="text-slate-500">التوقيع: ............................</span>
              </div>
            </footer>
          </article>
        </div>
      )}
    </div>
  );
};
