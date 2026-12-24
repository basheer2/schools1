import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer, QrCode, Search, ShieldCheck } from 'lucide-react';
import type { StudentRecord } from '../types';
import { buildStudentIdQrPayload } from '../utils/schoolUtilities';
import { useLocale } from '../contexts/LocaleContext';

interface SingleStudentIdCardProps {
  student: StudentRecord;
  schoolName: string;
  schoolSubdomain?: string;
  academicYear?: string;
  schoolLogoUrl?: string;
  compact?: boolean;
}

export const SingleStudentIdCard: React.FC<SingleStudentIdCardProps> = ({
  student,
  schoolName,
  schoolSubdomain,
  academicYear = '2025 - 2026',
  schoolLogoUrl,
  compact = false,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const payload = buildStudentIdQrPayload({
    schoolSubdomain,
    schoolName,
    seatNumber: student.seatNumber,
    academicId: student.academicId,
    grade: student.grade,
  });

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload]);

  return (
    <article
      className={`break-inside-avoid rounded-2xl border-2 border-light-primary/30 bg-white overflow-hidden shadow-md flex flex-col ${
        compact ? 'w-full max-w-[400px]' : 'w-full max-w-[420px]'
      }`}
    >
      {/* Top School Banner */}
      <div className="bg-gradient-to-l from-[#0f4c5c] via-[#126273] to-[#1e3a5f] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {schoolLogoUrl ? (
            <img
              src={schoolLogoUrl}
              alt={schoolName}
              className="w-10 h-10 rounded-lg bg-white p-0.5 object-contain shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                school
              </span>
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] text-white/80 font-medium truncate">
              {isEn ? 'Official Student ID Card' : 'البطاقة المدرسية الرسمية للطالب'}
            </span>
            <h3 className="text-[14px] font-bold leading-snug truncate">{schoolName}</h3>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-white/20 text-[10px] font-bold tabular-nums shrink-0">
          {academicYear}
        </span>
      </div>

      {/* Card Body */}
      <div className="p-4 flex items-center gap-3.5 justify-between">
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase">
              {isEn ? 'Student Name' : 'اسم الطالب'}
            </span>
            <div className="text-[15px] font-extrabold text-slate-900 leading-tight truncate">
              {student.name}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 mt-1">
            <div>
              <span className="text-[10px] text-slate-500 block">
                {isEn ? 'Seat No.' : 'رقم الجلوس'}
              </span>
              <span className="text-[13px] font-bold text-[#0f4c5c] tabular-nums">
                {student.seatNumber}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 block">
                {isEn ? 'Academic ID' : 'الرقم الأكاديمي'}
              </span>
              <span className="text-[12px] font-bold text-slate-800 tabular-nums truncate block">
                {student.academicId}
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-[10px] text-slate-500 block">
                {isEn ? 'Grade & Section' : 'الصف والشعبة'}
              </span>
              <span className="text-[12px] font-bold text-slate-800">
                {student.grade} — {isEn ? 'Section' : 'شعبة'} ({student.classSection})
              </span>
            </div>
          </div>
        </div>

        {/* Scannable QR Box */}
        <div className="flex flex-col items-center gap-1 shrink-0 p-2 rounded-xl border border-slate-200 bg-slate-50">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${isEn ? 'QR Code for' : 'رمز QR للطالب'} ${student.name}`}
              className="w-[88px] h-[88px] rounded bg-white"
            />
          ) : (
            <div className="w-[88px] h-[88px] rounded bg-slate-200 flex items-center justify-center">
              <QrCode className="w-8 h-8 text-slate-500" aria-hidden="true" />
            </div>
          )}
          <span className="text-[9px] font-bold text-slate-600 flex items-center gap-0.5">
            <ShieldCheck className="w-3 h-3 text-emerald-600" aria-hidden="true" />
            {isEn ? 'Verified QR' : 'تحقق QR'}
          </span>
        </div>
      </div>

      {/* Footer */}
      <div className="bg-slate-50 border-t border-slate-200 px-4 py-2 flex items-center justify-between text-[10px] text-slate-600">
        <span className="truncate">
          {isEn ? 'Guardian:' : 'ولي الأمر:'} {student.guardian?.phone || '—'}
        </span>
        <span className="font-bold text-[#0f4c5c] shrink-0" dir="ltr">
          {schoolSubdomain || 'najah-edu'}
        </span>
      </div>
    </article>
  );
};

interface StudentIdCardDirectoryProps {
  students: StudentRecord[];
  schoolName: string;
  schoolSubdomain?: string;
  academicYear?: string;
  schoolLogoUrl?: string;
}

export const StudentIdCardDirectory: React.FC<StudentIdCardDirectoryProps> = ({
  students,
  schoolName,
  schoolSubdomain,
  academicYear,
  schoolLogoUrl,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';
  const [gradeFilter, setGradeFilter] = useState('all');
  const [search, setSearch] = useState('');

  const grades = Array.from(new Set(students.map((s) => s.grade)));
  const filtered = students.filter((s) => {
    if (gradeFilter !== 'all' && s.grade !== gradeFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.seatNumber.toLowerCase().includes(q) ||
        s.academicId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <section className="flex flex-col gap-5">
      <div className="no-print bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface flex items-center gap-2">
              <QrCode className="w-5 h-5 text-light-primary" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Student ID Card Generator (QR)'
                  : 'إصدار وطباعة بطاقات الطلاب الذكية (QR)'}
              </span>
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              {isEn
                ? 'Generate official student identity cards containing seat numbers, branding, and scannable QR codes.'
                : 'بطاقات مدرسية رسمية تتضمن بيانات الطالب، شعار المدرسة، رقم الجلوس، ورمز QR قابل للمسح للتحقق والحضور.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-md cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{isEn ? 'Print ID Cards' : 'طباعة البطاقات (A4)'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-light-on-surface-variant absolute top-1/2 -translate-y-1/2 start-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isEn
                  ? 'Search by name, seat no., or ID...'
                  : 'ابحث باسم الطالب أو رقم الجلوس أو الرقم الأكاديمي...'
              }
              className="w-full ps-9 pe-3 py-2.5 min-h-[44px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
            />
          </div>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            aria-label={isEn ? 'Filter by grade' : 'تصفية حسب الصف'}
            className="w-full px-3 py-2.5 min-h-[44px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary"
          >
            <option value="all">{isEn ? 'All Grades' : 'جميع الصفوف الدراسية'}</option>
            {grades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center font-body text-body-md text-light-on-surface-variant">
          {isEn
            ? 'No students match the selected filter.'
            : 'لا يوجد طلاب مطابقون لمعايير البحث الحالية.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3 justify-items-center">
          {filtered.map((student) => (
            <SingleStudentIdCard
              key={student.seatNumber}
              student={student}
              schoolName={schoolName}
              schoolSubdomain={schoolSubdomain}
              academicYear={academicYear}
              schoolLogoUrl={schoolLogoUrl}
            />
          ))}
        </div>
      )}
    </section>
  );
};
