import assert from 'node:assert/strict';
import test from 'node:test';
import { getAppreciation, getAppreciationEn } from './grading';
import {
  CURRENCY_META,
  YEMEN_GRADE_LEVELS,
  convertFromYer,
  formatMoney,
  formatYemeniPhoneDisplay,
  isValidYemeniMobile,
  localizeAppreciation,
  localizeGrade,
  localizePaymentType,
  localizeSemester,
  normalizeYemeniPhone,
} from './localization';
import { normalizePhoneForWhatsApp } from './themeDesign';

test('Yemeni Ministry of Education grading scale (Arabic & English)', () => {
  assert.equal(getAppreciation(95, false), 'ممتاز');
  assert.equal(getAppreciation(90, false), 'ممتاز');
  assert.equal(getAppreciation(89.9, false), 'جيد جداً');
  assert.equal(getAppreciation(80, false), 'جيد جداً');
  assert.equal(getAppreciation(75, false), 'جيد');
  assert.equal(getAppreciation(70, false), 'جيد');
  assert.equal(getAppreciation(69.5, false), 'مقبول');
  assert.equal(getAppreciation(50, false), 'مقبول');
  assert.equal(getAppreciation(49.9, false), 'راسب');
  assert.equal(getAppreciation(95, true), 'راسب');

  assert.equal(getAppreciationEn(92, false), 'Excellent');
  assert.equal(getAppreciationEn(84, false), 'Very Good');
  assert.equal(getAppreciationEn(72, false), 'Good');
  assert.equal(getAppreciationEn(55, false), 'Pass');
  assert.equal(getAppreciationEn(45, false), 'Fail');
  assert.equal(getAppreciationEn(92, true), 'Fail');
});

test('Yemeni phone normalization and WhatsApp formatting (+967 / 77,78,73,71,70)', () => {
  assert.equal(normalizeYemeniPhone('771234567'), '967771234567');
  assert.equal(normalizeYemeniPhone('0771234567'), '967771234567');
  assert.equal(normalizeYemeniPhone('+967 78 123 4567'), '967781234567');
  assert.equal(normalizeYemeniPhone('00967731234567'), '967731234567');
  assert.equal(normalizeYemeniPhone('711234567'), '967711234567');
  assert.equal(normalizeYemeniPhone('701234567'), '967701234567');

  assert.equal(normalizePhoneForWhatsApp('771234567'), '967771234567');
  assert.equal(normalizePhoneForWhatsApp('+967 73 456 7890'), '967734567890');
  assert.equal(normalizePhoneForWhatsApp('0789876543'), '967789876543');

  assert.equal(isValidYemeniMobile('771234567'), true);
  assert.equal(isValidYemeniMobile('+967 73 123 4567'), true);
  assert.equal(isValidYemeniMobile('0711234567'), true);
  assert.equal(isValidYemeniMobile('12345'), false);
  assert.equal(isValidYemeniMobile('0551234567'), false);

  assert.equal(formatYemeniPhoneDisplay('771234567'), '+967 771 234 567');
});

test('Currency conversion and formatting defaults to YER (ر.ي)', () => {
  assert.equal(CURRENCY_META.YER.symbolAr, 'ر.ي');
  assert.equal(convertFromYer(45000, 'YER'), 45000);
  assert.equal(formatMoney(45000, 'YER', 'ar'), '45,000 ر.ي');
  assert.equal(formatMoney(45000, 'YER', 'en'), '45,000 YER');

  const sarAmount = convertFromYer(142000, 'SAR');
  assert.equal(sarAmount, 1000);
  assert.equal(formatMoney(142000, 'SAR', 'ar'), '1,000 ر.س');
  assert.equal(formatMoney(142000, 'SAR', 'en'), '1,000 SAR');

  const usdAmount = convertFromYer(53500, 'USD');
  assert.equal(usdAmount, 100);
  assert.equal(formatMoney(53500, 'USD', 'en'), '$100');
});

test('Yemeni grade ladder covers Basic 1-9 and Secondary 10-12 Scientific/Literary', () => {
  const names = YEMEN_GRADE_LEVELS.map((g) => g.nameAr);
  assert.equal(YEMEN_GRADE_LEVELS.length, 14);
  assert.equal(names[0], 'الصف الأول الأساسي');
  assert.equal(names[8], 'الصف التاسع الأساسي');
  assert.ok(names.includes('الثالث الثانوي — علمي'));
  assert.ok(names.includes('الثالث الثانوي — أدبي'));

  assert.equal(localizeGrade('الصف الأول الأساسي', 'en'), 'Grade 1 (Basic)');
  assert.equal(localizeGrade('الثالث الثانوي — علمي', 'en'), 'Grade 12 (3rd Sec - Science)');
  assert.equal(localizeAppreciation('جيد جداً', 'en'), 'Very Good');
  assert.equal(localizePaymentType('محفظة إلكترونية', 'en'), 'Mobile Wallet');
  assert.equal(localizeSemester('all', 'ar'), 'العام الدراسي الكامل (ف1 + ف2)');
  assert.equal(localizeSemester('all', 'en'), 'Full Year (Both Semesters)');
});
