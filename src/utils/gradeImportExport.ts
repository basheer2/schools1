import * as XLSX from 'xlsx';
import type {
  AcademicSemester,
  StudentRecord,
  SubjectCatalogItem,
  SubjectGrade,
} from '../types.ts';
import {
  evaluateSubject,
  getAppreciation,
  getAppreciationEn,
} from './grading.ts';

export interface GradingRulesConfig {
  maxCourseworkPerTerm: number;
  maxExamPerTerm: number;
  termPassThreshold: number;
}

export interface BulkGradeUpdatePayload {
  seatNumber: string;
  subjectId: string;
  coursework?: number;
  exam?: number;
  absent?: boolean;
}

export interface ImportCellIssue {
  seatNumber: string;
  studentName: string;
  subjectId: string;
  subjectName: string;
  field: 'coursework' | 'exam';
  rawValue: string;
  reason: string;
  severity: 'error' | 'warning';
}

export interface ImportRowPreview {
  rowNumber: number;
  seatNumber: string;
  studentName: string;
  classSection: string;
  matched: boolean;
  status: 'valid' | 'warning' | 'error';
  errors: string[];
  warnings: string[];
  updates: Array<{
    subjectId: string;
    subjectName: string;
    coursework?: number;
    exam?: number;
    absent?: boolean;
  }>;
}

export interface GradeImportValidationResult {
  validUpdates: BulkGradeUpdatePayload[];
  rowPreview: ImportRowPreview[];
  cellIssues: ImportCellIssue[];
  summary: {
    totalRows: number;
    validRows: number;
    warningRows: number;
    errorRows: number;
    validCellUpdates: number;
    outOfRangeErrors: number;
    unmatchedSeatErrors: number;
    missingValueWarnings: number;
    absentCount: number;
  };
}

export interface LiveScoreValidation {
  valid: boolean;
  isEmpty: boolean;
  isAbsent: boolean;
  numericValue: number;
  error?: string;
}

export interface LiveRowMetrics {
  total: number;
  max: number;
  percentage: number;
  hasFailedSubject: boolean;
  failedSubjectsCount: number;
  passed: boolean;
  appreciationAr: string;
  appreciationEn: string;
}

const ABSENT_TOKENS = new Set([
  'غائب',
  'غايب',
  'غ',
  'غائبة',
  'absent',
  'ab',
  'abs',
]);

const SEAT_HEADER_ALIASES = [
  'رقم الجلوس',
  'الجلوس',
  'seat number',
  'seatnumber',
  'seat',
  'seat_no',
  'seat no',
];

const NAME_HEADER_ALIASES = [
  'اسم الطالب',
  'الطالب',
  'الاسم',
  'student name',
  'name',
];

const SECTION_HEADER_ALIASES = [
  'الشعبة',
  'شعبة',
  'section',
  'class section',
];

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isAbsentToken(raw: unknown): boolean {
  if (raw === null || raw === undefined) return false;
  const normalized = String(raw).trim().toLowerCase();
  return ABSENT_TOKENS.has(normalized);
}

/**
 * Normalizes Arabic-Indic digits (٠-٩) and Extended Arabic-Indic digits (۰-۹)
 * to Western ASCII digits for reliable numeric parsing.
 */
export function normalizeNumericInput(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u066B،,]/g, '.')
    .trim();
}

export function validateSingleScoreInput(
  raw: string,
  maxAllowed: number,
  isEn = false
): LiveScoreValidation {
  const trimmed = String(raw ?? '').trim();
  if (trimmed === '') {
    return { valid: true, isEmpty: true, isAbsent: false, numericValue: 0 };
  }
  if (isAbsentToken(trimmed)) {
    return { valid: true, isEmpty: false, isAbsent: true, numericValue: 0 };
  }
  const normalized = normalizeNumericInput(trimmed);
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return {
      valid: false,
      isEmpty: false,
      isAbsent: false,
      numericValue: 0,
      error: isEn
        ? 'Enter a valid number or Absent'
        : 'أدخل رقماً صحيحاً أو كلمة غائب',
    };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) {
    return {
      valid: false,
      isEmpty: false,
      isAbsent: false,
      numericValue: 0,
      error: isEn ? 'Invalid numeric value' : 'قيمة رقمية غير صالحة',
    };
  }
  if (num < 0) {
    return {
      valid: false,
      isEmpty: false,
      isAbsent: false,
      numericValue: num,
      error: isEn ? 'Score cannot be negative' : 'لا يمكن إدخال درجة سالبة',
    };
  }
  if (num > maxAllowed) {
    return {
      valid: false,
      isEmpty: false,
      isAbsent: false,
      numericValue: num,
      error: isEn
        ? `Exceeds max mark (${maxAllowed})`
        : `تتجاوز الدرجة العظمى (${maxAllowed})`,
    };
  }
  return {
    valid: true,
    isEmpty: false,
    isAbsent: false,
    numericValue: Math.round(num * 100) / 100,
  };
}

export function getCourseworkFieldLabel(subjectName: string, maxCoursework: number): string {
  return `${subjectName} - محصلة (${maxCoursework})`;
}

export function getExamFieldLabel(subjectName: string, maxExam: number): string {
  return `${subjectName} - اختبار (${maxExam})`;
}

export function buildGradeTemplateSheetData(params: {
  students: StudentRecord[];
  subjects: SubjectCatalogItem[];
  semester: AcademicSemester;
  gradingRules: GradingRulesConfig;
  mode: 'all' | 'single';
  selectedSubjectId?: string;
  includeExistingScores?: boolean;
}): { headers: string[]; rows: Array<Array<string | number>> } {
  const {
    students,
    subjects,
    semester,
    gradingRules,
    mode,
    selectedSubjectId,
    includeExistingScores = false,
  } = params;

  const targetSubjects =
    mode === 'single' && selectedSubjectId
      ? subjects.filter((s) => s.id === selectedSubjectId)
      : subjects;

  const effectiveSubjects = targetSubjects.length > 0 ? targetSubjects : subjects.slice(0, 1);

  const headers: string[] = ['رقم الجلوس', 'اسم الطالب', 'الشعبة'];
  for (const subj of effectiveSubjects) {
    headers.push(getCourseworkFieldLabel(subj.name, gradingRules.maxCourseworkPerTerm));
    headers.push(getExamFieldLabel(subj.name, gradingRules.maxExamPerTerm));
  }

  const isTerm1 = semester === 'الفصل الدراسي الأول';

  const rows = students.map((st) => {
    const row: Array<string | number> = [st.seatNumber, st.name, st.classSection || ''];
    for (const cat of effectiveSubjects) {
      if (!includeExistingScores) {
        row.push('', '');
        continue;
      }
      const existing = st.subjects.find((s) => s.id === cat.id);
      if (!existing) {
        row.push('', '');
        continue;
      }
      const absent = isTerm1 ? existing.term1Absent : existing.term2Absent;
      if (absent) {
        row.push('غائب', 'غائب');
      } else {
        row.push(
          isTerm1 ? existing.term1Coursework : existing.term2Coursework,
          isTerm1 ? existing.term1Exam : existing.term2Exam
        );
      }
    }
    return row;
  });

  return { headers, rows };
}

export function buildCsvContentFromMatrix(
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const escapeCell = (v: string | number) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return `"${s}"`;
  };
  return '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
}

export function downloadGradeTemplateXlsx(params: {
  students: StudentRecord[];
  subjects: SubjectCatalogItem[];
  semester: AcademicSemester;
  grade: string;
  gradingRules: GradingRulesConfig;
  mode: 'all' | 'single';
  selectedSubjectId?: string;
  includeExistingScores?: boolean;
}): void {
  const { headers, rows } = buildGradeTemplateSheetData(params);
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map((h, idx) => ({
    wch: idx === 1 ? 28 : idx === 0 ? 14 : Math.max(18, h.length + 2),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'رصد الدرجات');
  const scopeTag =
    params.mode === 'single' && params.selectedSubjectId
      ? params.selectedSubjectId
      : 'all-subjects';
  const semTag = params.semester === 'الفصل الدراسي الأول' ? 'T1' : 'T2';
  const safeGrade = params.grade.replace(/[\\/:*?"<>|\s]+/g, '-');
  XLSX.writeFile(wb, `template-${safeGrade}-${semTag}-${scopeTag}.xlsx`);
}

export function downloadGradeTemplateCsv(params: {
  students: StudentRecord[];
  subjects: SubjectCatalogItem[];
  semester: AcademicSemester;
  grade: string;
  gradingRules: GradingRulesConfig;
  mode: 'all' | 'single';
  selectedSubjectId?: string;
  includeExistingScores?: boolean;
}): void {
  const { headers, rows } = buildGradeTemplateSheetData(params);
  const csvContent = buildCsvContentFromMatrix(headers, rows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const scopeTag =
    params.mode === 'single' && params.selectedSubjectId
      ? params.selectedSubjectId
      : 'all-subjects';
  const semTag = params.semester === 'الفصل الدراسي الأول' ? 'T1' : 'T2';
  const safeGrade = params.grade.replace(/[\\/:*?"<>|\s]+/g, '-');
  link.href = url;
  link.download = `template-${safeGrade}-${semTag}-${scopeTag}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function parseUploadedGradeFile(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows;
}

interface MatchedColumnMeta {
  headerKey: string;
  subjectId: string;
  subjectName: string;
  field: 'coursework' | 'exam';
}

function resolveImportColumns(
  headerKeys: string[],
  subjects: SubjectCatalogItem[]
): {
  seatKey: string | null;
  nameKey: string | null;
  sectionKey: string | null;
  scoreColumns: MatchedColumnMeta[];
} {
  let seatKey: string | null = null;
  let nameKey: string | null = null;
  let sectionKey: string | null = null;
  const scoreColumns: MatchedColumnMeta[] = [];

  for (const rawKey of headerKeys) {
    const norm = normalizeHeader(rawKey);
    if (!seatKey && SEAT_HEADER_ALIASES.some((alias) => norm === alias || norm.includes(alias))) {
      seatKey = rawKey;
      continue;
    }
    if (!nameKey && NAME_HEADER_ALIASES.some((alias) => norm === alias || norm.includes(alias))) {
      nameKey = rawKey;
      continue;
    }
    if (
      !sectionKey &&
      SECTION_HEADER_ALIASES.some((alias) => norm === alias || norm.includes(alias))
    ) {
      sectionKey = rawKey;
      continue;
    }

    const isCoursework =
      norm.includes('محصلة') ||
      norm.includes('أعمال') ||
      norm.includes('اعمال') ||
      norm.includes('coursework') ||
      norm.includes('cw');
    const isExam =
      norm.includes('اختبار') ||
      norm.includes('امتحان') ||
      norm.includes('exam') ||
      norm.includes('final');

    if (!isCoursework && !isExam) continue;

    // Match subject by Arabic name or ID inside column header
    const matchedSubject = subjects.find((s) => {
      const sName = normalizeHeader(s.name);
      const sId = normalizeHeader(s.id);
      return (sName && norm.includes(sName)) || (sId && norm.includes(sId));
    });

    if (matchedSubject) {
      scoreColumns.push({
        headerKey: rawKey,
        subjectId: matchedSubject.id,
        subjectName: matchedSubject.name,
        field: isCoursework ? 'coursework' : 'exam',
      });
    }
  }

  return { seatKey, nameKey, sectionKey, scoreColumns };
}

export function validateImportedGradeRows(params: {
  rawRows: Record<string, unknown>[];
  students: StudentRecord[];
  subjects: SubjectCatalogItem[];
  gradingRules: GradingRulesConfig;
  fallbackSubjectId?: string;
  isEn?: boolean;
}): GradeImportValidationResult {
  const { rawRows, students, subjects, gradingRules, fallbackSubjectId, isEn = false } = params;

  const emptySummary = {
    totalRows: 0,
    validRows: 0,
    warningRows: 0,
    errorRows: 0,
    validCellUpdates: 0,
    outOfRangeErrors: 0,
    unmatchedSeatErrors: 0,
    missingValueWarnings: 0,
    absentCount: 0,
  };

  if (!rawRows || rawRows.length === 0) {
    return { validUpdates: [], rowPreview: [], cellIssues: [], summary: emptySummary };
  }

  const headerKeys = Object.keys(rawRows[0] || {});
  const { seatKey, nameKey, sectionKey, scoreColumns } = resolveImportColumns(
    headerKeys,
    subjects
  );

  // Fallback for simple single-subject files with bare "محصلة" / "اختبار" headers
  const effectiveScoreCols: MatchedColumnMeta[] = [...scoreColumns];
  if (effectiveScoreCols.length === 0 && fallbackSubjectId) {
    const fallbackSubj = subjects.find((s) => s.id === fallbackSubjectId) || subjects[0];
    if (fallbackSubj) {
      for (const rawKey of headerKeys) {
        const norm = normalizeHeader(rawKey);
        if (norm.includes('محصلة') || norm.includes('coursework')) {
          effectiveScoreCols.push({
            headerKey: rawKey,
            subjectId: fallbackSubj.id,
            subjectName: fallbackSubj.name,
            field: 'coursework',
          });
        } else if (norm.includes('اختبار') || norm.includes('exam')) {
          effectiveScoreCols.push({
            headerKey: rawKey,
            subjectId: fallbackSubj.id,
            subjectName: fallbackSubj.name,
            field: 'exam',
          });
        }
      }
    }
  }

  const studentBySeat = new Map<string, StudentRecord>();
  for (const st of students) {
    studentBySeat.set(normalizeNumericInput(st.seatNumber), st);
  }

  const rowPreview: ImportRowPreview[] = [];
  const validUpdates: BulkGradeUpdatePayload[] = [];
  const cellIssues: ImportCellIssue[] = [];

  let validRows = 0;
  let warningRows = 0;
  let errorRows = 0;
  let validCellUpdates = 0;
  let outOfRangeErrors = 0;
  let unmatchedSeatErrors = 0;
  let missingValueWarnings = 0;
  let absentCount = 0;

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // Excel row index (header = 1)
    const rawSeat = seatKey ? String(row[seatKey] ?? '').trim() : '';
    const normSeat = normalizeNumericInput(rawSeat);
    const rawName = nameKey ? String(row[nameKey] ?? '').trim() : '';
    const rawSection = sectionKey ? String(row[sectionKey] ?? '').trim() : '';

    // Skip completely blank trailing lines
    const hasAnyValue = Object.values(row).some((v) => String(v ?? '').trim() !== '');
    if (!hasAnyValue) return;

    const matchedStudent = normSeat ? studentBySeat.get(normSeat) : undefined;
    const errors: string[] = [];
    const warnings: string[] = [];
    const rowSubjectUpdates = new Map<
      string,
      {
        subjectId: string;
        subjectName: string;
        coursework?: number;
        exam?: number;
        absent?: boolean;
      }
    >();

    if (!normSeat) {
      errors.push(isEn ? 'Missing seat number' : 'رقم الجلوس مفقود');
      unmatchedSeatErrors += 1;
    } else if (!matchedStudent) {
      errors.push(
        isEn
          ? `Seat number (${rawSeat}) not found in this grade`
          : `رقم الجلوس (${rawSeat}) غير مطابق لأي طالب في هذا الصف`
      );
      unmatchedSeatErrors += 1;
    }

    if (effectiveScoreCols.length === 0) {
      errors.push(
        isEn
          ? 'No recognizable subject score columns found'
          : 'لم يتم العثور على أعمدة درجات مواد مطابقة في الملف'
      );
    }

    for (const col of effectiveScoreCols) {
      const rawVal = String(row[col.headerKey] ?? '').trim();
      const maxAllowed =
        col.field === 'coursework'
          ? gradingRules.maxCourseworkPerTerm
          : gradingRules.maxExamPerTerm;

      if (rawVal === '') {
        if (matchedStudent) {
          missingValueWarnings += 1;
          warnings.push(
            isEn
              ? `${col.subjectName} (${col.field}): empty cell (kept unchanged)`
              : `${col.subjectName} (${col.field === 'coursework' ? 'محصلة' : 'اختبار'}): خلية فارغة (ستُترك كما هي)`
          );
          cellIssues.push({
            seatNumber: rawSeat,
            studentName: matchedStudent.name || rawName,
            subjectId: col.subjectId,
            subjectName: col.subjectName,
            field: col.field,
            rawValue: '',
            reason: isEn ? 'Missing value' : 'قيمة مفقودة',
            severity: 'warning',
          });
        }
        continue;
      }

      const validation = validateSingleScoreInput(rawVal, maxAllowed, isEn);
      if (!validation.valid) {
        outOfRangeErrors += 1;
        const fieldLabel = isEn
          ? col.field
          : col.field === 'coursework'
            ? 'محصلة'
            : 'اختبار';
        const reason = `${col.subjectName} (${fieldLabel}): ${validation.error}`;
        errors.push(reason);
        cellIssues.push({
          seatNumber: rawSeat,
          studentName: matchedStudent?.name || rawName,
          subjectId: col.subjectId,
          subjectName: col.subjectName,
          field: col.field,
          rawValue: rawVal,
          reason: validation.error || 'خطأ',
          severity: 'error',
        });
        continue;
      }

      if (!matchedStudent) continue;

      const existingEntry = rowSubjectUpdates.get(col.subjectId) || {
        subjectId: col.subjectId,
        subjectName: col.subjectName,
      };
      if (validation.isAbsent) {
        existingEntry.coursework = 0;
        existingEntry.exam = 0;
        existingEntry.absent = true;
        absentCount += 1;
      } else {
        if (col.field === 'coursework') existingEntry.coursework = validation.numericValue;
        else existingEntry.exam = validation.numericValue;
        if (existingEntry.absent === undefined) existingEntry.absent = false;
      }
      rowSubjectUpdates.set(col.subjectId, existingEntry);
    }

    const rowUpdatesList = Array.from(rowSubjectUpdates.values());
    if (matchedStudent && rowUpdatesList.length > 0) {
      for (const u of rowUpdatesList) {
        validUpdates.push({
          seatNumber: matchedStudent.seatNumber,
          subjectId: u.subjectId,
          coursework: u.coursework,
          exam: u.exam,
          absent: u.absent,
        });
        validCellUpdates += 1;
      }
    }

    const status: ImportRowPreview['status'] =
      errors.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : 'valid';
    if (status === 'error') errorRows += 1;
    else if (status === 'warning') warningRows += 1;
    else validRows += 1;

    rowPreview.push({
      rowNumber,
      seatNumber: matchedStudent?.seatNumber || rawSeat || '—',
      studentName: matchedStudent?.name || rawName || (isEn ? 'Unknown' : 'غير معروف'),
      classSection: matchedStudent?.classSection || rawSection || '',
      matched: Boolean(matchedStudent),
      status,
      errors,
      warnings,
      updates: rowUpdatesList,
    });
  });

  return {
    validUpdates,
    rowPreview,
    cellIssues,
    summary: {
      totalRows: rowPreview.length,
      validRows,
      warningRows,
      errorRows,
      validCellUpdates,
      outOfRangeErrors,
      unmatchedSeatErrors,
      missingValueWarnings,
      absentCount,
    },
  };
}

export function computeLiveStudentRowMetrics(
  subjects: SubjectGrade[],
  semester: AcademicSemester,
  gradingRules: GradingRulesConfig
): LiveRowMetrics {
  const maxPerTerm = gradingRules.maxCourseworkPerTerm + gradingRules.maxExamPerTerm;
  const isTerm1 = semester === 'الفصل الدراسي الأول';

  let total = 0;
  let max = 0;
  let failedSubjectsCount = 0;

  for (const subj of subjects) {
    const ev = evaluateSubject(subj, gradingRules.termPassThreshold);
    const termTotal = isTerm1 ? ev.term1Total : ev.term2Total;
    const termPassed = isTerm1 ? ev.term1Passed : ev.term2Passed;
    const isAbsent = isTerm1 ? Boolean(subj.term1Absent) : Boolean(subj.term2Absent);
    total += termTotal;
    max += maxPerTerm;
    if (!termPassed || isAbsent) {
      failedSubjectsCount += 1;
    }
  }

  const percentage = max > 0 ? Number(((total / max) * 100).toFixed(1)) : 0;
  const hasFailedSubject = failedSubjectsCount > 0;
  const passed = !hasFailedSubject && percentage >= 50;

  return {
    total: Math.round(total * 100) / 100,
    max,
    percentage,
    hasFailedSubject,
    failedSubjectsCount,
    passed,
    appreciationAr: getAppreciation(percentage, hasFailedSubject),
    appreciationEn: getAppreciationEn(percentage, hasFailedSubject),
  };
}
