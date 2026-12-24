import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eraser,
  FileSpreadsheet,
  Grid3X3,
  ListChecks,
  Loader2,
  Save,
  Trash2,
  Upload,
  UserX,
  Wand2,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';
import type {
  AcademicSemester,
  StudentEvaluation,
  StudentRecord,
  SubjectCatalogItem,
} from '../types';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { evaluateSubject, getAppreciation, getAppreciationEn } from '../utils/grading';
import {
  computeLiveStudentRowMetrics,
  downloadGradeTemplateCsv,
  downloadGradeTemplateXlsx,
  parseUploadedGradeFile,
  validateImportedGradeRows,
  validateSingleScoreInput,
  type BulkGradeUpdatePayload,
  type GradeImportValidationResult,
  type GradingRulesConfig,
} from '../utils/gradeImportExport';
import { GradeImportPreviewModal } from './GradeImportPreviewModal';

interface RapidGradeEntryWorkspaceProps {
  token: string;
  apiBulkEndpoint: '/api/control/grades/bulk' | '/api/principal/grades/bulk';
  students: StudentRecord[];
  subjectOptions: SubjectCatalogItem[];
  selectedSubjectId: string;
  onSelectSubjectId: (id: string) => void;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  searchQuery: string;
  gradingRules: GradingRulesConfig;
  canMutateScores: boolean;
  isPeriodLocked: boolean;
  isPeriodPublished: boolean;
  onDataUpdated: (payload: {
    students: StudentRecord[];
    allStudents?: StudentRecord[];
    evaluations?: Record<string, StudentEvaluation>;
  }) => void;
  onNotice: (msg: string) => void;
  onAuthError?: (status: number, message: string) => void;
}

interface CellDraft {
  coursework: string;
  exam: string;
  absent: boolean;
}

type EntryMode = 'grid' | 'single';

function cellKey(seatNumber: string, subjectId: string): string {
  return `${seatNumber}::${subjectId}`;
}

export const RapidGradeEntryWorkspace: React.FC<RapidGradeEntryWorkspaceProps> = ({
  token,
  apiBulkEndpoint,
  students,
  subjectOptions,
  selectedSubjectId,
  onSelectSubjectId,
  academicYear,
  semester,
  grade,
  searchQuery,
  gradingRules,
  canMutateScores,
  isPeriodLocked,
  isPeriodPublished,
  onDataUpdated,
  onNotice,
  onAuthError,
}) => {
  const { isEn } = useLocale();
  const [entryMode, setEntryMode] = useState<EntryMode>('grid');
  const [drafts, setDrafts] = useState<Record<string, CellDraft>>({});
  const [dirtyKeys, setDirtyKeys] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [importModalState, setImportModalState] = useState<{
    fileName: string;
    result: GradeImportValidationResult;
  } | null>(null);
  const [importSaving, setImportSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quickMenuRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const isTerm1 = semester === 'الفصل الدراسي الأول';
  const maxCoursework = gradingRules.maxCourseworkPerTerm;
  const maxExam = gradingRules.maxExamPerTerm;
  const passThreshold = gradingRules.termPassThreshold;

  const activeSubject =
    subjectOptions.find((s) => s.id === selectedSubjectId) ||
    subjectOptions[0] || { id: 'physics', name: 'الفيزياء' };

  const visibleSubjects = useMemo(
    () => (entryMode === 'single' ? [activeSubject] : subjectOptions),
    [entryMode, activeSubject, subjectOptions]
  );

  // Close quick-fill popover on outside click
  useEffect(() => {
    if (!quickMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target as Node)) {
        setQuickMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [quickMenuOpen]);

  // Reset drafts whenever period/grade changes so stale edits never leak across periods
  useEffect(() => {
    setDrafts({});
    setDirtyKeys({});
  }, [academicYear, semester, grade]);

  // Read live cell draft (or fall back to persisted server value)
  const getCellDraft = useCallback(
    (student: StudentRecord, subjectId: string): CellDraft => {
      const key = cellKey(student.seatNumber, subjectId);
      if (drafts[key]) return drafts[key];
      const subj = student.subjects.find((s) => s.id === subjectId);
      if (!subj) return { coursework: '', exam: '', absent: false };
      const absent = isTerm1 ? Boolean(subj.term1Absent) : Boolean(subj.term2Absent);
      const cw = isTerm1 ? subj.term1Coursework : subj.term2Coursework;
      const ex = isTerm1 ? subj.term1Exam : subj.term2Exam;
      return {
        coursework: absent ? '' : String(cw),
        exam: absent ? '' : String(ex),
        absent,
      };
    },
    [drafts, isTerm1]
  );

  // Validate all currently modified cells
  const validationSnapshot = useMemo(() => {
    const cellErrors: Record<string, { cwError?: string; exError?: string }> = {};
    let errorCount = 0;

    for (const key of Object.keys(dirtyKeys)) {
      if (!dirtyKeys[key]) continue;
      const draft = drafts[key];
      if (!draft || draft.absent) continue;
      const cwVal = validateSingleScoreInput(draft.coursework, maxCoursework, isEn);
      const exVal = validateSingleScoreInput(draft.exam, maxExam, isEn);
      if (!cwVal.valid || !exVal.valid) {
        cellErrors[key] = { cwError: cwVal.error, exError: exVal.error };
        if (!cwVal.valid) errorCount += 1;
        if (!exVal.valid) errorCount += 1;
      }
    }

    const dirtyCount = Object.values(dirtyKeys).filter(Boolean).length;
    return { cellErrors, errorCount, dirtyCount };
  }, [dirtyKeys, drafts, maxCoursework, maxExam, isEn]);

  const setCellValue = (
    seatNumber: string,
    subjectId: string,
    field: 'coursework' | 'exam',
    raw: string
  ) => {
    if (!canMutateScores) return;
    const key = cellKey(seatNumber, subjectId);
    const st = students.find((s) => s.seatNumber === seatNumber);
    if (!st) return;
    const current = getCellDraft(st, subjectId);
    // If user types "غائب" / "absent" directly, flip absent status cleanly
    const normalizedLower = raw.trim().toLowerCase();
    const typedAbsent =
      normalizedLower === 'غائب' || normalizedLower === 'غ' || normalizedLower === 'absent';
    const next: CellDraft = typedAbsent
      ? { coursework: '', exam: '', absent: true }
      : { ...current, [field]: raw, absent: false };

    setDrafts((prev) => ({ ...prev, [key]: next }));
    setDirtyKeys((prev) => ({ ...prev, [key]: true }));
  };

  const toggleStudentAbsent = (seatNumber: string, subjectId: string) => {
    if (!canMutateScores) return;
    const st = students.find((s) => s.seatNumber === seatNumber);
    if (!st) return;
    const key = cellKey(seatNumber, subjectId);
    const current = getCellDraft(st, subjectId);
    const nextAbsent = !current.absent;
    setDrafts((prev) => ({
      ...prev,
      [key]: nextAbsent
        ? { coursework: '', exam: '', absent: true }
        : { coursework: '0', exam: '0', absent: false },
    }));
    setDirtyKeys((prev) => ({ ...prev, [key]: true }));
  };

  // Keyboard navigation: Enter / ArrowDown moves to next student same column, ArrowUp moves up
  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colKey: string
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRef = inputRefs.current[`${rowIndex + 1}::${colKey}`];
      if (nextRef && !nextRef.disabled) {
        nextRef.focus();
        nextRef.select();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRef = inputRefs.current[`${rowIndex - 1}::${colKey}`];
      if (prevRef && !prevRef.disabled) {
        prevRef.focus();
        prevRef.select();
      }
    }
  };

  const commitBulkUpdates = async (
    updates: BulkGradeUpdatePayload[],
    options?: { fromImport?: boolean }
  ) => {
    if (!canMutateScores || updates.length === 0) return false;
    if (options?.fromImport) setImportSaving(true);
    else setSaving(true);
    try {
      const res = await apiFetch<{
        updatedCount: number;
        skippedCount: number;
        students: StudentRecord[];
        allStudents?: StudentRecord[];
        evaluations?: Record<string, StudentEvaluation>;
      }>(
        apiBulkEndpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            academicYear,
            semester,
            grade,
            updates,
          }),
        },
        token
      );
      onDataUpdated({
        students: res.students,
        allStudents: res.allStudents,
        evaluations: res.evaluations,
      });
      if (!options?.fromImport) {
        setDrafts({});
        setDirtyKeys({});
      } else {
        setDrafts({});
        setDirtyKeys({});
        setImportModalState(null);
      }
      const msg = isEn
        ? `Saved ${res.updatedCount} grade record(s) successfully${
            res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
          }.`
        : `تم اعتماد وحفظ ${res.updatedCount} سجل درجات بنجاح${
            res.skippedCount > 0 ? ` (تم تجاهل ${res.skippedCount} سجل خاطئ)` : ''
          }.`;
      onNotice(msg);
      emitSaveFeedback('success', msg);
      return true;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 && onAuthError) {
          onAuthError(err.status, err.message);
        } else {
          onNotice(err.message);
          emitSaveFeedback('error', err.message);
        }
      }
      return false;
    } finally {
      if (options?.fromImport) setImportSaving(false);
      else setSaving(false);
    }
  };

  const handleSaveAllDirty = async () => {
    if (validationSnapshot.errorCount > 0) {
      onNotice(
        isEn
          ? 'Please fix invalid scores (red highlighted cells) before saving.'
          : 'يرجى تصحيح الدرجات غير الصالحة (الخلايا المحددة بالأحمر) قبل الحفظ.'
      );
      return;
    }
    const updates: BulkGradeUpdatePayload[] = [];
    for (const key of Object.keys(dirtyKeys)) {
      if (!dirtyKeys[key]) continue;
      const [seatNumber, subjectId] = key.split('::');
      const draft = drafts[key];
      if (!draft) continue;
      if (draft.absent) {
        updates.push({ seatNumber, subjectId, coursework: 0, exam: 0, absent: true });
      } else {
        const cwVal = validateSingleScoreInput(draft.coursework, maxCoursework, isEn);
        const exVal = validateSingleScoreInput(draft.exam, maxExam, isEn);
        if (cwVal.valid && exVal.valid) {
          updates.push({
            seatNumber,
            subjectId,
            coursework: cwVal.isEmpty ? 0 : cwVal.numericValue,
            exam: exVal.isEmpty ? 0 : exVal.numericValue,
            absent: false,
          });
        }
      }
    }
    await commitBulkUpdates(updates);
  };

  // Quick-fill utilities
  const handleQuickFillEmptyZero = () => {
    if (!canMutateScores) return;
    const nextDrafts = { ...drafts };
    const nextDirty = { ...dirtyKeys };
    let count = 0;

    for (const st of students) {
      for (const subj of visibleSubjects) {
        const key = cellKey(st.seatNumber, subj.id);
        const current = getCellDraft(st, subj.id);
        if (current.absent) continue;
        const cwEmpty = current.coursework.trim() === '' || Number(current.coursework) === 0;
        const exEmpty = current.exam.trim() === '' || Number(current.exam) === 0;
        if (current.coursework.trim() === '' || current.exam.trim() === '') {
          nextDrafts[key] = {
            coursework: current.coursework.trim() === '' ? '0' : current.coursework,
            exam: current.exam.trim() === '' ? '0' : current.exam,
            absent: false,
          };
          nextDirty[key] = true;
          count += 1;
        } else if (cwEmpty && exEmpty && !drafts[key]) {
          // already 0 on server
          continue;
        }
      }
    }
    setDrafts(nextDrafts);
    setDirtyKeys(nextDirty);
    setQuickMenuOpen(false);
    onNotice(
      count > 0
        ? isEn
          ? `Filled ${count} empty cell(s) with 0. Click "Save All" to persist.`
          : `تمت تعبئة ${count} سجل فارغ بالقيمة (0). اضغط "حفظ جميع التغييرات" للاعتماد.`
        : isEn
          ? 'No empty cells found in the active view.'
          : 'لا توجد خلايا فارغة في العرض الحالي.'
    );
  };

  const handleQuickMarkEmptyAbsent = () => {
    if (!canMutateScores) return;
    const nextDrafts = { ...drafts };
    const nextDirty = { ...dirtyKeys };
    let count = 0;

    for (const st of students) {
      for (const subj of visibleSubjects) {
        const key = cellKey(st.seatNumber, subj.id);
        const current = getCellDraft(st, subj.id);
        if (current.absent) continue;
        const cwNum = Number(current.coursework || 0);
        const exNum = Number(current.exam || 0);
        const isEmptyOrZero =
          (current.coursework.trim() === '' || cwNum === 0) &&
          (current.exam.trim() === '' || exNum === 0);
        if (isEmptyOrZero) {
          nextDrafts[key] = { coursework: '', exam: '', absent: true };
          nextDirty[key] = true;
          count += 1;
        }
      }
    }
    setDrafts(nextDrafts);
    setDirtyKeys(nextDirty);
    setQuickMenuOpen(false);
    onNotice(
      count > 0
        ? isEn
          ? `Marked ${count} empty/zero cell(s) as Absent. Click "Save All" to persist.`
          : `تم تحديد ${count} سجل فارغ/صفري كـ "غائب". اضغط "حفظ جميع التغييرات" للاعتماد.`
        : isEn
          ? 'No empty/zero records to mark as absent.'
          : 'لا توجد سجلات فارغة أو صفرية لتحويلها إلى غائب.'
    );
  };

  const handleConfirmClearAll = () => {
    if (!canMutateScores) return;
    const nextDrafts = { ...drafts };
    const nextDirty = { ...dirtyKeys };
    for (const st of students) {
      for (const subj of visibleSubjects) {
        const key = cellKey(st.seatNumber, subj.id);
        nextDrafts[key] = { coursework: '', exam: '', absent: false };
        nextDirty[key] = true;
      }
    }
    setDrafts(nextDrafts);
    setDirtyKeys(nextDirty);
    setClearConfirmOpen(false);
    setQuickMenuOpen(false);
    onNotice(
      isEn
        ? 'Cleared all active scores in preview. Click "Save All" to commit changes.'
        : 'تم مسح درجات العرض الحالي مؤقتاً. اضغط "حفظ جميع التغييرات" لتطبيق المسح أو تحديث الصفحة للتراجع.'
    );
  };

  // Excel / CSV template download & import handlers
  const handleDownloadXlsxTemplate = () => {
    downloadGradeTemplateXlsx({
      students,
      subjects: visibleSubjects,
      semester,
      grade,
      gradingRules,
      mode: entryMode === 'single' ? 'single' : 'all',
      selectedSubjectId: activeSubject.id,
      includeExistingScores: false,
    });
    onNotice(
      isEn
        ? 'Downloaded blank Excel template pre-filled with Seat Numbers, Names, and Subjects.'
        : 'تم تصدير قالب إكسل فارغ (.xlsx) معبأ مسبقاً بأرقام الجلوس وأسماء الطلاب وأعمدة المواد.'
    );
  };

  const handleDownloadCsvTemplate = () => {
    downloadGradeTemplateCsv({
      students,
      subjects: visibleSubjects,
      semester,
      grade,
      gradingRules,
      mode: entryMode === 'single' ? 'single' : 'all',
      selectedSubjectId: activeSubject.id,
      includeExistingScores: false,
    });
    onNotice(
      isEn
        ? 'Downloaded blank CSV template pre-filled with Seat Numbers, Names, and Subjects.'
        : 'تم تصدير قالب CSV فارغ معبأ مسبقاً بأرقام الجلوس وأسماء الطلاب وأعمدة المواد.'
    );
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canMutateScores) return;
    try {
      const rawRows = await parseUploadedGradeFile(file);
      if (rawRows.length === 0) {
        onNotice(
          isEn
            ? 'The uploaded file is empty or has no readable rows.'
            : 'الملف المرفوع فارغ أو لا يحتوي على صفوف قابلة للقراءة.'
        );
        return;
      }
      const result = validateImportedGradeRows({
        rawRows,
        students,
        subjects: subjectOptions,
        gradingRules,
        fallbackSubjectId: activeSubject.id,
        isEn,
      });
      setImportModalState({ fileName: file.name, result });
    } catch (err) {
      onNotice(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to read Excel/CSV file.'
            : 'تعذر قراءة ملف Excel/CSV. تأكد من صحة صيغة الملف.'
      );
    }
  };

  // Compute live SubjectGrade array for a student (merging unsaved drafts)
  const buildLiveStudentSubjects = useCallback(
    (st: StudentRecord) =>
      subjectOptions.map((cat) => {
        const persisted = st.subjects.find((s) => s.id === cat.id) || {
          id: cat.id,
          name: cat.name,
          term1Coursework: 0,
          term1Exam: 0,
          term2Coursework: 0,
          term2Exam: 0,
          term1Absent: false,
          term2Absent: false,
        };
        const key = cellKey(st.seatNumber, cat.id);
        const draft = drafts[key];
        if (!draft) return persisted;
        const cwVal = validateSingleScoreInput(draft.coursework, maxCoursework, isEn);
        const exVal = validateSingleScoreInput(draft.exam, maxExam, isEn);
        const cwNum = draft.absent ? 0 : cwVal.valid ? cwVal.numericValue : 0;
        const exNum = draft.absent ? 0 : exVal.valid ? exVal.numericValue : 0;
        return isTerm1
          ? {
              ...persisted,
              term1Coursework: cwNum,
              term1Exam: exNum,
              term1Absent: draft.absent,
            }
          : {
              ...persisted,
              term2Coursework: cwNum,
              term2Exam: exNum,
              term2Absent: draft.absent,
            };
      }),
    [subjectOptions, drafts, maxCoursework, maxExam, isEn, isTerm1]
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Rapid Toolbar: Mode Toggle + Excel/CSV Tools + Quick Fill + Save All */}
      <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-3.5 shadow-xs flex flex-col gap-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Mode Toggle */}
          <div
            role="tablist"
            aria-label={isEn ? 'Grade Entry Mode' : 'وضع رصد الدرجات'}
            className="inline-flex flex-wrap sm:flex-nowrap rounded-xl border border-light-outline-variant bg-light-surface-container-low p-1 gap-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={entryMode === 'grid'}
              onClick={() => setEntryMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                entryMode === 'grid'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <Grid3X3 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'All Subjects (Spreadsheet Grid)'
                  : 'رصد جميع المواد (جدول شبكي)'}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={entryMode === 'single'}
              onClick={() => setEntryMode('single')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                entryMode === 'single'
                  ? 'bg-light-primary text-light-on-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <ListChecks className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'Single Subject Mode'
                  : 'رصد مادة واحدة فقط (للكونترول والمعلمين)'}
              </span>
            </button>
          </div>

          {/* Excel / Quick-Fill / Save All Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleImportFileChange(e)}
              className="hidden"
              disabled={!canMutateScores}
            />

            <button
              type="button"
              onClick={handleDownloadXlsxTemplate}
              disabled={students.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {isEn ? 'Download Excel Template' : 'تصدير قالب إكسل فارغ'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              disabled={students.length === 0}
              title={isEn ? 'Download CSV Template' : 'تصدير قالب CSV'}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              disabled={!canMutateScores || students.length === 0}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-primary/40 bg-light-primary-container/30 text-light-primary font-label text-label-sm hover:bg-light-primary-container/50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>
                {isEn ? 'Import Grades (Excel/CSV)' : 'استيراد الدرجات من ملف'}
              </span>
            </button>

            {/* Quick Fill / Clear All Menu */}
            <div className="relative" ref={quickMenuRef}>
              <button
                type="button"
                disabled={!canMutateScores || students.length === 0}
                onClick={() => setQuickMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Wand2 className="w-4 h-4 shrink-0 text-light-primary" />
                <span>{isEn ? 'Quick Fill / Clear' : 'تعبئة سريعة / مسح الكل'}</span>
              </button>

              {quickMenuOpen && (
                <div className="absolute end-0 mt-1.5 w-64 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-lg p-1.5 z-30 flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={handleQuickFillEmptyZero}
                    className="w-full text-start flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <Eraser className="w-4 h-4 text-light-primary shrink-0" />
                    <span>
                      {isEn ? 'Fill empty cells with 0' : 'تعبئة الخلايا الفارغة بصفر (0)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickMarkEmptyAbsent}
                    className="w-full text-start flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                  >
                    <UserX className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      {isEn
                        ? 'Mark empty/zero as Absent'
                        : 'تحديد الفارغ/الصفري كـ "غائب"'}
                    </span>
                  </button>
                  <div className="my-1 border-t border-light-outline-variant" />
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setClearConfirmOpen(true);
                    }}
                    className="w-full text-start flex items-center gap-2 px-3 py-2 rounded-lg font-label text-label-sm text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>
                      {isEn ? 'Clear all active scores' : 'مسح جميع درجات العرض الحالي'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Save All Dirty Changes */}
            <button
              type="button"
              disabled={
                !canMutateScores ||
                saving ||
                validationSnapshot.dirtyCount === 0 ||
                validationSnapshot.errorCount > 0
              }
              onClick={() => void handleSaveAllDirty()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm shadow-xs hover:opacity-90 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Save className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isEn ? 'Save All Changes' : 'حفظ جميع التغييرات'}
                {validationSnapshot.dirtyCount > 0
                  ? ` (${validationSnapshot.dirtyCount})`
                  : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Helper strip: Subject selector in single mode + keyboard hint + error alert */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/70 text-body-sm font-body text-light-on-surface-variant">
          <div className="flex flex-wrap items-center gap-2">
            {entryMode === 'single' && (
              <label className="inline-flex items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface">
                  {isEn ? 'Active Subject:' : 'المادة النشطة:'}
                </span>
                <select
                  value={activeSubject.id}
                  onChange={(e) => onSelectSubjectId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                >
                  {subjectOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span>
              {isEn
                ? `Max: CW ${maxCoursework} / Exam ${maxExam} · Pass ≥ ${passThreshold} · Use Enter / Arrow keys to jump between students.`
                : `الدرجة العظمى: محصلة ${maxCoursework} / اختبار ${maxExam} · النجاح ≥ ${passThreshold} · اضغط Enter أو الأسهم ↑↓ للانتقال السريع بين الطلاب.`}
            </span>
          </div>

          {validationSnapshot.errorCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-800 font-label text-label-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {isEn
                ? `${validationSnapshot.errorCount} invalid score(s) — save blocked`
                : `توجد ${validationSnapshot.errorCount} درجة غير صالحة — تم إيقاف الحفظ مؤقتاً`}
            </span>
          )}
        </div>
      </div>

      {/* SPREADSHEET GRID MODE (All Subjects) */}
      {entryMode === 'grid' && (
        <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xs">
          <table className="w-full text-start border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th
                  rowSpan={2}
                  className="sticky start-0 z-20 bg-light-surface-container-low px-3 py-2.5 font-label text-label-sm text-light-on-surface border-e border-light-outline-variant whitespace-nowrap"
                >
                  {isEn ? 'Student' : 'الطالب'}
                </th>
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 font-label text-label-sm text-light-primary border-e border-light-outline-variant whitespace-nowrap"
                >
                  {isEn ? 'Seat' : 'الجلوس'}
                </th>
                {subjectOptions.map((subj) => (
                  <th
                    key={subj.id}
                    colSpan={2}
                    className="px-2 py-2 font-label text-label-sm text-center text-light-on-surface border-e border-light-outline-variant whitespace-nowrap"
                  >
                    {subj.name}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 font-label text-label-sm text-center text-light-on-surface whitespace-nowrap"
                >
                  {isEn ? 'Total' : 'المجموع'}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 font-label text-label-sm text-center text-light-on-surface whitespace-nowrap"
                >
                  {isEn ? '%' : 'النسبة'}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 font-label text-label-sm text-center text-light-on-surface whitespace-nowrap"
                >
                  {isEn ? 'Rating' : 'التقدير'}
                </th>
              </tr>
              <tr className="border-t border-light-outline-variant/60">
                {subjectOptions.map((subj) => (
                  <React.Fragment key={subj.id}>
                    <th className="px-1.5 py-1.5 text-[11px] font-label text-center text-light-on-surface-variant whitespace-nowrap">
                      {isEn ? `CW/${maxCoursework}` : `محصلة (${maxCoursework})`}
                    </th>
                    <th className="px-1.5 py-1.5 text-[11px] font-label text-center text-light-on-surface-variant border-e border-light-outline-variant whitespace-nowrap">
                      {isEn ? `Ex/${maxExam}` : `اختبار (${maxExam})`}
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {students.length === 0 ? (
                <tr>
                  <td
                    colSpan={subjectOptions.length * 2 + 5}
                    className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant"
                  >
                    {isEn
                      ? `No students found for ${grade} (${academicYear}).`
                      : `لا يوجد طلاب مطابقون للعام (${academicYear}) والصف (${grade})${
                          searchQuery.trim() ? ` أو بحث "${searchQuery}"` : ''
                        }.`}
                  </td>
                </tr>
              ) : (
                students.map((st, rowIdx) => {
                  const liveSubjects = buildLiveStudentSubjects(st);
                  const rowMetrics = computeLiveStudentRowMetrics(
                    liveSubjects,
                    semester,
                    gradingRules
                  );
                  const isMatchHighlighted = Boolean(searchQuery.trim());
                  return (
                    <tr
                      key={`${st.seatNumber}-${st.academicYear}`}
                      className={`transition-colors ${
                        isMatchHighlighted
                          ? 'bg-light-primary-container/20'
                          : !rowMetrics.passed
                            ? 'bg-red-50/45'
                            : 'hover:bg-light-surface-container-low/50'
                      }`}
                    >
                      <td className="sticky start-0 z-10 bg-inherit px-3 py-2 border-e border-light-outline-variant whitespace-nowrap">
                        <div className="font-title text-label-md text-light-on-surface">
                          {st.name}
                        </div>
                        <div className="font-body text-[11px] text-light-on-surface-variant">
                          {isEn ? `Sec ${st.classSection}` : `شعبة ${st.classSection}`}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 font-label text-label-sm text-light-primary tabular-nums border-e border-light-outline-variant whitespace-nowrap">
                        {st.seatNumber}
                      </td>
                      {subjectOptions.map((subj) => {
                        const key = cellKey(st.seatNumber, subj.id);
                        const draft = getCellDraft(st, subj.id);
                        const errs = validationSnapshot.cellErrors[key];
                        const cwVal = validateSingleScoreInput(
                          draft.coursework,
                          maxCoursework,
                          isEn
                        );
                        const exVal = validateSingleScoreInput(draft.exam, maxExam, isEn);
                        const subjTotal = draft.absent
                          ? 0
                          : (cwVal.valid ? cwVal.numericValue : 0) +
                            (exVal.valid ? exVal.numericValue : 0);
                        const subjFailed = draft.absent || subjTotal < passThreshold;
                        const isDirty = Boolean(dirtyKeys[key]);

                        return (
                          <React.Fragment key={subj.id}>
                            <td className="px-1 py-1.5 text-center align-middle">
                              <input
                                ref={(el) => {
                                  inputRefs.current[`${rowIdx}::${subj.id}::cw`] = el;
                                }}
                                type="text"
                                inputMode="decimal"
                                disabled={!canMutateScores}
                                value={draft.absent ? (isEn ? 'AB' : 'غائب') : draft.coursework}
                                onChange={(e) =>
                                  setCellValue(st.seatNumber, subj.id, 'coursework', e.target.value)
                                }
                                onKeyDown={(e) =>
                                  handleCellKeyDown(e, rowIdx, `${subj.id}::cw`)
                                }
                                onFocus={(e) => e.currentTarget.select()}
                                aria-label={`${subj.name} محصلة ${st.name}`}
                                title={errs?.cwError || (draft.absent ? 'غائب' : '')}
                                className={`w-14 px-1.5 py-1.5 rounded-md border text-center text-label-sm tabular-nums focus:outline-none focus:ring-2 disabled:opacity-55 ${
                                  errs?.cwError
                                    ? 'border-red-500 bg-red-100/80 text-red-900 focus:ring-red-400'
                                    : draft.absent
                                      ? 'border-amber-300 bg-amber-50 text-amber-800 font-bold'
                                      : subjFailed
                                        ? 'border-red-200 bg-red-50/70 text-red-800 focus:ring-red-300'
                                        : isDirty
                                          ? 'border-light-primary bg-light-primary-container/20 text-light-on-surface focus:ring-light-primary/30'
                                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface focus:border-light-primary focus:ring-light-primary/20'
                                }`}
                              />
                            </td>
                            <td className="px-1 py-1.5 text-center align-middle border-e border-light-outline-variant">
                              <input
                                ref={(el) => {
                                  inputRefs.current[`${rowIdx}::${subj.id}::ex`] = el;
                                }}
                                type="text"
                                inputMode="decimal"
                                disabled={!canMutateScores}
                                value={draft.absent ? (isEn ? 'AB' : 'غائب') : draft.exam}
                                onChange={(e) =>
                                  setCellValue(st.seatNumber, subj.id, 'exam', e.target.value)
                                }
                                onKeyDown={(e) =>
                                  handleCellKeyDown(e, rowIdx, `${subj.id}::ex`)
                                }
                                onFocus={(e) => e.currentTarget.select()}
                                aria-label={`${subj.name} اختبار ${st.name}`}
                                title={errs?.exError || (draft.absent ? 'غائب' : '')}
                                className={`w-14 px-1.5 py-1.5 rounded-md border text-center text-label-sm tabular-nums focus:outline-none focus:ring-2 disabled:opacity-55 ${
                                  errs?.exError
                                    ? 'border-red-500 bg-red-100/80 text-red-900 focus:ring-red-400'
                                    : draft.absent
                                      ? 'border-amber-300 bg-amber-50 text-amber-800 font-bold'
                                      : subjFailed
                                        ? 'border-red-200 bg-red-50/70 text-red-800 focus:ring-red-300'
                                        : isDirty
                                          ? 'border-light-primary bg-light-primary-container/20 text-light-on-surface focus:ring-light-primary/30'
                                          : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface focus:border-light-primary focus:ring-light-primary/20'
                                }`}
                              />
                            </td>
                          </React.Fragment>
                        );
                      })}
                      <td className="px-3 py-2 text-center font-label text-label-sm tabular-nums text-light-on-surface whitespace-nowrap">
                        {rowMetrics.total}
                        <span className="text-[11px] text-light-on-surface-variant">
                          /{rowMetrics.max}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2 text-center font-label text-label-sm tabular-nums whitespace-nowrap ${
                          rowMetrics.passed ? 'text-light-primary' : 'text-red-700 font-bold'
                        }`}
                      >
                        {rowMetrics.percentage}%
                      </td>
                      <td className="px-3 py-2 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md font-label text-xs ${
                            rowMetrics.passed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-red-50 text-red-800 border border-red-200'
                          }`}
                        >
                          {isEn ? rowMetrics.appreciationEn : rowMetrics.appreciationAr}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* SINGLE-SUBJECT FOCUSED MODE */}
      {entryMode === 'single' && (
        <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xs">
          <table className="w-full text-start border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">
                  {isEn ? 'Student' : 'الطالب'}
                </th>
                <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">
                  {isEn ? 'Seat No.' : 'الجلوس'}
                </th>
                <th className="px-2 py-3 font-label text-label-sm text-center whitespace-nowrap">
                  {isEn
                    ? `Coursework (/${maxCoursework})`
                    : `محصلة أعمال السنة (/${maxCoursework})`}
                </th>
                <th className="px-2 py-3 font-label text-label-sm text-center whitespace-nowrap">
                  {isEn ? `Exam (/${maxExam})` : `الاختبار (/${maxExam})`}
                </th>
                <th className="px-3 py-3 font-label text-label-sm text-center text-light-primary whitespace-nowrap">
                  {isEn
                    ? `Term Total (/${maxCoursework + maxExam})`
                    : `مجموع الفصل (/${maxCoursework + maxExam})`}
                </th>
                <th className="px-3 py-3 font-label text-label-sm text-center whitespace-nowrap">
                  {isEn ? '%' : 'النسبة'}
                </th>
                <th className="px-3 py-3 font-label text-label-sm text-center whitespace-nowrap">
                  {isEn ? 'Rating / Status' : 'التقدير والحالة'}
                </th>
                <th className="px-3 py-3 font-label text-label-sm text-center whitespace-nowrap">
                  {isEn ? 'Absent' : 'غائب'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {students.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant"
                  >
                    {isEn
                      ? `No students found for ${grade} (${academicYear}).`
                      : `لا يوجد طلاب مطابقون للعام (${academicYear}) والصف (${grade})${
                          searchQuery.trim() ? ` أو بحث "${searchQuery}"` : ''
                        }.`}
                  </td>
                </tr>
              ) : (
                students.map((st, rowIdx) => {
                  const key = cellKey(st.seatNumber, activeSubject.id);
                  const draft = getCellDraft(st, activeSubject.id);
                  const errs = validationSnapshot.cellErrors[key];
                  const cwVal = validateSingleScoreInput(draft.coursework, maxCoursework, isEn);
                  const exVal = validateSingleScoreInput(draft.exam, maxExam, isEn);
                  const maxPerTerm = maxCoursework + maxExam;
                  const termTotal = draft.absent
                    ? 0
                    : Math.round(
                        ((cwVal.valid ? cwVal.numericValue : 0) +
                          (exVal.valid ? exVal.numericValue : 0)) *
                          100
                      ) / 100;
                  const pct =
                    maxPerTerm > 0 ? Number(((termTotal / maxPerTerm) * 100).toFixed(1)) : 0;
                  const failed = draft.absent || termTotal < passThreshold;
                  const ratingAr = getAppreciation(pct, failed);
                  const ratingEn = getAppreciationEn(pct, failed);
                  const isDirty = Boolean(dirtyKeys[key]);

                  // Also show subtle indicator of persisted yearly status
                  const persistedSubj = st.subjects.find((s) => s.id === activeSubject.id);
                  const persistedEv = persistedSubj
                    ? evaluateSubject(persistedSubj, passThreshold)
                    : null;

                  return (
                    <tr
                      key={`${st.seatNumber}-${st.academicYear}`}
                      className={`transition-colors ${
                        searchQuery.trim()
                          ? 'bg-light-primary-container/20'
                          : failed
                            ? 'bg-red-50/50'
                            : 'hover:bg-light-surface-container-low/50'
                      }`}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-title text-title-sm text-light-on-surface">
                          {st.name}
                        </div>
                        <div className="font-body text-xs text-light-on-surface-variant">
                          {isEn ? `Section ${st.classSection}` : `شعبة ${st.classSection}`}
                          {isPeriodPublished && (
                            <span>
                              {' '}
                              · {isPeriodLocked ? (isEn ? 'Locked' : 'معتمد ومغلق') : isEn ? 'Published' : 'منشور'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-label text-label-sm tabular-nums text-light-primary whitespace-nowrap">
                        {st.seatNumber}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <input
                            ref={(el) => {
                              inputRefs.current[`${rowIdx}::single::cw`] = el;
                            }}
                            type="text"
                            inputMode="decimal"
                            disabled={!canMutateScores}
                            value={draft.absent ? (isEn ? 'Absent' : 'غائب') : draft.coursework}
                            onChange={(e) =>
                              setCellValue(
                                st.seatNumber,
                                activeSubject.id,
                                'coursework',
                                e.target.value
                              )
                            }
                            onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'single::cw')}
                            onFocus={(e) => e.currentTarget.select()}
                            aria-label={`${isEn ? 'Coursework' : 'محصلة'} ${st.name}`}
                            className={`w-24 px-2 py-1.5 rounded-lg border text-center font-label text-label-sm tabular-nums focus:outline-none focus:ring-2 disabled:opacity-55 ${
                              errs?.cwError
                                ? 'border-red-500 bg-red-100 text-red-900 focus:ring-red-400'
                                : draft.absent
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 font-bold'
                                  : isDirty
                                    ? 'border-light-primary bg-light-primary-container/20 focus:ring-light-primary/30'
                                    : 'border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:ring-light-primary/20'
                            }`}
                          />
                          {errs?.cwError && (
                            <span className="text-[11px] text-red-700 font-body whitespace-nowrap">
                              {errs.cwError}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <input
                            ref={(el) => {
                              inputRefs.current[`${rowIdx}::single::ex`] = el;
                            }}
                            type="text"
                            inputMode="decimal"
                            disabled={!canMutateScores}
                            value={draft.absent ? (isEn ? 'Absent' : 'غائب') : draft.exam}
                            onChange={(e) =>
                              setCellValue(
                                st.seatNumber,
                                activeSubject.id,
                                'exam',
                                e.target.value
                              )
                            }
                            onKeyDown={(e) => handleCellKeyDown(e, rowIdx, 'single::ex')}
                            onFocus={(e) => e.currentTarget.select()}
                            aria-label={`${isEn ? 'Exam' : 'اختبار'} ${st.name}`}
                            className={`w-24 px-2 py-1.5 rounded-lg border text-center font-label text-label-sm tabular-nums focus:outline-none focus:ring-2 disabled:opacity-55 ${
                              errs?.exError
                                ? 'border-red-500 bg-red-100 text-red-900 focus:ring-red-400'
                                : draft.absent
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 font-bold'
                                  : isDirty
                                    ? 'border-light-primary bg-light-primary-container/20 focus:ring-light-primary/30'
                                    : 'border-light-outline-variant bg-light-surface-container-lowest focus:border-light-primary focus:ring-light-primary/20'
                            }`}
                          />
                          {errs?.exError && (
                            <span className="text-[11px] text-red-700 font-body whitespace-nowrap">
                              {errs.exError}
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-center font-label text-label-md tabular-nums whitespace-nowrap ${
                          failed ? 'text-red-700 font-bold' : 'text-light-primary'
                        }`}
                      >
                        {termTotal}
                        <span className="text-xs text-light-on-surface-variant font-normal">
                          /{maxPerTerm}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-center font-label text-label-sm tabular-nums whitespace-nowrap ${
                          failed ? 'text-red-700 font-bold' : 'text-light-on-surface'
                        }`}
                      >
                        {pct}%
                      </td>
                      <td className="px-3 py-2.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-label text-xs border ${
                            draft.absent
                              ? 'bg-amber-50 border-amber-300 text-amber-900'
                              : failed
                                ? 'bg-red-50 border-red-200 text-red-800'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}
                        >
                          {draft.absent
                            ? isEn
                              ? 'Absent'
                              : 'غائب'
                            : isEn
                              ? ratingEn
                              : ratingAr}
                        </span>
                        {persistedEv && (
                          <span className="block text-[11px] text-light-on-surface-variant mt-0.5 tabular-nums">
                            {isEn
                              ? `Year: ${persistedEv.yearTotal}`
                              : `السنوي: ${persistedEv.yearTotal}`}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          disabled={!canMutateScores}
                          onClick={() => toggleStudentAbsent(st.seatNumber, activeSubject.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-label text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            draft.absent
                              ? 'bg-amber-100 border-amber-400 text-amber-950'
                              : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          {draft.absent ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <UserX className="w-3.5 h-3.5" />
                          )}
                          <span>{isEn ? 'Absent' : 'غائب'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Clear All Confirmation Modal (replaces window.confirm) */}
      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-xl p-6 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-headline text-title-md text-light-on-surface">
                  {isEn ? 'Clear All Active Scores?' : 'تأكيد مسح جميع درجات العرض الحالي'}
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  {isEn
                    ? `This will clear scores for ${students.length} student(s) in ${
                        entryMode === 'single' ? activeSubject.name : 'all subjects'
                      } (${semester}). Changes will only take effect permanently after you click "Save All Changes".`
                    : `سيتم تفريغ درجات (${students.length}) طالب في ${
                        entryMode === 'single' ? `مادة ${activeSubject.name}` : 'جميع المواد'
                      } (${semester}). لن يُعتمد المسح نهائياً إلا بعد الضغط على "حفظ جميع التغييرات".`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
              <button
                type="button"
                onClick={handleConfirmClearAll}
                className="px-4 py-2 rounded-lg bg-red-600 text-white font-label text-label-sm hover:bg-red-700 cursor-pointer"
              >
                {isEn ? 'Yes, Clear Scores' : 'تأكيد المسح'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel / CSV Import Validation Preview Modal */}
      {importModalState && (
        <GradeImportPreviewModal
          fileName={importModalState.fileName}
          academicYear={academicYear}
          semester={semester}
          grade={grade}
          result={importModalState.result}
          saving={importSaving}
          onClose={() => setImportModalState(null)}
          onConfirm={() => {
            void commitBulkUpdates(importModalState.result.validUpdates, { fromImport: true });
          }}
        />
      )}
    </div>
  );
};
