import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { StudentRecord, SubjectCatalogItem } from '../types.ts';
import {
  buildCsvContentFromMatrix,
  buildGradeTemplateSheetData,
  computeLiveStudentRowMetrics,
  normalizeNumericInput,
  validateImportedGradeRows,
  validateSingleScoreInput,
} from './gradeImportExport.ts';

const GRADING_RULES = {
  maxCourseworkPerTerm: 20,
  maxExamPerTerm: 30,
  termPassThreshold: 25,
};

const SUBJECTS: SubjectCatalogItem[] = [
  { id: 'math', name: 'الرياضيات' },
  { id: 'physics', name: 'الفيزياء' },
];

const STUDENTS: StudentRecord[] = [
  {
    seatNumber: '1001',
    academicId: 'A-1',
    name: 'أحمد علي',
    schoolName: 'مدرسة النجاح',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    academicYear: '2025 - 2026',
    subjects: [
      { id: 'math', name: 'الرياضيات', term1Coursework: 18, term1Exam: 27, term2Coursework: 19, term2Exam: 28 },
      { id: 'physics', name: 'الفيزياء', term1Coursework: 15, term1Exam: 25, term2Coursework: 16, term2Exam: 24 },
    ],
  } as StudentRecord,
  {
    seatNumber: '1002',
    academicId: 'A-2',
    name: 'فاطمة محمد',
    schoolName: 'مدرسة النجاح',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    academicYear: '2025 - 2026',
    subjects: [
      { id: 'math', name: 'الرياضيات', term1Coursework: 10, term1Exam: 10, term2Coursework: 12, term2Exam: 15 },
      { id: 'physics', name: 'الفيزياء', term1Coursework: 0, term1Exam: 0, term2Coursework: 0, term2Exam: 0, term1Absent: true },
    ],
  } as StudentRecord,
];

describe('gradeImportExport helpers', () => {
  it('normalizes Arabic-Indic digits and validates single score inputs accurately', () => {
    assert.equal(normalizeNumericInput('١٨٫٥'), '18.5');
    assert.equal(normalizeNumericInput('١٨،٥'), '18.5');
    assert.equal(normalizeNumericInput('٢٠'), '20');

    const valid = validateSingleScoreInput('١٩', 20);
    assert.equal(valid.valid, true);
    assert.equal(valid.numericValue, 19);

    const absent = validateSingleScoreInput('غائب', 20);
    assert.equal(absent.valid, true);
    assert.equal(absent.isAbsent, true);
    assert.equal(absent.numericValue, 0);

    const exceeds = validateSingleScoreInput('25', 20);
    assert.equal(exceeds.valid, false);
    assert.match(exceeds.error || '', /20/);

    const negative = validateSingleScoreInput('-3', 20);
    assert.equal(negative.valid, false);

    const alpha = validateSingleScoreInput('abc', 20);
    assert.equal(alpha.valid, false);
  });

  it('builds blank Excel/CSV template pre-filled with seat numbers, names, and subject columns', () => {
    const { headers, rows } = buildGradeTemplateSheetData({
      students: STUDENTS,
      subjects: SUBJECTS,
      semester: 'الفصل الدراسي الأول',
      gradingRules: GRADING_RULES,
      mode: 'all',
      includeExistingScores: false,
    });

    assert.deepEqual(headers, [
      'رقم الجلوس',
      'اسم الطالب',
      'الشعبة',
      'الرياضيات - محصلة (20)',
      'الرياضيات - اختبار (30)',
      'الفيزياء - محصلة (20)',
      'الفيزياء - اختبار (30)',
    ]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0][0], '1001');
    assert.equal(rows[0][1], 'أحمد علي');
    assert.equal(rows[0][3], '');

    const csv = buildCsvContentFromMatrix(headers, rows);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('1001'));
  });

  it('validates imported rows: detects valid updates, absent marks, out-of-range scores, unmatched seats, and missing values', () => {
    const rawRows = [
      {
        'رقم الجلوس': '1001',
        'اسم الطالب': 'أحمد علي',
        'الرياضيات - محصلة (20)': '20',
        'الرياضيات - اختبار (30)': '29',
        'الفيزياء - محصلة (20)': 'غائب',
        'الفيزياء - اختبار (30)': 'غائب',
      },
      {
        'رقم الجلوس': '1002',
        'اسم الطالب': 'فاطمة محمد',
        'الرياضيات - محصلة (20)': '25', // exceeds max 20 -> ERROR
        'الرياضيات - اختبار (30)': '', // empty -> WARNING
        'الفيزياء - محصلة (20)': '15',
        'الفيزياء - اختبار (30)': '20',
      },
      {
        'رقم الجلوس': '9999', // unmatched -> ERROR
        'اسم الطالب': 'طالب غير مسجل',
        'الرياضيات - محصلة (20)': '15',
        'الرياضيات - اختبار (30)': '25',
      },
    ];

    const res = validateImportedGradeRows({
      rawRows,
      students: STUDENTS,
      subjects: SUBJECTS,
      gradingRules: GRADING_RULES,
    });

    assert.equal(res.summary.totalRows, 3);
    assert.equal(res.summary.validRows, 1);
    assert.equal(res.summary.errorRows, 2);
    assert.equal(res.summary.outOfRangeErrors, 1);
    assert.equal(res.summary.unmatchedSeatErrors, 1);
    assert.equal(res.summary.missingValueWarnings, 1);
    assert.ok(res.summary.absentCount >= 1);

    const mathUpdate1001 = res.validUpdates.find(
      (u) => u.seatNumber === '1001' && u.subjectId === 'math'
    );
    assert.deepEqual(mathUpdate1001, {
      seatNumber: '1001',
      subjectId: 'math',
      coursework: 20,
      exam: 29,
      absent: false,
    });

    const physUpdate1001 = res.validUpdates.find(
      (u) => u.seatNumber === '1001' && u.subjectId === 'physics'
    );
    assert.equal(physUpdate1001?.absent, true);
    assert.equal(physUpdate1001?.coursework, 0);
    assert.equal(physUpdate1001?.exam, 0);
  });

  it('computes live student row metrics using Yemeni Ministry grading scale', () => {
    const excellentMetrics = computeLiveStudentRowMetrics(
      STUDENTS[0].subjects,
      'الفصل الدراسي الأول',
      GRADING_RULES
    );
    assert.equal(excellentMetrics.total, 85); // 45 + 40
    assert.equal(excellentMetrics.max, 100);
    assert.equal(excellentMetrics.percentage, 85);
    assert.equal(excellentMetrics.passed, true);
    assert.equal(excellentMetrics.appreciationAr, 'جيد جداً');
    assert.equal(excellentMetrics.appreciationEn, 'Very Good');

    const failMetrics = computeLiveStudentRowMetrics(
      STUDENTS[1].subjects,
      'الفصل الدراسي الأول',
      GRADING_RULES
    );
    assert.equal(failMetrics.passed, false);
    assert.equal(failMetrics.hasFailedSubject, true);
    assert.equal(failMetrics.failedSubjectsCount, 2);
    assert.equal(failMetrics.appreciationAr, 'راسب');
    assert.equal(failMetrics.appreciationEn, 'Fail');
  });
});
