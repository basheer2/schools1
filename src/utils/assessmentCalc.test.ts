import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateNetAssessment,
  computeCertificateSummary,
  getAnnualResultStatusAr,
  getAvailableSemestersForLookup,
  getSubjectRatingAr,
  getTeacherAssignedGrades,
  getTeacherAssignedSubjectsForGrade,
  isTeacherAssignedPair,
  validateAssessmentBreakdown,
  validateFinalExamScore,
  validateManualAssessmentScore,
} from './assessmentCalc.ts';
import type { EvaluatedSubject, TeacherScopeAssignment } from '../types.ts';

describe('Yemeni 3-Month Continuous Assessment Calculations', () => {
  it('calculates monthly_avg mode rounding .5 and above up', () => {
    // (15 + 16 + 16) / 3 = 15.666... -> 16
    assert.equal(
      calculateNetAssessment({ mode: 'monthly_avg', month1: 15, month2: 16, month3: 16 }),
      16
    );
    // (14 + 14 + 15) / 3 = 14.333... -> 14
    assert.equal(
      calculateNetAssessment({ mode: 'monthly_avg', month1: 14, month2: 14, month3: 15 }),
      14
    );
    // (15 + 15 + 15) / 3 = 15
    assert.equal(
      calculateNetAssessment({ mode: 'monthly_avg', month1: 15, month2: 15, month3: 15 }),
      15
    );
    // Exact .5 edge check: (10 + 11 + 10.5) / 3 = 10.5 -> 11
    assert.equal(
      calculateNetAssessment({ mode: 'monthly_avg', month1: 10, month2: 11, month3: 10.5 }),
      11
    );
  });

  it('calculates exams_hw_att weighted mode accurately (exam avg scaled to 10 + hw 5 + att 5)', () => {
    // Monthly exams avg = (18 + 16 + 14)/3 = 16 -> scaled to 10 = 8; + hw 4 + att 5 = 17
    assert.equal(
      calculateNetAssessment({
        mode: 'exams_hw_att',
        month1: 18,
        month2: 16,
        month3: 14,
        homework: 4,
        attendance: 5,
      }),
      17
    );
    // .5 rounding check: (15+15+15)/3 = 15 -> 7.5 + 3 + 4 = 14.5 -> 15
    assert.equal(
      calculateNetAssessment({
        mode: 'exams_hw_att',
        month1: 15,
        month2: 15,
        month3: 15,
        homework: 3,
        attendance: 4,
      }),
      15
    );
    // Full marks = 20
    assert.equal(
      calculateNetAssessment({
        mode: 'exams_hw_att',
        month1: 20,
        month2: 20,
        month3: 20,
        homework: 5,
        attendance: 5,
      }),
      20
    );
  });

  it('validates manual assessment (0-20) and final exam (0-30) bounds strictly', () => {
    assert.equal(validateManualAssessmentScore(20).valid, true);
    assert.equal(validateManualAssessmentScore(0).valid, true);
    assert.equal(validateManualAssessmentScore(21).valid, false);
    assert.equal(validateManualAssessmentScore(-1).valid, false);

    assert.equal(validateFinalExamScore(30).valid, true);
    assert.equal(validateFinalExamScore(31).valid, false);
    assert.equal(validateFinalExamScore(-2).valid, false);

    assert.equal(
      validateAssessmentBreakdown({
        mode: 'exams_hw_att',
        month1: 18,
        month2: 17,
        month3: 16,
        homework: 6, // invalid (>5)
        attendance: 4,
      }).valid,
      false
    );
    assert.equal(
      validateAssessmentBreakdown({
        mode: 'monthly_avg',
        month1: 22, // invalid (>20)
        month2: 15,
        month3: 15,
      }).valid,
      false
    );
  });
});

describe('Teacher Grade-Subject Pair Assignment Scoping', () => {
  const catalog = [
    { id: 'math', name: 'الرياضيات' },
    { id: 'physics', name: 'الفيزياء' },
    { id: 'arabic', name: 'اللغة العربية' },
  ];

  const scopedTeacher: TeacherScopeAssignment = {
    allowedSubjects: ['math', 'physics'],
    allowedGrades: ['الصف السابع الأساسي', 'الثالث الثانوي — علمي'],
    allowedSections: ['أ'],
    assignments: [
      { grade: 'الصف السابع الأساسي', subjectId: 'math' },
      { grade: 'الثالث الثانوي — علمي', subjectId: 'physics' },
    ],
    canEditAssessment: true,
  };

  it('allows only assigned exact (grade, subject) pairs', () => {
    assert.equal(isTeacherAssignedPair(scopedTeacher, 'الصف السابع الأساسي', 'math'), true);
    assert.equal(isTeacherAssignedPair(scopedTeacher, 'الثالث الثانوي — علمي', 'physics'), true);
    // Cross-product pairs must be DENIED!
    assert.equal(isTeacherAssignedPair(scopedTeacher, 'الصف السابع الأساسي', 'physics'), false);
    assert.equal(isTeacherAssignedPair(scopedTeacher, 'الثالث الثانوي — علمي', 'math'), false);
    assert.equal(isTeacherAssignedPair(scopedTeacher, 'الصف السابع الأساسي', 'arabic'), false);
  });

  it('filters teacher grades and subjects strictly per grade', () => {
    assert.deepEqual(getTeacherAssignedGrades(scopedTeacher), [
      'الصف السابع الأساسي',
      'الثالث الثانوي — علمي',
    ]);
    assert.deepEqual(
      getTeacherAssignedSubjectsForGrade(scopedTeacher, 'الصف السابع الأساسي', catalog).map(
        (s) => s.id
      ),
      ['math']
    );
    assert.deepEqual(
      getTeacherAssignedSubjectsForGrade(scopedTeacher, 'الثالث الثانوي — علمي', catalog).map(
        (s) => s.id
      ),
      ['physics']
    );
  });
});

describe('Certificate Summaries & Yemeni Ratings', () => {
  const subjects: EvaluatedSubject[] = [
    {
      id: 'math',
      name: 'الرياضيات',
      term1Coursework: 18,
      term1Exam: 27,
      term2Coursework: 19,
      term2Exam: 26,
      term1Total: 45,
      term2Total: 45,
      yearTotal: 90,
      term1Passed: true,
      term2Passed: true,
      passed: true,
      failReason: null,
    },
    {
      id: 'arabic',
      name: 'اللغة العربية',
      term1Coursework: 15,
      term1Exam: 20,
      term2Coursework: 12,
      term2Exam: 10,
      term1Total: 35,
      term2Total: 22,
      yearTotal: 57,
      term1Passed: true,
      term2Passed: false,
      passed: false,
      failReason: 'أقل من 25 في الفصل الثاني',
    },
  ];

  it('computes single-semester summary accurately independently of annual result', () => {
    const t1 = computeCertificateSummary(subjects, 'الفصل الدراسي الأول', 25);
    assert.equal(t1.isSingleSemester, true);
    assert.equal(t1.totalScore, 80);
    assert.equal(t1.maxScore, 100);
    assert.equal(t1.overallPassed, true);
    assert.equal(t1.appreciationAr, 'جيد جداً');

    const t2 = computeCertificateSummary(subjects, 'الفصل الدراسي الثاني', 25);
    assert.equal(t2.isSingleSemester, true);
    assert.equal(t2.totalScore, 67);
    assert.equal(t2.overallPassed, false);
    assert.equal(t2.appreciationAr, 'راسب');
  });

  it('computes full annual summary with correct Yemeni promotion status', () => {
    const annual = computeCertificateSummary(subjects, 'all', 25);
    assert.equal(annual.isSingleSemester, false);
    assert.equal(annual.totalScore, 147);
    assert.equal(annual.maxScore, 200);
    assert.equal(annual.overallPassed, false);
    assert.equal(annual.annualStatusAr, 'مكمل - دور ثانٍ');

    assert.equal(getAnnualResultStatusAr(true), 'ناجح ومنقول للصف التالي');
    assert.equal(getSubjectRatingAr(46, 50, true), 'ممتاز');
    assert.equal(getSubjectRatingAr(40, 50, true), 'جيد جداً');
    assert.equal(getSubjectRatingAr(35, 50, true), 'جيد');
    assert.equal(getSubjectRatingAr(25, 50, true), 'مقبول');
    assert.equal(getSubjectRatingAr(24, 50, false), 'راسب');
  });

  it('dynamically shows only Semester 1 until Semester 2 results are published', () => {
    const onlyTerm1Periods = [
      {
        academicYear: '2025 - 2026',
        grade: 'الثالث الثانوي — علمي',
        semester: 'الفصل الدراسي الأول',
      },
    ];
    const unpublishedOpts = getAvailableSemestersForLookup(
      onlyTerm1Periods,
      '2025 - 2026',
      'الثالث الثانوي — علمي'
    );
    assert.deepEqual(
      unpublishedOpts.map((o) => o.value),
      ['الفصل الدراسي الأول']
    );

    const bothPublishedPeriods = [
      ...onlyTerm1Periods,
      {
        academicYear: '2025 - 2026',
        grade: 'الثالث الثانوي — علمي',
        semester: 'الفصل الدراسي الثاني',
      },
    ];
    const publishedOpts = getAvailableSemestersForLookup(
      bothPublishedPeriods,
      '2025 - 2026',
      'الثالث الثانوي — علمي'
    );
    assert.deepEqual(
      publishedOpts.map((o) => o.value),
      ['الفصل الدراسي الأول', 'all']
    );
    assert.equal(
      publishedOpts[1].labelAr,
      'النتيجة النهائية (الفصل الدراسي الأول + الثاني)'
    );

    // Different grade without Term 2 published still shows only Term 1
    const otherGradeOpts = getAvailableSemestersForLookup(
      bothPublishedPeriods,
      '2025 - 2026',
      'الأول الثانوي'
    );
    assert.deepEqual(
      otherGradeOpts.map((o) => o.value),
      ['الفصل الدراسي الأول']
    );
  });
});
