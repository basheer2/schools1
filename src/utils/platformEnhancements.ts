import type {
  AcademicPeriodLock,
  AttendanceLogEntry,
  ClassRoomSection,
  GradeFeeStructure,
  ParentNotification,
  SchoolAcademicYear,
  SchoolGradeLevel,
  SchoolHomepageConfig,
  SchoolNewsPost,
  SchoolPaymentMethodConfig,
  SchoolSettings,
  SecurityAuditEntry,
  StudentFeePayment,
  StudentRecord,
  VirtualClassSession,
} from '../types';

export const SCHOOL_BACKUP_FORMAT = 'najah-school-full-db-v1';
export const PROMO_VIDEO_DURATION_SEC = 90;
export const PROMO_SCENE_COUNT = 8;

export interface PromoSceneDefinition {
  index: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  labelAr: string;
  labelEn: string;
  voiceoverAr: string;
  voiceoverEn: string;
}

export const PROMO_SCENES: PromoSceneDefinition[] = [
  {
    index: 0,
    startSec: 0,
    endSec: 12,
    durationSec: 12,
    labelAr: 'المقدمة والرؤية',
    labelEn: 'Platform Intro',
    voiceoverAr:
      'مرحباً بكم في منصة نجاح التعليمية.. المنظومة السحابية المتكاملة لإدارة المدارس والتعليم عن بُعد في اليمن، المصممة لتجمع الإدارة، المعلم، الطالب، وولي الأمر في مكان واحد.',
    voiceoverEn:
      'Welcome to Najah Educational Platform — the complete cloud system for smart school management and remote learning, uniting admins, teachers, students, and parents in one place.',
  },
  {
    index: 1,
    startSec: 12,
    endSec: 24,
    durationSec: 12,
    labelAr: 'بوابات المدارس المستقلة',
    labelEn: 'School Portals',
    voiceoverAr:
      'تمنح المنصة كل مدرسة بوابة إلكترونية مستقلة بشعارها وألوانها الخاصة، مع محرر تصميم شامل يتيح لإدارة المدرسة تخصيص صفحتها الرئيسية وأخبارها بكل سهولة.',
    voiceoverEn:
      'Every school receives its own dedicated portal with custom logo, colors, subdomain, and a visual page builder to publish news and showcase achievements effortlessly.',
  },
  {
    index: 2,
    startSec: 24,
    endSec: 36,
    durationSec: 12,
    labelAr: 'الفصول الافتراضية',
    labelEn: 'Live Classrooms',
    voiceoverAr:
      'فصول افتراضية وبث مباشر فائق السرعة يعمل بكفاءة حتى مع الإنترنت الضعيف عبر وضع توفير البيانات، مزود بسبورة تفاعلية متزامنة، رفع اليد، التصويت السريع، وتحضير الطلاب تلقائياً.',
    voiceoverEn:
      'Ultra-fast live virtual classrooms engineered for low-bandwidth connections with data-saver mode, synchronized whiteboard, hand raising, quick polls, and automated attendance.',
  },
  {
    index: 3,
    startSec: 36,
    endSec: 48,
    durationSec: 12,
    labelAr: 'الكنترول ورصد 3 شهور',
    labelEn: '3-Month Grading',
    voiceoverAr:
      'نظام كنترول ذكي لرصد محصلة الأشهر الثلاثة من عشرين درجة والاختبار من ثلاثين درجة لكل مادة بدقة متناهية، مع عزل صلاحيات كل معلم بمادته فقط وقفل تلقائي للأعوام المعتمدة.',
    voiceoverEn:
      'Smart exam control tracking 3 monthly evaluations out of 20 plus semester exam out of 30 per subject, with strict teacher subject isolation and automatic locking for published years.',
  },
  {
    index: 4,
    startSec: 48,
    endSec: 60,
    durationSec: 12,
    labelAr: 'النتائج والشهادات والأوائل',
    labelEn: 'Results & Honor Roll',
    voiceoverAr:
      'بوابة استعلام فورية تتيح للطلاب وأولياء الأمور استخراج الشهادات الفصلية والسنوية المعتمدة الجاهزة للطباعة في صفحة واحدة، مع لوحة شرف تفاعلية لأوائل الطلبة.',
    voiceoverEn:
      'Instant seat-number lookup delivering official single-page A4 semester and full-year certificates ready for PDF printing, paired with an interactive Top 5 Honor Roll podium.',
  },
  {
    index: 5,
    startSec: 60,
    endSec: 72,
    durationSec: 12,
    labelAr: 'المالية والمدفوعات المحلية',
    labelEn: 'Finance & Payments',
    voiceoverAr:
      'قسم إداري ومالي متكامل لتنظيم الرسوم الدراسية وجدولة الأقساط بالريال اليمني، يدعم طرق الدفع المحلية كالكريمي وجوالي وون كاش، ويتيح لولي الأمر متابعة المدفوعات والمتبقي لحظة بلحظة.',
    voiceoverEn:
      'Complete finance suite managing tuition fees and flexible installments in Yemeni Riyal, supporting local wallets like Kuraimi, Jawali, OneCash, and Floosak with live parent tracking.',
  },
  {
    index: 6,
    startSec: 72,
    endSec: 81,
    durationSec: 9,
    labelAr: 'إشعارات الواتساب',
    labelEn: 'WhatsApp Alerts',
    voiceoverAr:
      'مركز تواصل ذكي لإرسال إشعارات الغياب، تنبيهات الأقساط، وبشائر النتائج مباشرة إلى هواتف أولياء الأمور عبر الواتساب والرسائل النصية بضغطة زر.',
    voiceoverEn:
      'Smart messaging hub delivering attendance alerts, installment reminders, and published result notifications directly to parents via WhatsApp and SMS in one click.',
  },
  {
    index: 7,
    startSec: 81,
    endSec: 90,
    durationSec: 9,
    labelAr: 'النسخ الاحتياطي والبدء',
    labelEn: 'Backup & CTA',
    voiceoverAr:
      'خصوصية مطلقة ونسخ احتياطي سحابي معزول لكل مدرسة على جوجل درايف، مع دليل تعريفي شامل. سجّل مدرستك الآن وابدأ رحلة التحول الرقمي مع منصة نجاح!',
    voiceoverEn:
      'Strict privacy with isolated Google Drive cloud backup per school and a full electronic brochure. Register your school now and begin your digital transformation with Najah!',
  },
];

export interface SchoolFullBackupCounts {
  students: number;
  users: number;
  teachers: number;
  attendanceLogs: number;
  gradeFeeStructures: number;
  studentFeePayments: number;
  schoolNews: number;
  virtualClasses: number;
  classSections: number;
}

export interface SchoolFullBackupPayload {
  format: typeof SCHOOL_BACKUP_FORMAT;
  scope: 'school';
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  exportedAt: string;
  snapshotVersion?: number;
  schoolProfile?: {
    id: string;
    name: string;
    subdomain: string;
    plan?: string;
    studentCount?: number;
    status?: string;
    resultsPublished?: boolean;
  };
  schoolSettings?: SchoolSettings | null;
  schoolHomepage?: SchoolHomepageConfig | null;
  schoolAcademicYears?: SchoolAcademicYear[];
  academicPeriodLocks?: AcademicPeriodLock[];
  schoolGrades?: SchoolGradeLevel[];
  classSections?: ClassRoomSection[];
  students: StudentRecord[];
  schoolUsers: Array<Record<string, unknown>>;
  attendanceLogs?: AttendanceLogEntry[];
  attendance?: Record<string, boolean>;
  parentNotices?: ParentNotification[];
  schoolNews?: SchoolNewsPost[];
  virtualClasses?: VirtualClassSession[];
  gradeFeeStructures?: GradeFeeStructure[];
  schoolPaymentMethods?: SchoolPaymentMethodConfig[];
  studentFeePayments?: StudentFeePayment[];
  schoolAuditLogs?: SecurityAuditEntry[];
  counts?: SchoolFullBackupCounts;
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: SchoolFullBackupPayload;
  summary?: SchoolFullBackupCounts;
}

/**
 * Generates a filesystem-safe slug from a school subdomain or name.
 */
export function buildSchoolSlug(subdomain?: string, schoolName?: string): string {
  const fromSubdomain = (subdomain || '').trim().split('.')[0] || '';
  const cleaned = fromSubdomain
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (cleaned) return cleaned;

  const fromName = (schoolName || 'school')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return fromName || 'school';
}

/**
 * Builds the required timestamped filename: Najah_School_[SchoolSlug]_Full_DB_[YYYY-MM-DD].json
 */
export function buildSchoolBackupFilename(
  schoolSlug: string,
  date: Date = new Date()
): string {
  const safeSlug = buildSchoolSlug(schoolSlug);
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `Najah_School_${safeSlug}_Full_DB_${yyyy}-${mm}-${dd}.json`;
}

/**
 * Validates an uploaded JSON backup payload strictly before showing confirmation or sending to the backend.
 */
export function validateSchoolBackupPayload(
  raw: unknown,
  expectedSchoolId?: string,
  expectedSchoolName?: string
): BackupValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      error: 'ملف النسخة الاحتياطية غير صالح (يجب أن يكون كائن JSON منظّماً).',
    };
  }

  const obj = raw as Record<string, unknown>;

  if (obj.scope === 'owner') {
    return {
      valid: false,
      error: 'لا يمكن استعادة نسخة مالك المنصة داخل لوحة مدير المدرسة.',
    };
  }

  if (obj.scope !== 'school') {
    return {
      valid: false,
      error: 'نوع النسخة الاحتياطية غير معروف (حقل scope يجب أن يكون school).',
    };
  }

  if (expectedSchoolId && typeof obj.schoolId === 'string' && obj.schoolId !== expectedSchoolId) {
    return {
      valid: false,
      error: 'هذا الملف يخص مدرسة أخرى ولا يمكن استعادته داخل هذه المدرسة.',
    };
  }

  if (
    expectedSchoolName &&
    typeof obj.schoolName === 'string' &&
    obj.schoolName !== expectedSchoolName
  ) {
    return {
      valid: false,
      error: 'اسم المدرسة في ملف النسخة الاحتياطية لا يطابق المدرسة الحالية.',
    };
  }

  if (!Array.isArray(obj.students)) {
    return {
      valid: false,
      error: 'الملف لا يحتوي على قائمة الطلاب (students) المطلوبة.',
    };
  }

  if (!Array.isArray(obj.schoolUsers)) {
    return {
      valid: false,
      error: 'الملف لا يحتوي على قائمة حسابات المدرسة والمعلمين (schoolUsers) المطلوبة.',
    };
  }

  const usersList = obj.schoolUsers as Array<Record<string, unknown>>;
  const teachersCount = usersList.filter((u) => u && u.role === 'teacher').length;
  const attendanceLogs = Array.isArray(obj.attendanceLogs) ? obj.attendanceLogs : [];
  const gradeFeeStructures = Array.isArray(obj.gradeFeeStructures) ? obj.gradeFeeStructures : [];
  const studentFeePayments = Array.isArray(obj.studentFeePayments) ? obj.studentFeePayments : [];
  const schoolNews = Array.isArray(obj.schoolNews) ? obj.schoolNews : [];
  const virtualClasses = Array.isArray(obj.virtualClasses) ? obj.virtualClasses : [];
  const classSections = Array.isArray(obj.classSections) ? obj.classSections : [];

  const summary: SchoolFullBackupCounts = {
    students: obj.students.length,
    users: usersList.length,
    teachers: teachersCount,
    attendanceLogs: attendanceLogs.length,
    gradeFeeStructures: gradeFeeStructures.length,
    studentFeePayments: studentFeePayments.length,
    schoolNews: schoolNews.length,
    virtualClasses: virtualClasses.length,
    classSections: classSections.length,
  };

  return {
    valid: true,
    summary,
    payload: obj as unknown as SchoolFullBackupPayload,
  };
}

/**
 * Allows only valid http/https external PDF URLs; blocks javascript:, data:, vbscript:, etc.
 */
export function sanitizeExternalPdfUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Allows safe http/https URLs or server-hosted /api/public/voiceover/<file> paths for custom MP3 voiceover.
 * Blocks javascript:, data:, vbscript:, and path-traversal attempts.
 */
export function sanitizeAudioSourceUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\/api\/public\/voiceover\/[a-zA-Z0-9_-]+\.(mp3|wav|ogg|m4a)$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Returns the active promo video scene index (0..7) for a given playback second (0..90).
 */
export function getPromoSceneIndex(elapsedSec: number): number {
  const clamped = Math.max(0, Math.min(PROMO_VIDEO_DURATION_SEC - 0.001, elapsedSec));
  for (const scene of PROMO_SCENES) {
    if (clamped >= scene.startSec && clamped < scene.endSec) {
      return scene.index;
    }
  }
  return PROMO_SCENE_COUNT - 1;
}

/**
 * Formats seconds as MM:SS (e.g. 00:00, 00:48, 01:30).
 */
export function formatVideoTime(sec: number): string {
  const clamped = Math.max(0, Math.min(PROMO_VIDEO_DURATION_SEC, Math.floor(sec)));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const rem = String(clamped % 60).padStart(2, '0');
  return `${mins}:${rem}`;
}
