import type {
  EvaluatedSubject,
  GradeLeaderboardGroup,
  LeaderboardEntry,
  PlatformSettings,
  School,
  SchoolSettings,
  StudentEvaluation,
  StudentRecord,
  SubjectGrade,
} from '../types.ts';

const ARABIC_ORDINALS = [
  'الأول',
  'الثاني',
  'الثالث',
  'الرابع',
  'الخامس',
  'السادس',
  'السابع',
  'الثامن',
  'التاسع',
  'العاشر',
];

const ENGLISH_ORDINALS = [
  '1st',
  '2nd',
  '3rd',
  '4th',
  '5th',
  '6th',
  '7th',
  '8th',
  '9th',
  '10th',
];

export function getArabicOrdinal(rank: number): string {
  if (rank >= 1 && rank <= ARABIC_ORDINALS.length) {
    return ARABIC_ORDINALS[rank - 1];
  }
  return `المركز ${rank}`;
}

export function getEnglishOrdinal(rank: number): string {
  if (rank >= 1 && rank <= ENGLISH_ORDINALS.length) {
    return ENGLISH_ORDINALS[rank - 1];
  }
  return `Rank #${rank}`;
}

/**
 * Yemeni Ministry of Education standard grading scale:
 * - ممتاز / Excellent: 90–100%
 * - جيد جداً / Very Good: 80–89%
 * - جيد / Good: 70–79%
 * - مقبول / Pass: 50–69%
 * - راسب / Fail: < 50% (or any failed subject)
 */
export function getAppreciation(percentage: number, hasFailedSubject: boolean): string {
  if (hasFailedSubject) return 'راسب';
  if (percentage >= 90) return 'ممتاز';
  if (percentage >= 80) return 'جيد جداً';
  if (percentage >= 70) return 'جيد';
  if (percentage >= 50) return 'مقبول';
  return 'راسب';
}

export function getAppreciationEn(percentage: number, hasFailedSubject: boolean): string {
  if (hasFailedSubject) return 'Fail';
  if (percentage >= 90) return 'Excellent';
  if (percentage >= 80) return 'Very Good';
  if (percentage >= 70) return 'Good';
  if (percentage >= 50) return 'Pass';
  return 'Fail';
}

export function evaluateSubject(
  subj: SubjectGrade,
  termPassThreshold = 25
): EvaluatedSubject {
  const term1Total = subj.term1Coursework + subj.term1Exam;
  const term2Total = subj.term2Coursework + subj.term2Exam;
  const yearTotal = term1Total + term2Total;
  const term1Passed = term1Total >= termPassThreshold;
  const term2Passed = term2Total >= termPassThreshold;
  const passed = term1Passed && term2Passed;

  let failReason: string | null = null;
  if (!term1Passed && !term2Passed) {
    failReason = `أقل من ${termPassThreshold} في الفصلين`;
  } else if (!term1Passed) {
    failReason = `أقل من ${termPassThreshold} في الفصل الأول`;
  } else if (!term2Passed) {
    failReason = `أقل من ${termPassThreshold} في الفصل الثاني`;
  }

  return {
    ...subj,
    term1Total,
    term2Total,
    yearTotal,
    term1Passed,
    term2Passed,
    passed,
    failReason,
  };
}

export function computeRawTotals(
  student: StudentRecord,
  settings: Pick<
    PlatformSettings,
    'maxCourseworkPerTerm' | 'maxExamPerTerm' | 'termPassThreshold'
  >,
  semester?: string
) {
  const evaluatedSubjects = student.subjects.map((s) =>
    evaluateSubject(s, settings.termPassThreshold)
  );
  const maxPerTerm = settings.maxCourseworkPerTerm + settings.maxExamPerTerm;

  let totalScore = 0;
  let maxScore = 0;
  let failedSubjectsCount = 0;

  if (semester === 'الفصل الدراسي الأول') {
    totalScore = evaluatedSubjects.reduce((acc, s) => acc + s.term1Total, 0);
    maxScore = student.subjects.length * maxPerTerm;
    failedSubjectsCount = evaluatedSubjects.filter((s) => !s.term1Passed).length;
  } else if (semester === 'الفصل الدراسي الثاني') {
    totalScore = evaluatedSubjects.reduce((acc, s) => acc + s.term2Total, 0);
    maxScore = student.subjects.length * maxPerTerm;
    failedSubjectsCount = evaluatedSubjects.filter((s) => !s.term2Passed).length;
  } else {
    totalScore = evaluatedSubjects.reduce((acc, s) => acc + s.yearTotal, 0);
    maxScore = student.subjects.length * maxPerTerm * 2;
    failedSubjectsCount = evaluatedSubjects.filter((s) => !s.passed).length;
  }

  const percentage = maxScore > 0 ? Number(((totalScore / maxScore) * 100).toFixed(1)) : 0;
  const hasFailedSubject = failedSubjectsCount > 0;
  const overallPassed = !hasFailedSubject && percentage >= 50;
  const appreciation = getAppreciation(percentage, hasFailedSubject);

  return {
    evaluatedSubjects,
    totalScore,
    maxScore,
    percentage,
    failedSubjectsCount,
    hasFailedSubject,
    overallPassed,
    appreciation,
  };
}

export function evaluateStudentWithRank(
  target: StudentRecord,
  cohortStudents: StudentRecord[],
  settings: PlatformSettings
): StudentEvaluation {
  const base = computeRawTotals(target, settings);

  // Rank eligible (passing) students within the same school, grade, and academic year
  const peers = cohortStudents
    .filter(
      (s) =>
        s.schoolName === target.schoolName &&
        s.grade === target.grade &&
        s.academicYear === target.academicYear
    )
    .map((s) => ({
      seatNumber: s.seatNumber,
      totals: computeRawTotals(s, settings),
    }))
    .filter((item) => item.totals.overallPassed)
    .sort((a, b) => b.totals.totalScore - a.totals.totalScore);

  const index = peers.findIndex((p) => p.seatNumber === target.seatNumber);
  const honorLimit = Math.max(1, Math.min(10, settings.honorRollTopCount || 10));

  let topRank: number | null = null;
  let rankLabel = 'خارج قائمة العشرة الأوائل';

  if (base.hasFailedSubject || !base.overallPassed) {
    rankLabel = 'غير مؤهل للترتيب (يوجد رسوب)';
  } else if (index !== -1 && index + 1 <= honorLimit) {
    topRank = index + 1;
    rankLabel = `${getArabicOrdinal(topRank)} (${topRank} من ${honorLimit})`;
  }

  return {
    totalScore: base.totalScore,
    maxScore: base.maxScore,
    percentage: base.percentage,
    appreciation: base.appreciation,
    hasFailedSubject: base.hasFailedSubject,
    overallPassed: base.overallPassed,
    failedSubjectsCount: base.failedSubjectsCount,
    topRank,
    rankLabel,
    subjects: base.evaluatedSubjects,
  };
}

export function buildGradeLeaderboards(
  allStudents: StudentRecord[],
  schools: School[],
  settings: PlatformSettings,
  academicYear: string,
  schoolFilter?: string,
  gradeFilter?: string,
  semesterFilter?: string,
  schoolSettingsMap?: Record<string, SchoolSettings>
): GradeLeaderboardGroup[] {
  const publishedSchools = new Set(
    schools
      .filter((s) => {
        if (s.status !== 'active' || !s.resultsPublished) return false;
        if (schoolSettingsMap && schoolSettingsMap[s.name]?.showSchoolHonorRoll === false) {
          return false;
        }
        return true;
      })
      .map((s) => s.name)
  );

  const eligible = allStudents.filter((s) => {
    if (s.academicYear !== academicYear) return false;
    if (!publishedSchools.has(s.schoolName)) return false;
    if (schoolFilter && s.schoolName !== schoolFilter) return false;
    if (gradeFilter && gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
    return true;
  });

  const gradeOrder = [
    'الثالث الثانوي — علمي',
    'الثالث الثانوي — أدبي',
    'الثاني الثانوي — علمي',
    'الثاني الثانوي — أدبي',
    'الأول الثانوي',
    'الصف التاسع الأساسي',
    'الصف الثامن الأساسي',
    'الصف السابع الأساسي',
    'الصف السادس الأساسي',
    'الصف الخامس الأساسي',
    'الصف الرابع الأساسي',
    'الصف الثالث الأساسي',
    'الصف الثاني الأساسي',
    'الصف الأول الأساسي',
  ];

  const gradesFound = Array.from(new Set(eligible.map((s) => s.grade)));
  gradesFound.sort((a, b) => {
    const ia = gradeOrder.indexOf(a);
    const ib = gradeOrder.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b, 'ar');
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  const limit = Math.max(1, Math.min(10, settings.homeLeaderboardLimit || 5));

  return gradesFound
    .map((grade) => {
      const passingInGrade = eligible
        .filter((s) => s.grade === grade)
        .map((s) => ({
          student: s,
          totals: computeRawTotals(s, settings, semesterFilter),
        }))
        .filter((item) => item.totals.overallPassed)
        .sort((a, b) => b.totals.totalScore - a.totals.totalScore)
        .slice(0, limit);

      const entries: LeaderboardEntry[] = passingInGrade.map((item, idx) => ({
        rank: idx + 1,
        rankLabel: getArabicOrdinal(idx + 1),
        seatNumber: item.student.seatNumber,
        name: item.student.name,
        schoolName: item.student.schoolName,
        grade: item.student.grade,
        academicYear: item.student.academicYear,
        totalScore: item.totals.totalScore,
        maxScore: item.totals.maxScore,
        percentage: item.totals.percentage,
        appreciation: item.totals.appreciation,
      }));

      return {
        grade,
        academicYear,
        students: entries,
      };
    })
    .filter((group) => group.students.length > 0);
}
