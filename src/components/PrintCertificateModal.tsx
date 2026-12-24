import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { HistoricalTranscript, StudentEvaluation, StudentRecord } from '../types';
import {
  FULL_YEAR_OPTION_LABEL_AR,
  computeCertificateSummary,
  getSubjectRatingAr,
} from '../utils/assessmentCalc';
import { evaluateSubject } from '../utils/grading';

interface PrintCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  student?: StudentRecord;
  evaluation?: StudentEvaluation | null;
  transcript?: HistoricalTranscript | null;
  termPassThreshold?: number;
  selectedSemester?: string;
}

export const PrintCertificateModal: React.FC<PrintCertificateModalProps> = ({
  isOpen,
  onClose,
  student,
  evaluation,
  transcript,
  termPassThreshold = 25,
  selectedSemester = 'all',
}) => {
  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('printing-certificate');
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!isOpen) return null;

  const handlePrint = () => {
    document.body.classList.add('printing-certificate');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('printing-certificate');
    }, 600);
  };

  const fallbackSubjects = student
    ? student.subjects.map((s) => evaluateSubject(s, termPassThreshold))
    : [];
  const subjects = evaluation?.subjects ?? fallbackSubjects;
  const summary = computeCertificateSummary(subjects, selectedSemester, termPassThreshold);
  const rankLabel = evaluation?.rankLabel ?? '—';
  const certificateHeading = summary.isSingleSemester
    ? `كشف درجات الطالب الرسمي — ${selectedSemester}`
    : FULL_YEAR_OPTION_LABEL_AR;

  const modalContent = (
    <div
      id="certificate-print-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/60 backdrop-blur-xs p-2 sm:p-gutter-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="certificate-modal-title"
    >
      <div className="w-full max-w-4xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden my-auto">
        <header className="px-gutter-lg py-gutter-md bg-light-primary text-light-on-primary flex items-center justify-between no-print">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              picture_as_pdf
            </span>
            <h2 id="certificate-modal-title" className="font-title text-title-lg">
              معاينة الشهادة الرسمية للطباعة (PDF)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة المعاينة"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-light-on-primary hover:bg-white/15 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <div className="p-3 sm:p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md sm:gap-gutter-lg bg-light-surface-container-lowest">
          <div
            id="certificate-print-sheet"
            className="cert-compact-pad border-2 border-light-primary/25 rounded-lg p-3 sm:p-gutter-lg flex flex-col gap-3 sm:gap-gutter-md bg-light-surface"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-outline-variant pb-gutter-md">
              <div className="flex flex-col">
                <span className="font-title text-title-lg text-light-primary">
                  منصة نجاح التعليمية — {transcript ? transcript.school : student?.schoolName}
                </span>
                <span className="font-label text-label-md text-light-on-surface mt-0.5">
                  {certificateHeading}
                </span>
              </div>
              <div className="text-left">
                <span className="block font-label text-label-sm text-light-on-surface-variant">
                  الرقم المرجعي
                </span>
                <span className="font-label text-label-md text-light-primary tabular-nums">
                  {transcript ? transcript.verificationCode : `VER-2026-${student?.seatNumber}`}
                </span>
              </div>
            </div>

            {transcript ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md py-gutter-sm">
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    اسم الطالب
                  </span>
                  <span className="font-title text-title-md text-light-on-surface">
                    {student?.name || 'الطالب المعتمد'}
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    الرقم الأكاديمي
                  </span>
                  <span className="font-title text-title-md text-light-primary tabular-nums">
                    {student?.academicId || transcript.verificationCode}
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    العام الدراسي
                  </span>
                  <span className="font-title text-title-md text-light-on-surface tabular-nums">
                    {transcript.year}
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    الصف الدراسي
                  </span>
                  <span className="font-title text-title-md text-light-on-surface">
                    {transcript.grade}
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    النسبة المئوية المعتمدة
                  </span>
                  <span className="font-headline text-headline-md text-light-secondary tabular-nums">
                    {transcript.percentage}%
                  </span>
                </div>
                <div>
                  <span className="block font-label text-label-sm text-light-on-surface-variant">
                    النتيجة النهائية
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm mt-1">
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span>{transcript.status}</span>
                  </span>
                </div>
              </div>
            ) : student ? (
              <div className="flex flex-col gap-gutter-md">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-md">
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      اسم الطالب
                    </span>
                    <span className="font-title text-title-md text-light-on-surface">
                      {student.name}
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      رقم الجلوس
                    </span>
                    <span className="font-title text-title-md text-light-primary tabular-nums">
                      {student.seatNumber}
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      الصف / العام الدراسي
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface">
                      {student.grade} ({student.academicYear})
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      {summary.isSingleSemester ? 'المجموع الفصلي' : 'المجموع السنوي الكلي'}
                    </span>
                    <span className="font-title text-title-md text-light-primary tabular-nums">
                      {summary.totalScore} / {summary.maxScore}
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      {summary.isSingleSemester ? 'النسبة الفصلية' : 'النسبة المئوية النهائية'}
                    </span>
                    <span className="font-title text-title-md text-light-secondary tabular-nums">
                      {summary.percentage}%
                    </span>
                  </div>
                  <div>
                    <span className="block font-label text-label-sm text-light-on-surface-variant">
                      التقدير العام والترتيب
                    </span>
                    <span
                      className={`font-title text-title-md ${
                        summary.overallPassed ? 'text-light-secondary' : 'text-error'
                      }`}
                    >
                      {summary.appreciationAr} · {rankLabel}
                    </span>
                  </div>
                </div>

                {/* Official Certificate Grades Table (NO internal monthly sub-scores shown; zero horizontal scroll) */}
                <div className="w-full overflow-hidden rounded border border-light-outline-variant bg-light-surface-container-lowest">
                  {summary.isSingleSemester ? (
                    <table className="w-full table-fixed text-right border-collapse">
                      <thead className="bg-light-surface-container-low">
                        <tr>
                          <th className="w-[28%] px-1.5 sm:px-2.5 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs border-b border-light-outline-variant leading-tight">
                            المادة الدراسية
                          </th>
                          <th className="w-[18%] px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs border-b border-light-outline-variant text-center leading-tight">
                            المحصلة (20)
                          </th>
                          <th className="w-[18%] px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs border-b border-light-outline-variant text-center leading-tight">
                            الاختبار (30)
                          </th>
                          <th className="w-[18%] px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs border-b border-light-outline-variant text-light-primary text-center leading-tight">
                            المجموع (50)
                          </th>
                          <th className="w-[18%] px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs border-b border-light-outline-variant text-center leading-tight">
                            التقدير
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {subjects.map((s) => {
                          const cw = summary.isTerm1 ? s.term1Coursework : s.term2Coursework;
                          const ex = summary.isTerm1 ? s.term1Exam : s.term2Exam;
                          const tot = summary.isTerm1 ? s.term1Total : s.term2Total;
                          const passed = summary.isTerm1 ? s.term1Passed : s.term2Passed;
                          return (
                            <tr key={s.id} className={!passed ? 'bg-error-container/20' : ''}>
                              <td className="px-1.5 sm:px-2.5 py-1.5 sm:py-2 font-body text-[11px] sm:text-xs md:text-sm font-medium break-words">
                                {s.name}
                              </td>
                              <td className="px-1 sm:px-2 py-1.5 sm:py-2 font-body text-[11px] sm:text-xs md:text-sm text-center tabular-nums">
                                {cw}
                              </td>
                              <td className="px-1 sm:px-2 py-1.5 sm:py-2 font-body text-[11px] sm:text-xs md:text-sm text-center tabular-nums">
                                {ex}
                              </td>
                              <td
                                className={`px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[11px] sm:text-xs md:text-sm text-center tabular-nums ${
                                  passed ? 'text-light-primary' : 'text-error font-bold'
                                }`}
                              >
                                {tot}
                              </td>
                              <td
                                className={`px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs text-center break-words ${
                                  passed ? 'text-light-secondary' : 'text-error font-bold'
                                }`}
                              >
                                {getSubjectRatingAr(tot, 50, passed)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full table-fixed text-right border-collapse">
                      <thead className="bg-light-surface-container-low">
                        <tr>
                          <th className="w-[21%] px-1 sm:px-2 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant leading-tight">
                            المادة
                          </th>
                          <th className="w-[13%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-center leading-tight">
                            ف1 (50)
                          </th>
                          <th className="w-[13%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-center leading-tight">
                            محصلة ف2 (20)
                          </th>
                          <th className="w-[13%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-center leading-tight">
                            اختبار ف2 (30)
                          </th>
                          <th className="w-[13%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-light-primary text-center leading-tight">
                            ف2 (50)
                          </th>
                          <th className="w-[13%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-light-primary text-center leading-tight">
                            النهائي (100)
                          </th>
                          <th className="w-[14%] px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs border-b border-light-outline-variant text-center leading-tight">
                            التقدير
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {subjects.map((s) => (
                          <tr key={s.id} className={!s.passed ? 'bg-error-container/20' : ''}>
                            <td className="px-1 sm:px-2 py-1.5 sm:py-2 font-body text-[10px] sm:text-xs md:text-sm font-medium break-words">
                              {s.name}
                            </td>
                            <td
                              className={`px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-body text-[10px] sm:text-xs md:text-sm text-center tabular-nums ${
                                !s.term1Passed ? 'text-error font-bold' : ''
                              }`}
                            >
                              {s.term1Total}
                            </td>
                            <td className="px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-body text-[10px] sm:text-xs md:text-sm text-center tabular-nums">
                              {s.term2Coursework}
                            </td>
                            <td className="px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-body text-[10px] sm:text-xs md:text-sm text-center tabular-nums">
                              {s.term2Exam}
                            </td>
                            <td
                              className={`px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs md:text-sm text-center tabular-nums ${
                                s.term2Passed ? 'text-light-primary' : 'text-error font-bold'
                              }`}
                            >
                              {s.term2Total}
                            </td>
                            <td className="px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[10px] sm:text-xs md:text-sm text-center tabular-nums font-bold">
                              {s.yearTotal}
                            </td>
                            <td
                              className={`px-0.5 sm:px-1.5 py-1.5 sm:py-2 font-label text-[9px] sm:text-[11px] md:text-xs text-center break-words ${
                                s.passed ? 'text-light-secondary' : 'text-error font-bold'
                              }`}
                            >
                              {getSubjectRatingAr(s.yearTotal, 100, s.passed)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Final Annual / Semester Summary Footer */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {summary.isSingleSemester ? 'المجموع الفصلي' : 'المجموع السنوي الكلي'}
                    </span>
                    <strong className="font-title text-title-md text-light-primary tabular-nums">
                      {summary.totalScore} / {summary.maxScore}
                    </strong>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {summary.isSingleSemester ? 'النسبة المئوية' : 'النسبة المئوية النهائية'}
                    </span>
                    <strong className="font-title text-title-md text-light-secondary tabular-nums">
                      {summary.percentage}%
                    </strong>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      التقدير العام
                    </span>
                    <strong
                      className={`font-title text-title-md ${
                        summary.overallPassed ? 'text-light-secondary' : 'text-error'
                      }`}
                    >
                      {summary.appreciationAr}
                    </strong>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      حالة النتيجة
                    </span>
                    <strong
                      className={`font-label text-label-md font-bold ${
                        summary.overallPassed ? 'text-emerald-700' : 'text-error'
                      }`}
                    >
                      {summary.isSingleSemester
                        ? summary.overallPassed
                          ? 'ناجح'
                          : 'راسب'
                        : summary.annualStatusAr}
                    </strong>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2 text-light-on-surface-variant font-body text-body-sm">
              <span>توقيع الكنترول الإلكتروني المعتمد — حد النجاح {termPassThreshold} من 50 لكل فصل</span>
              <span>منصة نجاح التعليمية © 2026</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-gutter-sm no-print">
            <button
              type="button"
              onClick={onClose}
              className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-lg shadow-sm hover:bg-light-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                print
              </span>
              <span>طباعة الشهادة / حفظ PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
