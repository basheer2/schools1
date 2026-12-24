import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Search, ShieldAlert, Unlock } from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import { emitSaveFeedback } from '../utils/feedbackBus';
import type {
  AcademicPeriodLock,
  AcademicSemester,
  AuthSession,
  ClassRoomSection,
  GuardianInfo,
  ManagedUser,
  PermissionKey,
  School,
  SchoolAcademicYear,
  SchoolGradeLevel,
  SchoolSettings,
  StudentAdmissionType,
  StudentAttachment,
  StudentEvaluation,
  StudentFinanceSummary,
  StudentRecord,
  SubjectCatalogItem,
} from '../types';
import { matchesStudentSmartSearch } from '../utils/arabicSearch';
import { evaluateSubject } from '../utils/grading';
import {
  ROLE_LABELS_AR,
  hasGradeManagementAccess,
  hasPermission,
} from '../utils/permissions';
import { AcademicRostersReportsView } from './AcademicRostersReportsView';
import { BiometricEnrollCard } from './BiometricEnrollCard';
import { BrandLogo } from './BrandLogo';
import { RapidGradeEntryWorkspace } from './RapidGradeEntryWorkspace';

interface ExamControlDashboardProps {
  token: string;
  session: AuthSession;
  onSessionUpdate?: (updated: AuthSession) => void;
  onAuthError: (status: number, message: string) => void;
  onLogout: () => void;
}

interface TeacherRow {
  id: string;
  name: string;
  subject: string;
  classes: string;
  status: string;
}

interface ControlDashboardData {
  school: School;
  schoolSettings?: SchoolSettings;
  academicYears?: SchoolAcademicYear[];
  academicPeriodLocks?: AcademicPeriodLock[];
  subjectCatalog?: SubjectCatalogItem[];
  students: StudentRecord[];
  allStudents?: StudentRecord[];
  evaluations?: Record<string, StudentEvaluation>;
  financeSummaries?: Record<string, StudentFinanceSummary>;
  teachers: TeacherRow[];
  managedUsers: ManagedUser[];
  gradeLevels?: SchoolGradeLevel[];
  classSections?: ClassRoomSection[];
  permissions?: PermissionKey[];
  canManageGrades?: boolean;
  biometricPolicyAllowed?: boolean;
  biometricRegistered?: boolean;
  gradingRules: {
    maxCourseworkPerTerm: number;
    maxExamPerTerm: number;
    termPassThreshold: number;
    honorRollTopCount: number;
  };
}

type ControlSection = 'overview' | 'users' | 'classes' | 'control' | 'rosters';

const ALLOWED_FILE_MIMES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

function readControlAttachment(
  file: File,
  documentType: StudentAttachment['documentType']
): Promise<StudentAttachment> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_FILE_MIMES.has(file.type.toLowerCase())) {
      reject(new Error(`نوع الملف "${file.name}" غير مدعوم. المسموح: PDF أو PNG/JPG/WEBP.`));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error(`حجم الملف "${file.name}" يتجاوز 2 ميجابايت.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('تعذر قراءة الملف.'));
        return;
      }
      resolve({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: file.name,
        mimeType: file.type.toLowerCase(),
        sizeBytes: file.size,
        documentType,
        uploadedAt: new Date().toISOString().slice(0, 10),
        dataUrl,
      });
    };
    reader.onerror = () => reject(new Error('فشل قراءة الملف.'));
    reader.readAsDataURL(file);
  });
}

export const ExamControlDashboard: React.FC<ExamControlDashboardProps> = ({
  token,
  session,
  onSessionUpdate,
  onAuthError,
  onLogout,
}) => {
  const [data, setData] = useState<ControlDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<ControlSection>('control');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('physics');
  const [gradeEntryYear, setGradeEntryYear] = useState<string>('');
  const [gradeEntrySemester, setGradeEntrySemester] = useState<AcademicSemester | ''>('');
  const [gradeEntryGrade, setGradeEntryGrade] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [noticeMessage, setNoticeMessage] = useState<string>('');
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newSeatNumber, setNewSeatNumber] = useState('');
  const [newNationalId, setNewNationalId] = useState('');
  const [newBirthDate, setNewBirthDate] = useState('2009-04-12');
  const [newBirthPlace, setNewBirthPlace] = useState('صنعاء');
  const [newGender, setNewGender] = useState<'ذكر' | 'أنثى'>('ذكر');
  const [newBloodType, setNewBloodType] = useState('O+');
  const [newGrade, setNewGrade] = useState('الثالث الثانوي — علمي');
  const [newClassSection, setNewClassSection] = useState('أ');
  const [newStudentPhone, setNewStudentPhone] = useState('');
  const [newStudentPassword, setNewStudentPassword] = useState('');
  const [newAdmissionType, setNewAdmissionType] = useState<StudentAdmissionType>('مستجد');
  const [newPreviousSchool, setNewPreviousSchool] = useState('');
  const [newTransferNumber, setNewTransferNumber] = useState('');
  const [newAttachments, setNewAttachments] = useState<StudentAttachment[]>([]);
  const [newGuardianName, setNewGuardianName] = useState('');
  const [newGuardianRelation, setNewGuardianRelation] = useState<GuardianInfo['relation']>('الأب');
  const [newGuardianNationalId, setNewGuardianNationalId] = useState('');
  const [newGuardianPhone, setNewGuardianPhone] = useState('');
  const [newGuardianEmail, setNewGuardianEmail] = useState('');
  const [newGuardianAddress, setNewGuardianAddress] = useState('');
  const [createParentAccount, setCreateParentAccount] = useState(true);
  const [newParentPassword, setNewParentPassword] = useState('');
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({});

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<ControlDashboardData>('/api/control/dashboard', {}, token);
      setData(res);
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    } finally {
      setLoading(false);
    }
  }, [token, onAuthError]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const students = useMemo(() => data?.students ?? [], [data]);
  const allSchoolStudents = useMemo(
    () => (data?.allStudents && data.allStudents.length > 0 ? data.allStudents : students),
    [data?.allStudents, students]
  );
  const academicYears = useMemo(() => data?.academicYears ?? [], [data?.academicYears]);
  const academicPeriodLocks = useMemo(
    () => data?.academicPeriodLocks ?? [],
    [data?.academicPeriodLocks]
  );
  const school = data?.school;
  const teachers = data?.teachers ?? [];
  const managedUsers = data?.managedUsers ?? [];
  const gradingRules = data?.gradingRules ?? {
    maxCourseworkPerTerm: 20,
    maxExamPerTerm: 30,
    termPassThreshold: 25,
    honorRollTopCount: 10,
  };

  const gradeOptions = useMemo(() => {
    const catalogGrades = (data?.gradeLevels ?? []).filter((g) => g.active).map((g) => g.name);
    const studentGrades = allSchoolStudents.map((s) => s.grade);
    return Array.from(new Set([...catalogGrades, ...studentGrades]));
  }, [data?.gradeLevels, allSchoolStudents]);

  const effectivePermissions = data?.permissions || session.permissions;
  const canEditGrades = hasGradeManagementAccess(
    session.role,
    effectivePermissions,
    data?.canManageGrades ?? session.canManageGrades
  );
  const canPublish = hasPermission(effectivePermissions, 'publish_results');
  const canManageStudents = hasPermission(effectivePermissions, 'manage_students');
  const canManageAccounts = hasPermission(effectivePermissions, 'manage_accounts');

  const subjectOptions = useMemo(() => {
    if (data?.subjectCatalog && data.subjectCatalog.length > 0) {
      return data.subjectCatalog;
    }
    const first = allSchoolStudents[0] || students[0];
    return first
      ? first.subjects.map((s) => ({ id: s.id, name: s.name }))
      : [{ id: 'physics', name: 'الفيزياء' }];
  }, [data?.subjectCatalog, allSchoolStudents, students]);

  const currentSubjectName =
    subjectOptions.find((s) => s.id === selectedSubjectId)?.name || 'الفيزياء';

  const workspaceReady = Boolean(gradeEntryYear && gradeEntrySemester && gradeEntryGrade);

  const filteredStudents = useMemo(() => {
    if (!workspaceReady) return [];
    return allSchoolStudents.filter(
      (st) =>
        st.academicYear === gradeEntryYear &&
        st.grade === gradeEntryGrade &&
        matchesStudentSmartSearch(st, searchQuery)
    );
  }, [allSchoolStudents, workspaceReady, gradeEntryYear, gradeEntryGrade, searchQuery]);

  const metrics = useMemo(() => {
    let passed = 0;
    let failing = 0;
    students.forEach((st) => {
      const subj = st.subjects.find((s) => s.id === selectedSubjectId) || st.subjects[0];
      if (!subj) return;
      const ev = evaluateSubject(subj, gradingRules.termPassThreshold);
      if (ev.passed) passed += 1;
      else failing += 1;
    });
    const passRate = students.length > 0 ? ((passed / students.length) * 100).toFixed(1) : '0.0';
    return { passRate, failing };
  }, [students, selectedSubjectId, gradingRules.termPassThreshold]);

  if (loading || !data || !school) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري التحقق من صلاحية إدارة المدرسة والكنترول...
      </div>
    );
  }

  const handleTogglePublish = async () => {
    try {
      const res = await apiFetch<{ school: School; academicPeriodLocks?: AcademicPeriodLock[] }>(
        '/api/control/publish',
        {
          method: 'PATCH',
          body: JSON.stringify(
            workspaceReady
              ? {
                  academicYear: gradeEntryYear,
                  semester: gradeEntrySemester,
                  grade: gradeEntryGrade,
                }
              : {}
          ),
        },
        token
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              school: res.school,
              academicPeriodLocks: res.academicPeriodLocks || prev.academicPeriodLocks,
            }
          : prev
      );
      setNoticeMessage(
        res.school.resultsPublished
          ? 'تم تفعيل نشر النتائج للطلاب وإقفال الفترة المعتمدة تلقائياً.'
          : 'تم إيقاف نشر النتائج مؤقتاً للمراجعة.'
      );
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    }
  };

  const handlePublishAndLockPeriod = async () => {
    if (!workspaceReady) return;
    try {
      const res = await apiFetch<{
        academicPeriodLocks: AcademicPeriodLock[];
        school: School;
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
              school: res.school,
              academicPeriodLocks: res.academicPeriodLocks,
            }
          : prev
      );
      setNoticeMessage(
        `تم اعتماد ونشر وإغلاق (${gradeEntryGrade} — ${gradeEntrySemester} — ${gradeEntryYear}) بنجاح.`
      );
    } catch (err) {
      if (err instanceof ApiError) setNoticeMessage(err.message);
    }
  };

  const handleEmergencyUnlockPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceReady) return;
    try {
      const res = await apiFetch<{ academicPeriodLocks: AcademicPeriodLock[] }>(
        '/api/principal/academic-locks/unlock',
        {
          method: 'PATCH',
          body: JSON.stringify({
            academicYear: gradeEntryYear,
            semester: gradeEntrySemester,
            grade: gradeEntryGrade,
            reason: unlockReason.trim(),
            confirmEmergency: true,
          }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, academicPeriodLocks: res.academicPeriodLocks } : prev
      );
      setUnlockModalOpen(false);
      setUnlockReason('');
      setNoticeMessage(
        `تم فتح قفل (${gradeEntryGrade} — ${gradeEntrySemester}) للتصحيح الطارئ وتسجيل الإجراء.`
      );
    } catch (err) {
      if (err instanceof ApiError) setNoticeMessage(err.message);
    }
  };

  const handleRelockPeriod = async () => {
    if (!workspaceReady) return;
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
      setNoticeMessage(
        `تمت إعادة إقفال (${gradeEntryGrade} — ${gradeEntrySemester}) وحماية الدرجات.`
      );
    } catch (err) {
      if (err instanceof ApiError) setNoticeMessage(err.message);
    }
  };

  const handleRollover = async () => {
    try {
      const res = await apiFetch<{ school: School }>(
        '/api/control/rollover',
        { method: 'POST' },
        token
      );
      setData((prev) => (prev ? { ...prev, school: res.school } : prev));
      setNoticeMessage('تم تأكيد أرشفة نتائج العام 2025 - 2026 وتجهيز الترحيل السنوي.');
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    }
  };

  const handleControlAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    try {
      const parsed = await Promise.all(files.map((f) => readControlAttachment(f, 'شهادة انتقال')));
      setNewAttachments((prev) => [...prev, ...parsed].slice(0, 5));
    } catch (err) {
      setNoticeMessage(err instanceof Error ? err.message : 'تعذر قراءة الملف المرفق.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim() || !newSeatNumber.trim() || !newGuardianName.trim() || !newGuardianPhone.trim()) {
      const msg = 'يرجى استكمال بيانات الطالب وبيانات ولي الأمر الأساسية.';
      setNoticeMessage(msg);
      emitSaveFeedback('error', msg);
      return;
    }
    if (newAdmissionType === 'منقول' && (!newPreviousSchool.trim() || newAttachments.length === 0)) {
      const msg = 'للطالب المنقول يرجى كتابة اسم المدرسة السابقة وإرفاق ملف شهادة الانتقال أو بيان الدرجات.';
      setNoticeMessage(msg);
      emitSaveFeedback('error', msg);
      return;
    }
    try {
      await apiFetch<{ student: StudentRecord; students: StudentRecord[] }>(
        '/api/control/students',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newStudentName.trim(),
            seatNumber: newSeatNumber.trim(),
            nationalId: newNationalId.trim(),
            birthDate: newBirthDate,
            birthPlace: newBirthPlace.trim(),
            gender: newGender,
            bloodType: newBloodType,
            address: newGuardianAddress.trim(),
            grade: newGrade,
            classSection: newClassSection.trim() || 'أ',
            studentPhone: newStudentPhone.trim(),
            admissionType: newAdmissionType,
            previousSchoolName: newPreviousSchool.trim(),
            transferApprovalNumber: newTransferNumber.trim(),
            transferAttachments: newAttachments,
            password: newStudentPassword.trim(),
            createParentAccount,
            parentPassword: newParentPassword.trim(),
            guardian: {
              name: newGuardianName.trim(),
              relation: newGuardianRelation,
              nationalId: newGuardianNationalId.trim(),
              phone: newGuardianPhone.trim(),
              email: newGuardianEmail.trim(),
              address: newGuardianAddress.trim(),
            },
          }),
        },
        token
      );
      await loadDashboard();
      setNoticeMessage(
        `تم تسجيل الطالب (${newStudentName.trim()} — ${newAdmissionType}) برقم جلوس ${newSeatNumber.trim()} وبيانات ولي الأمر (${newGuardianName.trim()}).`
      );
      setNewStudentName('');
      setNewSeatNumber('');
      setNewNationalId('');
      setNewStudentPhone('');
      setNewStudentPassword('');
      setNewAdmissionType('مستجد');
      setNewPreviousSchool('');
      setNewTransferNumber('');
      setNewAttachments([]);
      setNewGuardianName('');
      setNewGuardianNationalId('');
      setNewGuardianPhone('');
      setNewGuardianEmail('');
      setNewGuardianAddress('');
      setNewParentPassword('');
      setAddStudentOpen(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setNoticeMessage(err.message);
      }
    }
  };

  const handleUpdateUserPassword = async (userId: string, userName: string) => {
    const nextPassword = (passwordDrafts[userId] || '').trim();
    if (nextPassword.length < 6) {
      setNoticeMessage('يجب أن لا تقل كلمة المرور الجديدة عن 6 أحرف.');
      return;
    }
    try {
      const res = await apiFetch<{ ok: boolean; user: ManagedUser }>(
        '/api/control/users/password',
        {
          method: 'POST',
          body: JSON.stringify({ userId, password: nextPassword }),
        },
        token
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              managedUsers: prev.managedUsers.map((u) => (u.id === userId ? res.user : u)),
            }
          : prev
      );
      setPasswordDrafts((prev) => ({ ...prev, [userId]: '' }));
      setNoticeMessage(`تم تعيين وتشفير كلمة مرور جديدة لحساب (${userName}).`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 || err.status === 403) onAuthError(err.status, err.message);
        else setNoticeMessage(err.message);
      }
    }
  };

  const scrollToRollover = () => {
    setActiveNav('control');
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      document.getElementById('year-rollover-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface">
      {/* Mobile Top Bar */}
      <div className="no-print lg:hidden bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-md py-3 flex items-center justify-between">
        <div className="flex items-center gap-gutter-sm">
          <BrandLogo size="sm" />
          <span className="font-title text-title-md text-light-primary">منصة نجاح — الإدارة</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="فتح القائمة الجانبية"
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-low text-light-on-surface"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {mobileMenuOpen ? 'close' : 'menu'}
          </span>
        </button>
      </div>

      {/* Right Sidebar Navigation (RTL) */}
      <aside
        aria-label="القائمة الجانبية لإدارة المدرسة"
        className={`no-print ${
          mobileMenuOpen ? 'flex flex-col' : 'hidden'
        } lg:flex lg:flex-col lg:w-72 lg:shrink-0 lg:min-h-screen bg-light-surface-container-lowest border-l border-light-outline-variant justify-between`}
      >
        <div className="flex flex-col gap-gutter-lg p-gutter-lg">
          <div className="flex items-center gap-gutter-sm pb-gutter-md border-b border-light-outline-variant">
            <BrandLogo />
            <div className="flex flex-col">
              <span className="font-title text-title-lg text-light-primary leading-tight">منصة نجاح</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">إدارة المدرسة والكنترول</span>
            </div>
          </div>

          <nav className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => {
                setActiveNav('overview');
                setMobileMenuOpen(false);
              }}
              aria-current={activeNav === 'overview' ? 'page' : undefined}
              className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg transition-colors duration-state-change cursor-pointer ${
                activeNav === 'overview'
                  ? 'bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">dashboard</span>
              <span>لوحة المعلومات</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('users');
                setMobileMenuOpen(false);
              }}
              aria-current={activeNav === 'users' ? 'page' : undefined}
              className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg transition-colors duration-state-change cursor-pointer ${
                activeNav === 'users'
                  ? 'bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">groups</span>
              <span>الطلاب والمعلمون</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('classes');
                setMobileMenuOpen(false);
              }}
              aria-current={activeNav === 'classes' ? 'page' : undefined}
              className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg transition-colors duration-state-change cursor-pointer ${
                activeNav === 'classes'
                  ? 'bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">menu_book</span>
              <span>الفصول والمواد</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('control');
                setMobileMenuOpen(false);
              }}
              aria-current={activeNav === 'control' ? 'page' : undefined}
              className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg transition-colors duration-state-change cursor-pointer ${
                activeNav === 'control'
                  ? 'bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">fact_check</span>
              <span>الكنترول ورصد الدرجات</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('rosters');
                setMobileMenuOpen(false);
              }}
              aria-current={activeNav === 'rosters' ? 'page' : undefined}
              className={`w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg transition-colors duration-state-change cursor-pointer ${
                activeNav === 'rosters'
                  ? 'bg-light-primary-container text-light-on-primary-container font-label text-label-lg'
                  : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">summarize</span>
              <span>الكشوفات والتقارير الأكاديمية</span>
            </button>

            <button
              type="button"
              onClick={scrollToRollover}
              className="w-full text-right flex items-center gap-gutter-sm px-gutter-md py-3 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md transition-colors duration-state-change cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">archive</span>
              <span>الترحيل السنوي والأرشفة</span>
            </button>
          </nav>
        </div>

        <div className="p-gutter-lg border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-on-surface-variant">المدرسة الحالية</span>
            <span className="font-title text-title-md text-light-primary">{school.name}</span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-error font-label text-label-sm hover:bg-error-container transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">logout</span>
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main
        id="exam-control-main"
        className="flex-1 min-w-0 p-gutter-md md:p-gutter-xl flex flex-col gap-gutter-xl max-w-6xl mx-auto w-full"
      >
        <header className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              الكنترول ورصد الدرجات
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              رصد محصلة أعمال السنة ({gradingRules.maxCourseworkPerTerm}) والاختبار ({gradingRules.maxExamPerTerm}) · حد النجاح للفصل الواحد: {gradingRules.termPassThreshold} درجة.
            </p>
          </div>
          <div className="inline-flex items-center gap-gutter-sm px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant self-start sm:self-auto">
            <span className="material-symbols-outlined text-title-md text-light-secondary" aria-hidden="true">
              admin_panel_settings
            </span>
            <span className="font-label text-label-md text-light-on-surface">
              {ROLE_LABELS_AR[session.role]}: {session.name}
            </span>
          </div>
        </header>

        {/* KPI Summary Cards */}
        <section aria-label="ملخص مؤشرات الأداء" className="no-print grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">إجمالي الطلاب</span>
              <span className="font-headline text-headline-lg text-light-primary tabular-nums">
                {(school.studentCount + Math.max(0, students.length - 6)).toLocaleString('en-US')}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">مسجلون في الكشوف المعتمدة</span>
            </div>
            <div
              className="w-12 h-12 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-headline-md">school</span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">نسبة النجاح في المادة</span>
              <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
                {metrics.passRate}%
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">محدثة تلقائياً من الرصد</span>
            </div>
            <div
              className="w-12 h-12 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-headline-md">trending_up</span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant">
                حالات الرسوب (أقل من {gradingRules.termPassThreshold} في فصل)
              </span>
              <span className="font-headline text-headline-lg text-error tabular-nums">{metrics.failing}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">تتطلب مراجعة الدور الثاني</span>
            </div>
            <div
              className="w-12 h-12 rounded-md bg-error-container text-on-error-container flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-headline-md">warning</span>
            </div>
          </article>
        </section>

        {noticeMessage && (
          <div
            role="status"
            className="no-print flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">check_circle</span>
              <span className="font-label text-label-md">{noticeMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setNoticeMessage('')}
              aria-label="إغلاق التنبيه"
              className="text-light-on-secondary-container hover:opacity-75 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {activeNav === 'control' && (() => {
          const allYearsMap = new Map<string, SchoolAcademicYear>();
          academicYears.forEach((y) => allYearsMap.set(y.label, y));
          allSchoolStudents.forEach((s) => {
            if (s.academicYear && !allYearsMap.has(s.academicYear)) {
              allYearsMap.set(s.academicYear, {
                id: `yr-der-${s.academicYear}`,
                schoolName: school.name,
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

          return (
            <>
              <section
                aria-label="شريط أدوات الكنترول"
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md md:p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    {canPublish && workspaceReady && !isPeriodLocked && (
                      <button
                        type="button"
                        onClick={() => void handlePublishAndLockPeriod()}
                        className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md hover:opacity-90 cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>اعتماد ونشر وإغلاق الفترة</span>
                      </button>
                    )}

                    {isEmergencyUnlocked && canPublish && (
                      <button
                        type="button"
                        onClick={() => void handleRelockPeriod()}
                        className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg bg-amber-600 text-white font-label text-label-md hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                      >
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>إعادة قفل الفترة الآن</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-gutter-md px-gutter-md py-2.5 rounded-md bg-light-surface-container-low border border-light-outline-variant shrink-0">
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface">نشر النتائج للطلاب</span>
                      <span
                        className={`font-body text-body-sm ${
                          school.resultsPublished ? 'text-light-secondary' : 'text-error'
                        }`}
                      >
                        {school.resultsPublished
                          ? 'النتائج منشورة حالياً على البوابة العامة'
                          : 'النتائج مخفية حالياً للمراجعة الداخلية'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={school.resultsPublished}
                      aria-label="نشر النتائج للطلاب"
                      disabled={!canPublish}
                      onClick={() => void handleTogglePublish()}
                      className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer disabled:opacity-50 rounded-full border-2 border-transparent transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${
                        school.resultsPublished ? 'bg-light-secondary' : 'bg-light-outline'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-light-surface-container-lowest shadow-sm transition-transform duration-state-change ${
                          school.resultsPublished ? 'translate-x-0' : '-translate-x-7'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Mandatory Year / Semester / Grade Selection Bar + Subject + Smart Search */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-light-outline-variant">
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      1. العام الدراسي *
                    </label>
                    <select
                      value={gradeEntryYear}
                      onChange={(e) => setGradeEntryYear(e.target.value)}
                      className="w-full py-2 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md focus:border-light-primary focus:outline-none"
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
                      onChange={(e) => setGradeEntrySemester(e.target.value as AcademicSemester | '')}
                      className="w-full py-2 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md focus:border-light-primary focus:outline-none"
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
                      className="w-full py-2 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md focus:border-light-primary focus:outline-none"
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
                      className="w-full py-2 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-label text-label-md focus:border-light-primary focus:outline-none"
                    >
                      {subjectOptions.map((subj) => (
                        <option key={subj.id} value={subj.id}>
                          {subj.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      بحث ذكي فوري (الاسم أو الجلوس)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-light-outline absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="بحث بالاسم أو رقم الجلوس..."
                        className="w-full pr-9 pl-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {!canEditGrades && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex items-center gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
                  <p className="font-body text-body-sm">
                    وضع القراءة فقط: تعديل الدرجات مقيد حصرياً بمدير المدرسة أو من يمنحه صلاحية إدارة الدرجات في إعدادات الصلاحيات.
                  </p>
                </div>
              )}

              {!workspaceReady ? (
                <section className="rounded-xl border border-dashed border-light-outline bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
                  <span className="material-symbols-outlined text-4xl text-light-primary" aria-hidden="true">
                    tune
                  </span>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    يرجى اختيار العام الدراسي والفصل والصف أولاً
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                    يتطلب فتح جدول رصد الدرجات تحديد العام الدراسي والفصل الدراسي والصف لضمان دقة الرصد وحماية الأعوام المعتمدة.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const activeYr =
                        selectableYears.find((y) => y.isActive)?.label || selectableYears[0]?.label || '';
                      setGradeEntryYear(activeYr);
                      setGradeEntrySemester(data.schoolSettings?.activeSemester || 'الفصل الدراسي الثاني');
                      setGradeEntryGrade(gradeOptions[0] || '');
                    }}
                    className="mt-1 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-90 cursor-pointer"
                  >
                    تحميل العام والفصل النشط تلقائياً
                  </button>
                </section>
              ) : (
                <section aria-label="جدول رصد الدرجات التفاعلي" className="flex flex-col gap-gutter-md">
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
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 text-amber-950 flex items-center gap-2">
                      <Unlock className="w-4 h-4 text-amber-700 shrink-0" />
                      <span className="font-body text-body-sm">
                        هذه الفترة مفتوحة مؤقتاً للتصحيح الطارئ — يُنصح بإعادة قفلها فور انتهاء التعديل.
                      </span>
                    </div>
                  )}

                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      جدول رصد درجات الطلاب — مادة {currentSubjectName} ({gradeEntryGrade} · {gradeEntrySemester})
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      أدخل محصلة أعمال السنة والاختبار؛ يُجمع تلقائياً ويعتبر الطالب راسباً إذا قل مجموع الفصل عن {gradingRules.termPassThreshold}.
                    </span>
                  </div>

                  <RapidGradeEntryWorkspace
                    token={token}
                    apiBulkEndpoint="/api/control/grades/bulk"
                    students={filteredStudents}
                    subjectOptions={subjectOptions}
                    selectedSubjectId={selectedSubjectId}
                    onSelectSubjectId={setSelectedSubjectId}
                    academicYear={gradeEntryYear}
                    semester={gradeEntrySemester as AcademicSemester}
                    grade={gradeEntryGrade}
                    searchQuery={searchQuery}
                    gradingRules={gradingRules}
                    canMutateScores={canMutateScores}
                    isPeriodLocked={isPeriodLocked}
                    isPeriodPublished={isPeriodPublished}
                    onDataUpdated={(res) => {
                      setData((prev) =>
                        prev
                          ? {
                              ...prev,
                              students: res.students,
                              allStudents: res.allStudents || prev.allStudents,
                              evaluations: res.evaluations || prev.evaluations,
                            }
                          : prev
                      );
                    }}
                    onNotice={(msg) => setNoticeMessage(msg)}
                    onAuthError={onAuthError}
                  />
                </section>
              )}

              {/* Year-End Rollover */}
              <section id="year-rollover-card" className="no-print">
                <article className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
                  <div className="flex items-start gap-gutter-md">
                    <div
                      className="w-12 h-12 rounded-md bg-light-primary text-light-on-primary flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-headline-sm">inventory_2</span>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <h2 className="font-title text-title-lg text-light-on-surface">
                        ترحيل العام الدراسي وأرشفة النتائج
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant max-w-prose">
                        يؤدي هذا الإجراء إلى أرشفة كشوف درجات العام الدراسي 2025 - 2026 في السجل الأكاديمي الدائم، وترقية الطلاب الناجحين تلقائياً إلى الصف الدراسي التالي.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRollover()}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-lg bg-light-surface-container-lowest text-light-primary border border-light-primary font-label text-label-lg hover:bg-light-primary hover:text-light-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-state-change shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      published_with_changes
                    </span>
                    <span>{school.yearRolloverScheduled ? 'تم جدولة الترحيل والأرشفة' : 'تأكيد الترحيل والأرشفة'}</span>
                  </button>
                </article>
              </section>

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
            </>
          );
        })()}

        {activeNav === 'rosters' && (
          <AcademicRostersReportsView
            schoolName={school.name}
            principalName={data.schoolSettings?.principalName || session.name}
            students={allSchoolStudents}
            academicYears={academicYears}
            academicPeriodLocks={academicPeriodLocks}
            gradeLevels={data.gradeLevels || []}
            classSections={data.classSections || []}
            subjectCatalog={subjectOptions}
            gradingRules={gradingRules}
            evaluations={data.evaluations}
            financeSummaries={data.financeSummaries}
          />
        )}

        {activeNav === 'overview' && (
          <div className="flex flex-col gap-gutter-lg">
            <BiometricEnrollCard
              token={token}
              session={session}
              policyAllowed={data.biometricPolicyAllowed ?? true}
              serverRegistered={data.biometricRegistered}
              onEnrolled={(updated) => {
                onSessionUpdate?.(updated);
                void loadDashboard();
              }}
            />

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-light-on-surface">ملخص الحالة التشغيلية للمدرسة</h2>
                <button
                  type="button"
                  onClick={() => setActiveNav('control')}
                  className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  فتح الكنترول
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  <span className="block font-label text-label-sm text-light-on-surface-variant">حالة بوابة النتائج</span>
                  <span className="font-title text-title-md text-light-primary">
                    {school.resultsPublished ? 'منشورة ومعتمدة للطلاب' : 'مخفية للمراجعة'}
                  </span>
                </div>
                <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                  <span className="block font-label text-label-sm text-light-on-surface-variant">النطاق الفرعي</span>
                  <span dir="ltr" className="font-title text-title-md text-light-secondary">
                    {school.subdomain}
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeNav === 'users' && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-light-on-surface">سجل الطلاب والمعلمين</h2>
              <div className="flex items-center gap-gutter-sm">
                {canManageStudents && (
                  <button
                    type="button"
                    onClick={() => setAddStudentOpen(true)}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
                    <span>إضافة طالب جديد (مستجد / منقول)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveNav('control')}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  العودة للكنترول
                </button>
              </div>
            </div>

            <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">اسم الطالب</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">نوع القبول</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الرقم الأكاديمي</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">رقم الجلوس</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الصف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {students.map((st) => (
                    <tr key={st.seatNumber} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-3.5 font-title text-title-md">{st.name}</td>
                      <td className="px-gutter-md py-3.5 font-label text-label-sm">
                        <span className={st.admissionType === 'منقول' ? 'text-light-primary' : 'text-light-secondary'}>
                          {st.admissionType || 'مستجد'}
                        </span>
                      </td>
                      <td className="px-gutter-md py-3.5 font-body text-body-md tabular-nums">{st.academicId}</td>
                      <td className="px-gutter-md py-3.5 font-body text-body-md tabular-nums">{st.seatNumber}</td>
                      <td className="px-gutter-md py-3.5 font-body text-body-md text-light-on-surface-variant">
                        {st.grade}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canManageAccounts && (
              <div className="flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-lg text-light-on-surface">
                  إدارة حسابات الدخول وكلمات المرور (الطلاب والمعلمون)
                </h3>
                <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
                  <table className="w-full text-right border-collapse">
                    <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-3 font-label text-label-md">المستخدم</th>
                        <th className="px-gutter-md py-3 font-label text-label-md">الدور</th>
                        <th className="px-gutter-md py-3 font-label text-label-md">المعرف / البريد</th>
                        <th className="px-gutter-md py-3 font-label text-label-md">حالة التفعيل</th>
                        <th className="px-gutter-md py-3 font-label text-label-md">تعيين / تحديث كلمة المرور</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                      {managedUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-light-surface-container-low">
                          <td className="px-gutter-md py-3 font-title text-title-md">{u.name}</td>
                          <td className="px-gutter-md py-3 font-label text-label-sm text-light-primary">
                            {ROLE_LABELS_AR[u.role]}
                          </td>
                          <td dir="ltr" className="px-gutter-md py-3 font-body text-body-sm text-right">
                            {u.identifier}
                          </td>
                          <td className="px-gutter-md py-3">
                            <span
                              className={`inline-flex px-2.5 py-1 rounded-full font-label text-label-sm ${
                                u.hasPassword
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-error-container text-on-error-container'
                              }`}
                            >
                              {u.hasPassword ? 'مفعل' : 'بدون كلمة مرور'}
                            </span>
                          </td>
                          <td className="px-gutter-md py-3">
                            <div className="flex items-center gap-2">
                              <input
                                type="password"
                                minLength={6}
                                value={passwordDrafts[u.id] || ''}
                                onChange={(e) =>
                                  setPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                                }
                                placeholder="كلمة مرور جديدة (6+)"
                                className="w-40 px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-body-sm"
                              />
                              <button
                                type="button"
                                onClick={() => void handleUpdateUserPassword(u.id, u.name)}
                                className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer whitespace-nowrap"
                              >
                                حفظ
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-gutter-sm">
              <h3 className="font-title text-title-lg text-light-on-surface">الهيئة التعليمية</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                {teachers.map((t) => (
                  <div
                    key={t.id}
                    className="p-gutter-md rounded-lg bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-between"
                  >
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-light-on-surface">{t.name}</span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {t.subject} · {t.classes}
                      </span>
                    </div>
                    <span className="font-label text-label-sm text-light-secondary">{t.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeNav === 'classes' && (
          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface">المواد الدراسية المعتمدة</h2>
              <button
                type="button"
                onClick={() => setActiveNav('control')}
                className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
              >
                رصد الدرجات
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-gutter-md">
              {subjectOptions.map((subj) => (
                <button
                  key={subj.id}
                  type="button"
                  onClick={() => {
                    setSelectedSubjectId(subj.id);
                    setActiveNav('control');
                  }}
                  className="text-right bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm hover:border-light-primary transition-colors cursor-pointer"
                >
                  <span className="block font-title text-title-lg text-light-on-surface">{subj.name}</span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    انقر لفتح كشف رصد درجات {subj.name}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Add Student + Guardian Modal */}
      {addStudentOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark-surface-container-lowest/60 backdrop-blur-xs p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl my-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between">
              <h2 className="font-title text-title-lg">تسجيل طالب جديد وبيانات ولي الأمر</h2>
              <button type="button" onClick={() => setAddStudentOpen(false)} className="cursor-pointer">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleCreateStudent(e)} className="p-gutter-lg overflow-y-auto flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-md text-light-primary border-b border-light-outline-variant pb-1">
                بيانات الطالب
              </h3>
              <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                <span className="font-label text-label-sm">حالة القبول:</span>
                {(['مستجد', 'منقول'] as StudentAdmissionType[]).map((kind) => (
                  <label key={kind} className="inline-flex items-center gap-1.5 cursor-pointer font-label text-label-sm">
                    <input
                      type="radio"
                      name="controlAdmissionType"
                      checked={newAdmissionType === kind}
                      onChange={() => setNewAdmissionType(kind)}
                    />
                    <span>طالب {kind}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اسم الطالب الرباعي *</span>
                  <input
                    type="text"
                    required
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    placeholder="مثال: محمد بن فهد السبيعي"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">رقم الجلوس *</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={newSeatNumber}
                    onChange={(e) => setNewSeatNumber(e.target.value)}
                    placeholder="205010"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">رقم الهوية الوطنية</span>
                  <input
                    type="text"
                    value={newNationalId}
                    onChange={(e) => setNewNationalId(e.target.value)}
                    placeholder="1124..."
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">تاريخ الميلاد والجنس</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={newBirthDate}
                      onChange={(e) => setNewBirthDate(e.target.value)}
                      className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                    <select
                      value={newGender}
                      onChange={(e) => setNewGender(e.target.value as 'ذكر' | 'أنثى')}
                      className="px-2 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="ذكر">ذكر</option>
                      <option value="أنثى">أنثى</option>
                    </select>
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">مكان الميلاد وفصيلة الدم</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newBirthPlace}
                      onChange={(e) => setNewBirthPlace(e.target.value)}
                      placeholder="مكان الميلاد"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant"
                    />
                    <input
                      type="text"
                      value={newBloodType}
                      onChange={(e) => setNewBloodType(e.target.value)}
                      placeholder="O+"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant text-center"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الصف والشعبة</span>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newGrade}
                      onChange={(e) => setNewGrade(e.target.value)}
                      className="col-span-2 px-2 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newClassSection}
                      onChange={(e) => setNewClassSection(e.target.value)}
                      placeholder="أ"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant text-center"
                    />
                  </div>
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm">جوال الطالب وكلمة مروره (اختياري)</span>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newStudentPhone}
                      onChange={(e) => setNewStudentPhone(e.target.value)}
                      placeholder="77..."
                      className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                    />
                    <input
                      type="password"
                      minLength={6}
                      value={newStudentPassword}
                      onChange={(e) => setNewStudentPassword(e.target.value)}
                      placeholder="كلمة المرور (6+)"
                      className="px-2 py-2 rounded-lg border border-light-outline-variant"
                    />
                  </div>
                </label>
              </div>

              {newAdmissionType === 'منقول' && (
                <div className="p-3 rounded-lg bg-light-primary-container/25 border border-light-primary/40 flex flex-col gap-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={newPreviousSchool}
                      onChange={(e) => setNewPreviousSchool(e.target.value)}
                      placeholder="اسم المدرسة المنقول منها *"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                    <input
                      type="text"
                      value={newTransferNumber}
                      onChange={(e) => setNewTransferNumber(e.target.value)}
                      placeholder="رقم خطاب النقل"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm self-start cursor-pointer">
                    <span className="material-symbols-outlined text-title-sm" aria-hidden="true">attach_file</span>
                    <span>إرفاق ملفات الانتقال ({newAttachments.length} مرفق)</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => void handleControlAttachFiles(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              <h3 className="font-title text-title-md text-light-secondary border-b border-light-outline-variant pb-1 pt-2">
                بيانات ولي الأمر
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اسم ولي الأمر الكامل *</span>
                  <input
                    type="text"
                    required
                    value={newGuardianName}
                    onChange={(e) => setNewGuardianName(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">صلة القرابة</span>
                  <select
                    value={newGuardianRelation}
                    onChange={(e) => setNewGuardianRelation(e.target.value as GuardianInfo['relation'])}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="الأب">الأب</option>
                    <option value="الأم">الأم</option>
                    <option value="الأخ">الأخ</option>
                    <option value="الوصي">الوصي</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">هوية ولي الأمر</span>
                  <input
                    type="text"
                    value={newGuardianNationalId}
                    onChange={(e) => setNewGuardianNationalId(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">جوال ولي الأمر *</span>
                  <input
                    type="text"
                    required
                    value={newGuardianPhone}
                    onChange={(e) => setNewGuardianPhone(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">بريد ولي الأمر</span>
                  <input
                    type="email"
                    dir="ltr"
                    value={newGuardianEmail}
                    onChange={(e) => setNewGuardianEmail(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">عنوان السكن</span>
                  <input
                    type="text"
                    value={newGuardianAddress}
                    onChange={(e) => setNewGuardianAddress(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>
              </div>

              <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createParentAccount}
                    onChange={(e) => setCreateParentAccount(e.target.checked)}
                    className="w-4 h-4 rounded text-light-secondary"
                  />
                  <span className="font-label text-label-sm">إنشاء حساب دخول لولي الأمر</span>
                </label>
                {createParentAccount && (
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={newParentPassword}
                    onChange={(e) => setNewParentPassword(e.target.value)}
                    placeholder="كلمة مرور ولي الأمر (6+)"
                    className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest w-full sm:w-56"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddStudentOpen(false)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                >
                  حفظ الطالب وولي الأمر
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
