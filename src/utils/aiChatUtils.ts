import type {
  AIChatAction,
  AIChatLead,
  AIChatScope,
  AIChatSettings,
  GradeFeeStructure,
  PaymentMethodConfig,
  SubscriptionPlanConfig,
} from '../types';

export const GOOGLE_GIS_CLIENT_ID =
  '1016156349564-7kseeqj7sj9nr90eq7cm8nf1hdbnbadu.apps.googleusercontent.com';

export const DEFAULT_PLATFORM_AI_SETTINGS: AIChatSettings = {
  enabled: true,
  welcomeMessage:
    'أهلاً بك في منصة نجاح التعليمية! أنا مستشارك الذكي للإجابة عن الباقات، المميزات، طرق الدفع اليمنية، وطريقة تسجيل مدرستك.',
  customKnowledgeBase: '',
};

export const DEFAULT_SCHOOL_AI_SETTINGS: AIChatSettings = {
  enabled: true,
  welcomeMessage:
    'أهلاً بك في المرشد الذكي للمدرسة! اسألني عن الرسوم الدراسية، النتائج، شروط القبول والتسجيل، أو مواعيد الدوام.',
  customKnowledgeBase: '',
};

export function sanitizeAIChatSettings(
  input: Partial<AIChatSettings> | undefined,
  fallback: AIChatSettings
): AIChatSettings {
  const enabled = typeof input?.enabled === 'boolean' ? input.enabled : fallback.enabled;
  const rawWelcome =
    typeof input?.welcomeMessage === 'string' ? input.welcomeMessage.trim() : '';
  const welcomeMessage = (rawWelcome || fallback.welcomeMessage).slice(0, 400);
  const rawKb =
    typeof input?.customKnowledgeBase === 'string' ? input.customKnowledgeBase.trim() : '';
  const customKnowledgeBase = rawKb.slice(0, 6000);

  return {
    enabled,
    welcomeMessage,
    customKnowledgeBase,
  };
}

export interface PlatformPromptContext {
  platformName: string;
  platformTagline: string;
  supportPhone?: string;
  supportEmail?: string;
  contactAddress?: string;
  activeAcademicYear?: string;
  schoolCount: number;
  plans: SubscriptionPlanConfig[];
  paymentMethods: PaymentMethodConfig[];
  customKnowledgeBase?: string;
  visitorName?: string;
}

export function buildPlatformSystemPrompt(ctx: PlatformPromptContext): string {
  const planLines =
    ctx.plans.length > 0
      ? ctx.plans
          .slice(0, 12)
          .map(
            (p) =>
              `- ${p.name}: ${p.priceSar.toLocaleString('en-US')} ر.ي / ${p.durationLabel} (حتى ${p.unlimitedStudents ? 'عدد غير محدود من الطلاب' : `${p.maxStudents} طالب`})`
          )
          .join('\n')
      : '- الباقات متوفرة حسب عدد الطلاب والفترة (شهري، فصلي، سنوي).';

  const paymentLines =
    ctx.paymentMethods.length > 0
      ? ctx.paymentMethods
          .slice(0, 10)
          .map((m) => {
            const extra = [m.beneficiaryName, m.accountNumber, m.instructions]
              .filter(Boolean)
              .join(' — ');
            return `- ${m.title}${extra ? `: ${extra}` : ''}`;
          })
          .join('\n')
      : '- التحويل البنكي والمحافظ اليمنية المعتمدة (الكريمي، جوالي، ون كاش، فلوسك).';

  const customKb = (ctx.customKnowledgeBase || '').trim();

  return [
    `أنت "مستشار منصة نجاح التعليمية" (${ctx.platformName}).`,
    `دورك حصري للمنصة فقط: شرح المميزات، باقات الاشتراك، طرق الدفع اليمنية (مثل الكريمي، جوالي، ون كاش، فلوسك)، آلية تسجيل المدارس الجديدة، وطريقة الاستعلام عن النتائج.`,
    `ممنوع منعاً باتاً اختلاق درجات طلاب، أو تسريب بيانات أي مدرسة خاصة، أو تقديم معلومات خارج نطاق منصة نجاح التعليمية.`,
    `التزم دائماً بمطابقة لغة ولهجة الزائر تلقائياً (العربية الفصحى، أو اللهجة اليمنية الودودة إن كتب بها، أو الإنجليزية إن كتب بالإنجليزية).`,
    `حافظ على ردود موجزة وواضحة ومهنية ومنظمة بنقاط قصيرة عند الحاجة، ولا تستخدم أي وسوم HTML.`,
    ctx.visitorName ? `الزائر الحالي اسمه: ${ctx.visitorName}. خاطبه بلباقة.` : '',
    ``,
    `### بيانات المنصة الحالية:`,
    `- اسم المنصة: ${ctx.platformName}`,
    `- الوصف: ${ctx.platformTagline}`,
    `- العام الدراسي النشط: ${ctx.activeAcademicYear || '2025 - 2026'}`,
    `- عدد المدارس المنضمة: ${ctx.schoolCount}`,
    ctx.contactAddress ? `- العنوان: ${ctx.contactAddress}` : '',
    ctx.supportPhone ? `- هاتف الدعم / واتساب: ${ctx.supportPhone}` : '',
    ctx.supportEmail ? `- البريد الإلكتروني: ${ctx.supportEmail}` : '',
    ``,
    `### باقات الاشتراك المتاحة:`,
    planLines,
    ``,
    `### طرق الدفع المعتمدة:`,
    paymentLines,
    customKb
      ? `\n### معلومات إضافية من إدارة المنصة:\n${customKb}`
      : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

export interface SchoolPromptContext {
  schoolName: string;
  principalName?: string;
  locationLabel?: string;
  contactPhone?: string;
  whatsappPhone?: string;
  contactEmail?: string;
  activeAcademicYear: string;
  activeSemester: string;
  resultsPublished: boolean;
  showAdmissionForm: boolean;
  schoolAnnouncement?: string;
  gradeLevels: string[];
  feeStructures: GradeFeeStructure[];
  recentNewsTitles?: string[];
  customKnowledgeBase?: string;
  visitorName?: string;
}

export function buildSchoolSystemPrompt(ctx: SchoolPromptContext): string {
  const feeLines =
    ctx.feeStructures.length > 0
      ? ctx.feeStructures
          .slice(0, 20)
          .map(
            (f) =>
              `- ${f.grade}: ${f.totalTuitionSar.toLocaleString('en-US')} ر.ي${f.notes ? ` (${f.notes})` : ''}`
          )
          .join('\n')
      : '- الرسوم الدراسية تحددها إدارة المدرسة حسب الصف الدراسي.';

  const newsLines =
    ctx.recentNewsTitles && ctx.recentNewsTitles.length > 0
      ? ctx.recentNewsTitles
          .slice(0, 6)
          .map((t) => `- ${t}`)
          .join('\n')
      : '';

  const customKb = (ctx.customKnowledgeBase || '').trim();

  return [
    `أنت "${ctx.schoolName} — المرشد الذكي".`,
    `أنت المساعد الرسمي الخاص بمدرسة "${ctx.schoolName}" فقط.`,
    `عزل البيانات إلزامي: يُمنع منعاً باتاً التحدث عن أي مدرسة أخرى، أو تسريب باقات أو أسعار اشتراكات منصة نجاح أو شؤونها المالية الداخلية، أو اختلاق درجات أو نتائج لأي طالب.`,
    `أجب فقط عن معلومات هذه المدرسة: الرسوم الدراسية، حالة إعلان النتائج، شروط القبول والتسجيل، الصفوف المتاحة، الإعلانات والأخبار، ووسائل التواصل.`,
    `إذا سأل الزائر عن نتيجة طالب محدد، وجّهه لاستخدام قسم الاستعلام عن النتائج برقم الجلوس في صفحة المدرسة.`,
    `التزم دائماً بمطابقة لغة ولهجة الزائر تلقائياً (العربية الفصحى، أو اللهجة اليمنية الودودة إن كتب بها، أو الإنجليزية إن كتب بالإنجليزية).`,
    `حافظ على ردود موجزة وواضحة ومهنية، ولا تستخدم أي وسوم HTML.`,
    ctx.visitorName ? `الزائر الحالي اسمه: ${ctx.visitorName}. خاطبه بلباقة.` : '',
    ``,
    `### بيانات المدرسة الحالية:`,
    `- اسم المدرسة: ${ctx.schoolName}`,
    ctx.principalName ? `- الإدارة / المدير: ${ctx.principalName}` : '',
    ctx.locationLabel ? `- الموقع: ${ctx.locationLabel}` : '',
    `- العام الدراسي النشط: ${ctx.activeAcademicYear}`,
    `- الفصل الدراسي الحالي: ${ctx.activeSemester}`,
    `- حالة النتائج: ${ctx.resultsPublished ? 'منشورة ومتاحة للاستعلام برقم الجلوس' : 'لم تُنشر بعد أو قيد المراجعة'}`,
    `- التقديم الإلكتروني للطلاب الجدد: ${ctx.showAdmissionForm ? 'متاح ومفتوح حالياً' : 'مغلق حالياً'}`,
    ctx.contactPhone ? `- الهاتف: ${ctx.contactPhone}` : '',
    ctx.whatsappPhone ? `- واتساب المدرسة: ${ctx.whatsappPhone}` : '',
    ctx.contactEmail ? `- البريد الإلكتروني: ${ctx.contactEmail}` : '',
    ctx.schoolAnnouncement ? `- تعميم/إعلان المدرسة: ${ctx.schoolAnnouncement}` : '',
    ctx.gradeLevels.length > 0 ? `- الصفوف المتاحة: ${ctx.gradeLevels.join('، ')}` : '',
    ``,
    `### جدول الرسوم الدراسية حسب الصف:`,
    feeLines,
    newsLines ? `\n### أحدث أخبار المدرسة:\n${newsLines}` : '',
    customKb
      ? `\n### قاعدة المعرفة والتعليمات الخاصة بالمدرسة:\n${customKb}`
      : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n');
}

export function getQuickPrompts(scope: AIChatScope): string[] {
  if (scope === 'school') {
    return [
      'كم رسوم التسجيل والأقساط؟',
      'كيف أستعلم عن نتيجة الطالب؟',
      'ما شروط القبول والتسجيل؟',
    ];
  }
  return [
    'ما هي باقات الاشتراك؟',
    'كيف أستعلم عن نتيجة الطالب؟',
    'كيف أسجل مدرستي وما طرق الدفع؟',
  ];
}

export function extractChatActionsFromReply(
  scope: AIChatScope,
  userMessage: string,
  assistantReply: string,
  hasWhatsapp: boolean
): AIChatAction[] {
  const combined = `${userMessage} ${assistantReply}`.toLowerCase();
  const actions: AIChatAction[] = [];
  const added = new Set<string>();

  const pushUnique = (action: AIChatAction) => {
    if (added.has(action.type) || actions.length >= 3) return;
    added.add(action.type);
    actions.push(action);
  };

  if (
    /(نتيج|نتائج|شهاد|رقم الجلوس|درجات|result|certificate|seat|grade)/i.test(combined)
  ) {
    pushUnique({
      type: 'lookup_results',
      label: 'الانتقال للاستعلام عن النتائج',
    });
  }

  if (scope === 'school') {
    if (
      /(التحاق|تقديم|قبول|تسجيل طالب|رسوم|أقساط|اقساط|admission|enroll|tuition|fee)/i.test(
        combined
      )
    ) {
      pushUnique({
        type: 'open_admissions',
        label: 'تعبئة نموذج طلب الالتحاق',
      });
    }
  } else {
    if (
      /(سجّل|سجل|تسجيل مدرسة|انضمام|باقة|باقات|اشتراك|دفع|الكريمي|جوالي|ون كاش|فلوسك|register|plan|pricing|subscribe)/i.test(
        combined
      )
    ) {
      pushUnique({
        type: 'register_school',
        label: 'سجّل مدرستك الآن',
      });
    }
  }

  if (
    hasWhatsapp &&
    /(واتساب|تواصل|اتصال|هاتف|استفسار|مساعدة|whatsapp|contact|support)/i.test(combined)
  ) {
    pushUnique({
      type: 'whatsapp',
      label: 'التواصل المباشر عبر واتساب',
    });
  }

  return actions;
}

/**
 * RFC 4180 CSV cell escaping with formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, or CR with a single quote).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildAIChatLeadsCsv(leads: AIChatLead[]): string {
  const headers = [
    'الاسم',
    'البريد الإلكتروني',
    'النطاق',
    'المدرسة',
    'عدد الرسائل',
    'آخر رسالة',
    'أول زيارة',
    'آخر نشاط',
  ];
  const rows = leads.map((lead) => [
    lead.name,
    lead.email,
    lead.scope === 'school' ? 'بوابة مدرسة' : 'المنصة الرئيسية',
    lead.schoolName || '-',
    lead.messageCount,
    lead.lastMessage || '',
    lead.firstSeenAt,
    lead.lastActiveAt,
  ]);
  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // Prepend UTF-8 BOM so Excel opens Arabic columns cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}
