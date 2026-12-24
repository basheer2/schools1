import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAbsenteeWhatsAppHref,
  buildVoucherVerificationPayload,
  buildVoucherWhatsAppHref,
  canUsePhotoAttendance,
  computeDiaryMeritSummary,
  formatVoucherNumber,
  nextVoucherSequence,
  sanitizeAttendanceMode,
  sanitizeStudentPhotoForGender,
} from './operationsUtils.ts';
import type { DailyDiaryEntry } from '../types.ts';

test('canUsePhotoAttendance strictly forbids photo matching for female students in every mode', () => {
  assert.equal(canUsePhotoAttendance('أنثى', 'qr_only'), false);
  assert.equal(canUsePhotoAttendance('أنثى', 'male_photo_female_qr'), false);
  assert.equal(canUsePhotoAttendance('female', 'male_photo_female_qr'), false);

  assert.equal(canUsePhotoAttendance('ذكر', 'qr_only'), false);
  assert.equal(canUsePhotoAttendance('ذكر', 'male_photo_female_qr'), true);
  assert.equal(canUsePhotoAttendance('male', 'male_photo_female_qr'), true);
});

test('sanitizeStudentPhotoForGender strips photos for female students and accepts safe male data URLs', () => {
  const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ';
  assert.equal(sanitizeStudentPhotoForGender(validPng, 'أنثى'), undefined);
  assert.equal(sanitizeStudentPhotoForGender(validPng, 'female'), undefined);
  assert.equal(sanitizeStudentPhotoForGender(validPng, 'ذكر'), validPng);
  assert.equal(sanitizeStudentPhotoForGender('javascript:alert(1)', 'ذكر'), undefined);
  assert.equal(sanitizeAttendanceMode('unknown'), 'qr_only');
  assert.equal(sanitizeAttendanceMode('male_photo_female_qr'), 'male_photo_female_qr');
});

test('sequential voucher numbering generates monotonic VCH-YYYY-NNNN codes', () => {
  assert.equal(formatVoucherNumber(1, '2025 - 2026'), 'VCH-2025-0001');
  assert.equal(formatVoucherNumber(42, 2026), 'VCH-2026-0042');
  assert.equal(nextVoucherSequence([]), 1);
  assert.equal(
    nextVoucherSequence([
      { voucherNumber: 'VCH-2026-0003' },
      { voucherNumber: 'VCH-2026-0011' },
      { voucherNumber: undefined },
    ]),
    12
  );
});

test('buildVoucherVerificationPayload and WhatsApp href builders format official Arabic messages', () => {
  const payload = JSON.parse(
    buildVoucherVerificationPayload(
      {
        voucherNumber: 'VCH-2026-0007',
        paymentReference: 'REC-123',
        seatNumber: '1001',
        studentName: 'علي محمد',
        amountSar: 45000,
        paidAt: '2026-12-24',
      },
      'مدارس النور'
    )
  );
  assert.equal(payload.voucher, 'VCH-2026-0007');
  assert.equal(payload.amountYER, 45000);

  const absHref = buildAbsenteeWhatsAppHref({
    guardianPhone: '770099441',
    studentName: 'علي محمد',
    grade: 'الثالث الثانوي',
    schoolName: 'مدارس النور',
    date: '2026-12-24',
    status: 'غائب',
  });
  assert.match(absHref, /wa\.me\//);
  assert.match(decodeURIComponent(absHref), /علي محمد/);

  const vchHref = buildVoucherWhatsAppHref({
    guardianPhone: '770099441',
    schoolName: 'مدارس النور',
    voucherNumber: 'VCH-2026-0007',
    studentName: 'علي محمد',
    grade: 'الثالث الثانوي',
    academicYear: '2025 - 2026',
    amountYer: 45000,
    remainingYer: 90000,
    paymentMethodTitle: 'الكريمي',
    paidAt: '2026-12-24',
    paidTime: '09:30',
  });
  assert.match(vchHref, /wa\.me\//);
  assert.match(decodeURIComponent(vchHref), /VCH-2026-0007/);
  assert.match(decodeURIComponent(vchHref), /45,000/);
  assert.match(decodeURIComponent(vchHref), /90,000/);
});

test('computeDiaryMeritSummary totals merit points, counts tags, and deduplicates badges', () => {
  const entries: DailyDiaryEntry[] = [
    {
      id: 'd1',
      schoolName: 'مدارس النور',
      academicYear: '2025 - 2026',
      seatNumber: '1001',
      studentName: 'علي',
      grade: 'الثالث الثانوي',
      classSection: 'أ',
      date: '2026-12-24',
      tags: ['متميز ومشارك'],
      note: 'أجاب بثقة',
      meritPoints: 3,
      badge: 'نجم المشاركة',
      recordedBy: 'أ. خالد',
      recordedByRole: 'teacher',
      createdAt: '2026-12-24T08:00:00.000Z',
    },
    {
      id: 'd2',
      schoolName: 'مدارس النور',
      academicYear: '2025 - 2026',
      seatNumber: '1001',
      studentName: 'علي',
      grade: 'الثالث الثانوي',
      classSection: 'أ',
      date: '2026-12-23',
      tags: ['أنجز الواجب'],
      note: 'واجب متكامل',
      meritPoints: 2,
      badge: 'نجم المشاركة',
      recordedBy: 'أ. خالد',
      recordedByRole: 'teacher',
      createdAt: '2026-12-23T08:00:00.000Z',
    },
    {
      id: 'd3',
      schoolName: 'مدارس النور',
      academicYear: '2025 - 2026',
      seatNumber: '1001',
      studentName: 'علي',
      grade: 'الثالث الثانوي',
      classSection: 'أ',
      date: '2026-12-22',
      tags: ['تأخر صباحي'],
      note: 'تأخر 10 دقائق',
      meritPoints: -1,
      recordedBy: 'المدير',
      recordedByRole: 'principal',
      createdAt: '2026-12-22T08:00:00.000Z',
    },
  ];
  const summary = computeDiaryMeritSummary(entries);
  assert.equal(summary.totalPoints, 4);
  assert.equal(summary.positiveCount, 2);
  assert.equal(summary.warningCount, 1);
  assert.deepEqual(summary.badges, ['نجم المشاركة']);
});
