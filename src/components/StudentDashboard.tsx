import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  AssignmentItem,
  AuthSession,
  HistoricalTranscript,
  RecordedLesson,
  SchoolPaymentMethodConfig,
  StudentEvaluation,
  StudentFeePayment,
  StudentFinanceSummary,
  StudentRecord,
  VirtualClassSession,
} from '../types';
import { BiometricEnrollCard } from './BiometricEnrollCard';
import { BrandLogo } from './BrandLogo';
import { DashboardShell, type DashboardNavCategory, type DashboardQuickAction } from './DashboardShell';
import { WeeklyTimetableManager } from './WeeklyTimetableManager';
import { HomeworkQuizManager } from './HomeworkQuizManager';
import { SingleStudentIdCard } from './StudentIdCard';
import { PrintCertificateModal } from './PrintCertificateModal';
import { VirtualClassroom } from './VirtualClassroom';
import { useLocale } from '../contexts/LocaleContext';
import { DailyDiaryPanel } from './DailyDiaryPanel';
import { PaymentVoucherModal } from './PaymentVoucherModal';
import { buildVoucherWhatsAppHref } from '../utils/operationsUtils';
import type { DailyDiaryEntry } from '../types';
import {
  FULL_YEAR_OPTION_LABEL_AR,
  FULL_YEAR_OPTION_LABEL_EN,
  computeCertificateSummary,
  getSubjectRatingAr,
  getSubjectRatingEn,
} from '../utils/assessmentCalc';

interface StudentDashboardProps {
  token: string;
  session: AuthSession;
  onSessionUpdate?: (updated: AuthSession) => void;
  onAuthError: (status: number, message: string) => void;
  onLogout: () => void;
}

interface StudentDashboardData {
  student: StudentRecord;
  evaluation: StudentEvaluation;
  gradingRules: {
    maxCourseworkPerTerm: number;
    maxExamPerTerm: number;
    termPassThreshold: number;
    honorRollTopCount: number;
    allowCertificatePrinting: boolean;
  };
  resultsPublished: boolean;
  transcripts: HistoricalTranscript[];
  lessons: RecordedLesson[];
  assignments: AssignmentItem[];
  slides: { number: number; title: string; body: string; formula: string }[];
  virtualClasses: VirtualClassSession[];
  allowVirtualClasses: boolean;
  jitsiServerUrl: string;
  financeSummary?: StudentFinanceSummary;
  schoolLogoUrl?: string;
  dailyDiaryEntries?: DailyDiaryEntry[];
  schoolPaymentMethods?: SchoolPaymentMethodConfig[];
  biometricPolicyAllowed?: boolean;
  biometricRegistered?: boolean;
}

type StudentTab = 'home' | 'timetable' | 'recorded' | 'assignments' | 'current-result' | 'finance' | 'id-card';

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  token,
  session,
  onSessionUpdate,
  onAuthError,
  onLogout,
}) => {
  const { formatMoney, currencySymbol, isEn } = useLocale();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [activeVoucherPayment, setActiveVoucherPayment] = useState<StudentFeePayment | null>(null);

  // LiveKit distance learning state
  const [activeVirtualClass, setActiveVirtualClass] = useState<VirtualClassSession | null>(null);
  const [classroomViewMode, setClassroomViewMode] = useState<'livekit' | 'slides'>('livekit');
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [virtualNotice, setVirtualNotice] = useState('');
  const [virtualError, setVirtualError] = useState('');
  const [slideIndex, setSlideIndex] = useState(3);
  const [chatMessages, setChatMessages] = useState([
    { sender: 'أ. طارق الحربي', text: 'مرحباً بالجميع، هل قانون فاراداي واضح على السبورة؟' },
    { sender: 'عمر القحطاني', text: 'نعم يا أستاذ، الإشارة السالبة تمثل قانون لنز.' },
  ]);
  const [chatDraft, setChatDraft] = useState('');

  // Assignment form state
  const [activeAssignmentId, setActiveAssignmentId] = useState<string | null>(null);
  const [assignmentAnswer, setAssignmentAnswer] = useState('');

  // Transcript PDF notice & modal
  const [pdfNoticeText, setPdfNoticeText] = useState<string>('');
  const [selectedTranscript, setSelectedTranscript] = useState<HistoricalTranscript | null>(null);
  const [printCurrentOpen, setPrintCurrentOpen] = useState(false);
  const [selectedResultSemester, setSelectedResultSemester] = useState<string>('all');

  // Tuition & payment submission state
  const [payAmount, setPayAmount] = useState('');
  const [payMethodTitle, setPayMethodTitle] = useState('');
  const [payInstallmentTitle, setPayInstallmentTitle] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [paySuccessMsg, setPaySuccessMsg] = useState('');
  const [payErrorMsg, setPayErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch<StudentDashboardData>('/api/student/dashboard', {}, token)
      .then((res) => {
        if (active) setData(res);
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

  const handleLeaveLiveRoom = useCallback(() => {
    setActiveVirtualClass(null);
    setVirtualNotice('تم مغادرة الحصة المباشرة.');
  }, []);

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري التحقق من صلاحية الطالب وتحميل البيانات...
      </div>
    );
  }

  const { student, evaluation, gradingRules, resultsPublished, transcripts, lessons, assignments, slides } = data;
  const currentSlide = slides[slideIndex] || slides[0];

  const formatDuration = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handlePrintTranscript = (item: HistoricalTranscript) => {
    setPdfNoticeText(`تم تجهيز شهادة العام الدراسي ${item.year} بصيغة PDF الرسمية للطباعة.`);
    setSelectedTranscript(item);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatDraft.trim();
    if (!trimmed) return;
    setChatMessages((prev) => [...prev, { sender: `أنت (${student.name.split(' ')[0]})`, text: trimmed }]);
    setChatDraft('');
  };

  const handleJoinLiveClass = async (vc: VirtualClassSession) => {
    setJoiningRoomId(vc.id);
    setVirtualError('');
    setVirtualNotice('');
    try {
      const res = await apiFetch<{
        virtualClass: VirtualClassSession;
        virtualClasses: VirtualClassSession[];
        autoAttendanceRecorded: boolean;
      }>(`/api/student/virtual-classes/${vc.id}/join`, { method: 'POST' }, token);

      setData((prev) => (prev ? { ...prev, virtualClasses: res.virtualClasses } : prev));
      setActiveVirtualClass(res.virtualClass);
      setClassroomViewMode('livekit');
      setVirtualNotice(
        res.autoAttendanceRecorded
          ? `تم دخول الحصة المباشرة (${res.virtualClass.title}) عبر LiveKit وتسجيل حضورك تلقائياً.`
          : `أنت متصل الآن بالحصة المباشرة (${res.virtualClass.title}) عبر LiveKit.`
      );
      window.setTimeout(() => {
        document.getElementById('active-livekit-stage')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 100);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setVirtualError(err.message);
      }
    } finally {
      setJoiningRoomId(null);
    }
  };

  const handleToggleLesson = async (id: string) => {
    try {
      const res = await apiFetch<{ lessons: RecordedLesson[] }>(
        `/api/student/lessons/${id}/toggle`,
        { method: 'POST' },
        token
      );
      setData((prev) => (prev ? { ...prev, lessons: res.lessons } : prev));
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignmentId || !assignmentAnswer.trim()) return;
    try {
      const res = await apiFetch<{ assignments: AssignmentItem[] }>(
        `/api/student/assignments/${activeAssignmentId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answer: assignmentAnswer.trim() }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, assignments: res.assignments } : prev));
      setActiveAssignmentId(null);
      setAssignmentAnswer('');
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    }
  };

  const handleSubmitTuitionPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayErrorMsg('');
    setPaySuccessMsg('');
    const methodChoice =
      payMethodTitle ||
      data.schoolPaymentMethods?.[0]?.title ||
      'تحويل بنكي مباشر';
    const numericAmount = Math.round(Number(payAmount) || 0);
    if (numericAmount <= 0 || !payReference.trim()) {
      setPayErrorMsg('يرجى إدخال مبلغ السداد ورقم الحوالة المرجعي.');
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await apiFetch<{
        payment: StudentFeePayment;
        financeSummary: StudentFinanceSummary;
      }>(
        '/api/student/finance/submit-payment',
        {
          method: 'POST',
          body: JSON.stringify({
            amountSar: numericAmount,
            paymentMethodTitle: methodChoice,
            installmentTitle: payInstallmentTitle.trim() || undefined,
            paymentReference: payReference.trim(),
            receiptNote: payNote.trim() || undefined,
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, financeSummary: res.financeSummary } : prev));
      setPayAmount('');
      setPayReference('');
      setPayNote('');
      setPaySuccessMsg(
        isEn
          ? `Payment notice of ${formatMoney(res.payment.amountSar)} submitted for school finance review.`
          : `تم إرسال إشعار السداد بمبلغ ${formatMoney(res.payment.amountSar)} للمراجعة المالية لدى إدارة المدرسة.`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setPayErrorMsg(err.message);
      }
    } finally {
      setPaySubmitting(false);
    }
  };

  const scrollToSection = (sectionId: string) => {
    setActiveTab('home');
    setMobileMenuOpen(false);
    window.setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const totalScore = evaluation.totalScore;
  const maxScore = evaluation.maxScore;
  const pct = evaluation.percentage.toFixed(1);

  const liveClassesCount = data.virtualClasses.filter((vc) => vc.status === 'live').length;
  const studentCategories: DashboardNavCategory[] = [
    {
      id: 'st-today',
      title: 'اليوم الدراسي والجدول',
      titleEn: 'Today & Schedule',
      items: [
        {
          id: 'home',
          label: 'اليوم والحصص المباشرة',
          labelEn: 'Today & Live Classes',
          icon: 'home',
          badge: liveClassesCount,
          mobilePrimary: true,
        },
        {
          id: 'timetable',
          label: 'جدول الحصص الأسبوعي',
          labelEn: 'Weekly Timetable',
          icon: 'calendar_month',
        },
        {
          id: 'recorded',
          label: 'الدروس المسجلة',
          labelEn: 'Recorded Lessons',
          icon: 'play_circle',
        },
      ],
    },
    {
      id: 'st-hw',
      title: 'الواجبات والاختبارات',
      titleEn: 'Homework & Quizzes',
      items: [
        {
          id: 'assignments',
          label: 'الواجبات والاختبارات القصيرة',
          labelEn: 'Homework & Quizzes',
          icon: 'assignment',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'st-grades',
      title: 'الدرجات والشهادات والأرشيف',
      titleEn: 'Grades & Certificates',
      items: [
        {
          id: 'current-result',
          label: 'نتيجتي والشهادات والأرشيف',
          labelEn: 'Grades & Archive',
          icon: 'grading',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'st-finance',
      title: 'الرسوم والأقساط',
      titleEn: 'Tuition & Installments',
      items: [
        {
          id: 'finance',
          label: 'الرسوم والأقساط وإيصال السداد',
          labelEn: 'Tuition & Receipts',
          icon: 'account_balance_wallet',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'st-profile',
      title: 'الحضور والتنبيهات والهوية',
      titleEn: 'Attendance & Profile',
      items: [
        {
          id: 'id-card',
          label: 'بطاقتي المدرسية (QR)',
          labelEn: 'Digital Student ID',
          icon: 'badge',
        },
      ],
    },
  ];

  const studentQuickActions: DashboardQuickAction[] = [
    {
      id: 'st-qa-live',
      label: 'دخول الحصص المباشرة',
      labelEn: 'Join Live Class',
      icon: 'video_camera_front',
      variant: 'primary',
      onClick: () => scrollToSection('live-classroom-section'),
    },
    {
      id: 'st-qa-hw',
      label: 'الواجبات والاختبارات القصيرة',
      labelEn: 'Open Homework & Quizzes',
      icon: 'assignment',
      onClick: () => setActiveTab('assignments'),
    },
    {
      id: 'st-qa-id',
      label: 'عرض بطاقتي الرقمية (QR)',
      labelEn: 'Show Student ID Card',
      icon: 'qr_code_2',
      onClick: () => setActiveTab('id-card'),
    },
  ];

  return (
    <>
      <DashboardShell
        brandTitle="منصة نجاح"
        brandSubtitle="بوابة الطالب التعليمية"
        roleBadge="طالب"
        roleBadgeEn="Student"
        contextTitle={`${student.schoolName} · ${student.name}`}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as StudentTab)}
        categories={studentCategories}
        quickActions={studentQuickActions}
        notifications={
          liveClassesCount > 0
            ? [
                {
                  id: 'live-now',
                  title: `يوجد (${liveClassesCount}) حصة بث مباشر نشطة الآن!`,
                  subtitle: 'اضغط للانضمام الفوري إلى الحصة المباشرة.',
                  onClick: () => scrollToSection('live-classroom-section'),
                },
              ]
            : []
        }
        mobilePrimaryIds={['home', 'assignments', 'current-result', 'finance']}
        footerMetaLabel="الرقم الأكاديمي"
        footerMetaValue={student.academicId}
        onLogout={onLogout}
        showCurrency
      >
        <header className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg no-print">
          <div className="flex items-center gap-gutter-md">
            <div
              className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 shadow-sm"
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-headline-md">person</span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-lg-mobile md:text-headline-md text-light-on-surface">
                مرحباً، {student.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs text-light-on-surface-variant">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-title-md text-light-secondary" aria-hidden="true">
                    school
                  </span>
                  <span className="font-body text-body-md">{student.schoolName}</span>
                </span>
                <span className="text-light-outline-variant" aria-hidden="true">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                    class
                  </span>
                  <span className="font-body text-body-md">{student.grade}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm px-gutter-md py-3 rounded-md bg-light-surface-container-low border border-light-outline-variant self-start lg:self-auto">
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">badge</span>
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface-variant">الرقم الأكاديمي الدائم</span>
              <span className="font-title text-title-md text-light-primary tabular-nums">{student.academicId}</span>
            </div>
          </div>
        </header>

        {activeTab === 'home' && (
          <>
            <div className="no-print">
              <BiometricEnrollCard
                token={token}
                session={session}
                policyAllowed={Boolean(data.biometricPolicyAllowed)}
                serverRegistered={data.biometricRegistered}
                onEnrolled={(updated) => {
                  onSessionUpdate?.(updated);
                  setData((prev) => (prev ? { ...prev, biometricRegistered: true } : prev));
                }}
              />
            </div>

            <section id="live-classroom-section" className="flex flex-col gap-gutter-md no-print">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    الدراسة عن بُعد — الفصول الافتراضية والبث المباشر (LiveKit)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    انضم مباشرة للحصص الحية عبر LiveKit بالصوت والفيديو ومشاركة الشاشة مع تسجيل الحضور تلقائياً.
                  </p>
                </div>
                {activeVirtualClass && (
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => setClassroomViewMode('livekit')}
                      className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                        classroomViewMode === 'livekit'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      بث LiveKit المباشر
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassroomViewMode('slides')}
                      className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                        classroomViewMode === 'slides'
                          ? 'bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      الشرائح والأسئلة
                    </button>
                  </div>
                )}
              </div>

              {virtualNotice && (
                <div
                  role="status"
                  className="px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant flex items-center justify-between"
                >
                  <span className="font-label text-label-md">{virtualNotice}</span>
                  <button type="button" onClick={() => setVirtualNotice('')} className="cursor-pointer">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
                  </button>
                </div>
              )}

              {virtualError && (
                <div
                  role="alert"
                  className="px-gutter-md py-3 rounded-lg bg-error-container text-on-error-container border border-error flex items-center justify-between"
                >
                  <span className="font-label text-label-md">{virtualError}</span>
                  <button type="button" onClick={() => setVirtualError('')} className="cursor-pointer">
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
                  </button>
                </div>
              )}

              {!data.allowVirtualClasses ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                  الدراسة عن بُعد عبر الفصول الافتراضية المباشرة متوقفة حالياً بقرار من إدارة المدرسة.
                </div>
              ) : (
                <>
                  {/* Virtual Classes Schedule & Join Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                    {data.virtualClasses.map((vc) => {
                      const isLive = vc.status === 'live';
                      const isJoined = activeVirtualClass?.id === vc.id;
                      const attended = vc.joinedSeatNumbers.includes(student.seatNumber);
                      return (
                        <article
                          key={vc.id}
                          className={`bg-light-surface-container-lowest border rounded-lg p-gutter-md flex flex-col justify-between gap-gutter-sm ${
                            isJoined ? 'border-light-primary shadow-sm' : 'border-light-outline-variant'
                          }`}
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2 font-label text-label-sm">
                              <span className={isLive ? 'text-error font-bold' : 'text-light-on-surface-variant'}>
                                {isLive ? 'مباشر الآن' : vc.status === 'scheduled' ? 'حصة مجدولة' : 'منتهية'}
                              </span>
                              <span className="text-light-on-surface-variant tabular-nums">
                                {vc.scheduledDate} · {vc.startTime}
                              </span>
                            </div>
                            <h3 className="font-title text-title-md text-light-on-surface">{vc.title}</h3>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              {vc.subjectName} · {vc.teacherName}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                              المدة: {vc.durationMinutes} دقيقة · الحضور: {vc.joinedSeatNumbers.length}
                              {attended ? ' · تم تسجيل حضورك' : ''}
                            </div>
                          </div>

                          {isJoined ? (
                            <button
                              type="button"
                              onClick={handleLeaveLiveRoom}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg bg-error text-on-error hover:opacity-95 font-label text-label-md transition-colors cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                call_end
                              </span>
                              <span>مغادرة الحصة</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!isLive || joiningRoomId === vc.id}
                              onClick={() => void handleJoinLiveClass(vc)}
                              className={`w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg font-label text-label-md transition-colors cursor-pointer disabled:opacity-50 ${
                                isLive
                                  ? 'bg-light-primary text-light-on-primary hover:bg-light-secondary'
                                  : 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant'
                              }`}
                            >
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                video_call
                              </span>
                              <span>
                                {joiningRoomId === vc.id
                                  ? 'جاري فتح الغرفة...'
                                  : isLive
                                    ? 'دخول الحصة المباشرة'
                                    : vc.status === 'scheduled'
                                      ? 'بانتظار بدء المعلم'
                                      : 'انتهت الحصة'}
                              </span>
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>

                  {/* Active Real LiveKit Room or Interactive Slides */}
                  {activeVirtualClass && classroomViewMode === 'livekit' ? (
                    <VirtualClassroom
                      roomName={activeVirtualClass.roomName}
                      userId={student.academicId || student.seatNumber || session.email}
                      userName={student.name || session.name}
                      role="student"
                      authToken={token}
                      sessionTitle={activeVirtualClass.title}
                      subjectName={activeVirtualClass.subjectName}
                      onLeave={handleLeaveLiveRoom}
                    />
                  ) : (
                    <article className="bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-lg p-gutter-md md:p-gutter-lg flex flex-col gap-gutter-md">
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-dark-outline-variant">
                        <div className="flex items-center gap-gutter-sm">
                          <span className="font-title text-title-md text-dark-on-surface">
                            السبورة التفاعلية ومناقشة الحصة — {activeVirtualClass?.subjectName || 'الفيزياء'}
                          </span>
                        </div>
                        <div className="flex items-center gap-gutter-md text-dark-on-surface-variant">
                          <SlidesElapsedClock formatDuration={formatDuration} />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
                        <div className="lg:col-span-8 bg-dark-surface-container-low border border-dark-outline-variant rounded-md p-gutter-lg flex flex-col justify-between min-h-64">
                          <div className="flex items-center justify-between gap-gutter-sm">
                            <span className="font-label text-label-sm text-dark-secondary">
                              شرائح الدرس المصاحبة للبث المباشر (LiveKit)
                            </span>
                            <div className="flex items-center gap-gutter-sm">
                              <button
                                type="button"
                                onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                                disabled={slideIndex === 0}
                                aria-label="الشريحة السابقة"
                                className="w-7 h-7 rounded bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                                  chevron_right
                                </span>
                              </button>
                              <span className="font-body text-body-sm text-dark-on-surface-variant tabular-nums">
                                الشريحة {currentSlide.number} من {slides.length}
                              </span>
                              <button
                                type="button"
                                onClick={() => setSlideIndex((i) => Math.min(slides.length - 1, i + 1))}
                                disabled={slideIndex === slides.length - 1}
                                aria-label="الشريحة التالية"
                                className="w-7 h-7 rounded bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                                  chevron_left
                                </span>
                              </button>
                            </div>
                          </div>

                          <div className="my-gutter-md flex flex-col gap-gutter-sm">
                            <h3 className="font-headline text-headline-md text-dark-on-surface">{currentSlide.title}</h3>
                            <p className="font-body text-body-md text-dark-on-surface-variant max-w-prose">
                              {currentSlide.body}
                            </p>
                            <div
                              dir="ltr"
                              className="mt-gutter-sm inline-flex items-center gap-gutter-sm self-start px-gutter-md py-2 rounded bg-dark-primary-container text-dark-on-primary-container font-label text-label-lg tabular-nums"
                            >
                              <span>{currentSlide.formula}</span>
                            </div>
                          </div>
                        </div>

                        <div className="lg:col-span-4 bg-dark-surface-container border border-dark-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm min-h-64">
                          <span className="font-title text-title-md text-dark-on-surface border-b border-dark-outline-variant pb-2">
                            ملاحظات وأسئلة الحصة
                          </span>
                          <div className="flex-1 overflow-y-auto flex flex-col gap-2 max-h-44 py-1">
                            {chatMessages.map((m, idx) => (
                              <div key={idx} className="bg-dark-surface-container-low rounded p-2 text-right">
                                <span className="block font-label text-label-sm text-dark-secondary">{m.sender}</span>
                                <span className="font-body text-body-sm text-dark-on-surface">{m.text}</span>
                              </div>
                            ))}
                          </div>
                          <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={chatDraft}
                              onChange={(e) => setChatDraft(e.target.value)}
                              placeholder="اكتب سؤالاً للمعلم..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface font-body text-body-sm focus:outline-none focus:border-dark-secondary"
                            />
                            <button
                              type="submit"
                              className="px-2.5 py-1.5 rounded bg-dark-primary text-dark-on-primary font-label text-label-sm cursor-pointer"
                            >
                              إرسال
                            </button>
                          </form>
                        </div>
                      </div>
                    </article>
                  )}
                </>
              )}
            </section>

            <section id="historical-transcripts-section" className="flex flex-col gap-gutter-md no-print">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    السجل الأكاديمي للأعوام السابقة
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    الشهادات المعتمدة للأعوام الدراسية السابقة مع إمكانية طباعة النسخة الرسمية بصيغة PDF.
                  </p>
                </div>
              </div>

              {pdfNoticeText && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant"
                >
                  <div className="flex items-center gap-gutter-sm">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">picture_as_pdf</span>
                    <span className="font-label text-label-md">{pdfNoticeText}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPdfNoticeText('')}
                    aria-label="إغلاق التنبيه"
                    className="text-light-on-secondary-container hover:opacity-75 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
                  </button>
                </div>
              )}

              <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        العام الدراسي
                      </th>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        الصف الدراسي
                      </th>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        المدرسة
                      </th>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        النسبة المئوية
                      </th>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        الحالة
                      </th>
                      <th scope="col" className="px-gutter-md py-3.5 font-label text-label-md text-light-on-surface">
                        الشهادة الرسمية
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {transcripts.map((item) => (
                      <tr
                        key={item.year}
                        className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-4 font-title text-title-md text-light-on-surface tabular-nums">
                          {item.year}
                        </td>
                        <td className="px-gutter-md py-4 font-body text-body-md text-light-on-surface">{item.grade}</td>
                        <td className="px-gutter-md py-4 font-body text-body-md text-light-on-surface-variant">
                          {item.school}
                        </td>
                        <td className="px-gutter-md py-4 font-label text-label-lg text-light-primary tabular-nums">
                          {item.percentage}%
                        </td>
                        <td className="px-gutter-md py-4">
                          <span
                            role="status"
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm"
                          >
                            <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                              check_circle
                            </span>
                            <span>{item.status}</span>
                          </span>
                        </td>
                        <td className="px-gutter-md py-4">
                          <button
                            type="button"
                            onClick={() => handlePrintTranscript(item)}
                            className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-md hover:bg-light-primary hover:text-light-on-primary transition-colors duration-state-change cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                              picture_as_pdf
                            </span>
                            <span>طباعة الشهادة PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <DailyDiaryPanel
              mode="feed"
              entries={data.dailyDiaryEntries ?? []}
              studentName={student.name}
            />
          </>
        )}

        {activeTab === 'recorded' && (
          <section className="flex flex-col gap-gutter-md no-print">
            <div className="flex items-center justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-light-on-surface">الدروس المسجلة</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  مكتبة الحصص المسجلة للصف الثالث الثانوي — المسار العلمي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="px-gutter-md py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
              >
                العودة للرئيسية
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              {lessons.map((lesson) => (
                <article
                  key={lesson.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between text-light-on-surface-variant font-label text-label-sm">
                      <span>{lesson.subject}</span>
                      <span className="tabular-nums">{lesson.duration}</span>
                    </div>
                    <h3 className="font-title text-title-lg text-light-on-surface">{lesson.title}</h3>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {lesson.teacher} · {lesson.date}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleLesson(lesson.id)}
                    className={`inline-flex items-center justify-center gap-1.5 px-gutter-md py-2.5 rounded-lg font-label text-label-md transition-colors cursor-pointer ${
                      lesson.watched
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : 'bg-light-primary text-light-on-primary hover:bg-light-secondary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {lesson.watched ? 'check_circle' : 'play_arrow'}
                    </span>
                    <span>{lesson.watched ? 'تمت المشاهدة' : 'مشاهدة الدرس'}</span>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'assignments' && (
          <section className="flex flex-col gap-gutter-md no-print">
            <div className="flex items-center justify-between">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-light-on-surface">الواجبات والاختبارات</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  متابعة التكليفات الأسبوعية وتسليم الحلول ومواعيد الاختبارات الفصلية.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="px-gutter-md py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
              >
                العودة للرئيسية
              </button>
            </div>

            <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">المادة</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">العنوان</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الموعد</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الحالة</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {assignments.map((item) => (
                    <tr key={item.id} className="hover:bg-light-surface-container-low">
                      <td className="px-gutter-md py-4 font-title text-title-md">{item.subject}</td>
                      <td className="px-gutter-md py-4 font-body text-body-md">{item.title}</td>
                      <td className="px-gutter-md py-4 font-body text-body-md text-light-on-surface-variant">
                        {item.dueDate}
                      </td>
                      <td className="px-gutter-md py-4">
                        <span className="font-label text-label-md text-light-primary">
                          {item.status} {item.score ? `(${item.score})` : ''}
                        </span>
                      </td>
                      <td className="px-gutter-md py-4">
                        {item.status === 'قيد التسليم' ? (
                          <button
                            type="button"
                            onClick={() => setActiveAssignmentId(item.id)}
                            className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
                          >
                            تسليم الحل
                          </button>
                        ) : (
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {item.submittedAnswer ? 'تم الإرسال' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeAssignmentId && (
              <form
                onSubmit={handleSubmitAssignment}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
              >
                <h3 className="font-title text-title-md text-light-on-surface">إرسال إجابة الواجب</h3>
                <textarea
                  rows={3}
                  required
                  value={assignmentAnswer}
                  onChange={(e) => setAssignmentAnswer(e.target.value)}
                  placeholder="اكتب حل الواجب أو ملاحظاتك للمعلم..."
                  className="w-full p-gutter-md rounded-lg border border-light-outline-variant bg-light-surface font-body text-body-md focus:border-light-primary focus:outline-none"
                />
                <div className="flex items-center justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setActiveAssignmentId(null)}
                    className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-md cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
                  >
                    تأكيد التسليم
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {activeTab === 'current-result' && (() => {
          const certSummary = computeCertificateSummary(
            evaluation.subjects,
            selectedResultSemester,
            gradingRules.termPassThreshold
          );
          return (
            <section className="flex flex-col gap-gutter-md no-print">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    نتيجتي الحالية — العام الدراسي {student.academicYear}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    كشف الدرجات المحدث مباشرة من لجنة الكنترول في {student.schoolName}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <select
                    aria-label="اختيار الفصل الدراسي"
                    value={selectedResultSemester}
                    onChange={(e) => setSelectedResultSemester(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
                  >
                    <option value="all">
                      {isEn ? FULL_YEAR_OPTION_LABEL_EN : FULL_YEAR_OPTION_LABEL_AR}
                    </option>
                    <option value="الفصل الدراسي الأول">الفصل الدراسي الأول</option>
                    <option value="الفصل الدراسي الثاني">الفصل الدراسي الثاني</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setPrintCurrentOpen(true)}
                    disabled={!resultsPublished}
                    className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">print</span>
                    <span>طباعة / حفظ كملف PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="px-gutter-md py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md cursor-pointer whitespace-nowrap"
                  >
                    العودة للرئيسية
                  </button>
                </div>
              </div>

              {!resultsPublished ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center">
                  <p className="font-title text-title-lg text-light-on-surface">
                    النتائج قيد المراجعة الداخلية في الكنترول حالياً.
                  </p>
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg overflow-hidden shadow-sm">
                  <div className="p-gutter-lg bg-light-surface-container-low border-b border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-light-on-surface-variant">رقم الجلوس</span>
                      <strong className="font-title text-title-md text-light-primary tabular-nums">
                        {student.seatNumber}
                      </strong>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        {certSummary.isSingleSemester ? 'المجموع الفصلي والنسبة' : 'المجموع السنوي الكلي والنسبة'}
                      </span>
                      <strong className="font-title text-title-md text-light-secondary tabular-nums">
                        {certSummary.totalScore} / {certSummary.maxScore} ({certSummary.percentage}%)
                      </strong>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-light-on-surface-variant">التقدير العام</span>
                      <strong
                        className={`font-title text-title-md ${
                          certSummary.overallPassed ? 'text-light-secondary' : 'text-error'
                        }`}
                      >
                        {isEn ? certSummary.appreciationEn : certSummary.appreciationAr}
                      </strong>
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="font-label text-label-sm text-light-on-surface-variant">
                        الترتيب (1–{gradingRules.honorRollTopCount})
                      </span>
                      <strong className="font-title text-title-md text-light-primary">
                        {evaluation.rankLabel}
                      </strong>
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto">
                    {certSummary.isSingleSemester ? (
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">المادة الدراسية</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">درجة المحصلة النهائية (20)</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">درجة الاختبار (30)</th>
                            <th className="px-3 py-3 font-label text-label-sm text-light-primary whitespace-nowrap">المجموع الفصلي (50)</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">التقدير</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {evaluation.subjects.map((subj) => {
                            const cw = certSummary.isTerm1 ? subj.term1Coursework : subj.term2Coursework;
                            const ex = certSummary.isTerm1 ? subj.term1Exam : subj.term2Exam;
                            const tot = certSummary.isTerm1 ? subj.term1Total : subj.term2Total;
                            const passed = certSummary.isTerm1 ? subj.term1Passed : subj.term2Passed;
                            return (
                              <tr
                                key={subj.id}
                                className={passed ? 'hover:bg-light-surface-container-low' : 'bg-error-container/25'}
                              >
                                <td className="px-3 py-3.5 font-title text-title-md whitespace-nowrap">{subj.name}</td>
                                <td className="px-3 py-3.5 font-body text-body-md tabular-nums">{cw}</td>
                                <td className="px-3 py-3.5 font-body text-body-md tabular-nums">{ex}</td>
                                <td
                                  className={`px-3 py-3.5 font-label text-label-lg tabular-nums ${
                                    passed ? 'text-light-primary' : 'text-error font-bold'
                                  }`}
                                >
                                  {tot}
                                </td>
                                <td
                                  className={`px-3 py-3.5 font-label text-label-sm whitespace-nowrap ${
                                    passed ? 'text-light-secondary' : 'text-error font-bold'
                                  }`}
                                >
                                  {isEn
                                    ? getSubjectRatingEn(tot, 50, passed)
                                    : getSubjectRatingAr(tot, 50, passed)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    ) : (
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">المادة الدراسية</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">درجة الفصل الأول (50)</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">محصلة الفصل الثاني (20)</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">اختبار الفصل الثاني (30)</th>
                            <th className="px-3 py-3 font-label text-label-sm text-light-primary whitespace-nowrap">مجموع الفصل الثاني (50)</th>
                            <th className="px-3 py-3 font-label text-label-sm text-light-primary whitespace-nowrap">المجموع النهائي للعام (100)</th>
                            <th className="px-3 py-3 font-label text-label-sm whitespace-nowrap">التقدير السنوي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {evaluation.subjects.map((subj) => (
                            <tr
                              key={subj.id}
                              className={subj.passed ? 'hover:bg-light-surface-container-low' : 'bg-error-container/25'}
                            >
                              <td className="px-3 py-3.5 font-title text-title-md whitespace-nowrap">{subj.name}</td>
                              <td
                                className={`px-3 py-3.5 font-body text-body-md tabular-nums ${
                                  subj.term1Passed ? '' : 'text-error font-bold'
                                }`}
                              >
                                {subj.term1Total}
                              </td>
                              <td className="px-3 py-3.5 font-body text-body-md tabular-nums">{subj.term2Coursework}</td>
                              <td className="px-3 py-3.5 font-body text-body-md tabular-nums">{subj.term2Exam}</td>
                              <td
                                className={`px-3 py-3.5 font-label text-label-md tabular-nums ${
                                  subj.term2Passed ? 'text-light-primary' : 'text-error font-bold'
                                }`}
                              >
                                {subj.term2Total}
                              </td>
                              <td className="px-3 py-3.5 font-label text-label-lg tabular-nums font-bold">
                                {subj.yearTotal}
                              </td>
                              <td
                                className={`px-3 py-3.5 font-label text-label-sm whitespace-nowrap ${
                                  subj.passed ? 'text-light-secondary' : 'text-error font-bold'
                                }`}
                              >
                                {isEn
                                  ? getSubjectRatingEn(subj.yearTotal, 100, subj.passed)
                                  : getSubjectRatingAr(subj.yearTotal, 100, subj.passed)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <footer className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={`font-label text-label-md font-bold ${
                        certSummary.overallPassed ? 'text-emerald-700' : 'text-error'
                      }`}
                    >
                      {certSummary.isSingleSemester
                        ? `حالة الفصل: ${certSummary.overallPassed ? 'ناجح' : 'راسب'}`
                        : `حالة النتيجة: ${isEn ? certSummary.annualStatusEn : certSummary.annualStatusAr}`}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      المجموع: {certSummary.totalScore} / {certSummary.maxScore} · النسبة: {certSummary.percentage}%
                    </span>
                  </footer>
                </div>
              )}
            </section>
          );
        })()}

        {activeTab === 'finance' && (
          <section className="flex flex-col gap-gutter-lg no-print">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  الرسوم الدراسية والأقساط — {student.grade}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  متابعة حالة السداد والأقساط المجدولة وإرسال إشعارات التحويل البنكي لإدارة {student.schoolName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="px-gutter-md py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md cursor-pointer whitespace-nowrap"
              >
                العودة للرئيسية
              </button>
            </div>

            {!data.financeSummary ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                لم يتم إدراج هيكل رسوم مالي لهذا الصف الدراسي بعد من قبل إدارة المدرسة.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">إجمالي الرسوم السنوية</span>
                    <strong className="font-headline text-headline-sm text-light-on-surface tabular-nums">
                      {formatMoney(data.financeSummary.totalFeeSar)}
                    </strong>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {isEn ? 'Academic Year' : 'العام الدراسي'}: {data.financeSummary.academicYear}
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {isEn ? 'Confirmed Payments' : 'المبالغ المؤكدة (المدفوع)'}
                    </span>
                    <strong className="font-headline text-headline-sm text-light-secondary tabular-nums">
                      {formatMoney(data.financeSummary.paidSar)}
                    </strong>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {isEn ? 'Approved by accounts' : 'معتمد من الحسابات'}
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {isEn ? 'Pending Review' : 'حوالات قيد المراجعة'}
                    </span>
                    <strong className="font-headline text-headline-sm text-light-primary tabular-nums">
                      {formatMoney(data.financeSummary.pendingReviewSar)}
                    </strong>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {isEn ? 'Awaiting approval' : 'بانتظار اعتماد المدرسة'}
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      {isEn ? 'Remaining Balance' : 'الرصيد المتبقي للسداد'}
                    </span>
                    <strong
                      className={`font-headline text-headline-sm tabular-nums ${
                        data.financeSummary.remainingSar > 0 ? 'text-error' : 'text-light-secondary'
                      }`}
                    >
                      {formatMoney(data.financeSummary.remainingSar)}
                    </strong>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {data.financeSummary.remainingSar === 0 ? 'مكتمل السداد بالكامل' : 'مستحق على الطالب'}
                    </span>
                  </article>
                </div>

                {/* Installments Breakdown */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                  <h3 className="font-title text-title-lg text-light-on-surface">جدول الأقساط الدراسية وحالة السداد</h3>
                  {data.financeSummary.installments.length === 0 ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      لا توجد أقساط مجدولة مضافة لهذا الصف حتى الآن.
                    </p>
                  ) : (
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th className="px-gutter-md py-3 font-label text-label-sm">القسط</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">تاريخ الاستحقاق</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">قيمة القسط</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">المسدد منه</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">الحالة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {data.financeSummary.installments.map((inst) => (
                            <tr key={inst.id} className="hover:bg-light-surface-container-low">
                              <td className="px-gutter-md py-3 font-title text-title-md">{inst.title}</td>
                              <td className="px-gutter-md py-3 font-body text-body-sm tabular-nums text-light-on-surface-variant">
                                {inst.dueDate}
                              </td>
                              <td className="px-gutter-md py-3 font-label text-label-md tabular-nums">
                                {formatMoney(inst.amountSar)}
                              </td>
                              <td className="px-gutter-md py-3 font-label text-label-md text-light-secondary tabular-nums">
                                {formatMoney(inst.paidTowardsSar)}
                              </td>
                              <td className="px-gutter-md py-3 font-label text-label-sm">
                                <span
                                  className={`inline-block px-2.5 py-1 rounded-md ${
                                    inst.status === 'مدفوع'
                                      ? 'bg-success-container text-on-success-container'
                                      : inst.status === 'مدفوع جزئياً'
                                        ? 'bg-light-primary-container text-light-on-primary-container'
                                        : 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant'
                                  }`}
                                >
                                  {inst.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* School Payment Methods & Submit Notice Form */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
                  <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                    <h3 className="font-title text-title-lg text-light-primary border-b border-light-outline-variant pb-2">
                      حسابات وطرق السداد المعتمدة للمدرسة
                    </h3>
                    {(!data.schoolPaymentMethods || data.schoolPaymentMethods.length === 0) ? (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        يتم السداد مباشرة عبر مقر الإدارة المالية في {student.schoolName}.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {data.schoolPaymentMethods.map((pm) => (
                          <div
                            key={pm.id}
                            className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="font-title text-title-md text-light-on-surface">{pm.title}</strong>
                              <span className="font-label text-label-sm text-light-primary">{pm.type}</span>
                            </div>
                            <div dir="ltr" className="font-label text-label-md text-light-on-surface text-right tabular-nums">
                              {pm.accountNumber}
                            </div>
                            <div className="font-body text-body-sm text-light-on-surface-variant">
                              المستفيد: {pm.beneficiaryName}
                            </div>
                            {pm.instructions && (
                              <p className="font-body text-body-sm text-light-on-surface-variant">
                                {pm.instructions}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <form
                    onSubmit={(e) => void handleSubmitTuitionPayment(e)}
                    className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <h3 className="font-title text-title-lg text-light-secondary border-b border-light-outline-variant pb-2">
                      إرسال إشعار تحويل أو سداد رسوم
                    </h3>
                    {paySuccessMsg && (
                      <div
                        role="status"
                        className="p-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm"
                      >
                        {paySuccessMsg}
                      </div>
                    )}
                    {payErrorMsg && (
                      <div
                        role="alert"
                        className="p-3 rounded-lg bg-error-container text-on-error-container font-label text-label-sm"
                      >
                        {payErrorMsg}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">
                          {isEn ? `Amount Paid (${currencySymbol}) *` : `المبلغ المدفوع (${currencySymbol}) *`}
                        </span>
                        <input
                          type="number"
                          min={1}
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          placeholder="مثال: 3000"
                          className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">طريقة الدفع المستخدمة *</span>
                        <select
                          value={payMethodTitle || data.schoolPaymentMethods?.[0]?.title || 'تحويل بنكي مباشر'}
                          onChange={(e) => setPayMethodTitle(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                        >
                          {data.schoolPaymentMethods && data.schoolPaymentMethods.length > 0 ? (
                            data.schoolPaymentMethods.map((pm) => (
                              <option key={pm.id} value={pm.title}>
                                {pm.title}
                              </option>
                            ))
                          ) : (
                            <option value="تحويل بنكي مباشر">تحويل بنكي مباشر</option>
                          )}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">القسط المخصص (اختياري)</span>
                        <select
                          value={payInstallmentTitle}
                          onChange={(e) => setPayInstallmentTitle(e.target.value)}
                          className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                        >
                          <option value="">دفعة عامة تحت الحساب</option>
                          {data.financeSummary.installments.map((inst) => (
                            <option key={inst.id} value={inst.title}>
                              {inst.title} ({formatMoney(inst.amountSar)})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">رقم الحوالة / الإيصال المرجعي *</span>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={payReference}
                          onChange={(e) => setPayReference(e.target.value)}
                          placeholder="TRX-908812"
                          className="px-3 py-2 rounded-lg border border-light-outline-variant text-right tabular-nums"
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm">ملاحظة إضافية للإدارة المالية</span>
                      <input
                        type="text"
                        value={payNote}
                        onChange={(e) => setPayNote(e.target.value)}
                        placeholder="اسم المحول أو تاريخ التحويل البنكي..."
                        className="px-3 py-2 rounded-lg border border-light-outline-variant"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={paySubmitting}
                      className="self-start px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {paySubmitting ? 'جاري الإرسال...' : 'إرسال إشعار السداد للمراجعة'}
                    </button>
                  </form>
                </div>

                {/* Student Payments History */}
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                  <h3 className="font-title text-title-lg text-light-on-surface">
                    سجل الدفعات والحوالات ({data.financeSummary.payments.length})
                  </h3>
                  {data.financeSummary.payments.length === 0 ? (
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      لا توجد دفعات مسجلة حتى الآن.
                    </p>
                  ) : (
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-right border-collapse">
                        <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                          <tr>
                            <th className="px-gutter-md py-3 font-label text-label-sm">التاريخ</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">المبلغ</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">طريقة الدفع</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">المرجع</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">الحالة</th>
                            <th className="px-gutter-md py-3 font-label text-label-sm">السند الرسمي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                          {data.financeSummary.payments.map((p) => {
                            const vNo = p.voucherNumber || p.paymentReference;
                            const rem =
                              typeof p.balanceAfterSar === 'number'
                                ? p.balanceAfterSar
                                : data.financeSummary?.remainingSar ?? 0;
                            const waHref = buildVoucherWhatsAppHref({
                              guardianPhone: student.guardian?.phone || p.guardianPhone || '',
                              schoolName: student.schoolName,
                              voucherNumber: vNo,
                              studentName: p.studentName,
                              grade: p.grade,
                              academicYear: p.academicYear,
                              amountYer: p.amountSar,
                              remainingYer: rem,
                              paymentMethodTitle: p.paymentMethodTitle,
                              paidAt: p.paidAt,
                              paidTime: p.paidTime,
                            });
                            return (
                              <tr key={p.id}>
                                <td className="px-gutter-md py-3 font-body text-body-sm tabular-nums">{p.paidAt}</td>
                                <td className="px-gutter-md py-3 font-label text-label-md tabular-nums">
                                  {formatMoney(p.amountSar)}
                                </td>
                                <td className="px-gutter-md py-3 font-body text-body-sm">
                                  {p.paymentMethodTitle}
                                  {p.installmentTitle ? ` — ${p.installmentTitle}` : ''}
                                </td>
                                <td dir="ltr" className="px-gutter-md py-3 font-body text-body-sm text-right tabular-nums">
                                  #{vNo}
                                </td>
                                <td className="px-gutter-md py-3 font-label text-label-sm">
                                  <span
                                    className={`inline-block px-2.5 py-1 rounded-md ${
                                      p.status === 'confirmed'
                                        ? 'bg-success-container text-on-success-container'
                                        : p.status === 'pending_review'
                                          ? 'bg-light-primary-container text-light-on-primary-container'
                                          : 'bg-error-container text-on-error-container'
                                    }`}
                                  >
                                    {p.status === 'confirmed'
                                      ? 'معتمد'
                                      : p.status === 'pending_review'
                                        ? 'قيد المراجعة'
                                        : 'مرفوض'}
                                  </span>
                                </td>
                                <td className="px-gutter-md py-3 whitespace-nowrap">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setActiveVoucherPayment(p)}
                                      className="px-2.5 py-1 rounded border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-white cursor-pointer"
                                    >
                                      طباعة السند / حفظ PDF
                                    </button>
                                    {waHref && waHref !== '#' && (
                                      <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-2.5 py-1 rounded bg-[#16A34A] hover:bg-[#15803D] text-white font-label text-label-sm"
                                      >
                                        إرسال السند عبر واتساب
                                      </a>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <PaymentVoucherModal
                  payment={activeVoucherPayment}
                  schoolName={student.schoolName}
                  schoolLogoUrl={data.schoolLogoUrl}
                  remainingBalanceYer={data.financeSummary.remainingSar}
                  guardianPhone={student.guardian?.phone || activeVoucherPayment?.guardianPhone}
                  onClose={() => setActiveVoucherPayment(null)}
                />
              </>
            )}
          </section>
        )}
        {activeTab === 'timetable' && (
          <WeeklyTimetableManager
            token={token}
            mode="view"
            studentGrade={student.grade}
            studentSection={student.classSection}
            virtualClasses={data.virtualClasses}
            onJoinVirtualClass={(vcId) => {
              const target = data.virtualClasses.find((v) => v.id === vcId);
              if (target) {
                setActiveTab('home');
                window.setTimeout(() => {
                  document
                    .getElementById('live-classroom-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }
            }}
            onAuthError={onAuthError}
          />
        )}

        {activeTab === 'assignments' && (
          <HomeworkQuizManager
            token={token}
            mode="student"
            onAuthError={onAuthError}
          />
        )}

        {activeTab === 'id-card' && (
          <section className="flex flex-col items-center gap-4 py-2">
            <SingleStudentIdCard
              student={student}
              schoolName={student.schoolName}
              academicYear="2025 - 2026"
            />
          </section>
        )}
      </DashboardShell>

      <PrintCertificateModal
        isOpen={Boolean(selectedTranscript)}
        onClose={() => setSelectedTranscript(null)}
        transcript={selectedTranscript}
      />

      <PrintCertificateModal
        isOpen={printCurrentOpen}
        onClose={() => setPrintCurrentOpen(false)}
        student={student}
        evaluation={evaluation}
        termPassThreshold={gradingRules.termPassThreshold}
        selectedSemester={selectedResultSemester}
      />
    </>
  );
};

const SlidesElapsedClock: React.FC<{ formatDuration: (sec: number) => string }> = ({
  formatDuration,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(24 * 60 + 15);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <span className="inline-flex items-center gap-1 font-body text-body-sm tabular-nums">
      <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
        schedule
      </span>
      <span>{formatDuration(elapsedSeconds)}</span>
    </span>
  );
};

