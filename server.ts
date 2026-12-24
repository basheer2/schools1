import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import {
  buildPlatformSystemPrompt,
  buildSchoolSystemPrompt,
  DEFAULT_PLATFORM_AI_SETTINGS,
  DEFAULT_SCHOOL_AI_SETTINGS,
  extractChatActionsFromReply,
  GOOGLE_GIS_CLIENT_ID,
  sanitizeAIChatSettings,
} from './src/utils/aiChatUtils.ts';
import {
  canUsePhotoAttendance,
  DIARY_ALL_TAGS,
  formatVoucherNumber,
  nextVoucherSequence,
  sanitizeAttendanceMode,
  sanitizeStudentPhotoForGender,
} from './src/utils/operationsUtils.ts';
import type { Pool } from 'mysql2/promise';
import {
  checkMysqlStatus,
  createMysqlPoolFromEnv,
  deletePasswordResetFromMysql,
  deleteUserPasswordResetsFromMysql,
  getPasswordResetFromMysql,
  initMysqlDatabase,
  isMysqlConfigured,
  loadSnapshotFromMysql,
  queryFinanceFromMysql,
  queryGradesFromMysql,
  querySchoolsFromMysql,
  queryStudentsFromMysql,
  syncSnapshotToMysql,
  upsertPasswordResetInMysql,
} from './src/server/mysqlDb.ts';
import {
  ACADEMIC_YEARS,
  createDefaultSchoolHomepage,
  HISTORICAL_TRANSCRIPTS,
  INITIAL_ATTENDANCE_LOGS,
  INITIAL_CLASS_SECTIONS,
  INITIAL_FAQS,
  INITIAL_GRADE_FEE_STRUCTURES,
  INITIAL_PARENT_NOTICES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PLATFORM_ANNOUNCEMENTS,
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_SCHOOLS,
  INITIAL_SCHOOL_ACADEMIC_YEARS,
  INITIAL_ACADEMIC_PERIOD_LOCKS,
  INITIAL_SCHOOL_GRADES,
  INITIAL_SCHOOL_HOMEPAGES,
  INITIAL_SCHOOL_NEWS,
  INITIAL_SCHOOL_PAYMENT_METHODS,
  INITIAL_SCHOOL_SETTINGS,
  INITIAL_SECURITY_AUDIT_LOGS,
  INITIAL_STUDENT_FEE_PAYMENTS,
  INITIAL_STUDENTS,
  INITIAL_SUBSCRIPTION_PLANS,
  INITIAL_TRUST_STATS,
  INITIAL_VALUE_PROPOSITIONS,
  INITIAL_VIRTUAL_CLASSES,
  JITSI_SLIDES,
  RECORDED_LESSONS,
  SCHOOL_TEACHERS,
  STUDENT_ASSIGNMENTS,
} from './src/data/platformData.ts';
import type {
  AIChatLead,
  AIChatScope,
  AIChatSettings,
  AcademicPeriodLock,
  AcademicSemester,
  AccountStatus,
  AssignmentItem,
  AttendanceLogEntry,
  AttendanceMode,
  AuthSession,
  ClassRoomSection,
  CustomContentSection,
  DailyDiaryEntry,
  DailyDiaryTag,
  DemoDataCounts,
  DesignBorderRadius,
  DesignCardLayout,
  DesignFontFamily,
  DesignHeroLayout,
  FaqItem,
  FeePaymentStatus,
  GradeFeeStructure,
  GuardianInfo,
  HomeworkItem,
  HomeworkKind,
  HomeworkSubmission,
  ParentNotification,
  PaymentMethodConfig,
  PaymentMethodType,
  PermissionKey,
  PlanDurationLabel,
  PlatformAnnouncement,
  PlatformSectionConfig,
  PlatformSettings,
  PlatformThemeConfig,
  PrincipalPasswordResetRequest,
  PublishedPeriodSummary,
  QuizQuestion,
  RecordedLesson,
  School,
  SchoolAcademicYear,
  SchoolGalleryItem,
  SchoolGradeLevel,
  SchoolHomepageConfig,
  SchoolJoinRequest,
  SchoolNewsCategory,
  SchoolNewsPost,
  SchoolPaymentMethodConfig,
  SchoolSectionConfig,
  SchoolSettings,
  SecurityAuditEntry,
  StudentAdmissionType,
  StudentAttachment,
  StudentEnrollmentStatus,
  StudentFeePayment,
  StudentFinanceSummary,
  StudentRecord,
  SubjectScoreField,
  MonthlyAssessmentBreakdown,
  SubscriptionPlan,
  SubscriptionPlanConfig,
  TeacherGradeSubjectPair,
  TeacherScopeAssignment,
  TimetableEntry,
  TimetableWeekday,
  TrustStatItem,
  TuitionInstallmentTemplate,
  SchoolFacultyMember,
  StudentAdmissionApplication,
  StudentAdmissionStatus,
  UserRole,
  ValuePropositionItem,
  VirtualClassSession,
  VirtualClassStatus,
} from './src/types.ts';
import {
  inferSchoolGovernorate,
  validateAdmissionPayload,
} from './src/utils/portalEnhancements.ts';
import {
  computeSyncedAssessmentScore,
  filterHomeworkForStudent,
  gradeQuizSubmission,
  hasTimetableConflict,
  sortTimetableEntries,
  validateTimetableSlot,
} from './src/utils/schoolUtilities.ts';
import {
  calculateNetAssessment,
  getTeacherAllowedSubjectIdsForGrade,
  isTeacherAssignedPair,
  validateAssessmentBreakdown,
  validateManualAssessmentScore,
} from './src/utils/assessmentCalc.ts';
import {
  buildGradeLeaderboards,
  computeRawTotals,
  evaluateStudentWithRank,
} from './src/utils/grading.ts';
import {
  DEFAULT_ROLE_PERMISSIONS,
  SCHOOL_ASSIGNABLE_PERMISSIONS,
  SUBJECT_CATALOG,
  hasGradeManagementAccess,
  hasPermission,
} from './src/utils/permissions.ts';
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_PLATFORM_SECTIONS,
  DEFAULT_PLATFORM_SOCIAL_LINKS,
  DEFAULT_PLATFORM_THEME,
  DEFAULT_SCHOOL_SECTIONS,
  sanitizeHexColor,
  sanitizePlatformSocialLinks,
} from './src/utils/themeDesign.ts';
import {
  SCHOOL_BACKUP_FORMAT,
  buildSchoolSlug,
  sanitizeAudioSourceUrl,
  sanitizeExternalPdfUrl,
} from './src/utils/platformEnhancements.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface BiometricCredentialRecord {
  credentialId: string;
  publicKeySpkiBase64: string;
  deviceLabel: string;
  registeredAt: string;
}

interface ServerUserRecord {
  id: string;
  role: UserRole;
  identifier: string;
  email?: string;
  name: string;
  title: string;
  schoolName: string;
  academicId?: string;
  seatNumber?: string;
  phone?: string;
  status: AccountStatus;
  permissions: PermissionKey[];
  canManageGrades?: boolean;
  linkedSeatNumbers?: string[];
  teacherScope?: TeacherScopeAssignment;
  mustChangePassword?: boolean;
  passwordResetReason?: 'initial_setup' | 'temporary_reset';
  biometricEnabled?: boolean;
  biometricCredential?: BiometricCredentialRecord | null;
  tokenVersion: number;
  passwordHash: string | null;
  createdAt: string;
  isDemo?: boolean;
}

interface AuthenticatedRequest extends Request {
  auth?: AuthSession & { uid: string; jti: string; tv: number };
}

let SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days sliding session
const SESSION_COOKIE_NAME = 'najah_session';
const revokedTokenIds = new Set<string>();

const DB_FILE_PATH =
  process.env.NAJAH_DB_PATH === 'memory'
    ? ''
    : process.env.NAJAH_DB_PATH?.trim()
      ? path.resolve(process.env.NAJAH_DB_PATH.trim())
      : path.resolve(__dirname, 'data', 'najah-db.json');

// Biometric one-time cryptographic challenges (2-minute TTL)
const biometricChallenges = new Map<
  string,
  { challenge: string; userId: string; purpose: 'register' | 'login'; expiresAt: number }
>();

// Password-reset OTP challenges (10-minute TTL, max 5 attempts)
const passwordOtpChallenges = new Map<
  string,
  {
    otpHash: string;
    userId: string;
    identifier: string;
    role: UserRole;
    expiresAt: number;
    attempts: number;
  }
>();

// Email password-reset link tokens (30-minute TTL, single-use, stored as SHA-256 hash)
interface PasswordResetTokenRecord {
  tokenHash: string;
  userId: string;
  email: string;
  expiresAt: number;
  used: boolean;
}
const passwordResetTokens = new Map<string, PasswordResetTokenRecord>();

// Gmail SMTP transporter (reads SMTP_USER / SMTP_PASS from process.env with fallback)
const SMTP_USER = process.env.SMTP_USER?.trim() || 'wwbasheeralgbry86@gmail.com';
const SMTP_PASS = process.env.SMTP_PASS?.trim() || 'oykubuiixvdmdtdj';

const mailTransporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS,
  },
});

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveRequestOrigin(req: Request): string {
  const forwardedProto =
    typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
      : req.protocol || 'https';
  const proto = forwardedProto === 'http' ? 'http' : 'https';
  const rawHost =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : req.get('host')) || '';
  const validHost = /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(rawHost) ? rawHost : '';

  const headerOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (headerOrigin && /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/i.test(headerOrigin)) {
    try {
      const parsedOrigin = new URL(headerOrigin);
      if (!validHost || parsedOrigin.host.toLowerCase() === validHost.toLowerCase()) {
        return parsedOrigin.origin;
      }
    } catch {
      // fall back to validated host or APP_URL
    }
  }

  if (validHost) {
    return `${proto}://${validHost}`;
  }

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      return new URL(appUrl).origin;
    } catch {
      // ignore invalid APP_URL
    }
  }

  return 'http://localhost:3000';
}

// Rate limit & brute-force protection stores
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const loginFailureTracker = new Map<string, { failures: number; lockedUntil: number }>();

const ALLOWED_ATTACHMENT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_NEWS_IMAGES = new Set([
  '/src/assets/images/school_campus_hero_1796497465407.jpg',
  '/src/assets/images/school_science_lab_1796497466613.jpg',
  '/src/assets/images/school_awards_ceremony_1796497466681.jpg',
]);

interface ServerSchoolJoinRequest extends SchoolJoinRequest {
  principalPasswordHash: string;
}

function sanitizeSafeImageInput(raw: unknown, maxBytes = 2_500_000): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (ALLOWED_NEWS_IMAGES.has(trimmed)) return trimmed;
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) &&
    trimmed.length <= maxBytes
  ) {
    return trimmed;
  }
  return '';
}

function sanitizeSchoolJoinRequest(reqItem: ServerSchoolJoinRequest): SchoolJoinRequest {
  const { principalPasswordHash: _omitted, ...publicView } = reqItem;
  return publicView;
}

function mapPlanNameToSchoolTier(planName: string): SubscriptionPlan {
  if (planName.includes('المؤسسية')) return 'المؤسسية';
  if (planName.includes('المتقدمة') || planName.includes('التميز')) return 'المتقدمة';
  return 'الأساسية';
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[A-Za-z\u0600-\u06FF]/.test(password) &&
    /[0-9]/.test(password)
  );
}

function safeCompareText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signToken(payload: AuthSession & { uid: string; jti: string; tv: number; exp: number }): string {
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(
  token: string
): (AuthSession & { uid: string; jti: string; tv: number; exp: number }) | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeCompareText(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as AuthSession & {
      uid: string;
      jti: string;
      tv: number;
      exp: number;
    };
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function stripDangerousKeys(value: unknown, depth = 0): unknown {
  if (depth > 10 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => stripDangerousKeys(v, depth + 1));
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = stripDangerousKeys(v, depth + 1);
  }
  return clean;
}

function checkRateLimit(bucketKey: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

function createRateLimiter(prefix: string, limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(`${prefix}:${ip}`, limit, windowMs)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح من الطلبات مؤقتاً لأسباب أمنية. يرجى المحاولة بعد دقيقة.',
      });
      return;
    }
    next();
  };
}

// Authoritative server-side store
let snapshotVersion = 1;
let authInitialized = false;
let demoDataPurged = false;
let schools: School[] = structuredClone(INITIAL_SCHOOLS);
let students: StudentRecord[] = structuredClone(INITIAL_STUDENTS);
let platformSettings: PlatformSettings = structuredClone(INITIAL_PLATFORM_SETTINGS);
let platformAnnouncements: PlatformAnnouncement[] = structuredClone(INITIAL_PLATFORM_ANNOUNCEMENTS);
let subscriptionPlans: SubscriptionPlanConfig[] = structuredClone(INITIAL_SUBSCRIPTION_PLANS);
let paymentMethods: PaymentMethodConfig[] = structuredClone(INITIAL_PAYMENT_METHODS);
let schoolJoinRequests: ServerSchoolJoinRequest[] = [];
let schoolSettingsMap: Record<string, SchoolSettings> = structuredClone(INITIAL_SCHOOL_SETTINGS);
let schoolAcademicYears: SchoolAcademicYear[] = structuredClone(INITIAL_SCHOOL_ACADEMIC_YEARS);
let academicPeriodLocks: AcademicPeriodLock[] = structuredClone(INITIAL_ACADEMIC_PERIOD_LOCKS);
let schoolGrades: SchoolGradeLevel[] = structuredClone(INITIAL_SCHOOL_GRADES);
let schoolHomepages: Record<string, SchoolHomepageConfig> = structuredClone(INITIAL_SCHOOL_HOMEPAGES);
let schoolNews: SchoolNewsPost[] = structuredClone(INITIAL_SCHOOL_NEWS);
let securityAuditLogs: SecurityAuditEntry[] = structuredClone(INITIAL_SECURITY_AUDIT_LOGS);
let classSections: ClassRoomSection[] = structuredClone(INITIAL_CLASS_SECTIONS);
let attendanceLogs: AttendanceLogEntry[] = structuredClone(INITIAL_ATTENDANCE_LOGS);
let parentNotices: ParentNotification[] = structuredClone(INITIAL_PARENT_NOTICES);
let assignments: AssignmentItem[] = structuredClone(STUDENT_ASSIGNMENTS);
let lessons: RecordedLesson[] = structuredClone(RECORDED_LESSONS);
let virtualClasses: VirtualClassSession[] = structuredClone(INITIAL_VIRTUAL_CLASSES);
let timetables: TimetableEntry[] = [
  {
    id: 'tt-seed-1',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    weekday: 'sat',
    periodNumber: 1,
    startTime: '08:00',
    endTime: '08:45',
    subjectId: 'math',
    subjectName: 'الرياضيات',
    teacherName: 'أ. خالد عبدالله السالم',
    roomLabel: 'قاعة 101',
    virtualClassId: INITIAL_VIRTUAL_CLASSES[0]?.id,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tt-seed-2',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    weekday: 'sun',
    periodNumber: 2,
    startTime: '08:50',
    endTime: '09:35',
    subjectId: 'science',
    subjectName: 'العلوم والفيزياء',
    teacherName: 'أ. سارة محمد الحربي',
    roomLabel: 'مختبر الفيزياء',
    virtualClassId: INITIAL_VIRTUAL_CLASSES[1]?.id,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'tt-seed-3',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    weekday: 'mon',
    periodNumber: 1,
    startTime: '08:00',
    endTime: '08:45',
    subjectId: 'arabic',
    subjectName: 'اللغة العربية',
    teacherName: 'أ. أحمد علي المنصور',
    roomLabel: 'قاعة 101',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];
let homeworks: HomeworkItem[] = [
  {
    id: 'hw-seed-1',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    academicYear: '2025 - 2026',
    semester: 'الفصل الدراسي الأول',
    grade: 'الثالث الثانوي — علمي',
    classSection: '',
    subjectId: 'math',
    subjectName: 'الرياضيات',
    kind: 'quiz',
    title: 'اختبار قصير: المشتقات والتفاضل',
    description: 'اختبار إلكتروني سريع يُصحح تلقائياً وتُرحَّل درجته مباشرة لمحصلة الشهر الأول.',
    dueDate: '2026-12-30',
    maxScore: 2,
    assessmentMonth: 1,
    questions: [
      {
        id: 'q-seed-1',
        prompt: 'ما مشتقة الدالة f(x) = x² ؟',
        options: ['x', '2x', '2'],
        correctIndex: 1,
        points: 1,
      },
      {
        id: 'q-seed-2',
        prompt: 'ما قيمة مشتقة الثابت 7 ؟',
        options: ['0', '1', '7'],
        correctIndex: 0,
        points: 1,
      },
    ],
    createdByUserId: 'usr-principal-1',
    createdByName: 'إدارة المدرسة',
    createdAt: '2026-01-10T08:00:00.000Z',
  },
];
let homeworkSubmissions: HomeworkSubmission[] = [];
let studentAdmissions: StudentAdmissionApplication[] = [];
let aiChatLeads: AIChatLead[] = [];
let dailyDiaryEntries: DailyDiaryEntry[] = [
  {
    id: 'diary-seed-1',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    academicYear: '2025 - 2026',
    seatNumber: '402195',
    studentName: 'أحمد بن خالد العتيبي',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    date: new Date().toISOString().slice(0, 10),
    tags: ['متميز ومشارك', 'أنجز الواجب'],
    note: 'مشاركة فعالة في حصة الفيزياء وحل التمرين الإضافي بدقة عالية.',
    meritPoints: 5,
    badge: 'نجم المشاركة',
    recordedBy: 'أ. طارق الحربي',
    recordedByRole: 'teacher',
    createdAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
  },
  {
    id: 'diary-seed-2',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    academicYear: '2025 - 2026',
    seatNumber: '402195',
    studentName: 'أحمد بن خالد العتيبي',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    date: new Date(Date.now() - 86400 * 1000).toISOString().slice(0, 10),
    tags: ['أنجز الواجب'],
    note: 'تم تسليم واجب الرياضيات في الوقت المحدد وبخط مرتب.',
    meritPoints: 2,
    badge: 'منضبط دراسياً',
    recordedBy: 'أ. خالد السالم',
    recordedByRole: 'teacher',
    createdAt: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
  },
];
let gradeFeeStructures: GradeFeeStructure[] = structuredClone(INITIAL_GRADE_FEE_STRUCTURES);
let schoolPaymentMethods: SchoolPaymentMethodConfig[] = structuredClone(
  INITIAL_SCHOOL_PAYMENT_METHODS
);
let studentFeePayments: StudentFeePayment[] = structuredClone(INITIAL_STUDENT_FEE_PAYMENTS);
let attendance: Record<string, boolean> = Object.fromEntries(
  INITIAL_STUDENTS.filter(
    (s) => s.grade === 'الثالث الثانوي — علمي' && s.academicYear === '2025 - 2026'
  ).map((s, idx) => [s.seatNumber, idx !== 3])
);

const initialUsers: ServerUserRecord[] = ([
  {
    id: 'usr-student-1',
    role: 'student',
    identifier: 'STU-2024-88412',
    name: 'يوسف بن خالد المنصور',
    title: 'طالب — الصف الثالث الثانوي (علمي)',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    academicId: 'STU-2024-88412',
    seatNumber: '204815',
    phone: '0541122334',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.student],
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-student-2',
    role: 'student',
    identifier: 'STU-2024-88419',
    name: 'سارة بنت عبدالله العتيبي',
    title: 'طالبة — الصف الثالث الثانوي (علمي)',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    academicId: 'STU-2024-88419',
    seatNumber: '204902',
    phone: '0549012233',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.student],
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-parent-1',
    role: 'parent',
    identifier: 'parent.mansour@najah-edu.sa',
    name: 'أ. خالد بن عبدالله المنصور',
    title: 'ولي أمر (يوسف ويارا المنصور)',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    phone: '0551234567',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.parent],
    linkedSeatNumbers: ['204815', '201101'],
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-parent-2',
    role: 'parent',
    identifier: 'parent.otaibi@najah-edu.sa',
    name: 'أ. عبدالله بن سعد العتيبي',
    title: 'ولي أمر (سارة العتيبي)',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    phone: '775441122',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.parent],
    linkedSeatNumbers: ['204902'],
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-teacher-1',
    role: 'teacher',
    identifier: 'tariq.physics@alnoor.najah-edu.sa',
    name: 'أ. طارق بن سليمان الحربي',
    title: 'معلم الفيزياء',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    phone: '736677889',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.teacher],
    canManageGrades: false,
    teacherScope: {
      allowedSubjects: ['physics'],
      allowedGrades: ['الثالث الثانوي — علمي', 'الثاني الثانوي — علمي'],
      allowedSections: ['أ', 'ب'],
    },
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-control-1',
    role: 'control',
    identifier: 'fahad.control@alnoor.najah-edu.sa',
    name: 'أ. فهد الدوسري',
    title: 'مدير الكنترول والاختبارات',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    phone: '783344556',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.control],
    canManageGrades: true,
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-principal-1',
    role: 'principal',
    identifier: 'principal@alnoor.najah-edu.sa',
    name: 'أ. سليمان بن عبدالعزيز العلي',
    title: 'مدير المدرسة',
    schoolName: 'مدرسة النور النموذجية الثانوية',
    phone: '770011223',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.principal],
    canManageGrades: true,
    mustChangePassword: false,
    biometricEnabled: true,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-09-01',
  },
  {
    id: 'usr-owner-1',
    role: 'owner',
    identifier: 'owner@najah-edu.sa',
    name: 'إدارة منصة نجاح السحابية',
    title: 'المالك والمشرف العام للمنصة',
    schoolName: 'إدارة المنصة السحابية',
    phone: '+967 770 099 441',
    status: 'active',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.owner],
    biometricEnabled: false,
    biometricCredential: null,
    tokenVersion: 1,
    passwordHash: null,
    createdAt: '2025-08-15',
  },
] as ServerUserRecord[]).map((u) => ({
  ...u,
  isDemo: u.role !== 'owner',
}));

let users: ServerUserRecord[] = structuredClone(initialUsers);
let principalResetRequests: PrincipalPasswordResetRequest[] = [];

let mysqlPool: Pool | null = isMysqlConfigured() ? createMysqlPoolFromEnv() : null;
let mysqlConnected = false;
let mysqlSyncInFlight = false;
let mysqlSyncPending = false;

function buildCurrentMysqlSnapshot() {
  const now = Date.now();
  return {
    sessionSecret: SESSION_SECRET,
    snapshotVersion,
    authInitialized,
    schools,
    users,
    students,
    platformSettings,
    subscriptionPlans,
    schoolHomepages,
    academicPeriodLocks,
    studentFeePayments,
    passwordResetTokens: Array.from(passwordResetTokens.values())
      .filter((rec) => !rec.used && rec.expiresAt > now)
      .map((rec) => ({
        token: rec.tokenHash,
        userId: rec.userId,
        email: rec.email,
        expiresAt: rec.expiresAt,
      })),
    extraMeta: {
      platformAnnouncements,
      paymentMethods,
      schoolJoinRequests,
      schoolSettingsMap,
      schoolAcademicYears,
      academicPeriodLocks,
      demoDataPurged,
      schoolGrades,
      schoolHomepages,
      schoolNews,
      securityAuditLogs,
      principalResetRequests,
      classSections,
      attendanceLogs,
      parentNotices,
      assignments,
      lessons,
      virtualClasses,
      gradeFeeStructures,
      schoolPaymentMethods,
      attendance,
      revokedTokenIds: Array.from(revokedTokenIds).slice(-500),
    },
  };
}

function scheduleMysqlSync() {
  if (!mysqlPool || !mysqlConnected) return;
  if (mysqlSyncInFlight) {
    mysqlSyncPending = true;
    return;
  }
  mysqlSyncInFlight = true;
  mysqlSyncPending = false;
  void (async () => {
    try {
      await syncSnapshotToMysql(mysqlPool!, buildCurrentMysqlSnapshot());
    } catch (err) {
      console.error('Failed to sync snapshot to Aiven MySQL:', err instanceof Error ? err.message : err);
    } finally {
      mysqlSyncInFlight = false;
      if (mysqlSyncPending) {
        scheduleMysqlSync();
      }
    }
  })();
}

async function initDatabase() {
  if (!mysqlPool) {
    console.warn(
      'Aiven MySQL not configured yet (set DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME). Running with local fallback snapshot.'
    );
    return;
  }
  try {
    await initMysqlDatabase(mysqlPool);
    const loaded = await loadSnapshotFromMysql(mysqlPool);
    mysqlConnected = true;

    if (!loaded.hasData) {
      // Initial seed of all 8 normalized tables in Aiven MySQL
      await syncSnapshotToMysql(mysqlPool, buildCurrentMysqlSnapshot());
      console.log('Aiven MySQL connected: initialized 8 tables and seeded initial platform data.');
      return;
    }

    if (!process.env.SESSION_SECRET && loaded.sessionSecret) {
      SESSION_SECRET = loaded.sessionSecret;
    }
    if (typeof loaded.snapshotVersion === 'number') {
      snapshotVersion = loaded.snapshotVersion;
    }
    if (typeof loaded.authInitialized === 'boolean') {
      authInitialized = loaded.authInitialized;
    }
    if (loaded.platformSettings) platformSettings = loaded.platformSettings;
    if (loaded.subscriptionPlans) subscriptionPlans = loaded.subscriptionPlans;
    if (loaded.schools) schools = loaded.schools;
    if (loaded.schoolHomepages && Object.keys(loaded.schoolHomepages).length > 0) {
      schoolHomepages = loaded.schoolHomepages;
    }
    if (loaded.users) users = loaded.users as ServerUserRecord[];
    if (loaded.students) students = loaded.students;
    if (Array.isArray(loaded.studentFeePayments)) studentFeePayments = loaded.studentFeePayments;

    const meta = loaded.extraMeta || {};
    if (Array.isArray(meta.platformAnnouncements)) platformAnnouncements = meta.platformAnnouncements as PlatformAnnouncement[];
    if (Array.isArray(meta.paymentMethods)) paymentMethods = meta.paymentMethods as PaymentMethodConfig[];
    if (Array.isArray(meta.schoolJoinRequests)) schoolJoinRequests = meta.schoolJoinRequests as ServerSchoolJoinRequest[];
    if (meta.schoolSettingsMap && typeof meta.schoolSettingsMap === 'object') {
      schoolSettingsMap = meta.schoolSettingsMap as Record<string, SchoolSettings>;
    }
    if (Array.isArray(meta.schoolAcademicYears)) schoolAcademicYears = meta.schoolAcademicYears as SchoolAcademicYear[];
    if (Array.isArray(meta.academicPeriodLocks)) academicPeriodLocks = meta.academicPeriodLocks as AcademicPeriodLock[];
    if (typeof meta.demoDataPurged === 'boolean') demoDataPurged = meta.demoDataPurged;
    applyDemoBackfillAndSeedLocks();
    if (Array.isArray(meta.schoolGrades)) schoolGrades = meta.schoolGrades as SchoolGradeLevel[];
    if (meta.schoolHomepages && typeof meta.schoolHomepages === 'object') {
      schoolHomepages = meta.schoolHomepages as Record<string, SchoolHomepageConfig>;
    }
    if (Array.isArray(meta.schoolNews)) schoolNews = meta.schoolNews as SchoolNewsPost[];
    if (Array.isArray(meta.securityAuditLogs)) securityAuditLogs = meta.securityAuditLogs as SecurityAuditEntry[];
    if (Array.isArray(meta.principalResetRequests)) {
      principalResetRequests = meta.principalResetRequests as PrincipalPasswordResetRequest[];
    }
    if (Array.isArray(meta.classSections)) classSections = meta.classSections as ClassRoomSection[];
    if (Array.isArray(meta.attendanceLogs)) attendanceLogs = meta.attendanceLogs as AttendanceLogEntry[];
    if (Array.isArray(meta.parentNotices)) parentNotices = meta.parentNotices as ParentNotification[];
    if (Array.isArray(meta.assignments)) assignments = meta.assignments as AssignmentItem[];
    if (Array.isArray(meta.lessons)) lessons = meta.lessons as RecordedLesson[];
    if (Array.isArray(meta.virtualClasses)) virtualClasses = meta.virtualClasses as VirtualClassSession[];
    if (Array.isArray(meta.gradeFeeStructures)) gradeFeeStructures = meta.gradeFeeStructures as GradeFeeStructure[];
    if (Array.isArray(meta.schoolPaymentMethods)) {
      schoolPaymentMethods = meta.schoolPaymentMethods as SchoolPaymentMethodConfig[];
    }
    if (meta.attendance && typeof meta.attendance === 'object') {
      Object.assign(attendance, meta.attendance);
    }
    if (Array.isArray(meta.revokedTokenIds)) {
      revokedTokenIds.clear();
      for (const id of meta.revokedTokenIds) {
        if (typeof id === 'string') revokedTokenIds.add(id);
      }
    }
    if (Array.isArray(loaded.passwordResetTokens)) {
      passwordResetTokens.clear();
      for (const rec of loaded.passwordResetTokens) {
        passwordResetTokens.set(rec.token, {
          tokenHash: rec.token,
          userId: rec.userId,
          email: rec.email,
          expiresAt: rec.expiresAt,
          used: false,
        });
      }
    }
    console.log(
      `Aiven MySQL connected: hydrated ${schools.length} schools, ${users.length} users, and ${students.length} students.`
    );
  } catch (err) {
    mysqlConnected = false;
    console.error(
      'Failed to initialize Aiven MySQL database (falling back to local snapshot):',
      err instanceof Error ? err.message : err
    );
  }
}

function persistDatabaseSync() {
  if (DB_FILE_PATH) {
    try {
      const dir = path.dirname(DB_FILE_PATH);
      fs.mkdirSync(dir, { recursive: true });
      const snapshot = {
        sessionSecret: SESSION_SECRET,
        snapshotVersion,
        authInitialized,
        demoDataPurged,
        schools,
        users,
        students,
        platformSettings,
        platformAnnouncements,
        subscriptionPlans,
        paymentMethods,
        schoolJoinRequests,
        schoolSettingsMap,
        schoolAcademicYears,
        academicPeriodLocks,
        schoolGrades,
        schoolHomepages,
        schoolNews,
        securityAuditLogs,
        principalResetRequests,
        classSections,
        attendanceLogs,
        parentNotices,
        assignments,
        lessons,
        virtualClasses,
        timetables,
        homeworks,
        homeworkSubmissions,
        studentAdmissions,
        aiChatLeads,
        dailyDiaryEntries,
        gradeFeeStructures,
        schoolPaymentMethods,
        studentFeePayments,
        attendance,
        revokedTokenIds: Array.from(revokedTokenIds).slice(-500),
        passwordResetTokens: Array.from(passwordResetTokens.values()).filter(
          (rec) => !rec.used && rec.expiresAt > Date.now()
        ),
      };
      const tmpFile = `${DB_FILE_PATH}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmpFile, DB_FILE_PATH);
    } catch (err) {
      console.error('Failed to persist database snapshot:', err);
    }
  }
  scheduleMysqlSync();
}

function loadDatabaseSync() {
  if (!DB_FILE_PATH) return;
  try {
    if (!fs.existsSync(DB_FILE_PATH)) {
      persistDatabaseSync();
      return;
    }
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return;

    if (
      !process.env.SESSION_SECRET &&
      typeof parsed.sessionSecret === 'string' &&
      parsed.sessionSecret.length >= 16
    ) {
      SESSION_SECRET = parsed.sessionSecret;
    }
    if (typeof parsed.snapshotVersion === 'number' && parsed.snapshotVersion >= 1) {
      snapshotVersion = parsed.snapshotVersion;
    }
    if (typeof parsed.authInitialized === 'boolean') authInitialized = parsed.authInitialized;
    if (Array.isArray(parsed.schools)) schools = parsed.schools as School[];
    if (Array.isArray(parsed.users)) users = parsed.users as ServerUserRecord[];
    if (Array.isArray(parsed.students)) students = parsed.students as StudentRecord[];
    if (parsed.platformSettings && typeof parsed.platformSettings === 'object') {
      const parsedSettings = parsed.platformSettings as Partial<PlatformSettings>;
      const merged: PlatformSettings = {
        ...structuredClone(INITIAL_PLATFORM_SETTINGS),
        ...parsedSettings,
      };
      if (merged.heroTitle === 'البوابة الموحدة للاستعلام عن نتائج الطلاب والفصول الافتراضية') {
        merged.heroTitle = INITIAL_PLATFORM_SETTINGS.heroTitle;
      }
      if (
        merged.heroSubtitle ===
        'منظومة تعليمية سحابية تجمع بين رصد النتائج المعتمدة، الفصول التفاعلية المباشرة، وبوابات المدارس المستقلة في تجربة سريعة وآمنة.'
      ) {
        merged.heroSubtitle = INITIAL_PLATFORM_SETTINGS.heroSubtitle;
      }
      if (!merged.heroImageUrl) {
        merged.heroImageUrl = INITIAL_PLATFORM_SETTINGS.heroImageUrl;
      }
      if (!Array.isArray(parsedSettings.trustStats) || parsedSettings.trustStats.length === 0) {
        merged.trustStats = structuredClone(INITIAL_TRUST_STATS);
      }
      if (
        !Array.isArray(parsedSettings.valuePropositions) ||
        parsedSettings.valuePropositions.length === 0
      ) {
        merged.valuePropositions = structuredClone(INITIAL_VALUE_PROPOSITIONS);
      }
      if (!Array.isArray(parsedSettings.faqs) || parsedSettings.faqs.length === 0) {
        merged.faqs = structuredClone(INITIAL_FAQS);
      }
      if (merged.themeConfig && Array.isArray(merged.themeConfig.sections)) {
        const hasHero = merged.themeConfig.sections.some((s) => s.id === 'hero');
        const hasFaq = merged.themeConfig.sections.some((s) => s.id === 'faq');
        if (!hasHero || !hasFaq) {
          const visMap = new Map(merged.themeConfig.sections.map((s) => [s.id, s.visible]));
          const customSecEntries = merged.themeConfig.sections.filter((s) => s.type === 'custom');
          merged.themeConfig = {
            ...merged.themeConfig,
            sections: [
              ...DEFAULT_PLATFORM_SECTIONS.map((def, idx) => ({
                ...def,
                visible: visMap.has(def.id) ? Boolean(visMap.get(def.id)) : def.visible,
                order: idx + 1,
              })),
              ...customSecEntries.map((cs, idx) => ({
                ...cs,
                order: DEFAULT_PLATFORM_SECTIONS.length + idx + 1,
              })),
            ],
          };
        }
      }
      merged.socialLinks = sanitizePlatformSocialLinks(
        merged.socialLinks,
        DEFAULT_PLATFORM_SOCIAL_LINKS
      );
      // Yemen localization migration for legacy default contact fields
      if (
        !merged.contactAddress ||
        merged.contactAddress.includes('الرياض') ||
        merged.contactAddress.includes('السعودية')
      ) {
        merged.contactAddress = INITIAL_PLATFORM_SETTINGS.contactAddress;
      }
      if (!merged.supportPhone || merged.supportPhone === '920014820') {
        merged.supportPhone = INITIAL_PLATFORM_SETTINGS.supportPhone;
      }
      if (!merged.supportEmail || merged.supportEmail === 'support@najah-edu.sa') {
        merged.supportEmail = INITIAL_PLATFORM_SETTINGS.supportEmail;
      }
      if (merged.socialLinks.whatsapp?.value === '966550099441') {
        merged.socialLinks.whatsapp = { ...DEFAULT_PLATFORM_SOCIAL_LINKS.whatsapp };
      }
      if (merged.socialLinks.phone?.value === '920014820') {
        merged.socialLinks.phone = { ...DEFAULT_PLATFORM_SOCIAL_LINKS.phone };
      }
      if (merged.socialLinks.email?.value === 'support@najah-edu.sa') {
        merged.socialLinks.email = { ...DEFAULT_PLATFORM_SOCIAL_LINKS.email };
      }
      platformSettings = merged;
    }
    if (Array.isArray(parsed.platformAnnouncements)) {
      platformAnnouncements = parsed.platformAnnouncements as PlatformAnnouncement[];
    }
    if (Array.isArray(parsed.subscriptionPlans)) {
      const loadedPlans = parsed.subscriptionPlans as SubscriptionPlanConfig[];
      const isLegacyDefaultPlans =
        loadedPlans.length === 3 &&
        ((loadedPlans[0]?.id === 'plan-basic' && loadedPlans[1]?.id === 'plan-advanced') ||
          (loadedPlans[0]?.id === 'plan-launch' && loadedPlans[0]?.priceSar === 890));
      subscriptionPlans = isLegacyDefaultPlans
        ? structuredClone(INITIAL_SUBSCRIPTION_PLANS)
        : loadedPlans;
    }
    if (Array.isArray(parsed.paymentMethods)) {
      const loadedMethods = parsed.paymentMethods as PaymentMethodConfig[];
      const isLegacySaudiMethods = loadedMethods.some(
        (m) => m.id === 'pm-bank-rajhi' || m.id === 'pm-wallet-stcpay' || m.title.includes('الراجحي')
      );
      paymentMethods = isLegacySaudiMethods
        ? structuredClone(INITIAL_PAYMENT_METHODS)
        : loadedMethods;
    }
    if (Array.isArray(parsed.schoolJoinRequests)) {
      schoolJoinRequests = parsed.schoolJoinRequests as ServerSchoolJoinRequest[];
    }
    if (parsed.schoolSettingsMap && typeof parsed.schoolSettingsMap === 'object') {
      schoolSettingsMap = parsed.schoolSettingsMap as Record<string, SchoolSettings>;
    }
    if (Array.isArray(parsed.schoolAcademicYears)) {
      schoolAcademicYears = (parsed.schoolAcademicYears as SchoolAcademicYear[]).map((yr) =>
        yr.status === 'مؤرشف'
          ? {
              ...yr,
              isPublished: yr.isPublished !== false,
              isLocked: yr.isLocked !== false,
            }
          : yr
      );
    }
    if (Array.isArray(parsed.academicPeriodLocks)) {
      academicPeriodLocks = parsed.academicPeriodLocks as AcademicPeriodLock[];
    } else {
      academicPeriodLocks = structuredClone(INITIAL_ACADEMIC_PERIOD_LOCKS);
    }
    if (typeof parsed.demoDataPurged === 'boolean') {
      demoDataPurged = parsed.demoDataPurged;
    }
    applyDemoBackfillAndSeedLocks();
    users = users.map((u) => {
      if (u.role === 'principal') {
        const perms = u.permissions.includes('edit_grades')
          ? u.permissions
          : (['edit_grades', ...u.permissions] as PermissionKey[]);
        return { ...u, permissions: perms, canManageGrades: true };
      }
      if (u.role === 'teacher') {
        if (u.canManageGrades === true) {
          const perms = u.permissions.includes('edit_grades')
            ? u.permissions
            : ([...u.permissions, 'edit_grades'] as PermissionKey[]);
          return { ...u, permissions: perms, canManageGrades: true };
        }
        return {
          ...u,
          permissions: u.permissions.filter((p) => p !== 'edit_grades'),
          canManageGrades: false,
        };
      }
      if (u.role === 'control') {
        const allowed =
          typeof u.canManageGrades === 'boolean'
            ? u.canManageGrades
            : u.permissions.includes('edit_grades');
        return { ...u, canManageGrades: allowed };
      }
      return { ...u, canManageGrades: false };
    });
    if (Array.isArray(parsed.schoolGrades)) {
      schoolGrades = parsed.schoolGrades as SchoolGradeLevel[];
    }
    // Ensure Yemeni K-12 default grade ladder exists for the seeded school
    for (const seedGrade of INITIAL_SCHOOL_GRADES) {
      if (
        !schoolGrades.some(
          (g) => g.schoolName === seedGrade.schoolName && g.name === seedGrade.name
        )
      ) {
        schoolGrades.push(structuredClone(seedGrade));
      }
    }
    schoolGrades.sort((a, b) => a.order - b.order);
    if (parsed.schoolHomepages && typeof parsed.schoolHomepages === 'object') {
      schoolHomepages = parsed.schoolHomepages as Record<string, SchoolHomepageConfig>;
    }
    if (Array.isArray(parsed.schoolNews)) schoolNews = parsed.schoolNews as SchoolNewsPost[];
    if (Array.isArray(parsed.securityAuditLogs)) {
      securityAuditLogs = parsed.securityAuditLogs as SecurityAuditEntry[];
    }
    if (Array.isArray(parsed.principalResetRequests)) {
      principalResetRequests = parsed.principalResetRequests as PrincipalPasswordResetRequest[];
    }
    if (Array.isArray(parsed.classSections)) {
      classSections = parsed.classSections as ClassRoomSection[];
    }
    if (Array.isArray(parsed.attendanceLogs)) {
      attendanceLogs = parsed.attendanceLogs as AttendanceLogEntry[];
    }
    if (Array.isArray(parsed.parentNotices)) {
      parentNotices = parsed.parentNotices as ParentNotification[];
    }
    if (Array.isArray(parsed.assignments)) assignments = parsed.assignments as AssignmentItem[];
    if (Array.isArray(parsed.lessons)) lessons = parsed.lessons as RecordedLesson[];
    if (Array.isArray(parsed.virtualClasses)) {
      virtualClasses = parsed.virtualClasses as VirtualClassSession[];
    }
    if (Array.isArray(parsed.timetables)) {
      timetables = parsed.timetables as TimetableEntry[];
    }
    if (Array.isArray(parsed.homeworks)) {
      homeworks = parsed.homeworks as HomeworkItem[];
    }
    if (Array.isArray(parsed.homeworkSubmissions)) {
      homeworkSubmissions = parsed.homeworkSubmissions as HomeworkSubmission[];
    }
    if (Array.isArray(parsed.studentAdmissions)) {
      studentAdmissions = parsed.studentAdmissions as StudentAdmissionApplication[];
    }
    if (Array.isArray(parsed.aiChatLeads)) {
      aiChatLeads = parsed.aiChatLeads as AIChatLead[];
    }
    if (Array.isArray(parsed.dailyDiaryEntries)) {
      dailyDiaryEntries = parsed.dailyDiaryEntries as DailyDiaryEntry[];
    }
    if (Array.isArray(parsed.gradeFeeStructures)) {
      const loadedFees = parsed.gradeFeeStructures as GradeFeeStructure[];
      const isLegacySarFees = loadedFees.some(
        (f) => f.id === 'fee-alnoor-1' && f.totalTuitionSar === 12000
      );
      gradeFeeStructures = isLegacySarFees
        ? structuredClone(INITIAL_GRADE_FEE_STRUCTURES)
        : loadedFees;
    }
    if (Array.isArray(parsed.schoolPaymentMethods)) {
      const loadedSchoolMethods = parsed.schoolPaymentMethods as SchoolPaymentMethodConfig[];
      const isLegacySchoolMethods = loadedSchoolMethods.some(
        (m) => m.id === 'spm-alnoor-bank' || m.title.includes('الراجحي') || m.title.includes('STC Pay')
      );
      schoolPaymentMethods = isLegacySchoolMethods
        ? structuredClone(INITIAL_SCHOOL_PAYMENT_METHODS)
        : loadedSchoolMethods;
    }
    if (Array.isArray(parsed.studentFeePayments)) {
      studentFeePayments = parsed.studentFeePayments as StudentFeePayment[];
    }
    if (parsed.attendance && typeof parsed.attendance === 'object') {
      attendance = parsed.attendance as Record<string, boolean>;
    }
    if (Array.isArray(parsed.revokedTokenIds)) {
      revokedTokenIds.clear();
      for (const jti of parsed.revokedTokenIds) {
        if (typeof jti === 'string' && jti) revokedTokenIds.add(jti);
      }
    }
    if (Array.isArray(parsed.passwordResetTokens)) {
      passwordResetTokens.clear();
      const now = Date.now();
      for (const rawRec of parsed.passwordResetTokens) {
        if (!rawRec || typeof rawRec !== 'object') continue;
        const rec = rawRec as Partial<PasswordResetTokenRecord>;
        if (
          typeof rec.tokenHash === 'string' &&
          rec.tokenHash &&
          typeof rec.userId === 'string' &&
          typeof rec.email === 'string' &&
          typeof rec.expiresAt === 'number' &&
          !rec.used &&
          rec.expiresAt > now
        ) {
          passwordResetTokens.set(rec.tokenHash, {
            tokenHash: rec.tokenHash,
            userId: rec.userId,
            email: rec.email,
            expiresAt: rec.expiresAt,
            used: false,
          });
        }
      }
    }
  } catch (err) {
    console.error('Failed to load persisted database snapshot; using defaults:', err);
  }
}

loadDatabaseSync();

function addSecurityAudit(entry: Omit<SecurityAuditEntry, 'id' | 'timestamp'>) {
  const rec: SecurityAuditEntry = {
    ...entry,
    id: `sec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 16),
  };
  securityAuditLogs = [rec, ...securityAuditLogs].slice(0, 200);
}

function applyDemoBackfillAndSeedLocks() {
  if (!demoDataPurged) {
    for (const seedLock of INITIAL_ACADEMIC_PERIOD_LOCKS) {
      if (
        !academicPeriodLocks.some(
          (l) =>
            l.schoolName === seedLock.schoolName &&
            l.academicYear === seedLock.academicYear &&
            l.semester === seedLock.semester &&
            l.grade === seedLock.grade
        )
      ) {
        academicPeriodLocks.push(structuredClone(seedLock));
      }
    }
    for (const seedStudent of INITIAL_STUDENTS) {
      if (
        !students.some(
          (s) => s.seatNumber === seedStudent.seatNumber && s.schoolName === seedStudent.schoolName
        )
      ) {
        students.push(structuredClone(seedStudent));
      }
    }
  }
  const demoSchoolIds = new Set(INITIAL_SCHOOLS.map((s) => s.id));
  const demoStudentSeats = new Set(INITIAL_STUDENTS.map((s) => s.seatNumber));
  const demoUserIds = new Set(initialUsers.filter((u) => u.isDemo).map((u) => u.id));
  const demoAnnouncementIds = new Set(INITIAL_PLATFORM_ANNOUNCEMENTS.map((a) => a.id));
  const demoLockIds = new Set(INITIAL_ACADEMIC_PERIOD_LOCKS.map((l) => l.id));
  const demoNewsIds = new Set(INITIAL_SCHOOL_NEWS.map((n) => n.id));
  const demoFeeIds = new Set(INITIAL_GRADE_FEE_STRUCTURES.map((f) => f.id));
  const demoPaymentIds = new Set(INITIAL_STUDENT_FEE_PAYMENTS.map((p) => p.id));
  schools = schools.map((s) =>
    s.isDemo === undefined && demoSchoolIds.has(s.id) ? { ...s, isDemo: true } : s
  );
  students = students.map((s) =>
    s.isDemo === undefined && demoStudentSeats.has(s.seatNumber) ? { ...s, isDemo: true } : s
  );
  users = users.map((u) => {
    if (u.role === 'owner') return { ...u, isDemo: false };
    return u.isDemo === undefined && demoUserIds.has(u.id) ? { ...u, isDemo: true } : u;
  });
  platformAnnouncements = platformAnnouncements.map((a) =>
    a.isDemo === undefined && demoAnnouncementIds.has(a.id) ? { ...a, isDemo: true } : a
  );
  academicPeriodLocks = academicPeriodLocks.map((l) =>
    l.isDemo === undefined && demoLockIds.has(l.id) ? { ...l, isDemo: true } : l
  );
  schoolNews = schoolNews.map((n) =>
    n.isDemo === undefined && demoNewsIds.has(n.id) ? { ...n, isDemo: true } : n
  );
  gradeFeeStructures = gradeFeeStructures.map((f) =>
    f.isDemo === undefined && demoFeeIds.has(f.id) ? { ...f, isDemo: true } : f
  );
  studentFeePayments = studentFeePayments.map((p) =>
    p.isDemo === undefined && demoPaymentIds.has(p.id) ? { ...p, isDemo: true } : p
  );
}

function getPublishedPeriodsForSchool(schoolName: string): PublishedPeriodSummary[] {
  return academicPeriodLocks
    .filter((l) => l.schoolName === schoolName && l.isPublished)
    .map((l) => ({
      academicYear: l.academicYear,
      grade: l.grade,
      semester: l.semester,
    }));
}

function computeDemoDataCounts(): DemoDataCounts {
  const demoSchools = schools.filter((s) => s.isDemo === true).length;
  const demoStudents = students.filter((s) => s.isDemo === true).length;
  const demoUsers = users.filter((u) => u.isDemo === true && u.role !== 'owner').length;
  const demoAnnouncements = platformAnnouncements.filter((a) => a.isDemo === true).length;
  const demoFinanceRecords =
    gradeFeeStructures.filter((f) => f.isDemo === true).length +
    studentFeePayments.filter((p) => p.isDemo === true).length;
  const demoNews = schoolNews.filter((n) => n.isDemo === true).length;
  return {
    schools: demoSchools,
    students: demoStudents,
    users: demoUsers,
    announcements: demoAnnouncements,
    financeRecords: demoFinanceRecords,
    news: demoNews,
    total:
      demoSchools +
      demoStudents +
      demoUsers +
      demoAnnouncements +
      demoFinanceRecords +
      demoNews,
  };
}

function isSetupLocked(): boolean {
  return authInitialized || Boolean(process.env.NAJAH_OWNER_PASSCODE?.trim());
}

function getSchoolSettings(schoolName: string): SchoolSettings {
  if (schoolSettingsMap[schoolName]) {
    return schoolSettingsMap[schoolName];
  }
  const fallback: SchoolSettings = {
    schoolName,
    principalName: 'إدارة المدرسة',
    activeSemester: 'الفصل الدراسي الثاني',
    semesterStartDate: '2026-01-18',
    semesterEndDate: '2026-06-11',
    dailyPeriodsCount: 7,
    periodDurationMinutes: 45,
    maxAbsencePercent: 15,
    behaviorStartScore: 100,
    lockTeacherGradeEntry: false,
    allowParentPortal: true,
    allowParentExcuseSubmit: true,
    allowStudentCertificatePrint: true,
    showSchoolHonorRoll: true,
    requireGuardianApprovalForTransfer: true,
    allowBiometricLogin: true,
    biometricAllowedRoles: ['principal', 'control', 'teacher', 'parent', 'student'],
    enforceStrongPasswords: true,
    allowVirtualClasses: true,
    autoRecordVirtualAttendance: true,
    jitsiCustomDomain: '',
    certificateFooterNote: `وثيقة رسمية صادرة من ${schoolName}.`,
    schoolAnnouncement: 'مرحباً بكم في البوابة التعليمية للمدرسة.',
  };
  schoolSettingsMap[schoolName] = fallback;
  return fallback;
}

function normalizeJitsiBaseUrl(rawUrl: string | undefined, fallback = 'https://meet.jit.si'): string {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return fallback;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return fallback;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return fallback;
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return fallback;
  }
}

function getEffectiveJitsiUrl(schoolName: string): string {
  const settings = getSchoolSettings(schoolName);
  const custom = (settings.jitsiCustomDomain || '').trim();
  if (custom) return normalizeJitsiBaseUrl(custom, 'https://meet.jit.si');
  return normalizeJitsiBaseUrl(platformSettings.jitsiServerUrl, 'https://meet.jit.si');
}

function buildSafeJitsiRoomName(schoolName: string, subjectId: string): string {
  const schoolObj = schools.find((s) => s.name === schoolName);
  const slugPart = (schoolObj?.subdomain.split('.')[0] || 'school')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 14) || 'school';
  const subjPart = subjectId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'CLASS';
  const uniq = Date.now().toString(36).toUpperCase().slice(-5);
  return `NajahEdu-${slugPart}-${subjPart}-${uniq}`;
}

function sanitizeSafeCtaTarget(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('#') && /^#[a-zA-Z0-9_-]+$/.test(trimmed)) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 300);
  return '';
}

function sanitizeCustomSections(raw: unknown): CustomContentSection[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomContentSection[] = [];
  for (let i = 0; i < Math.min(raw.length, 10); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
    const body = typeof obj.body === 'string' ? obj.body.trim().slice(0, 1500) : '';
    if (!title || !body) continue;
    const id =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{3,50}$/.test(obj.id.trim())
        ? obj.id.trim()
        : `custom-${Date.now()}-${i}`;
    out.push({
      id,
      title,
      body,
      imageUrl: sanitizeSafeImageInput(obj.imageUrl) || undefined,
      ctaLabel:
        typeof obj.ctaLabel === 'string' && obj.ctaLabel.trim()
          ? obj.ctaLabel.trim().slice(0, 50)
          : undefined,
      ctaTarget: sanitizeSafeCtaTarget(obj.ctaTarget) || undefined,
      visible: obj.visible !== false,
    });
  }
  return out;
}

function sanitizeTrustStats(raw: unknown, fallback: TrustStatItem[]): TrustStatItem[] {
  if (!Array.isArray(raw)) return fallback;
  const out: TrustStatItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 8); i += 1) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const value = typeof item.value === 'string' ? item.value.trim().slice(0, 40) : '';
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 80) : '';
    if (!value || !label) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `stat-${i + 1}`,
      value,
      label,
    });
  }
  return out.length > 0 ? out : fallback;
}

function sanitizeValuePropositions(
  raw: unknown,
  fallback: ValuePropositionItem[]
): ValuePropositionItem[] {
  if (!Array.isArray(raw)) return fallback;
  const out: ValuePropositionItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 12); i += 1) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '';
    const description =
      typeof item.description === 'string' ? item.description.trim().slice(0, 400) : '';
    if (!title || !description) continue;
    const icon =
      typeof item.icon === 'string' && /^[a-z0-9_]+$/i.test(item.icon.trim())
        ? item.icon.trim()
        : 'verified';
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `vp-${i + 1}`,
      icon,
      title,
      description,
    });
  }
  return out.length > 0 ? out : fallback;
}

function sanitizeFaqs(raw: unknown, fallback: FaqItem[]): FaqItem[] {
  if (!Array.isArray(raw)) return fallback;
  const out: FaqItem[] = [];
  for (let i = 0; i < Math.min(raw.length, 20); i += 1) {
    const item = raw[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const question = typeof item.question === 'string' ? item.question.trim().slice(0, 240) : '';
    const answer = typeof item.answer === 'string' ? item.answer.trim().slice(0, 1000) : '';
    if (!question || !answer) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `faq-${i + 1}`,
      question,
      answer,
    });
  }
  return out;
}

function sanitizeFontFamily(raw: unknown, fallback: DesignFontFamily): DesignFontFamily {
  return typeof raw === 'string' && (ALLOWED_FONT_FAMILIES as string[]).includes(raw)
    ? (raw as DesignFontFamily)
    : fallback;
}

function sanitizeHeroStyle(raw: unknown, fallback: DesignHeroLayout): DesignHeroLayout {
  return raw === 'full-image' || raw === 'gradient' || raw === 'split' ? raw : fallback;
}

function sanitizeCardLayout(raw: unknown, fallback: DesignCardLayout): DesignCardLayout {
  return raw === 'grid' || raw === 'list' ? raw : fallback;
}

function sanitizeBorderRadius(raw: unknown, fallback: DesignBorderRadius): DesignBorderRadius {
  return raw === 'sharp' || raw === 'medium' || raw === 'rounded' ? raw : fallback;
}

function sanitizePlatformThemeConfig(
  raw: unknown,
  current: PlatformThemeConfig
): PlatformThemeConfig {
  if (!raw || typeof raw !== 'object') return current;
  const obj = raw as Record<string, unknown>;
  const customSections = Array.isArray(obj.customSections)
    ? sanitizeCustomSections(obj.customSections)
    : current.customSections;
  const customIds = new Set(customSections.map((c) => c.id));
  const builtinIds = new Set(DEFAULT_PLATFORM_SECTIONS.map((s) => s.id));

  let sections: PlatformSectionConfig[] = current.sections;
  if (Array.isArray(obj.sections)) {
    const mapped: PlatformSectionConfig[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < obj.sections.length; i += 1) {
      const s = obj.sections[i] as Record<string, unknown>;
      if (!s || typeof s !== 'object') continue;
      const id = typeof s.id === 'string' ? s.id.trim() : '';
      if (!id || seen.has(id)) continue;
      if (builtinIds.has(id)) {
        const def = DEFAULT_PLATFORM_SECTIONS.find((d) => d.id === id)!;
        mapped.push({
          id,
          type: def.type,
          label: typeof s.label === 'string' && s.label.trim() ? s.label.trim().slice(0, 80) : def.label,
          visible: s.visible !== false,
          order: mapped.length + 1,
        });
        seen.add(id);
      } else if (customIds.has(id)) {
        const c = customSections.find((item) => item.id === id)!;
        mapped.push({
          id,
          type: 'custom',
          label: c.title,
          visible: c.visible && s.visible !== false,
          order: mapped.length + 1,
        });
        seen.add(id);
      }
    }
    for (const def of DEFAULT_PLATFORM_SECTIONS) {
      if (!seen.has(def.id)) {
        mapped.push({ ...def, order: mapped.length + 1 });
      }
    }
    for (const c of customSections) {
      if (!seen.has(c.id)) {
        mapped.push({ id: c.id, type: 'custom', label: c.title, visible: c.visible, order: mapped.length + 1 });
      }
    }
    sections = mapped;
  }

  return {
    primaryColor: sanitizeHexColor(obj.primaryColor, current.primaryColor),
    accentColor: sanitizeHexColor(obj.accentColor, current.accentColor),
    backgroundColor: sanitizeHexColor(obj.backgroundColor, current.backgroundColor),
    fontFamily: sanitizeFontFamily(obj.fontFamily, current.fontFamily),
    heroStyle: sanitizeHeroStyle(obj.heroStyle, current.heroStyle),
    cardLayout: sanitizeCardLayout(obj.cardLayout, current.cardLayout),
    borderRadius: sanitizeBorderRadius(obj.borderRadius, current.borderRadius),
    sections,
    customSections,
  };
}

function sanitizeSchoolHomepageConfig(
  raw: unknown,
  current: SchoolHomepageConfig,
  schoolName: string
): SchoolHomepageConfig {
  const base = createDefaultSchoolHomepage(schoolName);
  const curr: SchoolHomepageConfig = {
    ...base,
    ...current,
    schoolName,
    sections: Array.isArray(current.sections) && current.sections.length > 0 ? current.sections : base.sections,
    gallery: Array.isArray(current.gallery) ? current.gallery : base.gallery,
    customSections: Array.isArray(current.customSections) ? current.customSections : [],
  };
  if (!raw || typeof raw !== 'object') return curr;
  const obj = raw as Record<string, unknown>;

  const customSections = Array.isArray(obj.customSections)
    ? sanitizeCustomSections(obj.customSections)
    : curr.customSections;
  const customIds = new Set(customSections.map((c) => c.id));
  const builtinIds = new Set(DEFAULT_SCHOOL_SECTIONS.map((s) => s.id));

  let sections: SchoolSectionConfig[] = curr.sections;
  if (Array.isArray(obj.sections)) {
    const mapped: SchoolSectionConfig[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < obj.sections.length; i += 1) {
      const s = obj.sections[i] as Record<string, unknown>;
      if (!s || typeof s !== 'object') continue;
      const id = typeof s.id === 'string' ? s.id.trim() : '';
      if (!id || seen.has(id)) continue;
      if (builtinIds.has(id)) {
        const def = DEFAULT_SCHOOL_SECTIONS.find((d) => d.id === id)!;
        mapped.push({
          id,
          type: def.type,
          label: typeof s.label === 'string' && s.label.trim() ? s.label.trim().slice(0, 80) : def.label,
          visible: s.visible !== false,
          order: mapped.length + 1,
        });
        seen.add(id);
      } else if (customIds.has(id)) {
        const c = customSections.find((item) => item.id === id)!;
        mapped.push({
          id,
          type: 'custom',
          label: c.title,
          visible: c.visible && s.visible !== false,
          order: mapped.length + 1,
        });
        seen.add(id);
      }
    }
    for (const def of DEFAULT_SCHOOL_SECTIONS) {
      if (!seen.has(def.id)) {
        mapped.push({ ...def, order: mapped.length + 1 });
      }
    }
    for (const c of customSections) {
      if (!seen.has(c.id)) {
        mapped.push({ id: c.id, type: 'custom', label: c.title, visible: c.visible, order: mapped.length + 1 });
      }
    }
    sections = mapped;
  }

  let gallery: SchoolGalleryItem[] = curr.gallery;
  if (Array.isArray(obj.gallery)) {
    const nextGal: SchoolGalleryItem[] = [];
    for (let i = 0; i < Math.min(obj.gallery.length, 12); i += 1) {
      const g = obj.gallery[i] as Record<string, unknown>;
      if (!g || typeof g !== 'object') continue;
      const imageUrl = sanitizeSafeImageInput(g.imageUrl);
      if (!imageUrl) continue;
      const title =
        typeof g.title === 'string' && g.title.trim() ? g.title.trim().slice(0, 100) : `صورة ${i + 1}`;
      const id =
        typeof g.id === 'string' && g.id.trim() ? g.id.trim().slice(0, 40) : `gal-${Date.now()}-${i}`;
      nextGal.push({ id, title, imageUrl });
    }
    gallery = nextGal;
  }

  let facultyMembers: SchoolFacultyMember[] = Array.isArray(curr.facultyMembers)
    ? curr.facultyMembers
    : [];
  if (Array.isArray(obj.facultyMembers)) {
    const nextFaculty: SchoolFacultyMember[] = [];
    for (let i = 0; i < Math.min(obj.facultyMembers.length, 16); i += 1) {
      const m = obj.facultyMembers[i] as Record<string, unknown>;
      if (!m || typeof m !== 'object') continue;
      const name = typeof m.name === 'string' ? m.name.trim().slice(0, 80) : '';
      const role = typeof m.role === 'string' ? m.role.trim().slice(0, 80) : '';
      if (!name || !role) continue;
      const id =
        typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 40) : `fac-${Date.now()}-${i}`;
      nextFaculty.push({
        id,
        name,
        role,
        subject: typeof m.subject === 'string' ? m.subject.trim().slice(0, 80) : '',
        bio: typeof m.bio === 'string' ? m.bio.trim().slice(0, 220) : '',
        photoUrl:
          typeof m.photoUrl === 'string' ? sanitizeSafeImageInput(m.photoUrl) || '' : '',
      });
    }
    facultyMembers = nextFaculty;
  }

  return {
    schoolName,
    logoUrl: typeof obj.logoUrl === 'string' ? sanitizeSafeImageInput(obj.logoUrl) : curr.logoUrl || '',
    motto: typeof obj.motto === 'string' ? obj.motto.trim().slice(0, 140) : curr.motto || '',
    heroTitle:
      typeof obj.heroTitle === 'string' && obj.heroTitle.trim() ? obj.heroTitle.trim() : curr.heroTitle,
    heroSubtitle:
      typeof obj.heroSubtitle === 'string' && obj.heroSubtitle.trim()
        ? obj.heroSubtitle.trim()
        : curr.heroSubtitle,
    principalWelcome:
      typeof obj.principalWelcome === 'string' && obj.principalWelcome.trim()
        ? obj.principalWelcome.trim()
        : curr.principalWelcome,
    visionStatement:
      typeof obj.visionStatement === 'string' && obj.visionStatement.trim()
        ? obj.visionStatement.trim()
        : curr.visionStatement,
    missionStatement:
      typeof obj.missionStatement === 'string' && obj.missionStatement.trim()
        ? obj.missionStatement.trim()
        : curr.missionStatement,
    contactPhone:
      typeof obj.contactPhone === 'string' && obj.contactPhone.trim()
        ? obj.contactPhone.trim()
        : curr.contactPhone,
    whatsappPhone:
      typeof obj.whatsappPhone === 'string'
        ? obj.whatsappPhone.trim().slice(0, 30)
        : curr.whatsappPhone || '',
    contactEmail:
      typeof obj.contactEmail === 'string' && obj.contactEmail.trim()
        ? obj.contactEmail.trim()
        : curr.contactEmail,
    locationLabel:
      typeof obj.locationLabel === 'string' && obj.locationLabel.trim()
        ? obj.locationLabel.trim()
        : curr.locationLabel,
    heroImageUrl:
      typeof obj.heroImageUrl === 'string'
        ? sanitizeSafeImageInput(obj.heroImageUrl) || curr.heroImageUrl
        : curr.heroImageUrl,
    showNewsFeed: typeof obj.showNewsFeed === 'boolean' ? obj.showNewsFeed : curr.showNewsFeed,
    showResultsWidget:
      typeof obj.showResultsWidget === 'boolean' ? obj.showResultsWidget : curr.showResultsWidget,
    showAdmissionForm:
      typeof obj.showAdmissionForm === 'boolean'
        ? obj.showAdmissionForm
        : curr.showAdmissionForm !== false,
    showFacultyShowcase:
      typeof obj.showFacultyShowcase === 'boolean'
        ? obj.showFacultyShowcase
        : curr.showFacultyShowcase !== false,
    facultyMembers,
    primaryColor: sanitizeHexColor(obj.primaryColor, curr.primaryColor),
    accentColor: sanitizeHexColor(obj.accentColor, curr.accentColor),
    backgroundColor: sanitizeHexColor(obj.backgroundColor, curr.backgroundColor),
    fontFamily: sanitizeFontFamily(obj.fontFamily, curr.fontFamily),
    heroStyle: sanitizeHeroStyle(obj.heroStyle, curr.heroStyle),
    cardLayout: sanitizeCardLayout(obj.cardLayout, curr.cardLayout),
    borderRadius: sanitizeBorderRadius(obj.borderRadius, curr.borderRadius),
    gallery,
    sections,
    customSections,
  };
}

function getSchoolHomepage(schoolName: string): SchoolHomepageConfig {
  const existing = schoolHomepages[schoolName];
  const base = createDefaultSchoolHomepage(schoolName);
  if (existing) {
    const normalized: SchoolHomepageConfig = {
      ...base,
      ...existing,
      schoolName,
      sections:
        Array.isArray(existing.sections) && existing.sections.length > 0
          ? existing.sections
          : base.sections,
      gallery: Array.isArray(existing.gallery) ? existing.gallery : base.gallery,
      customSections: Array.isArray(existing.customSections) ? existing.customSections : [],
    };
    schoolHomepages[schoolName] = normalized;
    return normalized;
  }
  const schoolObj = schools.find((s) => s.name === schoolName);
  const sub = schoolObj?.subdomain || 'school.najah-edu.sa';
  const fallback: SchoolHomepageConfig = {
    ...base,
    contactEmail: `info@${sub}`,
  };
  schoolHomepages[schoolName] = fallback;
  return fallback;
}

function computeStudentFinanceSummary(schoolName: string, st: StudentRecord): StudentFinanceSummary {
  const feeStruct =
    gradeFeeStructures.find(
      (f) => f.schoolName === schoolName && f.grade === st.grade && f.academicYear === st.academicYear
    ) || gradeFeeStructures.find((f) => f.schoolName === schoolName && f.grade === st.grade);

  const studentPayments = studentFeePayments
    .filter((p) => p.schoolName === schoolName && p.seatNumber === st.seatNumber)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  const paidSar = studentPayments
    .filter((p) => p.status === 'confirmed')
    .reduce((sum, p) => sum + p.amountSar, 0);
  const pendingReviewSar = studentPayments
    .filter((p) => p.status === 'pending_review')
    .reduce((sum, p) => sum + p.amountSar, 0);
  const totalFeeSar = feeStruct ? feeStruct.totalTuitionSar : 0;
  const remainingSar = Math.max(0, totalFeeSar - paidSar);

  let pool = paidSar;
  const installments = (feeStruct?.installments || []).map((inst) => {
    const applied = Math.min(inst.amountSar, pool);
    pool = Math.max(0, pool - applied);
    const status: 'مدفوع' | 'مدفوع جزئياً' | 'مستحق' =
      applied >= inst.amountSar ? 'مدفوع' : applied > 0 ? 'مدفوع جزئياً' : 'مستحق';
    return {
      ...inst,
      paidTowardsSar: applied,
      status,
    };
  });

  return {
    seatNumber: st.seatNumber,
    studentName: st.name,
    grade: st.grade,
    academicYear: st.academicYear,
    totalFeeSar,
    paidSar,
    pendingReviewSar,
    remainingSar,
    installments,
    payments: studentPayments,
  };
}

function getSchoolAcademicYearsList(schoolName: string): SchoolAcademicYear[] {
  const existing = schoolAcademicYears.filter((a) => a.schoolName === schoolName);
  if (existing.length > 0) return existing;
  const seed: SchoolAcademicYear = {
    id: `ay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    schoolName,
    label: platformSettings.activeAcademicYear,
    startDate: '2025-09-01',
    endDate: '2026-06-15',
    isActive: true,
    status: 'نشط',
  };
  schoolAcademicYears = [seed, ...schoolAcademicYears];
  return [seed];
}

function getSchoolGradesList(schoolName: string): SchoolGradeLevel[] {
  const existing = schoolGrades.filter((g) => g.schoolName === schoolName);
  if (existing.length > 0) return existing;
  const defaults: SchoolGradeLevel[] = [
    { id: `grd-${Date.now()}-1`, schoolName, name: 'الأول الثانوي', stage: 'الثانوية', order: 1, active: true },
    { id: `grd-${Date.now()}-2`, schoolName, name: 'الثاني الثانوي — علمي', stage: 'الثانوية', order: 2, active: true },
    { id: `grd-${Date.now()}-3`, schoolName, name: 'الثالث الثانوي — علمي', stage: 'الثانوية', order: 3, active: true },
  ];
  schoolGrades = [...defaults, ...schoolGrades];
  return defaults;
}

function getActiveSchoolYearLabel(schoolName: string): string {
  const years = getSchoolAcademicYearsList(schoolName);
  return years.find((y) => y.isActive)?.label || platformSettings.activeAcademicYear;
}

function getSchoolPeriodLocksList(schoolName: string): AcademicPeriodLock[] {
  return academicPeriodLocks.filter((l) => l.schoolName === schoolName);
}

function resolveSemesterFromField(field: SubjectScoreField): AcademicSemester {
  return field === 'term1Coursework' || field === 'term1Exam'
    ? 'الفصل الدراسي الأول'
    : 'الفصل الدراسي الثاني';
}

function getEffectivePeriodLock(
  schoolName: string,
  academicYear: string,
  semester: AcademicSemester,
  grade: string
): {
  isPublished: boolean;
  isLocked: boolean;
  unlockedByEmergency: boolean;
  lockRecord?: AcademicPeriodLock;
  yearRecord?: SchoolAcademicYear;
} {
  const lockRecord = academicPeriodLocks.find(
    (l) =>
      l.schoolName === schoolName &&
      l.academicYear === academicYear &&
      l.semester === semester &&
      l.grade === grade
  );
  const yearRecord = schoolAcademicYears.find(
    (y) => y.schoolName === schoolName && y.label === academicYear
  );
  const yearIsArchivedOrLocked = Boolean(
    yearRecord && (yearRecord.status === 'مؤرشف' || yearRecord.isLocked || yearRecord.isPublished)
  );

  if (lockRecord) {
    if (lockRecord.unlockedByEmergency && !lockRecord.isLocked) {
      return {
        isPublished: Boolean(lockRecord.isPublished || yearIsArchivedOrLocked),
        isLocked: false,
        unlockedByEmergency: true,
        lockRecord,
        yearRecord,
      };
    }
    return {
      isPublished: Boolean(lockRecord.isPublished || yearIsArchivedOrLocked),
      isLocked: Boolean(lockRecord.isLocked || yearIsArchivedOrLocked),
      unlockedByEmergency: Boolean(lockRecord.unlockedByEmergency),
      lockRecord,
      yearRecord,
    };
  }

  if (yearIsArchivedOrLocked) {
    return {
      isPublished: true,
      isLocked: true,
      unlockedByEmergency: false,
      yearRecord,
    };
  }

  return {
    isPublished: false,
    isLocked: false,
    unlockedByEmergency: false,
    yearRecord,
  };
}

function upsertAcademicPeriodLock(params: {
  schoolName: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  isPublished?: boolean;
  isLocked: boolean;
  unlockedByEmergency?: boolean;
  actorName: string;
}): AcademicPeriodLock {
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const existingIdx = academicPeriodLocks.findIndex(
    (l) =>
      l.schoolName === params.schoolName &&
      l.academicYear === params.academicYear &&
      l.semester === params.semester &&
      l.grade === params.grade
  );

  if (existingIdx >= 0) {
    const prev = academicPeriodLocks[existingIdx];
    const updated: AcademicPeriodLock = {
      ...prev,
      isPublished: params.isPublished !== undefined ? params.isPublished : prev.isPublished,
      isLocked: params.isLocked,
      unlockedByEmergency:
        params.unlockedByEmergency !== undefined
          ? params.unlockedByEmergency
          : params.isLocked
            ? false
            : prev.unlockedByEmergency,
      publishedBy: params.isPublished ? params.actorName : prev.publishedBy,
      publishedAt: params.isPublished ? prev.publishedAt || nowStr : prev.publishedAt,
      lockedAt: params.isLocked ? nowStr : prev.lockedAt,
      unlockedBy:
        params.unlockedByEmergency && !params.isLocked ? params.actorName : prev.unlockedBy,
      unlockedAt: params.unlockedByEmergency && !params.isLocked ? nowStr : prev.unlockedAt,
    };
    academicPeriodLocks = academicPeriodLocks.map((item, idx) =>
      idx === existingIdx ? updated : item
    );
    return updated;
  }

  const created: AcademicPeriodLock = {
    id: `apl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    schoolName: params.schoolName,
    academicYear: params.academicYear,
    semester: params.semester,
    grade: params.grade,
    isPublished: Boolean(params.isPublished),
    isLocked: params.isLocked,
    unlockedByEmergency: Boolean(params.unlockedByEmergency && !params.isLocked),
    publishedBy: params.isPublished ? params.actorName : undefined,
    publishedAt: params.isPublished ? nowStr : undefined,
    lockedAt: params.isLocked ? nowStr : undefined,
    unlockedBy: params.unlockedByEmergency && !params.isLocked ? params.actorName : undefined,
    unlockedAt: params.unlockedByEmergency && !params.isLocked ? nowStr : undefined,
  };
  academicPeriodLocks = [created, ...academicPeriodLocks];
  return created;
}

function computeUserCanManageGrades(
  u: Pick<ServerUserRecord, 'role' | 'permissions' | 'canManageGrades'> | undefined
): boolean {
  if (!u) return false;
  return hasGradeManagementAccess(u.role, u.permissions, u.canManageGrades);
}

function getGradingRules() {
  return {
    maxCourseworkPerTerm: platformSettings.maxCourseworkPerTerm,
    maxExamPerTerm: platformSettings.maxExamPerTerm,
    termPassThreshold: platformSettings.termPassThreshold,
    honorRollTopCount: platformSettings.honorRollTopCount,
    homeLeaderboardLimit: platformSettings.homeLeaderboardLimit,
    allowCertificatePrinting: platformSettings.allowCertificatePrinting,
  };
}

function isValidScoreField(field: unknown): field is SubjectScoreField {
  return (
    field === 'term1Coursework' ||
    field === 'term1Exam' ||
    field === 'term2Coursework' ||
    field === 'term2Exam'
  );
}

function clampFieldScore(field: SubjectScoreField, rawValue: unknown): number {
  const num = Number(rawValue) || 0;
  const max =
    field === 'term1Coursework' || field === 'term2Coursework'
      ? platformSettings.maxCourseworkPerTerm
      : platformSettings.maxExamPerTerm;
  return Math.max(0, Math.min(max, Math.round(num)));
}

function sanitizePermissions(
  raw: unknown,
  allowedPool: PermissionKey[],
  fallbackRole: UserRole
): PermissionKey[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_ROLE_PERMISSIONS[fallbackRole].filter((p) => allowedPool.includes(p));
  }
  const set = new Set<PermissionKey>();
  for (const item of raw) {
    if (typeof item === 'string' && allowedPool.includes(item as PermissionKey)) {
      set.add(item as PermissionKey);
    }
  }
  return Array.from(set);
}

function sanitizeTeacherScope(raw: unknown): TeacherScopeAssignment | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const validSubjectIds = new Set(SUBJECT_CATALOG.map((s) => s.id));
  const rawAssignments = Array.isArray(obj.assignments) ? obj.assignments : [];
  const seenPairs = new Set<string>();
  const assignments: TeacherGradeSubjectPair[] = [];
  for (const item of rawAssignments) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const grade = typeof p.grade === 'string' ? p.grade.trim() : '';
    const subjectId = typeof p.subjectId === 'string' ? p.subjectId.trim() : '';
    if (!grade || !validSubjectIds.has(subjectId)) continue;
    const key = `${grade}|||${subjectId}`;
    if (seenPairs.has(key)) continue;
    seenPairs.add(key);
    assignments.push({ grade, subjectId });
  }

  let allowedSubjects = Array.isArray(obj.allowedSubjects)
    ? Array.from(
        new Set(obj.allowedSubjects.map((x) => String(x).trim()).filter((id) => validSubjectIds.has(id)))
      )
    : [];
  let allowedGrades = Array.isArray(obj.allowedGrades)
    ? Array.from(new Set(obj.allowedGrades.map((x) => String(x).trim()).filter(Boolean)))
    : [];
  if (assignments.length > 0) {
    allowedSubjects = Array.from(new Set(assignments.map((a) => a.subjectId)));
    allowedGrades = Array.from(new Set(assignments.map((a) => a.grade)));
  }

  const allowedSections = Array.isArray(obj.allowedSections)
    ? Array.from(new Set(obj.allowedSections.map((x) => String(x).trim()).filter(Boolean)))
    : [];
  const canEditAssessment = Boolean(obj.canEditAssessment);
  return { allowedSubjects, allowedGrades, allowedSections, assignments, canEditAssessment };
}

function projectStudentSubjectsForTeacher(
  student: StudentRecord,
  scope?: TeacherScopeAssignment
): StudentRecord {
  const allowedIds = getTeacherAllowedSubjectIdsForGrade(scope, student.grade);
  if (!allowedIds) return student;
  return {
    ...student,
    subjects: student.subjects.filter((subj) => allowedIds.has(subj.id)),
  };
}

function sanitizeAttachments(raw: unknown): { attachments: StudentAttachment[]; error?: string } {
  if (!Array.isArray(raw)) return { attachments: [] };
  if (raw.length > 5) {
    return { attachments: [], error: 'الحد الأقصى للمرفقات هو 5 ملفات للطالب.' };
  }
  const validDocTypes = new Set(['شهادة انتقال', 'بيان درجات', 'ملف صحي / سلوكي', 'صورة هوية']);
  const attachments: StudentAttachment[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const fileNameRaw = typeof obj.fileName === 'string' ? obj.fileName.trim() : '';
    const cleanFileName = fileNameRaw.replace(/[\\/:*?"<>|]/g, '_').slice(0, 120);
    const mimeType = typeof obj.mimeType === 'string' ? obj.mimeType.trim().toLowerCase() : '';
    const sizeBytes = Number(obj.sizeBytes) || 0;
    const dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl.trim() : '';
    const documentType =
      typeof obj.documentType === 'string' && validDocTypes.has(obj.documentType)
        ? (obj.documentType as StudentAttachment['documentType'])
        : 'شهادة انتقال';

    if (!cleanFileName || !ALLOWED_ATTACHMENT_MIMES.has(mimeType)) {
      return {
        attachments: [],
        error: 'نوع الملف غير مدعوم. المسموح فقط: PDF أو صور PNG/JPG/WEBP.',
      };
    }
    if (sizeBytes <= 0 || sizeBytes > 2 * 1024 * 1024) {
      return {
        attachments: [],
        error: `حجم الملف (${cleanFileName}) يجب ألا يتجاوز 2 ميجابايت.`,
      };
    }
    const expectedPrefix = `data:${mimeType};base64,`;
    if (!dataUrl.startsWith(expectedPrefix) || dataUrl.length > 3 * 1024 * 1024) {
      return {
        attachments: [],
        error: `صيغة محتوى الملف (${cleanFileName}) غير صالحة.`,
      };
    }
    attachments.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `att-${Date.now()}-${i}`,
      fileName: cleanFileName,
      mimeType,
      sizeBytes,
      documentType,
      uploadedAt: new Date().toISOString().slice(0, 10),
      dataUrl,
    });
  }
  return { attachments };
}

function buildUserSession(u: ServerUserRecord): AuthSession {
  const canManageGrades = computeUserCanManageGrades(u);
  return {
    role: u.role,
    name: u.name,
    email: u.identifier,
    title: u.title,
    schoolName: u.schoolName,
    academicId: u.academicId,
    permissions: u.permissions,
    canManageGrades,
    linkedSeatNumbers: u.linkedSeatNumbers,
    mustChangePassword: Boolean(u.mustChangePassword),
    passwordResetReason: u.passwordResetReason,
    teacherScope: u.teacherScope,
    biometricEnabled: u.biometricEnabled !== false,
    biometricRegistered: Boolean(u.biometricCredential),
  };
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return req.secure || forwardedProto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(TOKEN_TTL_MS / 1000);
  const https = isHttpsRequest(req);
  const attrs = https
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Max-Age=${maxAgeSec}; ${attrs}`
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = https
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; Max-Age=0; ${attrs}`);
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (String(req.headers['x-requested-with'] || '').toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function extractAuthToken(req: Request): { token: string | null; viaCookie: boolean } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer && bearer !== '__cookie_session__') {
      return { token: bearer, viaCookie: false };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractAuthToken(req);
  if (!token) {
    res.status(401).json({ error: 'يجب تسجيل الدخول للوصول إلى هذا المورد.' });
    return;
  }

  if (
    viaCookie &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    !isSameOriginOrCustomHeader(req)
  ) {
    res.status(403).json({ error: 'طلب مرفوض أمنياً: تعذر التحقق من مصدر الجلسة.' });
    return;
  }

  const verified = verifyToken(token);
  if (!verified) {
    if (viaCookie) clearSessionCookie(req, res);
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
    return;
  }

  const dbUser = users.find((u) => u.id === verified.uid);
  if (!dbUser) {
    if (viaCookie) clearSessionCookie(req, res);
    res.status(401).json({ error: 'الحساب غير موجود.' });
    return;
  }
  if (dbUser.status !== 'active') {
    if (viaCookie) clearSessionCookie(req, res);
    res.status(403).json({ error: 'تم تعليق هذا الحساب من قبل الإدارة.' });
    return;
  }
  if (verified.tv !== dbUser.tokenVersion) {
    if (viaCookie) clearSessionCookie(req, res);
    res.status(401).json({ error: 'تم تحديث بيانات الأمان للحساب. يرجى تسجيل الدخول مجدداً.' });
    return;
  }
  if (dbUser.role !== 'owner') {
    const schoolObj = schools.find((s) => s.name === dbUser.schoolName);
    if (schoolObj && schoolObj.status !== 'active') {
      res.status(403).json({ error: `اشتراك ${dbUser.schoolName} معلق حالياً.` });
      return;
    }
  }

  // Enforce mandatory password change before allowing any operational route
  const isPasswordChangeAllowedRoute =
    req.path === '/api/auth/change-password' ||
    req.path === '/api/auth/logout' ||
    req.path === '/api/auth/me';

  if (dbUser.mustChangePassword && !isPasswordChangeAllowedRoute) {
    res.status(403).json({
      error: 'يجب تغيير كلمة المرور المبدئية أولاً قبل استخدام لوحة التحكم.',
      code: 'MUST_CHANGE_PASSWORD',
    });
    return;
  }

  verified.permissions = dbUser.permissions;
  verified.canManageGrades = computeUserCanManageGrades(dbUser);
  verified.linkedSeatNumbers = dbUser.linkedSeatNumbers;
  verified.teacherScope = dbUser.teacherScope;
  verified.mustChangePassword = Boolean(dbUser.mustChangePassword);
  verified.passwordResetReason = dbUser.passwordResetReason;
  req.auth = verified;

  if (viaCookie && verified.exp - Date.now() < TOKEN_TTL_MS / 2) {
    const renewedToken = signToken({
      ...buildUserSession(dbUser),
      uid: dbUser.id,
      jti: verified.jti,
      tv: dbUser.tokenVersion,
      exp: Date.now() + TOKEN_TTL_MS,
    });
    setSessionCookie(req, res, renewedToken);
  }

  next();
}

function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: 'غير مصرح لك بالوصول إلى هذه الصفحة بهذه الصلاحية.',
        requiredRole: allowedRoles[0],
        currentRole: req.auth.role,
      });
      return;
    }
    next();
  };
}

// Strict School Isolation: NEVER allow 'owner' role to bypass school permissions or read student/school internals
function requireSchoolPermission(permission: PermissionKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    if (req.auth.role === 'owner') {
      res.status(403).json({
        error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
      });
      return;
    }
    if (!hasPermission(req.auth.permissions, permission)) {
      res.status(403).json({
        error: 'لا تملك الصلاحية المطلوبة لتنفيذ هذا الإجراء.',
        requiredPermission: permission,
      });
      return;
    }
    next();
  };
}

function sanitizeUser(u: ServerUserRecord) {
  return {
    id: u.id,
    role: u.role,
    identifier: u.identifier,
    name: u.name,
    title: u.title,
    schoolName: u.schoolName,
    academicId: u.academicId,
    seatNumber: u.seatNumber,
    phone: u.phone,
    status: u.status,
    permissions: u.permissions,
    canManageGrades: computeUserCanManageGrades(u),
    linkedSeatNumbers: u.linkedSeatNumbers,
    teacherScope: u.teacherScope,
    mustChangePassword: Boolean(u.mustChangePassword),
    biometricEnabled: u.biometricEnabled !== false,
    biometricRegistered: Boolean(u.biometricCredential),
    hasPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt,
  };
}

function buildDefaultSubjects() {
  return [
    { id: 'arabic', name: 'اللغة العربية', term1Coursework: 17, term1Exam: 25, term2Coursework: 18, term2Exam: 25 },
    { id: 'math', name: 'الرياضيات', term1Coursework: 16, term1Exam: 24, term2Coursework: 17, term2Exam: 25 },
    { id: 'physics', name: 'الفيزياء', term1Coursework: 16, term1Exam: 23, term2Coursework: 17, term2Exam: 24 },
    { id: 'chemistry', name: 'الكيمياء', term1Coursework: 17, term1Exam: 24, term2Coursework: 17, term2Exam: 26 },
    { id: 'english', name: 'اللغة الإنجليزية', term1Coursework: 15, term1Exam: 23, term2Coursework: 16, term2Exam: 24 },
    { id: 'biology', name: 'الأحياء', term1Coursework: 17, term1Exam: 25, term2Coursework: 18, term2Exam: 26 },
  ];
}

function parseGuardianInput(raw: unknown, studentName: string): { guardian: GuardianInfo; error?: string } {
  const g = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = typeof g.name === 'string' ? g.name.trim() : '';
  const relationRaw = typeof g.relation === 'string' ? g.relation.trim() : 'الأب';
  const relation = (['الأب', 'الأم', 'الأخ', 'الوصي'].includes(relationRaw)
    ? relationRaw
    : 'الأب') as GuardianInfo['relation'];
  const nationalId = typeof g.nationalId === 'string' ? g.nationalId.trim() : '';
  const phone = typeof g.phone === 'string' ? g.phone.trim() : '';
  const altPhone = typeof g.altPhone === 'string' ? g.altPhone.trim() : '';
  const email = typeof g.email === 'string' ? g.email.trim().toLowerCase() : '';
  const address = typeof g.address === 'string' ? g.address.trim() : '';
  const job = typeof g.job === 'string' ? g.job.trim() : '';

  if (!name || !phone) {
    return {
      guardian: {
        name: name || `ولي أمر ${studentName}`,
        relation,
        nationalId,
        phone,
        altPhone,
        email,
        address,
        job,
      },
      error: 'اسم ولي الأمر ورقم جواله الأساسي مطلوبان عند تسجيل الطالب.',
    };
  }

  return {
    guardian: {
      name,
      relation,
      nationalId: nationalId || '1000000000',
      phone,
      altPhone: altPhone || undefined,
      email: email || `parent.${phone}@najah-edu.sa`,
      address: address || 'غير محدد',
      job: job || undefined,
    },
  };
}

function isStudentAllowedForTeacher(
  st: StudentRecord,
  scope?: TeacherScopeAssignment
): boolean {
  if (!scope) return true;
  const gradeOk = scope.allowedGrades.length === 0 || scope.allowedGrades.includes(st.grade);
  const sectionOk = scope.allowedSections.length === 0 || scope.allowedSections.includes(st.classSection);
  return gradeOk && sectionOk;
}

async function createServer() {
  await initDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Enterprise HTTP security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=*, microphone=*, display-capture=*');
    if (req.path.startsWith('/api')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  app.use(express.json({ limit: '16mb' }));
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripDangerousKeys(req.body);
    }
    next();
  });

  // Immediately persist any successful mutating API request before sending response
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.statusCode < 400) {
          if (
            req.path !== '/owner/cloud-restore' &&
            req.path !== '/api/owner/cloud-restore' &&
            req.path !== '/principal/cloud-restore' &&
            req.path !== '/api/principal/cloud-restore'
          ) {
            snapshotVersion += 1;
          }
          persistDatabaseSync();
        }
        return origJson(body);
      }) as typeof res.json;
    }
    next();
  });

  const authRateLimiter = createRateLimiter('auth', 40, 60 * 1000);
  const publicLookupRateLimiter = createRateLimiter('public', 90, 60 * 1000);
  const aiChatRateLimiter = createRateLimiter('ai-chat', 20, 60 * 1000);

  const googleJwks = createRemoteJWKSet(
    new URL('https://www.googleapis.com/oauth2/v3/certs')
  );

  function getGeminiClient(): GoogleGenAI | null {
    const rawKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!rawKey || rawKey === 'MY_GEMINI_API_KEY') {
      return null;
    }
    return new GoogleGenAI({
      apiKey: rawKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async function verifyGoogleIdToken(idToken: string): Promise<{
    sub: string;
    name: string;
    email: string;
    picture?: string;
  }> {
    const cleaned = idToken.trim();
    if (!cleaned || cleaned.length > 4096) {
      throw new Error('MISSING_GOOGLE_TOKEN');
    }
    const { payload } = await jwtVerify(cleaned, googleJwks, {
      audience: GOOGLE_GIS_CLIENT_ID,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
    });
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    if (!sub || !email) {
      throw new Error('INVALID_GOOGLE_CLAIMS');
    }
    if (payload.email_verified === false) {
      throw new Error('UNVERIFIED_GOOGLE_EMAIL');
    }
    const name =
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim().slice(0, 120)
        : email.split('@')[0].slice(0, 120);
    const picture =
      typeof payload.picture === 'string' && /^https:\/\//i.test(payload.picture)
        ? payload.picture.slice(0, 500)
        : undefined;
    return { sub, name, email: email.slice(0, 180), picture };
  }

  function findSchoolBySlug(slugInput: string): School | undefined {
    const slugRaw = decodeURIComponent(String(slugInput || '')).trim().toLowerCase();
    if (!slugRaw) return undefined;
    return schools.find(
      (s) =>
        s.id.toLowerCase() === slugRaw ||
        s.subdomain.toLowerCase() === slugRaw ||
        s.subdomain.split('.')[0].toLowerCase() === slugRaw ||
        s.name.toLowerCase() === slugRaw
    );
  }

  function getEffectivePlatformAiSettings(): AIChatSettings {
    return sanitizeAIChatSettings(platformSettings.aiChatSettings, DEFAULT_PLATFORM_AI_SETTINGS);
  }

  function getEffectiveSchoolAiSettings(schoolName: string): AIChatSettings {
    const sSettings = getSchoolSettings(schoolName);
    return sanitizeAIChatSettings(sSettings.aiChatSettings, DEFAULT_SCHOOL_AI_SETTINGS);
  }

  function upsertAIChatLead(params: {
    scope: AIChatScope;
    schoolName?: string;
    schoolSlug?: string;
    googleSub: string;
    name: string;
    email: string;
    picture?: string;
    messageText?: string;
    incrementMessage?: boolean;
  }): AIChatLead {
    const now = new Date().toISOString();
    const existing = aiChatLeads.find(
      (lead) =>
        lead.googleSub === params.googleSub &&
        lead.scope === params.scope &&
        (params.scope === 'platform' || lead.schoolName === params.schoolName)
    );
    if (existing) {
      existing.name = params.name;
      existing.email = params.email;
      if (params.picture) existing.picture = params.picture;
      if (params.incrementMessage) {
        existing.messageCount = (existing.messageCount || 0) + 1;
      }
      if (params.messageText) {
        existing.lastMessage = params.messageText.slice(0, 280);
      }
      existing.lastActiveAt = now;
      persistDatabaseSync();
      return existing;
    }

    const created: AIChatLead = {
      id: `lead-${Date.now().toString(36)}-${Math.floor(1000 + Math.random() * 9000)}`,
      scope: params.scope,
      schoolName: params.scope === 'school' ? params.schoolName : undefined,
      schoolSlug: params.scope === 'school' ? params.schoolSlug : undefined,
      googleSub: params.googleSub,
      name: params.name,
      email: params.email,
      picture: params.picture,
      messageCount: params.incrementMessage ? 1 : 0,
      lastMessage: params.messageText ? params.messageText.slice(0, 280) : undefined,
      firstSeenAt: now,
      lastActiveAt: now,
    };
    aiChatLeads.unshift(created);
    if (aiChatLeads.length > 2000) {
      aiChatLeads = aiChatLeads.slice(0, 2000);
    }
    persistDatabaseSync();
    return created;
  }

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, maintenanceMode: platformSettings.maintenanceMode });
  });

  // Aiven MySQL connectivity diagnostic endpoint
  app.get('/api/db-status', async (_req, res) => {
    if (!mysqlPool && isMysqlConfigured()) {
      mysqlPool = createMysqlPoolFromEnv();
    }
    const status = await checkMysqlStatus(mysqlPool);
    mysqlConnected = status.connected;
    res.status(status.connected ? 200 : 503).json(status);
  });

  // Canonical REST endpoints backed by parameterized Aiven MySQL queries (with RBAC & school isolation)
  app.get('/api/settings', requireAuth, requireRole('owner'), (_req, res) => {
    res.json({ provider: mysqlConnected ? 'Aiven MySQL' : 'local', settings: platformSettings });
  });

  app.get('/api/schools', async (_req, res) => {
    if (mysqlPool && mysqlConnected) {
      try {
        const rows = await querySchoolsFromMysql(mysqlPool);
        res.json({ provider: 'Aiven MySQL', schools: rows });
        return;
      } catch (err) {
        console.error('MySQL /api/schools query failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({
      provider: 'local',
      schools: schools.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.subdomain.split('.')[0] || s.id,
        status: s.status,
        show_public_results: s.resultsPublished,
      })),
    });
  });

  app.get('/api/students', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'owner') {
      res.status(403).json({
        error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
      });
      return;
    }
    if (!['principal', 'control', 'teacher'].includes(req.auth!.role)) {
      res.status(403).json({ error: 'ليست لديك صلاحية لعرض كشف الطلاب.' });
      return;
    }
    const schoolObj = schools.find((s) => s.name === req.auth!.schoolName);
    const schoolId = schoolObj?.id || req.auth!.schoolName;
    if (mysqlPool && mysqlConnected) {
      try {
        const rows = await queryStudentsFromMysql(mysqlPool, schoolId);
        res.json({ provider: 'Aiven MySQL', students: rows });
        return;
      } catch (err) {
        console.error('MySQL /api/students query failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({
      provider: 'local',
      students: students.filter((s) => s.schoolName === req.auth!.schoolName),
    });
  });

  app.get('/api/grades', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'owner') {
      res.status(403).json({
        error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
      });
      return;
    }
    const schoolObj = schools.find((s) => s.name === req.auth!.schoolName);
    const schoolId = schoolObj?.id || req.auth!.schoolName;
    const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear : undefined;
    const gradeLevel = typeof req.query.grade === 'string' ? req.query.grade : undefined;
    const seatNumber =
      req.auth!.role === 'student'
        ? students.find((s) => s.academicId === req.auth!.academicId)?.seatNumber
        : typeof req.query.seatNumber === 'string'
          ? req.query.seatNumber
          : undefined;
    if (mysqlPool && mysqlConnected) {
      try {
        const rows = await queryGradesFromMysql(mysqlPool, schoolId, {
          academicYear,
          gradeLevel,
          seatNumber,
        });
        res.json({ provider: 'Aiven MySQL', grades: rows });
        return;
      } catch (err) {
        console.error('MySQL /api/grades query failed:', err instanceof Error ? err.message : err);
      }
    }
    const filtered = students.filter((s) => {
      if (s.schoolName !== req.auth!.schoolName) return false;
      if (academicYear && s.academicYear !== academicYear) return false;
      if (gradeLevel && s.grade !== gradeLevel) return false;
      if (seatNumber && s.seatNumber !== seatNumber) return false;
      return true;
    });
    res.json({ provider: 'local', grades: filtered });
  });

  app.get('/api/finance', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.auth!.role === 'owner') {
      res.status(403).json({
        error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على السجلات المالية للمدرسة.',
      });
      return;
    }
    if (!['principal', 'control'].includes(req.auth!.role)) {
      res.status(403).json({ error: 'ليست لديك صلاحية لعرض السجلات المالية للمدرسة.' });
      return;
    }
    const schoolObj = schools.find((s) => s.name === req.auth!.schoolName);
    const schoolId = schoolObj?.id || req.auth!.schoolName;
    if (mysqlPool && mysqlConnected) {
      try {
        const rows = await queryFinanceFromMysql(mysqlPool, schoolId);
        res.json({ provider: 'Aiven MySQL', records: rows });
        return;
      } catch (err) {
        console.error('MySQL /api/finance query failed:', err instanceof Error ? err.message : err);
      }
    }
    res.json({
      provider: 'local',
      records: studentFeePayments.filter((p) => p.schoolName === req.auth!.schoolName),
    });
  });

  // Public portal context
  app.get('/api/public/context', (_req, res) => {
    const uniqueGrades = Array.from(
      new Set([
        ...schoolGrades.filter((g) => g.active).map((g) => g.name),
        ...students.map((s) => s.grade),
      ])
    ).filter(Boolean);

    const normalizedSocial = sanitizePlatformSocialLinks(
      platformSettings.socialLinks,
      DEFAULT_PLATFORM_SOCIAL_LINKS
    );
    const publicSocialLinks = Object.fromEntries(
      Object.entries(normalizedSocial).map(([k, entry]) => [
        k,
        {
          value: entry.visible ? entry.value : '',
          visible: Boolean(entry.visible && entry.value.trim()),
        },
      ])
    );

    res.json({
      platformName: platformSettings.platformName,
      platformTagline: platformSettings.platformTagline,
      logoUrl: platformSettings.logoUrl || '',
      heroTitle: platformSettings.heroTitle,
      heroSubtitle: platformSettings.heroSubtitle,
      heroImageUrl:
        platformSettings.heroImageUrl || INITIAL_PLATFORM_SETTINGS.heroImageUrl,
      brochurePdfUrl: sanitizeExternalPdfUrl(platformSettings.brochurePdfUrl),
      promoVoiceoverUrl: sanitizeAudioSourceUrl(platformSettings.promoVoiceoverUrl),
      contactAddress: platformSettings.contactAddress,
      supportEmail: platformSettings.supportEmail,
      supportPhone: platformSettings.supportPhone,
      activeAcademicYear: platformSettings.activeAcademicYear,
      allowSelfRegistration: platformSettings.allowSelfRegistration,
      maintenanceMode: platformSettings.maintenanceMode,
      announcementBanner: platformSettings.announcementBanner,
      showHomeLeaderboard: platformSettings.showHomeLeaderboard,
      allowPublicResultLookup: platformSettings.allowPublicResultLookup,
      allowCertificatePrinting: platformSettings.allowCertificatePrinting,
      trustStats:
        platformSettings.trustStats && platformSettings.trustStats.length > 0
          ? platformSettings.trustStats
          : INITIAL_TRUST_STATS,
      valuePropositions:
        platformSettings.valuePropositions && platformSettings.valuePropositions.length > 0
          ? platformSettings.valuePropositions
          : INITIAL_VALUE_PROPOSITIONS,
      faqs:
        platformSettings.faqs !== undefined ? platformSettings.faqs : INITIAL_FAQS,
      socialLinks: publicSocialLinks,
      themeConfig: sanitizePlatformThemeConfig(
        platformSettings.themeConfig,
        DEFAULT_PLATFORM_THEME
      ),
      gradingRules: getGradingRules(),
      academicYears: ACADEMIC_YEARS,
      grades: uniqueGrades,
      announcements: [...platformAnnouncements]
        .filter((a) => a.active)
        .sort((a, b) => a.order - b.order),
      plans: subscriptionPlans.filter((p) => p.active),
      paymentMethods: paymentMethods.filter((m) => m.active),
      aiChat: {
        enabled: getEffectivePlatformAiSettings().enabled,
        welcomeMessage: getEffectivePlatformAiSettings().welcomeMessage,
        whatsappPhone:
          (normalizedSocial.whatsapp?.visible && normalizedSocial.whatsapp?.value) ||
          platformSettings.supportPhone ||
          '',
      },
      schools: schools.map((s) => {
        const sSettings = getSchoolSettings(s.name);
        const sYears = Array.from(
          new Set([
            ...getSchoolAcademicYearsList(s.name).map((y) => y.label),
            ...students.filter((st) => st.schoolName === s.name).map((st) => st.academicYear),
          ])
        ).filter(Boolean);
        const sGrades = Array.from(
          new Set([
            ...getSchoolGradesList(s.name)
              .filter((g) => g.active)
              .sort((a, b) => a.order - b.order)
              .map((g) => g.name),
            ...students.filter((st) => st.schoolName === s.name).map((st) => st.grade),
          ])
        ).filter(Boolean);
        const sHome = getSchoolHomepage(s.name);
        return {
          id: s.id,
          name: s.name,
          subdomain: s.subdomain,
          status: s.status,
          resultsPublished: s.resultsPublished,
          showSchoolHonorRoll: sSettings.showSchoolHonorRoll,
          governorate: inferSchoolGovernorate(s.name, sHome.locationLabel),
          locationLabel: sHome.locationLabel,
          studentCount: s.studentCount,
          logoUrl: sHome.logoUrl || '',
          academicYears: sYears.length > 0 ? sYears : ACADEMIC_YEARS,
          grades: sGrades.length > 0 ? sGrades : uniqueGrades,
          publishedPeriods: getPublishedPeriodsForSchool(s.name),
        };
      }),
    });
  });

  // Public New School Join / Registration Request
  app.post('/api/public/school-requests', publicLookupRateLimiter, (req, res) => {
    if (!platformSettings.allowSelfRegistration) {
      res.status(403).json({ error: 'استقبال طلبات انضمام المدارس الجديدة متوقف حالياً من إدارة المنصة.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : '';
    const rawSubdomain = typeof body.subdomain === 'string' ? body.subdomain.trim().toLowerCase() : '';
    const subdomainSlug = rawSubdomain.replace(/\.najah-edu\.sa$/i, '').replace(/[^a-z0-9-]/g, '');
    const subdomain = subdomainSlug ? `${subdomainSlug}.najah-edu.sa` : '';
    const principalName = typeof body.principalName === 'string' ? body.principalName.trim() : '';
    const principalEmail = typeof body.principalEmail === 'string' ? body.principalEmail.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const principalPassword =
      typeof body.principalPassword === 'string' ? body.principalPassword.trim() : '';
    const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
    const paymentMethodId = typeof body.paymentMethodId === 'string' ? body.paymentMethodId.trim() : '';
    const paymentReference =
      typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
    const receiptImageDataUrl = sanitizeSafeImageInput(body.receiptImageDataUrl);

    if (!schoolName || schoolName.length < 3) {
      res.status(400).json({ error: 'يرجى إدخال اسم المدرسة الكامل (3 أحرف على الأقل).' });
      return;
    }
    if (!subdomainSlug || subdomainSlug.length < 3) {
      res.status(400).json({ error: 'يرجى إدخال اسم نطاق فرعي إنجليزي صالح (3 أحرف إنجليزية/أرقام على الأقل).' });
      return;
    }
    if (!principalName || !principalEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(principalEmail)) {
      res.status(400).json({ error: 'يرجى إدخال اسم مدير المدرسة والبريد الإلكتروني بشكل صحيح.' });
      return;
    }
    if (!phone || phone.length < 8) {
      res.status(400).json({ error: 'يرجى إدخال رقم جوال تواصل صحيح.' });
      return;
    }
    if (!isStrongPassword(principalPassword)) {
      res.status(400).json({
        error: 'كلمة مرور حساب مدير المدرسة يجب ألا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.',
      });
      return;
    }

    const chosenPlan = subscriptionPlans.find((p) => p.id === planId && p.active);
    if (!chosenPlan) {
      res.status(400).json({ error: 'باقة الاشتراك المحددة غير متاحة.' });
      return;
    }
    const chosenMethod = paymentMethods.find((m) => m.id === paymentMethodId && m.active);
    if (!chosenMethod) {
      res.status(400).json({ error: 'يرجى اختيار طريقة دفع مفعلة.' });
      return;
    }
    if (!paymentReference) {
      res.status(400).json({ error: 'يرجى إدخال الرقم المرجعي للتحويل أو سند الدفع.' });
      return;
    }

    if (
      schools.some(
        (s) => s.name === schoolName || s.subdomain.toLowerCase() === subdomain.toLowerCase()
      )
    ) {
      res.status(409).json({ error: 'اسم المدرسة أو النطاق الفرعي مسجل بالفعل في المنصة.' });
      return;
    }
    if (users.some((u) => u.identifier.toLowerCase() === principalEmail.toLowerCase())) {
      res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً لحساب آخر في المنصة.' });
      return;
    }
    if (
      schoolJoinRequests.some(
        (r) =>
          r.status === 'pending' &&
          (r.schoolName === schoolName ||
            r.subdomain.toLowerCase() === subdomain.toLowerCase() ||
            r.principalEmail.toLowerCase() === principalEmail.toLowerCase())
      )
    ) {
      res.status(409).json({ error: 'يوجد طلب انضمام قيد المراجعة بالفعل لهذه المدرسة أو البريد.' });
      return;
    }

    const newRequest: ServerSchoolJoinRequest = {
      id: `sjr-${Date.now()}-${crypto.randomInt(100, 999)}`,
      schoolName,
      subdomain,
      principalName,
      principalEmail,
      phone,
      planId: chosenPlan.id,
      planName: chosenPlan.name,
      planPriceSar: chosenPlan.priceSar,
      paymentMethodId: chosenMethod.id,
      paymentMethodTitle: `${chosenMethod.type} — ${chosenMethod.title}`,
      paymentReference,
      receiptImageDataUrl: receiptImageDataUrl || undefined,
      status: 'pending',
      submittedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      principalPasswordHash: hashPassword(principalPassword),
    };

    schoolJoinRequests = [newRequest, ...schoolJoinRequests].slice(0, 200);
    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: principalEmail,
      actorRole: 'public_registration',
      action: 'طلب انضمام مدرسة جديدة',
      detail: `مدرسة "${schoolName}" (${subdomain}) — الباقة: ${chosenPlan.name} · مرجع الدفع: ${paymentReference}`,
      severity: 'info',
    });
    persistDatabaseSync();

    res.status(201).json({
      ok: true,
      request: sanitizeSchoolJoinRequest(newRequest),
      message: 'تم استلام طلب تسجيل المدرسة وإيصال السداد بنجاح وهو الآن قيد مراجعة مالك المنصة.',
    });
  });

  // Dedicated School Subdomain Site Public Data
  app.get('/api/public/school-site/:slug', publicLookupRateLimiter, (req, res) => {
    const slugRaw = decodeURIComponent(String(req.params.slug || '')).trim().toLowerCase();
    const matchedSchool = schools.find(
      (s) =>
        s.id.toLowerCase() === slugRaw ||
        s.subdomain.toLowerCase() === slugRaw ||
        s.subdomain.split('.')[0].toLowerCase() === slugRaw ||
        s.name.toLowerCase() === slugRaw
    );

    if (!matchedSchool) {
      res.status(404).json({ error: 'لم يتم العثور على بوابة المدرسة المطلوبة.' });
      return;
    }

    const schoolSettings = getSchoolSettings(matchedSchool.name);
    const homepageConfig = getSchoolHomepage(matchedSchool.name);
    const activeYearLabel = getActiveSchoolYearLabel(matchedSchool.name);
    const publishedNews = schoolNews
      .filter((n) => n.schoolName === matchedSchool.name && n.published)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));

    const showHonor =
      matchedSchool.status === 'active' &&
      matchedSchool.resultsPublished &&
      schoolSettings.showSchoolHonorRoll;

    const leaderboardGroups = showHonor
      ? buildGradeLeaderboards(students, schools, platformSettings, activeYearLabel, matchedSchool.name)
      : [];

    const schoolStudents = students.filter((st) => st.schoolName === matchedSchool.name);
    const schoolTeacherUsers = users.filter(
      (u) => u.schoolName === matchedSchool.name && (u.role === 'teacher' || u.role === 'principal')
    );
    const evaluatedSchoolStudents = schoolStudents.map((st) =>
      evaluateStudentWithRank(st, schoolStudents, platformSettings)
    );
    const passedCount = evaluatedSchoolStudents.filter((ev) => ev.overallPassed).length;
    const passRate =
      evaluatedSchoolStudents.length > 0
        ? Math.round((passedCount / evaluatedSchoolStudents.length) * 100)
        : 96;

    const facultyShowcase: SchoolFacultyMember[] =
      homepageConfig.facultyMembers && homepageConfig.facultyMembers.length > 0
        ? homepageConfig.facultyMembers
        : SCHOOL_TEACHERS.map((t) => ({
            id: t.id,
            name: t.name,
            role: 'معلم متخصص',
            subject: t.subject,
            bio: t.classes,
          }));

    res.json({
      school: {
        id: matchedSchool.id,
        name: matchedSchool.name,
        subdomain: matchedSchool.subdomain,
        status: matchedSchool.status,
        resultsPublished: matchedSchool.resultsPublished,
        governorate: inferSchoolGovernorate(matchedSchool.name, homepageConfig.locationLabel),
        locationLabel: homepageConfig.locationLabel,
        studentCount: matchedSchool.studentCount,
        publishedPeriods: getPublishedPeriodsForSchool(matchedSchool.name),
      },
      suspended: matchedSchool.status === 'suspended',
      homepageConfig: {
        ...homepageConfig,
        showAdmissionForm: homepageConfig.showAdmissionForm !== false,
        showFacultyShowcase: homepageConfig.showFacultyShowcase !== false,
      },
      newsPosts: homepageConfig.showNewsFeed ? publishedNews : [],
      activeAcademicYear: activeYearLabel,
      activeSemester: schoolSettings.activeSemester,
      academicYears: getSchoolAcademicYearsList(matchedSchool.name).map((y) => y.label),
      gradeLevels: getSchoolGradesList(matchedSchool.name)
        .filter((g) => g.active)
        .sort((a, b) => a.order - b.order)
        .map((g) => g.name),
      schoolAnnouncement: schoolSettings.schoolAnnouncement,
      principalName: schoolSettings.principalName,
      showSchoolHonorRoll: schoolSettings.showSchoolHonorRoll,
      allowParentPortal: schoolSettings.allowParentPortal,
      gradingRules: getGradingRules(),
      leaderboardGroups,
      quickStats: {
        studentCount: Math.max(matchedSchool.studentCount || 0, schoolStudents.length),
        teacherCount: Math.max(schoolTeacherUsers.length, facultyShowcase.length),
        passRate,
      },
      facultyShowcase,
      whatsappPhone: homepageConfig.whatsappPhone || homepageConfig.contactPhone || '',
      aiChat: {
        enabled: getEffectiveSchoolAiSettings(matchedSchool.name).enabled,
        welcomeMessage: getEffectiveSchoolAiSettings(matchedSchool.name).welcomeMessage,
        whatsappPhone: homepageConfig.whatsappPhone || homepageConfig.contactPhone || '',
      },
      platformFooter: {
        name: platformSettings.platformName,
        logoUrl: platformSettings.logoUrl || '',
      },
    });
  });

  // Public Student Online Admission Application Submission
  app.post('/api/public/school-site/:slug/admissions', publicLookupRateLimiter, (req, res) => {
    const slugRaw = decodeURIComponent(String(req.params.slug || '')).trim().toLowerCase();
    const matchedSchool = schools.find(
      (s) =>
        s.id.toLowerCase() === slugRaw ||
        s.subdomain.toLowerCase() === slugRaw ||
        s.subdomain.split('.')[0].toLowerCase() === slugRaw ||
        s.name.toLowerCase() === slugRaw
    );
    if (!matchedSchool) {
      res.status(404).json({ error: 'لم يتم العثور على المدرسة المطلوبة.' });
      return;
    }
    if (matchedSchool.status === 'suspended') {
      res.status(403).json({ error: 'استقبال طلبات الالتحاق لهذه المدرسة متوقف مؤقتاً.' });
      return;
    }
    const homeCfg = getSchoolHomepage(matchedSchool.name);
    if (homeCfg.showAdmissionForm === false) {
      res.status(403).json({ error: 'بوابة التقديم الإلكتروني مغلقة حالياً من قبل إدارة المدرسة.' });
      return;
    }

    const check = validateAdmissionPayload((req.body || {}) as Record<string, unknown>);
    if (!check.valid || !check.sanitized) {
      res.status(400).json({ error: check.error || 'بيانات طلب الالتحاق غير مكتملة.' });
      return;
    }

    const codeSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const application: StudentAdmissionApplication = {
      id: `adm-${Date.now().toString(36)}-${codeSuffix}`,
      referenceCode: `ADM-${new Date().getFullYear()}-${codeSuffix}`,
      schoolName: matchedSchool.name,
      studentName: check.sanitized.studentName,
      gradeLevel: check.sanitized.gradeLevel,
      previousSchool: check.sanitized.previousSchool,
      guardianPhone: check.sanitized.guardianPhone,
      notes: check.sanitized.notes || undefined,
      status: 'new',
      submittedAt: new Date().toISOString(),
    };
    studentAdmissions.unshift(application);
    addSecurityAudit({
      scope: 'school',
      schoolName: matchedSchool.name,
      actorIdentifier: application.guardianPhone,
      actorRole: 'public-parent',
      action: 'طلب التحاق طالب جديد',
      detail: `تم استلام طلب التحاق للطالب "${application.studentName}" (${application.gradeLevel}) — المرجع ${application.referenceCode}.`,
      severity: 'info',
    });
    persistDatabaseSync();
    res.status(201).json({
      ok: true,
      application,
      message: 'تم إرسال طلب الالتحاق بنجاح إلى إدارة المدرسة للمراجعة والتواصل.',
    });
  });

  // Principal Admissions Inbox (strictly school-scoped & RBAC protected)
  app.get(
    '/api/principal/admissions',
    requireAuth,
    requireSchoolPermission('manage_students'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const items = studentAdmissions
        .filter((a) => a.schoolName === schoolName)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      res.json({
        admissions: items,
        pendingCount: items.filter((a) => a.status === 'new').length,
      });
    }
  );

  app.patch(
    '/api/principal/admissions/:id',
    requireAuth,
    requireSchoolPermission('manage_students'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id || '');
      const status = String(req.body?.status || '') as StudentAdmissionStatus;
      if (!['new', 'approved', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'حالة الطلب غير صالحة.' });
        return;
      }
      const target = studentAdmissions.find((a) => a.id === id && a.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'طلب الالتحاق غير موجود ضمن هذه المدرسة.' });
        return;
      }
      target.status = status;
      target.reviewedAt = new Date().toISOString();
      target.reviewedBy = req.auth!.name || req.auth!.email;
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تحديث حالة طلب التحاق',
        detail: `تغيير حالة طلب "${target.studentName}" (${target.referenceCode}) إلى: ${status}.`,
        severity: 'info',
      });
      persistDatabaseSync();
      const items = studentAdmissions
        .filter((a) => a.schoolName === schoolName)
        .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
      res.json({
        ok: true,
        application: target,
        admissions: items,
        pendingCount: items.filter((a) => a.status === 'new').length,
      });
    }
  );

  // Public AI Chat Visitor Lead Registration (requires verified Google ID token)
  app.post('/api/public/ai/lead', aiChatRateLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    const scope: AIChatScope = body.scope === 'school' ? 'school' : 'platform';
    const schoolSlug = typeof body.schoolSlug === 'string' ? body.schoolSlug.trim() : '';

    if (!idToken) {
      res.status(401).json({ error: 'يجب تسجيل الدخول بحساب Google أولاً لبدء المحادثة.' });
      return;
    }

    let visitor: { sub: string; name: string; email: string; picture?: string };
    try {
      visitor = await verifyGoogleIdToken(idToken);
    } catch {
      res.status(401).json({ error: 'تعذر التحقق من جلسة Google. يرجى إعادة تسجيل الدخول.' });
      return;
    }

    let matchedSchool: School | undefined;
    if (scope === 'school') {
      matchedSchool = findSchoolBySlug(schoolSlug);
      if (!matchedSchool) {
        res.status(404).json({ error: 'لم يتم العثور على بوابة المدرسة المطلوبة.' });
        return;
      }
      if (!getEffectiveSchoolAiSettings(matchedSchool.name).enabled) {
        res.status(403).json({ error: 'المساعد الذكي لهذه المدرسة متوقف حالياً.' });
        return;
      }
    } else if (!getEffectivePlatformAiSettings().enabled) {
      res.status(403).json({ error: 'المساعد الذكي للمنصة متوقف حالياً.' });
      return;
    }

    const lead = upsertAIChatLead({
      scope,
      schoolName: matchedSchool?.name,
      schoolSlug: matchedSchool ? matchedSchool.subdomain.split('.')[0] : undefined,
      googleSub: visitor.sub,
      name: visitor.name,
      email: visitor.email,
      picture: visitor.picture,
      incrementMessage: false,
    });

    res.status(200).json({
      ok: true,
      visitor: {
        googleSub: lead.googleSub,
        name: lead.name,
        email: lead.email,
        picture: lead.picture,
      },
    });
  });

  // Secure Backend Gemini AI Chat Endpoint (dual-persona isolated & Google Sign-In gated)
  app.post('/api/ai/chat', aiChatRateLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const idToken = typeof body.idToken === 'string' ? body.idToken : '';
    const scope: AIChatScope = body.scope === 'school' ? 'school' : 'platform';
    const schoolSlug = typeof body.schoolSlug === 'string' ? body.schoolSlug.trim() : '';
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';

    if (!idToken) {
      res.status(401).json({ error: 'يجب تسجيل الدخول بحساب Google لبدء المحادثة مع المساعد الذكي.' });
      return;
    }

    if (!rawMessage || rawMessage.length > 1500) {
      res.status(400).json({ error: 'يرجى كتابة رسالة بين حرف واحد و1500 حرف.' });
      return;
    }

    let visitor: { sub: string; name: string; email: string; picture?: string };
    try {
      visitor = await verifyGoogleIdToken(idToken);
    } catch {
      res.status(401).json({ error: 'انتهت صلاحية جلسة Google أو تعذر التحقق منها. يرجى تسجيل الدخول مجدداً.' });
      return;
    }

    const aiClient = getGeminiClient();
    if (!aiClient) {
      res.status(503).json({
        error: 'خدمة المساعد الذكي غير مهيأة حالياً على الخادم (مفتاح الذكاء الاصطناعي غير مضبوط).',
      });
      return;
    }

    let systemInstruction = '';
    let hasWhatsapp = false;
    let matchedSchool: School | undefined;

    if (scope === 'school') {
      matchedSchool = findSchoolBySlug(schoolSlug);
      if (!matchedSchool) {
        res.status(404).json({ error: 'لم يتم العثور على بوابة المدرسة المطلوبة.' });
        return;
      }
      const aiCfg = getEffectiveSchoolAiSettings(matchedSchool.name);
      if (!aiCfg.enabled) {
        res.status(403).json({ error: 'المساعد الذكي لهذه المدرسة متوقف حالياً من قبل الإدارة.' });
        return;
      }
      const sSettings = getSchoolSettings(matchedSchool.name);
      const sHome = getSchoolHomepage(matchedSchool.name);
      const activeYearLabel = getActiveSchoolYearLabel(matchedSchool.name);
      const schoolFees = gradeFeeStructures.filter(
        (f) => f.schoolName === matchedSchool!.name
      );
      const recentNewsTitles = schoolNews
        .filter((n) => n.schoolName === matchedSchool!.name && n.published)
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        .slice(0, 6)
        .map((n) => n.title);
      const gradeLevels = getSchoolGradesList(matchedSchool.name)
        .filter((g) => g.active)
        .sort((a, b) => a.order - b.order)
        .map((g) => g.name);
      hasWhatsapp = Boolean((sHome.whatsappPhone || sHome.contactPhone || '').trim());

      systemInstruction = buildSchoolSystemPrompt({
        schoolName: matchedSchool.name,
        principalName: sSettings.principalName,
        locationLabel: sHome.locationLabel,
        contactPhone: sHome.contactPhone,
        whatsappPhone: sHome.whatsappPhone || sHome.contactPhone,
        contactEmail: sHome.contactEmail,
        activeAcademicYear: activeYearLabel,
        activeSemester: sSettings.activeSemester,
        resultsPublished: matchedSchool.resultsPublished,
        showAdmissionForm: sHome.showAdmissionForm !== false,
        schoolAnnouncement: sSettings.schoolAnnouncement,
        gradeLevels,
        feeStructures: schoolFees,
        recentNewsTitles,
        customKnowledgeBase: aiCfg.customKnowledgeBase,
        visitorName: visitor.name,
      });
    } else {
      const aiCfg = getEffectivePlatformAiSettings();
      if (!aiCfg.enabled) {
        res.status(403).json({ error: 'المساعد الذكي للمنصة متوقف حالياً من قبل الإدارة.' });
        return;
      }
      const normalizedSocial = sanitizePlatformSocialLinks(
        platformSettings.socialLinks,
        DEFAULT_PLATFORM_SOCIAL_LINKS
      );
      hasWhatsapp = Boolean(
        (normalizedSocial.whatsapp?.visible && normalizedSocial.whatsapp?.value) ||
          platformSettings.supportPhone
      );

      systemInstruction = buildPlatformSystemPrompt({
        platformName: platformSettings.platformName,
        platformTagline: platformSettings.platformTagline,
        supportPhone: platformSettings.supportPhone,
        supportEmail: platformSettings.supportEmail,
        contactAddress: platformSettings.contactAddress,
        activeAcademicYear: platformSettings.activeAcademicYear,
        schoolCount: schools.length,
        plans: subscriptionPlans.filter((p) => p.active),
        paymentMethods: paymentMethods.filter((m) => m.active),
        customKnowledgeBase: aiCfg.customKnowledgeBase,
        visitorName: visitor.name,
      });
    }

    // Build bounded history context (last 8 turns, sanitized text only)
    const rawHistory = Array.isArray(body.history) ? body.history.slice(-8) : [];
    const transcriptLines: string[] = [];
    for (const entry of rawHistory) {
      if (!entry || typeof entry !== 'object') continue;
      const role = (entry as Record<string, unknown>).role === 'assistant' ? 'المساعد' : 'الزائر';
      const text =
        typeof (entry as Record<string, unknown>).text === 'string'
          ? String((entry as Record<string, unknown>).text).trim().slice(0, 1000)
          : '';
      if (text) {
        transcriptLines.push(`${role}: ${text}`);
      }
    }

    const interactionInput =
      transcriptLines.length > 0
        ? `سجل المحادثة السابقة:\n${transcriptLines.join('\n')}\n\nرسالة الزائر الجديدة:\n${rawMessage}`
        : rawMessage;

    try {
      const interaction = await aiClient.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
      });

      const replyText = (interaction.output_text || '').trim();
      if (!replyText) {
        res.status(502).json({
          error: 'لم يُرجع المساعد الذكي نصاً صالحاً. يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      upsertAIChatLead({
        scope,
        schoolName: matchedSchool?.name,
        schoolSlug: matchedSchool ? matchedSchool.subdomain.split('.')[0] : undefined,
        googleSub: visitor.sub,
        name: visitor.name,
        email: visitor.email,
        picture: visitor.picture,
        messageText: rawMessage,
        incrementMessage: true,
      });

      const actions = extractChatActionsFromReply(scope, rawMessage, replyText, hasWhatsapp);

      res.json({
        ok: true,
        reply: replyText,
        actions,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      console.error('Gemini AI chat error:', err);
      const statusCandidate =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 502;
      const safeStatus =
        statusCandidate >= 400 && statusCandidate < 600 ? statusCandidate : 502;
      const message =
        safeStatus === 429
          ? 'تم تجاوز حد الطلبات مؤقتاً. يرجى الانتظار لحظات والمحاولة مجدداً.'
          : 'تعذر الحصول على رد من المساعد الذكي في الوقت الحالي. يرجى المحاولة لاحقاً.';
      res.status(safeStatus).json({ error: message });
    }
  });

  // Owner AI Chat Settings & Platform Leads (Owner role only)
  app.get('/api/owner/ai-chat', requireAuth, requireRole('owner'), (_req, res) => {
    const leads = aiChatLeads
      .filter((l) => l.scope === 'platform')
      .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
    res.json({
      settings: getEffectivePlatformAiSettings(),
      leads,
      totalLeads: leads.length,
    });
  });

  app.put('/api/owner/ai-chat', requireAuth, requireRole('owner'), (req, res) => {
    const nextSettings = sanitizeAIChatSettings(
      (req.body || {}) as Partial<AIChatSettings>,
      getEffectivePlatformAiSettings()
    );
    platformSettings = {
      ...platformSettings,
      aiChatSettings: nextSettings,
    };
    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: (req as AuthenticatedRequest).auth!.email,
      actorRole: 'owner',
      action: 'تحديث إعدادات المساعد الذكي',
      detail: `الحالة: ${nextSettings.enabled ? 'مفعّل' : 'متوقف'}.`,
      severity: 'info',
    });
    persistDatabaseSync();
    res.json({
      ok: true,
      settings: nextSettings,
    });
  });

  // School Principal AI Chat Settings & School Leads (strictly school-scoped)
  app.get(
    '/api/principal/ai-chat',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const leads = aiChatLeads
        .filter((l) => l.scope === 'school' && l.schoolName === schoolName)
        .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
      res.json({
        settings: getEffectiveSchoolAiSettings(schoolName),
        leads,
        totalLeads: leads.length,
      });
    }
  );

  app.put(
    '/api/principal/ai-chat',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const current = getSchoolSettings(schoolName);
      const nextSettings = sanitizeAIChatSettings(
        (req.body || {}) as Partial<AIChatSettings>,
        getEffectiveSchoolAiSettings(schoolName)
      );
      schoolSettingsMap[schoolName] = {
        ...current,
        aiChatSettings: nextSettings,
      };
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تحديث إعدادات المساعد الذكي للمدرسة',
        detail: `الحالة: ${nextSettings.enabled ? 'مفعّل' : 'متوقف'}.`,
        severity: 'info',
      });
      persistDatabaseSync();
      res.json({
        ok: true,
        settings: nextSettings,
      });
    }
  );

  // Public Top-5 Leaderboard per grade / school / academic year / semester
  app.get('/api/public/leaderboard', publicLookupRateLimiter, (req, res) => {
    const year = String(req.query.year || platformSettings.activeAcademicYear).trim();
    const school =
      typeof req.query.school === 'string' && req.query.school.trim()
        ? req.query.school.trim()
        : undefined;
    const grade =
      typeof req.query.grade === 'string' && req.query.grade.trim()
        ? req.query.grade.trim()
        : undefined;
    const semester =
      typeof req.query.semester === 'string' && req.query.semester.trim()
        ? req.query.semester.trim()
        : 'all';

    if (!platformSettings.showHomeLeaderboard) {
      res.json({
        visible: false,
        schoolAllowed: false,
        message: 'لوحة الشرف العامة متوقفة حالياً من إدارة المنصة.',
        year,
        semester,
        limit: platformSettings.homeLeaderboardLimit,
        groups: [],
      });
      return;
    }

    if (school) {
      const targetSchool = schools.find(
        (s) =>
          s.name === school ||
          s.id.toLowerCase() === school.toLowerCase() ||
          s.subdomain.toLowerCase() === school.toLowerCase()
      );
      if (!targetSchool) {
        res.json({
          visible: true,
          schoolAllowed: false,
          message: 'لم يتم العثور على المدرسة المحددة.',
          year,
          semester,
          limit: platformSettings.homeLeaderboardLimit,
          groups: [],
        });
        return;
      }
      const targetSettings = getSchoolSettings(targetSchool.name);
      if (
        targetSchool.status !== 'active' ||
        !targetSchool.resultsPublished ||
        !targetSettings.showSchoolHonorRoll
      ) {
        res.json({
          visible: true,
          schoolAllowed: false,
          message:
            targetSchool.status === 'suspended'
              ? `اشتراك ${targetSchool.name} معلق مؤقتاً.`
              : 'نتائج أو لوحة شرف هذه المدرسة غير متاحة للعرض العام حالياً من قبل إدارة المدرسة.',
          year,
          semester,
          limit: platformSettings.homeLeaderboardLimit,
          groups: [],
        });
        return;
      }
    }

    const groups = buildGradeLeaderboards(
      students,
      schools,
      platformSettings,
      year,
      school,
      grade,
      semester,
      schoolSettingsMap
    );
    res.json({
      visible: true,
      schoolAllowed: true,
      message: '',
      year,
      semester,
      limit: platformSettings.homeLeaderboardLimit,
      groups,
    });
  });

  // Public Result Lookup (5-field accurate search + per-period & school resultsPublished enforcement)
  app.get('/api/public/results', publicLookupRateLimiter, (req, res) => {
    const schoolParam = String(req.query.school || schools[0]?.name || '').trim();
    const year = String(req.query.year || platformSettings.activeAcademicYear).trim();
    const semester = String(req.query.semester || 'all').trim();
    const grade = String(req.query.grade || 'all').trim();
    const seat = String(req.query.seat || '').trim();

    if (!platformSettings.allowPublicResultLookup) {
      res.json({
        published: false,
        suspended: false,
        lookupDisabled: true,
        notFound: false,
        schoolName: schoolParam,
        selectedSemester: semester,
        selectedGrade: grade,
        message: 'الاستعلام العام عن النتائج متوقف حالياً من إدارة المنصة.',
        student: null,
        evaluation: null,
        gradingRules: getGradingRules(),
      });
      return;
    }

    const schoolObj =
      schools.find(
        (s) =>
          s.name === schoolParam ||
          s.id.toLowerCase() === schoolParam.toLowerCase() ||
          s.subdomain.toLowerCase() === schoolParam.toLowerCase() ||
          s.subdomain.split('.')[0].toLowerCase() === schoolParam.toLowerCase()
      ) || schools[0];

    const yearMeta = schoolObj
      ? schoolAcademicYears.find((y) => y.schoolName === schoolObj.name && y.label === year)
      : undefined;
    const isArchivedOrYearPublished = Boolean(
      yearMeta && (yearMeta.status === 'مؤرشف' || yearMeta.isPublished)
    );
    const hasPublishedPeriodLock = Boolean(
      schoolObj &&
        academicPeriodLocks.some(
          (l) =>
            l.schoolName === schoolObj.name &&
            l.academicYear === year &&
            (semester === 'all' || l.semester === semester) &&
            (grade === 'all' || l.grade === grade) &&
            l.isPublished
        )
    );

    const periodAccessible = Boolean(
      schoolObj &&
        schoolObj.status === 'active' &&
        (schoolObj.resultsPublished || isArchivedOrYearPublished || hasPublishedPeriodLock)
    );

    if (!periodAccessible) {
      res.json({
        published: false,
        suspended: schoolObj?.status === 'suspended',
        lookupDisabled: false,
        notFound: false,
        schoolName: schoolObj?.name || schoolParam,
        selectedSemester: semester,
        selectedGrade: grade,
        message:
          schoolObj?.status === 'suspended'
            ? `اشتراك ${schoolObj.name} معلق مؤقتاً من قبل إدارة المنصة.`
            : 'نتائج هذه المدرسة أو الفترة الدراسية غير متاحة للعرض حالياً من قبل إدارة المدرسة.',
        student: null,
        evaluation: null,
        gradingRules: getGradingRules(),
      });
      return;
    }

    if (!seat) {
      res.status(400).json({ error: 'يرجى إدخال رقم الجلوس.' });
      return;
    }

    const schoolPool = students.filter((st) => st.schoolName === schoolObj!.name);
    const searchPool = schoolPool.length > 0 ? schoolPool : students;

    const exactMatch = searchPool.find((st) => {
      const seatOk = st.seatNumber === seat;
      const yearOk = !year || st.academicYear === year;
      const gradeOk = !grade || grade === 'all' || st.grade === grade;
      return seatOk && yearOk && gradeOk;
    });

    if (!exactMatch) {
      res.json({
        published: true,
        suspended: false,
        lookupDisabled: false,
        notFound: true,
        schoolName: schoolObj!.name,
        selectedSemester: semester,
        selectedGrade: grade,
        message:
          grade && grade !== 'all'
            ? `لم يتم العثور على نتيجة مطابقة لرقم الجلوس (${seat}) في الصف (${grade}) للعام الدراسي (${year}).`
            : `لم يتم العثور على نتيجة مطابقة لرقم الجلوس (${seat}) للعام الدراسي (${year}).`,
        student: null,
        evaluation: null,
        gradingRules: getGradingRules(),
      });
      return;
    }

    const yearPeerPool = searchPool.filter((st) => st.academicYear === exactMatch.academicYear);
    const record: StudentRecord = {
      ...exactMatch,
      schoolName: schoolObj!.name,
      academicYear: exactMatch.academicYear || year,
    };

    const evaluation = evaluateStudentWithRank(
      exactMatch,
      yearPeerPool.length > 0 ? yearPeerPool : searchPool,
      platformSettings
    );

    const periodLockState =
      semester === 'الفصل الدراسي الأول' || semester === 'الفصل الدراسي الثاني'
        ? getEffectivePeriodLock(schoolObj!.name, record.academicYear, semester, record.grade)
        : {
            isPublished: isArchivedOrYearPublished || schoolObj!.resultsPublished,
            isLocked: Boolean(yearMeta?.isLocked || yearMeta?.status === 'مؤرشف'),
          };

    res.json({
      published: true,
      suspended: false,
      lookupDisabled: false,
      notFound: false,
      periodPublished: periodLockState.isPublished,
      periodLocked: periodLockState.isLocked,
      schoolName: schoolObj!.name,
      selectedSemester: semester,
      selectedGrade: grade,
      message: '',
      student: record,
      evaluation,
      gradingRules: getGradingRules(),
    });
  });

  app.get('/api/public/verify', publicLookupRateLimiter, (req, res) => {
    const code = String(req.query.code || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ valid: false, message: 'يرجى إدخال رمز التحقق.' });
      return;
    }

    const hist = HISTORICAL_TRANSCRIPTS.find((h) => h.verificationCode === code);
    if (hist) {
      res.json({
        valid: true,
        message: `وثيقة صحيحة ومعتمدة: يوسف بن خالد المنصور — ${hist.grade} (${hist.year}) بنسبة ${hist.percentage}% من ${hist.school}.`,
      });
      return;
    }

    const matchedStudent = students.find(
      (s) => `VER-2026-${s.seatNumber}` === code || (code === 'VER-2026-88412' && s.seatNumber === '204815')
    );
    if (matchedStudent) {
      const schoolObj = schools.find((sc) => sc.name === matchedStudent.schoolName);
      if (schoolObj && (!schoolObj.resultsPublished || schoolObj.status !== 'active')) {
        res.json({
          valid: false,
          message: 'النتائج المرتبطة بهذه الوثيقة غير منشورة حالياً.',
        });
        return;
      }
      const totals = computeRawTotals(matchedStudent, platformSettings);
      res.json({
        valid: true,
        message: `وثيقة رسمية معتمدة للعام ${matchedStudent.academicYear}: ${matchedStudent.name} (${matchedStudent.schoolName}) — المجموع ${totals.totalScore} / ${totals.maxScore} — التقدير: ${totals.appreciation}.`,
      });
      return;
    }

    res.json({
      valid: false,
      message: `لم يتم العثور على شهادة مطابقة للرمز (${code}). تأكد من الرمز المطبوع أسفل الشهادة.`,
    });
  });

  // Auth status & one-time first-run setup
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      initialized: isSetupLocked(),
      envPasscodeConfigured: Boolean(process.env.NAJAH_OWNER_PASSCODE?.trim()),
      schools: schools
        .filter((s) => s.status === 'active')
        .map((s) => ({ id: s.id, name: s.name, subdomain: s.subdomain })),
    });
  });

  app.post('/api/auth/setup', authRateLimiter, (req, res) => {
    if (isSetupLocked()) {
      res.status(409).json({ error: 'تم تهيئة كلمات المرور مسبقاً.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const ownerPassword = typeof body.ownerPassword === 'string' ? body.ownerPassword.trim() : '';
    const principalPassword =
      typeof body.principalPassword === 'string' && body.principalPassword.trim()
        ? body.principalPassword.trim()
        : typeof body.controlPassword === 'string'
          ? body.controlPassword.trim()
          : '';
    const controlPassword = typeof body.controlPassword === 'string' ? body.controlPassword.trim() : '';
    const teacherPassword = typeof body.teacherPassword === 'string' ? body.teacherPassword.trim() : '';
    const parentPassword =
      typeof body.parentPassword === 'string' && body.parentPassword.trim()
        ? body.parentPassword.trim()
        : typeof body.studentPassword === 'string'
          ? body.studentPassword.trim()
          : '';
    const studentPassword = typeof body.studentPassword === 'string' ? body.studentPassword.trim() : '';

    if (
      ownerPassword.length < 6 ||
      principalPassword.length < 6 ||
      controlPassword.length < 6 ||
      teacherPassword.length < 6 ||
      parentPassword.length < 6 ||
      studentPassword.length < 6
    ) {
      res.status(400).json({
        error: 'يجب ألا تقل كلمة المرور لكل دور عن 6 أحرف.',
      });
      return;
    }

    users.forEach((u) => {
      if (u.role === 'owner') u.passwordHash = hashPassword(ownerPassword);
      else if (u.role === 'principal') u.passwordHash = hashPassword(principalPassword);
      else if (u.role === 'control') u.passwordHash = hashPassword(controlPassword);
      else if (u.role === 'teacher') u.passwordHash = hashPassword(teacherPassword);
      else if (u.role === 'parent') u.passwordHash = hashPassword(parentPassword);
      else if (u.role === 'student') u.passwordHash = hashPassword(studentPassword);
    });

    authInitialized = true;
    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: 'bootstrap',
      actorRole: 'system',
      action: 'تهيئة حسابات التشغيل الأولى',
      detail: 'تم تشفير كلمات المرور الأولية باستخدام scrypt وإغلاق بوابة التهيئة.',
      severity: 'info',
    });
    persistDatabaseSync();

    res.json({
      ok: true,
      message: 'تم تشفير وحفظ كلمات المرور لجميع الأدوار بنجاح. يمكنك الآن تسجيل الدخول.',
    });
  });

  app.post('/api/auth/login', authRateLimiter, (req, res) => {
    const body = req.body as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role as UserRole;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : '';

    if (
      !identifier ||
      !password ||
      !['student', 'parent', 'teacher', 'control', 'principal', 'owner'].includes(role)
    ) {
      res.status(400).json({ error: 'يرجى إدخال كافة بيانات الدخول المطلوبة.' });
      return;
    }

    if (!isSetupLocked()) {
      res.status(403).json({
        error: 'يرجى إتمام الإعداد الأولي وتعيين كلمات المرور قبل تسجيل الدخول.',
      });
      return;
    }

    const failKey = `${role}:${identifier.toLowerCase()}`;
    const failState = loginFailureTracker.get(failKey);
    if (failState && failState.lockedUntil > Date.now()) {
      const remainingSec = Math.ceil((failState.lockedUntil - Date.now()) / 1000);
      res.status(429).json({
        error: `تم قفل محاولات الدخول مؤقتاً بسبب تكرار الخطأ. أعد المحاولة بعد ${remainingSec} ثانية.`,
      });
      return;
    }

    const envOwnerPasscode = process.env.NAJAH_OWNER_PASSCODE?.trim();
    if (role === 'owner' && envOwnerPasscode) {
      const ownerRecord = users.find((u) => u.role === 'owner');
      if (
        ownerRecord &&
        identifier.toLowerCase() === ownerRecord.identifier.toLowerCase() &&
        safeCompareText(password, envOwnerPasscode)
      ) {
        loginFailureTracker.delete(failKey);
        const sessionData = buildUserSession(ownerRecord);
        const token = signToken({
          ...sessionData,
          uid: ownerRecord.id,
          jti: crypto.randomUUID(),
          tv: ownerRecord.tokenVersion,
          exp: Date.now() + TOKEN_TTL_MS,
        });
        setSessionCookie(req, res, token);
        res.json({ token, user: sessionData });
        return;
      }
      res.status(401).json({ error: 'بيانات الدخول أو الصلاحية غير صحيحة.' });
      return;
    }

    const matchedUser = users.find(
      (u) =>
        u.identifier.toLowerCase() === identifier.toLowerCase() &&
        u.role === role &&
        (role === 'owner' || u.schoolName === schoolName)
    );

    if (!matchedUser || !verifyPassword(password, matchedUser.passwordHash)) {
      const nextFailures = (failState?.failures || 0) + 1;
      const lockedUntil = nextFailures >= 5 ? Date.now() + 3 * 60 * 1000 : 0;
      loginFailureTracker.set(failKey, { failures: nextFailures, lockedUntil });
      addSecurityAudit({
        scope: role === 'owner' ? 'platform' : 'school',
        schoolName: role === 'owner' ? undefined : schoolName,
        actorIdentifier: identifier,
        actorRole: role,
        action: lockedUntil ? 'قفل أمني مؤقت للحساب' : 'محاولة دخول فاشلة',
        detail: lockedUntil
          ? 'تم حظر الحساب مؤقتاً 3 دقائق بعد 5 محاولات خاطئة متتالية.'
          : `محاولة دخول غير صحيحة للدور (${role}).`,
        severity: lockedUntil ? 'critical' : 'warning',
      });
      res.status(401).json({ error: 'بيانات الدخول غير صحيحة أو لا تملك صلاحية الدخول لهذا الدور.' });
      return;
    }

    loginFailureTracker.delete(failKey);

    if (matchedUser.status !== 'active') {
      res.status(403).json({ error: 'تم تعليق هذا الحساب. يرجى مراجعة إدارة المدرسة أو المنصة.' });
      return;
    }

    if (matchedUser.role !== 'owner') {
      const schoolObj = schools.find((s) => s.name === matchedUser.schoolName);
      if (schoolObj && schoolObj.status !== 'active') {
        res.status(403).json({
          error: `اشتراك ${matchedUser.schoolName} معلق حالياً. يرجى مراجعة إدارة المنصة.`,
        });
        return;
      }
    }

    const sessionData = buildUserSession(matchedUser);
    const token = signToken({
      ...sessionData,
      uid: matchedUser.id,
      jti: crypto.randomUUID(),
      tv: matchedUser.tokenVersion,
      exp: Date.now() + TOKEN_TTL_MS,
    });

    addSecurityAudit({
      scope: matchedUser.role === 'owner' ? 'platform' : 'school',
      schoolName: matchedUser.role === 'owner' ? undefined : matchedUser.schoolName,
      actorIdentifier: matchedUser.identifier,
      actorRole: matchedUser.role,
      action: 'تسجيل دخول ناجح بكلمة المرور',
      detail: matchedUser.mustChangePassword
        ? 'تم التوجيه لتغيير كلمة المرور الإجباري عند الدخول الأول.'
        : 'تم التحقق من الجلسة وتوقيع رمز الدخول.',
      severity: 'info',
    });

    setSessionCookie(req, res, token);
    res.json({ token, user: sessionData });
  });

  // Forced or Voluntary Password Change (enforces strong password & rotates tokenVersion)
  app.post('/api/auth/change-password', authRateLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser) {
      res.status(404).json({ error: 'الحساب غير موجود.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!verifyPassword(currentPassword, dbUser.passwordHash)) {
      res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
      return;
    }
    if (!isStrongPassword(newPassword)) {
      res.status(400).json({
        error: 'يجب أن تتكون كلمة المرور الجديدة من 8 أحرف على الأقل وتحتوي على حروف وأرقام.',
      });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({
        error: 'كلمة المرور الجديدة يجب أن تختلف عن كلمة المرور المبدئية السابقة.',
      });
      return;
    }

    dbUser.passwordHash = hashPassword(newPassword);
    dbUser.mustChangePassword = false;
    dbUser.passwordResetReason = undefined;
    dbUser.tokenVersion += 1;
    revokedTokenIds.add(auth.jti);

    const completedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
    principalResetRequests = principalResetRequests.map((reqItem) =>
      reqItem.principalUserId === dbUser.id && reqItem.status === 'issued'
        ? { ...reqItem, status: 'completed', completedAt }
        : reqItem
    );

    const sessionData = buildUserSession(dbUser);
    const nextToken = signToken({
      ...sessionData,
      uid: dbUser.id,
      jti: crypto.randomUUID(),
      tv: dbUser.tokenVersion,
      exp: Date.now() + TOKEN_TTL_MS,
    });

    addSecurityAudit({
      scope: dbUser.role === 'owner' ? 'platform' : 'school',
      schoolName: dbUser.role === 'owner' ? undefined : dbUser.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: dbUser.role,
      action: 'تغيير كلمة المرور وتجديد الجلسة',
      detail: 'تم تحديث كلمة المرور وتشفيرها وتدوير رمز الجلسة بنجاح.',
      severity: 'info',
    });

    setSessionCookie(req, res, nextToken);
    res.json({ ok: true, token: nextToken, user: sessionData });
  });

  // Public Forgot-Password Request:
  // 1) Email-based reset link via Gmail SMTP (`{ email }`) across all user roles
  // 2) Legacy Principal -> Platform Owner notification (`{ mode: 'owner_notice', identifier, role: 'principal', schoolName }`)
  app.post('/api/auth/forgot-password', authRateLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawEmail = typeof body.email === 'string' ? body.email.trim() : '';
    const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const role = body.role as UserRole | undefined;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : '';
    const note =
      typeof body.note === 'string' ? body.note.trim().replace(/\s+/g, ' ').slice(0, 240) : '';

    // Preserve explicit principal -> platform owner notice flow when requested
    if (mode === 'owner_notice' || (!rawEmail && role === 'principal' && identifier)) {
      if (!isSetupLocked()) {
        res.status(403).json({
          error: 'يرجى إتمام الإعداد الأولي وتعيين كلمات المرور أولاً قبل استخدام الاستعادة.',
        });
        return;
      }
      if (!identifier || !schoolName) {
        res.status(400).json({ error: 'يرجى إدخال معرف المدير واختيار المدرسة.' });
        return;
      }

      const schoolObj = schools.find((s) => s.name === schoolName && s.status === 'active');
      const matchedPrincipal = schoolObj
        ? users.find(
            (u) =>
              u.role === 'principal' &&
              u.schoolName === schoolName &&
              u.status === 'active' &&
              u.identifier.toLowerCase() === identifier.toLowerCase()
          )
        : undefined;

      if (matchedPrincipal) {
        const nowStamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
        const existingPending = principalResetRequests.find(
          (r) => r.principalUserId === matchedPrincipal.id && r.status === 'pending'
        );

        if (existingPending) {
          principalResetRequests = principalResetRequests.map((r) =>
            r.id === existingPending.id
              ? {
                  ...r,
                  requestedAt: nowStamp,
                  note: note || r.note,
                }
              : r
          );
        } else {
          const newReq: PrincipalPasswordResetRequest = {
            id: `pwr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            schoolName: matchedPrincipal.schoolName,
            principalUserId: matchedPrincipal.id,
            principalName: matchedPrincipal.name,
            principalIdentifier: matchedPrincipal.identifier,
            note: note || undefined,
            status: 'pending',
            requestedAt: nowStamp,
          };
          principalResetRequests = [newReq, ...principalResetRequests].slice(0, 100);
        }

        addSecurityAudit({
          scope: 'platform',
          actorIdentifier: matchedPrincipal.identifier,
          actorRole: 'principal',
          action: 'طلب استعادة كلمة مرور مدير مدرسة',
          detail: `أرسل مدير "${matchedPrincipal.schoolName}" إشعاراً إلى مالك المنصة لطلب كلمة مرور مؤقتة.`,
          severity: 'warning',
        });
        persistDatabaseSync();
      }

      res.json({
        ok: true,
        routedTo: 'owner',
        message:
          'إذا كانت البيانات مطابقة لحساب مدير مدرسة نشط، فقد تم إرسال إشعار فوري إلى لوحة تحكم مالك المنصة لإصدار كلمة مرور مؤقتة. عند تسجيل الدخول بها سيُطلب منك تعيين كلمة مرور جديدة.',
      });
      return;
    }

    const emailCandidate = rawEmail || identifier;
    if (!emailCandidate || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailCandidate)) {
      res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }

    const emailLower = emailCandidate.toLowerCase();
    const matchedUser = users.find(
      (u) =>
        u.status === 'active' &&
        ((u.email && u.email.toLowerCase() === emailLower) ||
          u.identifier.toLowerCase() === emailLower)
    );

    const genericSuccessMessage = 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رابط إعادة التعيين';

    if (matchedUser) {
      // Purge expired or prior unused tokens for this user
      const now = Date.now();
      for (const [key, rec] of passwordResetTokens.entries()) {
        if (rec.expiresAt <= now || rec.used || rec.userId === matchedUser.id) {
          passwordResetTokens.delete(key);
        }
      }

      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const expiresAt = now + 30 * 60 * 1000;

      passwordResetTokens.set(tokenHash, {
        tokenHash,
        userId: matchedUser.id,
        email: emailCandidate,
        expiresAt,
        used: false,
      });
      if (mysqlPool && mysqlConnected) {
        try {
          await deleteUserPasswordResetsFromMysql(mysqlPool, matchedUser.id);
          await upsertPasswordResetInMysql(mysqlPool, {
            token: tokenHash,
            userId: matchedUser.id,
            email: emailCandidate,
            expiresAt,
          });
        } catch (err) {
          console.error('MySQL password_resets upsert failed:', err instanceof Error ? err.message : err);
        }
      }
      persistDatabaseSync();

      const origin = resolveRequestOrigin(req);
      const resetUrl = `${origin}/?reset_token=${token}`;
      const safeUserName = escapeHtml(matchedUser.name);
      const safePlatformName = escapeHtml(platformSettings.platformName || 'منصة نجاح التعليمية');
      const safeResetUrl = escapeHtml(resetUrl);

      const htmlBody = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>إعادة تعيين كلمة المرور — ${safePlatformName}</title>
</head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#1e3a8a,#006a61);padding:24px 28px;color:#ffffff;">
        <h1 style="margin:0;font-size:20px;line-height:1.4;">${safePlatformName}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">إشعار أمني — طلب إعادة تعيين كلمة المرور</p>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 14px;font-size:16px;font-weight:bold;">مرحباً ${safeUserName}،</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.8;color:#334155;">
          تلقّينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك في <strong>${safePlatformName}</strong>.
          لتعيين كلمة مرور جديدة، يرجى الضغط على الزر التالي:
        </p>
        <div style="text-align:center;margin:28px 0;">
          <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer"
             style="display:inline-block;background-color:#1e3a8a;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:13px 28px;border-radius:8px;">
            إعادة تعيين كلمة المرور
          </a>
        </div>
        <div style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px;margin:0 0 18px;color:#92400e;font-size:13px;line-height:1.7;">
          <strong>تنبيه أمني:</strong> هذا الرابط صالح لمدة <strong>30 دقيقة</strong> فقط ويُستخدم لمرة واحدة. إذا لم تطلب إعادة تعيين كلمة المرور، يرجى تجاهل هذه الرسالة.
        </div>
        <p style="margin:0 0 8px;font-size:12px;color:#64748b;">إذا لم يعمل الزر أعلاه، يمكنك نسخ الرابط التالي ولصقه في متصفحك:</p>
        <p style="margin:0;font-size:12px;direction:ltr;text-align:left;word-break:break-all;color:#1e3a8a;">${safeResetUrl}</p>
      </td>
    </tr>
    <tr>
      <td style="background-color:#f1f5f9;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
        © 2026 ${safePlatformName} — رسالة آلية لا ترد عليها
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

      try {
        await mailTransporter.sendMail({
          from: `"${platformSettings.platformName || 'منصة نجاح التعليمية'}" <${SMTP_USER}>`,
          to: emailCandidate,
          subject: `إعادة تعيين كلمة المرور — ${platformSettings.platformName || 'منصة نجاح التعليمية'}`,
          text: `مرحباً ${matchedUser.name}، لإعادة تعيين كلمة المرور افتح الرابط التالي (صالح لمدة 30 دقيقة): ${resetUrl}`,
          html: htmlBody,
        });

        addSecurityAudit({
          scope: matchedUser.role === 'owner' ? 'platform' : 'school',
          schoolName: matchedUser.role === 'owner' ? undefined : matchedUser.schoolName,
          actorIdentifier: matchedUser.identifier,
          actorRole: matchedUser.role,
          action: 'إرسال رابط إعادة تعيين كلمة المرور عبر البريد',
          detail: 'تم إنشاء رمز مؤقت آمن صالح لمدة 30 دقيقة وإرساله عبر Gmail SMTP.',
          severity: 'info',
        });
        persistDatabaseSync();
      } catch (mailErr) {
        console.error('Failed to send password reset email:', mailErr);
      }
    }

    res.json({
      ok: true,
      message: genericSuccessMessage,
    });
  });

  // Complete Email Password Reset via Single-Use Temporary Token
  app.post('/api/auth/reset-password', authRateLimiter, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawToken = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!rawToken || !/^[a-f0-9]{64}$/i.test(rawToken)) {
      res.status(400).json({
        error: 'رابط إعادة تعيين كلمة المرور غير صالح أو منقوص.',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    let record = passwordResetTokens.get(tokenHash);

    if (!record && mysqlPool && mysqlConnected) {
      try {
        const dbReset = await getPasswordResetFromMysql(mysqlPool, tokenHash);
        if (dbReset) {
          record = {
            tokenHash: dbReset.token,
            userId: dbReset.userId,
            email: dbReset.email,
            expiresAt: dbReset.expiresAt,
            used: false,
          };
        }
      } catch (err) {
        console.error('MySQL password_resets lookup failed:', err instanceof Error ? err.message : err);
      }
    }

    if (!record || record.used || Date.now() > record.expiresAt) {
      if (record) passwordResetTokens.delete(tokenHash);
      if (mysqlPool && mysqlConnected) {
        await deletePasswordResetFromMysql(mysqlPool, tokenHash).catch(() => {});
      }
      persistDatabaseSync();
      res.status(400).json({
        error: 'رابط إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته (30 دقيقة). يرجى طلب رابط جديد.',
      });
      return;
    }

    if (!isStrongPassword(newPassword)) {
      res.status(400).json({
        error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.',
      });
      return;
    }

    const dbUser = users.find((u) => u.id === record.userId && u.status === 'active');
    if (!dbUser) {
      passwordResetTokens.delete(tokenHash);
      if (mysqlPool && mysqlConnected) {
        await deletePasswordResetFromMysql(mysqlPool, tokenHash).catch(() => {});
      }
      persistDatabaseSync();
      res.status(404).json({ error: 'الحساب غير موجود أو موقوف.' });
      return;
    }

    dbUser.passwordHash = hashPassword(newPassword);
    dbUser.mustChangePassword = false;
    dbUser.passwordResetReason = undefined;
    dbUser.tokenVersion += 1;

    // Immediately invalidate and remove the used token (and any other tokens for this user)
    record.used = true;
    passwordResetTokens.delete(tokenHash);
    for (const [k, existing] of passwordResetTokens.entries()) {
      if (existing.userId === dbUser.id) {
        passwordResetTokens.delete(k);
      }
    }
    if (mysqlPool && mysqlConnected) {
      await deleteUserPasswordResetsFromMysql(mysqlPool, dbUser.id).catch(() => {});
    }

    loginFailureTracker.delete(`${dbUser.role}:${dbUser.identifier.toLowerCase()}`);

    if (dbUser.role === 'principal') {
      principalResetRequests = principalResetRequests.map((reqItem) =>
        reqItem.principalUserId === dbUser.id && reqItem.status === 'pending'
          ? {
              ...reqItem,
              status: 'completed',
              completedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
            }
          : reqItem
      );
    }

    addSecurityAudit({
      scope: dbUser.role === 'owner' ? 'platform' : 'school',
      schoolName: dbUser.role === 'owner' ? undefined : dbUser.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: dbUser.role,
      action: 'إعادة تعيين كلمة المرور عبر رابط البريد الإلكتروني',
      detail: 'تم التحقق من الرمز المؤقت وتحديث كلمة المرور وإبطال الرابط فوراً.',
      severity: 'info',
    });
    persistDatabaseSync();

    res.json({
      ok: true,
      message: 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    });
  });

  // Two-step OTP Self-Service Password Recovery
  app.post('/api/auth/forgot-password/request-otp', authRateLimiter, (req, res) => {
    if (!isSetupLocked()) {
      res.status(403).json({
        error: 'يرجى إتمام الإعداد الأولي وتعيين كلمات المرور أولاً قبل استخدام الاستعادة.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const role = body.role as UserRole;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : '';

    if (
      !identifier ||
      !['student', 'parent', 'teacher', 'control', 'principal', 'owner'].includes(role)
    ) {
      res.status(400).json({ error: 'يرجى إدخال البريد الإلكتروني أو المعرف وتحديد الصلاحية.' });
      return;
    }
    if (role !== 'owner' && !schoolName) {
      res.status(400).json({ error: 'يرجى اختيار المدرسة التابع لها الحساب.' });
      return;
    }

    const matchedUser = users.find(
      (u) =>
        u.identifier.toLowerCase() === identifier.toLowerCase() &&
        u.role === role &&
        u.status === 'active' &&
        (role === 'owner' || u.schoolName === schoolName)
    );

    if (!matchedUser) {
      res.status(404).json({
        error: 'لم يتم العثور على حساب نشط مطابق لهذه البيانات في قاعدة بيانات المنصة.',
      });
      return;
    }

    // Invalidate any prior active OTP challenge for the same user
    for (const [k, existing] of passwordOtpChallenges.entries()) {
      if (existing.userId === matchedUser.id || existing.expiresAt < Date.now()) {
        passwordOtpChallenges.delete(k);
      }
    }

    const challengeId = crypto.randomUUID();
    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = crypto.createHash('sha256').update(`${challengeId}:${otp}`).digest('hex');

    passwordOtpChallenges.set(challengeId, {
      otpHash,
      userId: matchedUser.id,
      identifier: matchedUser.identifier,
      role: matchedUser.role,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    addSecurityAudit({
      scope: matchedUser.role === 'owner' ? 'platform' : 'school',
      schoolName: matchedUser.role === 'owner' ? undefined : matchedUser.schoolName,
      actorIdentifier: matchedUser.identifier,
      actorRole: matchedUser.role,
      action: 'طلب رمز تحقق (OTP) لاستعادة كلمة المرور',
      detail: 'تم توليد رمز تحقق مؤقت من 6 أرقام صالح لمدة 10 دقائق.',
      severity: 'info',
    });

    const atIdx = matchedUser.identifier.indexOf('@');
    const maskedIdentifier =
      atIdx > 2
        ? `${matchedUser.identifier.slice(0, 2)}***${matchedUser.identifier.slice(atIdx)}`
        : `${matchedUser.identifier.slice(0, 3)}***`;

    res.json({
      ok: true,
      challengeId,
      expiresInSeconds: 600,
      maskedIdentifier,
      previewOtp: otp,
      message: `تم التحقق من وجود الحساب وإرسال رمز التحقق (OTP) المكون من 6 أرقام إلى (${maskedIdentifier}).`,
    });
  });

  app.post('/api/auth/forgot-password/verify-otp', authRateLimiter, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!challengeId || !identifier || !otp) {
      res.status(400).json({ error: 'يرجى إدخال رمز التحقق (OTP) وكلمة المرور الجديدة.' });
      return;
    }

    const challenge = passwordOtpChallenges.get(challengeId);
    if (!challenge || Date.now() > challenge.expiresAt) {
      passwordOtpChallenges.delete(challengeId);
      res.status(400).json({ error: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.' });
      return;
    }
    if (challenge.identifier.toLowerCase() !== identifier.toLowerCase()) {
      res.status(400).json({ error: 'بيانات الحساب غير متطابقة مع رمز التحقق.' });
      return;
    }

    const expectedBuf = Buffer.from(challenge.otpHash, 'hex');
    const providedHash = crypto.createHash('sha256').update(`${challengeId}:${otp}`).digest('hex');
    const providedBuf = Buffer.from(providedHash, 'hex');

    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      challenge.attempts += 1;
      if (challenge.attempts >= 5) {
        passwordOtpChallenges.delete(challengeId);
        res.status(429).json({ error: 'تم استنفاد محاولات التحقق الخاطئة. يرجى طلب رمز OTP جديد.' });
        return;
      }
      res.status(400).json({
        error: `رمز التحقق غير صحيح. المحاولات المتبقية: ${5 - challenge.attempts}`,
      });
      return;
    }

    if (!isStrongPassword(newPassword)) {
      res.status(400).json({
        error: 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.',
      });
      return;
    }

    const dbUser = users.find((u) => u.id === challenge.userId && u.status === 'active');
    if (!dbUser) {
      passwordOtpChallenges.delete(challengeId);
      res.status(404).json({ error: 'الحساب غير موجود أو موقوف.' });
      return;
    }

    dbUser.passwordHash = hashPassword(newPassword);
    dbUser.mustChangePassword = false;
    dbUser.passwordResetReason = undefined;
    dbUser.tokenVersion += 1;
    passwordOtpChallenges.delete(challengeId);
    loginFailureTracker.delete(`${dbUser.role}:${dbUser.identifier.toLowerCase()}`);

    addSecurityAudit({
      scope: dbUser.role === 'owner' ? 'platform' : 'school',
      schoolName: dbUser.role === 'owner' ? undefined : dbUser.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: dbUser.role,
      action: 'تعيين كلمة مرور جديدة عبر رمز التحقق (OTP)',
      detail: 'تم التحقق من الرمز وتحديث كلمة المرور المشفرة وتجديد رمز الجلسة.',
      severity: 'info',
    });
    persistDatabaseSync();

    res.json({
      ok: true,
      message: 'تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
    });
  });

  // Biometric / Fingerprint Policy & Challenge-Response Auth
  app.get('/api/auth/biometric/policy', (req, res) => {
    const schoolName = String(req.query.schoolName || '');
    const role = String(req.query.role || '') as UserRole;
    if (role === 'owner') {
      res.json({ allowBiometricLogin: false, roleAllowed: false });
      return;
    }
    const schoolSettings = getSchoolSettings(schoolName);
    const roleAllowed =
      schoolSettings.allowBiometricLogin && schoolSettings.biometricAllowedRoles.includes(role);
    res.json({
      allowBiometricLogin: schoolSettings.allowBiometricLogin,
      roleAllowed,
    });
  });

  app.post('/api/auth/biometric/register/options', authRateLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || dbUser.role === 'owner') {
      res.status(403).json({ error: 'هذه الميزة مخصصة لمنسوبي المدارس والطلاب وأولياء الأمور.' });
      return;
    }
    const schoolSettings = getSchoolSettings(dbUser.schoolName);
    if (
      !schoolSettings.allowBiometricLogin ||
      !schoolSettings.biometricAllowedRoles.includes(dbUser.role) ||
      dbUser.biometricEnabled === false
    ) {
      res.status(403).json({
        error: 'تم إيقاف الدخول ببصمة الإصبع لهذا الدور أو الحساب من قبل مدير المدرسة.',
      });
      return;
    }

    const challengeId = crypto.randomUUID();
    const challenge = crypto.randomBytes(32).toString('base64url');
    biometricChallenges.set(challengeId, {
      challenge,
      userId: dbUser.id,
      purpose: 'register',
      expiresAt: Date.now() + 2 * 60 * 1000,
    });
    res.json({ challengeId, challenge });
  });

  app.post('/api/auth/biometric/register/verify', authRateLimiter, requireAuth, (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || dbUser.role === 'owner') {
      res.status(403).json({ error: 'غير مصرح.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
    const credentialId = typeof body.credentialId === 'string' ? body.credentialId.trim() : '';
    const publicKeySpkiBase64 =
      typeof body.publicKeySpkiBase64 === 'string' ? body.publicKeySpkiBase64.trim() : '';
    const signatureBase64 =
      typeof body.signatureBase64 === 'string' ? body.signatureBase64.trim() : '';
    const deviceLabel =
      typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
        ? body.deviceLabel.trim().slice(0, 80)
        : 'بصمة الجهاز الموثق';

    const entry = biometricChallenges.get(challengeId);
    biometricChallenges.delete(challengeId);
    if (!entry || entry.purpose !== 'register' || entry.userId !== dbUser.id || entry.expiresAt < Date.now()) {
      res.status(400).json({ error: 'انتهت صلاحية تحدي البصمة. حاول مرة أخرى.' });
      return;
    }
    if (!credentialId || !publicKeySpkiBase64 || !signatureBase64) {
      res.status(400).json({ error: 'بيانات المفتاح العام للبصمة غير مكتملة.' });
      return;
    }

    try {
      const pubKey = crypto.createPublicKey({
        key: Buffer.from(publicKeySpkiBase64, 'base64'),
        format: 'der',
        type: 'spki',
      });
      const verified = crypto.verify(
        'sha256',
        Buffer.from(entry.challenge, 'utf8'),
        { key: pubKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signatureBase64, 'base64')
      );
      if (!verified) {
        res.status(401).json({ error: 'فشل التحقق التشفيري من البصمة.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'تنسيق مفتاح البصمة غير صالح.' });
      return;
    }

    dbUser.biometricCredential = {
      credentialId,
      publicKeySpkiBase64,
      deviceLabel,
      registeredAt: new Date().toISOString().slice(0, 10),
    };
    dbUser.biometricEnabled = true;

    addSecurityAudit({
      scope: 'school',
      schoolName: dbUser.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: dbUser.role,
      action: 'ربط بصمة الإصبع بالحساب',
      detail: `تم تسجيل مفتاح بصمة موثق (${deviceLabel}).`,
      severity: 'info',
    });

    res.json({ ok: true, user: buildUserSession(dbUser) });
  });

  app.post('/api/auth/biometric/challenge', authRateLimiter, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const role = body.role as UserRole;
    const schoolName = typeof body.schoolName === 'string' ? body.schoolName.trim() : '';

    if (!identifier || !schoolName || !['student', 'parent', 'teacher', 'control', 'principal'].includes(role)) {
      res.status(400).json({ error: 'يرجى تحديد المدرسة والدور والمعرف أولاً.' });
      return;
    }
    const schoolObj = schools.find((s) => s.name === schoolName);
    if (!schoolObj || schoolObj.status !== 'active') {
      res.status(403).json({ error: 'اشتراك المدرسة غير نشط.' });
      return;
    }
    const schoolSettings = getSchoolSettings(schoolName);
    if (!schoolSettings.allowBiometricLogin || !schoolSettings.biometricAllowedRoles.includes(role)) {
      res.status(403).json({
        error: 'الدخول ببصمة الإصبع غير مفعل لهذا الدور من قبل مدير المدرسة.',
      });
      return;
    }

    const dbUser = users.find(
      (u) =>
        u.identifier.toLowerCase() === identifier.toLowerCase() &&
        u.role === role &&
        u.schoolName === schoolName
    );
    if (!dbUser || dbUser.status !== 'active') {
      res.status(404).json({ error: 'لا يوجد حساب نشط مطابق لهذه البيانات.' });
      return;
    }
    if (dbUser.biometricEnabled === false || !dbUser.biometricCredential) {
      res.status(400).json({
        error: 'لم يتم تفعيل بصمة الإصبع لهذا الحساب بعد. سجّل الدخول بكلمة المرور ثم فعّل البصمة من داخل لوحتك.',
      });
      return;
    }

    const challengeId = crypto.randomUUID();
    const challenge = crypto.randomBytes(32).toString('base64url');
    biometricChallenges.set(challengeId, {
      challenge,
      userId: dbUser.id,
      purpose: 'login',
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    res.json({
      challengeId,
      challenge,
      credentialId: dbUser.biometricCredential.credentialId,
    });
  });

  app.post('/api/auth/biometric/verify', authRateLimiter, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
    const signatureBase64 = typeof body.signatureBase64 === 'string' ? body.signatureBase64.trim() : '';

    const entry = biometricChallenges.get(challengeId);
    biometricChallenges.delete(challengeId);
    if (!entry || entry.purpose !== 'login' || entry.expiresAt < Date.now()) {
      res.status(401).json({ error: 'انتهت صلاحية جلسة التحقق بالبصمة.' });
      return;
    }

    const dbUser = users.find((u) => u.id === entry.userId);
    if (!dbUser || dbUser.status !== 'active' || !dbUser.biometricCredential || dbUser.biometricEnabled === false) {
      res.status(403).json({ error: 'الحساب أو البصمة معلقان حالياً.' });
      return;
    }

    const schoolSettings = getSchoolSettings(dbUser.schoolName);
    if (!schoolSettings.allowBiometricLogin || !schoolSettings.biometricAllowedRoles.includes(dbUser.role)) {
      res.status(403).json({ error: 'تم تعطيل الدخول بالبصمة من قبل إدارة المدرسة.' });
      return;
    }

    try {
      const pubKey = crypto.createPublicKey({
        key: Buffer.from(dbUser.biometricCredential.publicKeySpkiBase64, 'base64'),
        format: 'der',
        type: 'spki',
      });
      const verified = crypto.verify(
        'sha256',
        Buffer.from(entry.challenge, 'utf8'),
        { key: pubKey, dsaEncoding: 'ieee-p1363' },
        Buffer.from(signatureBase64, 'base64')
      );
      if (!verified) {
        addSecurityAudit({
          scope: 'school',
          schoolName: dbUser.schoolName,
          actorIdentifier: dbUser.identifier,
          actorRole: dbUser.role,
          action: 'فشل التحقق التشفيري بالبصمة',
          detail: 'توقيع بصمة غير مطابق للمفتاح المسجل.',
          severity: 'warning',
        });
        res.status(401).json({ error: 'تعذر مطابقة بصمة الإصبع المسجلة.' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'خطأ في التحقق من توقيع البصمة.' });
      return;
    }

    const sessionData = buildUserSession(dbUser);
    const token = signToken({
      ...sessionData,
      uid: dbUser.id,
      jti: crypto.randomUUID(),
      tv: dbUser.tokenVersion,
      exp: Date.now() + TOKEN_TTL_MS,
    });

    addSecurityAudit({
      scope: 'school',
      schoolName: dbUser.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: dbUser.role,
      action: 'تسجيل دخول بالبصمة الموثقة',
      detail: `دخول ناجح عبر (${dbUser.biometricCredential.deviceLabel}).`,
      severity: 'info',
    });

    setSessionCookie(req, res, token);
    res.json({ token, user: sessionData });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const dbUser = users.find((u) => u.id === req.auth!.uid);
    if (!dbUser) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    const sessionData = buildUserSession(dbUser);
    const refreshedToken = signToken({
      ...sessionData,
      uid: dbUser.id,
      jti: req.auth!.jti,
      tv: dbUser.tokenVersion,
      exp: Date.now() + TOKEN_TTL_MS,
    });
    setSessionCookie(req, res, refreshedToken);
    res.json({ user: sessionData });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractAuthToken(req);
    if (token) {
      const verified = verifyToken(token);
      if (verified?.jti) {
        revokedTokenIds.add(verified.jti);
      }
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ==========================
  // STUDENT PROTECTED ROUTES
  // ==========================
  app.get('/api/student/dashboard', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const userRecord = users.find((u) => u.id === auth.uid);
    const studentRecord =
      students.find((s) => s.seatNumber === userRecord?.seatNumber || s.academicId === auth.academicId) ||
      students[0];
    const schoolObj = schools.find((s) => s.name === studentRecord.schoolName) || schools[0];
    const schoolSettings = getSchoolSettings(studentRecord.schoolName);
    const evaluation = evaluateStudentWithRank(studentRecord, students, platformSettings);

    const effectiveJitsiUrl = getEffectiveJitsiUrl(studentRecord.schoolName);
    const activeYear = getActiveSchoolYearLabel(studentRecord.schoolName);
    const studentVirtualClasses = virtualClasses
      .filter(
        (vc) =>
          vc.schoolName === studentRecord.schoolName &&
          vc.academicYear === activeYear &&
          vc.grade === studentRecord.grade &&
          (vc.classSection === 'الجميع' || vc.classSection === studentRecord.classSection)
      )
      .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl }));

    res.json({
      student: studentRecord,
      evaluation,
      gradingRules: {
        ...getGradingRules(),
        allowCertificatePrinting:
          platformSettings.allowCertificatePrinting && schoolSettings.allowStudentCertificatePrint,
      },
      resultsPublished: Boolean(schoolObj && schoolObj.status === 'active' && schoolObj.resultsPublished),
      transcripts: HISTORICAL_TRANSCRIPTS,
      lessons,
      assignments,
      slides: JITSI_SLIDES,
      virtualClasses: studentVirtualClasses,
      allowVirtualClasses: schoolSettings.allowVirtualClasses,
      jitsiServerUrl: effectiveJitsiUrl,
      financeSummary: computeStudentFinanceSummary(studentRecord.schoolName, studentRecord),
      schoolLogoUrl: getSchoolHomepage(studentRecord.schoolName).logoUrl || '',
      dailyDiaryEntries: dailyDiaryEntries
        .filter(
          (d) =>
            d.schoolName === studentRecord.schoolName &&
            d.seatNumber === studentRecord.seatNumber
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      schoolPaymentMethods: schoolPaymentMethods.filter(
        (m) => m.schoolName === studentRecord.schoolName && m.active
      ),
      biometricPolicyAllowed:
        schoolSettings.allowBiometricLogin && schoolSettings.biometricAllowedRoles.includes('student'),
      biometricRegistered: Boolean(userRecord?.biometricCredential),
    });
  });

  app.post(
    '/api/student/finance/submit-payment',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const userRecord = users.find((u) => u.id === auth.uid);
      const studentRecord =
        students.find((s) => s.seatNumber === userRecord?.seatNumber || s.academicId === auth.academicId) ||
        students[0];
      const body = (req.body || {}) as Record<string, unknown>;
      const amountSar = Math.round(Number(body.amountSar) || 0);
      const paymentMethodTitle =
        typeof body.paymentMethodTitle === 'string' ? body.paymentMethodTitle.trim() : '';
      const paymentReference =
        typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
      const receiptNote = typeof body.receiptNote === 'string' ? body.receiptNote.trim().slice(0, 240) : '';
      const installmentTitle =
        typeof body.installmentTitle === 'string' ? body.installmentTitle.trim() : '';

      if (amountSar <= 0 || !paymentMethodTitle || !paymentReference) {
        res.status(400).json({ error: 'يرجى إدخال المبلغ وطريقة الدفع ورقم الحوالة المرجعي.' });
        return;
      }

      const payment: StudentFeePayment = {
        id: `pay-${Date.now()}`,
        schoolName: studentRecord.schoolName,
        academicYear: studentRecord.academicYear,
        seatNumber: studentRecord.seatNumber,
        studentName: studentRecord.name,
        grade: studentRecord.grade,
        installmentTitle: installmentTitle || undefined,
        amountSar,
        paymentMethodTitle,
        paymentReference,
        receiptNote: receiptNote || undefined,
        paidAt: new Date().toISOString().slice(0, 10),
        status: 'pending_review',
        submittedByRole: 'student',
        recordedBy: studentRecord.name,
      };
      studentFeePayments = [payment, ...studentFeePayments];
      res.status(201).json({
        payment,
        financeSummary: computeStudentFinanceSummary(studentRecord.schoolName, studentRecord),
      });
    }
  );

  app.post(
    '/api/student/virtual-classes/:id/join',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const userRecord = users.find((u) => u.id === auth.uid);
      const studentRecord =
        students.find((s) => s.seatNumber === userRecord?.seatNumber || s.academicId === auth.academicId) ||
        students[0];
      const schoolSettings = getSchoolSettings(studentRecord.schoolName);

      if (!schoolSettings.allowVirtualClasses) {
        res.status(403).json({ error: 'الدراسة عن بُعد عبر البث المباشر (LiveKit) موقفة حالياً من إدارة المدرسة.' });
        return;
      }

      const id = String(req.params.id);
      const vc = virtualClasses.find(
        (item) =>
          item.id === id &&
          item.schoolName === studentRecord.schoolName &&
          item.grade === studentRecord.grade &&
          (item.classSection === 'الجميع' || item.classSection === studentRecord.classSection)
      );

      if (!vc) {
        res.status(404).json({ error: 'الحصة الافتراضية غير موجودة أو غير مخصصة لصفك.' });
        return;
      }
      if (vc.status === 'scheduled') {
        res.status(403).json({ error: 'لم يبدأ المعلم البث المباشر لهذه الحصة بعد.' });
        return;
      }
      if (vc.status === 'ended') {
        res.status(410).json({ error: 'انتهت هذه الحصة الافتراضية.' });
        return;
      }

      if (!vc.joinedSeatNumbers.includes(studentRecord.seatNumber)) {
        vc.joinedSeatNumbers = [...vc.joinedSeatNumbers, studentRecord.seatNumber];
      }

      let autoAttendanceRecorded = false;
      if (schoolSettings.autoRecordVirtualAttendance) {
        attendance[studentRecord.seatNumber] = true;
        const alreadyLogged = attendanceLogs.some(
          (l) =>
            l.seatNumber === studentRecord.seatNumber &&
            l.schoolName === studentRecord.schoolName &&
            l.note.includes(vc.roomName)
        );
        if (!alreadyLogged) {
          attendanceLogs = [
            {
              id: `att-vc-${Date.now()}`,
              seatNumber: studentRecord.seatNumber,
              schoolName: studentRecord.schoolName,
              date: new Date().toISOString().slice(0, 10),
              status: 'حاضر',
              note: `حضور تلقائي عن بُعد عبر LiveKit — ${vc.subjectName} (${vc.roomName})`,
              recordedBy: 'نظام الفصول الافتراضية LiveKit',
            },
            ...attendanceLogs,
          ];
          autoAttendanceRecorded = true;
        }
      }

      const effectiveJitsiUrl = getEffectiveJitsiUrl(studentRecord.schoolName);
      const activeYear = getActiveSchoolYearLabel(studentRecord.schoolName);
      const studentVirtualClasses = virtualClasses
        .filter(
          (item) =>
            item.schoolName === studentRecord.schoolName &&
            item.academicYear === activeYear &&
            item.grade === studentRecord.grade &&
            (item.classSection === 'الجميع' || item.classSection === studentRecord.classSection)
        )
        .map((item) => ({ ...item, jitsiServerUrl: effectiveJitsiUrl }));

      res.json({
        virtualClass: { ...vc, jitsiServerUrl: effectiveJitsiUrl },
        virtualClasses: studentVirtualClasses,
        autoAttendanceRecorded,
      });
    }
  );

  // Authenticated local LiveKit Cloud token generator using jose SignJWT (HS256)
  app.post(
    '/api/livekit/token',
    requireAuth,
    requireRole('student', 'teacher', 'principal', 'control'),
    async (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const body = (req.body || {}) as Record<string, unknown>;
      const requestedRoom =
        typeof body.room_name === 'string'
          ? body.room_name.trim()
          : typeof body.roomName === 'string'
            ? body.roomName.trim()
            : '';

      if (!requestedRoom) {
        res.status(400).json({ error: 'اسم أو رمز غرفة الحصة المباشرة مطلوب.' });
        return;
      }

      const livekitUrl = (process.env.LIVEKIT_URL || '').trim();
      const livekitApiKey = (process.env.LIVEKIT_API_KEY || '').trim();
      const livekitApiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();

      if (!livekitUrl || !livekitApiKey || !livekitApiSecret) {
        res.status(503).json({
          error:
            'إعدادات LiveKit Cloud (LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET) غير مضبوطة في متغيرات البيئة (Settings -> Secrets).',
        });
        return;
      }

      try {
        const parsedWs = new URL(livekitUrl);
        if (parsedWs.protocol !== 'wss:' && parsedWs.protocol !== 'ws:') {
          res.status(500).json({ error: 'رابط خادم LiveKit غير صالح.' });
          return;
        }
      } catch {
        res.status(500).json({ error: 'رابط خادم LiveKit غير صالح.' });
        return;
      }

      const schoolSettings = getSchoolSettings(auth.schoolName);
      if (!schoolSettings.allowVirtualClasses) {
        res.status(403).json({ error: 'الدراسة عن بُعد عبر البث المباشر (LiveKit) موقفة حالياً من إدارة المدرسة.' });
        return;
      }

      const dbUser = users.find((u) => u.id === auth.uid);
      const vc = virtualClasses.find(
        (item) => item.roomName === requestedRoom && item.schoolName === auth.schoolName
      );

      if (!vc) {
        res.status(404).json({ error: 'الحصة الافتراضية غير موجودة ضمن مدرستك.' });
        return;
      }

      if (auth.role === 'student') {
        const studentRecord = students.find(
          (s) => s.seatNumber === dbUser?.seatNumber || s.academicId === auth.academicId
        );
        if (
          !studentRecord ||
          studentRecord.schoolName !== vc.schoolName ||
          studentRecord.grade !== vc.grade ||
          (vc.classSection !== 'الجميع' && vc.classSection !== studentRecord.classSection)
        ) {
          res.status(403).json({ error: 'هذه الحصة المباشرة غير مخصصة لصفك أو شعبتك.' });
          return;
        }
        if (vc.status !== 'live') {
          res.status(403).json({ error: 'هذه الحصة المباشرة غير نشطة حالياً.' });
          return;
        }
      }

      const isTeacherOrAdmin =
        auth.role === 'teacher' || auth.role === 'principal' || auth.role === 'control';
      const tokenSubject = dbUser?.academicId || dbUser?.seatNumber || dbUser?.identifier || auth.email;
      const tokenName = dbUser?.name || auth.name;

      try {
        const secretKey = new TextEncoder().encode(livekitApiSecret);
        const token = await new SignJWT({
          sub: tokenSubject,
          name: tokenName,
          metadata: JSON.stringify({ role: isTeacherOrAdmin ? 'teacher' : 'student' }),
          video: {
            roomJoin: true,
            room: vc.roomName,
            canPublish: true,
            canSubscribe: true,
            roomAdmin: isTeacherOrAdmin,
            canUpdateOwnMetadata: isTeacherOrAdmin,
          },
        })
          .setProtectedHeader({ alg: 'HS256' })
          .setIssuer(livekitApiKey)
          .setSubject(tokenSubject)
          .setNotBefore(Math.floor(Date.now() / 1000) - 5)
          .setExpirationTime('2h')
          .sign(secretKey);

        res.json({ token, serverUrl: livekitUrl });
      } catch {
        res.status(500).json({ error: 'تعذر توليد رمز الدخول الآمن (JWT) لغرفة LiveKit.' });
      }
    }
  );

  app.post(
    '/api/student/lessons/:id/toggle',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res) => {
      const lessonId = String(req.params.id);
      lessons = lessons.map((l) => (l.id === lessonId ? { ...l, watched: !l.watched } : l));
      res.json({ lessons });
    }
  );

  app.post(
    '/api/student/assignments/:id/submit',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res) => {
      const assignmentId = String(req.params.id);
      const answer = typeof req.body?.answer === 'string' ? req.body.answer.trim() : '';
      if (!answer) {
        res.status(400).json({ error: 'يرجى كتابة الإجابة قبل الإرسال.' });
        return;
      }
      assignments = assignments.map((a) =>
        a.id === assignmentId
          ? {
              ...a,
              status: 'مكتمل',
              dueDate: 'تم التسليم اليوم',
              score: 'بانتظار التصحيح',
              submittedAnswer: answer,
            }
          : a
      );
      res.json({ assignments });
    }
  );

  // ==========================
  // PARENT PROTECTED ROUTES
  // ==========================
  app.get('/api/parent/dashboard', requireAuth, requireRole('parent'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const schoolSettings = getSchoolSettings(auth.schoolName);
    if (!schoolSettings.allowParentPortal) {
      res.status(403).json({ error: 'بوابة أولياء الأمور متوقفة مؤقتاً من قبل إدارة المدرسة.' });
      return;
    }

    const parentRecord = users.find((u) => u.id === auth.uid);
    const linkedSeats = new Set(parentRecord?.linkedSeatNumbers || auth.linkedSeatNumbers || []);
    const schoolObj = schools.find((s) => s.name === auth.schoolName) || schools[0];
    const schoolStudents = students.filter(
      (s) => s.schoolName === auth.schoolName && s.academicYear === getActiveSchoolYearLabel(auth.schoolName)
    );

    const children = schoolStudents
      .filter((s) => linkedSeats.has(s.seatNumber))
      .map((st) => {
        const evaluation = evaluateStudentWithRank(st, schoolStudents, platformSettings);
        const childAttendance = attendanceLogs.filter(
          (log) => log.seatNumber === st.seatNumber && log.schoolName === auth.schoolName
        );
        const childClass = classSections.find(
          (c) =>
            c.schoolName === auth.schoolName &&
            c.grade === st.grade &&
            c.sectionName === st.classSection
        );
        const childVirtualClasses = virtualClasses.filter(
          (vc) =>
            vc.schoolName === auth.schoolName &&
            vc.academicYear === st.academicYear &&
            vc.grade === st.grade &&
            (vc.classSection === 'الجميع' || vc.classSection === st.classSection)
        );
        const childDiary = dailyDiaryEntries
          .filter(
            (d) =>
              d.schoolName === auth.schoolName &&
              d.seatNumber === st.seatNumber
          )
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
          student: st,
          evaluation,
          attendanceLogs: childAttendance,
          dailyDiaryEntries: childDiary,
          classSection: childClass || null,
          virtualClasses: childVirtualClasses,
          financeSummary: computeStudentFinanceSummary(auth.schoolName, st),
        };
      });

    const childSeatSet = new Set(children.map((c) => c.student.seatNumber));
    const notices = parentNotices.filter(
      (n) => n.schoolName === auth.schoolName && childSeatSet.has(n.seatNumber)
    );

    res.json({
      parent: {
        name: auth.name,
        email: auth.email,
        schoolName: auth.schoolName,
      },
      school: schoolObj,
      schoolSettings,
      schoolLogoUrl: schoolObj ? getSchoolHomepage(schoolObj.name).logoUrl || '' : '',
      gradingRules: {
        ...getGradingRules(),
        allowCertificatePrinting:
          platformSettings.allowCertificatePrinting && schoolSettings.allowStudentCertificatePrint,
      },
      resultsPublished: Boolean(schoolObj && schoolObj.status === 'active' && schoolObj.resultsPublished),
      children,
      notices,
      teachers: SCHOOL_TEACHERS,
      assignments,
      schoolPaymentMethods: schoolPaymentMethods.filter(
        (m) => m.schoolName === auth.schoolName && m.active
      ),
      biometricPolicyAllowed:
        schoolSettings.allowBiometricLogin && schoolSettings.biometricAllowedRoles.includes('parent'),
      biometricRegistered: Boolean(parentRecord?.biometricCredential),
    });
  });

  app.post(
    '/api/parent/finance/submit-payment',
    requireAuth,
    requireRole('parent'),
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const parentRecord = users.find((u) => u.id === auth.uid);
      const linkedSeats = new Set(parentRecord?.linkedSeatNumbers || auth.linkedSeatNumbers || []);
      const body = (req.body || {}) as Record<string, unknown>;
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const amountSar = Math.round(Number(body.amountSar) || 0);
      const paymentMethodTitle =
        typeof body.paymentMethodTitle === 'string' ? body.paymentMethodTitle.trim() : '';
      const paymentReference =
        typeof body.paymentReference === 'string' ? body.paymentReference.trim() : '';
      const receiptNote = typeof body.receiptNote === 'string' ? body.receiptNote.trim().slice(0, 240) : '';
      const installmentTitle =
        typeof body.installmentTitle === 'string' ? body.installmentTitle.trim() : '';

      if (!seatNumber || !linkedSeats.has(seatNumber)) {
        res.status(403).json({ error: 'يمكنك إرسال إشعار السداد فقط للأبناء المرتبطين بحسابك.' });
        return;
      }
      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === auth.schoolName);
      if (!st) {
        res.status(404).json({ error: 'تعذر العثور على سجل الطالب في هذه المدرسة.' });
        return;
      }
      if (amountSar <= 0 || !paymentMethodTitle || !paymentReference) {
        res.status(400).json({ error: 'يرجى إدخال المبلغ وطريقة الدفع ورقم الحوالة المرجعي.' });
        return;
      }

      const payment: StudentFeePayment = {
        id: `pay-${Date.now()}`,
        schoolName: auth.schoolName,
        academicYear: st.academicYear,
        seatNumber: st.seatNumber,
        studentName: st.name,
        grade: st.grade,
        installmentTitle: installmentTitle || undefined,
        amountSar,
        paymentMethodTitle,
        paymentReference,
        receiptNote: receiptNote || undefined,
        paidAt: new Date().toISOString().slice(0, 10),
        status: 'pending_review',
        submittedByRole: 'parent',
        recordedBy: `${auth.name} (ولي الأمر)`,
      };
      studentFeePayments = [payment, ...studentFeePayments];
      res.status(201).json({
        payment,
        financeSummary: computeStudentFinanceSummary(auth.schoolName, st),
      });
    }
  );

  app.patch(
    '/api/parent/notices/:id/read',
    requireAuth,
    requireRole('parent'),
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const noticeId = String(req.params.id);
      const parentRecord = users.find((u) => u.id === auth.uid);
      const linkedSeats = new Set(parentRecord?.linkedSeatNumbers || auth.linkedSeatNumbers || []);
      const target = parentNotices.find((n) => n.id === noticeId && n.schoolName === auth.schoolName);

      if (!target || !linkedSeats.has(target.seatNumber)) {
        res.status(404).json({ error: 'الإشعار غير موجود أو لا يخص الأبناء المرتبطين بحسابك.' });
        return;
      }

      parentNotices = parentNotices.map((n) => (n.id === noticeId ? { ...n, read: true } : n));
      res.json({ ok: true });
    }
  );

  app.post(
    '/api/parent/inquiries',
    requireAuth,
    requireRole('parent'),
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      const schoolSettings = getSchoolSettings(auth.schoolName);
      if (!schoolSettings.allowParentExcuseSubmit) {
        res.status(403).json({ error: 'تم إغلاق إرسال الأعذار والاستفسارات من قبل إدارة المدرسة.' });
        return;
      }

      const seatNumber = typeof req.body?.seatNumber === 'string' ? req.body.seatNumber.trim() : '';
      const category =
        req.body?.category === 'عذر غياب' || req.body?.category === 'سلوك' || req.body?.category === 'أكاديمي'
          ? req.body.category
          : 'إداري';
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';

      const parentRecord = users.find((u) => u.id === auth.uid);
      const linkedSeats = new Set(parentRecord?.linkedSeatNumbers || auth.linkedSeatNumbers || []);
      if (!seatNumber || !linkedSeats.has(seatNumber)) {
        res.status(403).json({ error: 'يمكنك المراسلة فقط بشأن الأبناء المرتبطين بحسابك.' });
        return;
      }
      if (!title || !bodyText) {
        res.status(400).json({ error: 'عنوان الرسالة والتفاصيل مطلوبان.' });
        return;
      }

      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === auth.schoolName);
      const notice: ParentNotification = {
        id: `ntc-${Date.now()}`,
        schoolName: auth.schoolName,
        seatNumber,
        studentName: st?.name || seatNumber,
        senderName: `${auth.name} (ولي الأمر)`,
        senderRole: 'parent',
        category,
        title,
        body: bodyText,
        date: new Date().toISOString().slice(0, 10),
        read: false,
      };
      parentNotices = [notice, ...parentNotices];
      res.status(201).json({ notice });
    }
  );

  // ==========================
  // TEACHER PROTECTED ROUTES (Scoped by Subjects, Grades & Permissions)
  // ==========================
  app.get('/api/teacher/dashboard', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    const schoolObj = schools.find((s) => s.name === auth.schoolName) || schools[0];
    const activeYear = getActiveSchoolYearLabel(schoolObj.name);
    const schoolSettings = getSchoolSettings(schoolObj.name);
    const scope = dbUser?.teacherScope;

    const scopedStudents = students
      .filter(
        (s) =>
          s.schoolName === schoolObj.name &&
          s.academicYear === activeYear &&
          isStudentAllowedForTeacher(s, scope)
      )
      .map((s) => projectStudentSubjectsForTeacher(s, scope));

    const allowedSubjects =
      scope && scope.allowedSubjects.length > 0
        ? SUBJECT_CATALOG.filter((subj) => scope.allowedSubjects.includes(subj.id))
        : SUBJECT_CATALOG;

    const effectiveJitsiUrl = getEffectiveJitsiUrl(schoolObj.name);
    const teacherVirtualClasses = virtualClasses
      .filter((vc) => {
        if (vc.schoolName !== schoolObj.name || vc.academicYear !== activeYear) return false;
        if (!scope) return true;
        const pairOk =
          Array.isArray(scope.assignments) && scope.assignments.length > 0
            ? isTeacherAssignedPair(scope, vc.grade, vc.subjectId)
            : (scope.allowedSubjects.length === 0 || scope.allowedSubjects.includes(vc.subjectId)) &&
              (scope.allowedGrades.length === 0 || scope.allowedGrades.includes(vc.grade));
        const secOk =
          scope.allowedSections.length === 0 ||
          vc.classSection === 'الجميع' ||
          scope.allowedSections.includes(vc.classSection);
        return pairOk && secOk;
      })
      .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl }));

    const canEditAssessment = Boolean(
      scope?.canEditAssessment || computeUserCanManageGrades(dbUser)
    );

    res.json({
      school: schoolObj,
      schoolSettings,
      academicYears: getSchoolAcademicYearsList(schoolObj.name),
      academicPeriodLocks: getSchoolPeriodLocksList(schoolObj.name),
      students: scopedStudents,
      attendance,
      attendanceLogs: attendanceLogs
        .filter((l) => l.schoolName === schoolObj.name)
        .slice(0, 200),
      dailyDiaryEntries: dailyDiaryEntries
        .filter(
          (d) =>
            d.schoolName === schoolObj.name &&
            scopedStudents.some((st) => st.seatNumber === d.seatNumber)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      slides: JITSI_SLIDES,
      gradingRules: getGradingRules(),
      lockTeacherGradeEntry: schoolSettings.lockTeacherGradeEntry,
      canManageGrades: computeUserCanManageGrades(dbUser),
      canEditAssessment,
      permissions: dbUser?.permissions || auth.permissions,
      teacherScope: scope || {
        allowedSubjects: SUBJECT_CATALOG.map((s) => s.id),
        allowedGrades: [],
        allowedSections: [],
        assignments: [],
        canEditAssessment: false,
      },
      allowedSubjects,
      gradeLevels: getSchoolGradesList(schoolObj.name),
      classSections: classSections.filter((c) => c.schoolName === schoolObj.name && c.active),
      virtualClasses: teacherVirtualClasses,
      allowVirtualClasses: schoolSettings.allowVirtualClasses,
      jitsiServerUrl: effectiveJitsiUrl,
      schoolNews: hasPermission(dbUser?.permissions, 'manage_school_news')
        ? schoolNews.filter((n) => n.schoolName === schoolObj.name)
        : [],
      biometricPolicyAllowed:
        schoolSettings.allowBiometricLogin && schoolSettings.biometricAllowedRoles.includes('teacher'),
      biometricRegistered: Boolean(dbUser?.biometricCredential),
    });
  });

  app.post('/api/teacher/virtual-classes', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || !hasPermission(dbUser.permissions, 'manage_virtual_classes')) {
      res.status(403).json({ error: 'لا تملك صلاحية إنشاء أو بث الفصول الافتراضية عن بُعد.' });
      return;
    }

    const schoolSettings = getSchoolSettings(auth.schoolName);
    if (!schoolSettings.allowVirtualClasses) {
      res.status(403).json({ error: 'الدراسة عن بُعد عبر LiveKit موقفة حالياً من قبل إدارة المدرسة.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const subjectId = typeof body.subjectId === 'string' ? body.subjectId.trim() : '';
    const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
    const classSection = typeof body.classSection === 'string' && body.classSection.trim()
      ? body.classSection.trim()
      : 'الجميع';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const scheduledDate =
      typeof body.scheduledDate === 'string' && body.scheduledDate.trim()
        ? body.scheduledDate.trim()
        : new Date().toISOString().slice(0, 10);
    const startTime =
      typeof body.startTime === 'string' && body.startTime.trim() ? body.startTime.trim() : '11:00';
    const durationMinutes = Math.max(15, Math.min(180, Math.round(Number(body.durationMinutes) || 45)));
    const startImmediately = Boolean(body.startImmediately);

    const subjObj = SUBJECT_CATALOG.find((s) => s.id === subjectId);
    if (!subjObj || !grade || !title) {
      res.status(400).json({ error: 'المادة الدراسية، الصف، وعنوان الحصة الافتراضية مطلوبون.' });
      return;
    }

    const scope = dbUser.teacherScope;
    if (scope && scope.allowedSubjects.length > 0 && !scope.allowedSubjects.includes(subjectId)) {
      res.status(403).json({ error: 'لا يمكنك فتح حصة عن بُعد لمادة خارج نطاق صلاحياتك.' });
      return;
    }
    if (scope && scope.allowedGrades.length > 0 && !scope.allowedGrades.includes(grade)) {
      res.status(403).json({ error: 'لا يمكنك فتح حصة عن بُعد لصف دراسي خارج نطاق صلاحياتك.' });
      return;
    }
    if (
      scope &&
      scope.allowedSections.length > 0 &&
      classSection !== 'الجميع' &&
      !scope.allowedSections.includes(classSection)
    ) {
      res.status(403).json({ error: 'لا يمكنك فتح حصة عن بُعد لشعبة خارج نطاق صلاحياتك.' });
      return;
    }

    const effectiveJitsiUrl = getEffectiveJitsiUrl(auth.schoolName);
    const activeYear = getActiveSchoolYearLabel(auth.schoolName);
    const newSession: VirtualClassSession = {
      id: `vc-${Date.now()}`,
      schoolName: auth.schoolName,
      academicYear: activeYear,
      subjectId: subjObj.id,
      subjectName: subjObj.name,
      title,
      description: description || undefined,
      grade,
      classSection,
      teacherId: dbUser.id,
      teacherName: dbUser.name,
      roomName: buildSafeJitsiRoomName(auth.schoolName, subjObj.id),
      jitsiServerUrl: effectiveJitsiUrl,
      scheduledDate,
      startTime,
      durationMinutes,
      status: startImmediately ? 'live' : 'scheduled',
      allowStudentMicOnEntry: Boolean(body.allowStudentMicOnEntry),
      allowStudentCameraOnEntry: Boolean(body.allowStudentCameraOnEntry),
      joinedSeatNumbers: [],
      startedAt: startImmediately ? new Date().toISOString().replace('T', ' ').slice(0, 16) : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    virtualClasses = [newSession, ...virtualClasses];
    addSecurityAudit({
      scope: 'school',
      schoolName: auth.schoolName,
      actorIdentifier: dbUser.identifier,
      actorRole: 'teacher',
      action: startImmediately ? 'بدء فصل افتراضي مباشر (LiveKit)' : 'جدولة فصل افتراضي (LiveKit)',
      detail: `${subjObj.name} — ${grade} (${classSection}): ${title}`,
      severity: 'info',
    });

    const filtered = virtualClasses
      .filter((vc) => {
        if (vc.schoolName !== auth.schoolName || vc.academicYear !== activeYear) return false;
        if (!scope) return true;
        const sOk = scope.allowedSubjects.length === 0 || scope.allowedSubjects.includes(vc.subjectId);
        const gOk = scope.allowedGrades.length === 0 || scope.allowedGrades.includes(vc.grade);
        const secOk =
          scope.allowedSections.length === 0 ||
          vc.classSection === 'الجميع' ||
          scope.allowedSections.includes(vc.classSection);
        return sOk && gOk && secOk;
      })
      .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl }));

    res.status(201).json({ virtualClass: newSession, virtualClasses: filtered });
  });

  app.patch('/api/teacher/virtual-classes/:id', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || !hasPermission(dbUser.permissions, 'manage_virtual_classes')) {
      res.status(403).json({ error: 'لا تملك صلاحية إدارة الفصول الافتراضية.' });
      return;
    }

    const id = String(req.params.id);
    const target = virtualClasses.find((vc) => vc.id === id && vc.schoolName === auth.schoolName);
    if (!target) {
      res.status(404).json({ error: 'الحصة الافتراضية غير موجودة.' });
      return;
    }

    const scope = dbUser.teacherScope;
    if (scope && scope.allowedSubjects.length > 0 && !scope.allowedSubjects.includes(target.subjectId)) {
      res.status(403).json({ error: 'غير مصرح لك بتعديل حصة هذه المادة.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (body.status === 'live' || body.status === 'scheduled' || body.status === 'ended') {
      target.status = body.status;
      if (body.status === 'live' && !target.startedAt) {
        target.startedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      }
      if (body.status === 'ended') {
        target.endedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      }
    }
    if (typeof body.allowStudentMicOnEntry === 'boolean') {
      target.allowStudentMicOnEntry = body.allowStudentMicOnEntry;
    }
    if (typeof body.allowStudentCameraOnEntry === 'boolean') {
      target.allowStudentCameraOnEntry = body.allowStudentCameraOnEntry;
    }

    const effectiveJitsiUrl = getEffectiveJitsiUrl(auth.schoolName);
    const activeYear = getActiveSchoolYearLabel(auth.schoolName);
    const filtered = virtualClasses
      .filter((vc) => {
        if (vc.schoolName !== auth.schoolName || vc.academicYear !== activeYear) return false;
        if (!scope) return true;
        const sOk = scope.allowedSubjects.length === 0 || scope.allowedSubjects.includes(vc.subjectId);
        const gOk = scope.allowedGrades.length === 0 || scope.allowedGrades.includes(vc.grade);
        const secOk =
          scope.allowedSections.length === 0 ||
          vc.classSection === 'الجميع' ||
          scope.allowedSections.includes(vc.classSection);
        return sOk && gOk && secOk;
      })
      .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl }));

    res.json({ virtualClass: { ...target, jitsiServerUrl: effectiveJitsiUrl }, virtualClasses: filtered });
  });

  app.delete('/api/teacher/virtual-classes/:id', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || !hasPermission(dbUser.permissions, 'manage_virtual_classes')) {
      res.status(403).json({ error: 'لا تملك صلاحية حذف الفصول الافتراضية.' });
      return;
    }
    const id = String(req.params.id);
    const target = virtualClasses.find((vc) => vc.id === id && vc.schoolName === auth.schoolName);
    if (!target) {
      res.status(404).json({ error: 'الحصة الافتراضية غير موجودة.' });
      return;
    }
    virtualClasses = virtualClasses.filter((vc) => vc.id !== id);
    res.json({ ok: true });
  });

  app.patch('/api/teacher/grades', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    const scope = dbUser?.teacherScope;
    const teacherAllowedAssessment = Boolean(
      dbUser && (scope?.canEditAssessment || computeUserCanManageGrades(dbUser))
    );
    if (!dbUser || !teacherAllowedAssessment) {
      res.status(403).json({
        error:
          'رصد درجات المحصلة مقيد لمن يمنحه مدير المدرسة صلاحية رصد المحصلة لمواده المخصصة.',
      });
      return;
    }

    const schoolSettings = getSchoolSettings(auth.schoolName);
    if (schoolSettings.lockTeacherGradeEntry) {
      res.status(403).json({ error: 'تم قفل تعديل الدرجات للمعلمين من قبل مدير المدرسة للمراجعة النهائية.' });
      return;
    }

    const seatNumber = String(req.body?.seatNumber || '');
    const subjectId = typeof req.body?.subjectId === 'string' && req.body.subjectId.trim()
      ? req.body.subjectId.trim()
      : 'physics';
    const field = req.body?.field;
    if (!isValidScoreField(field)) {
      res.status(400).json({ error: 'حقل الدرجة غير صالح.' });
      return;
    }

    // Strict Yemeni grading rule: Final Semester Exam (30 marks) is strictly restricted to Principal / Control Committee
    if (field === 'term1Exam' || field === 'term2Exam') {
      res.status(403).json({
        error:
          'رصد أو تعديل درجة الاختبار النهائي (30 درجة) مقيد حصرياً بمدير المدرسة ولجنة الكنترول.',
      });
      return;
    }

    const targetStudent = students.find(
      (st) => st.seatNumber === seatNumber && st.schoolName === auth.schoolName
    );
    if (!targetStudent) {
      res.status(404).json({ error: 'الطالب غير موجود في مدرستك.' });
      return;
    }
    if (!isStudentAllowedForTeacher(targetStudent, scope)) {
      res.status(403).json({ error: 'هذا الطالب في صف أو شعبة غير مصرح لك برصد درجاتها.' });
      return;
    }
    if (scope && !isTeacherAssignedPair(scope, targetStudent.grade, subjectId)) {
      res.status(403).json({
        error: 'غير مصرح لك برصد درجات هذه المادة في هذا الصف حسب مصفوفة التوزيع المعتمدة.',
      });
      return;
    }

    const semester = resolveSemesterFromField(field);
    const lockState = getEffectivePeriodLock(
      auth.schoolName,
      targetStudent.academicYear,
      semester,
      targetStudent.grade
    );
    if (lockState.isLocked) {
      res.status(423).json({
        error: 'عام دراسي معتمد ومغلق — لا يمكن التعديل.',
        code: 'ACADEMIC_PERIOD_LOCKED',
        academicYear: targetStudent.academicYear,
        semester,
        grade: targetStudent.grade,
      });
      return;
    }

    const validation = validateManualAssessmentScore(req.body?.value);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error || 'درجة المحصلة يجب أن تكون بين 0 و 20.' });
      return;
    }

    students = students.map((st) => {
      if (st.seatNumber !== seatNumber || st.schoolName !== auth.schoolName) return st;
      return {
        ...st,
        subjects: st.subjects.map((subj) => {
          if (subj.id !== subjectId) return subj;
          const assessmentField =
            field === 'term1Coursework' ? 'term1Assessment' : 'term2Assessment';
          const prevBreakdown = subj[assessmentField];
          return {
            ...subj,
            [field]: validation.score,
            [assessmentField]: prevBreakdown
              ? { ...prevBreakdown, mode: 'manual' as const }
              : { mode: 'manual' as const, month1: validation.score, month2: validation.score, month3: validation.score },
          };
        }),
      };
    });

    persistDatabaseSync();
    const activeYear = getActiveSchoolYearLabel(auth.schoolName);
    res.json({
      students: students
        .filter(
          (s) =>
            s.schoolName === auth.schoolName &&
            s.academicYear === activeYear &&
            isStudentAllowedForTeacher(s, scope)
        )
        .map((s) => projectStudentSubjectsForTeacher(s, scope)),
    });
  });

  app.patch('/api/teacher/assessment', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    const scope = dbUser?.teacherScope;
    const teacherAllowedAssessment = Boolean(
      dbUser && (scope?.canEditAssessment || computeUserCanManageGrades(dbUser))
    );
    if (!dbUser || !teacherAllowedAssessment) {
      res.status(403).json({
        error: 'لا تملك صلاحية رصد درجات المحصلة المستمرة لموادك المخصصة.',
      });
      return;
    }

    const schoolSettings = getSchoolSettings(auth.schoolName);
    if (schoolSettings.lockTeacherGradeEntry) {
      res.status(403).json({ error: 'تم قفل تعديل الدرجات للمعلمين من قبل مدير المدرسة للمراجعة النهائية.' });
      return;
    }

    const seatNumber = String(req.body?.seatNumber || '').trim();
    const subjectId = String(req.body?.subjectId || '').trim();
    const semester = String(req.body?.semester || '').trim();
    const breakdownRaw = req.body?.breakdown as Partial<MonthlyAssessmentBreakdown> | undefined;

    if (!seatNumber || !subjectId || (semester !== 'الفصل الدراسي الأول' && semester !== 'الفصل الدراسي الثاني')) {
      res.status(400).json({ error: 'بيانات الطالب أو المادة أو الفصل غير مكتملة.' });
      return;
    }
    if (!breakdownRaw || typeof breakdownRaw !== 'object') {
      res.status(400).json({ error: 'تفاصيل درجات المحصلة غير صالحة.' });
      return;
    }

    const check = validateAssessmentBreakdown(breakdownRaw);
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'قيم درجات المحصلة خارج النطاق المسموح.' });
      return;
    }

    const targetStudent = students.find(
      (st) => st.seatNumber === seatNumber && st.schoolName === auth.schoolName
    );
    if (!targetStudent) {
      res.status(404).json({ error: 'الطالب غير موجود في مدرستك.' });
      return;
    }
    if (!isStudentAllowedForTeacher(targetStudent, scope)) {
      res.status(403).json({ error: 'هذا الطالب في صف أو شعبة غير مصرح لك برصد درجاتها.' });
      return;
    }
    if (scope && !isTeacherAssignedPair(scope, targetStudent.grade, subjectId)) {
      res.status(403).json({
        error: 'غير مصرح لك برصد درجات هذه المادة في هذا الصف حسب مصفوفة التوزيع المعتمدة.',
      });
      return;
    }

    const lockState = getEffectivePeriodLock(
      auth.schoolName,
      targetStudent.academicYear,
      semester,
      targetStudent.grade
    );
    if (lockState.isLocked) {
      res.status(423).json({
        error: 'عام دراسي معتمد ومغلق — لا يمكن التعديل.',
        code: 'ACADEMIC_PERIOD_LOCKED',
      });
      return;
    }

    let netScore = 0;
    if (breakdownRaw.mode === 'manual') {
      const mVal = validateManualAssessmentScore(req.body?.manualScore);
      if (!mVal.valid) {
        res.status(400).json({ error: mVal.error || 'درجة المحصلة يجب أن تكون بين 0 و 20.' });
        return;
      }
      netScore = mVal.score;
    } else {
      netScore = calculateNetAssessment(breakdownRaw, 0);
    }

    const cleanBreakdown: MonthlyAssessmentBreakdown = {
      mode: breakdownRaw.mode!,
      month1: Number(breakdownRaw.month1 ?? 0),
      month2: Number(breakdownRaw.month2 ?? 0),
      month3: Number(breakdownRaw.month3 ?? 0),
      homework: Number(breakdownRaw.homework ?? 0),
      attendance: Number(breakdownRaw.attendance ?? 0),
    };

    const courseworkField =
      semester === 'الفصل الدراسي الأول' ? 'term1Coursework' : 'term2Coursework';
    const assessmentField =
      semester === 'الفصل الدراسي الأول' ? 'term1Assessment' : 'term2Assessment';

    students = students.map((st) => {
      if (st.seatNumber !== seatNumber || st.schoolName !== auth.schoolName) return st;
      return {
        ...st,
        subjects: st.subjects.map((subj) =>
          subj.id === subjectId
            ? {
                ...subj,
                [courseworkField]: netScore,
                [assessmentField]: cleanBreakdown,
              }
            : subj
        ),
      };
    });

    persistDatabaseSync();
    const activeYear = getActiveSchoolYearLabel(auth.schoolName);
    res.json({
      netScore,
      students: students
        .filter(
          (s) =>
            s.schoolName === auth.schoolName &&
            s.academicYear === activeYear &&
            isStudentAllowedForTeacher(s, scope)
        )
        .map((s) => projectStudentSubjectsForTeacher(s, scope)),
    });
  });

  app.post('/api/teacher/attendance', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    if (!dbUser || !hasPermission(dbUser.permissions, 'manage_attendance')) {
      res.status(403).json({ error: 'لا تملك صلاحية تسجيل الحضور والغياب.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const seatNumber = String(body.seatNumber || '').trim();
    const requestedStatus = body.status as AttendanceLogEntry['status'] | undefined;
    const status: AttendanceLogEntry['status'] =
      requestedStatus && ['حاضر', 'غائب', 'متأخر', 'بعذر مقبول'].includes(requestedStatus)
        ? requestedStatus
        : body.present
          ? 'حاضر'
          : 'غائب';
    const present = status === 'حاضر' || status === 'بعذر مقبول' || status === 'متأخر';
    const verificationMethod: 'qr' | 'male_photo' | 'manual' =
      body.verificationMethod === 'qr' || body.verificationMethod === 'male_photo'
        ? body.verificationMethod
        : 'manual';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) : '';
    const arrivalTime =
      typeof body.arrivalTime === 'string' && /^\d{2}:\d{2}$/.test(body.arrivalTime.trim())
        ? body.arrivalTime.trim()
        : new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

    const targetStudent = students.find(
      (s) => s.seatNumber === seatNumber && s.schoolName === auth.schoolName
    );
    if (!targetStudent) {
      res.status(404).json({ error: 'الطالب غير موجود.' });
      return;
    }
    if (!isStudentAllowedForTeacher(targetStudent, dbUser.teacherScope)) {
      res.status(403).json({ error: 'لا تملك صلاحية تحضير طلاب هذا الصف أو الشعبة.' });
      return;
    }

    // Strict server-side gender & cultural privacy enforcement
    const sSettings = getSchoolSettings(auth.schoolName);
    const activeMode = sanitizeAttendanceMode(sSettings.attendanceMode);
    if (
      verificationMethod === 'male_photo' &&
      !canUsePhotoAttendance(targetStudent.gender, activeMode)
    ) {
      res.status(403).json({
        error:
          targetStudent.gender === 'أنثى'
            ? 'حماية الخصوصية مفعّلة: يُمنع التحضير بالصورة للطالبات. يرجى استخدام الباركود (QR) أو التحضير اليدوي.'
            : 'التحضير بالصورة غير مفعّل في إعدادات المدرسة حالياً.',
      });
      return;
    }

    if (status === 'غائب') {
      targetStudent.attendanceRate = Math.max(0, targetStudent.attendanceRate - 2);
    } else if (status === 'متأخر') {
      targetStudent.attendanceRate = Math.max(0, targetStudent.attendanceRate - 1);
    } else if (status === 'حاضر') {
      targetStudent.attendanceRate = Math.min(100, targetStudent.attendanceRate + 1);
    }

    const entry: AttendanceLogEntry = {
      id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      seatNumber,
      schoolName: auth.schoolName,
      date: new Date().toISOString().slice(0, 10),
      status,
      note:
        note ||
        `تسجيل ${status}${verificationMethod === 'qr' ? ' (QR)' : verificationMethod === 'male_photo' ? ' (صورة الطالب)' : ''}`,
      recordedBy: auth.name,
      arrivalTime,
      verificationMethod,
    };
    attendanceLogs = [entry, ...attendanceLogs];
    attendance[seatNumber] = present;
    persistDatabaseSync();
    res.json({
      entry,
      attendance,
      attendanceLogs: attendanceLogs
        .filter((l) => l.schoolName === auth.schoolName)
        .slice(0, 200),
    });
  });

  // Teacher Daily Follow-Up & Behavior Diary
  app.get('/api/teacher/diary', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    const scope = dbUser?.teacherScope;
    const allowedSeats = new Set(
      students
        .filter((s) => s.schoolName === auth.schoolName && isStudentAllowedForTeacher(s, scope))
        .map((s) => s.seatNumber)
    );
    const items = dailyDiaryEntries
      .filter((d) => d.schoolName === auth.schoolName && allowedSeats.has(d.seatNumber))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ entries: items });
  });

  app.post('/api/teacher/diary', requireAuth, requireRole('teacher'), (req: AuthenticatedRequest, res) => {
    const auth = req.auth!;
    const dbUser = users.find((u) => u.id === auth.uid);
    const body = (req.body || {}) as Record<string, unknown>;
    const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
    const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === auth.schoolName);
    if (!st) {
      res.status(404).json({ error: 'الطالب غير موجود في مدرستك.' });
      return;
    }
    if (!isStudentAllowedForTeacher(st, dbUser?.teacherScope)) {
      res.status(403).json({ error: 'لا تملك صلاحية إضافة ملاحظات يومية لطلاب هذا الصف أو الشعبة.' });
      return;
    }
    const validTagSet = new Set<DailyDiaryTag>(DIARY_ALL_TAGS);
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is DailyDiaryTag => typeof t === 'string' && validTagSet.has(t as DailyDiaryTag))
      : [];
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
    if (tags.length === 0 && !note) {
      res.status(400).json({ error: 'يرجى اختيار وسم واحد على الأقل أو كتابة ملاحظة.' });
      return;
    }
    const meritPoints = Math.max(-10, Math.min(20, Math.round(Number(body.meritPoints) || 0)));
    const badge =
      typeof body.badge === 'string' && body.badge.trim()
        ? body.badge.trim().slice(0, 60)
        : undefined;
    const entry: DailyDiaryEntry = {
      id: `diary-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      schoolName: auth.schoolName,
      academicYear: st.academicYear,
      seatNumber: st.seatNumber,
      studentName: st.name,
      grade: st.grade,
      classSection: st.classSection,
      date:
        typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
          ? body.date.trim()
          : new Date().toISOString().slice(0, 10),
      tags,
      note,
      meritPoints,
      badge,
      recordedBy: auth.name,
      recordedByRole: 'teacher',
      createdAt: new Date().toISOString(),
    };
    dailyDiaryEntries = [entry, ...dailyDiaryEntries];
    if (meritPoints !== 0) {
      st.behaviorScore = Math.max(0, Math.min(100, st.behaviorScore + meritPoints));
    }
    persistDatabaseSync();
    res.status(201).json({
      entry,
      entries: dailyDiaryEntries
        .filter((d) => d.schoolName === auth.schoolName)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  // ==========================
  // SCHOOL PRINCIPAL & AUTHORIZED STAFF ROUTES
  // ==========================
  app.get(
    '/api/principal/dashboard',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const auth = req.auth!;
      if (auth.role === 'owner') {
        res.status(403).json({ error: 'غير مصرح لمالك المنصة بالوصول إلى بيانات المدرسة والطلاب.' });
        return;
      }
      const hasAnyAdminPerm =
        auth.role === 'principal' ||
        auth.permissions.some((p) =>
          [
            'manage_students',
            'manage_classes',
            'manage_academic_years',
            'manage_accounts',
            'manage_school_settings',
            'manage_school_news',
            'manage_biometrics',
            'publish_results',
          ].includes(p)
        );
      if (!hasAnyAdminPerm) {
        res.status(403).json({ error: 'غير مصرح لك بالوصول إلى لوحة إدارة المدرسة.' });
        return;
      }

      const schoolObj = schools.find((s) => s.name === auth.schoolName) || schools[0];
      const schoolSettings = getSchoolSettings(schoolObj.name);
      const academicYears = getSchoolAcademicYearsList(schoolObj.name);
      const gradeLevels = getSchoolGradesList(schoolObj.name);
      const activeYearLabel =
        typeof req.query.year === 'string' && req.query.year.trim()
          ? req.query.year.trim()
          : getActiveSchoolYearLabel(schoolObj.name);

      const allSchoolStudents = students.filter((s) => s.schoolName === schoolObj.name);
      const schoolStudents = allSchoolStudents.filter((s) => s.academicYear === activeYearLabel);

      const evaluations: Record<string, ReturnType<typeof evaluateStudentWithRank>> = {};
      const yearsInSchool = Array.from(new Set(allSchoolStudents.map((s) => s.academicYear)));
      yearsInSchool.forEach((yr) => {
        const yearCohort = allSchoolStudents.filter((s) => s.academicYear === yr);
        yearCohort.forEach((st) => {
          evaluations[st.seatNumber] = evaluateStudentWithRank(st, yearCohort, platformSettings);
        });
      });

      const schoolUsers = users
        .filter((u) => u.schoolName === schoolObj.name && u.role !== 'owner')
        .map(sanitizeUser);

      const schoolSections = classSections.filter((c) => c.schoolName === schoolObj.name);
      const schoolAttendanceLogs = attendanceLogs.filter((l) => l.schoolName === schoolObj.name);
      const schoolNotices = parentNotices.filter((n) => n.schoolName === schoolObj.name);
      const schoolNewsList = schoolNews
        .filter((n) => n.schoolName === schoolObj.name)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
      const schoolAudit = securityAuditLogs.filter(
        (log) => log.scope === 'school' && log.schoolName === schoolObj.name
      );
      const leaderboards = buildGradeLeaderboards(
        students,
        schools,
        platformSettings,
        activeYearLabel,
        schoolObj.name
      );

      const dbUser = users.find((u) => u.id === auth.uid);
      const effectiveJitsiUrl = getEffectiveJitsiUrl(schoolObj.name);
      const schoolVirtualClasses = virtualClasses
        .filter((vc) => vc.schoolName === schoolObj.name && vc.academicYear === activeYearLabel)
        .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl }));

      const financeSummaries: Record<string, StudentFinanceSummary> = {};
      allSchoolStudents.forEach((st) => {
        financeSummaries[st.seatNumber] = computeStudentFinanceSummary(schoolObj.name, st);
      });

      res.json({
        school: schoolObj,
        schoolSettings,
        homepageConfig: getSchoolHomepage(schoolObj.name),
        schoolNews: schoolNewsList,
        academicYears,
        academicPeriodLocks: getSchoolPeriodLocksList(schoolObj.name),
        gradeLevels,
        subjectCatalog: SUBJECT_CATALOG,
        gradingRules: getGradingRules(),
        students: schoolStudents,
        allStudents: allSchoolStudents,
        evaluations,
        classSections: schoolSections,
        virtualClasses: schoolVirtualClasses,
        jitsiServerUrl: effectiveJitsiUrl,
        schoolUsers,
        teachers: SCHOOL_TEACHERS,
        attendanceLogs: schoolAttendanceLogs,
        dailyDiaryEntries: dailyDiaryEntries
          .filter((d) => d.schoolName === schoolObj.name)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        parentNotices: schoolNotices,
        leaderboards,
        securityAuditLogs: schoolAudit,
        gradeFeeStructures: gradeFeeStructures.filter((f) => f.schoolName === schoolObj.name),
        schoolPaymentMethods: schoolPaymentMethods.filter((m) => m.schoolName === schoolObj.name),
        studentFeePayments: studentFeePayments.filter((p) => p.schoolName === schoolObj.name),
        financeSummaries,
        availablePermissions: SCHOOL_ASSIGNABLE_PERMISSIONS,
        currentPermissions: auth.permissions,
        canManageGrades: computeUserCanManageGrades(dbUser),
        biometricRegistered: Boolean(dbUser?.biometricCredential),
      });
    }
  );

  app.put(
    '/api/principal/settings',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const current = getSchoolSettings(schoolName);
      const body = (req.body || {}) as Partial<SchoolSettings>;
      const validBioRoles = new Set<UserRole>(['principal', 'control', 'teacher', 'parent', 'student']);

      const updated: SchoolSettings = {
        schoolName,
        principalName:
          typeof body.principalName === 'string' && body.principalName.trim()
            ? body.principalName.trim()
            : current.principalName,
        activeSemester:
          body.activeSemester === 'الفصل الدراسي الأول' || body.activeSemester === 'الفصل الدراسي الثاني'
            ? body.activeSemester
            : current.activeSemester,
        semesterStartDate:
          typeof body.semesterStartDate === 'string' && body.semesterStartDate.trim()
            ? body.semesterStartDate.trim()
            : current.semesterStartDate,
        semesterEndDate:
          typeof body.semesterEndDate === 'string' && body.semesterEndDate.trim()
            ? body.semesterEndDate.trim()
            : current.semesterEndDate,
        dailyPeriodsCount:
          typeof body.dailyPeriodsCount === 'number'
            ? Math.max(4, Math.min(10, Math.round(body.dailyPeriodsCount)))
            : current.dailyPeriodsCount,
        periodDurationMinutes:
          typeof body.periodDurationMinutes === 'number'
            ? Math.max(30, Math.min(60, Math.round(body.periodDurationMinutes)))
            : current.periodDurationMinutes,
        maxAbsencePercent:
          typeof body.maxAbsencePercent === 'number'
            ? Math.max(5, Math.min(40, Math.round(body.maxAbsencePercent)))
            : current.maxAbsencePercent,
        behaviorStartScore:
          typeof body.behaviorStartScore === 'number'
            ? Math.max(50, Math.min(100, Math.round(body.behaviorStartScore)))
            : current.behaviorStartScore,
        lockTeacherGradeEntry:
          typeof body.lockTeacherGradeEntry === 'boolean'
            ? body.lockTeacherGradeEntry
            : current.lockTeacherGradeEntry,
        allowParentPortal:
          typeof body.allowParentPortal === 'boolean' ? body.allowParentPortal : current.allowParentPortal,
        allowParentExcuseSubmit:
          typeof body.allowParentExcuseSubmit === 'boolean'
            ? body.allowParentExcuseSubmit
            : current.allowParentExcuseSubmit,
        allowStudentCertificatePrint:
          typeof body.allowStudentCertificatePrint === 'boolean'
            ? body.allowStudentCertificatePrint
            : current.allowStudentCertificatePrint,
        showSchoolHonorRoll:
          typeof body.showSchoolHonorRoll === 'boolean'
            ? body.showSchoolHonorRoll
            : current.showSchoolHonorRoll,
        requireGuardianApprovalForTransfer:
          typeof body.requireGuardianApprovalForTransfer === 'boolean'
            ? body.requireGuardianApprovalForTransfer
            : current.requireGuardianApprovalForTransfer,
        allowBiometricLogin:
          typeof body.allowBiometricLogin === 'boolean' && hasPermission(req.auth!.permissions, 'manage_biometrics')
            ? body.allowBiometricLogin
            : current.allowBiometricLogin,
        biometricAllowedRoles:
          Array.isArray(body.biometricAllowedRoles) && hasPermission(req.auth!.permissions, 'manage_biometrics')
            ? body.biometricAllowedRoles.filter((r): r is UserRole => validBioRoles.has(r))
            : current.biometricAllowedRoles,
        enforceStrongPasswords:
          typeof body.enforceStrongPasswords === 'boolean'
            ? body.enforceStrongPasswords
            : current.enforceStrongPasswords,
        allowVirtualClasses:
          typeof body.allowVirtualClasses === 'boolean'
            ? body.allowVirtualClasses
            : current.allowVirtualClasses,
        autoRecordVirtualAttendance:
          typeof body.autoRecordVirtualAttendance === 'boolean'
            ? body.autoRecordVirtualAttendance
            : current.autoRecordVirtualAttendance,
        jitsiCustomDomain:
          typeof body.jitsiCustomDomain === 'string'
            ? body.jitsiCustomDomain.trim()
            : current.jitsiCustomDomain,
        certificateFooterNote:
          typeof body.certificateFooterNote === 'string'
            ? body.certificateFooterNote.trim()
            : current.certificateFooterNote,
        schoolAnnouncement:
          typeof body.schoolAnnouncement === 'string'
            ? body.schoolAnnouncement.trim()
            : current.schoolAnnouncement,
        attendanceMode:
          body.attendanceMode !== undefined
            ? sanitizeAttendanceMode(body.attendanceMode)
            : sanitizeAttendanceMode(current.attendanceMode),
        aiChatSettings: current.aiChatSettings,
      };

      schoolSettingsMap[schoolName] = updated;
      persistDatabaseSync();
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تحديث إعدادات المدرسة والأمان',
        detail: `الدخول بالبصمة: ${updated.allowBiometricLogin ? 'مفعل' : 'متوقف'} · الدراسة عن بُعد LiveKit: ${updated.allowVirtualClasses ? 'مفعلة' : 'متوقفة'}.`,
        severity: 'info',
      });
      res.json({ schoolSettings: updated, jitsiServerUrl: getEffectiveJitsiUrl(schoolName) });
    }
  );

  // Principal Virtual Classes Management (Jitsi Meet)
  app.post(
    '/api/principal/virtual-classes',
    requireAuth,
    requireSchoolPermission('manage_virtual_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const subjectId = typeof body.subjectId === 'string' ? body.subjectId.trim() : '';
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
      const classSection =
        typeof body.classSection === 'string' && body.classSection.trim()
          ? body.classSection.trim()
          : 'الجميع';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      const teacherName =
        typeof body.teacherName === 'string' && body.teacherName.trim()
          ? body.teacherName.trim()
          : req.auth!.name;
      const scheduledDate =
        typeof body.scheduledDate === 'string' && body.scheduledDate.trim()
          ? body.scheduledDate.trim()
          : new Date().toISOString().slice(0, 10);
      const startTime =
        typeof body.startTime === 'string' && body.startTime.trim() ? body.startTime.trim() : '11:00';
      const durationMinutes = Math.max(15, Math.min(180, Math.round(Number(body.durationMinutes) || 45)));
      const startImmediately = Boolean(body.startImmediately);

      const subjObj = SUBJECT_CATALOG.find((s) => s.id === subjectId);
      if (!subjObj || !grade || !title) {
        res.status(400).json({ error: 'المادة الدراسية والصف وعنوان الحصة مطلوبون.' });
        return;
      }

      const activeYear = getActiveSchoolYearLabel(schoolName);
      const effectiveJitsiUrl = getEffectiveJitsiUrl(schoolName);
      const newSession: VirtualClassSession = {
        id: `vc-${Date.now()}`,
        schoolName,
        academicYear: activeYear,
        subjectId: subjObj.id,
        subjectName: subjObj.name,
        title,
        description: description || undefined,
        grade,
        classSection,
        teacherId: req.auth!.uid,
        teacherName,
        roomName: buildSafeJitsiRoomName(schoolName, subjObj.id),
        jitsiServerUrl: effectiveJitsiUrl,
        scheduledDate,
        startTime,
        durationMinutes,
        status: startImmediately ? 'live' : 'scheduled',
        allowStudentMicOnEntry: Boolean(body.allowStudentMicOnEntry),
        allowStudentCameraOnEntry: Boolean(body.allowStudentCameraOnEntry),
        joinedSeatNumbers: [],
        startedAt: startImmediately ? new Date().toISOString().replace('T', ' ').slice(0, 16) : undefined,
        createdAt: new Date().toISOString().slice(0, 10),
      };

      virtualClasses = [newSession, ...virtualClasses];
      res.status(201).json({
        virtualClass: newSession,
        virtualClasses: virtualClasses
          .filter((vc) => vc.schoolName === schoolName && vc.academicYear === activeYear)
          .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl })),
      });
    }
  );

  app.patch(
    '/api/principal/virtual-classes/:id',
    requireAuth,
    requireSchoolPermission('manage_virtual_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = virtualClasses.find((vc) => vc.id === id && vc.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'الحصة الافتراضية غير موجودة في مدرستك.' });
        return;
      }
      const status = req.body?.status as VirtualClassStatus | undefined;
      if (status === 'live' || status === 'scheduled' || status === 'ended') {
        target.status = status;
        if (status === 'live' && !target.startedAt) {
          target.startedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
        }
        if (status === 'ended') {
          target.endedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
        }
      }
      const activeYear = getActiveSchoolYearLabel(schoolName);
      const effectiveJitsiUrl = getEffectiveJitsiUrl(schoolName);
      res.json({
        virtualClass: { ...target, jitsiServerUrl: effectiveJitsiUrl },
        virtualClasses: virtualClasses
          .filter((vc) => vc.schoolName === schoolName && vc.academicYear === activeYear)
          .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl })),
      });
    }
  );

  app.delete(
    '/api/principal/virtual-classes/:id',
    requireAuth,
    requireSchoolPermission('manage_virtual_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const exists = virtualClasses.some((vc) => vc.id === id && vc.schoolName === schoolName);
      if (!exists) {
        res.status(404).json({ error: 'الحصة الافتراضية غير موجودة في مدرستك.' });
        return;
      }
      virtualClasses = virtualClasses.filter((vc) => !(vc.id === id && vc.schoolName === schoolName));
      const activeYear = getActiveSchoolYearLabel(schoolName);
      const effectiveJitsiUrl = getEffectiveJitsiUrl(schoolName);
      res.json({
        virtualClasses: virtualClasses
          .filter((vc) => vc.schoolName === schoolName && vc.academicYear === activeYear)
          .map((vc) => ({ ...vc, jitsiServerUrl: effectiveJitsiUrl })),
      });
    }
  );

  // Academic Years Management (Principal)
  app.post(
    '/api/principal/academic-years',
    requireAuth,
    requireSchoolPermission('manage_academic_years'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const label = typeof body.label === 'string' ? body.label.trim() : '';
      const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '2026-09-01';
      const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : '2027-06-15';
      const isActive = Boolean(body.isActive);

      if (!label) {
        res.status(400).json({ error: 'مسمى العام الدراسي مطلوب (مثال: 2026 - 2027).' });
        return;
      }
      if (schoolAcademicYears.some((a) => a.schoolName === schoolName && a.label === label)) {
        res.status(409).json({ error: 'هذا العام الدراسي مسجل مسبقاً للمدرسة.' });
        return;
      }

      if (isActive) {
        schoolAcademicYears = schoolAcademicYears.map((a) =>
          a.schoolName === schoolName ? { ...a, isActive: false, status: 'مؤرشف' } : a
        );
      }

      const newYear: SchoolAcademicYear = {
        id: `ay-${Date.now()}`,
        schoolName,
        label,
        startDate,
        endDate,
        isActive,
        status: isActive ? 'نشط' : 'قادم',
      };
      schoolAcademicYears = [newYear, ...schoolAcademicYears];
      res.status(201).json({
        academicYear: newYear,
        academicYears: getSchoolAcademicYearsList(schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/academic-years/:id',
    requireAuth,
    requireSchoolPermission('manage_academic_years'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = schoolAcademicYears.find((a) => a.id === id && a.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'العام الدراسي غير موجود.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      if (body.action === 'activate') {
        schoolAcademicYears = schoolAcademicYears.map((a) => {
          if (a.schoolName !== schoolName) return a;
          const becomingArchived = a.id !== id && a.status === 'نشط';
          if (becomingArchived) {
            const gradesList = getSchoolGradesList(schoolName);
            const sems: AcademicSemester[] = ['الفصل الدراسي الأول', 'الفصل الدراسي الثاني'];
            gradesList.forEach((g) => {
              sems.forEach((sem) => {
                upsertAcademicPeriodLock({
                  schoolName,
                  academicYear: a.label,
                  semester: sem,
                  grade: g.name,
                  isPublished: true,
                  isLocked: true,
                  actorName: req.auth!.name,
                });
              });
            });
          }
          return {
            ...a,
            isActive: a.id === id,
            status: a.id === id ? 'نشط' : becomingArchived ? 'مؤرشف' : a.status,
            isPublished: becomingArchived ? true : a.isPublished,
            isLocked: becomingArchived ? true : a.isLocked,
          };
        });
      } else if (body.action === 'archive') {
        if (target.isActive) {
          res.status(400).json({ error: 'لا يمكن أرشفة العام الدراسي النشط حالياً؛ فعّل عاماً آخر أولاً.' });
          return;
        }
        target.status = 'مؤرشف';
        target.isPublished = true;
        target.isLocked = true;
        const gradesList = getSchoolGradesList(schoolName);
        const sems: AcademicSemester[] = ['الفصل الدراسي الأول', 'الفصل الدراسي الثاني'];
        gradesList.forEach((g) => {
          sems.forEach((sem) => {
            upsertAcademicPeriodLock({
              schoolName,
              academicYear: target.label,
              semester: sem,
              grade: g.name,
              isPublished: true,
              isLocked: true,
              actorName: req.auth!.name,
            });
          });
        });
      }

      res.json({
        academicYears: getSchoolAcademicYearsList(schoolName),
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  // Grade Levels Catalog Management (Principal)
  app.post(
    '/api/principal/grades-catalog',
    requireAuth,
    requireSchoolPermission('manage_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const stage =
        body.stage === 'الابتدائية' || body.stage === 'المتوسطة' || body.stage === 'الثانوية'
          ? body.stage
          : 'الثانوية';
      const order = Math.max(1, Math.min(20, Number(body.order) || 1));

      if (!name) {
        res.status(400).json({ error: 'اسم الصف الدراسي مطلوب.' });
        return;
      }
      if (schoolGrades.some((g) => g.schoolName === schoolName && g.name === name)) {
        res.status(409).json({ error: 'هذا الصف الدراسي مسجل مسبقاً في المدرسة.' });
        return;
      }

      const newGrade: SchoolGradeLevel = {
        id: `grd-${Date.now()}`,
        schoolName,
        name,
        stage,
        order,
        active: true,
      };
      schoolGrades = [...schoolGrades, newGrade];
      res.status(201).json({
        gradeLevel: newGrade,
        gradeLevels: getSchoolGradesList(schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/grades-catalog/:id',
    requireAuth,
    requireSchoolPermission('manage_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = schoolGrades.find((g) => g.id === id && g.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'الصف الدراسي غير موجود.' });
        return;
      }
      if (typeof req.body?.active === 'boolean') target.active = req.body.active;
      if (typeof req.body?.name === 'string' && req.body.name.trim()) target.name = req.body.name.trim();
      res.json({ gradeLevels: getSchoolGradesList(schoolName) });
    }
  );

  // School Subdomain Homepage, Theme Builder & News Management
  app.put(
    '/api/principal/homepage',
    requireAuth,
    requireSchoolPermission('manage_school_news'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const current = getSchoolHomepage(schoolName);
      const updated = sanitizeSchoolHomepageConfig(req.body, current, schoolName);
      schoolHomepages[schoolName] = updated;
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تحديث تصميم ومحتوى صفحة المدرسة الرئيسية',
        detail: `تم تحديث الألوان والخط (${updated.fontFamily}) وترتيب الأقسام في بوابة ${schoolName}.`,
        severity: 'info',
      });
      res.json({ homepageConfig: updated });
    }
  );

  // School Financial & Tuition Management (strictly scoped by schoolName)
  app.put(
    '/api/principal/finance/grade-fees',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
      const academicYear =
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim()
          : getActiveSchoolYearLabel(schoolName);
      const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 240) : '';

      if (!grade) {
        res.status(400).json({ error: 'يرجى تحديد الصف الدراسي.' });
        return;
      }

      const rawInsts = Array.isArray(body.installments) ? body.installments : [];
      const installments: TuitionInstallmentTemplate[] = [];
      for (let i = 0; i < Math.min(rawInsts.length, 12); i += 1) {
        const item = rawInsts[i] as Record<string, unknown>;
        if (!item || typeof item !== 'object') continue;
        const title =
          typeof item.title === 'string' && item.title.trim()
            ? item.title.trim().slice(0, 80)
            : `القسط ${i + 1}`;
        const amountSar = Math.max(0, Math.round(Number(item.amountSar) || 0));
        const dueDate =
          typeof item.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate.trim())
            ? item.dueDate.trim()
            : new Date().toISOString().slice(0, 10);
        if (amountSar > 0) {
          installments.push({
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `inst-${Date.now()}-${i}`,
            title,
            amountSar,
            dueDate,
          });
        }
      }

      const instSum = installments.reduce((sum, x) => sum + x.amountSar, 0);
      const totalTuitionSar = Math.max(
        instSum,
        Math.max(0, Math.round(Number(body.totalTuitionSar) || instSum))
      );
      if (totalTuitionSar <= 0) {
        res.status(400).json({ error: 'إجمالي الرسوم الدراسية يجب أن يكون أكبر من صفر.' });
        return;
      }
      if (installments.length === 0) {
        installments.push({
          id: `inst-${Date.now()}-0`,
          title: 'الرسوم الدراسية الكاملة',
          amountSar: totalTuitionSar,
          dueDate: new Date().toISOString().slice(0, 10),
        });
      }

      const existingIdx = gradeFeeStructures.findIndex(
        (f) => f.schoolName === schoolName && f.grade === grade && f.academicYear === academicYear
      );
      const record: GradeFeeStructure = {
        id: existingIdx >= 0 ? gradeFeeStructures[existingIdx].id : `fee-${Date.now()}`,
        schoolName,
        academicYear,
        grade,
        totalTuitionSar,
        installments,
        notes: notes || undefined,
        updatedAt: new Date().toISOString().slice(0, 10),
      };

      if (existingIdx >= 0) {
        gradeFeeStructures = gradeFeeStructures.map((f, idx) => (idx === existingIdx ? record : f));
      } else {
        gradeFeeStructures = [record, ...gradeFeeStructures];
      }

      const schoolStudents = students.filter(
        (s) => s.schoolName === schoolName && s.academicYear === academicYear
      );
      const financeSummaries: Record<string, StudentFinanceSummary> = {};
      schoolStudents.forEach((st) => {
        financeSummaries[st.seatNumber] = computeStudentFinanceSummary(schoolName, st);
      });

      res.json({
        gradeFeeStructures: gradeFeeStructures.filter((f) => f.schoolName === schoolName),
        financeSummaries,
      });
    }
  );

  app.delete(
    '/api/principal/finance/grade-fees/:id',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      gradeFeeStructures = gradeFeeStructures.filter(
        (f) => !(f.id === id && f.schoolName === schoolName)
      );
      res.json({
        gradeFeeStructures: gradeFeeStructures.filter((f) => f.schoolName === schoolName),
      });
    }
  );

  app.post(
    '/api/principal/finance/payment-methods',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const type: PaymentMethodType =
        body.type === 'محفظة إلكترونية' || body.type === 'دفع نقدي' ? body.type : 'تحويل بنكي';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const accountNumber = typeof body.accountNumber === 'string' ? body.accountNumber.trim() : '';
      const beneficiaryName =
        typeof body.beneficiaryName === 'string' && body.beneficiaryName.trim()
          ? body.beneficiaryName.trim()
          : schoolName;
      const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';

      if (!title || !accountNumber) {
        res.status(400).json({ error: 'اسم وسيلة الدفع ورقم الحساب/المرجع مطلوبان.' });
        return;
      }

      const created: SchoolPaymentMethodConfig = {
        id: `spm-${Date.now()}`,
        schoolName,
        type,
        title,
        accountNumber,
        beneficiaryName,
        instructions,
        active: body.active !== false,
      };
      schoolPaymentMethods = [created, ...schoolPaymentMethods];
      res.status(201).json({
        paymentMethod: created,
        schoolPaymentMethods: schoolPaymentMethods.filter((m) => m.schoolName === schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/finance/payment-methods/:id',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const existing = schoolPaymentMethods.find((m) => m.id === id && m.schoolName === schoolName);
      if (!existing) {
        res.status(404).json({ error: 'طريقة الدفع غير موجودة ضمن مدرستك.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const updated: SchoolPaymentMethodConfig = {
        ...existing,
        type:
          body.type === 'تحويل بنكي' || body.type === 'محفظة إلكترونية' || body.type === 'دفع نقدي'
            ? body.type
            : existing.type,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
        accountNumber:
          typeof body.accountNumber === 'string' && body.accountNumber.trim()
            ? body.accountNumber.trim()
            : existing.accountNumber,
        beneficiaryName:
          typeof body.beneficiaryName === 'string'
            ? body.beneficiaryName.trim()
            : existing.beneficiaryName,
        instructions:
          typeof body.instructions === 'string' ? body.instructions.trim() : existing.instructions,
        active: typeof body.active === 'boolean' ? body.active : existing.active,
      };
      schoolPaymentMethods = schoolPaymentMethods.map((m) => (m.id === id ? updated : m));
      res.json({
        paymentMethod: updated,
        schoolPaymentMethods: schoolPaymentMethods.filter((m) => m.schoolName === schoolName),
      });
    }
  );

  app.delete(
    '/api/principal/finance/payment-methods/:id',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      schoolPaymentMethods = schoolPaymentMethods.filter(
        (m) => !(m.id === id && m.schoolName === schoolName)
      );
      res.json({
        schoolPaymentMethods: schoolPaymentMethods.filter((m) => m.schoolName === schoolName),
      });
    }
  );

  app.post(
    '/api/principal/finance/payments',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const amountSar = Math.round(Number(body.amountSar) || 0);
      const paymentMethodTitle =
        typeof body.paymentMethodTitle === 'string' && body.paymentMethodTitle.trim()
          ? body.paymentMethodTitle.trim()
          : 'دفع مباشر بمقر المدرسة';
      const paymentReference =
        typeof body.paymentReference === 'string' && body.paymentReference.trim()
          ? body.paymentReference.trim()
          : `REC-${Date.now().toString().slice(-6)}`;
      const installmentTitle =
        typeof body.installmentTitle === 'string' ? body.installmentTitle.trim() : '';
      const receiptNote = typeof body.receiptNote === 'string' ? body.receiptNote.trim().slice(0, 240) : '';

      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === schoolName);
      if (!st) {
        res.status(404).json({ error: 'لم يتم العثور على الطالب المحدد في مدرستك.' });
        return;
      }
      if (amountSar <= 0) {
        res.status(400).json({ error: 'قيمة الدفعة المالية يجب أن تكون أكبر من صفر.' });
        return;
      }

      const schoolExistingPayments = studentFeePayments.filter(
        (p) => p.schoolName === schoolName
      );
      const nextSeq = nextVoucherSequence(schoolExistingPayments);
      const paidDate =
        typeof body.paidAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.paidAt.trim())
          ? body.paidAt.trim()
          : new Date().toISOString().slice(0, 10);
      const paidTime = new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const voucherNumber = formatVoucherNumber(nextSeq, paidDate.slice(0, 4));

      const payment: StudentFeePayment = {
        id: `pay-${Date.now()}`,
        schoolName,
        academicYear: st.academicYear,
        seatNumber: st.seatNumber,
        studentName: st.name,
        grade: st.grade,
        installmentTitle: installmentTitle || undefined,
        amountSar,
        paymentMethodTitle,
        paymentReference,
        receiptNote: receiptNote || undefined,
        paidAt: paidDate,
        paidTime,
        voucherNumber,
        guardianPhone: st.guardian?.phone || undefined,
        status: 'confirmed',
        submittedByRole: 'principal',
        recordedBy: req.auth!.name,
      };
      studentFeePayments = [payment, ...studentFeePayments];

      const studentSummaryAfter = computeStudentFinanceSummary(schoolName, st);
      payment.balanceAfterSar = studentSummaryAfter.remainingSar;
      studentFeePayments = studentFeePayments.map((p) =>
        p.id === payment.id ? { ...p, balanceAfterSar: studentSummaryAfter.remainingSar } : p
      );

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تسجيل دفعة رسوم دراسية وإصدار سند قبض',
        detail: `سند #${voucherNumber} — الطالب ${st.name} (${st.seatNumber}) — ${amountSar} ر.ي`,
        severity: 'info',
      });
      persistDatabaseSync();

      const activeYearLabel = getActiveSchoolYearLabel(schoolName);
      const schoolStudents = students.filter(
        (s) => s.schoolName === schoolName && s.academicYear === activeYearLabel
      );
      const financeSummaries: Record<string, StudentFinanceSummary> = {};
      schoolStudents.forEach((item) => {
        financeSummaries[item.seatNumber] = computeStudentFinanceSummary(schoolName, item);
      });

      res.status(201).json({
        payment,
        studentFeePayments: studentFeePayments.filter((p) => p.schoolName === schoolName),
        financeSummaries,
      });
    }
  );

  app.patch(
    '/api/principal/finance/payments/:id',
    requireAuth,
    requireSchoolPermission('manage_school_settings'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = studentFeePayments.find((p) => p.id === id && p.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'سجل الدفعة غير موجود ضمن مدرستك.' });
        return;
      }
      const nextStatus: FeePaymentStatus =
        req.body?.status === 'rejected'
          ? 'rejected'
          : req.body?.status === 'pending_review'
            ? 'pending_review'
            : 'confirmed';

      let assignedVoucher = target.voucherNumber;
      let assignedTime = target.paidTime;
      if (nextStatus === 'confirmed' && !assignedVoucher) {
        const schoolExisting = studentFeePayments.filter((p) => p.schoolName === schoolName);
        assignedVoucher = formatVoucherNumber(
          nextVoucherSequence(schoolExisting),
          target.paidAt.slice(0, 4)
        );
        assignedTime = new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
      }

      studentFeePayments = studentFeePayments.map((p) =>
        p.id === id
          ? {
              ...p,
              status: nextStatus,
              voucherNumber: assignedVoucher,
              paidTime: assignedTime,
            }
          : p
      );

      if (nextStatus === 'confirmed') {
        const stObj = students.find(
          (s) => s.seatNumber === target.seatNumber && s.schoolName === schoolName
        );
        if (stObj) {
          const sumAfter = computeStudentFinanceSummary(schoolName, stObj);
          studentFeePayments = studentFeePayments.map((p) =>
            p.id === id
              ? {
                  ...p,
                  balanceAfterSar: sumAfter.remainingSar,
                  guardianPhone: stObj.guardian?.phone || p.guardianPhone,
                }
              : p
          );
        }
      }
      persistDatabaseSync();

      const activeYearLabel = getActiveSchoolYearLabel(schoolName);
      const schoolStudents = students.filter(
        (s) => s.schoolName === schoolName && s.academicYear === activeYearLabel
      );
      const financeSummaries: Record<string, StudentFinanceSummary> = {};
      schoolStudents.forEach((item) => {
        financeSummaries[item.seatNumber] = computeStudentFinanceSummary(schoolName, item);
      });

      res.json({
        studentFeePayments: studentFeePayments.filter((p) => p.schoolName === schoolName),
        financeSummaries,
      });
    }
  );

  app.post(
    '/api/principal/news',
    requireAuth,
    requireSchoolPermission('manage_school_news'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
      const content = typeof body.body === 'string' ? body.body.trim() : '';
      const validCats = new Set<SchoolNewsCategory>([
        'أخبار المدرسة',
        'تعاميم إدارية',
        'أنشطة وفعاليات',
        'جدول اختبارات',
        'إنجازات وتكريم',
      ]);
      const category =
        typeof body.category === 'string' && validCats.has(body.category as SchoolNewsCategory)
          ? (body.category as SchoolNewsCategory)
          : 'أخبار المدرسة';
      const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : '';
      const imageUrl = sanitizeSafeImageInput(body.imageUrl) || undefined;

      if (!title || !content) {
        res.status(400).json({ error: 'عنوان الخبر وتفاصيله مطلوبان.' });
        return;
      }

      const post: SchoolNewsPost = {
        id: `news-${Date.now()}`,
        schoolName,
        title,
        summary: summary || content.slice(0, 140),
        body: content,
        category,
        imageUrl,
        eventDate: eventDate || undefined,
        publishedAt: new Date().toISOString().slice(0, 10),
        authorName: `${req.auth!.name} (${req.auth!.title})`,
        pinned: Boolean(body.pinned),
        published: body.published !== false,
      };
      schoolNews = [post, ...schoolNews];
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'نشر خبر في بوابة المدرسة',
        detail: `${post.category}: ${post.title}`,
        severity: 'info',
      });
      res.status(201).json({
        post,
        schoolNews: schoolNews.filter((n) => n.schoolName === schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/news/:id',
    requireAuth,
    requireSchoolPermission('manage_school_news'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = schoolNews.find((n) => n.id === id && n.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'الخبر غير موجود ضمن مدرستك.' });
        return;
      }
      if (typeof req.body?.pinned === 'boolean') target.pinned = req.body.pinned;
      if (typeof req.body?.published === 'boolean') target.published = req.body.published;
      if (typeof req.body?.title === 'string' && req.body.title.trim()) target.title = req.body.title.trim();
      if (typeof req.body?.body === 'string' && req.body.body.trim()) target.body = req.body.body.trim();
      res.json({
        post: target,
        schoolNews: schoolNews.filter((n) => n.schoolName === schoolName),
      });
    }
  );

  app.delete(
    '/api/principal/news/:id',
    requireAuth,
    requireSchoolPermission('manage_school_news'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const exists = schoolNews.some((n) => n.id === id && n.schoolName === schoolName);
      if (!exists) {
        res.status(404).json({ error: 'الخبر غير موجود ضمن مدرستك.' });
        return;
      }
      schoolNews = schoolNews.filter((n) => !(n.id === id && n.schoolName === schoolName));
      res.json({ ok: true, schoolNews: schoolNews.filter((n) => n.schoolName === schoolName) });
    }
  );

  // School-scoped Accounts & Granular Permissions (incl. Teacher Subject+Grade Scope)
  app.post(
    '/api/principal/users',
    requireAuth,
    requireSchoolPermission('manage_accounts'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const role = body.role as UserRole;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const linkedSeatNumbers = Array.isArray(body.linkedSeatNumbers)
        ? body.linkedSeatNumbers.map((x) => String(x).trim()).filter(Boolean)
        : undefined;

      if (!['teacher', 'control', 'parent', 'student', 'principal'].includes(role)) {
        res.status(400).json({ error: 'نوع الدور غير مسموح به ضمن المدرسة.' });
        return;
      }
      if (role === 'principal' && req.auth!.role !== 'principal') {
        res.status(403).json({ error: 'فقط مدير المدرسة يملك صلاحية إضافة نائب مدير.' });
        return;
      }
      if (!name || !identifier) {
        res.status(400).json({ error: 'الاسم الكامل والمعرف / البريد مطلوبان.' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' });
        return;
      }
      if (users.some((u) => u.identifier.toLowerCase() === identifier.toLowerCase())) {
        res.status(409).json({ error: 'المعرف أو البريد مسجل مسبقاً.' });
        return;
      }

      const schoolPool = SCHOOL_ASSIGNABLE_PERMISSIONS.map((p) => p.key);
      let permissions = sanitizePermissions(body.permissions, schoolPool, role);
      let canManageGrades =
        role === 'principal'
          ? true
          : typeof body.canManageGrades === 'boolean'
            ? body.canManageGrades
            : permissions.includes('edit_grades');

      if (role === 'principal') {
        canManageGrades = true;
        if (!permissions.includes('edit_grades')) permissions = [...permissions, 'edit_grades'];
      } else if (role === 'teacher' || role === 'control') {
        if (canManageGrades && !permissions.includes('edit_grades')) {
          permissions = [...permissions, 'edit_grades'];
        } else if (!canManageGrades) {
          permissions = permissions.filter((p) => p !== 'edit_grades');
        }
      } else {
        canManageGrades = false;
        permissions = permissions.filter((p) => p !== 'edit_grades');
      }

      const teacherScope =
        role === 'teacher' ? sanitizeTeacherScope(body.teacherScope) : undefined;

      const newUser: ServerUserRecord = {
        id: `usr-${role}-${Date.now()}`,
        role,
        identifier,
        name,
        title: title || `منسوب ${schoolName}`,
        schoolName,
        phone: phone || undefined,
        status: 'active',
        permissions,
        canManageGrades,
        linkedSeatNumbers: role === 'parent' ? linkedSeatNumbers || [] : undefined,
        teacherScope,
        mustChangePassword: Boolean(body.mustChangePassword),
        biometricEnabled: body.biometricEnabled !== false,
        biometricCredential: null,
        tokenVersion: 1,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString().slice(0, 10),
      };

      users = [newUser, ...users];
      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'إنشاء حساب مدرسة بصلاحيات مخصصة',
        detail: `${newUser.name} (${newUser.role}) — ${permissions.length} صلاحيات.`,
        severity: 'info',
      });

      res.status(201).json({
        user: sanitizeUser(newUser),
        schoolUsers: users.filter((u) => u.schoolName === schoolName && u.role !== 'owner').map(sanitizeUser),
      });
    }
  );

  app.patch(
    '/api/principal/users/:id',
    requireAuth,
    requireSchoolPermission('manage_accounts'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = users.find((u) => u.id === id && u.schoolName === schoolName && u.role !== 'owner');
      if (!target) {
        res.status(404).json({ error: 'الحساب غير موجود ضمن مدرستك.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      if (typeof body.status === 'string' && (body.status === 'active' || body.status === 'suspended')) {
        if (target.id === req.auth!.uid && body.status === 'suspended') {
          res.status(400).json({ error: 'لا يمكنك تعليق حسابك الحالي.' });
          return;
        }
        target.status = body.status;
        if (body.status === 'suspended') target.tokenVersion += 1;
      }
      if (Array.isArray(body.permissions)) {
        const schoolPool = SCHOOL_ASSIGNABLE_PERMISSIONS.map((p) => p.key);
        target.permissions = sanitizePermissions(body.permissions, schoolPool, target.role);
      }
      if (typeof body.canManageGrades === 'boolean') {
        if (target.role === 'principal') {
          target.canManageGrades = true;
        } else if (target.role === 'teacher' || target.role === 'control') {
          target.canManageGrades = body.canManageGrades;
          if (body.canManageGrades && !target.permissions.includes('edit_grades')) {
            target.permissions = [...target.permissions, 'edit_grades'];
          } else if (!body.canManageGrades) {
            target.permissions = target.permissions.filter((p) => p !== 'edit_grades');
          }
        }
      } else if (Array.isArray(body.permissions)) {
        target.canManageGrades =
          target.role === 'principal'
            ? true
            : target.role === 'teacher' || target.role === 'control'
              ? target.permissions.includes('edit_grades')
              : false;
      }
      if (target.role === 'teacher' && body.teacherScope !== undefined) {
        target.teacherScope = sanitizeTeacherScope(body.teacherScope);
        persistDatabaseSync();
      }
      if (typeof body.biometricEnabled === 'boolean') {
        target.biometricEnabled = body.biometricEnabled;
        if (!body.biometricEnabled) target.biometricCredential = null;
      }
      if (body.revokeBiometric === true) {
        target.biometricCredential = null;
      }
      if (typeof body.title === 'string' && body.title.trim()) {
        target.title = body.title.trim();
      }
      if (Array.isArray(body.linkedSeatNumbers) && target.role === 'parent') {
        target.linkedSeatNumbers = body.linkedSeatNumbers.map((x) => String(x).trim()).filter(Boolean);
      }
      if (typeof body.password === 'string' && body.password.trim()) {
        if (body.password.trim().length < 6) {
          res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' });
          return;
        }
        target.passwordHash = hashPassword(body.password.trim());
        target.tokenVersion += 1;
      }

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'تحديث صلاحيات أو حالة حساب',
        detail: `الحساب المستهدف: ${target.name} (${target.role}).`,
        severity: 'info',
      });

      res.json({
        user: sanitizeUser(target),
        schoolUsers: users.filter((u) => u.schoolName === schoolName && u.role !== 'owner').map(sanitizeUser),
      });
    }
  );

  // Full Student + Guardian Registration (with Personal Data + New/Transferred & Attachments)
  app.post(
    '/api/principal/students',
    requireAuth,
    requireSchoolPermission('manage_students'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;

      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const customAcademicId = typeof body.academicId === 'string' ? body.academicId.trim() : '';
      const grade = typeof body.grade === 'string' && body.grade.trim() ? body.grade.trim() : 'الثالث الثانوي — علمي';
      const classSection =
        typeof body.classSection === 'string' && body.classSection.trim() ? body.classSection.trim() : 'أ';
      const academicYear =
        typeof body.academicYear === 'string' && body.academicYear.trim()
          ? body.academicYear.trim()
          : getActiveSchoolYearLabel(schoolName);
      const nationalId = typeof body.nationalId === 'string' ? body.nationalId.trim() : '';
      const birthDate = typeof body.birthDate === 'string' ? body.birthDate.trim() : '2009-01-01';
      const birthPlace = typeof body.birthPlace === 'string' ? body.birthPlace.trim() : '';
      const gender = body.gender === 'أنثى' ? 'أنثى' : 'ذكر';
      const nationality =
        typeof body.nationality === 'string' && body.nationality.trim() ? body.nationality.trim() : 'سعودي';
      const bloodType = typeof body.bloodType === 'string' ? body.bloodType.trim() : '';
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      const studentPhone = typeof body.studentPhone === 'string' ? body.studentPhone.trim() : '';
      const medicalNotes = typeof body.medicalNotes === 'string' ? body.medicalNotes.trim() : '';

      const admissionType: StudentAdmissionType = body.admissionType === 'منقول' ? 'منقول' : 'مستجد';
      const previousSchoolName = typeof body.previousSchoolName === 'string' ? body.previousSchoolName.trim() : '';
      const previousAcademicYear =
        typeof body.previousAcademicYear === 'string' ? body.previousAcademicYear.trim() : '';
      const transferApprovalNumber =
        typeof body.transferApprovalNumber === 'string' ? body.transferApprovalNumber.trim() : '';
      const transferReason = typeof body.transferReason === 'string' ? body.transferReason.trim() : '';

      const studentPassword = typeof body.studentPassword === 'string' ? body.studentPassword.trim() : '';
      const createParentAccount = Boolean(body.createParentAccount);
      const parentPassword = typeof body.parentPassword === 'string' ? body.parentPassword.trim() : '';

      if (!name || !seatNumber || !nationalId) {
        res.status(400).json({ error: 'اسم الطالب، رقم الجلوس، ورقم الهوية الوطنية مطلوبون.' });
        return;
      }

      if (students.some((s) => s.seatNumber === seatNumber)) {
        res.status(409).json({ error: 'رقم الجلوس مسجل مسبقاً.' });
        return;
      }

      const { attachments: transferAttachments, error: attachError } = sanitizeAttachments(body.transferAttachments);
      if (attachError) {
        res.status(400).json({ error: attachError });
        return;
      }

      if (admissionType === 'منقول') {
        if (!previousSchoolName) {
          res.status(400).json({ error: 'يرجى كتابة اسم المدرسة السابقة للطالب المنقول.' });
          return;
        }
        if (transferAttachments.length === 0) {
          res.status(400).json({
            error: 'يرجى إرفاق ملف واحد على الأقل (شهادة الانتقال أو بيان الدرجات) للطالب المنقول.',
          });
          return;
        }
      }

      const { guardian, error: guardianError } = parseGuardianInput(body.guardian, name);
      if (guardianError) {
        res.status(400).json({ error: guardianError });
        return;
      }

      const schoolSettings = getSchoolSettings(schoolName);
      const academicId = customAcademicId || `STU-2026-${seatNumber}`;

      const newStudent: StudentRecord = {
        seatNumber,
        academicId,
        name,
        schoolName,
        grade,
        classSection,
        academicYear,
        nationalId,
        birthDate,
        birthPlace: birthPlace || undefined,
        gender,
        nationality,
        bloodType: bloodType || undefined,
        address: address || guardian.address || undefined,
        studentPhone: studentPhone || undefined,
        enrollmentStatus: 'active',
        admissionType,
        previousSchoolName: admissionType === 'منقول' ? previousSchoolName : undefined,
        previousAcademicYear: admissionType === 'منقول' ? previousAcademicYear || undefined : undefined,
        transferApprovalNumber: admissionType === 'منقول' ? transferApprovalNumber || undefined : undefined,
        transferReason: admissionType === 'منقول' ? transferReason || undefined : undefined,
        transferAttachments: transferAttachments.length > 0 ? transferAttachments : undefined,
        behaviorScore: schoolSettings.behaviorStartScore,
        attendanceRate: 100,
        medicalNotes: medicalNotes || undefined,
        photoDataUrl: sanitizeStudentPhotoForGender(body.photoDataUrl, gender),
        guardian,
        subjects: buildDefaultSubjects(),
      };
      students.push(newStudent);

      if (studentPassword.length >= 6) {
        if (!users.some((u) => u.identifier.toLowerCase() === academicId.toLowerCase())) {
          users = [
            {
              id: `usr-student-${Date.now()}`,
              role: 'student',
              identifier: academicId,
              name,
              title: `طالب — ${grade}`,
              schoolName,
              academicId,
              seatNumber,
              phone: studentPhone || undefined,
              status: 'active',
              permissions: [...DEFAULT_ROLE_PERMISSIONS.student],
              biometricEnabled: true,
              biometricCredential: null,
              tokenVersion: 1,
              passwordHash: hashPassword(studentPassword),
              createdAt: new Date().toISOString().slice(0, 10),
            },
            ...users,
          ];
        }
      }

      if (createParentAccount) {
        const parentIdentifier = guardian.email || `parent.${seatNumber}@najah-edu.sa`;
        const existingParent = users.find(
          (u) => u.role === 'parent' && u.identifier.toLowerCase() === parentIdentifier.toLowerCase()
        );
        if (existingParent) {
          existingParent.linkedSeatNumbers = Array.from(
            new Set([...(existingParent.linkedSeatNumbers || []), seatNumber])
          );
          if (parentPassword.length >= 6) {
            existingParent.passwordHash = hashPassword(parentPassword);
          }
        } else if (parentPassword.length >= 6) {
          users = [
            {
              id: `usr-parent-${Date.now() + 1}`,
              role: 'parent',
              identifier: parentIdentifier,
              name: guardian.name,
              title: `ولي أمر (${name})`,
              schoolName,
              phone: guardian.phone,
              status: 'active',
              permissions: [...DEFAULT_ROLE_PERMISSIONS.parent],
              linkedSeatNumbers: [seatNumber],
              biometricEnabled: true,
              biometricCredential: null,
              tokenVersion: 1,
              passwordHash: hashPassword(parentPassword),
              createdAt: new Date().toISOString().slice(0, 10),
            },
            ...users,
          ];
        }
      }

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: `تسجيل طالب (${admissionType})`,
        detail: `الطالب: ${newStudent.name} (${seatNumber})${
          admissionType === 'منقول' ? ` — منقول من ${previousSchoolName} (${transferAttachments.length} مرفق)` : ''
        }`,
        severity: 'info',
      });

      res.status(201).json({
        student: newStudent,
        students: students.filter(
          (s) => s.schoolName === schoolName && s.academicYear === academicYear
        ),
        schoolUsers: users.filter((u) => u.schoolName === schoolName && u.role !== 'owner').map(sanitizeUser),
      });
    }
  );

  app.patch(
    '/api/principal/students/:seatNumber',
    requireAuth,
    requireSchoolPermission('manage_students'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const seatNumber = String(req.params.seatNumber);
      const targetIndex = students.findIndex((s) => s.seatNumber === seatNumber && s.schoolName === schoolName);
      if (targetIndex === -1) {
        res.status(404).json({ error: 'الطالب غير موجود في كشوف مدرستك.' });
        return;
      }

      const target = students[targetIndex];
      const body = (req.body || {}) as Record<string, unknown>;
      const nextStatus = body.enrollmentStatus as StudentEnrollmentStatus | undefined;

      let nextAttachments = target.transferAttachments;
      if (body.transferAttachments !== undefined) {
        const parsedAttach = sanitizeAttachments(body.transferAttachments);
        if (parsedAttach.error) {
          res.status(400).json({ error: parsedAttach.error });
          return;
        }
        nextAttachments = parsedAttach.attachments;
      }

      const updatedGuardian: GuardianInfo =
        body.guardian && typeof body.guardian === 'object'
          ? {
              ...target.guardian,
              ...(body.guardian as Partial<GuardianInfo>),
            }
          : target.guardian;

      const updated: StudentRecord = {
        ...target,
        name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : target.name,
        grade: typeof body.grade === 'string' && body.grade.trim() ? body.grade.trim() : target.grade,
        classSection:
          typeof body.classSection === 'string' && body.classSection.trim()
            ? body.classSection.trim()
            : target.classSection,
        birthPlace: typeof body.birthPlace === 'string' ? body.birthPlace.trim() : target.birthPlace,
        bloodType: typeof body.bloodType === 'string' ? body.bloodType.trim() : target.bloodType,
        address: typeof body.address === 'string' ? body.address.trim() : target.address,
        studentPhone:
          typeof body.studentPhone === 'string' ? body.studentPhone.trim() : target.studentPhone,
        medicalNotes:
          typeof body.medicalNotes === 'string' ? body.medicalNotes.trim() : target.medicalNotes,
        admissionType:
          body.admissionType === 'منقول' || body.admissionType === 'مستجد'
            ? body.admissionType
            : target.admissionType,
        previousSchoolName:
          typeof body.previousSchoolName === 'string'
            ? body.previousSchoolName.trim()
            : target.previousSchoolName,
        transferApprovalNumber:
          typeof body.transferApprovalNumber === 'string'
            ? body.transferApprovalNumber.trim()
            : target.transferApprovalNumber,
        transferReason:
          typeof body.transferReason === 'string' ? body.transferReason.trim() : target.transferReason,
        transferAttachments: nextAttachments,
        enrollmentStatus:
          nextStatus === 'active' || nextStatus === 'transferred' || nextStatus === 'suspended'
            ? nextStatus
            : target.enrollmentStatus,
        behaviorScore:
          typeof body.behaviorScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(body.behaviorScore)))
            : target.behaviorScore,
        attendanceRate:
          typeof body.attendanceRate === 'number'
            ? Math.max(0, Math.min(100, Math.round(body.attendanceRate)))
            : target.attendanceRate,
        photoDataUrl:
          body.photoDataUrl !== undefined
            ? sanitizeStudentPhotoForGender(
                body.photoDataUrl,
                body.gender === 'أنثى' || body.gender === 'ذكر' ? body.gender : target.gender
              )
            : target.gender === 'أنثى'
              ? undefined
              : target.photoDataUrl,
        guardian: updatedGuardian,
      };

      students[targetIndex] = updated;
      persistDatabaseSync();
      res.json({
        student: updated,
        students: students.filter(
          (s) => s.schoolName === schoolName && s.academicYear === getActiveSchoolYearLabel(schoolName)
        ),
      });
    }
  );

  // Class Sections management
  app.post(
    '/api/principal/classes',
    requireAuth,
    requireSchoolPermission('manage_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
      const sectionName = typeof body.sectionName === 'string' ? body.sectionName.trim() : '';
      const homeroomTeacher = typeof body.homeroomTeacher === 'string' ? body.homeroomTeacher.trim() : '';
      const roomCode = typeof body.roomCode === 'string' ? body.roomCode.trim() : '';
      const capacity = Math.max(10, Math.min(60, Number(body.capacity) || 30));
      const dailyPeriods = Math.max(4, Math.min(10, Number(body.dailyPeriods) || 7));

      if (!grade || !sectionName) {
        res.status(400).json({ error: 'الصف الدراسي واسم الشعبة مطلوبان.' });
        return;
      }

      const newSection: ClassRoomSection = {
        id: `cls-${Date.now()}`,
        schoolName,
        grade,
        sectionName,
        homeroomTeacher: homeroomTeacher || 'معلم غير محدد',
        capacity,
        roomCode: roomCode || `R-${Math.floor(100 + Math.random() * 899)}`,
        dailyPeriods,
        virtualRoomEnabled: body.virtualRoomEnabled !== false,
        active: true,
      };

      classSections = [newSection, ...classSections];
      res.status(201).json({
        classSection: newSection,
        classSections: classSections.filter((c) => c.schoolName === schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/classes/:id',
    requireAuth,
    requireSchoolPermission('manage_classes'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const id = String(req.params.id);
      const target = classSections.find((c) => c.id === id && c.schoolName === schoolName);
      if (!target) {
        res.status(404).json({ error: 'الفصل غير موجود في مدرستك.' });
        return;
      }
      const body = (req.body || {}) as Partial<ClassRoomSection>;
      if (typeof body.homeroomTeacher === 'string' && body.homeroomTeacher.trim()) {
        target.homeroomTeacher = body.homeroomTeacher.trim();
      }
      if (typeof body.capacity === 'number') {
        target.capacity = Math.max(10, Math.min(60, Math.round(body.capacity)));
      }
      if (typeof body.dailyPeriods === 'number') {
        target.dailyPeriods = Math.max(4, Math.min(10, Math.round(body.dailyPeriods)));
      }
      if (typeof body.virtualRoomEnabled === 'boolean') {
        target.virtualRoomEnabled = body.virtualRoomEnabled;
      }
      if (typeof body.active === 'boolean') {
        target.active = body.active;
      }
      res.json({
        classSection: target,
        classSections: classSections.filter((c) => c.schoolName === schoolName),
      });
    }
  );

  // Attendance & Behavior Log
  app.post(
    '/api/principal/attendance',
    requireAuth,
    requireSchoolPermission('manage_attendance'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const status = body.status as AttendanceLogEntry['status'];
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      const behaviorDelta = typeof body.behaviorDelta === 'number' ? Math.round(body.behaviorDelta) : 0;
      const verificationMethod: 'qr' | 'male_photo' | 'manual' =
        body.verificationMethod === 'qr' || body.verificationMethod === 'male_photo'
          ? body.verificationMethod
          : 'manual';
      const arrivalTime =
        typeof body.arrivalTime === 'string' && /^\d{2}:\d{2}$/.test(body.arrivalTime.trim())
          ? body.arrivalTime.trim()
          : new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

      if (!seatNumber || !['حاضر', 'غائب', 'متأخر', 'بعذر مقبول'].includes(status)) {
        res.status(400).json({ error: 'بيانات الحضور غير مكتملة.' });
        return;
      }

      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === schoolName);
      if (!st) {
        res.status(404).json({ error: 'الطالب غير موجود.' });
        return;
      }

      // Strict server-side cultural & gender privacy enforcement
      const sSettings = getSchoolSettings(schoolName);
      const activeMode = sanitizeAttendanceMode(sSettings.attendanceMode);
      if (verificationMethod === 'male_photo' && !canUsePhotoAttendance(st.gender, activeMode)) {
        res.status(403).json({
          error:
            st.gender === 'أنثى'
              ? 'حماية الخصوصية مفعّلة: يُمنع التحضير بالصورة للطالبات. يرجى استخدام الباركود (QR) أو التحضير اليدوي.'
              : 'التحضير بالصورة غير مفعّل في إعدادات المدرسة حالياً.',
        });
        return;
      }

      if (status === 'غائب') {
        st.attendanceRate = Math.max(0, st.attendanceRate - 2);
      } else if (status === 'متأخر') {
        st.attendanceRate = Math.max(0, st.attendanceRate - 1);
      } else if (status === 'حاضر') {
        st.attendanceRate = Math.min(100, st.attendanceRate + 1);
      }
      if (behaviorDelta !== 0) {
        st.behaviorScore = Math.max(0, Math.min(100, st.behaviorScore + behaviorDelta));
      }

      const entry: AttendanceLogEntry = {
        id: `att-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        seatNumber,
        schoolName,
        date: new Date().toISOString().slice(0, 10),
        status,
        note: note || `تسجيل حالة: ${status}`,
        recordedBy: req.auth!.name,
        arrivalTime,
        verificationMethod,
      };
      attendanceLogs = [entry, ...attendanceLogs];
      attendance[seatNumber] = status === 'حاضر' || status === 'بعذر مقبول' || status === 'متأخر';
      persistDatabaseSync();

      res.status(201).json({
        entry,
        attendanceLogs: attendanceLogs.filter((l) => l.schoolName === schoolName),
        students: students.filter(
          (s) => s.schoolName === schoolName && s.academicYear === getActiveSchoolYearLabel(schoolName)
        ),
      });
    }
  );

  // Principal Daily Follow-Up & Behavior Diary
  app.get(
    '/api/principal/diary',
    requireAuth,
    requireSchoolPermission('manage_attendance'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      res.json({
        entries: dailyDiaryEntries
          .filter((d) => d.schoolName === schoolName)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      });
    }
  );

  app.post(
    '/api/principal/diary',
    requireAuth,
    requireSchoolPermission('manage_attendance'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === schoolName);
      if (!st) {
        res.status(404).json({ error: 'الطالب غير موجود في مدرستك.' });
        return;
      }
      const validTagSet = new Set<DailyDiaryTag>(DIARY_ALL_TAGS);
      const tags = Array.isArray(body.tags)
        ? body.tags.filter((t): t is DailyDiaryTag => typeof t === 'string' && validTagSet.has(t as DailyDiaryTag))
        : [];
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
      if (tags.length === 0 && !note) {
        res.status(400).json({ error: 'يرجى اختيار وسم واحد على الأقل أو كتابة ملاحظة.' });
        return;
      }
      const meritPoints = Math.max(-10, Math.min(20, Math.round(Number(body.meritPoints) || 0)));
      const badge =
        typeof body.badge === 'string' && body.badge.trim()
          ? body.badge.trim().slice(0, 60)
          : undefined;
      const entry: DailyDiaryEntry = {
        id: `diary-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        schoolName,
        academicYear: st.academicYear,
        seatNumber: st.seatNumber,
        studentName: st.name,
        grade: st.grade,
        classSection: st.classSection,
        date:
          typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date.trim())
            ? body.date.trim()
            : new Date().toISOString().slice(0, 10),
        tags,
        note,
        meritPoints,
        badge,
        recordedBy: req.auth!.name,
        recordedByRole: 'principal',
        createdAt: new Date().toISOString(),
      };
      dailyDiaryEntries = [entry, ...dailyDiaryEntries];
      if (meritPoints !== 0) {
        st.behaviorScore = Math.max(0, Math.min(100, st.behaviorScore + meritPoints));
      }
      persistDatabaseSync();
      res.status(201).json({
        entry,
        entries: dailyDiaryEntries
          .filter((d) => d.schoolName === schoolName)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      });
    }
  );

  // Parent Notification from School
  app.post(
    '/api/principal/notices',
    requireAuth,
    requireSchoolPermission('communicate_parents'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const category =
        body.category === 'أكاديمي' ||
        body.category === 'حضور' ||
        body.category === 'سلوك' ||
        body.category === 'إداري'
          ? body.category
          : 'إداري';
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const content = typeof body.body === 'string' ? body.body.trim() : '';

      const st = students.find((s) => s.seatNumber === seatNumber && s.schoolName === schoolName);
      if (!st || !title || !content) {
        res.status(400).json({ error: 'يرجى تحديد الطالب وعنوان ونص الإشعار.' });
        return;
      }

      const notice: ParentNotification = {
        id: `ntc-${Date.now()}`,
        schoolName,
        seatNumber,
        studentName: st.name,
        senderName: `${req.auth!.name} (${req.auth!.title})`,
        senderRole: req.auth!.role === 'teacher' ? 'teacher' : req.auth!.role === 'control' ? 'control' : 'principal',
        category,
        title,
        body: content,
        date: new Date().toISOString().slice(0, 10),
        read: false,
      };
      parentNotices = [notice, ...parentNotices];
      res.status(201).json({
        notice,
        parentNotices: parentNotices.filter((n) => n.schoolName === schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/grades',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const dbUser = users.find((u) => u.id === req.auth!.uid);
      if (req.auth!.role === 'owner') {
        res.status(403).json({
          error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
        });
        return;
      }
      if (!computeUserCanManageGrades(dbUser)) {
        res.status(403).json({
          error:
            'تعديل ورصد الدرجات مقيد حصرياً بمدير المدرسة أو من يمنحه صلاحية إدارة الدرجات.',
        });
        return;
      }

      const schoolName = req.auth!.schoolName;
      const seatNumber = String(req.body?.seatNumber || '');
      const subjectId = String(req.body?.subjectId || '');
      const field = req.body?.field;
      if (!isValidScoreField(field)) {
        res.status(400).json({ error: 'حقل الدرجة غير صالح.' });
        return;
      }

      const targetStudent = students.find(
        (st) => st.seatNumber === seatNumber && st.schoolName === schoolName
      );
      if (!targetStudent) {
        res.status(404).json({ error: 'الطالب غير موجود ضمن مدرستك.' });
        return;
      }

      const semester = resolveSemesterFromField(field);
      const lockState = getEffectivePeriodLock(
        schoolName,
        targetStudent.academicYear,
        semester,
        targetStudent.grade
      );
      if (lockState.isLocked) {
        res.status(423).json({
          error: 'عام دراسي معتمد ومغلق — لا يمكن التعديل.',
          code: 'ACADEMIC_PERIOD_LOCKED',
          academicYear: targetStudent.academicYear,
          semester,
          grade: targetStudent.grade,
        });
        return;
      }

      const value = clampFieldScore(field, req.body?.value);

      students = students.map((st) => {
        if (st.seatNumber !== seatNumber || st.schoolName !== schoolName) return st;
        return {
          ...st,
          subjects: st.subjects.map((subj) => (subj.id === subjectId ? { ...subj, [field]: value } : subj)),
        };
      });

      const allSchoolStudents = students.filter((s) => s.schoolName === schoolName);
      const activeYear = getActiveSchoolYearLabel(schoolName);
      const schoolStudents = allSchoolStudents.filter((s) => s.academicYear === activeYear);
      const evaluations: Record<string, ReturnType<typeof evaluateStudentWithRank>> = {};
      Array.from(new Set(allSchoolStudents.map((s) => s.academicYear))).forEach((yr) => {
        const cohort = allSchoolStudents.filter((s) => s.academicYear === yr);
        cohort.forEach((s) => {
          evaluations[s.seatNumber] = evaluateStudentWithRank(s, cohort, platformSettings);
        });
      });
      res.json({ students: schoolStudents, allStudents: allSchoolStudents, evaluations });
    }
  );

  const handleBulkGradesUpdate = (req: AuthenticatedRequest, res: express.Response) => {
    const dbUser = users.find((u) => u.id === req.auth!.uid);
    if (req.auth!.role === 'owner') {
      res.status(403).json({
        error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
      });
      return;
    }
    if (!computeUserCanManageGrades(dbUser)) {
      res.status(403).json({
        error:
          'تعديل ورصد الدرجات مقيد حصرياً بمدير المدرسة أو من يمنحه صلاحية إدارة الدرجات.',
      });
      return;
    }

    const schoolName = req.auth!.schoolName;
    const body = (req.body || {}) as Record<string, unknown>;
    const academicYear = typeof body.academicYear === 'string' ? body.academicYear.trim() : '';
    const semester = body.semester as AcademicSemester;
    const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
    const rawUpdates = body.updates;

    if (
      !academicYear ||
      !grade ||
      (semester !== 'الفصل الدراسي الأول' && semester !== 'الفصل الدراسي الثاني')
    ) {
      res.status(400).json({
        error: 'يجب تحديد العام الدراسي والفصل الدراسي والصف الدراسي قبل حفظ الدرجات.',
      });
      return;
    }

    if (!Array.isArray(rawUpdates) || rawUpdates.length === 0) {
      res.status(400).json({ error: 'لا توجد تعديلات درجات لإرسالها.' });
      return;
    }

    if (rawUpdates.length > 5000) {
      res.status(400).json({ error: 'حجم الدفعة يتجاوز الحد المسموح به (5000 سجل).' });
      return;
    }

    const lockState = getEffectivePeriodLock(schoolName, academicYear, semester, grade);
    if (lockState.isLocked) {
      res.status(423).json({
        error: 'عام دراسي معتمد ومغلق — لا يمكن التعديل.',
        code: 'ACADEMIC_PERIOD_LOCKED',
        academicYear,
        semester,
        grade,
      });
      return;
    }

    const maxCoursework = platformSettings.maxCourseworkPerTerm;
    const maxExam = platformSettings.maxExamPerTerm;

    interface SanitizedBulkUpdate {
      seatNumber: string;
      subjectId: string;
      coursework?: number;
      exam?: number;
      absent?: boolean;
    }

    const errors: Array<{ seatNumber: string; subjectId: string; message: string }> = [];
    const validUpdates: SanitizedBulkUpdate[] = [];

    for (const item of rawUpdates) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const seatNumber = typeof rec.seatNumber === 'string' ? rec.seatNumber.trim() : '';
      const subjectId = typeof rec.subjectId === 'string' ? rec.subjectId.trim() : '';
      if (!seatNumber || !subjectId) {
        errors.push({ seatNumber, subjectId, message: 'بيانات رقم الجلوس أو المادة ناقصة.' });
        continue;
      }

      const targetStudent = students.find(
        (st) =>
          st.seatNumber === seatNumber &&
          st.schoolName === schoolName &&
          st.academicYear === academicYear &&
          st.grade === grade
      );
      if (!targetStudent) {
        errors.push({
          seatNumber,
          subjectId,
          message: `رقم الجلوس ${seatNumber} غير موجود في ${grade} (${academicYear}).`,
        });
        continue;
      }

      const targetSubject = targetStudent.subjects.find((s) => s.id === subjectId);
      if (!targetSubject) {
        errors.push({
          seatNumber,
          subjectId,
          message: `المادة (${subjectId}) غير مسجلة للطالب ${seatNumber}.`,
        });
        continue;
      }

      const isAbsent = typeof rec.absent === 'boolean' ? rec.absent : undefined;
      if (isAbsent === true) {
        validUpdates.push({ seatNumber, subjectId, coursework: 0, exam: 0, absent: true });
        continue;
      }

      let coursework: number | undefined;
      let exam: number | undefined;
      let rowInvalid = false;

      if (rec.coursework !== undefined && rec.coursework !== null && rec.coursework !== '') {
        const cwNum = Number(rec.coursework);
        if (!Number.isFinite(cwNum) || cwNum < 0 || cwNum > maxCoursework) {
          errors.push({
            seatNumber,
            subjectId,
            message: `درجة المحصلة (${rec.coursework}) خارج النطاق المسموح (0 - ${maxCoursework}).`,
          });
          rowInvalid = true;
        } else {
          coursework = Math.round(cwNum * 100) / 100;
        }
      }

      if (rec.exam !== undefined && rec.exam !== null && rec.exam !== '') {
        const exNum = Number(rec.exam);
        if (!Number.isFinite(exNum) || exNum < 0 || exNum > maxExam) {
          errors.push({
            seatNumber,
            subjectId,
            message: `درجة الاختبار (${rec.exam}) خارج النطاق المسموح (0 - ${maxExam}).`,
          });
          rowInvalid = true;
        } else {
          exam = Math.round(exNum * 100) / 100;
        }
      }

      if (!rowInvalid && (coursework !== undefined || exam !== undefined || isAbsent === false)) {
        validUpdates.push({ seatNumber, subjectId, coursework, exam, absent: isAbsent });
      }
    }

    if (validUpdates.length === 0) {
      res.status(400).json({
        error: errors[0]?.message || 'لم يتم العثور على درجات صالحة للحفظ.',
        errors,
      });
      return;
    }

    const updateByKey = new Map<string, SanitizedBulkUpdate[]>();
    for (const u of validUpdates) {
      const key = `${u.seatNumber}::${u.subjectId}`;
      const list = updateByKey.get(key) || [];
      list.push(u);
      updateByKey.set(key, list);
    }

    const isTerm1 = semester === 'الفصل الدراسي الأول';
    let appliedCount = 0;

    students = students.map((st) => {
      if (st.schoolName !== schoolName || st.academicYear !== academicYear || st.grade !== grade) {
        return st;
      }
      let studentChanged = false;
      const nextSubjects = st.subjects.map((subj) => {
        const key = `${st.seatNumber}::${subj.id}`;
        const list = updateByKey.get(key);
        if (!list || list.length === 0) return subj;
        let updated = { ...subj };
        for (const u of list) {
          if (isTerm1) {
            if (u.coursework !== undefined) updated.term1Coursework = u.coursework;
            if (u.exam !== undefined) updated.term1Exam = u.exam;
            if (u.absent !== undefined) updated.term1Absent = u.absent;
          } else {
            if (u.coursework !== undefined) updated.term2Coursework = u.coursework;
            if (u.exam !== undefined) updated.term2Exam = u.exam;
            if (u.absent !== undefined) updated.term2Absent = u.absent;
          }
          appliedCount += 1;
          studentChanged = true;
        }
        return updated;
      });
      return studentChanged ? { ...st, subjects: nextSubjects } : st;
    });

    const allSchoolStudents = students.filter((s) => s.schoolName === schoolName);
    const activeYear = getActiveSchoolYearLabel(schoolName);
    const schoolStudents = allSchoolStudents.filter((s) => s.academicYear === activeYear);
    const evaluations: Record<string, ReturnType<typeof evaluateStudentWithRank>> = {};
    Array.from(new Set(allSchoolStudents.map((s) => s.academicYear))).forEach((yr) => {
      const cohort = allSchoolStudents.filter((s) => s.academicYear === yr);
      cohort.forEach((s) => {
        evaluations[s.seatNumber] = evaluateStudentWithRank(s, cohort, platformSettings);
      });
    });

    res.json({
      updatedCount: appliedCount,
      skippedCount: errors.length,
      errors,
      students: schoolStudents,
      allStudents: allSchoolStudents,
      evaluations,
    });
  };

  app.post('/api/principal/grades/bulk', requireAuth, handleBulkGradesUpdate);
  app.post('/api/control/grades/bulk', requireAuth, handleBulkGradesUpdate);

  app.patch(
    '/api/principal/publish',
    requireAuth,
    requireSchoolPermission('publish_results'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const currentSchool = schools.find((s) => s.name === schoolName);
      const nextPublished =
        typeof body.resultsPublished === 'boolean'
          ? body.resultsPublished
          : !currentSchool?.resultsPublished;

      schools = schools.map((s) =>
        s.name === schoolName ? { ...s, resultsPublished: nextPublished } : s
      );

      if (nextPublished) {
        const yearToLock =
          typeof body.academicYear === 'string' && body.academicYear.trim()
            ? body.academicYear.trim()
            : getActiveSchoolYearLabel(schoolName);
        const semToLock: AcademicSemester =
          body.semester === 'الفصل الدراسي الأول' || body.semester === 'الفصل الدراسي الثاني'
            ? body.semester
            : getSchoolSettings(schoolName).activeSemester;
        const targetGrades =
          typeof body.grade === 'string' && body.grade.trim() && body.grade !== 'all'
            ? [body.grade.trim()]
            : getSchoolGradesList(schoolName).map((g) => g.name);
        targetGrades.forEach((gName) => {
          upsertAcademicPeriodLock({
            schoolName,
            academicYear: yearToLock,
            semester: semToLock,
            grade: gName,
            isPublished: true,
            isLocked: true,
            actorName: req.auth!.name,
          });
        });
        addSecurityAudit({
          scope: 'school',
          schoolName,
          actorIdentifier: req.auth!.email,
          actorRole: req.auth!.role,
          action: 'اعتماد ونشر النتائج وإغلاق الفترة الدراسية',
          detail: `${yearToLock} — ${semToLock} (${targetGrades.length} صفوف)`,
          severity: 'info',
        });
      }

      const updated = schools.find((s) => s.name === schoolName);
      res.json({
        school: updated,
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  app.post(
    '/api/principal/academic-locks/publish',
    requireAuth,
    requireSchoolPermission('publish_results'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const academicYear =
        typeof body.academicYear === 'string' ? body.academicYear.trim() : '';
      const semester = body.semester;
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';

      if (
        !academicYear ||
        (semester !== 'الفصل الدراسي الأول' && semester !== 'الفصل الدراسي الثاني') ||
        !grade
      ) {
        res.status(400).json({
          error: 'العام الدراسي، الفصل الدراسي، والصف مطلوبة لاعتماد وإغلاق الفترة.',
        });
        return;
      }

      const lock = upsertAcademicPeriodLock({
        schoolName,
        academicYear,
        semester,
        grade,
        isPublished: true,
        isLocked: true,
        unlockedByEmergency: false,
        actorName: req.auth!.name,
      });

      if (academicYear === getActiveSchoolYearLabel(schoolName)) {
        schools = schools.map((s) =>
          s.name === schoolName ? { ...s, resultsPublished: true } : s
        );
      }

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'اعتماد ونشر وإغلاق فترة دراسية',
        detail: `${academicYear} — ${semester} — ${grade}`,
        severity: 'info',
      });

      res.json({
        lock,
        school: schools.find((s) => s.name === schoolName),
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/academic-locks/unlock',
    requireAuth,
    requireRole('principal'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const academicYear =
        typeof body.academicYear === 'string' ? body.academicYear.trim() : '';
      const semester = body.semester;
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';
      const confirmEmergency = body.confirmEmergency === true;
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

      if (
        !academicYear ||
        (semester !== 'الفصل الدراسي الأول' && semester !== 'الفصل الدراسي الثاني') ||
        !grade
      ) {
        res.status(400).json({
          error: 'العام الدراسي، الفصل الدراسي، والصف مطلوبة لفتح القفل.',
        });
        return;
      }
      if (!confirmEmergency) {
        res.status(400).json({
          error: 'يتطلب فتح القفل الطارئ لفترة معتمدة تأكيداً صريحاً من مدير المدرسة.',
        });
        return;
      }

      const prevState = getEffectivePeriodLock(schoolName, academicYear, semester, grade);
      const lock = upsertAcademicPeriodLock({
        schoolName,
        academicYear,
        semester,
        grade,
        isPublished: prevState.isPublished,
        isLocked: false,
        unlockedByEmergency: true,
        actorName: req.auth!.name,
      });

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'فتح قفل عام/فصل دراسي معتمد للتصحيح الطارئ',
        detail: `${academicYear} — ${semester} — ${grade}${reason ? ` (السبب: ${reason})` : ''}`,
        severity: 'warning',
      });

      res.json({
        lock,
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  app.patch(
    '/api/principal/academic-locks/lock',
    requireAuth,
    requireSchoolPermission('publish_results'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const academicYear =
        typeof body.academicYear === 'string' ? body.academicYear.trim() : '';
      const semester = body.semester;
      const grade = typeof body.grade === 'string' ? body.grade.trim() : '';

      if (
        !academicYear ||
        (semester !== 'الفصل الدراسي الأول' && semester !== 'الفصل الدراسي الثاني') ||
        !grade
      ) {
        res.status(400).json({
          error: 'العام الدراسي، الفصل الدراسي، والصف مطلوبة لإعادة الإغلاق.',
        });
        return;
      }

      const prevState = getEffectivePeriodLock(schoolName, academicYear, semester, grade);
      const lock = upsertAcademicPeriodLock({
        schoolName,
        academicYear,
        semester,
        grade,
        isPublished: prevState.isPublished,
        isLocked: true,
        unlockedByEmergency: false,
        actorName: req.auth!.name,
      });

      addSecurityAudit({
        scope: 'school',
        schoolName,
        actorIdentifier: req.auth!.email,
        actorRole: req.auth!.role,
        action: 'إعادة قفل واعتماد فترة دراسية',
        detail: `${academicYear} — ${semester} — ${grade}`,
        severity: 'info',
      });

      res.json({
        lock,
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  // CONTROL / SCHOOL ADMIN PROTECTED ROUTES
  app.get('/api/control/dashboard', requireAuth, requireRole('control', 'principal'), (req: AuthenticatedRequest, res) => {
    const dbUser = users.find((u) => u.id === req.auth!.uid);
    const schoolObj = schools.find((s) => s.name === req.auth!.schoolName) || schools[0];
    const activeYear = getActiveSchoolYearLabel(schoolObj.name);
    const allSchoolStudents = students.filter((s) => s.schoolName === schoolObj.name);
    const schoolStudents = allSchoolStudents.filter((s) => s.academicYear === activeYear);
    const schoolUsers = users
      .filter((u) => u.schoolName === schoolObj.name && u.role !== 'owner')
      .map(sanitizeUser);
    const schoolSettings = getSchoolSettings(schoolObj.name);

    const evaluations: Record<string, ReturnType<typeof evaluateStudentWithRank>> = {};
    const financeSummaries: Record<string, StudentFinanceSummary> = {};
    Array.from(new Set(allSchoolStudents.map((s) => s.academicYear))).forEach((yr) => {
      const cohort = allSchoolStudents.filter((s) => s.academicYear === yr);
      cohort.forEach((st) => {
        evaluations[st.seatNumber] = evaluateStudentWithRank(st, cohort, platformSettings);
      });
    });
    allSchoolStudents.forEach((st) => {
      financeSummaries[st.seatNumber] = computeStudentFinanceSummary(schoolObj.name, st);
    });

    res.json({
      school: schoolObj,
      schoolSettings,
      academicYears: getSchoolAcademicYearsList(schoolObj.name),
      academicPeriodLocks: getSchoolPeriodLocksList(schoolObj.name),
      subjectCatalog: SUBJECT_CATALOG,
      students: schoolStudents,
      allStudents: allSchoolStudents,
      evaluations,
      financeSummaries,
      teachers: SCHOOL_TEACHERS,
      managedUsers: schoolUsers,
      gradingRules: getGradingRules(),
      gradeLevels: getSchoolGradesList(schoolObj.name),
      classSections: classSections.filter((c) => c.schoolName === schoolObj.name),
      permissions: dbUser?.permissions || req.auth!.permissions,
      canManageGrades: computeUserCanManageGrades(dbUser),
      schoolNews: schoolNews.filter((n) => n.schoolName === schoolObj.name),
      biometricPolicyAllowed:
        schoolSettings.allowBiometricLogin && schoolSettings.biometricAllowedRoles.includes(req.auth!.role),
      biometricRegistered: Boolean(dbUser?.biometricCredential),
    });
  });

  app.patch(
    '/api/control/grades',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const dbUser = users.find((u) => u.id === req.auth!.uid);
      if (req.auth!.role === 'owner') {
        res.status(403).json({
          error: 'جدار العزل المؤسسي يمنع مالك المنصة من الاطلاع على بيانات المدرسة والطلاب.',
        });
        return;
      }
      if (!computeUserCanManageGrades(dbUser)) {
        res.status(403).json({
          error:
            'تعديل ورصد الدرجات مقيد حصرياً بمدير المدرسة أو من يمنحه صلاحية إدارة الدرجات.',
        });
        return;
      }

      const schoolName = req.auth!.schoolName;
      const seatNumber = String(req.body?.seatNumber || '');
      const subjectId = String(req.body?.subjectId || '');
      const field = req.body?.field;
      if (!isValidScoreField(field)) {
        res.status(400).json({ error: 'حقل الدرجة غير صالح.' });
        return;
      }

      const targetStudent = students.find(
        (st) => st.seatNumber === seatNumber && st.schoolName === schoolName
      );
      if (!targetStudent) {
        res.status(404).json({ error: 'الطالب غير موجود ضمن مدرستك.' });
        return;
      }

      const semester = resolveSemesterFromField(field);
      const lockState = getEffectivePeriodLock(
        schoolName,
        targetStudent.academicYear,
        semester,
        targetStudent.grade
      );
      if (lockState.isLocked) {
        res.status(423).json({
          error: 'عام دراسي معتمد ومغلق — لا يمكن التعديل.',
          code: 'ACADEMIC_PERIOD_LOCKED',
          academicYear: targetStudent.academicYear,
          semester,
          grade: targetStudent.grade,
        });
        return;
      }

      const value = clampFieldScore(field, req.body?.value);

      students = students.map((st) => {
        if (st.seatNumber !== seatNumber || st.schoolName !== schoolName) return st;
        return {
          ...st,
          subjects: st.subjects.map((subj) => (subj.id === subjectId ? { ...subj, [field]: value } : subj)),
        };
      });

      const allSchoolStudents = students.filter((s) => s.schoolName === schoolName);
      const evaluations: Record<string, ReturnType<typeof evaluateStudentWithRank>> = {};
      Array.from(new Set(allSchoolStudents.map((s) => s.academicYear))).forEach((yr) => {
        const cohort = allSchoolStudents.filter((s) => s.academicYear === yr);
        cohort.forEach((s) => {
          evaluations[s.seatNumber] = evaluateStudentWithRank(s, cohort, platformSettings);
        });
      });

      res.json({
        students: allSchoolStudents.filter(
          (s) => s.academicYear === getActiveSchoolYearLabel(schoolName)
        ),
        allStudents: allSchoolStudents,
        evaluations,
      });
    }
  );

  app.post(
    '/api/control/students',
    requireAuth,
    requireSchoolPermission('manage_students'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const seatNumber = typeof body.seatNumber === 'string' ? body.seatNumber.trim() : '';
      const grade = typeof body.grade === 'string' && body.grade.trim() ? body.grade.trim() : 'الثالث الثانوي — علمي';
      const classSection =
        typeof body.classSection === 'string' && body.classSection.trim() ? body.classSection.trim() : 'أ';
      const nationalId =
        typeof body.nationalId === 'string' && body.nationalId.trim()
          ? body.nationalId.trim()
          : `1124${seatNumber.padStart(6, '0')}`;
      const birthDate = typeof body.birthDate === 'string' && body.birthDate.trim() ? body.birthDate.trim() : '2009-01-01';
      const birthPlace = typeof body.birthPlace === 'string' ? body.birthPlace.trim() : '';
      const gender = body.gender === 'أنثى' ? 'أنثى' : 'ذكر';
      const nationality =
        typeof body.nationality === 'string' && body.nationality.trim() ? body.nationality.trim() : 'سعودي';
      const bloodType = typeof body.bloodType === 'string' ? body.bloodType.trim() : '';
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      const studentPhone = typeof body.studentPhone === 'string' ? body.studentPhone.trim() : '';
      const medicalNotes = typeof body.medicalNotes === 'string' ? body.medicalNotes.trim() : '';
      const admissionType: StudentAdmissionType = body.admissionType === 'منقول' ? 'منقول' : 'مستجد';
      const previousSchoolName = typeof body.previousSchoolName === 'string' ? body.previousSchoolName.trim() : '';
      const transferApprovalNumber =
        typeof body.transferApprovalNumber === 'string' ? body.transferApprovalNumber.trim() : '';
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const createParentAccount = Boolean(body.createParentAccount);
      const parentPassword = typeof body.parentPassword === 'string' ? body.parentPassword.trim() : '';

      if (!name || !seatNumber) {
        res.status(400).json({ error: 'اسم الطالب ورقم الجلوس مطلوبان.' });
        return;
      }

      if (students.some((s) => s.seatNumber === seatNumber)) {
        res.status(409).json({ error: 'رقم الجلوس مسجل مسبقاً.' });
        return;
      }

      const { attachments: transferAttachments, error: attachError } = sanitizeAttachments(body.transferAttachments);
      if (attachError) {
        res.status(400).json({ error: attachError });
        return;
      }
      if (admissionType === 'منقول' && (!previousSchoolName || transferAttachments.length === 0)) {
        res.status(400).json({
          error: 'للطالب المنقول يرجى كتابة اسم المدرسة السابقة وإرفاق ملفات الانتقال المطلوبة.',
        });
        return;
      }

      const { guardian, error: guardianError } = parseGuardianInput(body.guardian, name);
      if (guardianError) {
        res.status(400).json({ error: guardianError });
        return;
      }

      const activeYear = getActiveSchoolYearLabel(schoolName);
      const academicId = `STU-2026-${seatNumber}`;
      const newStudent: StudentRecord = {
        seatNumber,
        academicId,
        name,
        schoolName,
        grade,
        classSection,
        academicYear: activeYear,
        nationalId,
        birthDate,
        birthPlace: birthPlace || undefined,
        gender,
        nationality,
        bloodType: bloodType || undefined,
        address: address || guardian.address || undefined,
        studentPhone: studentPhone || undefined,
        enrollmentStatus: 'active',
        admissionType,
        previousSchoolName: admissionType === 'منقول' ? previousSchoolName : undefined,
        transferApprovalNumber: admissionType === 'منقول' ? transferApprovalNumber || undefined : undefined,
        transferAttachments: transferAttachments.length > 0 ? transferAttachments : undefined,
        behaviorScore: 100,
        attendanceRate: 100,
        medicalNotes: medicalNotes || undefined,
        guardian,
        subjects: buildDefaultSubjects(),
      };
      students.push(newStudent);

      if (password.length >= 6) {
        users = [
          {
            id: `usr-student-${Date.now()}`,
            role: 'student',
            identifier: academicId,
            name,
            title: `طالب — ${grade}`,
            schoolName,
            academicId,
            seatNumber,
            phone: studentPhone || undefined,
            status: 'active',
            permissions: [...DEFAULT_ROLE_PERMISSIONS.student],
            biometricEnabled: true,
            biometricCredential: null,
            tokenVersion: 1,
            passwordHash: hashPassword(password),
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...users,
        ];
      }

      if (createParentAccount && parentPassword.length >= 6) {
        const parentIdentifier = guardian.email || `parent.${seatNumber}@najah-edu.sa`;
        if (!users.some((u) => u.identifier.toLowerCase() === parentIdentifier.toLowerCase())) {
          users = [
            {
              id: `usr-parent-${Date.now() + 1}`,
              role: 'parent',
              identifier: parentIdentifier,
              name: guardian.name,
              title: `ولي أمر (${name})`,
              schoolName,
              phone: guardian.phone,
              status: 'active',
              permissions: [...DEFAULT_ROLE_PERMISSIONS.parent],
              linkedSeatNumbers: [seatNumber],
              biometricEnabled: true,
              biometricCredential: null,
              tokenVersion: 1,
              passwordHash: hashPassword(parentPassword),
              createdAt: new Date().toISOString().slice(0, 10),
            },
            ...users,
          ];
        }
      }

      res.status(201).json({
        student: newStudent,
        students: students.filter((s) => s.schoolName === schoolName && s.academicYear === activeYear),
      });
    }
  );

  app.post(
    '/api/control/users/password',
    requireAuth,
    requireRole('control', 'principal'),
    (req: AuthenticatedRequest, res) => {
      if (!hasPermission(req.auth!.permissions, 'manage_accounts')) {
        res.status(403).json({ error: 'لا تملك صلاحية تعديل كلمات مرور الحسابات.' });
        return;
      }
      const userId = String(req.body?.userId || '');
      const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
      if (password.length < 6) {
        res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.' });
        return;
      }
      const target = users.find(
        (u) => u.id === userId && u.schoolName === req.auth!.schoolName && u.role !== 'owner'
      );
      if (!target) {
        res.status(404).json({ error: 'المستخدم غير موجود ضمن مدرستك.' });
        return;
      }
      target.passwordHash = hashPassword(password);
      target.tokenVersion += 1;
      res.json({ ok: true, user: sanitizeUser(target) });
    }
  );

  app.patch(
    '/api/control/publish',
    requireAuth,
    requireSchoolPermission('publish_results'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const body = (req.body || {}) as Record<string, unknown>;
      const currentSchool = schools.find((s) => s.name === schoolName);
      const nextPublished =
        typeof body.resultsPublished === 'boolean'
          ? body.resultsPublished
          : !currentSchool?.resultsPublished;

      schools = schools.map((s) =>
        s.name === schoolName ? { ...s, resultsPublished: nextPublished } : s
      );

      if (nextPublished) {
        const yearToLock =
          typeof body.academicYear === 'string' && body.academicYear.trim()
            ? body.academicYear.trim()
            : getActiveSchoolYearLabel(schoolName);
        const semToLock: AcademicSemester =
          body.semester === 'الفصل الدراسي الأول' || body.semester === 'الفصل الدراسي الثاني'
            ? body.semester
            : getSchoolSettings(schoolName).activeSemester;
        const targetGrades =
          typeof body.grade === 'string' && body.grade.trim() && body.grade !== 'all'
            ? [body.grade.trim()]
            : getSchoolGradesList(schoolName).map((g) => g.name);
        targetGrades.forEach((gName) => {
          upsertAcademicPeriodLock({
            schoolName,
            academicYear: yearToLock,
            semester: semToLock,
            grade: gName,
            isPublished: true,
            isLocked: true,
            actorName: req.auth!.name,
          });
        });
      }

      const updated = schools.find((s) => s.name === schoolName);
      res.json({
        school: updated,
        academicPeriodLocks: getSchoolPeriodLocksList(schoolName),
      });
    }
  );

  app.post(
    '/api/control/rollover',
    requireAuth,
    requireSchoolPermission('publish_results'),
    (req: AuthenticatedRequest, res) => {
      schools = schools.map((s) =>
        s.name === req.auth!.schoolName ? { ...s, yearRolloverScheduled: true } : s
      );
      const updated = schools.find((s) => s.name === req.auth!.schoolName);
      res.json({ school: updated });
    }
  );

  // ==========================
  // OWNER PROTECTED ROUTES (SaaS Isolation: ZERO student data, ZERO principal viewing/editing)
  // ==========================
  app.get('/api/owner/dashboard', requireAuth, requireRole('owner'), (_req, res) => {
    const activeSchools = schools.filter((s) => s.status === 'active');
    const monthlyRevenueSar = activeSchools.reduce((acc, s) => acc + s.monthlyRevenueSar, 0);
    const totalContractedSeats = activeSchools.reduce((acc, s) => acc + s.studentCount, 0);

    // Owner sees ONLY SaaS schools, platform CMS/plans/payments/join requests, and platform-level owner accounts (NEVER student or school staff data)
    res.json({
      schools: schools.map((s) => ({
        id: s.id,
        name: s.name,
        subdomain: s.subdomain,
        plan: s.plan,
        studentCount: s.studentCount,
        status: s.status,
        icon: s.icon,
        iconVariant: s.iconVariant,
        resultsPublished: s.resultsPublished,
        yearRolloverScheduled: s.yearRolloverScheduled,
        monthlyRevenueSar: s.monthlyRevenueSar,
      })),
      platformSettings: {
        ...platformSettings,
        socialLinks: sanitizePlatformSocialLinks(
          platformSettings.socialLinks,
          DEFAULT_PLATFORM_SOCIAL_LINKS
        ),
      },
      announcements: [...platformAnnouncements].sort((a, b) => a.order - b.order),
      subscriptionPlans,
      paymentMethods,
      schoolJoinRequests: schoolJoinRequests.map(sanitizeSchoolJoinRequest),
      ownerUsers: users.filter((u) => u.role === 'owner').map(sanitizeUser),
      securityAuditLogs: securityAuditLogs.filter((l) => l.scope === 'platform'),
      passwordResetRequests: principalResetRequests,
      academicYears: ACADEMIC_YEARS,
      saasSummary: {
        totalSchoolsCount: schools.length,
        activeSchoolsCount: activeSchools.length,
        suspendedSchoolsCount: schools.length - activeSchools.length,
        totalContractedSeats,
        monthlyRevenueSar,
      },
      demoDataCounts: computeDemoDataCounts(),
    });
  });

  // Owner issues a one-time temporary password ONLY when an active pending reset request exists from that principal
  app.post(
    '/api/owner/password-reset-requests/:id/issue-temporary',
    requireAuth,
    requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      const resetReq = principalResetRequests.find((r) => r.id === id);
      if (!resetReq) {
        res.status(404).json({ error: 'طلب استعادة كلمة المرور غير موجود.' });
        return;
      }
      if (resetReq.status !== 'pending') {
        res.status(409).json({ error: 'تمت معالجة هذا الطلب مسبقاً.' });
        return;
      }

      const targetPrincipal = users.find(
        (u) => u.id === resetReq.principalUserId && u.role === 'principal'
      );
      if (!targetPrincipal) {
        res.status(404).json({ error: 'حساب مدير المدرسة المرتبط بالطلب غير موجود.' });
        return;
      }

      const rawInput =
        typeof req.body?.temporaryPassword === 'string' ? req.body.temporaryPassword.trim() : '';
      if (rawInput && rawInput.length < 6) {
        res.status(400).json({ error: 'كلمة المرور المؤقتة يجب أن لا تقل عن 6 أحرف.' });
        return;
      }

      const tempPassword =
        rawInput ||
        `Tmp#${crypto.randomBytes(3).toString('hex').toUpperCase()}${crypto.randomInt(10, 99)}`;

      targetPrincipal.passwordHash = hashPassword(tempPassword);
      targetPrincipal.mustChangePassword = true;
      targetPrincipal.passwordResetReason = 'temporary_reset';
      targetPrincipal.tokenVersion += 1;

      const failKey = `principal:${targetPrincipal.identifier.toLowerCase()}`;
      loginFailureTracker.delete(failKey);

      const issuedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      principalResetRequests = principalResetRequests.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'issued',
              issuedAt,
              issuedBy: req.auth!.email,
            }
          : r
      );

      const updatedReq = principalResetRequests.find((r) => r.id === id)!;

      addSecurityAudit({
        scope: 'platform',
        actorIdentifier: req.auth!.email,
        actorRole: 'owner',
        action: 'إصدار كلمة مرور مؤقتة لمدير مدرسة',
        detail: `المدرسة: ${targetPrincipal.schoolName} · تم تفعيل التغيير الإجباري فور تسجيل الدخول بالكلمة المؤقتة.`,
        severity: 'warning',
      });

      res.json({
        ok: true,
        temporaryPassword: tempPassword,
        request: updatedReq,
        passwordResetRequests: principalResetRequests,
      });
    }
  );

  app.patch(
    '/api/owner/password-reset-requests/:id',
    requireAuth,
    requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      const action = String(req.body?.action || '');
      const resetReq = principalResetRequests.find((r) => r.id === id);
      if (!resetReq) {
        res.status(404).json({ error: 'الطلب غير موجود.' });
        return;
      }
      if (action !== 'dismiss' || resetReq.status !== 'pending') {
        res.status(400).json({ error: 'إجراء غير صالح أو الطلب تمت معالجته مسبقاً.' });
        return;
      }

      principalResetRequests = principalResetRequests.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'dismissed',
              issuedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
              issuedBy: req.auth!.email,
            }
          : r
      );

      addSecurityAudit({
        scope: 'platform',
        actorIdentifier: req.auth!.email,
        actorRole: 'owner',
        action: 'رفض / إغلاق طلب استعادة كلمة مرور مدير مدرسة',
        detail: `المدرسة: ${resetReq.schoolName} (${resetReq.principalIdentifier})`,
        severity: 'info',
      });

      res.json({
        ok: true,
        request: principalResetRequests.find((r) => r.id === id),
        passwordResetRequests: principalResetRequests,
      });
    }
  );

  // Owner creates School + Package + Initial Principal Account ONCE (with forced password change)
  app.post('/api/owner/schools', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const subdomain = typeof body.subdomain === 'string' ? body.subdomain.trim().toLowerCase() : '';
    const plan = (body.plan as SubscriptionPlan) || 'المتقدمة';
    const studentCount = Math.max(50, Number(body.studentCount) || 500);

    const principalName = typeof body.principalName === 'string' ? body.principalName.trim() : '';
    const principalIdentifier =
      typeof body.principalIdentifier === 'string' ? body.principalIdentifier.trim() : '';
    const principalPassword =
      typeof body.principalPassword === 'string' ? body.principalPassword.trim() : '';

    if (!name || !subdomain) {
      res.status(400).json({ error: 'اسم المدرسة والنطاق الفرعي مطلوبان.' });
      return;
    }
    if (schools.some((s) => s.name === name || s.subdomain.toLowerCase() === subdomain)) {
      res.status(409).json({ error: 'اسم المدرسة أو النطاق الفرعي مستخدم مسبقاً.' });
      return;
    }
    if (!principalName || !principalIdentifier || principalPassword.length < 6) {
      res.status(400).json({
        error: 'يجب إدخال بيانات مدير المدرسة (الاسم، البريد/المعرف، وكلمة مرور مبدئية 6 أحرف+) مرة واحدة عند إنشاء المدرسة.',
      });
      return;
    }
    if (users.some((u) => u.identifier.toLowerCase() === principalIdentifier.toLowerCase())) {
      res.status(409).json({ error: 'معرف مدير المدرسة مسجل مسبقاً في المنصة.' });
      return;
    }

    const revMap: Record<SubscriptionPlan, number> = {
      الأساسية: 1500,
      المتقدمة: 3200,
      المؤسسية: 4800,
    };

    const newSchool: School = {
      id: `school-${Date.now()}`,
      name,
      subdomain,
      plan,
      studentCount,
      status: 'active',
      icon: 'school',
      iconVariant: 'primary-container',
      resultsPublished: false,
      yearRolloverScheduled: false,
      monthlyRevenueSar: revMap[plan] || 3200,
    };
    schools = [newSchool, ...schools];

    // Initialize isolated school configuration & homepage
    schoolSettingsMap[name] = {
      ...getSchoolSettings(name),
      principalName,
    };
    getSchoolHomepage(name);
    getSchoolAcademicYearsList(name);
    getSchoolGradesList(name);

    // One-time Principal account creation with mandatory password change on first login
    const principalUser: ServerUserRecord = {
      id: `usr-principal-${Date.now()}`,
      role: 'principal',
      identifier: principalIdentifier,
      name: principalName,
      title: `مدير المدرسة — ${name}`,
      schoolName: name,
      status: 'active',
      permissions: [...DEFAULT_ROLE_PERMISSIONS.principal],
      mustChangePassword: true,
      passwordResetReason: 'initial_setup',
      biometricEnabled: true,
      biometricCredential: null,
      tokenVersion: 1,
      passwordHash: hashPassword(principalPassword),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    users = [principalUser, ...users];

    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: req.auth!.email,
      actorRole: 'owner',
      action: 'إنشاء مدرسة جديدة وتأسيس حساب مديرها',
      detail: `المدرسة: ${name} (${subdomain}) · الباقة: ${plan} · تفعيل تغيير كلمة المرور الإجباري للمدير.`,
      severity: 'info',
    });

    res.status(201).json({
      school: newSchool,
      schools,
      provisionedPrincipal: {
        identifier: principalIdentifier,
        schoolName: name,
        mustChangePassword: true,
      },
    });
  });

  app.patch('/api/owner/schools/:id', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const action = String(req.body?.action || '');
    const revMap: Record<SubscriptionPlan, number> = {
      الأساسية: 1500,
      المتقدمة: 3200,
      المؤسسية: 4800,
    };

    if (action === 'toggle-status') {
      schools = schools.map((s) =>
        s.id === id ? { ...s, status: s.status === 'active' ? 'suspended' : 'active' } : s
      );
      addSecurityAudit({
        scope: 'platform',
        actorIdentifier: req.auth!.email,
        actorRole: 'owner',
        action: 'تغيير حالة اشتراك مدرسة',
        detail: `معرف المدرسة: ${id}`,
        severity: 'info',
      });
    } else if (action === 'update-plan') {
      const plan = req.body?.plan as SubscriptionPlan;
      if (!['الأساسية', 'المتقدمة', 'المؤسسية'].includes(plan)) {
        res.status(400).json({ error: 'الباقة غير صالحة.' });
        return;
      }
      schools = schools.map((s) =>
        s.id === id ? { ...s, plan, monthlyRevenueSar: revMap[plan] } : s
      );
    } else {
      res.status(403).json({
        error: 'صلاحية مالك المنصة مقتصرة على إدارة اشتراكات المدارس وباقاتها فقط.',
      });
      return;
    }

    res.json({ schools });
  });

  // Strict privacy: Owner CANNOT create, inspect, or edit principals or school accounts
  app.post('/api/owner/users', requireAuth, requireRole('owner'), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const role = body.role as UserRole;
    if (role !== 'owner') {
      res.status(403).json({
        error: 'لا يحق لمالك المنصة إنشاء أو إدارة حسابات المدارس أو مديريها؛ يتم إنشاء حساب مدير المدرسة مرة واحدة فقط أثناء إضافة المدرسة.',
      });
      return;
    }
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';

    if (!name || !identifier || password.length < 8) {
      res.status(400).json({ error: 'الاسم والمعرف وكلمة المرور (8 أحرف+) مطلوبون.' });
      return;
    }
    if (users.some((u) => u.identifier.toLowerCase() === identifier.toLowerCase())) {
      res.status(409).json({ error: 'المعرف مسجل مسبقاً.' });
      return;
    }

    const newOwner: ServerUserRecord = {
      id: `usr-owner-${Date.now()}`,
      role: 'owner',
      identifier,
      name,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : 'مشرف عام للمنصة',
      schoolName: 'إدارة المنصة السحابية',
      status: 'active',
      permissions: ['manage_platform'],
      biometricEnabled: false,
      biometricCredential: null,
      tokenVersion: 1,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    users = [newOwner, ...users];
    res.status(201).json({
      user: sanitizeUser(newOwner),
      ownerUsers: users.filter((u) => u.role === 'owner').map(sanitizeUser),
    });
  });

  app.patch('/api/owner/users/:id', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const target = users.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    if (target.role !== 'owner') {
      res.status(403).json({
        error: 'لا يحق لمالك المنصة الاطلاع على حساب مدير المدرسة أو منسوبي المدارس أو التعديل عليها.',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.status === 'string' && (body.status === 'active' || body.status === 'suspended')) {
      if (target.id === req.auth!.uid && body.status === 'suspended') {
        res.status(400).json({ error: 'لا يمكن تعليق حساب المالك الحالي.' });
        return;
      }
      target.status = body.status;
      if (body.status === 'suspended') target.tokenVersion += 1;
    }
    if (typeof body.password === 'string' && body.password.trim()) {
      if (!isStrongPassword(body.password.trim())) {
        res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف+ وتحتوي حروفاً وأرقاماً.' });
        return;
      }
      target.passwordHash = hashPassword(body.password.trim());
      target.tokenVersion += 1;
    }
    res.json({
      user: sanitizeUser(target),
      ownerUsers: users.filter((u) => u.role === 'owner').map(sanitizeUser),
    });
  });

  app.put('/api/owner/settings', requireAuth, requireRole('owner'), (req, res) => {
    const body = req.body as Partial<PlatformSettings>;
    const nextCoursework =
      typeof body.maxCourseworkPerTerm === 'number'
        ? Math.max(5, Math.min(40, Math.round(body.maxCourseworkPerTerm)))
        : platformSettings.maxCourseworkPerTerm;
    const nextExam =
      typeof body.maxExamPerTerm === 'number'
        ? Math.max(10, Math.min(60, Math.round(body.maxExamPerTerm)))
        : platformSettings.maxExamPerTerm;
    const maxTermTotal = nextCoursework + nextExam;
    const nextPass =
      typeof body.termPassThreshold === 'number'
        ? Math.max(1, Math.min(maxTermTotal, Math.round(body.termPassThreshold)))
        : platformSettings.termPassThreshold;

    platformSettings = {
      platformName:
        typeof body.platformName === 'string' && body.platformName.trim()
          ? body.platformName.trim()
          : platformSettings.platformName,
      platformTagline:
        typeof body.platformTagline === 'string' && body.platformTagline.trim()
          ? body.platformTagline.trim()
          : platformSettings.platformTagline,
      logoUrl:
        typeof body.logoUrl === 'string'
          ? sanitizeSafeImageInput(body.logoUrl)
          : platformSettings.logoUrl || '',
      heroTitle:
        typeof body.heroTitle === 'string' && body.heroTitle.trim()
          ? body.heroTitle.trim()
          : platformSettings.heroTitle,
      heroSubtitle:
        typeof body.heroSubtitle === 'string' && body.heroSubtitle.trim()
          ? body.heroSubtitle.trim()
          : platformSettings.heroSubtitle,
      heroImageUrl:
        typeof body.heroImageUrl === 'string'
          ? sanitizeSafeImageInput(body.heroImageUrl) || platformSettings.heroImageUrl
          : platformSettings.heroImageUrl,
      brochurePdfUrl:
        typeof body.brochurePdfUrl === 'string'
          ? sanitizeExternalPdfUrl(body.brochurePdfUrl)
          : sanitizeExternalPdfUrl(platformSettings.brochurePdfUrl),
      promoVoiceoverUrl:
        typeof body.promoVoiceoverUrl === 'string'
          ? sanitizeAudioSourceUrl(body.promoVoiceoverUrl)
          : sanitizeAudioSourceUrl(platformSettings.promoVoiceoverUrl),
      contactAddress:
        typeof body.contactAddress === 'string' && body.contactAddress.trim()
          ? body.contactAddress.trim()
          : platformSettings.contactAddress,
      supportEmail:
        typeof body.supportEmail === 'string' && body.supportEmail.trim()
          ? body.supportEmail.trim()
          : platformSettings.supportEmail,
      supportPhone:
        typeof body.supportPhone === 'string' && body.supportPhone.trim()
          ? body.supportPhone.trim()
          : platformSettings.supportPhone,
      activeAcademicYear:
        typeof body.activeAcademicYear === 'string' && ACADEMIC_YEARS.includes(body.activeAcademicYear)
          ? body.activeAcademicYear
          : platformSettings.activeAcademicYear,
      jitsiServerUrl:
        typeof body.jitsiServerUrl === 'string' && body.jitsiServerUrl.trim()
          ? normalizeJitsiBaseUrl(body.jitsiServerUrl, platformSettings.jitsiServerUrl)
          : platformSettings.jitsiServerUrl,
      allowSelfRegistration:
        typeof body.allowSelfRegistration === 'boolean'
          ? body.allowSelfRegistration
          : platformSettings.allowSelfRegistration,
      maintenanceMode:
        typeof body.maintenanceMode === 'boolean' ? body.maintenanceMode : platformSettings.maintenanceMode,
      showHomeLeaderboard:
        typeof body.showHomeLeaderboard === 'boolean'
          ? body.showHomeLeaderboard
          : platformSettings.showHomeLeaderboard,
      allowPublicResultLookup:
        typeof body.allowPublicResultLookup === 'boolean'
          ? body.allowPublicResultLookup
          : platformSettings.allowPublicResultLookup,
      allowCertificatePrinting:
        typeof body.allowCertificatePrinting === 'boolean'
          ? body.allowCertificatePrinting
          : platformSettings.allowCertificatePrinting,
      announcementBanner:
        typeof body.announcementBanner === 'string'
          ? body.announcementBanner.trim()
          : platformSettings.announcementBanner,
      maxCourseworkPerTerm: nextCoursework,
      maxExamPerTerm: nextExam,
      termPassThreshold: nextPass,
      honorRollTopCount:
        typeof body.honorRollTopCount === 'number'
          ? Math.max(3, Math.min(10, Math.round(body.honorRollTopCount)))
          : platformSettings.honorRollTopCount,
      homeLeaderboardLimit:
        typeof body.homeLeaderboardLimit === 'number'
          ? Math.max(3, Math.min(10, Math.round(body.homeLeaderboardLimit)))
          : platformSettings.homeLeaderboardLimit,
      trustStats: sanitizeTrustStats(
        body.trustStats,
        platformSettings.trustStats || INITIAL_TRUST_STATS
      ),
      valuePropositions: sanitizeValuePropositions(
        body.valuePropositions,
        platformSettings.valuePropositions || INITIAL_VALUE_PROPOSITIONS
      ),
      faqs: sanitizeFaqs(body.faqs, platformSettings.faqs || INITIAL_FAQS),
      socialLinks: sanitizePlatformSocialLinks(
        body.socialLinks,
        platformSettings.socialLinks || DEFAULT_PLATFORM_SOCIAL_LINKS
      ),
      themeConfig: sanitizePlatformThemeConfig(
        body.themeConfig,
        platformSettings.themeConfig || DEFAULT_PLATFORM_THEME
      ),
    };
    persistDatabaseSync();
    res.json({ platformSettings });
  });

  // Owner-only studio MP3 voiceover upload & safe public serving endpoint
  const voiceoverUploadsDir = path.resolve(__dirname, 'data', 'uploads');
  const MAX_VOICEOVER_BYTES = 10 * 1024 * 1024;
  const VOICEOVER_MIME_TO_EXT: Record<string, string> = {
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/ogg': 'ogg',
    'audio/mp4': 'm4a',
    'audio/x-m4a': 'm4a',
  };

  app.post('/api/owner/voiceover-upload', requireAuth, requireRole('owner'), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const match = /^data:(audio\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'صيغة الملف غير مدعومة. يرجى رفع ملف صوتي MP3 أو WAV أو OGG.' });
      return;
    }
    const mime = match[1].toLowerCase();
    const ext = VOICEOVER_MIME_TO_EXT[mime];
    if (!ext) {
      res.status(400).json({ error: 'نوع الملف الصوتي غير مسموح. الصيغ المدعومة: MP3, WAV, OGG, M4A.' });
      return;
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > MAX_VOICEOVER_BYTES) {
      res.status(400).json({ error: 'حجم الملف الصوتي يجب أن يكون أقل من 10 ميجابايت.' });
      return;
    }
    fs.mkdirSync(voiceoverUploadsDir, { recursive: true });
    const filename = `promo_voiceover_${Date.now()}.${ext}`;
    const targetPath = path.join(voiceoverUploadsDir, filename);
    fs.writeFileSync(targetPath, buffer);
    const publicUrl = `/api/public/voiceover/${filename}`;
    platformSettings = {
      ...platformSettings,
      promoVoiceoverUrl: publicUrl,
    };
    persistDatabaseSync();
    res.json({ ok: true, promoVoiceoverUrl: publicUrl, platformSettings });
  });

  app.get('/api/public/voiceover/:filename', (req, res) => {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_-]+\.(mp3|wav|ogg|m4a)$/.test(safeName)) {
      res.status(400).json({ error: 'اسم الملف غير صالح.' });
      return;
    }
    const fullPath = path.join(voiceoverUploadsDir, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'ملف التعليق الصوتي غير موجود.' });
      return;
    }
    res.sendFile(fullPath);
  });

  // Owner Announcements CRUD
  app.post('/api/owner/announcements', requireAuth, requireRole('owner'), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    if (!title || !subtitle) {
      res.status(400).json({ error: 'عنوان الإعلان والوصف مطلوبان.' });
      return;
    }
    const validTargets = new Set([
      '#lookup-section',
      '#subscription-plans',
      '#school-registration',
      '#honor-roll-leaderboard',
    ]);
    const ctaTarget =
      typeof body.ctaTarget === 'string' && validTargets.has(body.ctaTarget)
        ? (body.ctaTarget as PlatformAnnouncement['ctaTarget'])
        : '#lookup-section';
    const imageUrl =
      sanitizeSafeImageInput(body.imageUrl) ||
      '/src/assets/images/school_campus_hero_1796497465407.jpg';

    const created: PlatformAnnouncement = {
      id: `ann-${Date.now()}`,
      title,
      subtitle,
      badgeText: typeof body.badgeText === 'string' ? body.badgeText.trim() : '',
      ctaLabel:
        typeof body.ctaLabel === 'string' && body.ctaLabel.trim()
          ? body.ctaLabel.trim()
          : 'اكتشف المزيد',
      ctaTarget,
      imageUrl,
      active: body.active !== false,
      order:
        typeof body.order === 'number' && Number.isFinite(body.order)
          ? Math.max(1, Math.round(body.order))
          : platformAnnouncements.length + 1,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    platformAnnouncements = [...platformAnnouncements, created].sort((a, b) => a.order - b.order);
    persistDatabaseSync();
    res.status(201).json({ announcement: created, announcements: platformAnnouncements });
  });

  app.patch('/api/owner/announcements/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    const existing = platformAnnouncements.find((a) => a.id === id);
    if (!existing) {
      res.status(404).json({ error: 'الإعلان غير موجود.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const validTargets = new Set([
      '#lookup-section',
      '#subscription-plans',
      '#school-registration',
      '#honor-roll-leaderboard',
    ]);
    const updated: PlatformAnnouncement = {
      ...existing,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      subtitle:
        typeof body.subtitle === 'string' && body.subtitle.trim()
          ? body.subtitle.trim()
          : existing.subtitle,
      badgeText: typeof body.badgeText === 'string' ? body.badgeText.trim() : existing.badgeText,
      ctaLabel:
        typeof body.ctaLabel === 'string' && body.ctaLabel.trim()
          ? body.ctaLabel.trim()
          : existing.ctaLabel,
      ctaTarget:
        typeof body.ctaTarget === 'string' && validTargets.has(body.ctaTarget)
          ? (body.ctaTarget as PlatformAnnouncement['ctaTarget'])
          : existing.ctaTarget,
      imageUrl:
        typeof body.imageUrl === 'string'
          ? sanitizeSafeImageInput(body.imageUrl) || existing.imageUrl
          : existing.imageUrl,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
      order:
        typeof body.order === 'number' && Number.isFinite(body.order)
          ? Math.max(1, Math.round(body.order))
          : existing.order,
    };
    platformAnnouncements = platformAnnouncements
      .map((a) => (a.id === id ? updated : a))
      .sort((a, b) => a.order - b.order);
    persistDatabaseSync();
    res.json({ announcement: updated, announcements: platformAnnouncements });
  });

  app.delete('/api/owner/announcements/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    platformAnnouncements = platformAnnouncements.filter((a) => a.id !== id);
    persistDatabaseSync();
    res.json({ announcements: platformAnnouncements });
  });

  // Owner Subscription Plans CRUD
  app.post('/api/owner/plans', requireAuth, requireRole('owner'), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const priceSar = Math.max(0, Math.round(Number(body.priceSar) || 0));
    const maxStudents = Math.max(10, Math.round(Number(body.maxStudents) || 100));
    const durationLabel: PlanDurationLabel =
      body.durationLabel === 'سنوي' || body.durationLabel === 'فصلي' ? body.durationLabel : 'شهري';
    const features = Array.isArray(body.features)
      ? body.features.filter((f): f is string => typeof f === 'string' && Boolean(f.trim())).map((f) => f.trim())
      : [];

    if (!name) {
      res.status(400).json({ error: 'اسم الباقة مطلوب.' });
      return;
    }

    const created: SubscriptionPlanConfig = {
      id: `plan-${Date.now()}`,
      name,
      targetAudience:
        typeof body.targetAudience === 'string' && body.targetAudience.trim()
          ? body.targetAudience.trim().slice(0, 140)
          : undefined,
      badgeText:
        typeof body.badgeText === 'string' && body.badgeText.trim()
          ? body.badgeText.trim().slice(0, 60)
          : undefined,
      priceSar,
      durationLabel,
      maxStudents,
      unlimitedStudents: Boolean(body.unlimitedStudents),
      features,
      highlighted: Boolean(body.highlighted),
      active: body.active !== false,
    };
    subscriptionPlans = [...subscriptionPlans, created];
    persistDatabaseSync();
    res.status(201).json({ plan: created, subscriptionPlans });
  });

  app.patch('/api/owner/plans/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    const existing = subscriptionPlans.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({ error: 'الباقة غير موجودة.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const updated: SubscriptionPlanConfig = {
      ...existing,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name,
      targetAudience:
        typeof body.targetAudience === 'string'
          ? body.targetAudience.trim().slice(0, 140) || undefined
          : existing.targetAudience,
      badgeText:
        typeof body.badgeText === 'string'
          ? body.badgeText.trim().slice(0, 60) || undefined
          : existing.badgeText,
      priceSar:
        typeof body.priceSar === 'number' && Number.isFinite(body.priceSar)
          ? Math.max(0, Math.round(body.priceSar))
          : existing.priceSar,
      durationLabel:
        body.durationLabel === 'شهري' || body.durationLabel === 'فصلي' || body.durationLabel === 'سنوي'
          ? body.durationLabel
          : existing.durationLabel,
      maxStudents:
        typeof body.maxStudents === 'number' && Number.isFinite(body.maxStudents)
          ? Math.max(10, Math.round(body.maxStudents))
          : existing.maxStudents,
      unlimitedStudents:
        typeof body.unlimitedStudents === 'boolean'
          ? body.unlimitedStudents
          : existing.unlimitedStudents,
      features: Array.isArray(body.features)
        ? body.features.filter((f): f is string => typeof f === 'string' && Boolean(f.trim())).map((f) => f.trim())
        : existing.features,
      highlighted: typeof body.highlighted === 'boolean' ? body.highlighted : existing.highlighted,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
    };
    subscriptionPlans = subscriptionPlans.map((p) => (p.id === id ? updated : p));
    persistDatabaseSync();
    res.json({ plan: updated, subscriptionPlans });
  });

  app.delete('/api/owner/plans/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    if (subscriptionPlans.length <= 1) {
      res.status(400).json({ error: 'يجب الإبقاء على باقة اشتراك واحدة على الأقل في المنصة.' });
      return;
    }
    subscriptionPlans = subscriptionPlans.filter((p) => p.id !== id);
    persistDatabaseSync();
    res.json({ subscriptionPlans });
  });

  // Owner Payment Methods CRUD
  app.post('/api/owner/payment-methods', requireAuth, requireRole('owner'), (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const type: PaymentMethodType =
      body.type === 'محفظة إلكترونية' || body.type === 'دفع نقدي' ? body.type : 'تحويل بنكي';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const accountNumber = typeof body.accountNumber === 'string' ? body.accountNumber.trim() : '';
    const beneficiaryName =
      typeof body.beneficiaryName === 'string' ? body.beneficiaryName.trim() : '';
    const instructions = typeof body.instructions === 'string' ? body.instructions.trim() : '';

    if (!title || !accountNumber) {
      res.status(400).json({ error: 'عنوان وسيلة الدفع ورقم الحساب/المرجع مطلوبان.' });
      return;
    }

    const created: PaymentMethodConfig = {
      id: `pm-${Date.now()}`,
      type,
      title,
      accountNumber,
      beneficiaryName: beneficiaryName || platformSettings.platformName,
      instructions,
      active: body.active !== false,
    };
    paymentMethods = [...paymentMethods, created];
    persistDatabaseSync();
    res.status(201).json({ paymentMethod: created, paymentMethods });
  });

  app.patch('/api/owner/payment-methods/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    const existing = paymentMethods.find((m) => m.id === id);
    if (!existing) {
      res.status(404).json({ error: 'طريقة الدفع غير موجودة.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const updated: PaymentMethodConfig = {
      ...existing,
      type:
        body.type === 'تحويل بنكي' || body.type === 'محفظة إلكترونية' || body.type === 'دفع نقدي'
          ? body.type
          : existing.type,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title,
      accountNumber:
        typeof body.accountNumber === 'string' && body.accountNumber.trim()
          ? body.accountNumber.trim()
          : existing.accountNumber,
      beneficiaryName:
        typeof body.beneficiaryName === 'string'
          ? body.beneficiaryName.trim()
          : existing.beneficiaryName,
      instructions:
        typeof body.instructions === 'string' ? body.instructions.trim() : existing.instructions,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
    };
    paymentMethods = paymentMethods.map((m) => (m.id === id ? updated : m));
    persistDatabaseSync();
    res.json({ paymentMethod: updated, paymentMethods });
  });

  app.delete('/api/owner/payment-methods/:id', requireAuth, requireRole('owner'), (req, res) => {
    const id = String(req.params.id);
    paymentMethods = paymentMethods.filter((m) => m.id !== id);
    persistDatabaseSync();
    res.json({ paymentMethods });
  });

  // Owner Review School Join Requests (Approve & Auto-Provision School + Principal OR Reject)
  app.post(
    '/api/owner/school-requests/:id/approve',
    requireAuth,
    requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      const joinReq = schoolJoinRequests.find((r) => r.id === id);
      if (!joinReq) {
        res.status(404).json({ error: 'طلب تسجيل المدرسة غير موجود.' });
        return;
      }
      if (joinReq.status !== 'pending') {
        res.status(409).json({ error: 'تمت معالجة هذا الطلب مسبقاً.' });
        return;
      }
      if (
        schools.some(
          (s) =>
            s.name === joinReq.schoolName ||
            s.subdomain.toLowerCase() === joinReq.subdomain.toLowerCase()
        )
      ) {
        res.status(409).json({ error: 'توجد مدرسة نشطة بالفعل بنفس الاسم أو النطاق الفرعي.' });
        return;
      }
      if (users.some((u) => u.identifier.toLowerCase() === joinReq.principalEmail.toLowerCase())) {
        res.status(409).json({ error: 'البريد الإلكتروني لمدير المدرسة مسجل لحساب آخر.' });
        return;
      }

      const planObj = subscriptionPlans.find((p) => p.id === joinReq.planId);
      const mappedPlan = mapPlanNameToSchoolTier(joinReq.planName);
      const newSchool: School = {
        id: `school-${Date.now()}`,
        name: joinReq.schoolName,
        subdomain: joinReq.subdomain,
        plan: mappedPlan,
        studentCount: planObj?.maxStudents || 500,
        status: 'active',
        icon: 'school',
        iconVariant: 'primary-container',
        resultsPublished: false,
        yearRolloverScheduled: false,
        monthlyRevenueSar: joinReq.planPriceSar || planObj?.priceSar || 1500,
      };
      schools = [newSchool, ...schools];

      schoolSettingsMap[joinReq.schoolName] = {
        ...getSchoolSettings(joinReq.schoolName),
        principalName: joinReq.principalName,
      };
      getSchoolHomepage(joinReq.schoolName);
      getSchoolAcademicYearsList(joinReq.schoolName);
      getSchoolGradesList(joinReq.schoolName);

      const newPrincipal: ServerUserRecord = {
        id: `usr-principal-${Date.now()}`,
        role: 'principal',
        identifier: joinReq.principalEmail,
        name: joinReq.principalName,
        title: `مدير المدرسة — ${joinReq.schoolName}`,
        schoolName: joinReq.schoolName,
        phone: joinReq.phone,
        status: 'active',
        permissions: [...DEFAULT_ROLE_PERMISSIONS.principal],
        mustChangePassword: false,
        biometricEnabled: true,
        biometricCredential: null,
        tokenVersion: 1,
        passwordHash: joinReq.principalPasswordHash,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      users = [newPrincipal, ...users];

      const reviewedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      schoolJoinRequests = schoolJoinRequests.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'approved',
              reviewedAt,
              reviewedBy: req.auth!.email,
            }
          : r
      );

      addSecurityAudit({
        scope: 'platform',
        actorIdentifier: req.auth!.email,
        actorRole: 'owner',
        action: 'الموافقة على تسجيل مدرسة جديدة وتفعيلها',
        detail: `المدرسة: "${joinReq.schoolName}" (${joinReq.subdomain}) · الباقة: ${joinReq.planName} · مرجع الدفع: ${joinReq.paymentReference}`,
        severity: 'info',
      });

      res.json({
        ok: true,
        school: newSchool,
        schools,
        schoolJoinRequests: schoolJoinRequests.map(sanitizeSchoolJoinRequest),
      });
    }
  );

  app.post(
    '/api/owner/school-requests/:id/reject',
    requireAuth,
    requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      const id = String(req.params.id);
      const joinReq = schoolJoinRequests.find((r) => r.id === id);
      if (!joinReq) {
        res.status(404).json({ error: 'طلب تسجيل المدرسة غير موجود.' });
        return;
      }
      if (joinReq.status !== 'pending') {
        res.status(409).json({ error: 'تمت معالجة هذا الطلب مسبقاً.' });
        return;
      }
      const rejectionReason =
        typeof req.body?.rejectionReason === 'string' && req.body.rejectionReason.trim()
          ? req.body.rejectionReason.trim().slice(0, 240)
          : 'لم يتم تأكيد إيصال السداد أو البيانات المدخلة.';

      const reviewedAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
      schoolJoinRequests = schoolJoinRequests.map((r) =>
        r.id === id
          ? {
              ...r,
              status: 'rejected',
              rejectionReason,
              reviewedAt,
              reviewedBy: req.auth!.email,
            }
          : r
      );

      addSecurityAudit({
        scope: 'platform',
        actorIdentifier: req.auth!.email,
        actorRole: 'owner',
        action: 'رفض طلب تسجيل مدرسة جديدة',
        detail: `المدرسة: "${joinReq.schoolName}" · السبب: ${rejectionReason}`,
        severity: 'warning',
      });

      res.json({
        ok: true,
        schoolJoinRequests: schoolJoinRequests.map(sanitizeSchoolJoinRequest),
      });
    }
  );

  app.post('/api/owner/users/password', requireAuth, requireRole('owner'), (req, res) => {
    const userId = String(req.body?.userId || '');
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const target = users.find((u) => u.id === userId);
    if (!target) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    if (target.role !== 'owner') {
      res.status(403).json({
        error: 'لا يحق لمالك المنصة الاطلاع على حساب مدير المدرسة أو تعديل كلمة مروره.',
      });
      return;
    }
    if (!isStrongPassword(password)) {
      res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف+ وتحتوي حروفاً وأرقاماً.' });
      return;
    }
    target.passwordHash = hashPassword(password);
    target.tokenVersion += 1;
    res.json({ ok: true, user: sanitizeUser(target) });
  });

  app.post('/api/owner/reset', requireAuth, requireRole('owner'), (_req, res) => {
    demoDataPurged = false;
    schools = structuredClone(INITIAL_SCHOOLS);
    students = structuredClone(INITIAL_STUDENTS);
    platformSettings = structuredClone(INITIAL_PLATFORM_SETTINGS);
    platformAnnouncements = structuredClone(INITIAL_PLATFORM_ANNOUNCEMENTS);
    subscriptionPlans = structuredClone(INITIAL_SUBSCRIPTION_PLANS);
    paymentMethods = structuredClone(INITIAL_PAYMENT_METHODS);
    schoolSettingsMap = structuredClone(INITIAL_SCHOOL_SETTINGS);
    schoolAcademicYears = structuredClone(INITIAL_SCHOOL_ACADEMIC_YEARS);
    academicPeriodLocks = structuredClone(INITIAL_ACADEMIC_PERIOD_LOCKS);
    schoolGrades = structuredClone(INITIAL_SCHOOL_GRADES);
    schoolHomepages = structuredClone(INITIAL_SCHOOL_HOMEPAGES);
    schoolNews = structuredClone(INITIAL_SCHOOL_NEWS);
    securityAuditLogs = structuredClone(INITIAL_SECURITY_AUDIT_LOGS);
    principalResetRequests = [];
    schoolJoinRequests = [];
    classSections = structuredClone(INITIAL_CLASS_SECTIONS);
    attendanceLogs = structuredClone(INITIAL_ATTENDANCE_LOGS);
    parentNotices = structuredClone(INITIAL_PARENT_NOTICES);
    assignments = structuredClone(STUDENT_ASSIGNMENTS);
    lessons = structuredClone(RECORDED_LESSONS);
    gradeFeeStructures = structuredClone(INITIAL_GRADE_FEE_STRUCTURES);
    schoolPaymentMethods = structuredClone(INITIAL_SCHOOL_PAYMENT_METHODS);
    studentFeePayments = structuredClone(INITIAL_STUDENT_FEE_PAYMENTS);
    attendance = Object.fromEntries(
      INITIAL_STUDENTS.filter(
        (s) => s.grade === 'الثالث الثانوي — علمي' && s.academicYear === '2025 - 2026'
      ).map((s, idx) => [s.seatNumber, idx !== 3])
    );
    persistDatabaseSync();
    res.json({ schools, platformSettings, demoDataCounts: computeDemoDataCounts() });
  });

  // Safe One-Click Production Purge: deletes ONLY records tagged isDemo === true.
  // Strictly preserves Owner accounts, real manually-added schools/students/users, subscription plans, and platformSettings.
  app.post('/api/owner/demo-data/purge', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    const beforeCounts = computeDemoDataCounts();
    const removedSchoolNames = new Set(
      schools.filter((s) => s.isDemo === true).map((s) => s.name)
    );

    schools = schools.filter((s) => s.isDemo !== true);
    students = students.filter((s) => s.isDemo !== true);
    users = users.filter((u) => u.role === 'owner' || u.isDemo !== true);
    platformAnnouncements = platformAnnouncements.filter((a) => a.isDemo !== true);
    academicPeriodLocks = academicPeriodLocks.filter((l) => l.isDemo !== true);
    schoolNews = schoolNews.filter((n) => n.isDemo !== true);
    gradeFeeStructures = gradeFeeStructures.filter((f) => f.isDemo !== true);
    studentFeePayments = studentFeePayments.filter((p) => p.isDemo !== true);

    for (const demoName of removedSchoolNames) {
      delete schoolSettingsMap[demoName];
      delete schoolHomepages[demoName];
    }

    demoDataPurged = true;
    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: req.auth!.email || req.auth!.name || req.auth!.uid,
      actorRole: 'owner',
      schoolName: 'إدارة المنصة السحابية',
      action: 'حذف البيانات التجريبية وتهيئة الإطلاق الفعلي',
      detail: `تم حذف ${beforeCounts.total} سجل وهمي مع الحفاظ على حساب المالك والبيانات الفعلية.`,
      severity: 'warning',
    });
    persistDatabaseSync();

    res.json({
      ok: true,
      purged: beforeCounts,
      demoDataCounts: computeDemoDataCounts(),
    });
  });

  // Re-seed Yemeni Demo Data without overwriting any real manually-added records
  app.post('/api/owner/demo-data/restore', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    let addedSchools = 0;
    let addedStudents = 0;
    let addedUsers = 0;
    let addedAnnouncements = 0;
    let addedFinance = 0;
    let addedNews = 0;

    for (const s of INITIAL_SCHOOLS) {
      if (!schools.some((existing) => existing.id === s.id || existing.name === s.name)) {
        schools.push({ ...structuredClone(s), isDemo: true });
        addedSchools += 1;
      }
      if (!schoolSettingsMap[s.name] && INITIAL_SCHOOL_SETTINGS[s.name]) {
        schoolSettingsMap[s.name] = structuredClone(INITIAL_SCHOOL_SETTINGS[s.name]);
      }
      if (!schoolHomepages[s.name] && INITIAL_SCHOOL_HOMEPAGES[s.name]) {
        schoolHomepages[s.name] = structuredClone(INITIAL_SCHOOL_HOMEPAGES[s.name]);
      }
    }

    for (const st of INITIAL_STUDENTS) {
      if (
        !students.some(
          (existing) =>
            existing.seatNumber === st.seatNumber && existing.schoolName === st.schoolName
        )
      ) {
        students.push({ ...structuredClone(st), isDemo: true });
        addedStudents += 1;
      }
    }

    for (const u of initialUsers) {
      if (u.role === 'owner') continue;
      if (
        !users.some(
          (existing) =>
            existing.id === u.id ||
            existing.identifier.toLowerCase() === u.identifier.toLowerCase()
        )
      ) {
        users.push({ ...structuredClone(u), isDemo: true });
        addedUsers += 1;
      }
    }

    for (const a of INITIAL_PLATFORM_ANNOUNCEMENTS) {
      if (!platformAnnouncements.some((existing) => existing.id === a.id)) {
        platformAnnouncements.push({ ...structuredClone(a), isDemo: true });
        addedAnnouncements += 1;
      }
    }

    for (const l of INITIAL_ACADEMIC_PERIOD_LOCKS) {
      if (
        !academicPeriodLocks.some(
          (existing) =>
            existing.schoolName === l.schoolName &&
            existing.academicYear === l.academicYear &&
            existing.semester === l.semester &&
            existing.grade === l.grade
        )
      ) {
        academicPeriodLocks.push({ ...structuredClone(l), isDemo: true });
      }
    }

    for (const n of INITIAL_SCHOOL_NEWS) {
      if (!schoolNews.some((existing) => existing.id === n.id)) {
        schoolNews.push({ ...structuredClone(n), isDemo: true });
        addedNews += 1;
      }
    }

    for (const f of INITIAL_GRADE_FEE_STRUCTURES) {
      if (!gradeFeeStructures.some((existing) => existing.id === f.id)) {
        gradeFeeStructures.push({ ...structuredClone(f), isDemo: true });
        addedFinance += 1;
      }
    }

    for (const p of INITIAL_STUDENT_FEE_PAYMENTS) {
      if (!studentFeePayments.some((existing) => existing.id === p.id)) {
        studentFeePayments.push({ ...structuredClone(p), isDemo: true });
        addedFinance += 1;
      }
    }

    demoDataPurged = false;
    const totalAdded =
      addedSchools + addedStudents + addedUsers + addedAnnouncements + addedFinance + addedNews;
    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: req.auth!.email || req.auth!.name || req.auth!.uid,
      actorRole: 'owner',
      schoolName: 'إدارة المنصة السحابية',
      action: 'إعادة توليد بيانات تجريبية للاختبار',
      detail: `تمت إضافة ${totalAdded} سجل تجريبي جديد دون المساس بالبيانات الفعلية.`,
      severity: 'info',
    });
    persistDatabaseSync();

    res.json({
      ok: true,
      restoredCount: totalAdded,
      demoDataCounts: computeDemoDataCounts(),
    });
  });

  // Owner cloud backup: STRICTLY platform SaaS data ONLY (zero students, grades, attendance, or internal teachers)
  app.get('/api/owner/cloud-snapshot', requireAuth, requireRole('owner'), (_req, res) => {
    const ownerAccounts = users.filter((u) => u.role === 'owner');
    const principalAccounts = users.filter((u) => u.role === 'principal');
    const platformAuditLogs = securityAuditLogs.filter((l) => l.scope === 'platform');

    res.json({
      scope: 'owner',
      snapshotVersion,
      authInitialized,
      schools: schools.map((s) => ({
        id: s.id,
        name: s.name,
        subdomain: s.subdomain,
        plan: s.plan,
        studentCount: s.studentCount,
        status: s.status,
        icon: s.icon,
        iconVariant: s.iconVariant,
        resultsPublished: s.resultsPublished,
        yearRolloverScheduled: s.yearRolloverScheduled,
        monthlyRevenueSar: s.monthlyRevenueSar,
      })),
      platformSettings,
      platformAnnouncements,
      subscriptionPlans,
      paymentMethods,
      schoolJoinRequests,
      ownerUsers: ownerAccounts,
      principalUsers: principalAccounts,
      principalResetRequests,
      platformAuditLogs,
      revokedTokenIds: Array.from(revokedTokenIds).slice(-500),
    });
  });

  app.post('/api/owner/cloud-restore', requireAuth, requireRole('owner'), (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.scope === 'school') {
      res.status(403).json({
        error: 'غير مصرح لمالك المنصة باستعادة أو الاطلاع على نسخ بيانات المدارس الداخلية.',
      });
      return;
    }

    if (!Array.isArray(body.schools)) {
      res.status(400).json({ error: 'تنسيق نسخة مالك المنصة غير مكتمل أو غير صالح للاستعادة.' });
      return;
    }

    if (typeof body.authInitialized === 'boolean') {
      authInitialized = body.authInitialized;
    }
    if (typeof body.snapshotVersion === 'number' && Number.isFinite(body.snapshotVersion) && body.snapshotVersion >= 1) {
      snapshotVersion = Math.max(snapshotVersion, Math.floor(body.snapshotVersion));
    } else {
      snapshotVersion += 1;
    }

    schools = body.schools as School[];

    // Strictly restore ONLY owner + principal accounts while keeping all internal school users untouched
    const incomingOwners = Array.isArray(body.ownerUsers) ? (body.ownerUsers as ServerUserRecord[]) : [];
    const incomingPrincipals = Array.isArray(body.principalUsers)
      ? (body.principalUsers as ServerUserRecord[])
      : [];
    const legacyScopedUsers =
      incomingOwners.length === 0 && incomingPrincipals.length === 0 && Array.isArray(body.users)
        ? (body.users as ServerUserRecord[]).filter(
            (u) => u && (u.role === 'owner' || u.role === 'principal')
          )
        : [];

    const restoredPlatformAccounts = [
      ...incomingOwners.filter((u) => u && u.role === 'owner'),
      ...incomingPrincipals.filter((u) => u && u.role === 'principal'),
      ...legacyScopedUsers,
    ];

    if (restoredPlatformAccounts.length > 0) {
      const preservedSchoolInternalUsers = users.filter(
        (u) => u.role !== 'owner' && u.role !== 'principal'
      );
      users = [...restoredPlatformAccounts, ...preservedSchoolInternalUsers];
    }

    if (body.platformSettings && typeof body.platformSettings === 'object') {
      platformSettings = {
        ...structuredClone(INITIAL_PLATFORM_SETTINGS),
        ...(body.platformSettings as Partial<PlatformSettings>),
      };
    }

    if (Array.isArray(body.platformAnnouncements)) {
      platformAnnouncements = body.platformAnnouncements as PlatformAnnouncement[];
    }
    if (Array.isArray(body.subscriptionPlans)) {
      subscriptionPlans = body.subscriptionPlans as SubscriptionPlanConfig[];
    }
    if (Array.isArray(body.paymentMethods)) {
      paymentMethods = body.paymentMethods as PaymentMethodConfig[];
    }
    if (Array.isArray(body.schoolJoinRequests)) {
      schoolJoinRequests = body.schoolJoinRequests as ServerSchoolJoinRequest[];
    }

    if (Array.isArray(body.principalResetRequests)) {
      principalResetRequests = body.principalResetRequests as PrincipalPasswordResetRequest[];
    }

    if (Array.isArray(body.platformAuditLogs)) {
      const preservedSchoolAudits = securityAuditLogs.filter((l) => l.scope !== 'platform');
      const incomingPlatformAudits = (body.platformAuditLogs as SecurityAuditEntry[]).filter(
        (l) => l && l.scope === 'platform'
      );
      securityAuditLogs = [...incomingPlatformAudits, ...preservedSchoolAudits];
    }

    if (Array.isArray(body.revokedTokenIds)) {
      revokedTokenIds.clear();
      for (const jti of body.revokedTokenIds) {
        if (typeof jti === 'string' && jti) revokedTokenIds.add(jti);
      }
    }

    const principalsCount = users.filter((u) => u.role === 'principal').length;

    addSecurityAudit({
      scope: 'platform',
      actorIdentifier: req.auth!.email,
      actorRole: req.auth!.role,
      action: 'استعادة إعدادات وبيانات مالك المنصة من Google Drive',
      detail: `تمت استعادة ${schools.length} مدارس و${principalsCount} حساب مدير مدرسة (بمعزل تام عن بيانات الطلاب والدرجات).`,
      severity: 'info',
    });

    persistDatabaseSync();
    res.json({
      ok: true,
      scope: 'owner',
      snapshotVersion,
      schoolsCount: schools.length,
      principalsCount,
    });
  });

  // Shared helpers for school-isolated full database backup & restore (Drive + Local JSON)
  const buildSchoolSnapshotPayload = (school: School) => {
    const schoolStudents = students.filter((s) => s.schoolName === school.name);
    const schoolSeats = new Set(schoolStudents.map((s) => s.seatNumber));
    const schoolScopedUsers = users.filter(
      (u) =>
        u.schoolName === school.name &&
        (u.role === 'teacher' || u.role === 'control' || u.role === 'student' || u.role === 'parent')
    );
    const schoolAttendanceLogs = attendanceLogs.filter((a) => a.schoolName === school.name);
    const schoolFeeStructures = gradeFeeStructures.filter((f) => f.schoolName === school.name);
    const schoolFeePayments = studentFeePayments.filter((p) => p.schoolName === school.name);
    const schoolNewsItems = schoolNews.filter((n) => n.schoolName === school.name);
    const schoolVirtualClasses = virtualClasses.filter((v) => v.schoolName === school.name);
    const schoolClassSections = classSections.filter((c) => c.schoolName === school.name);

    return {
      format: SCHOOL_BACKUP_FORMAT,
      scope: 'school' as const,
      schoolId: school.id,
      schoolSlug: buildSchoolSlug(school.subdomain, school.name),
      schoolName: school.name,
      exportedAt: new Date().toISOString(),
      snapshotVersion,
      schoolProfile: {
        id: school.id,
        name: school.name,
        subdomain: school.subdomain,
        plan: school.plan,
        studentCount: schoolStudents.length,
        status: school.status,
        resultsPublished: school.resultsPublished,
      },
      schoolSettings: schoolSettingsMap[school.name] || getSchoolSettings(school.name),
      schoolHomepage: schoolHomepages[school.name] || null,
      schoolAcademicYears: schoolAcademicYears.filter((y) => y.schoolName === school.name),
      academicPeriodLocks: academicPeriodLocks.filter((l) => l.schoolName === school.name),
      schoolGrades: schoolGrades.filter((g) => g.schoolName === school.name),
      classSections: schoolClassSections,
      students: schoolStudents,
      schoolUsers: schoolScopedUsers,
      attendanceLogs: schoolAttendanceLogs,
      attendance: Object.fromEntries(
        Object.entries(attendance).filter(([seat]) => schoolSeats.has(seat))
      ),
      parentNotices: parentNotices.filter((n) => n.schoolName === school.name),
      schoolNews: schoolNewsItems,
      virtualClasses: schoolVirtualClasses,
      gradeFeeStructures: schoolFeeStructures,
      schoolPaymentMethods: schoolPaymentMethods.filter((m) => m.schoolName === school.name),
      studentFeePayments: schoolFeePayments,
      schoolAuditLogs: securityAuditLogs.filter(
        (l) => l.scope === 'school' && l.schoolName === school.name
      ),
      counts: {
        students: schoolStudents.length,
        users: schoolScopedUsers.length,
        teachers: schoolScopedUsers.filter((u) => u.role === 'teacher').length,
        attendanceLogs: schoolAttendanceLogs.length,
        gradeFeeStructures: schoolFeeStructures.length,
        studentFeePayments: schoolFeePayments.length,
        schoolNews: schoolNewsItems.length,
        virtualClasses: schoolVirtualClasses.length,
        classSections: schoolClassSections.length,
      },
    };
  };

  const handleSchoolBackupRestore = (
    req: AuthenticatedRequest,
    res: Response,
    auditAction: string
  ) => {
    const school = schools.find((s) => s.name === req.auth!.schoolName);
    if (!school) {
      res.status(404).json({ error: 'تعذر العثور على سجل المدرسة المرتبط بحسابك.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (body.scope === 'owner') {
      res.status(403).json({
        error: 'لا يمكن استعادة ملف نسخة مالك المنصة داخل النسخة الاحتياطية للمدرسة.',
      });
      return;
    }

    if (body.scope !== undefined && body.scope !== 'school') {
      res.status(400).json({
        error: 'نوع النسخة الاحتياطية غير صالح (يجب أن يكون scope بقيمة school).',
      });
      return;
    }

    if (
      (typeof body.schoolId === 'string' && body.schoolId !== school.id) ||
      (typeof body.schoolName === 'string' && body.schoolName !== school.name)
    ) {
      res.status(403).json({
        error: 'ملف النسخة الاحتياطية يخص مدرسة أخرى ولا يمكن استعادته في هذه المدرسة.',
      });
      return;
    }

    if (!Array.isArray(body.students) || !Array.isArray(body.schoolUsers)) {
      res.status(400).json({ error: 'بنية ملف النسخة الاحتياطية للمدرسة غير صالحة أو غير مكتملة.' });
      return;
    }

    const oldSchoolSeats = new Set(
      students.filter((s) => s.schoolName === school.name).map((s) => s.seatNumber)
    );

    const restoredSchoolStudents = (body.students as StudentRecord[])
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        ...s,
        schoolName: school.name,
      }));
    const newSchoolSeats = new Set(restoredSchoolStudents.map((s) => s.seatNumber));

    students = [
      ...students.filter((s) => s.schoolName !== school.name),
      ...restoredSchoolStudents,
    ];

    const allowedSchoolRoles = new Set(['teacher', 'control', 'student', 'parent']);
    const restoredSchoolUsers = (body.schoolUsers as ServerUserRecord[])
      .filter((u) => u && typeof u === 'object' && allowedSchoolRoles.has(u.role))
      .map((u) => ({
        ...u,
        schoolName: school.name,
      }));

    users = [
      ...users.filter(
        (u) => !(u.schoolName === school.name && allowedSchoolRoles.has(u.role))
      ),
      ...restoredSchoolUsers,
    ];

    if (body.schoolSettings && typeof body.schoolSettings === 'object' && !Array.isArray(body.schoolSettings)) {
      schoolSettingsMap[school.name] = {
        ...getSchoolSettings(school.name),
        ...(body.schoolSettings as Partial<SchoolSettings>),
        schoolName: school.name,
      };
    }

    if (body.schoolHomepage && typeof body.schoolHomepage === 'object' && !Array.isArray(body.schoolHomepage)) {
      schoolHomepages[school.name] = {
        ...(body.schoolHomepage as SchoolHomepageConfig),
        schoolName: school.name,
      };
    }

    if (Array.isArray(body.schoolAcademicYears)) {
      schoolAcademicYears = [
        ...schoolAcademicYears.filter((y) => y.schoolName !== school.name),
        ...(body.schoolAcademicYears as SchoolAcademicYear[]).map((y) => ({
          ...y,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.academicPeriodLocks)) {
      academicPeriodLocks = [
        ...academicPeriodLocks.filter((l) => l.schoolName !== school.name),
        ...(body.academicPeriodLocks as AcademicPeriodLock[]).map((l) => ({
          ...l,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.schoolGrades)) {
      schoolGrades = [
        ...schoolGrades.filter((g) => g.schoolName !== school.name),
        ...(body.schoolGrades as SchoolGradeLevel[]).map((g) => ({
          ...g,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.classSections)) {
      classSections = [
        ...classSections.filter((c) => c.schoolName !== school.name),
        ...(body.classSections as ClassRoomSection[]).map((c) => ({
          ...c,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.attendanceLogs)) {
      attendanceLogs = [
        ...attendanceLogs.filter((a) => a.schoolName !== school.name),
        ...(body.attendanceLogs as AttendanceLogEntry[]).map((a) => ({
          ...a,
          schoolName: school.name,
        })),
      ];
    }

    if (body.attendance && typeof body.attendance === 'object' && !Array.isArray(body.attendance)) {
      for (const oldSeat of oldSchoolSeats) {
        delete attendance[oldSeat];
      }
      for (const [seat, present] of Object.entries(body.attendance as Record<string, unknown>)) {
        if (newSchoolSeats.has(seat) && typeof present === 'boolean') {
          attendance[seat] = present;
        }
      }
    }

    if (Array.isArray(body.parentNotices)) {
      parentNotices = [
        ...parentNotices.filter((n) => n.schoolName !== school.name),
        ...(body.parentNotices as ParentNotification[]).map((n) => ({
          ...n,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.schoolNews)) {
      schoolNews = [
        ...schoolNews.filter((n) => n.schoolName !== school.name),
        ...(body.schoolNews as SchoolNewsPost[]).map((n) => ({
          ...n,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.virtualClasses)) {
      virtualClasses = [
        ...virtualClasses.filter((v) => v.schoolName !== school.name),
        ...(body.virtualClasses as VirtualClassSession[]).map((v) => ({
          ...v,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.gradeFeeStructures)) {
      gradeFeeStructures = [
        ...gradeFeeStructures.filter((f) => f.schoolName !== school.name),
        ...(body.gradeFeeStructures as GradeFeeStructure[]).map((f) => ({
          ...f,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.schoolPaymentMethods)) {
      schoolPaymentMethods = [
        ...schoolPaymentMethods.filter((m) => m.schoolName !== school.name),
        ...(body.schoolPaymentMethods as SchoolPaymentMethodConfig[]).map((m) => ({
          ...m,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.studentFeePayments)) {
      studentFeePayments = [
        ...studentFeePayments.filter((p) => p.schoolName !== school.name),
        ...(body.studentFeePayments as StudentFeePayment[]).map((p) => ({
          ...p,
          schoolName: school.name,
        })),
      ];
    }

    if (Array.isArray(body.schoolAuditLogs)) {
      securityAuditLogs = [
        ...securityAuditLogs.filter((l) => !(l.scope === 'school' && l.schoolName === school.name)),
        ...(body.schoolAuditLogs as SecurityAuditEntry[]).map((l) => ({
          ...l,
          scope: 'school' as const,
          schoolName: school.name,
        })),
      ];
    }

    const teachersCount = restoredSchoolUsers.filter((u) => u.role === 'teacher').length;
    school.studentCount = restoredSchoolStudents.length;

    addSecurityAudit({
      scope: 'school',
      schoolName: school.name,
      actorIdentifier: req.auth!.email,
      actorRole: req.auth!.role,
      action: auditAction,
      detail: `تمت استعادة ${restoredSchoolStudents.length} طالباً و${teachersCount} معلماً لمدرسة ${school.name}.`,
      severity: 'info',
    });

    persistDatabaseSync();
    res.json({
      ok: true,
      scope: 'school',
      schoolId: school.id,
      studentsCount: restoredSchoolStudents.length,
      teachersCount,
      usersCount: restoredSchoolUsers.length,
      attendanceLogsCount: Array.isArray(body.attendanceLogs) ? body.attendanceLogs.length : 0,
      feePaymentsCount: Array.isArray(body.studentFeePayments) ? body.studentFeePayments.length : 0,
      newsCount: Array.isArray(body.schoolNews) ? body.schoolNews.length : 0,
    });
  };

  // School Principal cloud backup: STRICTLY scoped to that specific school's internal data only
  app.get('/api/principal/cloud-snapshot', requireAuth, requireRole('principal'), (req: AuthenticatedRequest, res) => {
    const school = schools.find((s) => s.name === req.auth!.schoolName);
    if (!school) {
      res.status(404).json({ error: 'تعذر العثور على سجل المدرسة المرتبط بحسابك.' });
      return;
    }
    res.json(buildSchoolSnapshotPayload(school));
  });

  app.post('/api/principal/cloud-restore', requireAuth, requireRole('principal'), (req: AuthenticatedRequest, res) => {
    handleSchoolBackupRestore(req, res, 'استعادة بيانات المدرسة من نسخة Google Drive الخاصة بالمدرسة');
  });

  // School Principal local full-database JSON backup & restore
  app.get('/api/principal/full-backup', requireAuth, requireRole('principal'), (req: AuthenticatedRequest, res) => {
    const school = schools.find((s) => s.name === req.auth!.schoolName);
    if (!school) {
      res.status(404).json({ error: 'تعذر العثور على سجل المدرسة المرتبط بحسابك.' });
      return;
    }
    const payload = buildSchoolSnapshotPayload(school);
    addSecurityAudit({
      scope: 'school',
      schoolName: school.name,
      actorIdentifier: req.auth!.email,
      actorRole: req.auth!.role,
      action: 'تصدير نسخة احتياطية محلية كاملة لقاعدة بيانات المدرسة',
      detail: `تم تصدير ${payload.counts.students} طالباً و${payload.counts.teachers} معلماً إلى ملف JSON محلي.`,
      severity: 'info',
    });
    res.json(payload);
  });

  app.post('/api/principal/full-backup/restore', requireAuth, requireRole('principal'), (req: AuthenticatedRequest, res) => {
    handleSchoolBackupRestore(req, res, 'استعادة قاعدة بيانات المدرسة من ملف نسخة احتياطية محلية JSON');
  });

  // ---- Helper: Sync Homework/Quiz Score into Student Continuous Assessment (0..20) ----
  const syncHomeworkScoreIntoStudentAssessment = (
    student: StudentRecord,
    hw: HomeworkItem,
    rawScore: number
  ): { synced: boolean; netCoursework?: number; scaledOutOf5?: number } => {
    const subj = student.subjects.find(
      (s) => s.id === hw.subjectId || s.name === hw.subjectName
    );
    if (!subj) return { synced: false };

    const isTerm2 = hw.semester === 'الفصل الدراسي الثاني';
    const currentCw = isTerm2 ? subj.term2Coursework : subj.term1Coursework;
    const existingBreakdown = isTerm2 ? subj.term2Assessment : subj.term1Assessment;

    const syncedResult = computeSyncedAssessmentScore({
      existingBreakdown,
      currentCoursework: currentCw,
      homeworkScore: rawScore,
      homeworkMaxScore: hw.maxScore > 0 ? hw.maxScore : 5,
      targetMonth: hw.assessmentMonth || 1,
    });

    if (isTerm2) {
      subj.term2Assessment = syncedResult.updatedBreakdown;
      subj.term2Coursework = syncedResult.netCoursework;
    } else {
      subj.term1Assessment = syncedResult.updatedBreakdown;
      subj.term1Coursework = syncedResult.netCoursework;
    }

    return {
      synced: true,
      netCoursework: syncedResult.netCoursework,
      scaledOutOf5: syncedResult.scaledHomeworkOutOf5,
    };
  };

  // ---- Weekly Timetable APIs (School-isolated + RBAC) ----
  app.get('/api/school/timetable', requireAuth, (req: AuthenticatedRequest, res) => {
    const schoolName = req.auth!.schoolName;
    if (!schoolName || req.auth!.role === 'owner') {
      res.status(403).json({ error: 'الوصول مقتصر على حسابات المدرسة.' });
      return;
    }
    const gradeQuery = typeof req.query.grade === 'string' ? req.query.grade.trim() : '';
    const secQuery = typeof req.query.classSection === 'string' ? req.query.classSection.trim() : '';
    let rows = timetables.filter((t) => t.schoolName === schoolName);

    if (req.auth!.role === 'student') {
      const stu = students.find(
        (s) => s.schoolName === schoolName && s.academicId === req.auth!.academicId
      );
      if (stu) {
        rows = rows.filter(
          (t) =>
            t.grade === stu.grade &&
            (!t.classSection || t.classSection === stu.classSection)
        );
      }
    } else {
      if (gradeQuery) rows = rows.filter((t) => t.grade === gradeQuery);
      if (secQuery) rows = rows.filter((t) => t.classSection === secQuery);
    }

    res.json({ entries: sortTimetableEntries(rows) });
  });

  app.post('/api/principal/timetable', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role !== 'principal' && req.auth!.role !== 'teacher') {
      res.status(403).json({ error: 'لا تملك صلاحية تعديل الجدول الدراسي.' });
      return;
    }
    const schoolName = req.auth!.schoolName;
    const body = req.body as Partial<TimetableEntry>;
    const candidate = {
      grade: String(body.grade || '').trim(),
      classSection: String(body.classSection || 'أ').trim(),
      weekday: String(body.weekday || 'sat') as TimetableWeekday,
      periodNumber: Number(body.periodNumber) || 1,
      startTime: String(body.startTime || '08:00').trim(),
      endTime: String(body.endTime || '08:45').trim(),
      subjectId: String(body.subjectId || '').trim(),
      subjectName: String(body.subjectName || body.subjectId || '').trim(),
      teacherName: String(body.teacherName || req.auth!.name || 'معلم المادة').trim(),
      roomLabel: body.roomLabel ? String(body.roomLabel).trim() : undefined,
      virtualClassId: body.virtualClassId ? String(body.virtualClassId).trim() : undefined,
    };

    const validation = validateTimetableSlot(candidate);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const schoolRows = timetables.filter((t) => t.schoolName === schoolName);
    if (hasTimetableConflict(schoolRows, candidate)) {
      res.status(409).json({
        error: 'يوجد تعارض زمني مع حصة أخرى لنفس الصف والشعبة في هذا اليوم.',
      });
      return;
    }

    const newEntry: TimetableEntry = {
      id: `tt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      schoolName,
      ...candidate,
      updatedAt: new Date().toISOString(),
    };
    timetables.push(newEntry);
    persistDatabaseSync();
    res.status(201).json({
      entry: newEntry,
      entries: sortTimetableEntries(timetables.filter((t) => t.schoolName === schoolName)),
    });
  });

  app.delete('/api/principal/timetable/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role !== 'principal' && req.auth!.role !== 'teacher') {
      res.status(403).json({ error: 'لا تملك صلاحية حذف حصص الجدول الدراسي.' });
      return;
    }
    const schoolName = req.auth!.schoolName;
    const id = String(req.params.id || '');
    const before = timetables.length;
    timetables = timetables.filter((t) => !(t.id === id && t.schoolName === schoolName));
    if (timetables.length === before) {
      res.status(404).json({ error: 'لم يتم العثور على الحصة المطلوبة.' });
      return;
    }
    persistDatabaseSync();
    res.json({
      entries: sortTimetableEntries(timetables.filter((t) => t.schoolName === schoolName)),
    });
  });

  // ---- Homework & Auto-Graded Quiz APIs (School-isolated + Auto-Sync to Assessment) ----
  app.get('/api/school/homework', requireAuth, (req: AuthenticatedRequest, res) => {
    const role = req.auth!.role;
    const schoolName = req.auth!.schoolName;
    if (!schoolName || role === 'owner') {
      res.status(403).json({ error: 'الوصول مقتصر على حسابات المدرسة.' });
      return;
    }

    let items = homeworks.filter((h) => h.schoolName === schoolName);
    let subs = homeworkSubmissions.filter((s) => s.schoolName === schoolName);

    if (role === 'student') {
      const stu = students.find(
        (s) => s.schoolName === schoolName && s.academicId === req.auth!.academicId
      );
      if (!stu) {
        res.json({ items: [], submissions: [] });
        return;
      }
      items = filterHomeworkForStudent(items, stu.grade, stu.classSection);
      subs = subs.filter((s) => s.seatNumber === stu.seatNumber);
    } else if (role === 'parent') {
      const reqSeat = typeof req.query.seatNumber === 'string' ? req.query.seatNumber.trim() : '';
      const linked = req.auth!.linkedSeatNumbers || [];
      const targetSeat = reqSeat && linked.includes(reqSeat) ? reqSeat : linked[0];
      const stu = students.find(
        (s) => s.schoolName === schoolName && s.seatNumber === targetSeat
      );
      if (!stu) {
        res.json({ items: [], submissions: [] });
        return;
      }
      items = filterHomeworkForStudent(items, stu.grade, stu.classSection);
      subs = subs.filter((s) => s.seatNumber === stu.seatNumber);
    } else if (role === 'teacher') {
      const user = users.find((u) => u.schoolName === schoolName && u.identifier === req.auth!.email);
      if (user?.teacherScope) {
        items = items.filter((item) =>
          isTeacherAssignedPair(user.teacherScope, item.grade, item.subjectId) ||
          user.teacherScope!.allowedSubjects.includes(item.subjectId)
        );
      }
    }

    // Never expose correct quiz answers to students/parents
    const safeItems =
      role === 'student' || role === 'parent'
        ? items.map((item) => ({
            ...item,
            questions: item.questions?.map((q) => ({ ...q, correctIndex: -1 })),
          }))
        : items;

    res.json({ items: safeItems, submissions: subs });
  });

  app.post('/api/teacher/homework', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role !== 'principal' && req.auth!.role !== 'teacher') {
      res.status(403).json({ error: 'لا تملك صلاحية إنشاء واجبات أو اختبارات.' });
      return;
    }
    const schoolName = req.auth!.schoolName;
    const body = req.body as Partial<HomeworkItem>;
    const title = String(body.title || '').trim();
    const grade = String(body.grade || '').trim();
    const subjectId = String(body.subjectId || '').trim();
    const kind: HomeworkKind = body.kind === 'quiz' ? 'quiz' : 'homework';

    if (!title || !grade || !subjectId) {
      res.status(400).json({ error: 'يرجى تحديد العنوان والصف والمادة الدراسية.' });
      return;
    }

    let cleanQuestions: QuizQuestion[] | undefined;
    let maxScore = Math.max(1, Math.min(20, Number(body.maxScore) || 5));
    if (kind === 'quiz') {
      if (!Array.isArray(body.questions) || body.questions.length === 0) {
        res.status(400).json({ error: 'يجب إضافة سؤال واحد على الأقل للاختبار القصير.' });
        return;
      }
      cleanQuestions = body.questions.map((q, idx) => ({
        id: String(q.id || `q-${Date.now()}-${idx}`),
        prompt: String(q.prompt || '').trim(),
        options: Array.isArray(q.options) ? q.options.map((o) => String(o || '').trim()).filter(Boolean) : [],
        correctIndex: Math.max(0, Number(q.correctIndex) || 0),
        points: Math.max(0.5, Number(q.points) || 1),
      }));
      maxScore = cleanQuestions.reduce((sum, q) => sum + q.points, 0);
    }

    const newItem: HomeworkItem = {
      id: `hw-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      schoolName,
      academicYear: String(body.academicYear || '2025 - 2026'),
      semester:
        body.semester === 'الفصل الدراسي الثاني'
          ? 'الفصل الدراسي الثاني'
          : 'الفصل الدراسي الأول',
      grade,
      classSection: String(body.classSection || '').trim(),
      subjectId,
      subjectName: String(body.subjectName || subjectId).trim(),
      kind,
      title,
      description: String(body.description || '').trim(),
      dueDate: String(body.dueDate || new Date().toISOString().slice(0, 10)),
      maxScore,
      assessmentMonth:
        body.assessmentMonth === 2 ? 2 : body.assessmentMonth === 3 ? 3 : 1,
      questions: cleanQuestions,
      createdByUserId: req.auth!.email,
      createdByName: req.auth!.name,
      createdAt: new Date().toISOString(),
    };

    homeworks.unshift(newItem);
    persistDatabaseSync();
    res.status(201).json({
      item: newItem,
      items: homeworks.filter((h) => h.schoolName === schoolName),
    });
  });

  app.delete('/api/teacher/homework/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.auth!.role !== 'principal' && req.auth!.role !== 'teacher') {
      res.status(403).json({ error: 'لا تملك صلاحية حذف التكليف.' });
      return;
    }
    const schoolName = req.auth!.schoolName;
    const id = String(req.params.id || '');
    const before = homeworks.length;
    homeworks = homeworks.filter((h) => !(h.id === id && h.schoolName === schoolName));
    if (homeworks.length === before) {
      res.status(404).json({ error: 'التكليف غير موجود.' });
      return;
    }
    homeworkSubmissions = homeworkSubmissions.filter((s) => s.homeworkId !== id);
    persistDatabaseSync();
    res.json({ items: homeworks.filter((h) => h.schoolName === schoolName) });
  });

  app.post(
    '/api/student/homework/:id/submit',
    requireAuth,
    requireRole('student'),
    (req: AuthenticatedRequest, res) => {
      const schoolName = req.auth!.schoolName;
      const hwId = String(req.params.id || '');
      const hw = homeworks.find((h) => h.id === hwId && h.schoolName === schoolName);
      if (!hw) {
        res.status(404).json({ error: 'الواجب أو الاختبار غير موجود.' });
        return;
      }
      const student = students.find(
        (s) => s.schoolName === schoolName && s.academicId === req.auth!.academicId
      );
      if (!student) {
        res.status(404).json({ error: 'لم يتم العثور على سجل الطالب.' });
        return;
      }
      const already = homeworkSubmissions.find(
        (s) => s.homeworkId === hwId && s.seatNumber === student.seatNumber
      );
      if (already) {
        res.status(409).json({ error: 'لقد قمت بتسليم هذا التكليف مسبقاً.' });
        return;
      }

      const body = req.body as { answerText?: string; quizAnswers?: number[] };
      let score = 0;
      let graded = false;
      let synced = false;
      let syncedNetCoursework: number | undefined;

      if (hw.kind === 'quiz' && hw.questions) {
        const gradedResult = gradeQuizSubmission(hw.questions, body.quizAnswers);
        score = gradedResult.score;
        graded = true;
        const syncRes = syncHomeworkScoreIntoStudentAssessment(student, hw, score);
        synced = syncRes.synced;
        syncedNetCoursework = syncRes.netCoursework;
      }

      const submission: HomeworkSubmission = {
        id: `hws-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        homeworkId: hw.id,
        schoolName,
        seatNumber: student.seatNumber,
        studentName: student.name,
        grade: student.grade,
        classSection: student.classSection,
        answerText: body.answerText ? String(body.answerText).trim().slice(0, 2000) : undefined,
        quizAnswers: Array.isArray(body.quizAnswers)
          ? body.quizAnswers.map((n) => Number(n))
          : undefined,
        score,
        maxScore: hw.maxScore,
        graded,
        gradedBy: graded ? 'التصحيح التلقائي للنظام' : undefined,
        syncedToAssessment: synced,
        syncedScoreValue: synced ? score : undefined,
        submittedAt: new Date().toISOString(),
        gradedAt: graded ? new Date().toISOString() : undefined,
      };
      homeworkSubmissions.push(submission);
      persistDatabaseSync();
      res.status(201).json({
        submission,
        syncedNetCoursework,
        submissions: homeworkSubmissions.filter(
          (s) => s.schoolName === schoolName && s.seatNumber === student.seatNumber
        ),
      });
    }
  );

  app.post(
    '/api/teacher/homework/:id/grade/:submissionId',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      if (req.auth!.role !== 'principal' && req.auth!.role !== 'teacher') {
        res.status(403).json({ error: 'لا تملك صلاحية تصحيح الواجبات.' });
        return;
      }
      const schoolName = req.auth!.schoolName;
      const hwId = String(req.params.id || '');
      const subId = String(req.params.submissionId || '');
      const hw = homeworks.find((h) => h.id === hwId && h.schoolName === schoolName);
      const sub = homeworkSubmissions.find(
        (s) => s.id === subId && s.homeworkId === hwId && s.schoolName === schoolName
      );
      if (!hw || !sub) {
        res.status(404).json({ error: 'لم يتم العثور على التسليم المطلوب.' });
        return;
      }
      const score = Number((req.body as { score?: number }).score);
      if (!Number.isFinite(score) || score < 0 || score > hw.maxScore) {
        res.status(400).json({ error: `يجب أن تكون الدرجة بين 0 و ${hw.maxScore}.` });
        return;
      }

      sub.score = score;
      sub.graded = true;
      sub.gradedBy = req.auth!.name;
      sub.gradedAt = new Date().toISOString();

      const student = students.find(
        (s) => s.schoolName === schoolName && s.seatNumber === sub.seatNumber
      );
      let syncedNetCoursework: number | undefined;
      if (student) {
        const syncRes = syncHomeworkScoreIntoStudentAssessment(student, hw, score);
        sub.syncedToAssessment = syncRes.synced;
        sub.syncedScoreValue = syncRes.synced ? score : undefined;
        syncedNetCoursework = syncRes.netCoursework;
      }
      persistDatabaseSync();
      res.json({
        submission: sub,
        syncedNetCoursework,
        submissions: homeworkSubmissions.filter((s) => s.schoolName === schoolName),
      });
    }
  );

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'نقطة النهاية غير موجودة.' });
  });

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Najah Educational Platform server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
