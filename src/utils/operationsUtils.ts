import type {
  AttendanceMode,
  DailyDiaryEntry,
  DailyDiaryTag,
  StudentFeePayment,
  StudentRecord,
} from '../types';
import { buildWhatsAppHref } from './themeDesign.ts';

export const ATTENDANCE_MODES: Array<{
  id: AttendanceMode;
  label: string;
  description: string;
}> = [
  {
    id: 'qr_only',
    label: 'التحضير بالباركود فقط لجميع الطلاب (QR / Barcode Only)',
    description: 'مسح بطاقة QR أو التحضير اليدوي من الكشف لجميع الطلاب والطالبات.',
  },
  {
    id: 'male_photo_female_qr',
    label:
      'التحضير بالصورة الشخصية للطلاب الذكور + الباركود للطالبات (Male Photo Match + Female QR Only)',
    description:
      'يسمح بمطابقة الصورة الشخصية للطلاب الذكور فقط، بينما يبقى التحضير للطالبات بالباركود أو اليدوي حصراً.',
  },
];

export function sanitizeAttendanceMode(raw: unknown): AttendanceMode {
  return raw === 'male_photo_female_qr' ? 'male_photo_female_qr' : 'qr_only';
}

export function isFemaleGender(gender: unknown): boolean {
  return gender === 'أنثى' || gender === 'female';
}

/**
 * Strict Cultural & Privacy Rule:
 * Photo/face attendance is ALWAYS forbidden for female students regardless of school settings.
 */
export function canUsePhotoAttendance(
  gender: StudentRecord['gender'] | 'male' | 'female',
  mode?: AttendanceMode
): boolean {
  if (isFemaleGender(gender)) {
    return false;
  }
  return mode === 'male_photo_female_qr';
}

/**
 * Validates and sanitizes an optional profile photo.
 * Strictly strips any photo when the student is female.
 */
export function sanitizeStudentPhotoForGender(
  photoDataUrl: unknown,
  gender: StudentRecord['gender'] | 'male' | 'female'
): string | undefined {
  if (isFemaleGender(gender)) {
    return undefined;
  }
  if (typeof photoDataUrl !== 'string') return undefined;
  const trimmed = photoDataUrl.trim();
  if (!trimmed) return undefined;
  if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) {
    return undefined;
  }
  // Cap at ~600KB base64 payload to keep JSON snapshots lightweight
  if (trimmed.length > 620_000) {
    return undefined;
  }
  return trimmed;
}

export const DIARY_TAG_META: Record<
  DailyDiaryTag,
  {
    label: DailyDiaryTag;
    defaultMerit: number;
    tone: 'positive' | 'neutral' | 'warning' | 'negative';
    badgeSuggestion?: string;
  }
> = {
  'متميز ومشارك': {
    label: 'متميز ومشارك',
    defaultMerit: 3,
    tone: 'positive',
    badgeSuggestion: 'نجم المشاركة',
  },
  'أنجز الواجب': {
    label: 'أنجز الواجب',
    defaultMerit: 2,
    tone: 'positive',
    badgeSuggestion: 'منضبط دراسياً',
  },
  'لم يحل الواجب': {
    label: 'لم يحل الواجب',
    defaultMerit: -1,
    tone: 'warning',
  },
  'تأخر صباحي': {
    label: 'تأخر صباحي',
    defaultMerit: -1,
    tone: 'warning',
  },
  'ملاحظة سلوكية': {
    label: 'ملاحظة سلوكية',
    defaultMerit: -2,
    tone: 'negative',
  },
};

export const DIARY_BADGES = [
  'نجم المشاركة',
  'منضبط دراسياً',
  'خلق رفيع',
  'مثابر متفوق',
  'قائد الصف',
  'تحسن ملحوظ',
] as const;

export const DIARY_ALL_TAGS: DailyDiaryTag[] = [
  'متميز ومشارك',
  'أنجز الواجب',
  'لم يحل الواجب',
  'تأخر صباحي',
  'ملاحظة سلوكية',
];

export function computeDiaryMeritSummary(entries: DailyDiaryEntry[]): {
  totalPoints: number;
  positiveCount: number;
  warningCount: number;
  badges: string[];
} {
  let totalPoints = 0;
  let positiveCount = 0;
  let warningCount = 0;
  const badgeSet = new Set<string>();

  for (const e of entries) {
    totalPoints += Number(e.meritPoints) || 0;
    if ((Number(e.meritPoints) || 0) > 0) positiveCount += 1;
    if ((Number(e.meritPoints) || 0) < 0) warningCount += 1;
    if (e.badge && e.badge.trim()) {
      badgeSet.add(e.badge.trim());
    }
  }

  return {
    totalPoints,
    positiveCount,
    warningCount,
    badges: Array.from(badgeSet),
  };
}

export function formatVoucherNumber(sequence: number, year?: string | number): string {
  const safeYear = String(year || new Date().getFullYear()).match(/\d{4}/)?.[0] || String(new Date().getFullYear());
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `VCH-${safeYear}-${String(safeSeq).padStart(4, '0')}`;
}

export function nextVoucherSequence(
  existingPayments: Array<Pick<StudentFeePayment, 'voucherNumber'>>
): number {
  let maxSeq = 0;
  for (const p of existingPayments) {
    const raw = p.voucherNumber || '';
    const match = raw.match(/(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  return maxSeq + 1;
}

export function buildVoucherVerificationPayload(
  payment: Pick<
    StudentFeePayment,
    'voucherNumber' | 'paymentReference' | 'seatNumber' | 'studentName' | 'amountSar' | 'paidAt'
  >,
  schoolName: string
): string {
  return JSON.stringify({
    type: 'NAJAH_PAYMENT_VOUCHER',
    school: schoolName,
    voucher: payment.voucherNumber || payment.paymentReference,
    seat: payment.seatNumber,
    student: payment.studentName,
    amountYER: payment.amountSar,
    date: payment.paidAt,
  });
}

export function buildAbsenteeWhatsAppHref(params: {
  guardianPhone: string;
  studentName: string;
  grade: string;
  schoolName: string;
  date: string;
  status: 'غائب' | 'متأخر';
  arrivalTime?: string;
}): string {
  const statusPhrase =
    params.status === 'متأخر'
      ? `تأخر عن الحضور الصباحي${params.arrivalTime ? ` (وصل الساعة ${params.arrivalTime})` : ''}`
      : 'تغيب عن الحضور اليوم';
  const msg = [
    `السلام عليكم ولي أمر الطالب/ة *${params.studentName}*`,
    `الصف: ${params.grade}`,
    `نفيدكم من إدارة *${params.schoolName}* بأن الطالب/ة ${statusPhrase} بتاريخ ${params.date}.`,
    'نرجو التكرم بالتواصل مع إدارة المدرسة للاطمئنان وتوضيح السبب.',
  ].join('\n');
  return buildWhatsAppHref(params.guardianPhone, msg);
}

export function buildVoucherWhatsAppHref(params: {
  guardianPhone: string;
  schoolName: string;
  voucherNumber: string;
  studentName: string;
  grade: string;
  academicYear: string;
  amountYer: number;
  remainingYer: number;
  paymentMethodTitle: string;
  paidAt: string;
  paidTime?: string;
}): string {
  const formattedPaid = params.amountYer.toLocaleString('en-US');
  const formattedRem = Math.max(0, params.remainingYer).toLocaleString('en-US');
  const msg = [
    `*سند قبض مالي رسمي — ${params.schoolName}*`,
    `رقم السند: *#${params.voucherNumber}*`,
    `التاريخ: ${params.paidAt}${params.paidTime ? ` الساعة ${params.paidTime}` : ''}`,
    `اسم الطالب/ة: ${params.studentName} (${params.grade})`,
    `العام الدراسي: ${params.academicYear}`,
    `المبلغ المدفوع: *${formattedPaid} ر.ي*`,
    `طريقة الدفع: ${params.paymentMethodTitle}`,
    `الرصيد المتبقي: *${formattedRem} ر.ي*`,
    'شكراً لتعاونكم المستمر.',
  ].join('\n');
  return buildWhatsAppHref(params.guardianPhone, msg);
}

export function playAttendanceChime(kind: 'success' | 'warning' = 'success'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'success' ? 660 : 420, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      kind === 'success' ? 880 : 340,
      ctx.currentTime + 0.14
    );
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Graceful no-op when browser blocks audio
  }
}
