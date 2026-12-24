import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAIChatLeadsCsv,
  buildPlatformSystemPrompt,
  buildSchoolSystemPrompt,
  DEFAULT_PLATFORM_AI_SETTINGS,
  DEFAULT_SCHOOL_AI_SETTINGS,
  escapeCsvCell,
  extractChatActionsFromReply,
  getQuickPrompts,
  sanitizeAIChatSettings,
} from './aiChatUtils.ts';
import type { AIChatLead } from '../types.ts';

test('sanitizeAIChatSettings falls back safely and clamps long text', () => {
  const sanitized = sanitizeAIChatSettings(
    {
      enabled: false,
      welcomeMessage: '   ',
      customKnowledgeBase: `  ${'أ'.repeat(7000)}  `,
    },
    DEFAULT_PLATFORM_AI_SETTINGS
  );

  assert.equal(sanitized.enabled, false);
  assert.equal(sanitized.welcomeMessage, DEFAULT_PLATFORM_AI_SETTINGS.welcomeMessage);
  assert.equal(sanitized.customKnowledgeBase.length, 6000);

  const untouched = sanitizeAIChatSettings(undefined, DEFAULT_SCHOOL_AI_SETTINGS);
  assert.equal(untouched.enabled, true);
  assert.equal(untouched.welcomeMessage, DEFAULT_SCHOOL_AI_SETTINGS.welcomeMessage);
});

test('buildPlatformSystemPrompt includes plans, Yemeni payment methods, and custom KB', () => {
  const prompt = buildPlatformSystemPrompt({
    platformName: 'منصة نجاح التعليمية',
    platformTagline: 'منصة سحابية للمدارس اليمنية',
    schoolCount: 12,
    plans: [
      {
        id: 'p1',
        name: 'الباقة الأساسية',
        priceSar: 50000,
        durationLabel: 'شهري',
        maxStudents: 500,
        features: [],
        active: true,
      },
    ],
    paymentMethods: [
      {
        id: 'm1',
        type: 'محفظة إلكترونية',
        title: 'محفظة الكريمي جوال',
        accountNumber: '12345',
        beneficiaryName: 'منصة نجاح التعليمية',
        instructions: 'أرسل إشعار التحويل',
        active: true,
      },
    ],
    customKnowledgeBase: 'الدعم الفني متاح يومياً من 8 صباحاً حتى 6 مساءً.',
    visitorName: 'أحمد',
  });

  assert.match(prompt, /مستشار منصة نجاح التعليمية/);
  assert.match(prompt, /الباقة الأساسية/);
  assert.match(prompt, /50,000/);
  assert.match(prompt, /الكريمي/);
  assert.match(prompt, /الدعم الفني متاح يومياً/);
  assert.match(prompt, /أحمد/);
});

test('buildSchoolSystemPrompt strictly isolates school persona and excludes platform billing leak', () => {
  const prompt = buildSchoolSystemPrompt({
    schoolName: 'مدارس النور الأهلية',
    principalName: 'أ. صالح الحميري',
    activeAcademicYear: '2025 - 2026',
    activeSemester: 'الفصل الدراسي الأول',
    resultsPublished: true,
    showAdmissionForm: true,
    gradeLevels: ['الأول الثانوي', 'الثاني الثانوي'],
    feeStructures: [
      {
        id: 'f1',
        schoolName: 'مدارس النور الأهلية',
        academicYear: '2025 - 2026',
        grade: 'الأول الثانوي',
        totalTuitionSar: 180000,
        installments: [],
        notes: 'يشمل الأنشطة',
        updatedAt: '2026-12-24T00:00:00.000Z',
      },
    ],
    customKnowledgeBase: 'خصم الإخوة 10% للثالث فأكثر.',
  });

  assert.match(prompt, /مدارس النور الأهلية — المرشد الذكي/);
  assert.match(prompt, /180,000/);
  assert.match(prompt, /خصم الإخوة 10%/);
  assert.match(prompt, /يُمنع منعاً باتاً التحدث عن أي مدرسة أخرى/);
});

test('extractChatActionsFromReply returns scoped contextual buttons without duplicates', () => {
  const schoolActions = extractChatActionsFromReply(
    'school',
    'كم رسوم التسجيل وهل النتائج طلعت؟',
    'يمكنك تعبئة طلب الالتحاق أو التواصل عبر واتساب.',
    true
  );
  assert.deepEqual(
    schoolActions.map((a) => a.type),
    ['lookup_results', 'open_admissions', 'whatsapp']
  );

  const platformActions = extractChatActionsFromReply(
    'platform',
    'أريد معرفة باقات الاشتراك',
    'سجل مدرستك معنا أو استعلم عن النتائج.',
    false
  );
  assert.deepEqual(
    platformActions.map((a) => a.type),
    ['lookup_results', 'register_school']
  );
});

test('getQuickPrompts returns 3 prompts per scope', () => {
  assert.equal(getQuickPrompts('platform').length, 3);
  assert.equal(getQuickPrompts('school').length, 3);
});

test('escapeCsvCell and buildAIChatLeadsCsv neutralize CSV formula injection', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+967770099441'), "'+967770099441");
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), "'@SUM(A1:A2)");
  assert.equal(escapeCsvCell('مرحبا, أحمد'), '"مرحبا, أحمد"');

  const lead: AIChatLead = {
    id: 'l1',
    scope: 'school',
    schoolName: 'مدارس النور',
    googleSub: 'sub-1',
    name: '=EVIL()',
    email: 'user@example.com',
    messageCount: 3,
    lastMessage: 'كم الرسوم؟',
    firstSeenAt: '2026-12-24T08:00:00.000Z',
    lastActiveAt: '2026-12-24T09:00:00.000Z',
  };
  const csv = buildAIChatLeadsCsv([lead]);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /'=EVIL\(\)/);
  assert.match(csv, /بوابة مدرسة/);
});
