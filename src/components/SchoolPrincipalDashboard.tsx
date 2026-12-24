import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Search, ShieldAlert, Unlock } from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import { emitSaveFeedback } from '../utils/feedbackBus';
import type {
  AcademicPeriodLock,
  AcademicSemester,
  AttendanceLogEntry,
  AuthSession,
  ClassRoomSection,
  GradeFeeStructure,
  GradeLeaderboardGroup,
  GuardianInfo,
  ManagedUser,
  ParentNotification,
  PermissionKey,
  School,
  SchoolAcademicYear,
  SchoolGradeLevel,
  SchoolHomepageConfig,
  SchoolNewsCategory,
  SchoolNewsPost,
  SchoolPaymentMethodConfig,
  SchoolSettings,
  SecurityAuditEntry,
  StudentAdmissionType,
  StudentAttachment,
  StudentEnrollmentStatus,
  StudentEvaluation,
  StudentFeePayment,
  StudentFinanceSummary,
  StudentRecord,
  SubjectCatalogItem,
  TeacherGradeSubjectPair,
  TeacherScopeAssignment,
  UserRole,
  VirtualClassSession,
  VirtualClassStatus,
} from '../types';
import { matchesStudentSmartSearch } from '../utils/arabicSearch';
import { normalizeTeacherPairs } from '../utils/assessmentCalc';
import { evaluateSubject } from '../utils/grading';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_LABELS_AR,
  hasGradeManagementAccess,
  hasPermission,
  type PermissionMeta,
} from '../utils/permissions';
import { AcademicRostersReportsView } from './AcademicRostersReportsView';
import { BiometricEnrollCard } from './BiometricEnrollCard';
import { BrandLogo } from './BrandLogo';
import { DashboardShell, type DashboardNavCategory, type DashboardQuickAction } from './DashboardShell';
import { WeeklyTimetableManager } from './WeeklyTimetableManager';
import { StudentIdCardDirectory } from './StudentIdCard';
import { HomeworkQuizManager } from './HomeworkQuizManager';
import { CloudPersistenceCard } from './CloudPersistenceCard';
import { DriveBackupController } from './DriveBackupController';
import { AIChatSettingsPanel } from './AIChatSettingsPanel';
import { SmartAttendanceScanner } from './SmartAttendanceScanner';
import { DailyDiaryPanel } from './DailyDiaryPanel';
import { ATTENDANCE_MODES, sanitizeAttendanceMode } from '../utils/operationsUtils';
import type { AttendanceMode, DailyDiaryEntry } from '../types';
import { PrincipalFinanceTab } from './PrincipalFinanceTab';
import { PrincipalNotificationsTab } from './PrincipalNotificationsTab';
import { PrincipalSiteBuilderTab } from './PrincipalSiteBuilderTab';
import { PrincipalAdmissionsInbox } from './PrincipalAdmissionsInbox';
import { RapidGradeEntryWorkspace } from './RapidGradeEntryWorkspace';
import { VirtualClassroom } from './VirtualClassroom';
import {
  buildSchoolBackupFilename,
  validateSchoolBackupPayload,
  type SchoolFullBackupCounts,
  type SchoolFullBackupPayload,
} from '../utils/platformEnhancements';

interface SchoolPrincipalDashboardProps {
  token: string;
  session: AuthSession;
  onSessionUpdate?: (updated: AuthSession) => void;
  onAuthError: (status: number, message: string) => void;
  onLogout: () => void;
  onOpenSchoolSite?: (slug: string) => void;
}

interface PrincipalDashboardData {
  school: School;
  schoolSettings: SchoolSettings;
  homepageConfig: SchoolHomepageConfig;
  schoolNews: SchoolNewsPost[];
  academicYears: SchoolAcademicYear[];
  academicPeriodLocks?: AcademicPeriodLock[];
  gradeLevels: SchoolGradeLevel[];
  subjectCatalog: SubjectCatalogItem[];
  gradingRules: {
    maxCourseworkPerTerm: number;
    maxExamPerTerm: number;
    termPassThreshold: number;
    honorRollTopCount: number;
  };
  students: StudentRecord[];
  allStudents?: StudentRecord[];
  evaluations: Record<string, StudentEvaluation>;
  classSections: ClassRoomSection[];
  virtualClasses: VirtualClassSession[];
  jitsiServerUrl: string;
  schoolUsers: ManagedUser[];
  teachers: { id: string; name: string; subject: string; classes: string; status: string }[];
  attendanceLogs: AttendanceLogEntry[];
  dailyDiaryEntries?: DailyDiaryEntry[];
  parentNotices: ParentNotification[];
  leaderboards: GradeLeaderboardGroup[];
  securityAuditLogs: SecurityAuditEntry[];
  availablePermissions: PermissionMeta[];
  currentPermissions: PermissionKey[];
  canManageGrades?: boolean;
  biometricRegistered: boolean;
  gradeFeeStructures: GradeFeeStructure[];
  schoolPaymentMethods: SchoolPaymentMethodConfig[];
  studentFeePayments: StudentFeePayment[];
  financeSummaries: Record<string, StudentFinanceSummary>;
}

type PrincipalNav =
  | 'overview'
  | 'academic'
  | 'timetable'
  | 'students'
  | 'admissions'
  | 'id-cards'
  | 'classes'
  | 'virtual-classes'
  | 'homework'
  | 'accounts'
  | 'grades'
  | 'rosters'
  | 'attendance'
  | 'finance'
  | 'notifications'
  | 'site'
  | 'security'
  | 'settings';

const ENROLLMENT_LABELS: Record<StudentEnrollmentStatus, string> = {
  active: 'منتظم بالدراسة',
  transferred: 'منقول',
  suspended: 'موقوف مؤقتاً',
};

const SCHOOL_IMAGE_PRESETS = [
  {
    label: 'واجهة الحرم المدرسي الرئيسية',
    url: '/src/assets/images/school_campus_hero_1796497465407.jpg',
  },
  {
    label: 'مختبر العلوم والتقنية المتطور',
    url: '/src/assets/images/school_science_lab_1796497466613.jpg',
  },
  {
    label: 'حفل تكريم الأوائل والتفوق',
    url: '/src/assets/images/school_awards_ceremony_1796497466681.jpg',
  },
];

const NEWS_CATEGORIES: SchoolNewsCategory[] = [
  'أخبار المدرسة',
  'تعاميم إدارية',
  'أنشطة وفعاليات',
  'جدول اختبارات',
  'إنجازات وتكريم',
];

const ALLOWED_FILE_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function readFileAsAttachment(
  file: File,
  documentType: StudentAttachment['documentType']
): Promise<StudentAttachment> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_FILE_TYPES.has(file.type.toLowerCase())) {
      reject(new Error(`نوع الملف "${file.name}" غير مدعوم. المسموح: PDF أو PNG/JPG/WEBP.`));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error(`حجم الملف "${file.name}" يتجاوز الحد المسموح (2 ميجابايت).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error(`تعذر قراءة الملف "${file.name}".`));
        return;
      }
      resolve({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: file.name,
        mimeType: file.type.toLowerCase(),
        sizeBytes: file.size,
        documentType,
        uploadedAt: new Date().toISOString().slice(0, 10),
        dataUrl,
      });
    };
    reader.onerror = () => reject(new Error(`فشل قراءة الملف "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export const SchoolPrincipalDashboard: React.FC<SchoolPrincipalDashboardProps> = ({
  token,
  session,
  onSessionUpdate,
  onAuthError,
  onLogout,
  onOpenSchoolSite,
}) => {
  const [data, setData] = useState<PrincipalDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<PrincipalNav>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [pendingAdmissionsCount, setPendingAdmissionsCount] = useState(0);

  // Students tab filters & modals
  const [studentQuery, setStudentQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);

  // Full local school database JSON backup & restore
  const [localBackupBusy, setLocalBackupBusy] = useState(false);
  const [localRestoreBusy, setLocalRestoreBusy] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    payload: SchoolFullBackupPayload;
    summary: SchoolFullBackupCounts;
  } | null>(null);
  const [localBackupError, setLocalBackupError] = useState('');

  // Full Student + Guardian Registration Form (incl. New/Transferred & Files)
  const [regForm, setRegForm] = useState({
    name: '',
    seatNumber: '',
    academicId: '',
    nationalId: '',
    birthDate: '2009-04-12',
    birthPlace: 'صنعاء',
    gender: 'ذكر' as 'ذكر' | 'أنثى',
    nationality: 'يمني',
    bloodType: 'O+',
    address: '',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    studentPhone: '',
    medicalNotes: '',
    photoDataUrl: '',
    studentPassword: '',
    admissionType: 'مستجد' as StudentAdmissionType,
    previousSchoolName: '',
    previousAcademicYear: '2024 - 2025',
    transferApprovalNumber: '',
    transferReason: '',
    guardianName: '',
    guardianRelation: 'الأب' as GuardianInfo['relation'],
    guardianNationalId: '',
    guardianPhone: '',
    guardianAltPhone: '',
    guardianEmail: '',
    guardianAddress: '',
    guardianJob: '',
    createParentAccount: true,
    parentPassword: '',
  });
  const [regAttachType, setRegAttachType] = useState<StudentAttachment['documentType']>('شهادة انتقال');
  const [regAttachments, setRegAttachments] = useState<StudentAttachment[]>([]);

  // Selected Student Edit Dossier Form
  const [editStudentDraft, setEditStudentDraft] = useState<StudentRecord | null>(null);

  // Academic Years & Grade Levels
  const [newYearForm, setNewYearForm] = useState({
    label: '2026 - 2027',
    startDate: '2026-09-01',
    endDate: '2027-06-15',
    isActive: false,
  });
  const [newGradeForm, setNewGradeForm] = useState({
    name: '',
    stage: 'الثانوية' as SchoolGradeLevel['stage'],
    order: 4,
  });

  // Classroom modal state
  const [addClassOpen, setAddClassOpen] = useState(false);
  const [newClass, setNewClass] = useState({
    grade: 'الثالث الثانوي — علمي',
    sectionName: 'ج',
    homeroomTeacher: 'أ. طارق بن سليمان الحربي',
    capacity: 30,
    roomCode: 'B208',
    dailyPeriods: 7,
    virtualRoomEnabled: true,
  });

  // Virtual Classes (LiveKit) state
  const [createVcOpen, setCreateVcOpen] = useState(false);
  const [activeMonitorVc, setActiveMonitorVc] = useState<VirtualClassSession | null>(null);
  const [newVcForm, setNewVcForm] = useState({
    subjectId: 'physics',
    grade: 'الثالث الثانوي — علمي',
    classSection: 'أ',
    teacherName: 'أ. طارق بن سليمان الحربي',
    title: '',
    description: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    startTime: '11:00',
    durationMinutes: 45,
    allowStudentMicOnEntry: false,
    allowStudentCameraOnEntry: false,
    startImmediately: true,
  });

  // School Account + Permissions + Teacher Scope creation & editing
  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [newAccount, setNewAccount] = useState<{
    role: UserRole;
    name: string;
    identifier: string;
    title: string;
    phone: string;
    password: string;
    linkedSeatNumbersText: string;
    permissions: PermissionKey[];
    allowedSubjects: string[];
    allowedGrades: string[];
    allowedSections: string[];
    assignments: TeacherGradeSubjectPair[];
    canEditAssessment: boolean;
    mustChangePassword: boolean;
    biometricEnabled: boolean;
  }>({
    role: 'teacher',
    name: '',
    identifier: '',
    title: '',
    phone: '',
    password: '',
    linkedSeatNumbersText: '',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.teacher],
    allowedSubjects: ['physics'],
    allowedGrades: ['الثالث الثانوي — علمي'],
    allowedSections: ['أ', 'ب'],
    assignments: [{ grade: 'الثالث الثانوي — علمي', subjectId: 'physics' }],
    canEditAssessment: false,
    mustChangePassword: false,
    biometricEnabled: true,
  });
  const [newPairGrade, setNewPairGrade] = useState('');
  const [newPairSubjectId, setNewPairSubjectId] = useState('math');
  const [editPairGrade, setEditPairGrade] = useState('');
  const [editPairSubjectId, setEditPairSubjectId] = useState('math');
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editUserPermissions, setEditUserPermissions] = useState<PermissionKey[]>([]);
  const [editUserPassword, setEditUserPassword] = useState('');
  const [editTeacherScope, setEditTeacherScope] = useState<TeacherScopeAssignment>({
    allowedSubjects: [],
    allowedGrades: [],
    allowedSections: [],
    assignments: [],
    canEditAssessment: false,
  });
  const [editUserBiometricEnabled, setEditUserBiometricEnabled] = useState(true);
  const [revokeUserBiometric, setRevokeUserBiometric] = useState(false);

  // Grades editing controls (require Year + Semester + Grade before loading workspace)
  const [selectedSubjectId, setSelectedSubjectId] = useState('physics');
  const [gradeEntryYear, setGradeEntryYear] = useState('');
  const [gradeEntrySemester, setGradeEntrySemester] = useState<AcademicSemester | ''>('');
  const [gradeEntryGrade, setGradeEntryGrade] = useState('');
  const [gradeEntrySearch, setGradeEntrySearch] = useState('');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');

  // Attendance & Parent Notice Forms
  const [attendanceSeat, setAttendanceSeat] = useState('');
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceLogEntry['status']>('حاضر');
  const [attendanceDelta, setAttendanceDelta] = useState(0);
  const [attendanceNote, setAttendanceNote] = useState('');

  const [noticeSeat, setNoticeSeat] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<ParentNotification['category']>('أكاديمي');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');

  // School Subdomain Homepage
  const [homepageDraft, setHomepageDraft] = useState<SchoolHomepageConfig | null>(null);

  // School Comprehensive Settings Draft
  const [settingsDraft, setSettingsDraft] = useState<SchoolSettings | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<PrincipalDashboardData>('/api/principal/dashboard', {}, token);
      setData(res);
      setSettingsDraft(res.schoolSettings);
      setHomepageDraft(res.homepageConfig);
      if (res.students[0]) {
        setAttendanceSeat((prev) => prev || res.students[0].seatNumber);
        setNoticeSeat((prev) => prev || res.students[0].seatNumber);
      }
      if (res.gradeLevels[0]) {
        setRegForm((prev) => ({
          ...prev,
          grade: res.gradeLevels.some((g) => g.name === prev.grade) ? prev.grade : res.gradeLevels[0].name,
        }));
        setNewClass((prev) => ({
          ...prev,
          grade: res.gradeLevels.some((g) => g.name === prev.grade) ? prev.grade : res.gradeLevels[0].name,
        }));
      }
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    let active = true;
    apiFetch<{ pendingCount?: number }>('/api/principal/admissions', {}, token, { silent: true })
      .then((res) => {
        if (active && typeof res?.pendingCount === 'number') {
          setPendingAdmissionsCount(res.pendingCount);
        }
      })
      .catch(() => {
        // non-blocking badge count fetch
      });
    return () => {
      active = false;
    };
  }, [token]);

  const students = useMemo(() => data?.students ?? [], [data]);
  const allSchoolStudents = useMemo(
    () => (data?.allStudents && data.allStudents.length > 0 ? data.allStudents : students),
    [data, students]
  );
  const schoolUsers = useMemo(() => data?.schoolUsers ?? [], [data]);
  const classSections = useMemo(() => data?.classSections ?? [], [data]);
  const academicYears = useMemo(() => data?.academicYears ?? [], [data]);
  const academicPeriodLocks = useMemo(() => data?.academicPeriodLocks ?? [], [data]);
  const gradeLevels = useMemo(() => data?.gradeLevels ?? [], [data]);
  const subjectCatalog = useMemo(() => data?.subjectCatalog ?? [], [data]);
  const availablePermissions = useMemo(() => data?.availablePermissions ?? [], [data]);
  const perms = data?.currentPermissions ?? [];

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim();
    return students.filter((s) => {
      const matchGrade = gradeFilter === 'all' || s.grade === gradeFilter;
      const matchQ =
        !q ||
        s.name.includes(q) ||
        s.seatNumber.includes(q) ||
        s.nationalId.includes(q) ||
        s.guardian.name.includes(q) ||
        s.guardian.phone.includes(q);
      return matchGrade && matchQ;
    });
  }, [students, gradeFilter, studentQuery]);

  const gradeOptions = useMemo(() => {
    const fromCatalog = gradeLevels.filter((g) => g.active).map((g) => g.name);
    const fromStudents = allSchoolStudents.map((s) => s.grade);
    return Array.from(new Set([...fromCatalog, ...fromStudents]));
  }, [gradeLevels, allSchoolStudents]);

  const sectionOptions = useMemo(() => {
    const fromSections = classSections.map((c) => c.sectionName);
    return Array.from(new Set(['أ', 'ب', 'ج', 'د', ...fromSections]));
  }, [classSections]);

  const subjectOptions = useMemo(() => {
    if (subjectCatalog.length > 0) return subjectCatalog;
    const first = students[0];
    return first ? first.subjects.map((s) => ({ id: s.id, name: s.name })) : [{ id: 'physics', name: 'الفيزياء' }];
  }, [subjectCatalog, students]);

  const atRiskStudents = useMemo(() => {
    if (!data) return [];
    return students
      .map((st) => {
        const ev = data.evaluations[st.seatNumber];
        const lowAttendance = st.attendanceRate < 85;
        const failed = Boolean(ev?.hasFailedSubject);
        if (!failed && !lowAttendance) return null;
        return { student: st, evaluation: ev, lowAttendance, failed };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [students, data]);

  const kpis = useMemo(() => {
    const avgAttendance =
      students.length > 0
        ? Math.round(students.reduce((acc, s) => acc + s.attendanceRate, 0) / students.length)
        : 100;
    const avgBehavior =
      students.length > 0
        ? Math.round(students.reduce((acc, s) => acc + s.behaviorScore, 0) / students.length)
        : 100;
    const failingCount = Object.values(data?.evaluations ?? {}).filter((e) => e.hasFailedSubject).length;
    const honorCount = Object.values(data?.evaluations ?? {}).filter((e) => e.topRank !== null).length;
    return { avgAttendance, avgBehavior, failingCount, honorCount };
  }, [students, data]);

  if (loading || !data || !settingsDraft || !homepageDraft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري تحميل لوحة تحكم مدير المدرسة الشاملة...
      </div>
    );
  }

  const canManageStudents = hasPermission(perms, 'manage_students');
  const canManageClasses = hasPermission(perms, 'manage_classes');
  const canManageYears = hasPermission(perms, 'manage_academic_years');
  const canManageAccounts = hasPermission(perms, 'manage_accounts');
  const canManageSettings = hasPermission(perms, 'manage_school_settings');
  const canManageNews = hasPermission(perms, 'manage_school_news');
  const canManageBiometrics = hasPermission(perms, 'manage_biometrics');
  const canEditGrades = hasGradeManagementAccess(
    session.role,
    perms,
    data.canManageGrades ?? session.canManageGrades
  );
  const canPublish = hasPermission(perms, 'publish_results');
  const canAttendance = hasPermission(perms, 'manage_attendance');
  const canCommunicate = hasPermission(perms, 'communicate_parents');
  const canManageVirtualClasses = hasPermission(perms, 'manage_virtual_classes');

  const showMessage = (msg: string) => {
    setErrorBanner('');
    setNotice(msg);
  };

  const showError = (msg: string) => {
    setNotice('');
    setErrorBanner(msg);
  };

  const showValidationError = (msg: string) => {
    showError(msg);
    emitSaveFeedback('error', msg);
  };

  const handleRegAttachmentFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorBanner('');
    try {
      const remaining = Math.max(0, 5 - regAttachments.length);
      if (files.length > remaining) {
        showValidationError('الحد الأقصى للمرفقات هو 5 ملفات للطالب.');
        return;
      }
      const parsed = await Promise.all(files.map((f) => readFileAsAttachment(f, regAttachType)));
      setRegAttachments((prev) => [...prev, ...parsed]);
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'تعذر إرفاق الملف.');
    } finally {
      e.target.value = '';
    }
  };

  const handleEditAttachmentFiles = async (
    e: React.ChangeEvent<HTMLInputElement>,
    docType: StudentAttachment['documentType']
  ) => {
    if (!editStudentDraft) return;
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorBanner('');
    try {
      const existing = editStudentDraft.transferAttachments || [];
      if (existing.length + files.length > 5) {
        showValidationError('الحد الأقصى للمرفقات هو 5 ملفات للطالب.');
        return;
      }
      const parsed = await Promise.all(files.map((f) => readFileAsAttachment(f, docType)));
      setEditStudentDraft({
        ...editStudentDraft,
        transferAttachments: [...existing, ...parsed],
      });
    } catch (err) {
      showValidationError(err instanceof Error ? err.message : 'تعذر إرفاق الملف.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRegisterStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (regForm.admissionType === 'منقول') {
      if (!regForm.previousSchoolName.trim()) {
        showValidationError('يرجى إدخال اسم المدرسة السابقة للطالب المنقول.');
        return;
      }
      if (regAttachments.length === 0) {
        showValidationError('يرجى إرفاق ملف واحد على الأقل (شهادة انتقال أو بيان درجات) للطالب المنقول.');
        return;
      }
    }
    try {
      const res = await apiFetch<{
        student: StudentRecord;
        students: StudentRecord[];
        schoolUsers: ManagedUser[];
      }>(
        '/api/principal/students',
        {
          method: 'POST',
          body: JSON.stringify({
            name: regForm.name,
            seatNumber: regForm.seatNumber,
            academicId: regForm.academicId,
            nationalId: regForm.nationalId,
            birthDate: regForm.birthDate,
            birthPlace: regForm.birthPlace,
            gender: regForm.gender,
            nationality: regForm.nationality,
            bloodType: regForm.bloodType,
            address: regForm.address,
            grade: regForm.grade,
            classSection: regForm.classSection,
            studentPhone: regForm.studentPhone,
            photoDataUrl: regForm.gender === 'ذكر' ? regForm.photoDataUrl || undefined : undefined,
            medicalNotes: regForm.medicalNotes,
            studentPassword: regForm.studentPassword,
            admissionType: regForm.admissionType,
            previousSchoolName: regForm.previousSchoolName,
            previousAcademicYear: regForm.previousAcademicYear,
            transferApprovalNumber: regForm.transferApprovalNumber,
            transferReason: regForm.transferReason,
            transferAttachments: regAttachments,
            createParentAccount: regForm.createParentAccount,
            parentPassword: regForm.parentPassword,
            guardian: {
              name: regForm.guardianName,
              relation: regForm.guardianRelation,
              nationalId: regForm.guardianNationalId,
              phone: regForm.guardianPhone,
              altPhone: regForm.guardianAltPhone,
              email: regForm.guardianEmail,
              address: regForm.guardianAddress || regForm.address,
              job: regForm.guardianJob,
            },
          }),
        },
        token
      );
      await loadDashboard();
      showMessage(
        `تم تسجيل الطالب (${res.student.name} — ${res.student.admissionType}) وربط بيانات ولي الأمر (${res.student.guardian.name}) بنجاح.`
      );
      setRegisterModalOpen(false);
      setRegAttachments([]);
      setRegForm((prev) => ({
        ...prev,
        name: '',
        seatNumber: '',
        academicId: '',
        nationalId: '',
        address: '',
        studentPhone: '',
        medicalNotes: '',
        studentPassword: '',
        admissionType: 'مستجد',
        previousSchoolName: '',
        transferApprovalNumber: '',
        transferReason: '',
        guardianName: '',
        guardianNationalId: '',
        guardianPhone: '',
        guardianAltPhone: '',
        guardianEmail: '',
        guardianAddress: '',
        guardianJob: '',
        parentPassword: '',
      }));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else showError(err.message);
      }
    }
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudentDraft) return;
    try {
      await apiFetch<{ student: StudentRecord }>(
        `/api/principal/students/${editStudentDraft.seatNumber}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editStudentDraft.name,
            grade: editStudentDraft.grade,
            classSection: editStudentDraft.classSection,
            birthPlace: editStudentDraft.birthPlace,
            bloodType: editStudentDraft.bloodType,
            address: editStudentDraft.address,
            studentPhone: editStudentDraft.studentPhone,
            medicalNotes: editStudentDraft.medicalNotes,
            admissionType: editStudentDraft.admissionType,
            previousSchoolName: editStudentDraft.previousSchoolName,
            transferApprovalNumber: editStudentDraft.transferApprovalNumber,
            transferReason: editStudentDraft.transferReason,
            transferAttachments: editStudentDraft.transferAttachments || [],
            enrollmentStatus: editStudentDraft.enrollmentStatus,
            behaviorScore: editStudentDraft.behaviorScore,
            attendanceRate: editStudentDraft.attendanceRate,
            guardian: editStudentDraft.guardian,
          }),
        },
        token
      );
      await loadDashboard();
      setSelectedStudent(null);
      setEditStudentDraft(null);
      showMessage(`تم تحديث ملف الطالب وبيانات ولي الأمر (${editStudentDraft.name}) بنجاح.`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else showError(err.message);
      }
    }
  };

  const handleAddAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ academicYears: SchoolAcademicYear[] }>(
        '/api/principal/academic-years',
        {
          method: 'POST',
          body: JSON.stringify(newYearForm),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, academicYears: res.academicYears } : prev));
      setNewYearForm({ label: '', startDate: '2026-09-01', endDate: '2027-06-15', isActive: false });
      showMessage('تمت إضافة العام الدراسي بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleAcademicYearAction = async (yearId: string, action: 'activate' | 'archive') => {
    try {
      const res = await apiFetch<{ academicYears: SchoolAcademicYear[] }>(
        `/api/principal/academic-years/${yearId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, academicYears: res.academicYears } : prev));
      showMessage(action === 'activate' ? 'تم تفعيل العام الدراسي كعام نشط للمدرسة.' : 'تمت أرشفة العام الدراسي.');
      await loadDashboard();
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleAddGradeLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ gradeLevels: SchoolGradeLevel[] }>(
        '/api/principal/grades-catalog',
        {
          method: 'POST',
          body: JSON.stringify(newGradeForm),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, gradeLevels: res.gradeLevels } : prev));
      setNewGradeForm({ name: '', stage: 'الثانوية', order: res.gradeLevels.length + 1 });
      showMessage('تمت إضافة الصف الدراسي الجديد إلى قائمة المدرسة.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleToggleGradeLevel = async (grd: SchoolGradeLevel) => {
    try {
      const res = await apiFetch<{ gradeLevels: SchoolGradeLevel[] }>(
        `/api/principal/grades-catalog/${grd.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !grd.active }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, gradeLevels: res.gradeLevels } : prev));
      showMessage(`تم ${grd.active ? 'إيقاف' : 'تفعيل'} الصف: ${grd.name}.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ classSections: ClassRoomSection[] }>(
        '/api/principal/classes',
        {
          method: 'POST',
          body: JSON.stringify(newClass),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, classSections: res.classSections } : prev));
      setAddClassOpen(false);
      showMessage(`تم إضافة الشعبة (${newClass.grade} - ${newClass.sectionName}) بنجاح.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleToggleClassActive = async (cls: ClassRoomSection) => {
    try {
      const res = await apiFetch<{ classSections: ClassRoomSection[] }>(
        `/api/principal/classes/${cls.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !cls.active }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, classSections: res.classSections } : prev));
      showMessage(`تم ${cls.active ? 'تعطيل' : 'تفعيل'} الشعبة ${cls.grade} - ${cls.sectionName}.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const linkedSeatNumbers = newAccount.linkedSeatNumbersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await apiFetch<{ user: ManagedUser; schoolUsers: ManagedUser[] }>(
        '/api/principal/users',
        {
          method: 'POST',
          body: JSON.stringify({
            role: newAccount.role,
            name: newAccount.name,
            identifier: newAccount.identifier,
            title: newAccount.title || `${ROLE_LABELS_AR[newAccount.role]} — ${data.school.name}`,
            phone: newAccount.phone,
            password: newAccount.password,
            permissions: newAccount.permissions,
            linkedSeatNumbers,
            mustChangePassword: newAccount.mustChangePassword,
            biometricEnabled: newAccount.biometricEnabled,
            ...(newAccount.role === 'teacher'
              ? {
                  teacherScope: {
                    assignments: newAccount.assignments,
                    allowedSubjects:
                      newAccount.assignments.length > 0
                        ? Array.from(new Set(newAccount.assignments.map((p) => p.subjectId)))
                        : newAccount.allowedSubjects,
                    allowedGrades:
                      newAccount.assignments.length > 0
                        ? Array.from(new Set(newAccount.assignments.map((p) => p.grade)))
                        : newAccount.allowedGrades,
                    allowedSections: newAccount.allowedSections,
                    canEditAssessment: newAccount.canEditAssessment,
                  },
                }
              : {}),
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolUsers: res.schoolUsers } : prev));
      setAddAccountOpen(false);
      setNewAccount({
        role: 'teacher',
        name: '',
        identifier: '',
        title: '',
        phone: '',
        password: '',
        linkedSeatNumbersText: '',
        permissions: [...DEFAULT_ROLE_PERMISSIONS.teacher],
        allowedSubjects: ['physics'],
        allowedGrades: gradeOptions.slice(0, 1),
        allowedSections: ['أ'],
        assignments: gradeOptions[0] ? [{ grade: gradeOptions[0], subjectId: 'physics' }] : [],
        canEditAssessment: false,
        mustChangePassword: false,
        biometricEnabled: true,
      });
      showMessage(`تم إنشاء حساب (${res.user.name}) وتحديد صلاحياته ونطاقه داخل المدرسة بنجاح.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleSaveUserPermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const res = await apiFetch<{ user: ManagedUser; schoolUsers: ManagedUser[] }>(
        `/api/principal/users/${editingUser.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            permissions: editUserPermissions,
            biometricEnabled: editUserBiometricEnabled,
            revokeBiometric: revokeUserBiometric,
            ...(editingUser.role === 'teacher' ? { teacherScope: editTeacherScope } : {}),
            ...(editUserPassword.trim().length >= 6 ? { password: editUserPassword.trim() } : {}),
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolUsers: res.schoolUsers } : prev));
      setEditingUser(null);
      setEditUserPassword('');
      setRevokeUserBiometric(false);
      showMessage(`تم تحديث صلاحيات ونطاق الحساب (${res.user.name}) وحفظها.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleToggleUserStatus = async (user: ManagedUser) => {
    try {
      const nextStatus = user.status === 'active' ? 'suspended' : 'active';
      const res = await apiFetch<{ schoolUsers: ManagedUser[] }>(
        `/api/principal/users/${user.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolUsers: res.schoolUsers } : prev));
      showMessage(`تم ${nextStatus === 'active' ? 'تفعيل' : 'تعليق'} حساب ${user.name}.`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handlePublishAndLockPeriod = async () => {
    if (!gradeEntryYear || !gradeEntrySemester || !gradeEntryGrade) return;
    try {
      const res = await apiFetch<{
        school?: School;
        academicPeriodLocks: AcademicPeriodLock[];
      }>(
        '/api/principal/academic-locks/publish',
        {
          method: 'POST',
          body: JSON.stringify({
            academicYear: gradeEntryYear,
            semester: gradeEntrySemester,
            grade: gradeEntryGrade,
          }),
        },
        token
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              school: res.school ?? prev.school,
              academicPeriodLocks: res.academicPeriodLocks,
            }
          : prev
      );
      showMessage(`تم اعتماد ونشر وإغلاق ${gradeEntryGrade} (${gradeEntrySemester} — ${gradeEntryYear}).`);
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleEmergencyUnlockPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeEntryYear || !gradeEntrySemester || !gradeEntryGrade) return;
    try {
      const res = await apiFetch<{ academicPeriodLocks: AcademicPeriodLock[] }>(
        '/api/principal/academic-locks/unlock',
        {
          method: 'PATCH',
          body: JSON.stringify({
            academicYear: gradeEntryYear,
            semester: gradeEntrySemester,
            grade: gradeEntryGrade,
            confirmEmergency: true,
            reason: unlockReason.trim(),
          }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, academicPeriodLocks: res.academicPeriodLocks } : prev
      );
      setUnlockModalOpen(false);
      setUnlockReason('');
      showMessage('تم فتح القفل للتصحيح الطارئ وتسجيل الإجراء في سجل التدقيق الأمني.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleRelockPeriod = async () => {
    if (!gradeEntryYear || !gradeEntrySemester || !gradeEntryGrade) return;
    try {
      const res = await apiFetch<{ academicPeriodLocks: AcademicPeriodLock[] }>(
        '/api/principal/academic-locks/lock',
        {
          method: 'PATCH',
          body: JSON.stringify({
            academicYear: gradeEntryYear,
            semester: gradeEntrySemester,
            grade: gradeEntryGrade,
          }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, academicPeriodLocks: res.academicPeriodLocks } : prev
      );
      showMessage('تمت إعادة قفل واعتماد الفترة الدراسية بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleRecordAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        attendanceLogs: AttendanceLogEntry[];
        students: StudentRecord[];
      }>(
        '/api/principal/attendance',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: attendanceSeat,
            status: attendanceStatus,
            note: attendanceNote,
            behaviorDelta: attendanceDelta,
          }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, attendanceLogs: res.attendanceLogs, students: res.students } : prev
      );
      setAttendanceNote('');
      setAttendanceDelta(0);
      showMessage('تم تسجيل سجل الحضور والسلوك وتحديث معدل الطالب.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleSendNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ parentNotices: ParentNotification[] }>(
        '/api/principal/notices',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: noticeSeat,
            category: noticeCategory,
            title: noticeTitle,
            body: noticeBody,
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, parentNotices: res.parentNotices } : prev));
      setNoticeTitle('');
      setNoticeBody('');
      showMessage('تم إرسال الإشعار مباشرة إلى حساب ولي الأمر.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleSaveHomepage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ homepageConfig: SchoolHomepageConfig }>(
        '/api/principal/homepage',
        {
          method: 'PUT',
          body: JSON.stringify(homepageDraft),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, homepageConfig: res.homepageConfig } : prev));
      setHomepageDraft(res.homepageConfig);
      showMessage('تم تحديث محتوى الصفحة الرئيسية والنطاق الفرعي للمدرسة بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handlePublishNews = async (
    payload: {
      title: string;
      summary: string;
      body: string;
      category: SchoolNewsCategory;
      eventDate: string;
      imageUrl: string;
      pinned: boolean;
    },
    resetForm: () => void
  ) => {
    try {
      const res = await apiFetch<{ schoolNews: SchoolNewsPost[] }>(
        '/api/principal/news',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolNews: res.schoolNews } : prev));
      resetForm();
      showMessage('تم نشر الخبر في الصفحة الرسمية للمدرسة بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleToggleNewsProp = async (post: SchoolNewsPost, field: 'pinned' | 'published') => {
    try {
      const res = await apiFetch<{ schoolNews: SchoolNewsPost[] }>(
        `/api/principal/news/${post.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ [field]: !post[field] }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolNews: res.schoolNews } : prev));
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleDeleteNews = async (postId: string) => {
    try {
      const res = await apiFetch<{ schoolNews: SchoolNewsPost[] }>(
        `/api/principal/news/${postId}`,
        { method: 'DELETE' },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolNews: res.schoolNews } : prev));
      showMessage('تم حذف المنشور من بوابة المدرسة.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleSaveSchoolSettings = async (next: SchoolSettings, customMessage?: string) => {
    try {
      const res = await apiFetch<{ schoolSettings: SchoolSettings }>(
        '/api/principal/settings',
        {
          method: 'PUT',
          body: JSON.stringify(next),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolSettings: res.schoolSettings } : prev));
      setSettingsDraft(res.schoolSettings);
      showMessage(customMessage || 'تم حفظ إعدادات المدرسة والأمان والفصل الدراسي بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleTogglePublish = async () => {
    try {
      const res = await apiFetch<{
        school: School;
        academicPeriodLocks?: AcademicPeriodLock[];
      }>('/api/principal/publish', { method: 'PATCH' }, token);
      setData((prev) =>
        prev
          ? {
              ...prev,
              school: res.school,
              academicPeriodLocks: res.academicPeriodLocks ?? prev.academicPeriodLocks,
            }
          : prev
      );
      showMessage(
        res.school.resultsPublished
          ? 'تم نشر نتائج المدرسة واعتماد وإغلاق الفترة النشطة رسمياً.'
          : 'تم إخفاء نتائج المدرسة مؤقتاً للمراجعة.'
      );
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleCreateVirtualClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        virtualClass: VirtualClassSession;
        virtualClasses: VirtualClassSession[];
      }>(
        '/api/principal/virtual-classes',
        {
          method: 'POST',
          body: JSON.stringify(newVcForm),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, virtualClasses: res.virtualClasses } : prev));
      setCreateVcOpen(false);
      setNewVcForm((prev) => ({ ...prev, title: '', description: '' }));
      if (res.virtualClass.status === 'live') {
        setActiveMonitorVc(res.virtualClass);
        showMessage(`تم إطلاق غرفة البث المباشر (LiveKit) بنجاح: ${res.virtualClass.title}`);
      } else {
        showMessage(`تمت جدولة الحصة الافتراضية: ${res.virtualClass.title}`);
      }
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleUpdateVirtualStatus = async (vc: VirtualClassSession, status: VirtualClassStatus) => {
    try {
      const res = await apiFetch<{
        virtualClass: VirtualClassSession;
        virtualClasses: VirtualClassSession[];
      }>(
        `/api/principal/virtual-classes/${vc.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, virtualClasses: res.virtualClasses } : prev));
      if (status === 'live') {
        setActiveMonitorVc(res.virtualClass);
        showMessage(`تم تفعيل البث المباشر للحصة (${vc.title}).`);
      } else if (status === 'ended') {
        if (activeMonitorVc?.id === vc.id) setActiveMonitorVc(null);
        showMessage(`تم إنهاء الحصة الافتراضية (${vc.title}).`);
      }
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const handleDeleteVirtualClass = async (id: string) => {
    try {
      const res = await apiFetch<{ virtualClasses: VirtualClassSession[] }>(
        `/api/principal/virtual-classes/${id}`,
        { method: 'DELETE' },
        token
      );
      setData((prev) => (prev ? { ...prev, virtualClasses: res.virtualClasses } : prev));
      if (activeMonitorVc?.id === id) setActiveMonitorVc(null);
      showMessage('تم حذف الجلسة الافتراضية.');
    } catch (err) {
      if (err instanceof ApiError) showError(err.message);
    }
  };

  const navItems: { id: PrincipalNav; label: string; icon: string }[] = [
    { id: 'overview', label: 'لوحة القيادة الشاملة', icon: 'space_dashboard' },
    { id: 'academic', label: 'الأعوام والصفوف الدراسية', icon: 'calendar_month' },
    { id: 'students', label: 'الطلاب وأولياء الأمور', icon: 'family_restroom' },
    { id: 'classes', label: 'الفصول والشعب الدراسية', icon: 'meeting_room' },
    { id: 'virtual-classes', label: 'الدراسة عن بُعد (LiveKit)', icon: 'video_camera_front' },
    { id: 'accounts', label: 'حسابات وصلاحيات المعلمين', icon: 'admin_panel_settings' },
    { id: 'grades', label: 'الكنترول ورصد الدرجات', icon: 'fact_check' },
    { id: 'rosters', label: 'الكشوفات والتقارير الأكاديمية', icon: 'summarize' },
    { id: 'attendance', label: 'الحضور والسلوك والتواصل', icon: 'event_available' },
    { id: 'finance', label: 'الإدارة المالية والرسوم', icon: 'account_balance_wallet' },
    { id: 'notifications', label: 'إشعارات واتساب و SMS', icon: 'chat' },
    { id: 'site', label: 'بوابة المدرسة وتخصيص الموقع', icon: 'newspaper' },
    { id: 'security', label: 'الأمان والبصمة والتدقيق', icon: 'verified_user' },
    { id: 'settings', label: 'إعدادات الطالب والفصل', icon: 'tune' },
  ];

  const renderScopeChips = (
    items: { id: string; name: string }[],
    selectedIds: string[],
    onToggle: (id: string) => void
  ) => (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const checked = selectedIds.includes(item.id);
        return (
          <label
            key={item.id}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer text-label-sm font-label ${
              checked
                ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => onToggle(item.id)}
              className="w-3.5 h-3.5 rounded text-light-primary"
            />
            <span>{item.name}</span>
          </label>
        );
      })}
    </div>
  );

  const principalCategories: DashboardNavCategory[] = [
    {
      id: 'pr-overview',
      title: 'لوحة المؤشرات',
      titleEn: 'Overview',
      items: [
        {
          id: 'overview',
          label: 'لوحة القيادة الشاملة',
          labelEn: 'Overview Dashboard',
          icon: 'space_dashboard',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'pr-academics',
      title: 'الشؤون التعليمية والجدول',
      titleEn: 'Academics & Timetable',
      items: [
        {
          id: 'academic',
          label: 'الأعوام والصفوف الدراسية',
          labelEn: 'Years & Grades',
          icon: 'calendar_month',
        },
        {
          id: 'timetable',
          label: 'جدول الحصص الأسبوعي',
          labelEn: 'Weekly Timetable',
          icon: 'schedule',
        },
        {
          id: 'students',
          label: 'الطلاب وأولياء الأمور',
          labelEn: 'Students & Parents',
          icon: 'family_restroom',
          mobilePrimary: true,
        },
        {
          id: 'admissions',
          label: 'طلبات الالتحاق الجديدة',
          labelEn: 'New Admissions Inbox',
          icon: 'how_to_reg',
          badge: pendingAdmissionsCount > 0 ? pendingAdmissionsCount : undefined,
        },
        {
          id: 'id-cards',
          label: 'بطاقات الطلاب الذكية (QR)',
          labelEn: 'Student ID Cards (QR)',
          icon: 'badge',
        },
        {
          id: 'classes',
          label: 'الفصول والشعب الدراسية',
          labelEn: 'Classes & Sections',
          icon: 'meeting_room',
        },
      ],
    },
    {
      id: 'pr-live-hw',
      title: 'الواجبات والفصول المباشرة',
      titleEn: 'Live Classes & Homework',
      items: [
        {
          id: 'virtual-classes',
          label: 'الفصول المباشرة (LiveKit)',
          labelEn: 'Virtual Classes',
          icon: 'video_camera_front',
        },
        {
          id: 'homework',
          label: 'الواجبات والاختبارات القصيرة',
          labelEn: 'Homework & Quizzes',
          icon: 'assignment',
        },
      ],
    },
    {
      id: 'pr-exams',
      title: 'الكنترول والدرجات والشهادات',
      titleEn: 'Exams, Grading & Archive',
      items: [
        {
          id: 'grades',
          label: 'الكنترول ورصد الدرجات',
          labelEn: 'Grading Control',
          icon: 'fact_check',
          mobilePrimary: true,
        },
        {
          id: 'rosters',
          label: 'الكشوفات والشهادات والأرشيف',
          labelEn: 'Rosters & Certificates',
          icon: 'summarize',
        },
      ],
    },
    {
      id: 'pr-finance',
      title: 'الإدارة المالية والتواصل',
      titleEn: 'Finance & Parent Alerts',
      items: [
        {
          id: 'finance',
          label: 'الرسوم والأقساط (ر.ي)',
          labelEn: 'Tuition & Fees',
          icon: 'account_balance_wallet',
          mobilePrimary: true,
        },
        {
          id: 'attendance',
          label: 'الحضور والسلوك والتواصل',
          labelEn: 'Attendance & Behavior',
          icon: 'event_available',
        },
        {
          id: 'notifications',
          label: 'إشعارات واتساب و SMS',
          labelEn: 'WhatsApp & SMS Alerts',
          icon: 'chat',
        },
      ],
    },
    {
      id: 'pr-portal',
      title: 'بوابة المدرسة والنسخ الاحتياطي',
      titleEn: 'Portal Builder & Backups',
      items: [
        {
          id: 'site',
          label: 'تخصيص بوابة المدرسة والأخبار',
          labelEn: 'School Site Builder',
          icon: 'newspaper',
        },
        {
          id: 'accounts',
          label: 'صلاحيات المعلمين والمواد',
          labelEn: 'Staff Permissions',
          icon: 'admin_panel_settings',
        },
        {
          id: 'security',
          label: 'الأمان والنسخ الاحتياطي الكامل',
          labelEn: 'Backups & Security',
          icon: 'verified_user',
        },
        {
          id: 'settings',
          label: 'إعدادات المدرسة والنظام',
          labelEn: 'School Settings',
          icon: 'tune',
        },
      ],
    },
  ];

  const principalQuickActions: DashboardQuickAction[] = [
    ...(canManageStudents
      ? [
          {
            id: 'pr-qa-student',
            label: 'تسجيل طالب جديد / منقول',
            labelEn: 'Register New Student',
            icon: 'person_add',
            variant: 'primary' as const,
            onClick: () => setRegisterModalOpen(true),
          },
        ]
      : []),
    {
      id: 'pr-qa-timetable',
      label: 'جدول الحصص الأسبوعي',
      labelEn: 'Weekly Timetable',
      icon: 'schedule',
      onClick: () => setActiveNav('timetable'),
    },
    {
      id: 'pr-qa-idcards',
      label: 'طباعة بطاقات الطلاب (QR)',
      labelEn: 'Print Student ID Cards',
      icon: 'qr_code_2',
      onClick: () => setActiveNav('id-cards'),
    },
    {
      id: 'pr-qa-grades',
      label: 'الكنترول ورصد الدرجات',
      labelEn: 'Grading Workspace',
      icon: 'fact_check',
      onClick: () => setActiveNav('grades'),
    },
  ];

  return (
    <>
      <DashboardShell
        brandTitle={data.school.name}
        brandSubtitle={data.school.subdomain}
        roleBadge="مدير المدرسة"
        roleBadgeEn="Principal"
        contextTitle={`${data.school.name} · ${data.schoolSettings.principalName}`}
        activeId={activeNav}
        onSelect={(id) => setActiveNav(id as PrincipalNav)}
        categories={principalCategories}
        quickActions={principalQuickActions}
        mobilePrimaryIds={['overview', 'students', 'grades', 'finance']}
        footerMetaLabel="الفصل الدراسي النشط"
        footerMetaValue={data.schoolSettings.activeSemester}
        footerExtra={
          onOpenSchoolSite ? (
            <button
              type="button"
              onClick={() => onOpenSchoolSite(data.school.subdomain)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">language</span>
              <span>موقع المدرسة العام</span>
            </button>
          ) : undefined
        }
        onLogout={onLogout}
        showCurrency
      >
        <div className="no-print">
          <DriveBackupController
            token={token}
            scope={{
              role: 'school',
              schoolId: data.school.id,
              schoolName: data.school.name,
            }}
          />
        </div>
        {/* Header */}
        <header className="no-print flex flex-col md:flex-row md:items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
              <span>{data.school.name}</span>
              <span aria-hidden="true">·</span>
              <span>{data.schoolSettings.principalName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-light-secondary">استقلالية تامة عن مالك المنصة</span>
            </div>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              لوحة تحكم مدير المدرسة الشاملة
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {onOpenSchoolSite && (
              <button
                type="button"
                onClick={() => onOpenSchoolSite(data.school.subdomain)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">open_in_new</span>
                <span>موقع المدرسة والأخبار</span>
              </button>
            )}
            {canManageStudents && (
              <button
                type="button"
                onClick={() => setRegisterModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
                <span>تسجيل طالب (مستجد / منقول)</span>
              </button>
            )}
            {canManageAccounts && (
              <button
                type="button"
                onClick={() => setAddAccountOpen(true)}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-lg border border-light-primary text-light-primary bg-light-surface-container-lowest font-label text-label-md hover:bg-light-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">add_moderator</span>
                <span>إضافة معلم وصلاحيات</span>
              </button>
            )}
          </div>
        </header>

        {/* Feedback Banners */}
        {notice && (
          <div
            role="status"
            className="no-print flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">check_circle</span>
              <span className="font-label text-label-md">{notice}</span>
            </div>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}
        {errorBanner && (
          <div
            role="alert"
            className="no-print flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg bg-error-container text-on-error-container border border-error"
          >
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">error</span>
              <span className="font-label text-label-md">{errorBanner}</span>
            </div>
            <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {/* Executive KPI Grid */}
        <section className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">الطلاب المقيدون بالمدرسة</span>
            <span className="font-headline text-headline-lg text-light-primary tabular-nums">{students.length}</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              ضمن {gradeOptions.length} صفوف و {classSections.filter((c) => c.active).length} شعب
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">متوسط الحضور والسلوك</span>
            <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
              {kpis.avgAttendance}% / {kpis.avgBehavior}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              الحد الأقصى للغياب: {data.schoolSettings.maxAbsencePercent}%
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">قائمة الشرف والإنذار المبكر</span>
            <span className="font-headline text-headline-lg text-light-primary tabular-nums">
              {kpis.honorCount} أوائل
            </span>
            <span className="font-body text-body-sm text-error">
              {kpis.failingCount} تعثر · {atRiskStudents.length} تنبيه مبكر
            </span>
          </div>
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant">حسابات المدرسة والبصمة</span>
            <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
              {schoolUsers.filter((u) => u.status === 'active').length} / {schoolUsers.length}
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              البصمة: {data.schoolSettings.allowBiometricLogin ? 'مفعلة للمدرسة' : 'معطلة'}
            </span>
          </div>
        </section>

        {/* OVERVIEW TAB */}
        {activeNav === 'overview' && (
          <div className="flex flex-col gap-gutter-lg">
            <CloudPersistenceCard
              token={token}
              scope={{
                role: 'school',
                schoolId: data.school.id,
                schoolName: data.school.name,
              }}
              onRestored={loadDashboard}
            />
            {/* Quick Operational Controls */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                مفاتيح الضبط التشغيلي والأمني للمدرسة
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <div className="font-title text-title-md">نشر نتائج المدرسة</div>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {data.school.resultsPublished ? 'متاحة للطلاب وأولياء الأمور' : 'مخفية للمراجعة'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canPublish}
                    onClick={() => void handleTogglePublish()}
                    className={`px-3 py-1.5 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                      data.school.resultsPublished
                        ? 'bg-light-secondary text-light-on-secondary'
                        : 'bg-light-outline text-light-on-primary'
                    }`}
                  >
                    {data.school.resultsPublished ? 'مفعل' : 'متوقف'}
                  </button>
                </div>

                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <div className="font-title text-title-md">قفل رصد المعلمين</div>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {data.schoolSettings.lockTeacherGradeEntry ? 'مقفل للاعتماد النهائي' : 'مفتوح للرصد'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() =>
                      void handleSaveSchoolSettings(
                        {
                          ...data.schoolSettings,
                          lockTeacherGradeEntry: !data.schoolSettings.lockTeacherGradeEntry,
                        },
                        `تم ${
                          !data.schoolSettings.lockTeacherGradeEntry ? 'قفل' : 'فتح'
                        } رصد الدرجات للمعلمين.`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                      data.schoolSettings.lockTeacherGradeEntry
                        ? 'bg-error text-on-error'
                        : 'bg-light-primary text-light-on-primary'
                    }`}
                  >
                    {data.schoolSettings.lockTeacherGradeEntry ? 'مقفل' : 'مفتوح'}
                  </button>
                </div>

                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <div className="font-title text-title-md">بوابة ولي الأمر</div>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {data.schoolSettings.allowParentPortal ? 'نشطة وتتيح المتابعة' : 'موقوفة مؤقتاً'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() =>
                      void handleSaveSchoolSettings(
                        {
                          ...data.schoolSettings,
                          allowParentPortal: !data.schoolSettings.allowParentPortal,
                        },
                        `تم ${
                          !data.schoolSettings.allowParentPortal ? 'تفعيل' : 'إيقاف'
                        } بوابة أولياء الأمور.`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                      data.schoolSettings.allowParentPortal
                        ? 'bg-light-secondary text-light-on-secondary'
                        : 'bg-light-outline text-light-on-primary'
                    }`}
                  >
                    {data.schoolSettings.allowParentPortal ? 'مفعلة' : 'موقوفة'}
                  </button>
                </div>

                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2">
                  <div>
                    <div className="font-title text-title-md">الدخول بالبصمة</div>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {data.schoolSettings.allowBiometricLogin ? 'مسموح للأدوار المحددة' : 'معطل بالمدرسة'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManageBiometrics}
                    onClick={() =>
                      void handleSaveSchoolSettings(
                        {
                          ...data.schoolSettings,
                          allowBiometricLogin: !data.schoolSettings.allowBiometricLogin,
                        },
                        `تم ${
                          !data.schoolSettings.allowBiometricLogin ? 'تفعيل' : 'تعطيل'
                        } الدخول ببصمة الإصبع للمدرسة.`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                      data.schoolSettings.allowBiometricLogin
                        ? 'bg-light-secondary text-light-on-secondary'
                        : 'bg-error text-on-error'
                    }`}
                  >
                    {data.schoolSettings.allowBiometricLogin ? 'مفعل' : 'متوقف'}
                  </button>
                </div>
              </div>
            </section>

            {/* At-Risk Early Warning System */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-title-lg text-error" aria-hidden="true">
                    crisis_alert
                  </span>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    نظام الإنذار الأكاديمي والسلوكي المبكر
                  </h2>
                </div>
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  يرصد تلقائياً أي طالب بمجموع فصل &lt; {data.gradingRules.termPassThreshold} أو حضور أقل من 85%
                </span>
              </div>

              {atRiskStudents.length === 0 ? (
                <p className="font-body text-body-md text-light-secondary py-2">
                  جميع طلاب المدرسة ضمن النطاق الآمن للتحصيل والحضور حالياً.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  {atRiskStudents.map(({ student, evaluation, lowAttendance, failed }) => (
                    <div
                      key={student.seatNumber}
                      className="p-gutter-md rounded-lg bg-error-container/20 border border-error/40 flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <div className="font-title text-title-md text-light-on-surface">{student.name}</div>
                        <div className="font-body text-body-sm text-error">
                          {failed && `تعثر في ${evaluation?.failedSubjectsCount || 1} مادة`}
                          {failed && lowAttendance && ' · '}
                          {lowAttendance && `انخفاض الحضور (${student.attendanceRate}%)`}
                        </div>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {student.grade} · ولي الأمر: {student.guardian.name}
                        </div>
                      </div>
                      {canCommunicate && (
                        <button
                          type="button"
                          onClick={() => {
                            setNoticeSeat(student.seatNumber);
                            setNoticeCategory(failed ? 'أكاديمي' : 'حضور');
                            setNoticeTitle(`تنبيه متابعة: ${student.name}`);
                            setNoticeBody(
                              `السيد ولي الأمر، نرجو متابعة وضع الطالب في ${
                                failed ? 'نتائج المواد الدراسية' : 'نسبة الحضور والانتظام'
                              } والتواصل مع إدارة المدرسة لوضع خطة دعم.`
                            );
                            setActiveNav('attendance');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap cursor-pointer"
                        >
                          إرسال تنبيه لولي الأمر
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Parent Messages & Top Students */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
              <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    آخر الرسائل والأعذار المتبادلة
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveNav('attendance')}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    عرض السجل الكامل
                  </button>
                </div>
                <div className="divide-y divide-light-outline-variant">
                  {data.parentNotices.slice(0, 4).map((ntc) => (
                    <div key={ntc.id} className="py-3 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-title-md text-light-on-surface">{ntc.title}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {ntc.date}
                        </span>
                      </div>
                      <div className="font-body text-body-sm text-light-on-surface-variant">
                        {ntc.studentName} · {ntc.senderName} · {ntc.category}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between border-b border-light-outline-variant pb-2">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    ملخص أوائل الصفوف في المدرسة
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveNav('grades')}
                    className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                  >
                    كشوف الدرجات
                  </button>
                </div>
                <div className="flex flex-col gap-gutter-sm">
                  {data.leaderboards.map((grp) => (
                    <div
                      key={grp.grade}
                      className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant"
                    >
                      <div className="font-title text-title-md text-light-primary mb-1">{grp.grade}</div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-body text-body-sm">
                        {grp.students.slice(0, 3).map((st) => (
                          <span key={st.seatNumber} className="tabular-nums">
                            {st.rank}. {st.name.split(' ').slice(0, 2).join(' ')} ({st.percentage}%)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ACADEMIC YEARS & GRADE LEVELS TAB */}
        {activeNav === 'academic' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            {/* Academic Years */}
            <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                إدارة الأعوام الدراسية للمدرسة
              </h2>
              <form onSubmit={(e) => void handleAddAcademicYear(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm">مسمى العام الدراسي الجديد *</span>
                  <input
                    type="text"
                    required
                    value={newYearForm.label}
                    onChange={(e) => setNewYearForm({ ...newYearForm, label: e.target.value })}
                    placeholder="مثال: 2026 - 2027"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">تاريخ البداية</span>
                  <input
                    type="date"
                    value={newYearForm.startDate}
                    onChange={(e) => setNewYearForm({ ...newYearForm, startDate: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">تاريخ النهاية</span>
                  <input
                    type="date"
                    value={newYearForm.endDate}
                    onChange={(e) => setNewYearForm({ ...newYearForm, endDate: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                  />
                </label>
                <label className="flex items-center gap-2 cursor-pointer sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={newYearForm.isActive}
                    onChange={(e) => setNewYearForm({ ...newYearForm, isActive: e.target.checked })}
                    className="w-4 h-4 rounded text-light-primary"
                  />
                  <span className="font-label text-label-sm">تعيينه فوراً كعام دراسي نشط</span>
                </label>
                <button
                  type="submit"
                  disabled={!canManageYears}
                  className="sm:col-span-2 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
                >
                  + إضافة عام دراسي
                </button>
              </form>

              <div className="divide-y divide-light-outline-variant">
                {academicYears.map((yr) => (
                  <div key={yr.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-title text-title-md text-light-on-surface tabular-nums">
                        {yr.label} ·{' '}
                        <span className={yr.isActive ? 'text-light-secondary' : 'text-light-on-surface-variant'}>
                          {yr.status}
                        </span>
                      </div>
                      <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        من {yr.startDate} إلى {yr.endDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!yr.isActive && (
                        <button
                          type="button"
                          disabled={!canManageYears}
                          onClick={() => void handleAcademicYearAction(yr.id, 'activate')}
                          className="px-3 py-1 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                        >
                          تفعيل
                        </button>
                      )}
                      {!yr.isActive && yr.status !== 'مؤرشف' && (
                        <button
                          type="button"
                          disabled={!canManageYears}
                          onClick={() => void handleAcademicYearAction(yr.id, 'archive')}
                          className="px-3 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer disabled:opacity-50"
                        >
                          أرشفة
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Grade Levels */}
            <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                إدارة الصفوف والمراحل الدراسية
              </h2>
              <form onSubmit={(e) => void handleAddGradeLevel(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm">اسم الصف الدراسي الجديد *</span>
                  <input
                    type="text"
                    required
                    value={newGradeForm.name}
                    onChange={(e) => setNewGradeForm({ ...newGradeForm, name: e.target.value })}
                    placeholder="مثال: الثالث المتوسط"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">المرحلة</span>
                  <select
                    value={newGradeForm.stage}
                    onChange={(e) =>
                      setNewGradeForm({ ...newGradeForm, stage: e.target.value as SchoolGradeLevel['stage'] })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="الابتدائية">الابتدائية</option>
                    <option value="المتوسطة">المتوسطة</option>
                    <option value="الثانوية">الثانوية</option>
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={!canManageClasses}
                  className="sm:col-span-3 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
                >
                  + إضافة صف دراسي
                </button>
              </form>

              <div className="divide-y divide-light-outline-variant">
                {gradeLevels.map((grd) => (
                  <div key={grd.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-title text-title-md text-light-on-surface">{grd.name}</div>
                      <div className="font-body text-body-sm text-light-on-surface-variant">
                        المرحلة: {grd.stage} · الترتيب: {grd.order}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canManageClasses}
                      onClick={() => void handleToggleGradeLevel(grd)}
                      className={`px-3 py-1 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                        grd.active
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {grd.active ? 'مفعل' : 'متوقف'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* STUDENTS & GUARDIANS TAB */}
        {activeNav === 'students' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  سجل الطلاب (مستجد / منقول) وبيانات أولياء الأمور
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  استعراض وتعديل البيانات الشخصية الكاملة، مرفقات الانتقال، وبيانات ولي الأمر وحالة القيد.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <select
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                >
                  <option value="all">جميع الصفوف</option>
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="بحث بالاسم، الجلوس، الهوية..."
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm w-64"
                />
                {canManageStudents && (
                  <button
                    type="button"
                    onClick={() => setRegisterModalOpen(true)}
                    className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    + تسجيل طالب
                  </button>
                )}
              </div>
            </div>

            <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-3 font-label text-label-md">الطالب</th>
                    <th className="px-3 py-3 font-label text-label-md">نوع القبول</th>
                    <th className="px-3 py-3 font-label text-label-md">الجلوس / الأكاديمي</th>
                    <th className="px-3 py-3 font-label text-label-md">الصف والشعبة</th>
                    <th className="px-3 py-3 font-label text-label-md">ولي الأمر والجوال</th>
                    <th className="px-3 py-3 font-label text-label-md">الحضور / السلوك</th>
                    <th className="px-3 py-3 font-label text-label-md">الحالة والتقدير</th>
                    <th className="px-3 py-3 font-label text-label-md">إدارة الملف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredStudents.map((st) => {
                    const ev = data.evaluations[st.seatNumber];
                    const attachCount = st.transferAttachments?.length || 0;
                    return (
                      <tr key={st.seatNumber} className="hover:bg-light-surface-container-low">
                        <td className="px-3 py-3">
                          <div className="font-title text-title-md text-light-on-surface">{st.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            هوية: {st.nationalId}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm">
                          <span
                            className={`font-label text-label-sm ${
                              st.admissionType === 'منقول' ? 'text-light-primary' : 'text-light-secondary'
                            }`}
                          >
                            {st.admissionType || 'مستجد'}
                          </span>
                          {st.admissionType === 'منقول' && st.previousSchoolName && (
                            <div className="text-light-on-surface-variant truncate max-w-36">
                              من: {st.previousSchoolName}
                            </div>
                          )}
                          {attachCount > 0 && (
                            <div className="text-light-primary tabular-nums">{attachCount} مرفق</div>
                          )}
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm tabular-nums">
                          <div>{st.seatNumber}</div>
                          <div className="text-light-on-surface-variant">{st.academicId}</div>
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm">
                          {st.grade} — شعبة ({st.classSection})
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm">
                          <div className="font-title text-light-on-surface">{st.guardian.name}</div>
                          <div dir="ltr" className="text-right text-light-on-surface-variant tabular-nums">
                            {st.guardian.phone}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm tabular-nums">
                          {st.attendanceRate}% · {st.behaviorScore}/100
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm">
                          <div className={st.enrollmentStatus === 'active' ? 'text-light-secondary' : 'text-error'}>
                            {ENROLLMENT_LABELS[st.enrollmentStatus]}
                          </div>
                          {ev && (
                            <div className="text-light-on-surface-variant tabular-nums">
                              {ev.appreciation} ({ev.percentage}%)
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudent(st);
                              setEditStudentDraft(structuredClone(st));
                            }}
                            className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary transition-colors cursor-pointer whitespace-nowrap"
                          >
                            ملف الطالب والمرفقات
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* CLASSROOMS & SECTIONS TAB */}
        {activeNav === 'classes' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة الفصول والشعب الدراسية
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تنظيم الصفوف والشعب، تعيين رواد الفصول، السعة الاستيعابية، وتفعيل القاعات الافتراضية.
                </p>
              </div>
              {canManageClasses && (
                <button
                  type="button"
                  onClick={() => setAddClassOpen(true)}
                  className="px-gutter-md py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  + إضافة فصل / شعبة
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {classSections.map((cls) => {
                const enrolledCount = students.filter(
                  (s) => s.grade === cls.grade && s.classSection === cls.sectionName
                ).length;
                return (
                  <article
                    key={cls.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-title text-title-lg text-light-on-surface">
                          {cls.grade} — شعبة ({cls.sectionName})
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          رائد الفصل: {cls.homeroomTeacher} · القاعة: {cls.roomCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!canManageClasses}
                        onClick={() => void handleToggleClassActive(cls)}
                        className={`px-3 py-1 rounded-lg font-label text-label-sm cursor-pointer disabled:opacity-50 ${
                          cls.active
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {cls.active ? 'نشط' : 'معطل'}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-light-outline-variant font-body text-body-sm tabular-nums">
                      <div>الطلاب: {enrolledCount} / {cls.capacity}</div>
                      <div>الحصص: {cls.dailyPeriods} يومياً</div>
                      <div>البث الافتراضي: {cls.virtualRoomEnabled ? 'مفعل' : 'متوقف'}</div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* DISTANCE LEARNING (LIVEKIT) TAB */}
        {activeNav === 'virtual-classes' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة الدراسة عن بُعد والبث المباشر (LiveKit)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  متابعة الحصص المباشرة، الحضور التلقائي للطلاب، وجدولة الفصول الافتراضية التفاعلية للمدرسة.
                </p>
              </div>
              {canManageVirtualClasses && (
                <button
                  type="button"
                  onClick={() => setCreateVcOpen((p) => !p)}
                  className="px-gutter-md py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  {createVcOpen ? 'إغلاق النموذج' : '+ جدولة / إطلاق حصة بث مباشر'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md">
                <div className="font-label text-label-sm text-light-on-surface-variant">حصص مباشرة الآن</div>
                <div className="font-headline text-headline-md text-error tabular-nums">
                  {data.virtualClasses.filter((v) => v.status === 'live').length}
                </div>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md">
                <div className="font-label text-label-sm text-light-on-surface-variant">حصص مجدولة</div>
                <div className="font-headline text-headline-md text-light-primary tabular-nums">
                  {data.virtualClasses.filter((v) => v.status === 'scheduled').length}
                </div>
              </div>
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md">
                <div className="font-label text-label-sm text-light-on-surface-variant">إجمالي حضور البث عن بُعد</div>
                <div className="font-headline text-headline-md text-light-secondary tabular-nums">
                  {data.virtualClasses.reduce((acc, v) => acc + v.joinedSeatNumbers.length, 0)}
                </div>
              </div>
            </div>

            {createVcOpen && canManageVirtualClasses && (
              <form
                onSubmit={(e) => void handleCreateVirtualClass(e)}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <h3 className="font-title text-title-lg text-light-on-surface">
                  إضافة حصة دراسة عن بُعد (LiveKit)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">عنوان الحصة *</span>
                    <input
                      type="text"
                      required
                      value={newVcForm.title}
                      onChange={(e) => setNewVcForm({ ...newVcForm, title: e.target.value })}
                      placeholder="مثال: لقاء إثرائي — الاستعداد للاختبارات"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">المادة *</span>
                    <select
                      value={newVcForm.subjectId}
                      onChange={(e) => setNewVcForm({ ...newVcForm, subjectId: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {subjectOptions.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الصف الدراسي *</span>
                    <select
                      value={newVcForm.grade}
                      onChange={(e) => setNewVcForm({ ...newVcForm, grade: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الشعبة</span>
                    <select
                      value={newVcForm.classSection}
                      onChange={(e) => setNewVcForm({ ...newVcForm, classSection: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="الجميع">جميع الشعب</option>
                      <option value="أ">شعبة (أ)</option>
                      <option value="ب">شعبة (ب)</option>
                      <option value="ج">شعبة (ج)</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">اسم المعلم المسؤول</span>
                    <input
                      type="text"
                      value={newVcForm.teacherName}
                      onChange={(e) => setNewVcForm({ ...newVcForm, teacherName: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">التاريخ</span>
                    <input
                      type="date"
                      value={newVcForm.scheduledDate}
                      onChange={(e) => setNewVcForm({ ...newVcForm, scheduledDate: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الوقت</span>
                    <input
                      type="time"
                      value={newVcForm.startTime}
                      onChange={(e) => setNewVcForm({ ...newVcForm, startTime: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">المدة (دقيقة)</span>
                    <input
                      type="number"
                      min={15}
                      max={180}
                      value={newVcForm.durationMinutes}
                      onChange={(e) => setNewVcForm({ ...newVcForm, durationMinutes: Number(e.target.value) || 45 })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newVcForm.startImmediately}
                    onChange={(e) => setNewVcForm({ ...newVcForm, startImmediately: e.target.checked })}
                    className="w-4 h-4 rounded"
                  />
                  <span className="font-label text-label-sm">تفعيل وفتح البث المباشر الآن</span>
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateVcOpen(false)}
                    className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-md cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    حفظ وإطلاق الحصة
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {data.virtualClasses.map((vc) => (
                <article
                  key={vc.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between font-label text-label-sm">
                      <span className={vc.status === 'live' ? 'text-error font-bold' : 'text-light-on-surface-variant'}>
                        {vc.status === 'live' ? 'مباشر الآن' : vc.status === 'scheduled' ? 'مجدولة' : 'منتهية'}
                      </span>
                      <span className="text-light-on-surface-variant tabular-nums">
                        {vc.scheduledDate} · {vc.startTime}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface">{vc.title}</h3>
                    <div className="font-body text-body-sm text-light-on-surface-variant">
                      {vc.subjectName} · {vc.grade} ({vc.classSection}) · {vc.teacherName}
                    </div>
                    <div className="font-body text-body-sm text-light-primary tabular-nums">
                      الطلاب الحاضرون: {vc.joinedSeatNumbers.length} · الغرفة: <span dir="ltr">{vc.roomName}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant">
                    {vc.status === 'live' ? (
                      <>
                        {activeMonitorVc?.id === vc.id ? (
                          <button
                            type="button"
                            onClick={() => setActiveMonitorVc(null)}
                            className="px-3 py-1.5 rounded-lg bg-error text-on-error font-label text-label-sm cursor-pointer"
                          >
                            مغادرة الحصة
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveMonitorVc(vc)}
                            className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                          >
                            دخول الحصة المباشرة
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canManageVirtualClasses}
                          onClick={() => void handleUpdateVirtualStatus(vc, 'ended')}
                          className="px-3 py-1.5 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer disabled:opacity-50"
                        >
                          إنهاء الحصة
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!canManageVirtualClasses}
                          onClick={() => void handleUpdateVirtualStatus(vc, 'live')}
                          className="px-3 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                        >
                          بدء البث
                        </button>
                        <button
                          type="button"
                          disabled={!canManageVirtualClasses}
                          onClick={() => void handleDeleteVirtualClass(vc.id)}
                          className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-error font-label text-label-sm cursor-pointer disabled:opacity-50"
                        >
                          حذف
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {activeMonitorVc && (
              <VirtualClassroom
                roomName={activeMonitorVc.roomName}
                userId={session.email || session.name}
                userName={`${session.name} (إدارة المدرسة)`}
                role="teacher"
                authToken={token}
                sessionTitle={activeMonitorVc.title}
                subjectName={activeMonitorVc.subjectName}
                onLeave={() => setActiveMonitorVc(null)}
              />
            )}
          </section>
        )}

        {/* SCHOOL ACCOUNTS & TEACHER SCOPED PERMISSIONS TAB */}
        {activeNav === 'accounts' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة حسابات المعلمين والصلاحيات ضمن {data.school.name}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  إضافة المعلمين والكنترول والوكلاء وأولياء الأمور والطلاب وتخصيص المواد والصفوف المسموحة لكل معلم وحالة البصمة.
                </p>
              </div>
              {canManageAccounts && (
                <button
                  type="button"
                  onClick={() => setAddAccountOpen(true)}
                  className="px-gutter-md py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  + إنشاء حساب / معلم بصلاحية مخصصة
                </button>
              )}
            </div>

            <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-3 py-3 font-label text-label-md">الاسم والمسمى</th>
                    <th className="px-3 py-3 font-label text-label-md">الدور</th>
                    <th className="px-3 py-3 font-label text-label-md">المعرف / البريد</th>
                    <th className="px-3 py-3 font-label text-label-md">النطاق الأكاديمي والصلاحيات</th>
                    <th className="px-3 py-3 font-label text-label-md">البصمة والحالة</th>
                    <th className="px-3 py-3 font-label text-label-md">إدارة الصلاحيات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {schoolUsers.map((u) => {
                    const subjNames = (u.teacherScope?.allowedSubjects || []).map(
                      (id) => subjectOptions.find((s) => s.id === id)?.name || id
                    );
                    return (
                      <tr key={u.id} className="hover:bg-light-surface-container-low">
                        <td className="px-3 py-3">
                          <div className="font-title text-title-md text-light-on-surface">{u.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">{u.title}</div>
                        </td>
                        <td className="px-3 py-3 font-label text-label-sm text-light-primary">
                          {ROLE_LABELS_AR[u.role]}
                        </td>
                        <td dir="ltr" className="px-3 py-3 font-body text-body-sm text-right">
                          {u.identifier}
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm text-light-on-surface-variant">
                          <div className="tabular-nums flex items-center gap-2">
                            <span>{u.permissions.length} صلاحيات</span>
                            {(u.canManageGrades || u.role === 'principal') && (
                              <span className="text-emerald-700 font-label text-label-sm">
                                · مصرح برصد الدرجات
                              </span>
                            )}
                          </div>
                          {u.role === 'teacher' && u.teacherScope && (() => {
                            const pairs = normalizeTeacherPairs(u.teacherScope);
                            return (
                              <div className="text-light-primary mt-0.5 flex flex-col gap-0.5">
                                {pairs.length > 0 ? (
                                  <span>
                                    الإسناد:{' '}
                                    {pairs
                                      .map((p) => {
                                        const sName =
                                          subjectOptions.find((s) => s.id === p.subjectId)?.name ||
                                          p.subjectId;
                                        return `${p.grade} ← ${sName}`;
                                      })
                                      .join(' | ')}
                                  </span>
                                ) : (
                                  <span>
                                    المواد: {subjNames.length > 0 ? subjNames.join('، ') : 'غير محدد'}
                                    {u.teacherScope.allowedGrades.length > 0 &&
                                      ` · الصفوف: ${u.teacherScope.allowedGrades.join('، ')}`}
                                  </span>
                                )}
                                {u.teacherScope.canEditAssessment && (
                                  <span className="text-emerald-700 font-label text-label-sm">
                                    · مصرح برصد درجات المحصلة (20) لمواده فقط
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          {u.linkedSeatNumbers && u.linkedSeatNumbers.length > 0 && (
                            <div className="text-light-secondary">
                              أبناء مرتبطون: {u.linkedSeatNumbers.join('، ')}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm">
                          <div className={u.status === 'active' ? 'text-light-secondary' : 'text-error'}>
                            {u.status === 'active' ? 'نشط' : 'معلق'}
                          </div>
                          <div className="text-light-on-surface-variant">
                            {u.biometricRegistered
                              ? 'بصمة مربوطة'
                              : u.biometricEnabled === false
                                ? 'البصمة معطلة'
                                : 'متاح للبصمة'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={!canManageAccounts}
                              onClick={() => {
                                setEditingUser(u);
                                setEditUserPermissions([...u.permissions]);
                                setEditUserPassword('');
                                const baseScope = u.teacherScope
                                  ? structuredClone(u.teacherScope)
                                  : {
                                      allowedSubjects: [],
                                      allowedGrades: [],
                                      allowedSections: [],
                                      assignments: [],
                                      canEditAssessment: false,
                                    };
                                const syncedPairs = normalizeTeacherPairs(baseScope);
                                setEditTeacherScope({
                                  ...baseScope,
                                  assignments: syncedPairs,
                                  canEditAssessment: Boolean(baseScope.canEditAssessment),
                                });
                                setEditPairGrade(gradeOptions[0] || '');
                                setEditPairSubjectId(subjectOptions[0]?.id || 'math');
                                setEditUserBiometricEnabled(u.biometricEnabled !== false);
                                setRevokeUserBiometric(false);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              تعديل الصلاحيات
                            </button>
                            <button
                              type="button"
                              disabled={!canManageAccounts}
                              onClick={() => void handleToggleUserStatus(u)}
                              className="px-3 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer disabled:opacity-50"
                            >
                              {u.status === 'active' ? 'تعليق' : 'تفعيل'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* GRADES & EXAM CONTROL TAB */}
        {activeNav === 'grades' && (() => {
          const allYearsMap = new Map<string, SchoolAcademicYear>();
          academicYears.forEach((y) => allYearsMap.set(y.label, y));
          allSchoolStudents.forEach((s) => {
            if (s.academicYear && !allYearsMap.has(s.academicYear)) {
              allYearsMap.set(s.academicYear, {
                id: `yr-der-${s.academicYear}`,
                schoolName: data.school.name,
                label: s.academicYear,
                startDate: '',
                endDate: '',
                isActive: false,
                status: 'مؤرشف',
                isPublished: true,
                isLocked: true,
              });
            }
          });
          const selectableYears = Array.from(allYearsMap.values());
          const workspaceReady = Boolean(gradeEntryYear && gradeEntrySemester && gradeEntryGrade);
          const selectedYearRecord = selectableYears.find((y) => y.label === gradeEntryYear);
          const explicitLock = workspaceReady
            ? academicPeriodLocks.find(
                (l) =>
                  l.academicYear === gradeEntryYear &&
                  l.semester === gradeEntrySemester &&
                  l.grade === gradeEntryGrade
              )
            : undefined;
          const yearArchived = Boolean(
            selectedYearRecord &&
              (selectedYearRecord.status === 'مؤرشف' ||
                selectedYearRecord.isLocked ||
                selectedYearRecord.isPublished)
          );
          const isPeriodLocked = workspaceReady
            ? explicitLock
              ? explicitLock.unlockedByEmergency && !explicitLock.isLocked
                ? false
                : Boolean(explicitLock.isLocked || yearArchived)
              : yearArchived
            : false;
          const isPeriodPublished = workspaceReady
            ? Boolean(explicitLock?.isPublished || yearArchived)
            : false;
          const isEmergencyUnlocked = Boolean(
            explicitLock?.unlockedByEmergency && !explicitLock.isLocked
          );
          const canMutateScores = canEditGrades && !isPeriodLocked;
          const workspaceStudents = workspaceReady
            ? allSchoolStudents.filter(
                (st) =>
                  st.academicYear === gradeEntryYear &&
                  st.grade === gradeEntryGrade &&
                  matchesStudentSmartSearch(st, gradeEntrySearch)
              )
            : [];

          return (
            <section className="flex flex-col gap-gutter-md">
              {/* Required Selection Bar: Year + Semester + Grade + Subject + Smart Search */}
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex flex-col gap-4 shadow-xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-heading text-title-lg text-light-on-surface">
                      مساحة رصد واعتماد الدرجات
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      اختر العام الدراسي والفصل الدراسي والصف الدراسي أولاً لتحميل كشف الرصد وضوابط القفل.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canPublish && workspaceReady && !isPeriodLocked && (
                      <button
                        type="button"
                        onClick={() => void handlePublishAndLockPeriod()}
                        className="px-3.5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary/90 whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-4 h-4 shrink-0" />
                        اعتماد ونشر وإغلاق الفترة
                      </button>
                    )}
                    {isEmergencyUnlocked && canPublish && (
                      <button
                        type="button"
                        onClick={() => void handleRelockPeriod()}
                        className="px-3.5 py-2 rounded-lg bg-amber-600 text-white font-label text-label-sm hover:bg-amber-700 whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-4 h-4 shrink-0" />
                        إعادة قفل الفترة الآن
                      </button>
                    )}
                    {canPublish && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish()}
                        className="px-3.5 py-2 rounded-lg border border-light-outline text-light-on-surface font-label text-label-sm hover:bg-light-surface-container whitespace-nowrap cursor-pointer"
                      >
                        {data.school.resultsPublished ? 'إخفاء بوابة المدرسة مؤقتاً' : 'نشر بوابة المدرسة'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      1. العام الدراسي *
                    </label>
                    <select
                      value={gradeEntryYear}
                      onChange={(e) => setGradeEntryYear(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر العام الدراسي --</option>
                      {selectableYears.map((y) => (
                        <option key={y.id} value={y.label}>
                          {y.label} {y.isActive ? '(نشط)' : '(مؤرشف ومغلق)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      2. الفصل الدراسي *
                    </label>
                    <select
                      value={gradeEntrySemester}
                      onChange={(e) =>
                        setGradeEntrySemester(e.target.value as AcademicSemester | '')
                      }
                      className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر الفصل --</option>
                      <option value="الفصل الدراسي الأول">الفصل الدراسي الأول</option>
                      <option value="الفصل الدراسي الثاني">الفصل الدراسي الثاني</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      3. الصف الدراسي *
                    </label>
                    <select
                      value={gradeEntryGrade}
                      onChange={(e) => setGradeEntryGrade(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر الصف --</option>
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      المادة الدراسية
                    </label>
                    <select
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline bg-light-surface font-label text-label-md"
                    >
                      {subjectOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      بحث ذكي فوري (الاسم أو الجلوس)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={gradeEntrySearch}
                        onChange={(e) => setGradeEntrySearch(e.target.value)}
                        placeholder="اسم الطالب أو رقم الجلوس..."
                        className="w-full pr-9 pl-3 py-2 rounded-lg border border-light-outline bg-light-surface font-body text-body-sm"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Access Restriction Notice if user lacks grade permission */}
              {!canEditGrades && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex items-center gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
                  <p className="font-body text-body-sm">
                    وضع القراءة فقط: تعديل الدرجات محصور في مدير المدرسة أو من يمنحه صلاحية إدارة الدرجات.
                  </p>
                </div>
              )}

              {/* Gate: Must select Academic Year, Semester, and Grade Level */}
              {!workspaceReady ? (
                <div className="rounded-xl border border-dashed border-light-outline bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
                  <span className="material-symbols-outlined text-4xl text-light-primary" aria-hidden="true">
                    tune
                  </span>
                  <h3 className="font-heading text-title-md text-light-on-surface">
                    يرجى اختيار العام الدراسي والفصل والصف أولاً
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                    لضمان دقة الرصد وحماية الأعوام المعتمدة، يتطلب فتح جدول الدرجات تحديد العام الدراسي، الفصل الدراسي، والصف المطلوب.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const activeYr =
                        selectableYears.find((y) => y.isActive)?.label || selectableYears[0]?.label || '';
                      setGradeEntryYear(activeYr);
                      setGradeEntrySemester(data.schoolSettings.activeSemester);
                      setGradeEntryGrade(gradeOptions[0] || '');
                    }}
                    className="mt-1 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-primary/90 cursor-pointer"
                  >
                    تحميل العام والفصل النشط تلقائياً
                  </button>
                </div>
              ) : (
                <>
                  {/* Immutable Period Lock Banner */}
                  {isPeriodLocked && (
                    <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3.5 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Lock className="w-5 h-5 text-amber-700 shrink-0" />
                        <div>
                          <div className="font-label text-label-md font-bold">
                            عام دراسي معتمد ومغلق — لا يمكن التعديل
                          </div>
                          <div className="font-body text-body-sm text-amber-900">
                            تم اعتماد ونشر نتائج ({gradeEntryGrade} — {gradeEntrySemester} — {gradeEntryYear}) وحقول الدرجات مقفلة للحفاظ على سلامة السجل.
                          </div>
                        </div>
                      </div>
                      {session.role === 'principal' && (
                        <button
                          type="button"
                          onClick={() => setUnlockModalOpen(true)}
                          className="px-3.5 py-2 rounded-lg border border-amber-600 bg-white text-amber-900 font-label text-label-sm hover:bg-amber-100 whitespace-nowrap flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                        >
                          <Unlock className="w-4 h-4 shrink-0" />
                          فتح القفل للتصحيح الطارئ
                        </button>
                      )}
                    </div>
                  )}

                  {isEmergencyUnlocked && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-amber-950 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Unlock className="w-4 h-4 text-amber-700 shrink-0" />
                        <span className="font-body text-body-sm">
                          هذه الفترة مفتوحة مؤقتاً للتصحيح الطارئ — يُنصح بإعادة قفلها فور انتهاء التعديل.
                        </span>
                      </div>
                    </div>
                  )}

                  <RapidGradeEntryWorkspace
                    token={token}
                    apiBulkEndpoint="/api/principal/grades/bulk"
                    students={workspaceStudents}
                    subjectOptions={subjectOptions}
                    selectedSubjectId={selectedSubjectId}
                    onSelectSubjectId={setSelectedSubjectId}
                    academicYear={gradeEntryYear}
                    semester={gradeEntrySemester as AcademicSemester}
                    grade={gradeEntryGrade}
                    searchQuery={gradeEntrySearch}
                    gradingRules={data.gradingRules}
                    canMutateScores={canMutateScores}
                    isPeriodLocked={isPeriodLocked}
                    isPeriodPublished={isPeriodPublished}
                    onDataUpdated={(res) => {
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              students: res.students,
                              allStudents: res.allStudents ?? prev.allStudents,
                              evaluations: res.evaluations ?? prev.evaluations,
                            }
                          : prev
                      );
                    }}
                    onNotice={(msg) => showMessage(msg)}
                    onAuthError={onAuthError}
                  />
                </>
              )}

              {/* Principal-only Emergency Unlock Confirmation Modal */}
              {unlockModalOpen && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md"
                  role="dialog"
                  aria-modal="true"
                >
                  <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-xl p-6 flex flex-col gap-4">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-heading text-title-md text-light-on-surface">
                          تنبيه أمني: فتح قفل فترة دراسية معتمدة
                        </h3>
                        <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                          أنت على وشك فتح قفل درجات ({gradeEntryGrade} — {gradeEntrySemester} —{' '}
                          {gradeEntryYear}) للتصحيح الطارئ. سيتم توثيق هذا الإجراء في سجل التدقيق الأمني.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={(e) => void handleEmergencyUnlockPeriod(e)} className="flex flex-col gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">سبب التصحيح الطارئ (مطلوب) *</span>
                        <input
                          type="text"
                          required
                          value={unlockReason}
                          onChange={(e) => setUnlockReason(e.target.value)}
                          placeholder="مثال: تصحيح خطأ رصد بناءً على لجنة المراجعة"
                          className="px-3 py-2 rounded-lg border border-light-outline bg-light-surface"
                        />
                      </label>
                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setUnlockModalOpen(false)}
                          className="px-4 py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-amber-600 text-white font-label text-label-sm hover:bg-amber-700 cursor-pointer"
                        >
                          تأكيد فتح القفل للتصحيح
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* ACADEMIC ROSTERS & REPORTS TAB */}
        {activeNav === 'rosters' && (
          <AcademicRostersReportsView
            schoolName={data.school.name}
            schoolLogoUrl={data.homepageConfig?.logoUrl}
            principalName={data.schoolSettings.principalName}
            students={allSchoolStudents}
            academicYears={academicYears}
            academicPeriodLocks={academicPeriodLocks}
            gradeLevels={gradeLevels}
            classSections={classSections}
            subjectCatalog={subjectOptions}
            gradingRules={data.gradingRules}
            evaluations={data.evaluations}
            financeSummaries={data.financeSummaries}
          />
        )}

        {/* ATTENDANCE, BEHAVIOR & PARENT COMMUNICATION TAB */}
        {activeNav === 'attendance' && (
          <div className="flex flex-col gap-gutter-lg">
            <SmartAttendanceScanner
              role="principal"
              token={token}
              schoolName={data.school.name}
              attendanceMode={data.schoolSettings.attendanceMode}
              students={students}
              attendanceLogs={data.attendanceLogs ?? []}
              onRecorded={(res) => {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        attendanceLogs: res.attendanceLogs ?? prev.attendanceLogs,
                        students: res.students ?? prev.students,
                      }
                    : prev
                );
              }}
            />

            <DailyDiaryPanel
              mode="manage"
              role="principal"
              token={token}
              students={students}
              entries={data.dailyDiaryEntries ?? []}
              onEntriesUpdated={(entries) =>
                setData((prev) => (prev ? { ...prev, dailyDiaryEntries: entries } : prev))
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
            <form
              onSubmit={(e) => void handleRecordAttendance(e)}
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                رصد الحضور اليومي وتقييم السلوك
              </h2>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">الطالب</span>
                <select
                  value={attendanceSeat}
                  onChange={(e) => setAttendanceSeat(e.target.value)}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                >
                  {students.map((st) => (
                    <option key={st.seatNumber} value={st.seatNumber}>
                      {st.name} ({st.seatNumber})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">حالة اليوم</span>
                  <select
                    value={attendanceStatus}
                    onChange={(e) => setAttendanceStatus(e.target.value as AttendanceLogEntry['status'])}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="حاضر">حاضر</option>
                    <option value="غائب">غائب</option>
                    <option value="متأخر">متأخر</option>
                    <option value="بعذر مقبول">بعذر مقبول</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">تعديل السلوك (+/-)</span>
                  <input
                    type="number"
                    min={-10}
                    max={10}
                    value={attendanceDelta}
                    onChange={(e) => setAttendanceDelta(Number(e.target.value) || 0)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">ملاحظة الحضور أو السلوك</span>
                <input
                  type="text"
                  value={attendanceNote}
                  onChange={(e) => setAttendanceNote(e.target.value)}
                  placeholder="مثال: انتظام ومشاركة متميزة"
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant"
                />
              </label>
              <button
                type="submit"
                disabled={!canAttendance}
                className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                تسجيل الحضور والسلوك
              </button>
            </form>

            <form
              onSubmit={(e) => void handleSendNotice(e)}
              className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                إرسال إشعار رسمي لولي الأمر
              </h2>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">الطالب (ولي أمره)</span>
                  <select
                    value={noticeSeat}
                    onChange={(e) => setNoticeSeat(e.target.value)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    {students.map((st) => (
                      <option key={st.seatNumber} value={st.seatNumber}>
                        {st.name} — {st.guardian.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">التصنيف</span>
                  <select
                    value={noticeCategory}
                    onChange={(e) => setNoticeCategory(e.target.value as ParentNotification['category'])}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="أكاديمي">أكاديمي</option>
                    <option value="حضور">حضور</option>
                    <option value="سلوك">سلوك</option>
                    <option value="إداري">إداري</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">عنوان الإشعار</span>
                <input
                  type="text"
                  required
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="مثال: دعوة لقاء أولياء الأمور"
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">نص الرسالة</span>
                <textarea
                  rows={2}
                  required
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="اكتب الرسالة الموجهة لولي الأمر..."
                  className="px-3 py-2 rounded-lg border border-light-outline-variant"
                />
              </label>
              <button
                type="submit"
                disabled={!canCommunicate}
                className="px-gutter-lg py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md cursor-pointer disabled:opacity-50"
              >
                إرسال إلى بوابة ولي الأمر
              </button>
            </form>

            <section className="lg:col-span-12 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-lg">سجل الإشعارات وأعذار أولياء الأمور</h3>
              <div className="divide-y divide-light-outline-variant">
                {data.parentNotices.map((ntc) => (
                  <div key={ntc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-title text-title-md text-light-on-surface">
                        {ntc.title} · <span className="text-light-primary">{ntc.category}</span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface-variant">{ntc.body}</p>
                      <div className="font-body text-body-sm text-light-on-surface-variant">
                        الطالب: {ntc.studentName} · المرسل: {ntc.senderName}
                      </div>
                    </div>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums shrink-0">
                      {ntc.date}
                    </span>
                  </div>
                ))}
              </div>
            </section>
            </div>
          </div>
        )}

        {/* SCHOOL FINANCIAL & TUITION MANAGEMENT TAB */}
        {activeNav === 'finance' && (
          <PrincipalFinanceTab
            token={token}
            schoolName={data.school.name}
            schoolLogoUrl={data.homepageConfig?.logoUrl}
            canManageSettings={canManageSettings}
            academicYears={academicYears}
            gradeOptions={gradeOptions}
            students={students}
            gradeFeeStructures={data.gradeFeeStructures ?? []}
            schoolPaymentMethods={data.schoolPaymentMethods ?? []}
            studentFeePayments={data.studentFeePayments ?? []}
            financeSummaries={data.financeSummaries ?? {}}
            onFinanceUpdated={(patch) =>
              setData((prev) => (prev ? { ...prev, ...patch } : prev))
            }
            onNotice={showMessage}
            onError={showError}
          />
        )}

        {/* WHATSAPP & SMS NOTIFICATIONS CENTER TAB */}
        {activeNav === 'notifications' && (
          <PrincipalNotificationsTab
            token={token}
            schoolName={data.school.name}
            students={students}
            gradeOptions={gradeOptions}
            sectionOptions={sectionOptions}
            financeSummaries={data.financeSummaries ?? {}}
            canCommunicateParents={canCommunicate}
            onParentNoticesUpdated={(notices) =>
              setData((prev) => (prev ? { ...prev, parentNotices: notices } : prev))
            }
            onNotice={showMessage}
            onError={showError}
          />
        )}

        {/* ONLINE STUDENT ADMISSIONS INBOX TAB */}
        {activeNav === 'admissions' && (
          <PrincipalAdmissionsInbox
            token={token}
            schoolName={data.school.name}
            onNotice={showMessage}
            onError={showError}
            onPendingCountChange={setPendingAdmissionsCount}
          />
        )}

        {/* SCHOOL SUBDOMAIN HOMEPAGE & NEWS MANAGEMENT TAB */}
        {activeNav === 'site' && (
          <PrincipalSiteBuilderTab
            school={data.school}
            homepageDraft={homepageDraft}
            setHomepageDraft={setHomepageDraft}
            schoolNews={data.schoolNews}
            canManageNews={canManageNews}
            canPublish={canPublish}
            imagePresets={SCHOOL_IMAGE_PRESETS}
            newsCategories={NEWS_CATEGORIES}
            onSaveHomepage={handleSaveHomepage}
            onTogglePublish={handleTogglePublish}
            onPublishNews={handlePublishNews}
            onToggleNewsProp={handleToggleNewsProp}
            onDeleteNews={handleDeleteNews}
            onOpenSchoolSite={onOpenSchoolSite}
            onError={showError}
          />
        )}

        {/* SECURITY, BIOMETRIC FINGERPRINT & AUDIT LOGS TAB */}
        {activeNav === 'security' && (
          <div className="flex flex-col gap-gutter-lg">
            <BiometricEnrollCard
              token={token}
              session={session}
              policyAllowed={
                data.schoolSettings.allowBiometricLogin &&
                data.schoolSettings.biometricAllowedRoles.includes(session.role)
              }
              serverRegistered={data.biometricRegistered}
              onEnrolled={(updated) => {
                onSessionUpdate?.(updated);
                void loadDashboard();
              }}
            />

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-2">
                سياسة الدخول بالبصمة والحماية المتقدمة للمدرسة
              </h2>

              <div className="flex flex-col gap-gutter-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageBiometrics}
                    checked={settingsDraft.allowBiometricLogin}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, allowBiometricLogin: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-light-primary"
                  />
                  <span className="font-title text-title-md">
                    السماح بتسجيل الدخول عبر بصمة الإصبع (تشفير ECDSA P-256 محلي دون حفظ كلمة المرور)
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageSettings}
                    checked={settingsDraft.enforceStrongPasswords}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, enforceStrongPasswords: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-light-primary"
                  />
                  <span className="font-body text-body-md">
                    فرض كلمات مرور قوية (8 أحرف وأرقام) عند تغيير أو تعيين كلمات المرور
                  </span>
                </label>

                <div className="pt-2">
                  <span className="block font-label text-label-md mb-2">
                    الأدوار المسموح لها استخدام بصمة الإصبع في المدرسة:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(['principal', 'control', 'teacher', 'parent', 'student'] as UserRole[]).map((role) => {
                      const active = settingsDraft.biometricAllowedRoles.includes(role);
                      return (
                        <label
                          key={role}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer font-label text-label-sm ${
                            active
                              ? 'bg-light-secondary-container border-light-secondary text-light-on-secondary-container'
                              : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!canManageBiometrics}
                            checked={active}
                            onChange={(e) => {
                              const nextRoles = e.target.checked
                                ? [...settingsDraft.biometricAllowedRoles, role]
                                : settingsDraft.biometricAllowedRoles.filter((r) => r !== role);
                              setSettingsDraft({ ...settingsDraft, biometricAllowedRoles: nextRoles });
                            }}
                          />
                          <span>{ROLE_LABELS_AR[role]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  disabled={!canManageBiometrics && !canManageSettings}
                  onClick={() =>
                    void handleSaveSchoolSettings(
                      settingsDraft,
                      'تم حفظ سياسة البصمة وإعدادات الأمان للمدرسة بنجاح.'
                    )
                  }
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
                >
                  حفظ سياسة الأمان والبصمة
                </button>
              </div>
            </section>

            {/* School Security Audit Logs */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-lg text-light-on-surface">
                سجل التدقيق الأمني ومحاولات الدخول داخل المدرسة
              </h3>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-3 py-2.5 font-label text-label-sm">الإجراء الأمني</th>
                      <th className="px-3 py-2.5 font-label text-label-sm">المستخدم / المعرف</th>
                      <th className="px-3 py-2.5 font-label text-label-sm">التفاصيل</th>
                      <th className="px-3 py-2.5 font-label text-label-sm">التوقيت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {data.securityAuditLogs.slice(0, 20).map((log) => (
                      <tr key={log.id} className={log.severity === 'critical' ? 'bg-error-container/20' : ''}>
                        <td className="px-3 py-2.5 font-label text-label-sm">{log.action}</td>
                        <td dir="ltr" className="px-3 py-2.5 font-body text-body-sm text-right">
                          {log.actorIdentifier}
                        </td>
                        <td className="px-3 py-2.5 font-body text-body-sm text-light-on-surface-variant">
                          {log.detail}
                        </td>
                        <td dir="ltr" className="px-3 py-2.5 font-body text-body-sm text-right tabular-nums">
                          {log.timestamp.replace('T', ' ').slice(0, 16)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* COMPREHENSIVE STUDENT & SEMESTER SETTINGS TAB */}
        {activeNav === 'settings' && (
          <div className="flex flex-col gap-gutter-lg">
            <AIChatSettingsPanel
              scope="school"
              token={token}
              schoolName={data.school.name}
            />

            <CloudPersistenceCard
              token={token}
              scope={{
                role: 'school',
                schoolId: data.school.id,
                schoolName: data.school.name,
              }}
              onRestored={loadDashboard}
            />

            {/* Local One-Click Full School Database Backup & Restore */}
            <section
              aria-label="النسخ الاحتياطي المحلي الكامل لقاعدة بيانات المدرسة"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className="material-symbols-outlined text-headline-sm text-light-primary shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    database
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      النسخ الاحتياطي المحلي الكامل لقاعدة بيانات المدرسة
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
                      حمّل ملف JSON يحتوي على 100% من سجلات مدرستك (الإعدادات، الهوية، المعلمين، الطلاب، التقييمات الشهرية، الدرجات، الحضور، الأقساط المالية، الأخبار، والفصول الافتراضية) أو استعد نسخة محفوظة مسبقاً.
                    </p>
                  </div>
                </div>
              </div>

              {localBackupError && (
                <div className="rounded-lg border border-error/40 bg-error-container px-4 py-2.5 text-on-error-container font-body text-body-sm">
                  {localBackupError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  disabled={localBackupBusy || localRestoreBusy}
                  onClick={async () => {
                    setLocalBackupError('');
                    setLocalBackupBusy(true);
                    try {
                      const payload = await apiFetch<SchoolFullBackupPayload>(
                        '/api/principal/full-backup',
                        {},
                        token
                      );
                      const fileName = buildSchoolBackupFilename(
                        payload.schoolSlug || data.school.subdomain || data.school.name
                      );
                      const blob = new Blob([JSON.stringify(payload, null, 2)], {
                        type: 'application/json;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = fileName;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      URL.revokeObjectURL(url);
                      emitSaveFeedback(
                        'success',
                        `تم تحميل النسخة الاحتياطية الكاملة للمدرسة (${fileName}) بنجاح.`
                      );
                    } catch (err) {
                      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                        onAuthError(err.status, err.message);
                        return;
                      }
                      const msg =
                        err instanceof Error
                          ? err.message
                          : 'تعذر تحميل النسخة الاحتياطية لقاعدة بيانات المدرسة.';
                      setLocalBackupError(msg);
                      emitSaveFeedback('error', msg);
                    } finally {
                      setLocalBackupBusy(false);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    download
                  </span>
                  <span>
                    {localBackupBusy
                      ? 'جارٍ تجهيز النسخة الاحتياطية...'
                      : 'تحميل نسخة احتياطية كاملة لقاعدة بيانات المدرسة'}
                  </span>
                </button>

                <label className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg border border-light-primary text-light-primary font-label text-label-md hover:bg-light-primary/5 transition-colors cursor-pointer">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    upload_file
                  </span>
                  <span>استعادة قاعدة بيانات المدرسة من ملف محلي</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    disabled={localBackupBusy || localRestoreBusy}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setLocalBackupError('');
                      try {
                        const text = await file.text();
                        const parsed = JSON.parse(text) as unknown;
                        const check = validateSchoolBackupPayload(
                          parsed,
                          data.school.id,
                          data.school.name
                        );
                        if (!check.valid || !check.payload || !check.summary) {
                          const msg =
                            check.error || 'ملف النسخة الاحتياطية غير صالح أو لا يطابق هذه المدرسة.';
                          setLocalBackupError(msg);
                          emitSaveFeedback('error', msg);
                          return;
                        }
                        setPendingRestore({
                          fileName: file.name,
                          payload: check.payload,
                          summary: check.summary,
                        });
                      } catch {
                        const msg = 'تعذر قراءة الملف — تأكد من اختيار ملف JSON صالح غير تالف.';
                        setLocalBackupError(msg);
                        emitSaveFeedback('error', msg);
                      }
                    }}
                  />
                </label>
              </div>
            </section>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveSchoolSettings(settingsDraft);
              }}
              className="flex flex-col gap-gutter-lg"
            >
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-2">
                1. إعدادات الفصل الدراسي والجدول الزمني للمدرسة
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">اسم مدير المدرسة المعتمد</span>
                  <input
                    type="text"
                    disabled={!canManageSettings}
                    value={settingsDraft.principalName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, principalName: e.target.value })}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">الفصل الدراسي النشط</span>
                  <select
                    disabled={!canManageSettings}
                    value={settingsDraft.activeSemester}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        activeSemester: e.target.value as SchoolSettings['activeSemester'],
                      })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="الفصل الدراسي الأول">الفصل الدراسي الأول</option>
                    <option value="الفصل الدراسي الثاني">الفصل الدراسي الثاني</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">تاريخ بداية ونهاية الفصل</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      disabled={!canManageSettings}
                      value={settingsDraft.semesterStartDate}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, semesterStartDate: e.target.value })}
                      className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                    <input
                      type="date"
                      disabled={!canManageSettings}
                      value={settingsDraft.semesterEndDate}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, semesterEndDate: e.target.value })}
                      className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">عدد الحصص اليومية</span>
                  <input
                    type="number"
                    min={4}
                    max={10}
                    disabled={!canManageSettings}
                    value={settingsDraft.dailyPeriodsCount}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, dailyPeriodsCount: Number(e.target.value) || 7 })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">مدة الحصة (بالدقائق)</span>
                  <input
                    type="number"
                    min={30}
                    max={60}
                    disabled={!canManageSettings}
                    value={settingsDraft.periodDurationMinutes}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        periodDurationMinutes: Number(e.target.value) || 45,
                      })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
              </div>

              {/* Smart Attendance Gender-Privacy Mode Setting */}
              <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-2.5">
                <span className="font-title text-title-sm text-light-on-surface">
                  نظام التحضير الذكي وسياسة الخصوصية للطالبات
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ATTENDANCE_MODES.map((m) => {
                    const selected =
                      sanitizeAttendanceMode(settingsDraft.attendanceMode) === m.id;
                    return (
                      <label
                        key={m.id}
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                          selected
                            ? 'border-light-primary bg-light-primary/5'
                            : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="attendanceMode"
                          disabled={!canManageSettings}
                          checked={selected}
                          onChange={() =>
                            setSettingsDraft({
                              ...settingsDraft,
                              attendanceMode: m.id as AttendanceMode,
                            })
                          }
                          className="mt-1"
                        />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-label text-label-sm text-light-on-surface">
                            {m.label}
                          </span>
                          <span className="font-body text-label-sm text-light-on-surface-variant">
                            {m.description}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-2">
                2. الضوابط الشاملة للطالب وولي الأمر والشهادات
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">الحد الأقصى لنسبة الغياب المسموحة (%)</span>
                  <input
                    type="number"
                    min={5}
                    max={30}
                    disabled={!canManageSettings}
                    value={settingsDraft.maxAbsencePercent}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, maxAbsencePercent: Number(e.target.value) || 15 })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">رصيد درجات السلوك الافتراضي للطالب</span>
                  <input
                    type="number"
                    min={50}
                    max={100}
                    disabled={!canManageSettings}
                    value={settingsDraft.behaviorStartScore}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, behaviorStartScore: Number(e.target.value) || 100 })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">تعميم إدارة المدرسة للطلاب وأولياء الأمور</span>
                  <input
                    type="text"
                    disabled={!canManageSettings}
                    value={settingsDraft.schoolAnnouncement}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, schoolAnnouncement: e.target.value })}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">تذييل واعتماد الشهادات الرسمية بالمدرسة</span>
                  <input
                    type="text"
                    disabled={!canManageSettings}
                    value={settingsDraft.certificateFooterNote}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, certificateFooterNote: e.target.value })
                    }
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">
                    خادم الفصول الافتراضية المخصص للمدرسة (اختياري — اتركه فارغاً لاستخدام LiveKit الافتراضي)
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canManageSettings}
                    value={settingsDraft.jitsiCustomDomain || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, jitsiCustomDomain: e.target.value })}
                    placeholder="wss://your-project.livekit.cloud"
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm pt-2">
                {[
                  {
                    key: 'allowVirtualClasses' as const,
                    label: 'تفعيل الدراسة عن بُعد والفصول الافتراضية عبر LiveKit',
                  },
                  {
                    key: 'autoRecordVirtualAttendance' as const,
                    label: 'تسجيل حضور الطالب تلقائياً عند انضمامه للحصة المباشرة (LiveKit)',
                  },
                  {
                    key: 'allowParentPortal' as const,
                    label: 'تفعيل بوابة أولياء الأمور لمتابعة الطلاب',
                  },
                  {
                    key: 'allowParentExcuseSubmit' as const,
                    label: 'السماح لولي الأمر برفع أعذار الغياب إلكترونياً',
                  },
                  {
                    key: 'allowStudentCertificatePrint' as const,
                    label: 'السماح للطالب وولي الأمر بطباعة الشهادة المعتمدة',
                  },
                  {
                    key: 'showSchoolHonorRoll' as const,
                    label: 'إبراز قائمة أوائل المدرسة في البوابة',
                  },
                  {
                    key: 'requireGuardianApprovalForTransfer' as const,
                    label: 'اشتراط موافقة ولي الأمر عند نقل الطالب أو تعديل الشعبة',
                  },
                  {
                    key: 'lockTeacherGradeEntry' as const,
                    label: 'قفل رصد الدرجات على المعلمين أثناء المراجعة النهائية',
                  },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canManageSettings}
                      checked={Boolean(settingsDraft[opt.key])}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, [opt.key]: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-light-primary"
                    />
                    <span className="font-body text-body-md">{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="flex justify-end pt-gutter-md border-t border-light-outline-variant">
                <button
                  type="submit"
                  disabled={!canManageSettings}
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
                >
                  حفظ إعدادات المدرسة والفصل
                </button>
              </div>
            </section>
          </form>
          </div>
        )}
        {activeNav === 'timetable' && (
          <WeeklyTimetableManager
            token={token}
            mode="manage"
            grades={data.gradeLevels.map((g) => g.name)}
            sections={
              data.classSections.length > 0
                ? Array.from(new Set(data.classSections.map((c) => c.sectionName)))
                : ['أ', 'ب', 'ج']
            }
            subjects={data.subjectCatalog}
            virtualClasses={data.virtualClasses}
            onAuthError={onAuthError}
          />
        )}

        {activeNav === 'id-cards' && (
          <StudentIdCardDirectory
            students={data.students}
            schoolName={data.school.name}
            schoolSubdomain={data.school.subdomain}
            academicYear={
              data.academicYears.find((y) => y.status === 'نشط')?.label || '2025 - 2026'
            }
          />
        )}

        {activeNav === 'homework' && (
          <HomeworkQuizManager
            token={token}
            mode="manage"
            grades={data.gradeLevels.map((g) => g.name)}
            sections={
              data.classSections.length > 0
                ? Array.from(new Set(data.classSections.map((c) => c.sectionName)))
                : ['أ', 'ب', 'ج']
            }
            subjects={data.subjectCatalog}
            activeAcademicYear={
              data.academicYears.find((y) => y.status === 'نشط')?.label || '2025 - 2026'
            }
            activeSemester={data.schoolSettings.activeSemester}
            onAuthError={onAuthError}
          />
        )}
      </DashboardShell>

      {/* REGISTER COMPLETE STUDENT (NEW OR TRANSFERRED + FILES) + GUARDIAN MODAL */}
      {registerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between shrink-0">
              <h2 className="font-title text-title-lg text-light-on-surface">
                تسجيل طالب (مستجد أو منقول) وبياناته الشخصية وولي الأمر
              </h2>
              <button type="button" onClick={() => setRegisterModalOpen(false)} className="cursor-pointer">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>

            <form
              onSubmit={(e) => void handleRegisterStudent(e)}
              className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-lg"
            >
              {/* Admission Type Selector */}
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                <span className="font-title text-title-md text-light-on-surface">
                  حالة القيد والالتحاق بالمدرسة *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  {(['مستجد', 'منقول'] as StudentAdmissionType[]).map((kind) => {
                    const active = regForm.admissionType === kind;
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setRegForm({ ...regForm, admissionType: kind })}
                        className={`p-3 rounded-lg border text-right flex items-center justify-between cursor-pointer ${
                          active
                            ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                            : 'bg-light-surface-container-lowest border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        <div>
                          <div className="font-title text-title-md">طالب {kind}</div>
                          <div className="font-body text-body-sm">
                            {kind === 'مستجد'
                              ? 'قبول جديد في الصف الدراسي بالمدرسة'
                              : 'منقول من مدرسة أخرى (يتطلب إرفاق شهادة الانتقال)'}
                          </div>
                        </div>
                        <span className="material-symbols-outlined">
                          {active ? 'radio_button_checked' : 'radio_button_unchecked'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personal & Academic Data */}
              <div>
                <h3 className="font-title text-title-md text-light-primary mb-3 pb-1 border-b border-light-outline-variant">
                  أولاً: البيانات الشخصية والأكاديمية الكاملة للطالب
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">اسم الطالب الرباعي *</span>
                    <input
                      type="text"
                      required
                      value={regForm.name}
                      onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">رقم الجلوس *</span>
                    <input
                      type="text"
                      required
                      value={regForm.seatNumber}
                      onChange={(e) => setRegForm({ ...regForm, seatNumber: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الهوية الوطنية / الإقامة *</span>
                    <input
                      type="text"
                      required
                      value={regForm.nationalId}
                      onChange={(e) => setRegForm({ ...regForm, nationalId: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">تاريخ الميلاد</span>
                    <input
                      type="date"
                      value={regForm.birthDate}
                      onChange={(e) => setRegForm({ ...regForm, birthDate: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">مكان الميلاد</span>
                    <input
                      type="text"
                      value={regForm.birthPlace}
                      onChange={(e) => setRegForm({ ...regForm, birthPlace: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الجنس</span>
                    <select
                      value={regForm.gender}
                      onChange={(e) => {
                        const nextGender = e.target.value as 'ذكر' | 'أنثى';
                        setRegForm({
                          ...regForm,
                          gender: nextGender,
                          // Strictly clear any uploaded photo if changed to female
                          photoDataUrl: nextGender === 'أنثى' ? '' : regForm.photoDataUrl,
                        });
                      }}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="ذكر">ذكر</option>
                      <option value="أنثى">أنثى</option>
                    </select>
                  </label>
                  {/* Optional student photo strictly hidden & disabled for female students */}
                  {regForm.gender === 'ذكر' && (
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">
                        صورة الطالب للتحضير (للذكور فقط — اختياري)
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file || file.size > 400_000) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setRegForm((prev) => ({
                                ...prev,
                                photoDataUrl:
                                  prev.gender === 'ذكر' ? (reader.result as string) : '',
                              }));
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                        className="px-2 py-1.5 rounded-lg border border-light-outline-variant text-label-sm"
                      />
                    </label>
                  )}
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الجنسية</span>
                    <input
                      type="text"
                      value={regForm.nationality}
                      onChange={(e) => setRegForm({ ...regForm, nationality: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">فصيلة الدم</span>
                    <select
                      value={regForm.bloodType}
                      onChange={(e) => setRegForm({ ...regForm, bloodType: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bt) => (
                        <option key={bt} value={bt}>{bt}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الصف الدراسي</span>
                    <select
                      value={regForm.grade}
                      onChange={(e) => setRegForm({ ...regForm, grade: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الشعبة</span>
                    <input
                      type="text"
                      value={regForm.classSection}
                      onChange={(e) => setRegForm({ ...regForm, classSection: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">جوال الطالب (اختياري)</span>
                    <input
                      type="text"
                      value={regForm.studentPhone}
                      onChange={(e) => setRegForm({ ...regForm, studentPhone: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">عنوان السكن التفصيلي</span>
                    <input
                      type="text"
                      value={regForm.address}
                      onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                      placeholder="المدينة، الحي، الشارع"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">كلمة مرور حساب الطالب</span>
                    <input
                      type="password"
                      minLength={6}
                      value={regForm.studentPassword}
                      onChange={(e) => setRegForm({ ...regForm, studentPassword: e.target.value })}
                      placeholder="6 أحرف فأكثر"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
                    <span className="font-label text-label-sm">ملاحظات صحية أو أكاديمية</span>
                    <input
                      type="text"
                      value={regForm.medicalNotes}
                      onChange={(e) => setRegForm({ ...regForm, medicalNotes: e.target.value })}
                      placeholder="حساسية، احتياجات خاصة، أو توصيات تربوية"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                </div>
              </div>

              {/* Transfer Details & Attachments when Transferred */}
              {regForm.admissionType === 'منقول' && (
                <div className="p-gutter-md rounded-lg bg-light-primary-container/30 border border-light-primary/40 flex flex-col gap-gutter-sm">
                  <h3 className="font-title text-title-md text-light-primary">
                    بيانات الانتقال والملفات المرفقة (مطلوب للطالب المنقول)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">اسم المدرسة السابقة *</span>
                      <input
                        type="text"
                        required
                        value={regForm.previousSchoolName}
                        onChange={(e) => setRegForm({ ...regForm, previousSchoolName: e.target.value })}
                        placeholder="مثال: ثانوية الملك فهد"
                        className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">العام الدراسي السابق</span>
                      <input
                        type="text"
                        value={regForm.previousAcademicYear}
                        onChange={(e) => setRegForm({ ...regForm, previousAcademicYear: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">رقم خطاب الموافقة على النقل</span>
                      <input
                        type="text"
                        value={regForm.transferApprovalNumber}
                        onChange={(e) => setRegForm({ ...regForm, transferApprovalNumber: e.target.value })}
                        className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
                      <span className="font-label text-label-sm">سبب الانتقال</span>
                      <input
                        type="text"
                        value={regForm.transferReason}
                        onChange={(e) => setRegForm({ ...regForm, transferReason: e.target.value })}
                        placeholder="انتقال سكن الأسرة / قرب السكن..."
                        className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-sm pt-2">
                    <select
                      value={regAttachType}
                      onChange={(e) => setRegAttachType(e.target.value as StudentAttachment['documentType'])}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm"
                    >
                      <option value="شهادة انتقال">شهادة انتقال</option>
                      <option value="بيان درجات">بيان درجات</option>
                      <option value="ملف صحي / سلوكي">ملف صحي / سلوكي</option>
                      <option value="صورة هوية">صورة هوية</option>
                    </select>
                    <label className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer">
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">attach_file</span>
                      <span>إرفاق ملفات الانتقال (PDF / صور ≤ 2MB)</span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => void handleRegAttachmentFiles(e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {regAttachments.length > 0 && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      {regAttachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant"
                        >
                          <div className="font-body text-body-sm">
                            <span className="font-label text-light-primary">{att.documentType}: </span>
                            <span>{att.fileName}</span>
                            <span className="text-light-on-surface-variant tabular-nums">
                              {' '}
                              ({Math.round(att.sizeBytes / 1024)} KB)
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setRegAttachments((prev) => prev.filter((item) => item.id !== att.id))
                            }
                            className="text-error font-label text-label-sm cursor-pointer"
                          >
                            حذف
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Guardian Details */}
              <div>
                <h3 className="font-title text-title-md text-light-secondary mb-3 pb-1 border-b border-light-outline-variant">
                  ثانياً: بيانات ولي الأمر وتفعيل المتابعة
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">اسم ولي الأمر الكامل *</span>
                    <input
                      type="text"
                      required
                      value={regForm.guardianName}
                      onChange={(e) => setRegForm({ ...regForm, guardianName: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">صلة القرابة</span>
                    <select
                      value={regForm.guardianRelation}
                      onChange={(e) =>
                        setRegForm({ ...regForm, guardianRelation: e.target.value as GuardianInfo['relation'] })
                      }
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="الأب">الأب</option>
                      <option value="الأم">الأم</option>
                      <option value="الأخ">الأخ</option>
                      <option value="الوصي">الوصي</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">رقم هوية ولي الأمر</span>
                    <input
                      type="text"
                      value={regForm.guardianNationalId}
                      onChange={(e) => setRegForm({ ...regForm, guardianNationalId: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">جوال ولي الأمر الأساسي *</span>
                    <input
                      type="text"
                      required
                      value={regForm.guardianPhone}
                      onChange={(e) => setRegForm({ ...regForm, guardianPhone: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">جوال الطوارئ البديل</span>
                    <input
                      type="text"
                      value={regForm.guardianAltPhone}
                      onChange={(e) => setRegForm({ ...regForm, guardianAltPhone: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">البريد الإلكتروني لولي الأمر</span>
                    <input
                      type="email"
                      dir="ltr"
                      value={regForm.guardianEmail}
                      onChange={(e) => setRegForm({ ...regForm, guardianEmail: e.target.value })}
                      placeholder="parent@example.sa"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant text-right"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الوظيفة / جهة العمل</span>
                    <input
                      type="text"
                      value={regForm.guardianJob}
                      onChange={(e) => setRegForm({ ...regForm, guardianJob: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">عنوان السكن</span>
                    <input
                      type="text"
                      value={regForm.guardianAddress}
                      onChange={(e) => setRegForm({ ...regForm, guardianAddress: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </label>
                </div>

                <div className="mt-3 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={regForm.createParentAccount}
                      onChange={(e) => setRegForm({ ...regForm, createParentAccount: e.target.checked })}
                      className="w-4 h-4 rounded text-light-secondary"
                    />
                    <span className="font-label text-label-sm">
                      إنشاء / ربط حساب بوابة ولي الأمر تلقائياً
                    </span>
                  </label>
                  {regForm.createParentAccount && (
                    <input
                      type="password"
                      minLength={6}
                      required
                      value={regForm.parentPassword}
                      onChange={(e) => setRegForm({ ...regForm, parentPassword: e.target.value })}
                      placeholder="كلمة مرور حساب ولي الأمر (6+)"
                      className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest w-full sm:w-64"
                    />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-gutter-sm pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setRegisterModalOpen(false)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  اعتماد وتسجيل الطالب وولي الأمر
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT DOSSIER, ATTACHMENTS & SETTINGS MODAL */}
      {selectedStudent && editStudentDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-title text-title-lg">
                ملف الطالب والمرفقات: {selectedStudent.name} ({editStudentDraft.admissionType || 'مستجد'})
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedStudent(null);
                  setEditStudentDraft(null);
                }}
                className="cursor-pointer"
              >
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>

            <form
              onSubmit={(e) => void handleSaveStudentEdit(e)}
              className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">نوع القبول</span>
                  <select
                    value={editStudentDraft.admissionType || 'مستجد'}
                    onChange={(e) =>
                      setEditStudentDraft({
                        ...editStudentDraft,
                        admissionType: e.target.value as StudentAdmissionType,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="مستجد">مستجد</option>
                    <option value="منقول">منقول من مدرسة أخرى</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">حالة القيد الأكاديمي</span>
                  <select
                    value={editStudentDraft.enrollmentStatus}
                    onChange={(e) =>
                      setEditStudentDraft({
                        ...editStudentDraft,
                        enrollmentStatus: e.target.value as StudentEnrollmentStatus,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="active">منتظم بالدراسة</option>
                    <option value="transferred">منقول</option>
                    <option value="suspended">موقوف مؤقتاً</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الصف والشعبة</span>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={editStudentDraft.grade}
                      onChange={(e) => setEditStudentDraft({ ...editStudentDraft, grade: e.target.value })}
                      className="col-span-2 px-2 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editStudentDraft.classSection}
                      onChange={(e) =>
                        setEditStudentDraft({ ...editStudentDraft, classSection: e.target.value })
                      }
                      className="px-2 py-2 rounded-lg border border-light-outline-variant text-center"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">مكان الميلاد وفصيلة الدم</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editStudentDraft.birthPlace || ''}
                      onChange={(e) =>
                        setEditStudentDraft({ ...editStudentDraft, birthPlace: e.target.value })
                      }
                      placeholder="مكان الميلاد"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant"
                    />
                    <input
                      type="text"
                      value={editStudentDraft.bloodType || ''}
                      onChange={(e) =>
                        setEditStudentDraft({ ...editStudentDraft, bloodType: e.target.value })
                      }
                      placeholder="فصيلة الدم"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant text-center"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">درجة السلوك والمواظبة (من 100)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editStudentDraft.behaviorScore}
                    onChange={(e) =>
                      setEditStudentDraft({ ...editStudentDraft, behaviorScore: Number(e.target.value) || 0 })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">نسبة الحضور (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editStudentDraft.attendanceRate}
                    onChange={(e) =>
                      setEditStudentDraft({ ...editStudentDraft, attendanceRate: Number(e.target.value) || 0 })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اسم ولي الأمر</span>
                  <input
                    type="text"
                    value={editStudentDraft.guardian.name}
                    onChange={(e) =>
                      setEditStudentDraft({
                        ...editStudentDraft,
                        guardian: { ...editStudentDraft.guardian, name: e.target.value },
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">جوال ولي الأمر</span>
                  <input
                    type="text"
                    value={editStudentDraft.guardian.phone}
                    onChange={(e) =>
                      setEditStudentDraft({
                        ...editStudentDraft,
                        guardian: { ...editStudentDraft.guardian, phone: e.target.value },
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>

                {editStudentDraft.admissionType === 'منقول' && (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">المدرسة المنقول منها</span>
                      <input
                        type="text"
                        value={editStudentDraft.previousSchoolName || ''}
                        onChange={(e) =>
                          setEditStudentDraft({ ...editStudentDraft, previousSchoolName: e.target.value })
                        }
                        className="px-3 py-2 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">رقم الموافقة على الانتقال</span>
                      <input
                        type="text"
                        value={editStudentDraft.transferApprovalNumber || ''}
                        onChange={(e) =>
                          setEditStudentDraft({
                            ...editStudentDraft,
                            transferApprovalNumber: e.target.value,
                          })
                        }
                        className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                      />
                    </label>
                  </>
                )}

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm">عنوان السكن وملاحظات صحية</span>
                  <input
                    type="text"
                    value={editStudentDraft.medicalNotes || ''}
                    onChange={(e) =>
                      setEditStudentDraft({ ...editStudentDraft, medicalNotes: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
              </div>

              {/* Transfer / Personal Documents */}
              <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-title text-title-md">الوثائق والمرفقات المحفوظة</span>
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer">
                    <span className="material-symbols-outlined text-title-sm" aria-hidden="true">upload_file</span>
                    <span>إضافة وثيقة جديدة</span>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => void handleEditAttachmentFiles(e, 'شهادة انتقال')}
                      className="hidden"
                    />
                  </label>
                </div>
                {(editStudentDraft.transferAttachments || []).length === 0 ? (
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    لا توجد مرفقات محفوظة في ملف الطالب.
                  </span>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {(editStudentDraft.transferAttachments || []).map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant"
                      >
                        <div className="font-body text-body-sm">
                          <span className="font-label text-light-primary">{att.documentType}: </span>
                          <span>{att.fileName}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <a
                            href={att.dataUrl}
                            download={att.fileName}
                            className="font-label text-label-sm text-light-secondary hover:underline"
                          >
                            تنزيل
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setEditStudentDraft({
                                ...editStudentDraft,
                                transferAttachments: (editStudentDraft.transferAttachments || []).filter(
                                  (x) => x.id !== att.id
                                ),
                              })
                            }
                            className="font-label text-label-sm text-error cursor-pointer"
                          >
                            إزالة
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-gutter-sm pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudent(null);
                    setEditStudentDraft(null);
                  }}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إغلاق
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD CLASSROOM SECTION MODAL */}
      {addClassOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-title text-title-lg">إضافة فصل / شعبة دراسية</h2>
              <button type="button" onClick={() => setAddClassOpen(false)} className="cursor-pointer">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleAddClass(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">الصف الدراسي</span>
                <select
                  value={newClass.grade}
                  onChange={(e) => setNewClass({ ...newClass, grade: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                >
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اسم الشعبة</span>
                  <input
                    type="text"
                    required
                    value={newClass.sectionName}
                    onChange={(e) => setNewClass({ ...newClass, sectionName: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">رمز القاعة</span>
                  <input
                    type="text"
                    value={newClass.roomCode}
                    onChange={(e) => setNewClass({ ...newClass, roomCode: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">رائد الفصل</span>
                <input
                  type="text"
                  value={newClass.homeroomTeacher}
                  onChange={(e) => setNewClass({ ...newClass, homeroomTeacher: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant"
                />
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">السعة القصوى</span>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={newClass.capacity}
                    onChange={(e) => setNewClass({ ...newClass, capacity: Number(e.target.value) || 30 })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الحصص اليومية</span>
                  <input
                    type="number"
                    min={4}
                    max={10}
                    value={newClass.dailyPeriods}
                    onChange={(e) => setNewClass({ ...newClass, dailyPeriods: Number(e.target.value) || 7 })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddClassOpen(false)}
                  className="px-4 py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  إضافة الشعبة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE SCHOOL ACCOUNT + TEACHER SUBJECT/GRADE SCOPE MODAL */}
      {addAccountOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-title text-title-lg">إنشاء حساب مدرسة وتخصيص صلاحيات المواد والصفوف</h2>
              <button type="button" onClick={() => setAddAccountOpen(false)} className="cursor-pointer">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleCreateAccount(e)} className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الدور الوظيفي</span>
                  <select
                    value={newAccount.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      setNewAccount({
                        ...newAccount,
                        role: nextRole,
                        permissions: [...DEFAULT_ROLE_PERMISSIONS[nextRole]],
                      });
                    }}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="teacher">معلم</option>
                    <option value="control">كنترول / مشرف</option>
                    <option value="principal">وكيل / مدير مدرسة مساعد</option>
                    <option value="parent">ولي أمر</option>
                    <option value="student">طالب</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الاسم الكامل *</span>
                  <input
                    type="text"
                    required
                    value={newAccount.name}
                    onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">البريد / المعرف الأكاديمي *</span>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newAccount.identifier}
                    onChange={(e) => setNewAccount({ ...newAccount, identifier: e.target.value })}
                    placeholder="user@alnoor.najah-edu.sa"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">المسمى الوظيفي</span>
                  <input
                    type="text"
                    value={newAccount.title}
                    onChange={(e) => setNewAccount({ ...newAccount, title: e.target.value })}
                    placeholder="معلم رياضيات / مرشد طلابي"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">رقم الجوال</span>
                  <input
                    type="text"
                    value={newAccount.phone}
                    onChange={(e) => setNewAccount({ ...newAccount, phone: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">كلمة المرور (6 أحرف فأكثر) *</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newAccount.password}
                    onChange={(e) => setNewAccount({ ...newAccount, password: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                {newAccount.role === 'parent' && (
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">أرقام جلوس الأبناء المرتبطين (مفصولة بفاصلة)</span>
                    <input
                      type="text"
                      dir="ltr"
                      value={newAccount.linkedSeatNumbersText}
                      onChange={(e) =>
                        setNewAccount({ ...newAccount, linkedSeatNumbersText: e.target.value })
                      }
                      placeholder="204815, 201101"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant text-right tabular-nums"
                    />
                  </label>
                )}
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAccount.biometricEnabled}
                    onChange={(e) => setNewAccount({ ...newAccount, biometricEnabled: e.target.checked })}
                  />
                  <span className="font-label text-label-sm">السماح لهذا الحساب بالدخول ببصمة الإصبع</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAccount.mustChangePassword}
                    onChange={(e) => setNewAccount({ ...newAccount, mustChangePassword: e.target.checked })}
                  />
                  <span className="font-label text-label-sm">إلزام تغيير كلمة المرور عند الدخول الأول</span>
                </label>
              </div>

              {newAccount.role === 'teacher' && (
                <div className="p-gutter-md rounded-lg bg-light-primary-container/25 border border-light-primary/40 flex flex-col gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-title text-title-md text-light-primary">
                      مصفوفة إسناد المواد والصفوف للمعلم (صف + مادة)
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      حدد الأزواج الدقيقة المسموح للمعلم بتدريسها ورصد محصلتها. لن يرى المعلم أي مواد أخرى.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[160px]">
                      <label className="block font-label text-label-sm mb-1">الصف الدراسي</label>
                      <select
                        value={newPairGrade || gradeOptions[0] || ''}
                        onChange={(e) => setNewPairGrade(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                      >
                        {gradeOptions.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex-1 min-w-[140px]">
                      <label className="block font-label text-label-sm mb-1">المادة الدراسية</label>
                      <select
                        value={newPairSubjectId}
                        onChange={(e) => setNewPairSubjectId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                      >
                        {subjectOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetGrade = newPairGrade || gradeOptions[0] || '';
                        const targetSubject = newPairSubjectId || subjectOptions[0]?.id || '';
                        if (!targetGrade || !targetSubject) return;
                        setNewAccount((prev) => {
                          const exists = prev.assignments.some(
                            (p) => p.grade === targetGrade && p.subjectId === targetSubject
                          );
                          if (exists) return prev;
                          const nextAssignments = [
                            ...prev.assignments,
                            { grade: targetGrade, subjectId: targetSubject },
                          ];
                          return {
                            ...prev,
                            assignments: nextAssignments,
                            allowedGrades: Array.from(new Set(nextAssignments.map((p) => p.grade))),
                            allowedSubjects: Array.from(
                              new Set(nextAssignments.map((p) => p.subjectId))
                            ),
                          };
                        });
                      }}
                      className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
                    >
                      + إضافة إسناد
                    </button>
                  </div>

                  {newAccount.assignments.length === 0 ? (
                    <p className="font-body text-body-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      لم تتم إضافة أي زوج (صف + مادة) بعد.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {newAccount.assignments.map((pair) => {
                        const subjLabel =
                          subjectOptions.find((s) => s.id === pair.subjectId)?.name ||
                          pair.subjectId;
                        return (
                          <span
                            key={`${pair.grade}|||${pair.subjectId}`}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-primary/35 font-label text-label-sm text-light-on-surface"
                          >
                            <span>
                              {pair.grade} ← <strong>{subjLabel}</strong>
                            </span>
                            <button
                              type="button"
                              aria-label={`إزالة ${subjLabel} - ${pair.grade}`}
                              onClick={() =>
                                setNewAccount((prev) => {
                                  const nextAssignments = prev.assignments.filter(
                                    (p) =>
                                      !(
                                        p.grade === pair.grade &&
                                        p.subjectId === pair.subjectId
                                      )
                                  );
                                  return {
                                    ...prev,
                                    assignments: nextAssignments,
                                    allowedGrades: Array.from(
                                      new Set(nextAssignments.map((p) => p.grade))
                                    ),
                                    allowedSubjects: Array.from(
                                      new Set(nextAssignments.map((p) => p.subjectId))
                                    ),
                                  };
                                })
                              }
                              className="text-error hover:opacity-75 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الشعب المصرح بها (اتركها فارغة لكل الشعب):</span>
                    {renderScopeChips(
                      sectionOptions.map((sec) => ({ id: sec, name: `شعبة ${sec}` })),
                      newAccount.allowedSections,
                      (id) =>
                        setNewAccount((prev) => ({
                          ...prev,
                          allowedSections: prev.allowedSections.includes(id)
                            ? prev.allowedSections.filter((x) => x !== id)
                            : [...prev.allowedSections, id],
                        }))
                    )}
                  </div>

                  <label className="flex items-start gap-2.5 p-3 rounded-lg border border-emerald-300 bg-emerald-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAccount.canEditAssessment}
                      onChange={(e) =>
                        setNewAccount((prev) => ({ ...prev, canEditAssessment: e.target.checked }))
                      }
                      className="mt-0.5 w-4 h-4 rounded text-emerald-700"
                    />
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-sm text-emerald-950 font-bold">
                        صلاحية رصد درجات المحصلة لمواده المخصصة (20 درجة)
                      </span>
                      <span className="font-body text-body-sm text-emerald-900">
                        ملاحظة: رصد درجة الاختبار النهائي (30 درجة) يظل مقيداً حصرياً بمدير المدرسة ولجنة الكنترول.
                      </span>
                    </div>
                  </label>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
                <span className="font-title text-title-md">مصفوفة الصلاحيات الممنوحة لهذا الحساب</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availablePermissions.map((perm) => {
                    const checked = newAccount.permissions.includes(perm.key);
                    return (
                      <label
                        key={perm.key}
                        className="p-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-start gap-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...newAccount.permissions, perm.key]
                              : newAccount.permissions.filter((k) => k !== perm.key);
                            setNewAccount({ ...newAccount, permissions: next });
                          }}
                          className="mt-1 w-4 h-4 rounded text-light-primary"
                        />
                        <div className="flex flex-col">
                          <span className="font-label text-label-sm">{perm.label}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {perm.description}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddAccountOpen(false)}
                  className="px-4 py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  إنشاء الحساب وتفعيل الصلاحيات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT EXISTING SCHOOL USER PERMISSIONS + TEACHER SCOPE + BIOMETRICS MODAL */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/65 backdrop-blur-xs p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-title text-title-lg">
                تعديل صلاحيات ونطاق الحساب: {editingUser.name}
              </h2>
              <button type="button" onClick={() => setEditingUser(null)} className="cursor-pointer">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleSaveUserPermissions(e)} className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md">
              {editingUser.role === 'teacher' && (() => {
                const currentPairs = editTeacherScope.assignments || [];
                return (
                  <div className="p-gutter-md rounded-lg bg-light-primary-container/25 border border-light-primary/40 flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-light-primary">
                        مصفوفة إسناد المواد والصفوف للمعلم (صف + مادة)
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        يُحجب باقي المواد تلقائياً عن حساب المعلم في لوحة المعلم وفي الخادم.
                      </span>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1 min-w-[160px]">
                        <label className="block font-label text-label-sm mb-1">الصف الدراسي</label>
                        <select
                          value={editPairGrade || gradeOptions[0] || ''}
                          onChange={(e) => setEditPairGrade(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                        >
                          {gradeOptions.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex-1 min-w-[140px]">
                        <label className="block font-label text-label-sm mb-1">المادة الدراسية</label>
                        <select
                          value={editPairSubjectId}
                          onChange={(e) => setEditPairSubjectId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                        >
                          {subjectOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const targetGrade = editPairGrade || gradeOptions[0] || '';
                          const targetSubject = editPairSubjectId || subjectOptions[0]?.id || '';
                          if (!targetGrade || !targetSubject) return;
                          setEditTeacherScope((prev) => {
                            const list = prev.assignments || [];
                            if (
                              list.some(
                                (p) => p.grade === targetGrade && p.subjectId === targetSubject
                              )
                            ) {
                              return prev;
                            }
                            const nextAssignments = [
                              ...list,
                              { grade: targetGrade, subjectId: targetSubject },
                            ];
                            return {
                              ...prev,
                              assignments: nextAssignments,
                              allowedGrades: Array.from(
                                new Set(nextAssignments.map((p) => p.grade))
                              ),
                              allowedSubjects: Array.from(
                                new Set(nextAssignments.map((p) => p.subjectId))
                              ),
                            };
                          });
                        }}
                        className="px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer whitespace-nowrap"
                      >
                        + إضافة إسناد
                      </button>
                    </div>

                    {currentPairs.length === 0 ? (
                      <p className="font-body text-body-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        لا توجد صفوف ومواد مسندة لهذا المعلم حالياً.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {currentPairs.map((pair) => {
                          const subjLabel =
                            subjectOptions.find((s) => s.id === pair.subjectId)?.name ||
                            pair.subjectId;
                          return (
                            <span
                              key={`${pair.grade}|||${pair.subjectId}`}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest border border-light-primary/35 font-label text-label-sm text-light-on-surface"
                            >
                              <span>
                                {pair.grade} ← <strong>{subjLabel}</strong>
                              </span>
                              <button
                                type="button"
                                aria-label={`إزالة ${subjLabel} - ${pair.grade}`}
                                onClick={() =>
                                  setEditTeacherScope((prev) => {
                                    const nextAssignments = (prev.assignments || []).filter(
                                      (p) =>
                                        !(
                                          p.grade === pair.grade &&
                                          p.subjectId === pair.subjectId
                                        )
                                    );
                                    return {
                                      ...prev,
                                      assignments: nextAssignments,
                                      allowedGrades: Array.from(
                                        new Set(nextAssignments.map((p) => p.grade))
                                      ),
                                      allowedSubjects: Array.from(
                                        new Set(nextAssignments.map((p) => p.subjectId))
                                      ),
                                    };
                                  })
                                }
                                className="text-error hover:opacity-75 cursor-pointer"
                              >
                                ×
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">الشعب:</span>
                      {renderScopeChips(
                        sectionOptions.map((sec) => ({ id: sec, name: `شعبة ${sec}` })),
                        editTeacherScope.allowedSections,
                        (id) =>
                          setEditTeacherScope((prev) => ({
                            ...prev,
                            allowedSections: prev.allowedSections.includes(id)
                              ? prev.allowedSections.filter((x) => x !== id)
                              : [...prev.allowedSections, id],
                          }))
                      )}
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-lg border border-emerald-300 bg-emerald-50/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editTeacherScope.canEditAssessment)}
                        onChange={(e) =>
                          setEditTeacherScope((prev) => ({
                            ...prev,
                            canEditAssessment: e.target.checked,
                          }))
                        }
                        className="mt-0.5 w-4 h-4 rounded text-emerald-700"
                      />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-label text-label-sm text-emerald-950 font-bold">
                          صلاحية رصد درجات المحصلة لمواده المخصصة (20 درجة)
                        </span>
                        <span className="font-body text-body-sm text-emerald-900">
                          ملاحظة: رصد درجة الاختبار النهائي (30 درجة) يظل مقيداً حصرياً بمدير المدرسة ولجنة الكنترول.
                        </span>
                      </div>
                    </label>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {availablePermissions.map((perm) => {
                  const checked = editUserPermissions.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className="p-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-start gap-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setEditUserPermissions((prev) =>
                            e.target.checked
                              ? [...prev, perm.key]
                              : prev.filter((k) => k !== perm.key)
                          );
                        }}
                        className="mt-1 w-4 h-4 rounded text-light-primary"
                      />
                      <div className="flex flex-col">
                        <span className="font-label text-label-sm">{perm.label}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {perm.description}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editUserBiometricEnabled}
                    onChange={(e) => setEditUserBiometricEnabled(e.target.checked)}
                  />
                  <span className="font-label text-label-sm">تفعيل ميزة الدخول ببصمة الإصبع لهذا الحساب</span>
                </label>
                {editingUser.biometricRegistered && (
                  <label className="flex items-center gap-2 cursor-pointer text-error">
                    <input
                      type="checkbox"
                      checked={revokeUserBiometric}
                      onChange={(e) => setRevokeUserBiometric(e.target.checked)}
                    />
                    <span className="font-label text-label-sm">إلغاء ربط البصمة المسجلة حالياً</span>
                  </label>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">تحديث كلمة المرور (اختياري)</span>
                <input
                  type="password"
                  minLength={6}
                  value={editUserPassword}
                  onChange={(e) => setEditUserPassword(e.target.value)}
                  placeholder="اتركه فارغاً للإبقاء على كلمة المرور الحالية"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant"
                />
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  حفظ الصلاحيات والتعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline confirmation modal for Local Full School Database Restore */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !localRestoreBusy) {
              setPendingRestore(null);
            }
          }}
        >
          <div className="bg-white border border-light-outline-variant rounded-xl shadow-2xl w-full max-w-lg p-6 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span
                className="material-symbols-outlined text-headline-md text-amber-600 shrink-0"
                aria-hidden="true"
              >
                warning
              </span>
              <div className="flex flex-col gap-1 min-w-0">
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  تأكيد استعادة قاعدة بيانات المدرسة
                </h3>
                <p className="font-body text-body-sm text-light-on-surface-variant break-words">
                  سيؤدي اعتماد الاستعادة من الملف <span className="font-mono font-semibold">{pendingRestore.fileName}</span> إلى استبدال سجلات مدرسة <span className="font-semibold">{data?.school.name}</span> الحالية ببيانات النسخة المرفوعة. يُنصح بتحميل نسخة احتياطية حالية أولاً.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3 text-center">
              {[
                { label: 'الطلاب', val: pendingRestore.summary.students },
                { label: 'المعلمون', val: pendingRestore.summary.teachers },
                { label: 'سجلات الحضور', val: pendingRestore.summary.attendanceLogs },
                { label: 'المدفوعات المالية', val: pendingRestore.summary.studentFeePayments },
                { label: 'الأخبار والمنشورات', val: pendingRestore.summary.schoolNews },
                { label: 'الفصول الافتراضية', val: pendingRestore.summary.virtualClasses },
              ].map((stat) => (
                <div key={stat.label} className="bg-white rounded-md border border-light-outline-variant/60 p-2">
                  <span className="block font-mono text-title-md font-bold text-light-primary tabular-nums">
                    {stat.val}
                  </span>
                  <span className="block font-body text-body-sm text-light-on-surface-variant">
                    {stat.label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                disabled={localRestoreBusy}
                onClick={() => setPendingRestore(null)}
                className="px-4 py-2 min-h-[40px] rounded-lg border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={localRestoreBusy}
                onClick={async () => {
                  setLocalRestoreBusy(true);
                  setLocalBackupError('');
                  try {
                    const res = await apiFetch<{
                      ok: boolean;
                      studentsCount: number;
                      teachersCount: number;
                    }>(
                      '/api/principal/full-backup/restore',
                      {
                        method: 'POST',
                        body: JSON.stringify(pendingRestore.payload),
                      },
                      token
                    );
                    setPendingRestore(null);
                    await loadDashboard();
                    emitSaveFeedback(
                      'success',
                      `تمت استعادة قاعدة بيانات المدرسة بنجاح (${res.studentsCount} طالباً و${res.teachersCount} معلماً).`
                    );
                  } catch (err) {
                    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
                      onAuthError(err.status, err.message);
                      return;
                    }
                    const msg =
                      err instanceof Error
                        ? err.message
                        : 'فشلت عملية استعادة قاعدة بيانات المدرسة.';
                    setLocalBackupError(msg);
                    emitSaveFeedback('error', msg);
                  } finally {
                    setLocalRestoreBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2 min-h-[40px] rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:opacity-95 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  restore
                </span>
                <span>{localRestoreBusy ? 'جارٍ الاستعادة...' : 'تأكيد واستعادة البيانات'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
