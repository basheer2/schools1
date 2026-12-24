import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterDirectorySchools,
  inferSchoolGovernorate,
  recommendSubscriptionPlan,
  validateAdmissionPayload,
} from './portalEnhancements';
import type { PublicSchoolSummary, SubscriptionPlanConfig } from '../types';

const SAMPLE_SCHOOLS: PublicSchoolSummary[] = [
  {
    id: 's1',
    name: 'مدرسة النور النموذجية الثانوية',
    subdomain: 'alnoor.najah-edu.sa',
    status: 'active',
    resultsPublished: true,
    governorate: 'صنعاء',
    locationLabel: 'صنعاء — حي حدة',
  },
  {
    id: 's2',
    name: 'أكاديمية المجد الدولية — عدن',
    subdomain: 'almajd.najah-edu.sa',
    status: 'active',
    resultsPublished: true,
    locationLabel: 'عدن — خور مكسر',
  },
  {
    id: 's3',
    name: 'مدارس الإيمان الحديثة',
    subdomain: 'iman.najah-edu.sa',
    status: 'active',
    resultsPublished: false,
    governorate: 'تعز',
    locationLabel: 'تعز — شارع جمال',
  },
];

const SAMPLE_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'p1',
    name: 'التأسيس',
    priceSar: 150000,
    durationLabel: 'سنوي',
    maxStudents: 350,
    features: [],
    active: true,
  },
  {
    id: 'p2',
    name: 'التميز',
    priceSar: 320000,
    durationLabel: 'سنوي',
    maxStudents: 1200,
    features: [],
    highlighted: true,
    active: true,
  },
  {
    id: 'p3',
    name: 'المؤسسات',
    priceSar: 580000,
    durationLabel: 'سنوي',
    maxStudents: 5000,
    unlimitedStudents: true,
    features: [],
    active: true,
  },
];

test('inferSchoolGovernorate maps Yemeni cities properly', () => {
  assert.equal(inferSchoolGovernorate('مدرسة النور', 'تعز — الحوبان'), 'تعز');
  assert.equal(inferSchoolGovernorate('أكاديمية المجد — عدن', ''), 'عدن');
  assert.equal(inferSchoolGovernorate('مدارس الساحل', 'المكلا — فوه'), 'حضرموت');
  assert.equal(inferSchoolGovernorate('مدرسة نموذجية', ''), 'صنعاء');
});

test('filterDirectorySchools filters by name and governorate', () => {
  assert.equal(filterDirectorySchools(SAMPLE_SCHOOLS, '', 'الكل').length, 3);
  assert.equal(filterDirectorySchools(SAMPLE_SCHOOLS, '', 'عدن').length, 1);
  assert.equal(filterDirectorySchools(SAMPLE_SCHOOLS, 'النور', 'الكل')[0]?.id, 's1');
  assert.equal(filterDirectorySchools(SAMPLE_SCHOOLS, 'النور', 'عدن').length, 0);
});

test('recommendSubscriptionPlan picks smallest fitting tier', () => {
  assert.equal(recommendSubscriptionPlan(SAMPLE_PLANS, 200)?.id, 'p1');
  assert.equal(recommendSubscriptionPlan(SAMPLE_PLANS, 350)?.id, 'p1');
  assert.equal(recommendSubscriptionPlan(SAMPLE_PLANS, 700)?.id, 'p2');
  assert.equal(recommendSubscriptionPlan(SAMPLE_PLANS, 2500)?.id, 'p3');
});

test('validateAdmissionPayload enforces required fields and phone length', () => {
  assert.equal(
    validateAdmissionPayload({
      studentName: 'أ',
      gradeLevel: 'الأول الثانوي',
      previousSchool: 'مدرسة النجاح',
      guardianPhone: '770123456',
    }).valid,
    false
  );
  assert.equal(
    validateAdmissionPayload({
      studentName: 'محمد علي أحمد',
      gradeLevel: '',
      previousSchool: 'مدرسة النجاح',
      guardianPhone: '770123456',
    }).valid,
    false
  );
  assert.equal(
    validateAdmissionPayload({
      studentName: 'محمد علي أحمد',
      gradeLevel: 'الثاني الثانوي',
      previousSchool: 'مدرسة الفجر',
      guardianPhone: '123',
    }).valid,
    false
  );
  const ok = validateAdmissionPayload({
    studentName: '  محمد علي أحمد  ',
    gradeLevel: 'الثالث الثانوي — علمي',
    previousSchool: 'مدرسة الفجر الأهلية',
    guardianPhone: '770123456',
    notes: 'يرغب بالالتحاق بالشعبة العلمية',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitized?.studentName, 'محمد علي أحمد');
});
