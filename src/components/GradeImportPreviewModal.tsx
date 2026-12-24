import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  X,
  XCircle,
} from 'lucide-react';
import { useLocale } from '../contexts/LocaleContext';
import type { GradeImportValidationResult } from '../utils/gradeImportExport';

interface GradeImportPreviewModalProps {
  fileName: string;
  academicYear: string;
  semester: string;
  grade: string;
  result: GradeImportValidationResult;
  saving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const GradeImportPreviewModal: React.FC<GradeImportPreviewModalProps> = ({
  fileName,
  academicYear,
  semester,
  grade,
  result,
  saving,
  onConfirm,
  onClose,
}) => {
  const { isEn } = useLocale();
  const [filterMode, setFilterMode] = useState<'all' | 'issues'>('all');

  const visibleRows = useMemo(() => {
    if (filterMode === 'issues') {
      return result.rowPreview.filter((r) => r.status !== 'valid');
    }
    return result.rowPreview;
  }, [result.rowPreview, filterMode]);

  const canSave = result.validUpdates.length > 0 && !saving;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Grade Import Preview' : 'معاينة استيراد الدرجات'}
    >
      <div className="w-full max-w-5xl max-h-[90vh] rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-light-outline-variant flex items-start justify-between gap-4 bg-light-surface-container-low/60">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-light-primary/10 text-light-primary flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-headline text-title-md text-light-on-surface truncate">
                {isEn ? 'Smart Excel/CSV Import Preview' : 'معاينة وتدقيق ملف استيراد الدرجات'}
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate mt-0.5">
                {fileName} · {grade} · {semester} · {academicYear}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={isEn ? 'Close preview' : 'إغلاق المعاينة'}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Validation Summary KPIs */}
        <div className="px-5 py-4 border-b border-light-outline-variant grid grid-cols-2 sm:grid-cols-4 gap-3 bg-light-surface-container-lowest">
          <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-low/60 px-3.5 py-2.5">
            <div className="font-label text-label-sm text-light-on-surface-variant">
              {isEn ? 'Total Rows' : 'إجمالي الصفوف'}
            </div>
            <div className="font-headline text-headline-sm tabular-nums text-light-on-surface mt-0.5">
              {result.summary.totalRows}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
            <div className="font-label text-label-sm text-emerald-800">
              {isEn ? 'Valid Subject Updates' : 'سجلات مواد صالحة'}
            </div>
            <div className="font-headline text-headline-sm tabular-nums text-emerald-900 mt-0.5">
              {result.summary.validCellUpdates}
            </div>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2.5">
            <div className="font-label text-label-sm text-red-800">
              {isEn ? 'Errors (Score / Seat)' : 'أخطاء (درجة / جلوس)'}
            </div>
            <div className="font-headline text-headline-sm tabular-nums text-red-900 mt-0.5">
              {result.summary.outOfRangeErrors + result.summary.unmatchedSeatErrors}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
            <div className="font-label text-label-sm text-amber-800">
              {isEn ? 'Empty / Absent' : 'فارغة / غائب'}
            </div>
            <div className="font-headline text-headline-sm tabular-nums text-amber-900 mt-0.5">
              {result.summary.missingValueWarnings}{' '}
              <span className="font-body text-body-sm text-amber-700">
                / {result.summary.absentCount}
              </span>
            </div>
          </div>
        </div>

        {/* Notice banner if errors exist */}
        {result.summary.errorRows > 0 && (
          <div className="mx-5 mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-900 flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="font-body text-body-sm leading-relaxed">
              {isEn
                ? `Found ${result.summary.errorRows} row(s) with errors (exceeding max mark, invalid number, or unmatched seat number). Invalid cells will be skipped automatically when saving valid grades.`
                : `تم اكتشاف ${result.summary.errorRows} صف/صفوف تحتوي على أخطاء (درجة تتجاوز العظمى أو غير رقمية أو رقم جلوس غير مطابق). عند الاعتماد سيتم حفظ الدرجات الصالحة فقط وتجاهل الخلايا الخاطئة.`}
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-light-outline-variant bg-light-surface-container-low p-0.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-md font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === 'all'
                  ? 'bg-light-surface-container-lowest text-light-primary shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {isEn
                ? `All Rows (${result.rowPreview.length})`
                : `جميع الصفوف (${result.rowPreview.length})`}
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('issues')}
              className={`px-3 py-1.5 rounded-md font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === 'issues'
                  ? 'bg-light-surface-container-lowest text-red-700 shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {isEn
                ? `Issues Only (${result.summary.errorRows + result.summary.warningRows})`
                : `الأخطاء والتنبيهات فقط (${result.summary.errorRows + result.summary.warningRows})`}
            </button>
          </div>

          <span className="font-body text-body-sm text-light-on-surface-variant">
            {isEn
              ? 'Tip: Type "Absent" or "غائب" in Excel to mark an absent student.'
              : 'ملاحظة: يتم التعرف تلقائياً على كلمة "غائب" أو "غ" في الملف.'}
          </span>
        </div>

        {/* Preview Table */}
        <div className="px-5 pb-4 overflow-y-auto flex-1 min-h-[200px]">
          <div className="w-full overflow-x-auto rounded-xl border border-light-outline-variant">
            <table className="w-full text-start border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">
                    {isEn ? 'Row' : 'الصف'}
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">
                    {isEn ? 'Seat No.' : 'رقم الجلوس'}
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">
                    {isEn ? 'Student Name' : 'اسم الطالب'}
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">
                    {isEn ? 'Status' : 'الحالة'}
                  </th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">
                    {isEn ? 'Updates / Details' : 'ملخص الدرجات / الملاحظات'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant bg-light-surface-container-lowest">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant"
                    >
                      {isEn
                        ? 'No rows match the selected filter.'
                        : 'لا توجد صفوف مطابقة للتصفية الحالية.'}
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr
                      key={`${row.rowNumber}-${row.seatNumber}`}
                      className={
                        row.status === 'error'
                          ? 'bg-red-50/70'
                          : row.status === 'warning'
                            ? 'bg-amber-50/50'
                            : ''
                      }
                    >
                      <td className="px-3 py-2.5 font-body text-body-sm tabular-nums text-light-on-surface-variant whitespace-nowrap">
                        #{row.rowNumber}
                      </td>
                      <td className="px-3 py-2.5 font-label text-label-sm tabular-nums text-light-primary whitespace-nowrap">
                        {row.seatNumber}
                      </td>
                      <td className="px-3 py-2.5 font-body text-body-sm text-light-on-surface whitespace-nowrap">
                        {row.studentName}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {row.status === 'valid' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-label text-label-sm">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            {isEn ? 'Ready' : 'سليم'}
                          </span>
                        )}
                        {row.status === 'warning' && (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-label text-label-sm">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {isEn ? 'Warning' : 'تنبيه'}
                          </span>
                        )}
                        {row.status === 'error' && (
                          <span className="inline-flex items-center gap-1 text-red-700 font-label text-label-sm">
                            <XCircle className="w-4 h-4 shrink-0" />
                            {isEn ? 'Error' : 'خطأ'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-body text-body-sm text-light-on-surface min-w-[260px]">
                        {row.errors.length > 0 && (
                          <ul className="space-y-0.5 text-red-700 mb-1">
                            {row.errors.map((err, i) => (
                              <li key={i}>• {err}</li>
                            ))}
                          </ul>
                        )}
                        {row.warnings.length > 0 && (
                          <ul className="space-y-0.5 text-amber-800 mb-1">
                            {row.warnings.slice(0, 3).map((warn, i) => (
                              <li key={i}>• {warn}</li>
                            ))}
                            {row.warnings.length > 3 && (
                              <li>
                                •{' '}
                                {isEn
                                  ? `+${row.warnings.length - 3} more empty cells`
                                  : `+${row.warnings.length - 3} خلايا فارغة أخرى`}
                              </li>
                            )}
                          </ul>
                        )}
                        {row.updates.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-0.5">
                            {row.updates.slice(0, 5).map((u) => (
                              <span
                                key={u.subjectId}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-xs tabular-nums"
                              >
                                <span className="font-label">{u.subjectName}:</span>
                                {u.absent ? (
                                  <span className="text-red-700 font-bold">
                                    {isEn ? 'Absent' : 'غائب'}
                                  </span>
                                ) : (
                                  <span>
                                    {u.coursework !== undefined ? u.coursework : '—'} /{' '}
                                    {u.exam !== undefined ? u.exam : '—'}
                                  </span>
                                )}
                              </span>
                            ))}
                            {row.updates.length > 5 && (
                              <span className="text-xs text-light-on-surface-variant self-center">
                                +{row.updates.length - 5}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-light-outline-variant bg-light-surface-container-low/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            {result.validUpdates.length > 0
              ? isEn
                ? `${result.validUpdates.length} valid subject record(s) ready to save.`
                : `${result.validUpdates.length} سجل درجة صالح جاهز للاعتماد والحفظ الفوري.`
              : isEn
                ? 'No valid scores to save. Please fix errors and re-upload.'
                : 'لا توجد درجات صالحة للحفظ. يرجى تصحيح الأخطاء وإعادة رفع الملف.'}
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={!canSave}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isEn ? 'Approve & Save Grades' : 'اعتماد وحفظ الدرجات'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
