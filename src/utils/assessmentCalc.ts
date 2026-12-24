import type {
  AssessmentCalcMode,
  EvaluatedSubject,
  MonthlyAssessmentBreakdown,
  SubjectCatalogItem,
  TeacherGradeSubjectPair,
  TeacherScopeAssignment,
} from '../types.ts';
import { getAppreciation, getAppreciationEn } from './grading.ts';

export const MAX_ASSESSMENT_SCORE = 20;
export const MAX_EXAM_SCORE = 30;
export const MAX_HOMEWORK_SCORE = 5;
export const MAX_ATTENDANCE_SCORE = 5;
export const FULL_YEAR_SEMESTER_VALUE = 'all';
export const FULL_YEAR_OPTION_LABEL_AR =
  'النتيجة النهائية (الفصل الدراسي الأول + الثاني)';
export const FULL_YEAR_OPTION_LABEL_EN =
  'Final Result (Term 1 + Term 2)';

export interface LookupSemesterOption {
  value: string;
  labelAr: string;
  labelEn: string;
}

/**
 * Dynamic Smart Semester Selector:
 * - If Semester 2 results are NOT published yet for the selected School + Year + Grade:
 *   display ONLY "الفصل الدراسي الأول".
 * - Once Semester 2 results ARE published:
 *   display "الفصل الدراسي الأول" AND "النتيجة النهائية (الفصل الدراسي الأول + الثاني)".
 */
export function getAvailableSemestersForLookup(
  publishedPeriods: Array<{ academicYear: string; grade: string; semester: string }> | undefined,
  academicYear: string,
  grade: string
): LookupSemesterOption[] {
  const term1Option: LookupSemesterOption = {
    value: 'الفصل الدراسي الأول',
    labelAr: 'الفصل الدراسي الأول',
    labelEn: 'Semester 1',
  };
  const combinedOption: LookupSemesterOption = {
    value: FULL_YEAR_SEMESTER_VALUE,
    labelAr: FULL_YEAR_OPTION_LABEL_AR,
    labelEn: FULL_YEAR_OPTION_LABEL_EN,
  };

  if (!Array.isArray(publishedPeriods) || publishedPeriods.length === 0) {
    return [term1Option];
  }

  const term2Published = publishedPeriods.some(
    (p) =>
      p.semester === 'الفصل الدراسي الثاني' &&
      (!academicYear || p.academicYear === academicYear) &&
      (!grade || grade === 'all' || p.grade === grade)
  );

  return term2Published ? [term1Option, combinedOption] : [term1Option];
}

export function clampScore(value: unknown, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

export function defaultAssessmentBreakdown(
  currentCoursework = 0,
  mode: AssessmentCalcMode = 'monthly_avg'
): MonthlyAssessmentBreakdown {
  const cw = clampScore(currentCoursework, 0, MAX_ASSESSMENT_SCORE);
  if (mode === 'exams_hw_att') {
    const hw = Math.min(MAX_HOMEWORK_SCORE, Math.round(cw * 0.25));
    const att = Math.min(MAX_ATTENDANCE_SCORE, Math.round(cw * 0.25));
    const examPart = Math.max(0, cw - hw - att); // out of 10
    const examOutOf20 = clampScore(examPart * 2, 0, MAX_ASSESSMENT_SCORE);
    return {
      mode: 'exams_hw_att',
      month1: examOutOf20,
      month2: examOutOf20,
      month3: examOutOf20,
      homework: hw,
      attendance: att,
    };
  }
  return {
    mode,
    month1: cw,
    month2: cw,
    month3: cw,
    homework: 0,
    attendance: 0,
  };
}

/**
 * Calculates the net Continuous Assessment score out of 20 marks:
 * - monthly_avg: (month1 + month2 + month3) / 3 (each 0-20), rounding .5 and above up
 * - exams_hw_att: ((month1 + month2 + month3) / 3 scaled from 20 to 10) + homework (0-5) + attendance (0-5), rounding .5 and above up
 * - manual: uses direct net assessment (0-20)
 */
export function calculateNetAssessment(
  breakdown: Partial<MonthlyAssessmentBreakdown> | undefined,
  manualFallback = 0
): number {
  if (!breakdown || breakdown.mode === 'manual') {
    return Math.round(clampScore(manualFallback, 0, MAX_ASSESSMENT_SCORE));
  }

  const m1 = clampScore(breakdown.month1, 0, MAX_ASSESSMENT_SCORE);
  const m2 = clampScore(breakdown.month2, 0, MAX_ASSESSMENT_SCORE);
  const m3 = clampScore(breakdown.month3, 0, MAX_ASSESSMENT_SCORE);
  const monthlyAvg20 = (m1 + m2 + m3) / 3;

  if (breakdown.mode === 'exams_hw_att') {
    const examScaled10 = monthlyAvg20 * 0.5;
    const hw = clampScore(breakdown.homework ?? 0, 0, MAX_HOMEWORK_SCORE);
    const att = clampScore(breakdown.attendance ?? 0, 0, MAX_ATTENDANCE_SCORE);
    return clampScore(Math.round(examScaled10 + hw + att), 0, MAX_ASSESSMENT_SCORE);
  }

  return clampScore(Math.round(monthlyAvg20), 0, MAX_ASSESSMENT_SCORE);
}

export function validateAssessmentBreakdown(
  breakdown: Partial<MonthlyAssessmentBreakdown>
): { valid: boolean; error?: string } {
  const mode = breakdown.mode;
  if (mode !== 'manual' && mode !== 'exams_hw_att' && mode !== 'monthly_avg') {
    return { valid: false, error: 'نمط حساب المحصلة غير صالح.' };
  }
  if (mode === 'manual') {
    return { valid: true };
  }
  for (const [label, val] of [
    ['الشهر الأول', breakdown.month1],
    ['الشهر الثاني', breakdown.month2],
    ['الشهر الثالث', breakdown.month3],
  ] as const) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > MAX_ASSESSMENT_SCORE) {
      return { valid: false, error: `درجة ${label} يجب أن تكون بين 0 و ${MAX_ASSESSMENT_SCORE}.` };
    }
  }
  if (mode === 'exams_hw_att') {
    const hw = Number(breakdown.homework ?? 0);
    const att = Number(breakdown.attendance ?? 0);
    if (!Number.isFinite(hw) || hw < 0 || hw > MAX_HOMEWORK_SCORE) {
      return { valid: false, error: `درجة الواجبات يجب أن تكون بين 0 و ${MAX_HOMEWORK_SCORE}.` };
    }
    if (!Number.isFinite(att) || att < 0 || att > MAX_ATTENDANCE_SCORE) {
      return { valid: false, error: `درجة الحضور والمشاركة يجب أن تكون بين 0 و ${MAX_ATTENDANCE_SCORE}.` };
    }
  }
  return { valid: true };
}

export function validateManualAssessmentScore(value: unknown): {
  valid: boolean;
  score: number;
  error?: string;
} {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > MAX_ASSESSMENT_SCORE) {
    return {
      valid: false,
      score: 0,
      error: `درجة المحصلة يجب أن تكون بين 0 و ${MAX_ASSESSMENT_SCORE}.`,
    };
  }
  return { valid: true, score: Math.round(num * 100) / 100 };
}

export function validateFinalExamScore(value: unknown): {
  valid: boolean;
  score: number;
  error?: string;
} {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > MAX_EXAM_SCORE) {
    return {
      valid: false,
      score: 0,
      error: `درجة الاختبار النهائي يجب أن تكون بين 0 و ${MAX_EXAM_SCORE}.`,
    };
  }
  return { valid: true, score: Math.round(num * 100) / 100 };
}

export function getSubjectRatingAr(score: number, maxScore: number, passed: boolean): string {
  if (!passed) return 'راسب';
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  return getAppreciation(pct, false);
}

export function getSubjectRatingEn(score: number, maxScore: number, passed: boolean): string {
  if (!passed) return 'Fail';
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  return getAppreciationEn(pct, false);
}

export function getAnnualResultStatusAr(overallPassed: boolean): string {
  return overallPassed ? 'ناجح ومنقول للصف التالي' : 'مكمل - دور ثانٍ';
}

export function getAnnualResultStatusEn(overallPassed: boolean): string {
  return overallPassed ? 'Passed & Promoted' : 'Supplementary - Second Attempt';
}

export function computeCertificateSummary(
  subjects: EvaluatedSubject[],
  semester: string | undefined,
  termPassThreshold = 25
) {
  const isTerm1 = semester === 'الفصل الدراسي الأول';
  const isTerm2 = semester === 'الفصل الدراسي الثاني';
  const isSingleSemester = isTerm1 || isTerm2;

  let totalScore = 0;
  let maxScore = 0;
  let failedSubjectsCount = 0;

  if (isTerm1) {
    totalScore = subjects.reduce((sum, s) => sum + s.term1Total, 0);
    maxScore = subjects.length * (MAX_ASSESSMENT_SCORE + MAX_EXAM_SCORE);
    failedSubjectsCount = subjects.filter((s) => !s.term1Passed && s.term1Total < termPassThreshold).length;
  } else if (isTerm2) {
    totalScore = subjects.reduce((sum, s) => sum + s.term2Total, 0);
    maxScore = subjects.length * (MAX_ASSESSMENT_SCORE + MAX_EXAM_SCORE);
    failedSubjectsCount = subjects.filter((s) => !s.term2Passed && s.term2Total < termPassThreshold).length;
  } else {
    totalScore = subjects.reduce((sum, s) => sum + s.yearTotal, 0);
    maxScore = subjects.length * (MAX_ASSESSMENT_SCORE + MAX_EXAM_SCORE) * 2;
    failedSubjectsCount = subjects.filter((s) => !s.passed).length;
  }

  const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(1)) : 0;
  const hasFailed = failedSubjectsCount > 0;
  const overallPassed = !hasFailed && percentage >= 50;
  const appreciationAr = getAppreciation(percentage, hasFailed);
  const appreciationEn = getAppreciationEn(percentage, hasFailed);

  return {
    isTerm1,
    isTerm2,
    isSingleSemester,
    totalScore,
    maxScore,
    percentage,
    failedSubjectsCount,
    hasFailed,
    overallPassed,
    appreciationAr,
    appreciationEn,
    annualStatusAr: getAnnualResultStatusAr(overallPassed),
    annualStatusEn: getAnnualResultStatusEn(overallPassed),
  };
}

export function normalizeTeacherPairs(
  scope?: TeacherScopeAssignment
): TeacherGradeSubjectPair[] {
  if (!scope) return [];
  if (Array.isArray(scope.assignments) && scope.assignments.length > 0) {
    const seen = new Set<string>();
    const out: TeacherGradeSubjectPair[] = [];
    for (const pair of scope.assignments) {
      const grade = String(pair.grade || '').trim();
      const subjectId = String(pair.subjectId || '').trim();
      if (!grade || !subjectId) continue;
      const key = `${grade}|||${subjectId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ grade, subjectId });
    }
    return out;
  }
  // Backward compatibility: derive cartesian product only when legacy flat arrays exist
  if (scope.allowedGrades.length > 0 && scope.allowedSubjects.length > 0) {
    const out: TeacherGradeSubjectPair[] = [];
    for (const grade of scope.allowedGrades) {
      for (const subjectId of scope.allowedSubjects) {
        out.push({ grade, subjectId });
      }
    }
    return out;
  }
  return [];
}

export function isTeacherAssignedPair(
  scope: TeacherScopeAssignment | undefined,
  grade: string,
  subjectId: string
): boolean {
  if (!scope) return false;
  const pairs = normalizeTeacherPairs(scope);
  if (pairs.length > 0) {
    return pairs.some((p) => p.grade === grade && p.subjectId === subjectId);
  }
  // If no grade restriction is configured but subject list exists, check subject
  if (scope.allowedGrades.length === 0 && scope.allowedSubjects.length > 0) {
    return scope.allowedSubjects.includes(subjectId);
  }
  if (scope.allowedSubjects.length === 0 && scope.allowedGrades.length > 0) {
    return scope.allowedGrades.includes(grade);
  }
  return false;
}

export function getTeacherAssignedGrades(
  scope: TeacherScopeAssignment | undefined,
  fallbackGrades: string[] = []
): string[] {
  if (!scope) return fallbackGrades;
  const pairs = normalizeTeacherPairs(scope);
  if (pairs.length > 0) {
    return Array.from(new Set(pairs.map((p) => p.grade)));
  }
  if (scope.allowedGrades.length > 0) {
    return [...scope.allowedGrades];
  }
  return fallbackGrades;
}

export function getTeacherAssignedSubjectsForGrade(
  scope: TeacherScopeAssignment | undefined,
  grade: string,
  catalog: SubjectCatalogItem[]
): SubjectCatalogItem[] {
  if (!scope) return catalog;
  const pairs = normalizeTeacherPairs(scope);
  if (pairs.length > 0) {
    const allowedIds = new Set(
      pairs.filter((p) => !grade || p.grade === grade).map((p) => p.subjectId)
    );
    return catalog.filter((item) => allowedIds.has(item.id));
  }
  if (scope.allowedSubjects.length > 0) {
    return catalog.filter((item) => scope.allowedSubjects.includes(item.id));
  }
  return catalog;
}

export function getTeacherAllowedSubjectIdsForGrade(
  scope: TeacherScopeAssignment | undefined,
  grade: string
): Set<string> | null {
  if (!scope) return null;
  const pairs = normalizeTeacherPairs(scope);
  if (pairs.length > 0) {
    return new Set(pairs.filter((p) => p.grade === grade).map((p) => p.subjectId));
  }
  if (scope.allowedSubjects.length > 0) {
    return new Set(scope.allowedSubjects);
  }
  return null;
}
