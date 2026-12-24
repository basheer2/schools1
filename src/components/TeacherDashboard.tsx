import React, { useEffect, useState } from 'react';
import { Lock, Search, ShieldAlert } from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type {
  AcademicPeriodLock,
  AcademicSemester,
  AssessmentCalcMode,
  AuthSession,
  MonthlyAssessmentBreakdown,
  PermissionKey,
  School,
  SchoolAcademicYear,
  SchoolGradeLevel,
  SchoolNewsCategory,
  SchoolNewsPost,
  SchoolSettings,
  StudentRecord,
  SubjectCatalogItem,
  SubjectScoreField,
  TeacherScopeAssignment,
  VirtualClassSession,
  VirtualClassStatus,
} from '../types';
import { matchesStudentSmartSearch } from '../utils/arabicSearch';
import {
  MAX_ASSESSMENT_SCORE,
  MAX_ATTENDANCE_SCORE,
  MAX_EXAM_SCORE,
  MAX_HOMEWORK_SCORE,
  calculateNetAssessment,
  defaultAssessmentBreakdown,
  getSubjectRatingAr,
  getTeacherAssignedGrades,
  getTeacherAssignedSubjectsForGrade,
  validateAssessmentBreakdown,
  validateManualAssessmentScore,
} from '../utils/assessmentCalc';
import { evaluateSubject } from '../utils/grading';
import { hasGradeManagementAccess, hasPermission } from '../utils/permissions';
import { BiometricEnrollCard } from './BiometricEnrollCard';
import { DashboardShell, type DashboardNavCategory, type DashboardQuickAction } from './DashboardShell';
import { WeeklyTimetableManager } from './WeeklyTimetableManager';
import { HomeworkQuizManager } from './HomeworkQuizManager';
import { BrandLogo } from './BrandLogo';
import { VirtualClassroom } from './VirtualClassroom';
import { SmartAttendanceScanner } from './SmartAttendanceScanner';
import { DailyDiaryPanel } from './DailyDiaryPanel';
import type { AttendanceLogEntry, DailyDiaryEntry } from '../types';

interface TeacherDashboardProps {
  token: string;
  session: AuthSession;
  onAuthError: (status: number, message: string) => void;
  onSessionUpdate?: (updated: AuthSession) => void;
  onLogout: () => void;
}

interface TeacherDashboardData {
  school: School;
  schoolSettings?: SchoolSettings;
  academicYears?: SchoolAcademicYear[];
  academicPeriodLocks?: AcademicPeriodLock[];
  students: StudentRecord[];
  attendance: Record<string, boolean>;
  attendanceLogs?: AttendanceLogEntry[];
  dailyDiaryEntries?: DailyDiaryEntry[];
  slides: { number: number; title: string; body: string; formula: string }[];
  gradingRules: {
    maxCourseworkPerTerm: number;
    maxExamPerTerm: number;
    termPassThreshold: number;
  };
  lockTeacherGradeEntry: boolean;
  canManageGrades?: boolean;
  canEditAssessment?: boolean;
  permissions: PermissionKey[];
  teacherScope: TeacherScopeAssignment;
  allowedSubjects: SubjectCatalogItem[];
  gradeLevels: SchoolGradeLevel[];
  virtualClasses: VirtualClassSession[];
  allowVirtualClasses: boolean;
  jitsiServerUrl: string;
  schoolNews: SchoolNewsPost[];
  biometricPolicyAllowed: boolean;
  biometricRegistered: boolean;
}

type TeacherNav = 'classroom' | 'timetable' | 'homework' | 'grades' | 'attendance' | 'news';

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  token,
  session,
  onAuthError,
  onSessionUpdate,
  onLogout,
}) => {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<TeacherNav>('classroom');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('physics');
  const [gradeYear, setGradeYear] = useState<string>('');
  const [gradeSemester, setGradeSemester] = useState<AcademicSemester | ''>('');
  const [gradeLevel, setGradeLevel] = useState<string>('');
  const [gradeSearch, setGradeSearch] = useState<string>('');
  const [assessmentMode, setAssessmentMode] = useState<AssessmentCalcMode>('monthly_avg');
  const [savingSeatKey, setSavingSeatKey] = useState<string | null>(null);
  const [activeVirtualClass, setActiveVirtualClass] = useState<VirtualClassSession | null>(null);
  const [createVcOpen, setCreateVcOpen] = useState(false);
  const [newVcForm, setNewVcForm] = useState({
    subjectId: 'physics',
    grade: '',
    classSection: 'أ',
    title: '',
    description: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    startTime: '11:00',
    durationMinutes: 45,
    allowStudentMicOnEntry: false,
    allowStudentCameraOnEntry: false,
    startImmediately: true,
  });
  const [slideIdx, setSlideIdx] = useState(3);
  const [notice, setNotice] = useState('');

  // Optional News Publisher if delegated 'manage_school_news'
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<SchoolNewsCategory>('أنشطة وفعاليات');
  const [newsBody, setNewsBody] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch<TeacherDashboardData>('/api/teacher/dashboard', {}, token)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (res.allowedSubjects[0]) {
          setSelectedSubjectId(res.allowedSubjects[0].id);
        }
        const defaultGrade =
          res.teacherScope.allowedGrades[0] || res.gradeLevels[0]?.name || 'الثالث الثانوي — علمي';
        const defaultSection = res.teacherScope.allowedSections[0] || 'الجميع';
        setNewVcForm((prev) => ({
          ...prev,
          subjectId: res.allowedSubjects[0]?.id || 'physics',
          grade: defaultGrade,
          classSection: defaultSection,
        }));
      })
      .catch((err) => {
        if (active && err instanceof ApiError) {
          onAuthError(err.status, err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, onAuthError]);

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري التحقق من صلاحيات المعلم وتحميل المواد والصفوف المخصصة...
      </div>
    );
  }

  const {
    school,
    students,
    attendance,
    slides,
    gradingRules,
    lockTeacherGradeEntry,
    permissions,
    teacherScope,
    allowedSubjects,
  } = data;

  const canEditGrades =
    Boolean(
      data.canEditAssessment ||
        teacherScope.canEditAssessment ||
        hasGradeManagementAccess(
          session.role,
          permissions,
          data.canManageGrades ?? session.canManageGrades
        )
    ) && !lockTeacherGradeEntry;
  const canManageAttendance = hasPermission(permissions, 'manage_attendance');
  const canManageNews = hasPermission(permissions, 'manage_school_news');
  const assignedGrades = getTeacherAssignedGrades(
    teacherScope,
    data.gradeLevels.map((g) => g.name)
  );
  const gradeScopedSubjects = getTeacherAssignedSubjectsForGrade(
    teacherScope,
    gradeLevel,
    allowedSubjects
  );
  const activeSubject =
    gradeScopedSubjects.find((s) => s.id === selectedSubjectId) ||
    gradeScopedSubjects[0] ||
    allowedSubjects[0] || { id: 'physics', name: 'الفيزياء' };

  const presentCount = students.filter((s) => attendance[s.seatNumber]).length;
  const currentSlide = slides[slideIdx] || slides[0];

  const handleSaveAssessment = async (
    seatNumber: string,
    semester: AcademicSemester,
    breakdown: MonthlyAssessmentBreakdown,
    manualScore?: number
  ) => {
    const check = validateAssessmentBreakdown(breakdown);
    if (!check.valid) {
      setNotice(check.error || 'قيمة المحصلة خارج النطاق المسموح (0-20).');
      return;
    }
    if (breakdown.mode === 'manual') {
      const mVal = validateManualAssessmentScore(manualScore);
      if (!mVal.valid) {
        setNotice(mVal.error || 'درجة المحصلة يجب أن تكون بين 0 و 20.');
        return;
      }
    }

    const netScore =
      breakdown.mode === 'manual'
        ? Math.round((Number(manualScore) || 0) * 100) / 100
        : calculateNetAssessment(breakdown, 0);

    const cwField =
      semester === 'الفصل الدراسي الأول' ? 'term1Coursework' : 'term2Coursework';
    const assessmentField =
      semester === 'الفصل الدراسي الأول' ? 'term1Assessment' : 'term2Assessment';

    setData((prev) =>
      prev
        ? {
            ...prev,
            students: prev.students.map((st) =>
              st.seatNumber !== seatNumber
                ? st
                : {
                    ...st,
                    subjects: st.subjects.map((subj) =>
                      subj.id === activeSubject.id
                        ? { ...subj, [cwField]: netScore, [assessmentField]: breakdown }
                        : subj
                    ),
                  }
            ),
          }
        : prev
    );

    const key = `${seatNumber}-${activeSubject.id}`;
    setSavingSeatKey(key);
    try {
      const res = await apiFetch<{ students: StudentRecord[]; netScore: number }>(
        '/api/teacher/assessment',
        {
          method: 'PATCH',
          body: JSON.stringify({
            seatNumber,
            subjectId: activeSubject.id,
            semester,
            breakdown,
            manualScore: breakdown.mode === 'manual' ? netScore : undefined,
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, students: res.students } : prev));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onAuthError(err.status, err.message);
        } else {
          setNotice(err.message);
          apiFetch<TeacherDashboardData>('/api/teacher/dashboard', {}, token)
            .then((fresh) => setData(fresh))
            .catch(() => {});
        }
      }
    } finally {
      setSavingSeatKey((cur) => (cur === key ? null : cur));
    }
  };

  const handleUpdateSubjectGrade = async (
    seatNumber: string,
    field: SubjectScoreField,
    value: number
  ) => {
    if (field === 'term1Exam' || field === 'term2Exam') {
      setNotice('رصد درجة الاختبار النهائي (30 درجة) مقيد حصرياً بمدير المدرسة ولجنة الكنترول.');
      return;
    }
    const validation = validateManualAssessmentScore(value);
    if (!validation.valid) {
      setNotice(validation.error || 'درجة المحصلة يجب أن تكون بين 0 و 20.');
      return;
    }

    setData((prev) =>
      prev
        ? {
            ...prev,
            students: prev.students.map((st) =>
              st.seatNumber !== seatNumber
                ? st
                : {
                    ...st,
                    subjects: st.subjects.map((subj) =>
                      subj.id === activeSubject.id ? { ...subj, [field]: validation.score } : subj
                    ),
                  }
            ),
          }
        : prev
    );

    try {
      const res = await apiFetch<{ students: StudentRecord[] }>(
        '/api/teacher/grades',
        {
          method: 'PATCH',
          body: JSON.stringify({
            seatNumber,
            subjectId: activeSubject.id,
            field,
            value: validation.score,
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, students: res.students } : prev));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onAuthError(err.status, err.message);
        } else {
          setNotice(err.message);
          apiFetch<TeacherDashboardData>('/api/teacher/dashboard', {}, token)
            .then((fresh) => setData(fresh))
            .catch(() => {});
        }
      }
    }
  };

  const handleToggleAttendance = async (seatNumber: string) => {
    const nextPresent = !attendance[seatNumber];
    try {
      const res = await apiFetch<{ attendance: Record<string, boolean> }>(
        '/api/teacher/attendance',
        {
          method: 'POST',
          body: JSON.stringify({ seatNumber, present: nextPresent }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, attendance: res.attendance } : prev));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onAuthError(err.status, err.message);
        } else {
          setNotice(err.message);
        }
      }
    }
  };

  const canManageVirtualClasses =
    hasPermission(permissions, 'manage_virtual_classes') && data.allowVirtualClasses;
  const scopedGradeOptions = assignedGrades;
  const scopedSectionOptions =
    teacherScope.allowedSections.length > 0
      ? [...teacherScope.allowedSections, 'الجميع']
      : ['أ', 'ب', 'ج', 'الجميع'];

  const handleCreateVirtualClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        virtualClass: VirtualClassSession;
        virtualClasses: VirtualClassSession[];
      }>(
        '/api/teacher/virtual-classes',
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
        setActiveVirtualClass(res.virtualClass);
        setNotice(`تم بدء البث المباشر عبر LiveKit: ${res.virtualClass.title}`);
      } else {
        setNotice(`تمت جدولة الحصة الافتراضية: ${res.virtualClass.title}`);
      }
    } catch (err) {
      if (err instanceof ApiError) setNotice(err.message);
    }
  };

  const handleChangeVirtualStatus = async (vc: VirtualClassSession, status: VirtualClassStatus) => {
    try {
      const res = await apiFetch<{
        virtualClass: VirtualClassSession;
        virtualClasses: VirtualClassSession[];
      }>(
        `/api/teacher/virtual-classes/${vc.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, virtualClasses: res.virtualClasses } : prev));
      if (status === 'live') {
        setActiveVirtualClass(res.virtualClass);
        setNotice(`تم فتح غرفة البث المباشر عبر LiveKit: ${res.virtualClass.title}`);
      } else if (status === 'ended') {
        if (activeVirtualClass?.id === vc.id) setActiveVirtualClass(null);
        setNotice(`تم إنهاء الحصة الافتراضية (${vc.title}).`);
      }
    } catch (err) {
      if (err instanceof ApiError) setNotice(err.message);
    }
  };

  const handleDeleteVirtualClass = async (id: string) => {
    try {
      await apiFetch<{ ok: boolean }>(`/api/teacher/virtual-classes/${id}`, { method: 'DELETE' }, token);
      setData((prev) =>
        prev ? { ...prev, virtualClasses: prev.virtualClasses.filter((v) => v.id !== id) } : prev
      );
      if (activeVirtualClass?.id === id) setActiveVirtualClass(null);
      setNotice('تم حذف الحصة الافتراضية.');
    } catch (err) {
      if (err instanceof ApiError) setNotice(err.message);
    }
  };

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsBody.trim()) return;
    try {
      const res = await apiFetch<{ schoolNews: SchoolNewsPost[] }>(
        '/api/principal/news',
        {
          method: 'POST',
          body: JSON.stringify({
            title: newsTitle.trim(),
            category: newsCategory,
            body: newsBody.trim(),
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schoolNews: res.schoolNews } : prev));
      setNewsTitle('');
      setNewsBody('');
      setNotice('تم نشر الخبر على الصفحة الرئيسية للمدرسة بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) setNotice(err.message);
    }
  };

  const teacherCategories: DashboardNavCategory[] = [
    {
      id: 't-academics',
      title: 'الشؤون التعليمية والجدول',
      titleEn: 'Academics & Timetable',
      items: [
        {
          id: 'timetable',
          label: 'جدول الحصص الأسبوعي',
          labelEn: 'Weekly Timetable',
          icon: 'calendar_month',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 't-live-hw',
      title: 'الواجبات والفصول المباشرة',
      titleEn: 'Live Classes & Homework',
      items: [
        {
          id: 'classroom',
          label: 'الفصول المباشرة (LiveKit)',
          labelEn: 'Live Classes',
          icon: 'video_camera_front',
          mobilePrimary: true,
        },
        {
          id: 'homework',
          label: 'الواجبات والاختبارات القصيرة',
          labelEn: 'Homework & Quizzes',
          icon: 'assignment',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 't-grading',
      title: 'الكنترول والدرجات والحضور',
      titleEn: 'Grading & Attendance',
      items: [
        {
          id: 'grades',
          label: 'رصد درجات المواد',
          labelEn: 'Subject Grading',
          icon: 'grading',
          mobilePrimary: true,
        },
        {
          id: 'attendance',
          label: 'كشف الحضور والغياب',
          labelEn: 'Attendance Sheet',
          icon: 'how_to_reg',
        },
      ],
    },
    ...(canManageNews
      ? [
          {
            id: 't-portal',
            title: 'بوابة المدرسة والأخبار',
            titleEn: 'School Portal & News',
            items: [
              {
                id: 'news',
                label: 'أخبار بوابة المدرسة',
                labelEn: 'School News',
                icon: 'newspaper',
              },
            ],
          },
        ]
      : []),
  ];

  const teacherQuickActions: DashboardQuickAction[] = [
    ...(canManageVirtualClasses
      ? [
          {
            id: 't-qa-live',
            label: 'بدء / جدولة حصة بث مباشر',
            labelEn: 'Start Live Class',
            icon: 'video_call',
            variant: 'primary' as const,
            onClick: () => {
              setActiveNav('classroom');
              setCreateVcOpen(true);
            },
          },
        ]
      : []),
    {
      id: 't-qa-hw',
      label: 'نشر واجب أو اختبار قصير',
      labelEn: 'Post Homework / Quiz',
      icon: 'assignment_add',
      onClick: () => setActiveNav('homework'),
    },
    {
      id: 't-qa-grades',
      label: 'رصد درجات المواد',
      labelEn: 'Enter Subject Grades',
      icon: 'grading',
      onClick: () => setActiveNav('grades'),
    },
  ];

  return (
    <DashboardShell
      brandTitle="منصة نجاح"
      brandSubtitle="بوابة المعلم الذكية"
      roleBadge="معلم"
      roleBadgeEn="Teacher"
      contextTitle={`${school.name} · ${session.name}`}
      activeId={activeNav}
      onSelect={(id) => setActiveNav(id as TeacherNav)}
      categories={teacherCategories}
      quickActions={teacherQuickActions}
      mobilePrimaryIds={['classroom', 'homework', 'grades', 'timetable']}
      footerMetaLabel="المعلم"
      footerMetaValue={session.name}
      onLogout={onLogout}
    >
        <header className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-md text-light-on-surface">
                مرحباً، {session.name}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {session.title} — {school.name} · حد النجاح: {gradingRules.termPassThreshold} درجة
              </p>
            </div>
            {canManageVirtualClasses && (
              <button
                type="button"
                onClick={() => {
                  setActiveNav('classroom');
                  setCreateVcOpen(true);
                }}
                className="inline-flex items-center gap-2 px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-lg shadow-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  video_call
                </span>
                <span>جدولة / بدء حصة بث مباشر</span>
              </button>
            )}
          </div>

          {/* Assigned Teacher Scope Summary */}
          <div className="pt-gutter-sm border-t border-light-outline-variant flex flex-wrap items-center gap-gutter-md font-body text-body-sm text-light-on-surface-variant">
            <span>
              <strong className="text-light-primary">المواد المصرح بها:</strong>{' '}
              {allowedSubjects.map((s) => s.name).join(' · ')}
            </span>
            <span>|</span>
            <span>
              <strong className="text-light-secondary">الصفوف المخصصة:</strong>{' '}
              {teacherScope.allowedGrades.length > 0 ? teacherScope.allowedGrades.join(' · ') : 'كافة صفوف المدرسة'}
            </span>
            {teacherScope.allowedSections.length > 0 && (
              <>
                <span>|</span>
                <span>
                  <strong className="text-light-primary">الشعب:</strong>{' '}
                  {teacherScope.allowedSections.join(' · ')}
                </span>
              </>
            )}
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant"
          >
            <span className="font-label text-label-md">{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="cursor-pointer">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {activeNav === 'classroom' && (
          <div className="flex flex-col gap-gutter-lg">
            <BiometricEnrollCard
              token={token}
              session={session}
              policyAllowed={data.biometricPolicyAllowed}
              serverRegistered={data.biometricRegistered}
              onEnrolled={(updated) => onSessionUpdate?.(updated)}
            />

            {/* Distance Learning LiveKit Manager */}
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    قاعات الدراسة عن بُعد والبث المباشر (LiveKit)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    مرتبطة تلقائياً بنطاق موادك وصفوفك عبر البث التفاعلي المباشر مع رصد حضور الطلاب.
                  </p>
                </div>
                {canManageVirtualClasses && (
                  <button
                    type="button"
                    onClick={() => setCreateVcOpen((prev) => !prev)}
                    className="px-gutter-md py-2 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md cursor-pointer"
                  >
                    {createVcOpen ? 'إغلاق نموذج الحصة' : '+ حصة افتراضية جديدة'}
                  </button>
                )}
              </div>

              {createVcOpen && canManageVirtualClasses && (
                <form
                  onSubmit={(e) => void handleCreateVirtualClass(e)}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                >
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    إعداد جلسة تدريس عن بُعد عبر LiveKit
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
                    <label className="flex flex-col gap-1 sm:col-span-2">
                      <span className="font-label text-label-sm">عنوان الحصة والدرس *</span>
                      <input
                        type="text"
                        required
                        value={newVcForm.title}
                        onChange={(e) => setNewVcForm({ ...newVcForm, title: e.target.value })}
                        placeholder="مثال: مراجعة الفصل الرابع — الحث الكهرومغناطيسي"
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
                        {allowedSubjects.map((s) => (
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
                        {scopedGradeOptions.map((g) => (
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
                        {scopedSectionOptions.map((sec) => (
                          <option key={sec} value={sec}>{sec === 'الجميع' ? 'جميع الشعب' : `شعبة (${sec})`}</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">التاريخ ووقت البدء</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="date"
                          value={newVcForm.scheduledDate}
                          onChange={(e) => setNewVcForm({ ...newVcForm, scheduledDate: e.target.value })}
                          className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                        />
                        <input
                          type="time"
                          value={newVcForm.startTime}
                          onChange={(e) => setNewVcForm({ ...newVcForm, startTime: e.target.value })}
                          className="px-2 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                        />
                      </div>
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
                    <label className="flex flex-col gap-1 sm:col-span-2">
                      <span className="font-label text-label-sm">وصف مختصر (اختياري)</span>
                      <input
                        type="text"
                        value={newVcForm.description}
                        onChange={(e) => setNewVcForm({ ...newVcForm, description: e.target.value })}
                        placeholder="أهداف الحصة أو التجهيزات المطلوبة..."
                        className="px-3 py-2 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-gutter-md">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newVcForm.startImmediately}
                        onChange={(e) => setNewVcForm({ ...newVcForm, startImmediately: e.target.checked })}
                        className="w-4 h-4 rounded"
                      />
                      <span className="font-label text-label-sm">بدء البث المباشر فور الإنشاء</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newVcForm.allowStudentMicOnEntry}
                        onChange={(e) => setNewVcForm({ ...newVcForm, allowStudentMicOnEntry: e.target.checked })}
                        className="w-4 h-4 rounded"
                      />
                      <span className="font-label text-label-sm">السماح بميكروفون الطلاب عند الدخول</span>
                    </label>
                  </div>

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
                      {newVcForm.startImmediately ? 'إنشاء وفتح البث المباشر (LiveKit)' : 'حفظ في الجدول'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                {data.virtualClasses.map((vc) => {
                  const isLive = vc.status === 'live';
                  const isActive = activeVirtualClass?.id === vc.id;
                  return (
                    <article
                      key={vc.id}
                      className={`bg-light-surface-container-lowest border rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-sm ${
                        isActive ? 'border-light-primary shadow-sm' : 'border-light-outline-variant'
                      }`}
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between font-label text-label-sm">
                          <span className={isLive ? 'text-error font-bold' : 'text-light-on-surface-variant'}>
                            {isLive ? 'مباشر على الهواء' : vc.status === 'scheduled' ? 'مجدولة' : 'منتهية'}
                          </span>
                          <span className="text-light-on-surface-variant tabular-nums">
                            {vc.scheduledDate} · {vc.startTime} ({vc.durationMinutes} د)
                          </span>
                        </div>
                        <h3 className="font-title text-title-md text-light-on-surface">{vc.title}</h3>
                        <div className="font-body text-body-sm text-light-on-surface-variant">
                          {vc.subjectName} · {vc.grade} ({vc.classSection})
                        </div>
                        <div className="font-body text-body-sm text-light-primary tabular-nums">
                          حاضرون بالبث المباشر: {vc.joinedSeatNumbers.length} · الغرفة: <span dir="ltr">{vc.roomName}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant">
                        {isLive ? (
                          <>
                            {isActive ? (
                              <button
                                type="button"
                                onClick={() => setActiveVirtualClass(null)}
                                className="px-3 py-1.5 rounded-lg bg-error text-on-error font-label text-label-sm cursor-pointer"
                              >
                                مغادرة الحصة
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setActiveVirtualClass(vc)}
                                className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                              >
                                دخول الحصة المباشرة
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!canManageVirtualClasses}
                              onClick={() => void handleChangeVirtualStatus(vc, 'ended')}
                              className="px-3 py-1.5 rounded-lg border border-error text-error font-label text-label-sm hover:bg-error-container cursor-pointer disabled:opacity-50"
                            >
                              إنهاء البث
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={!canManageVirtualClasses}
                              onClick={() => void handleChangeVirtualStatus(vc, 'live')}
                              className="px-3 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                            >
                              بدء البث المباشر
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
                  );
                })}
              </div>

              {activeVirtualClass && (
                <div className="flex flex-col gap-gutter-md">
                  <VirtualClassroom
                    roomName={activeVirtualClass.roomName}
                    userId={session.email || session.name}
                    userName={session.name}
                    role="teacher"
                    authToken={token}
                    sessionTitle={activeVirtualClass.title}
                    subjectName={activeVirtualClass.subjectName}
                    onLeave={() => setActiveVirtualClass(null)}
                  />

                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md">
                    <h3 className="font-title text-title-md text-light-on-surface mb-2 tabular-nums">
                      الطلاب المسجل حضورهم في هذه الحصة ({activeVirtualClass.joinedSeatNumbers.length})
                    </h3>
                    {activeVirtualClass.joinedSeatNumbers.length === 0 ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        سيظهر هنا تلقائياً أسماء الطلاب فور دخولهم إلى الغرفة المباشرة.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {activeVirtualClass.joinedSeatNumbers.map((seat) => {
                          const st = students.find((s) => s.seatNumber === seat);
                          return (
                            <span
                              key={seat}
                              className="px-3 py-1.5 rounded-lg bg-success-container text-on-success-container font-label text-label-sm"
                            >
                              {st ? `${st.name} (${seat})` : seat}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Companion Interactive Slides Deck */}
            <section className="bg-dark-surface text-dark-on-surface rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-dark-outline-variant pb-gutter-sm">
                <span className="font-title text-title-md">مكتبة الشرائح التعليمية المصاحبة للحصة</span>
                <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                  الطلاب المخصصون: {presentCount} حاضر من {students.length}
                </span>
              </div>

              {currentSlide && (
                <div className="bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-dark-secondary">الشريحة التوضيحية</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={slideIdx === 0}
                        onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                        className="px-3 py-1 rounded bg-dark-surface-container text-dark-on-surface disabled:opacity-40 cursor-pointer"
                      >
                        السابقة
                      </button>
                      <span className="font-label text-label-sm tabular-nums">
                        {currentSlide.number} / {slides.length}
                      </span>
                      <button
                        type="button"
                        disabled={slideIdx === slides.length - 1}
                        onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                        className="px-3 py-1 rounded bg-dark-surface-container text-dark-on-surface disabled:opacity-40 cursor-pointer"
                      >
                        التالية
                      </button>
                    </div>
                  </div>
                  <h2 className="font-headline text-headline-md">{currentSlide.title}</h2>
                  <p className="font-body text-body-md text-dark-on-surface-variant">{currentSlide.body}</p>
                  <div dir="ltr" className="self-start px-4 py-2 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-lg">
                    {currentSlide.formula}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {activeNav === 'grades' && (() => {
          const yearsList = data.academicYears ?? [];
          const activeYearLabel =
            yearsList.find((y) => y.isActive)?.label || students[0]?.academicYear || '2025 - 2026';
          const selectableYears =
            yearsList.length > 0
              ? yearsList
              : [
                  {
                    id: 'yr-active-fallback',
                    schoolName: school.name,
                    label: activeYearLabel,
                    startDate: '',
                    endDate: '',
                    isActive: true,
                    status: 'نشط' as const,
                    isPublished: false,
                    isLocked: false,
                  },
                ];
          const workspaceReady = Boolean(gradeYear && gradeSemester && gradeLevel);
          const selectedYearRecord = selectableYears.find((y) => y.label === gradeYear);
          const explicitLock = workspaceReady
            ? (data.academicPeriodLocks ?? []).find(
                (l) =>
                  l.academicYear === gradeYear &&
                  l.semester === gradeSemester &&
                  l.grade === gradeLevel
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
          const canMutateScores = canEditGrades && !isPeriodLocked;
          const workspaceStudents = workspaceReady
            ? students.filter(
                (st) =>
                  st.academicYear === gradeYear &&
                  st.grade === gradeLevel &&
                  matchesStudentSmartSearch(st, gradeSearch)
              )
            : [];

          return (
            <section className="flex flex-col gap-gutter-md">
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex flex-col gap-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      كشف درجات مادة: {activeSubject.name}
                    </h2>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {!canEditGrades
                        ? 'وضع القراءة فقط — تعديل الدرجات يتطلب تصريحاً من مدير المدرسة.'
                        : `أعمال السنة (${gradingRules.maxCourseworkPerTerm}) + الاختبار (${gradingRules.maxExamPerTerm}) · حد النجاح ${gradingRules.termPassThreshold}`}
                    </span>
                  </div>

                  {canEditGrades && workspaceReady && !isPeriodLocked && (
                    <button
                      type="button"
                      onClick={() =>
                        setNotice(`تم حفظ ومزامنة درجات مادة ${activeSubject.name} مع الكنترول.`)
                      }
                      className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer whitespace-nowrap"
                    >
                      اعتماد للكنترول
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      1. العام الدراسي *
                    </label>
                    <select
                      value={gradeYear}
                      onChange={(e) => setGradeYear(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر العام --</option>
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
                      value={gradeSemester}
                      onChange={(e) => setGradeSemester(e.target.value as AcademicSemester | '')}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر الفصل --</option>
                      <option value="الفصل الدراسي الأول">الفصل الدراسي الأول</option>
                      <option value="الفصل الدراسي الثاني">الفصل الدراسي الثاني</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      3. الصف المخصص *
                    </label>
                    <select
                      value={gradeLevel}
                      onChange={(e) => {
                        const nextGrade = e.target.value;
                        setGradeLevel(nextGrade);
                        const nextSubjects = getTeacherAssignedSubjectsForGrade(
                          teacherScope,
                          nextGrade,
                          allowedSubjects
                        );
                        if (nextSubjects[0]) setSelectedSubjectId(nextSubjects[0].id);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface font-label text-label-md"
                    >
                      <option value="">-- اختر الصف --</option>
                      {scopedGradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-light-on-surface-variant mb-1">
                      المادة المخصصة
                    </label>
                    <select
                      value={activeSubject.id}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface font-label text-label-md"
                    >
                      {gradeScopedSubjects.map((subj) => (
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
                      <Search className="w-4 h-4 text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={gradeSearch}
                        onChange={(e) => setGradeSearch(e.target.value)}
                        placeholder="اسم الطالب أو رقم الجلوس..."
                        className="w-full pr-9 pl-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface font-body text-body-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Calculation Mode Switcher for 3-Month Continuous Assessment (20 marks) */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      طريقة حساب المحصلة (20 درجة):
                    </span>
                    {[
                      { id: 'monthly_avg' as const, label: 'تلقائي: متوسط 3 أشهر (0–20)' },
                      {
                        id: 'exams_hw_att' as const,
                        label: 'تلقائي: اختبار (10) + واجبات (5) + حضور (5)',
                      },
                      { id: 'manual' as const, label: 'إدخال يدوي مباشر (0–20)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAssessmentMode(opt.id)}
                        className={`px-3 py-1.5 rounded-lg font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                          assessmentMode === opt.id
                            ? 'bg-light-primary text-light-on-primary border-light-primary'
                            : 'bg-light-surface border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>الاختبار النهائي (30 درجة) محجوز للكنترول والمدير</span>
                  </span>
                </div>
              </div>

              {!canEditGrades && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 flex items-center gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0" />
                  <p className="font-body text-body-sm">
                    {lockTeacherGradeEntry
                      ? 'تم إيقاف تعديل الدرجات للمعلمين مؤقتاً من قبل مدير المدرسة للمراجعة النهائية (الوضع الحالي للعرض فقط).'
                      : 'لا تملك حالياً صلاحية رصد درجات المحصلة لموادك المخصصة؛ وضعك الحالي للعرض فقط.'}
                  </p>
                </div>
              )}

              {!workspaceReady ? (
                <div className="rounded-xl border border-dashed border-light-outline bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3">
                  <span className="material-symbols-outlined text-4xl text-light-primary" aria-hidden="true">
                    tune
                  </span>
                  <h3 className="font-heading text-title-md text-light-on-surface">
                    يرجى تحديد العام الدراسي والفصل والصف أولاً
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant max-w-md">
                    اختر العام الدراسي، الفصل الدراسي، والصف المخصص لعرض كشف المحصلة الشهرية لمادتك فقط.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const nextGrade = scopedGradeOptions[0] || students[0]?.grade || '';
                      setGradeYear(activeYearLabel);
                      setGradeSemester(data.schoolSettings?.activeSemester || 'الفصل الدراسي الثاني');
                      setGradeLevel(nextGrade);
                      const nextSubjects = getTeacherAssignedSubjectsForGrade(
                        teacherScope,
                        nextGrade,
                        allowedSubjects
                      );
                      if (nextSubjects[0]) setSelectedSubjectId(nextSubjects[0].id);
                    }}
                    className="mt-1 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-90 cursor-pointer"
                  >
                    تحميل العام والفصل والصف المخصص تلقائياً
                  </button>
                </div>
              ) : (
                <>
                  {isPeriodLocked && (
                    <div className="rounded-xl border border-amber-400 bg-amber-50 px-4 py-3 text-amber-950 flex items-center gap-2.5">
                      <Lock className="w-5 h-5 text-amber-700 shrink-0" />
                      <div>
                        <div className="font-label text-label-md font-bold">
                          عام دراسي معتمد ومغلق — لا يمكن التعديل
                        </div>
                        <div className="font-body text-body-sm text-amber-900">
                          نتائج ({gradeLevel} — {gradeSemester} — {gradeYear}) معتمدة ومقفلة من إدارة المدرسة.
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
                    <table className="w-full text-right border-collapse">
                      <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                        <tr>
                          <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">الطالب والصف</th>
                          <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">الجلوس</th>
                          {assessmentMode !== 'manual' && (
                            <>
                              <th className="px-2 py-3 font-label text-label-sm whitespace-nowrap">
                                الشهر الأول ({MAX_ASSESSMENT_SCORE})
                              </th>
                              <th className="px-2 py-3 font-label text-label-sm whitespace-nowrap">
                                الشهر الثاني ({MAX_ASSESSMENT_SCORE})
                              </th>
                              <th className="px-2 py-3 font-label text-label-sm whitespace-nowrap">
                                الشهر الثالث ({MAX_ASSESSMENT_SCORE})
                              </th>
                            </>
                          )}
                          {assessmentMode === 'exams_hw_att' && (
                            <>
                              <th className="px-2 py-3 font-label text-label-sm whitespace-nowrap">
                                واجبات ({MAX_HOMEWORK_SCORE})
                              </th>
                              <th className="px-2 py-3 font-label text-label-sm whitespace-nowrap">
                                حضور ومشاركة ({MAX_ATTENDANCE_SCORE})
                              </th>
                            </>
                          )}
                          <th className="px-3 py-3 font-label text-label-sm text-light-primary whitespace-nowrap">
                            صافي المحصلة ({MAX_ASSESSMENT_SCORE})
                          </th>
                          <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">
                            الاختبار النهائي ({MAX_EXAM_SCORE})
                          </th>
                          <th className="px-3 py-3 font-label text-label-sm text-light-primary whitespace-nowrap">
                            مجموع الفصل (50)
                          </th>
                          <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">التقدير</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant">
                        {workspaceStudents.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="px-4 py-8 text-center font-body text-body-sm text-light-on-surface-variant">
                              لا يوجد طلاب ضمن نطاقك في ({gradeLevel} — {gradeYear})
                              {gradeSearch.trim() ? ` أو بحث "${gradeSearch}"` : ''}.
                            </td>
                          </tr>
                        ) : (
                          workspaceStudents.map((st) => {
                            const subjObj = st.subjects.find((s) => s.id === activeSubject.id);
                            if (!subjObj) {
                              return (
                                <tr key={st.seatNumber}>
                                  <td colSpan={10} className="px-3 py-3 font-body text-body-sm text-light-on-surface-variant">
                                    {st.name} ({st.seatNumber}) — المادة غير متاحة ضمن نطاقك لهذا الصف.
                                  </td>
                                </tr>
                              );
                            }

                            const isTerm1 = gradeSemester === 'الفصل الدراسي الأول';
                            const currentCw = isTerm1
                              ? subjObj.term1Coursework
                              : subjObj.term2Coursework;
                            const currentExam = isTerm1 ? subjObj.term1Exam : subjObj.term2Exam;
                            const existingBreakdown = isTerm1
                              ? subjObj.term1Assessment
                              : subjObj.term2Assessment;
                            const effectiveBreakdown: MonthlyAssessmentBreakdown =
                              existingBreakdown && existingBreakdown.mode === assessmentMode
                                ? existingBreakdown
                                : defaultAssessmentBreakdown(currentCw, assessmentMode);

                            const ev = evaluateSubject(subjObj, gradingRules.termPassThreshold);
                            const termTotal = isTerm1 ? ev.term1Total : ev.term2Total;
                            const termPassed = isTerm1 ? ev.term1Passed : ev.term2Passed;
                            const rating = getSubjectRatingAr(termTotal, 50, termPassed);
                            const activeSem = gradeSemester as AcademicSemester;
                            const rowSaving = savingSeatKey === `${st.seatNumber}-${activeSubject.id}`;

                            return (
                              <tr
                                key={st.seatNumber}
                                className={
                                  termPassed
                                    ? 'hover:bg-light-surface-container-low'
                                    : 'bg-error-container/20'
                                }
                              >
                                <td className="px-3 py-3">
                                  <div className="font-title text-title-md whitespace-nowrap">{st.name}</div>
                                  <div className="font-body text-body-sm text-light-on-surface-variant">
                                    {st.grade} ({st.classSection})
                                  </div>
                                </td>
                                <td className="px-3 py-3 font-body text-body-sm tabular-nums">{st.seatNumber}</td>

                                {assessmentMode !== 'manual' && (
                                  <>
                                    {(['month1', 'month2', 'month3'] as const).map((mKey) => (
                                      <td key={mKey} className="px-2 py-3">
                                        <input
                                          type="number"
                                          disabled={!canMutateScores}
                                          min={0}
                                          max={MAX_ASSESSMENT_SCORE}
                                          step="0.5"
                                          value={effectiveBreakdown[mKey]}
                                          onChange={(e) => {
                                            const raw = Number(e.target.value);
                                            const nextVal = Number.isFinite(raw)
                                              ? Math.max(0, Math.min(MAX_ASSESSMENT_SCORE, raw))
                                              : 0;
                                            void handleSaveAssessment(st.seatNumber, activeSem, {
                                              ...effectiveBreakdown,
                                              mode: assessmentMode,
                                              [mKey]: nextVal,
                                            });
                                          }}
                                          className="w-16 px-2 py-1.5 rounded border border-light-outline-variant tabular-nums disabled:opacity-50"
                                        />
                                      </td>
                                    ))}
                                  </>
                                )}

                                {assessmentMode === 'exams_hw_att' && (
                                  <>
                                    <td className="px-2 py-3">
                                      <input
                                        type="number"
                                        disabled={!canMutateScores}
                                        min={0}
                                        max={MAX_HOMEWORK_SCORE}
                                        step="0.5"
                                        value={effectiveBreakdown.homework ?? 0}
                                        onChange={(e) => {
                                          const raw = Number(e.target.value);
                                          const nextVal = Number.isFinite(raw)
                                            ? Math.max(0, Math.min(MAX_HOMEWORK_SCORE, raw))
                                            : 0;
                                          void handleSaveAssessment(st.seatNumber, activeSem, {
                                            ...effectiveBreakdown,
                                            mode: 'exams_hw_att',
                                            homework: nextVal,
                                          });
                                        }}
                                        className="w-16 px-2 py-1.5 rounded border border-light-outline-variant tabular-nums disabled:opacity-50"
                                      />
                                    </td>
                                    <td className="px-2 py-3">
                                      <input
                                        type="number"
                                        disabled={!canMutateScores}
                                        min={0}
                                        max={MAX_ATTENDANCE_SCORE}
                                        step="0.5"
                                        value={effectiveBreakdown.attendance ?? 0}
                                        onChange={(e) => {
                                          const raw = Number(e.target.value);
                                          const nextVal = Number.isFinite(raw)
                                            ? Math.max(0, Math.min(MAX_ATTENDANCE_SCORE, raw))
                                            : 0;
                                          void handleSaveAssessment(st.seatNumber, activeSem, {
                                            ...effectiveBreakdown,
                                            mode: 'exams_hw_att',
                                            attendance: nextVal,
                                          });
                                        }}
                                        className="w-16 px-2 py-1.5 rounded border border-light-outline-variant tabular-nums disabled:opacity-50"
                                      />
                                    </td>
                                  </>
                                )}

                                <td className="px-3 py-3 font-label text-label-md tabular-nums">
                                  {assessmentMode === 'manual' ? (
                                    <input
                                      type="number"
                                      disabled={!canMutateScores}
                                      min={0}
                                      max={MAX_ASSESSMENT_SCORE}
                                      step="0.5"
                                      value={currentCw}
                                      onChange={(e) => {
                                        const raw = Number(e.target.value);
                                        const val = Number.isFinite(raw)
                                          ? Math.max(0, Math.min(MAX_ASSESSMENT_SCORE, raw))
                                          : 0;
                                        void handleUpdateSubjectGrade(
                                          st.seatNumber,
                                          isTerm1 ? 'term1Coursework' : 'term2Coursework',
                                          val
                                        );
                                      }}
                                      className="w-16 px-2 py-1.5 rounded border border-light-primary/50 tabular-nums disabled:opacity-50"
                                    />
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-light-primary font-bold">
                                      {currentCw} / {MAX_ASSESSMENT_SCORE}
                                      {rowSaving && <span className="text-body-sm opacity-60">...</span>}
                                    </span>
                                  )}
                                </td>

                                <td className="px-3 py-3">
                                  <span
                                    title="الاختبار النهائي محجوز حصرياً لمدير المدرسة ولجنة الكنترول"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm tabular-nums whitespace-nowrap"
                                  >
                                    <Lock className="w-3 h-3 shrink-0" />
                                    {currentExam} / {MAX_EXAM_SCORE}
                                  </span>
                                </td>

                                <td
                                  className={`px-3 py-3 font-label text-label-lg tabular-nums ${
                                    termPassed ? 'text-light-primary' : 'text-error font-bold'
                                  }`}
                                >
                                  {termTotal} / 50
                                </td>

                                <td className="px-3 py-3 font-label text-label-sm whitespace-nowrap">
                                  <span className={termPassed ? 'text-light-secondary' : 'text-error font-bold'}>
                                    {rating}
                                  </span>
                                  {isPeriodPublished && (
                                    <span className="block text-body-sm text-light-on-surface-variant">
                                      {isPeriodLocked ? 'معتمد ومغلق' : 'منشور'}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          );
        })()}

        {activeNav === 'attendance' && (
          <div className="flex flex-col gap-gutter-lg">
            <SmartAttendanceScanner
              role="teacher"
              token={token}
              schoolName={data.school.name}
              attendanceMode={data.schoolSettings?.attendanceMode}
              students={students}
              attendanceLogs={data.attendanceLogs ?? []}
              onRecorded={(res) => {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        attendance: res.attendance ?? prev.attendance,
                        attendanceLogs: res.attendanceLogs ?? prev.attendanceLogs,
                      }
                    : prev
                );
              }}
            />

            <DailyDiaryPanel
              mode="manage"
              role="teacher"
              token={token}
              students={students}
              entries={data.dailyDiaryEntries ?? []}
              onEntriesUpdated={(entries) =>
                setData((prev) => (prev ? { ...prev, dailyDiaryEntries: entries } : prev))
              }
            />
          </div>
        )}

        {activeNav === 'news' && canManageNews && (
          <section className="flex flex-col gap-gutter-lg">
            <form
              onSubmit={(e) => void handlePublishNews(e)}
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                نشر خبر أو فعالية على بوابة المدرسة (صلاحية مفوضة)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <input
                  type="text"
                  required
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  placeholder="عنوان الخبر أو الإعلان"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant"
                />
                <select
                  value={newsCategory}
                  onChange={(e) => setNewsCategory(e.target.value as SchoolNewsCategory)}
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                >
                  <option value="أنشطة وفعاليات">أنشطة وفعاليات</option>
                  <option value="أخبار المدرسة">أخبار المدرسة</option>
                  <option value="تعاميم إدارية">تعاميم إدارية</option>
                  <option value="جدول اختبارات">جدول اختبارات</option>
                  <option value="إنجازات وتكريم">إنجازات وتكريم</option>
                </select>
                <textarea
                  rows={3}
                  required
                  value={newsBody}
                  onChange={(e) => setNewsBody(e.target.value)}
                  placeholder="تفاصيل الخبر..."
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-light-outline-variant"
                />
              </div>
              <button
                type="submit"
                className="self-end px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
              >
                نشر الخبر الآن
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {data.schoolNews.map((post) => (
                <article
                  key={post.id}
                  className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md flex flex-col gap-1"
                >
                  <span className="font-label text-label-sm text-light-secondary">
                    {post.category} · {post.publishedAt}
                  </span>
                  <h3 className="font-title text-title-md text-light-on-surface">{post.title}</h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{post.summary}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeNav === 'timetable' && (
          <WeeklyTimetableManager
            token={token}
            mode="manage"
            grades={
              teacherScope.allowedGrades.length > 0
                ? teacherScope.allowedGrades
                : data.gradeLevels.map((g) => g.name)
            }
            sections={
              teacherScope.allowedSections.length > 0
                ? teacherScope.allowedSections
                : ['أ', 'ب', 'ج']
            }
            subjects={allowedSubjects}
            virtualClasses={data.virtualClasses}
            onAuthError={onAuthError}
          />
        )}

        {activeNav === 'homework' && (
          <HomeworkQuizManager
            token={token}
            mode="manage"
            grades={
              teacherScope.allowedGrades.length > 0
                ? teacherScope.allowedGrades
                : data.gradeLevels.map((g) => g.name)
            }
            sections={
              teacherScope.allowedSections.length > 0
                ? teacherScope.allowedSections
                : ['أ', 'ب', 'ج']
            }
            subjects={allowedSubjects}
            activeAcademicYear={
              data.academicYears?.find((y) => y.status === 'نشط')?.label || '2025 - 2026'
            }
            activeSemester={data.schoolSettings?.activeSemester || 'الفصل الدراسي الأول'}
            onAuthError={onAuthError}
          />
        )}
    </DashboardShell>
  );
};
