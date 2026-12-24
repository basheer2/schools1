import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSchoolBackupFilename,
  buildSchoolSlug,
  formatVideoTime,
  getPromoSceneIndex,
  PROMO_SCENES,
  sanitizeAudioSourceUrl,
  sanitizeExternalPdfUrl,
  SCHOOL_BACKUP_FORMAT,
  validateSchoolBackupPayload,
} from './platformEnhancements';

test('buildSchoolSlug and buildSchoolBackupFilename produce required timestamped filename', () => {
  assert.equal(buildSchoolSlug('alnoor.najah-edu.sa'), 'alnoor');
  assert.equal(buildSchoolSlug('Manara Academy.najah-edu.ye'), 'manara-academy');
  const fixedDate = new Date('2026-12-23T10:15:00Z');
  assert.equal(
    buildSchoolBackupFilename('alnoor.najah-edu.sa', fixedDate),
    'Najah_School_alnoor_Full_DB_2026-12-23.json'
  );
});

test('validateSchoolBackupPayload accepts valid matching school backup and summarizes counts', () => {
  const payload = {
    format: SCHOOL_BACKUP_FORMAT,
    scope: 'school',
    schoolId: 'sch-alnoor',
    schoolSlug: 'alnoor',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    exportedAt: '2026-12-23T10:00:00Z',
    students: [{ seatNumber: '204815', name: 'يوسف المنصور' }],
    schoolUsers: [
      { id: 'u1', role: 'teacher' },
      { id: 'u2', role: 'student' },
    ],
    attendanceLogs: [{ id: 'att-1' }],
    gradeFeeStructures: [{ id: 'fee-1' }],
    studentFeePayments: [{ id: 'pay-1' }, { id: 'pay-2' }],
  };

  const result = validateSchoolBackupPayload(
    payload,
    'sch-alnoor',
    'مدرسة النور النموذجية الثانوية'
  );
  assert.equal(result.valid, true);
  assert.equal(result.summary?.students, 1);
  assert.equal(result.summary?.users, 2);
  assert.equal(result.summary?.teachers, 1);
  assert.equal(result.summary?.attendanceLogs, 1);
  assert.equal(result.summary?.gradeFeeStructures, 1);
  assert.equal(result.summary?.studentFeePayments, 2);
});

test('validateSchoolBackupPayload rejects owner snapshots, cross-school files, and invalid payloads', () => {
  assert.equal(validateSchoolBackupPayload(null).valid, false);
  assert.equal(
    validateSchoolBackupPayload({ scope: 'owner', students: [], schoolUsers: [] }).valid,
    false
  );
  assert.equal(
    validateSchoolBackupPayload(
      {
        scope: 'school',
        schoolId: 'sch-other',
        schoolName: 'مدرسة أخرى',
        students: [],
        schoolUsers: [],
      },
      'sch-alnoor',
      'مدرسة النور النموذجية الثانوية'
    ).valid,
    false
  );
  assert.equal(
    validateSchoolBackupPayload(
      { scope: 'school', schoolId: 'sch-alnoor', students: 'invalid', schoolUsers: [] },
      'sch-alnoor'
    ).valid,
    false
  );
});

test('sanitizeExternalPdfUrl allows http/https and blocks unsafe schemes', () => {
  assert.equal(
    sanitizeExternalPdfUrl('https://cdn.najah-edu.ye/guide.pdf'),
    'https://cdn.najah-edu.ye/guide.pdf'
  );
  assert.equal(
    sanitizeExternalPdfUrl('http://example.com/brochure.pdf'),
    'http://example.com/brochure.pdf'
  );
  assert.equal(sanitizeExternalPdfUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalPdfUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalPdfUrl('not-a-url'), '');
  assert.equal(sanitizeExternalPdfUrl(''), '');
});

test('sanitizeAudioSourceUrl allows safe MP3 links and internal voiceover uploads only', () => {
  assert.equal(
    sanitizeAudioSourceUrl('https://cdn.najah-edu.ye/voiceover.mp3'),
    'https://cdn.najah-edu.ye/voiceover.mp3'
  );
  assert.equal(
    sanitizeAudioSourceUrl('/api/public/voiceover/promo_voiceover_123.mp3'),
    '/api/public/voiceover/promo_voiceover_123.mp3'
  );
  assert.equal(sanitizeAudioSourceUrl('/api/public/voiceover/../secret.mp3'), '');
  assert.equal(sanitizeAudioSourceUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeAudioSourceUrl('data:audio/mpeg;base64,AAA'), '');
  assert.equal(sanitizeAudioSourceUrl(''), '');
});

test('promo video scene indexing and MM:SS time formatting match 90s 8-scene timeline', () => {
  assert.equal(PROMO_SCENES.length, 8);
  assert.equal(getPromoSceneIndex(0), 0);
  assert.equal(getPromoSceneIndex(11.9), 0);
  assert.equal(getPromoSceneIndex(12), 1);
  assert.equal(getPromoSceneIndex(24), 2);
  assert.equal(getPromoSceneIndex(36), 3);
  assert.equal(getPromoSceneIndex(48), 4);
  assert.equal(getPromoSceneIndex(60), 5);
  assert.equal(getPromoSceneIndex(72), 6);
  assert.equal(getPromoSceneIndex(81), 7);
  assert.equal(getPromoSceneIndex(89.9), 7);
  assert.equal(getPromoSceneIndex(95), 7);
  assert.equal(formatVideoTime(0), '00:00');
  assert.equal(formatVideoTime(12.8), '00:12');
  assert.equal(formatVideoTime(81), '01:21');
  assert.equal(formatVideoTime(90), '01:30');
  assert.equal(formatVideoTime(120), '01:30');
});
