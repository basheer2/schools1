import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  AssignmentItem,
  AttendanceLogEntry,
  AuthSession,
  ClassRoomSection,
  ParentNotification,
  School,
  SchoolPaymentMethodConfig,
  SchoolSettings,
  StudentEvaluation,
  StudentFeePayment,
  StudentFinanceSummary,
  StudentRecord,
  VirtualClassSession,
} from '../types';
import { BiometricEnrollCard } from './BiometricEnrollCard';
import { BrandLogo } from './BrandLogo';
import { PrintCertificateModal } from './PrintCertificateModal';
import { DashboardShell, type DashboardNavCategory, type DashboardQuickAction } from './DashboardShell';
import { WeeklyTimetableManager } from './WeeklyTimetableManager';
import { HomeworkQuizManager } from './HomeworkQuizManager';
import { SingleStudentIdCard } from './StudentIdCard';
import { useLocale } from '../contexts/LocaleContext';
import { DailyDiaryPanel } from './DailyDiaryPanel';
import { PaymentVoucherModal } from './PaymentVoucherModal';
import { buildVoucherWhatsAppHref } from '../utils/operationsUtils';
import type { DailyDiaryEntry } from '../types';

interface ParentDashboardProps {
  token: string;
  session: AuthSession;
  onSessionUpdate?: (updated: AuthSession) => void;
  onAuthError: (status: number, message: string) => void;
  onLogout: () => void;
}

interface ChildBundle {
  student: StudentRecord;
  evaluation: StudentEvaluation;
  attendanceLogs: AttendanceLogEntry[];
  dailyDiaryEntries?: DailyDiaryEntry[];
  classSection: ClassRoomSection | null;
  virtualClasses?: VirtualClassSession[];
  financeSummary?: StudentFinanceSummary;
}

interface ParentDashboardData {
  parent: {
    name: string;
    email: string;
    phone?: string;
    schoolName: string;
  };
  school: School;
  schoolSettings: SchoolSettings;
  schoolLogoUrl?: string;
  gradingRules: {
    maxCourseworkPerTerm: number;
    maxExamPerTerm: number;
    termPassThreshold: number;
    honorRollTopCount: number;
    allowCertificatePrinting: boolean;
  };
  resultsPublished: boolean;
  children: ChildBundle[];
  notices: ParentNotification[];
  assignments: AssignmentItem[];
  teachers: { id: string; name: string; subject: string; classes: string; status: string }[];
  schoolPaymentMethods?: SchoolPaymentMethodConfig[];
  biometricPolicyAllowed?: boolean;
  biometricRegistered?: boolean;
}

type ParentTab = 'results' | 'attendance' | 'schedule' | 'homework' | 'finance' | 'notices' | 'id-card';

export const ParentDashboard: React.FC<ParentDashboardProps> = ({
  token,
  session,
  onSessionUpdate,
  onAuthError,
  onLogout,
}) => {
  const { formatMoney, currencySymbol, isEn } = useLocale();
  const [data, setData] = useState<ParentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSeat, setSelectedSeat] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ParentTab>('results');
  const [printOpen, setPrintOpen] = useState(false);
  const [activeVoucherPayment, setActiveVoucherPayment] = useState<StudentFeePayment | null>(null);

  // Parent Inquiry / Absence Excuse form
  const [inquiryCategory, setInquiryCategory] = useState<'عذر غياب' | 'أكاديمي' | 'سلوك' | 'إداري'>('عذر غياب');
  const [inquiryTitle, setInquiryTitle] = useState('');
  const [inquiryBody, setInquiryBody] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Tuition payment submission state
  const [payAmount, setPayAmount] = useState('');
  const [payMethodTitle, setPayMethodTitle] = useState('');
  const [payInstallmentTitle, setPayInstallmentTitle] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [paySuccessMsg, setPaySuccessMsg] = useState('');
  const [payErrorMsg, setPayErrorMsg] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<ParentDashboardData>('/api/parent/dashboard', {}, token);
      setData(res);
      if (res.children[0]) {
        setSelectedSeat((prev) =>
          res.children.some((c) => c.student.seatNumber === prev)
            ? prev
            : res.children[0].student.seatNumber
        );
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

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري التحقق من حساب ولي الأمر وتحميل ملفات الأبناء...
      </div>
    );
  }

  const activeChild =
    data.children.find((c) => c.student.seatNumber === selectedSeat) || data.children[0] || null;

  const childNotices = activeChild
    ? (data.notices || []).filter((n) => n.seatNumber === activeChild.student.seatNumber)
    : [];

  const handleMarkNoticeRead = async (noticeId: string) => {
    try {
      await apiFetch<{ ok: boolean }>(`/api/parent/notices/${noticeId}/read`, { method: 'PATCH' }, token);
      await loadDashboard();
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    }
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    setErrorMsg('');
    setFeedbackMsg('');
    try {
      await apiFetch<{ notice: ParentNotification }>(
        '/api/parent/inquiries',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: activeChild.student.seatNumber,
            category: inquiryCategory,
            title: inquiryTitle,
            body: inquiryBody,
          }),
        },
        token
      );
      setInquiryTitle('');
      setInquiryBody('');
      setFeedbackMsg('تم إرسال رسالتك بنجاح إلى إدارة المدرسة والمعلمين المختصين.');
      await loadDashboard();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorMsg(err.message);
      }
    }
  };

  const handleSubmitChildPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    setPayErrorMsg('');
    setPaySuccessMsg('');
    const methodChoice =
      payMethodTitle ||
      data.schoolPaymentMethods?.[0]?.title ||
      'تحويل بنكي مباشر';
    const numericAmount = Math.round(Number(payAmount) || 0);
    if (numericAmount <= 0 || !payReference.trim()) {
      setPayErrorMsg('يرجى إدخال المبلغ ورقم الحوالة المرجعي.');
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await apiFetch<{
        payment: StudentFeePayment;
        financeSummary: StudentFinanceSummary;
      }>(
        '/api/parent/finance/submit-payment',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: activeChild.student.seatNumber,
            amountSar: numericAmount,
            paymentMethodTitle: methodChoice,
            installmentTitle: payInstallmentTitle.trim() || undefined,
            paymentReference: payReference.trim(),
            receiptNote: payNote.trim() || undefined,
          }),
        },
        token
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              children: prev.children.map((c) =>
                c.student.seatNumber === activeChild.student.seatNumber
                  ? { ...c, financeSummary: res.financeSummary }
                  : c
              ),
            }
          : prev
      );
      setPayAmount('');
      setPayReference('');
      setPayNote('');
      setPaySuccessMsg(
        isEn
          ? `Payment notice of ${formatMoney(res.payment.amountSar)} submitted for ${activeChild.student.name}.`
          : `تم رفع إشعار السداد بمبلغ ${formatMoney(res.payment.amountSar)} للطالب ${activeChild.student.name} بانتظار الاعتماد المالي.`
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

  const unreadNoticesCount = data.notices.filter((n) => !n.read).length;

  const parentCategories: DashboardNavCategory[] = [
    {
      id: 'p-today',
      title: 'اليوم الدراسي والجدول',
      titleEn: 'Today & Schedule',
      items: [
        {
          id: 'schedule',
          label: 'جدول الحصص والفصول المباشرة',
          labelEn: 'Schedule & Live Classes',
          icon: 'calendar_month',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'p-hw',
      title: 'الواجبات والاختبارات',
      titleEn: 'Homework & Quizzes',
      items: [
        {
          id: 'homework',
          label: 'واجبات واختبارات الابن',
          labelEn: 'Homework & Quizzes',
          icon: 'assignment',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'p-grades',
      title: 'الدرجات والشهادات والأرشيف',
      titleEn: 'Grades & Certificates',
      items: [
        {
          id: 'results',
          label: 'الدرجات والشهادة المعتمدة',
          labelEn: 'Grades & A4 Certificate',
          icon: 'grading',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'p-finance',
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
      id: 'p-profile',
      title: 'الحضور والتنبيهات والهوية',
      titleEn: 'Attendance & Profile',
      items: [
        {
          id: 'attendance',
          label: 'الحضور والسلوك والمواظبة',
          labelEn: 'Attendance & Behavior',
          icon: 'event_available',
        },
        {
          id: 'notices',
          label: 'التنبيهات والتواصل والأعذار',
          labelEn: 'Notices & Inquiries',
          icon: 'notifications',
          badge: unreadNoticesCount,
        },
        {
          id: 'id-card',
          label: 'بطاقة الطالب الرقمية (QR)',
          labelEn: 'Digital Student ID',
          icon: 'badge',
        },
      ],
    },
  ];

  const parentQuickActions: DashboardQuickAction[] = [
    ...(data.resultsPublished && data.gradingRules.allowCertificatePrinting && activeChild
      ? [
          {
            id: 'p-qa-print',
            label: 'طباعة شهادة الطالب PDF',
            labelEn: 'Print Certificate PDF',
            icon: 'print',
            variant: 'primary' as const,
            onClick: () => setPrintOpen(true),
          },
        ]
      : []),
    {
      id: 'p-qa-pay',
      label: 'سداد الرسوم ورفع الإيصال',
      labelEn: 'Submit Tuition Payment',
      icon: 'payments',
      onClick: () => setActiveTab('finance'),
    },
    {
      id: 'p-qa-id',
      label: 'عرض بطاقة الطالب (QR)',
      labelEn: 'View Digital Student ID',
      icon: 'qr_code_2',
      onClick: () => setActiveTab('id-card'),
    },
  ];

  return (
    <>
      <DashboardShell
        brandTitle={data.school.name}
        brandSubtitle="بوابة ولي الأمر"
        roleBadge="ولي أمر"
        roleBadgeEn="Parent"
        contextTitle={`${data.school.name} · ${data.parent.name}`}
        activeId={activeTab}
        onSelect={(id) => setActiveTab(id as ParentTab)}
        categories={parentCategories}
        quickActions={parentQuickActions}
        notifications={data.notices
          .filter((n) => !n.read)
          .slice(0, 5)
          .map((n) => ({
            id: n.id,
            title: n.title,
            subtitle: n.body,
            onClick: () => setActiveTab('notices'),
          }))}
        mobilePrimaryIds={['schedule', 'homework', 'results', 'finance']}
        footerMetaLabel="الفصل الدراسي النشط"
        footerMetaValue={data.schoolSettings.activeSemester}
        onLogout={onLogout}
        showCurrency
      >
        {/* School Announcement for Parents */}
        {data.schoolSettings.schoolAnnouncement && (
          <div
            role="status"
            className="px-gutter-md py-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container border border-light-outline-variant flex items-center gap-2 font-body text-body-md"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">campaign</span>
            <span>{data.schoolSettings.schoolAnnouncement}</span>
          </div>
        )}

        <BiometricEnrollCard
          token={token}
          session={session}
          policyAllowed={Boolean(data.biometricPolicyAllowed)}
          serverRegistered={data.biometricRegistered}
          onEnrolled={(updated) => {
            onSessionUpdate?.(updated);
            void loadDashboard();
          }}
        />

        {/* Linked Children Switcher */}
        {data.children.length === 0 ? (
          <div className="p-gutter-xl rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-center">
            <p className="font-title text-title-lg text-light-on-surface">
              لا يوجد طلاب مرتبطون بهذا الحساب حالياً.
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              يرجى مراجعة إدارة {data.school.name} لربط أرقام جلوس الأبناء بحساب ولي الأمر.
            </p>
          </div>
        ) : (
          <>
            <section aria-label="اختيار الطالب" className="flex flex-wrap items-center gap-gutter-sm">
              <span className="font-label text-label-md text-light-on-surface-variant">الأبناء المسجلون:</span>
              <div className="flex flex-wrap items-center gap-2 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                {data.children.map((bundle) => {
                  const active = activeChild?.student.seatNumber === bundle.student.seatNumber;
                  return (
                    <button
                      key={bundle.student.seatNumber}
                      type="button"
                      onClick={() => setSelectedSeat(bundle.student.seatNumber)}
                      className={`px-gutter-md py-2 rounded-md font-label text-label-md transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-light-primary text-light-on-primary shadow-xs'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {bundle.student.name} ({bundle.student.grade})
                    </button>
                  );
                })}
              </div>
            </section>

            {activeChild && (
              <>
                {/* Child Academic & Conduct Overview Strip */}
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">المجموع الكلي والنسبة</span>
                    <span className="font-headline text-headline-md text-light-primary tabular-nums">
                      {activeChild.evaluation.totalScore} / {activeChild.evaluation.maxScore}
                    </span>
                    <span className="font-body text-body-sm text-light-secondary tabular-nums">
                      {activeChild.evaluation.percentage}% · التقدير: {activeChild.evaluation.appreciation}
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">الترتيب على الصف</span>
                    <span className="font-headline text-headline-md text-light-secondary">
                      {activeChild.evaluation.topRank
                        ? `المركز ${activeChild.evaluation.topRank}`
                        : activeChild.evaluation.overallPassed
                          ? 'ناجح منتظم'
                          : 'متعثر دراسياً'}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      {activeChild.evaluation.rankLabel}
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">نسبة الحضور والغياب</span>
                    <span className="font-headline text-headline-md text-light-primary tabular-nums">
                      {activeChild.student.attendanceRate}%
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      الحد الأقصى المسموح للغياب: {data.schoolSettings.maxAbsencePercent}%
                    </span>
                  </article>

                  <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant">السلوك والمواظبة</span>
                    <span className="font-headline text-headline-md text-light-secondary tabular-nums">
                      {activeChild.student.behaviorScore} / 100
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      شعبة ({activeChild.student.classSection}) · الجلوس: {activeChild.student.seatNumber}
                    </span>
                  </article>
                </section>

                {/* Alert if Child Has Failed Subject */}
                {activeChild.evaluation.hasFailedSubject && (
                  <div
                    role="alert"
                    className="p-gutter-md rounded-lg bg-error-container text-on-error-container border border-error flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">warning</span>
                    <span className="font-label text-label-md">
                      تنبيه هام لولي الأمر: الطالب لديه {activeChild.evaluation.failedSubjectsCount} مادة بمجموع أقل من {data.gradingRules.termPassThreshold} درجة في أحد الفصلين؛ يرجى متابعة الخطة العلاجية مع المعلم.
                    </span>
                  </div>
                )}

                {/* Quick Action Print Bar */}
                {data.resultsPublished && data.gradingRules.allowCertificatePrinting && (
                  <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => setPrintOpen(true)}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 min-h-[44px] rounded-xl bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">print</span>
                      <span>طباعة شهادة الطالب PDF</span>
                    </button>
                  </div>
                )}

                {/* RESULTS TAB */}
                {activeTab === 'results' && (
                  <section className="flex flex-col gap-gutter-md">
                    {!data.resultsPublished ? (
                      <div className="p-gutter-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant text-center font-body text-body-md text-light-on-surface-variant">
                        نتائج الفصل قيد المراجعة والاعتماد حالياً من قبل إدارة المدرسة.
                      </div>
                    ) : (
                      <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                        <table className="w-full text-right border-collapse">
                          <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                            <tr>
                              <th className="px-3 py-3 font-label text-label-sm">المادة الدراسية</th>
                              <th className="px-2 py-3 font-label text-label-sm">محصلة ف1</th>
                              <th className="px-2 py-3 font-label text-label-sm">اختبار ف1</th>
                              <th className="px-2 py-3 font-label text-label-sm text-light-primary">مجموع ف1</th>
                              <th className="px-2 py-3 font-label text-label-sm">محصلة ف2</th>
                              <th className="px-2 py-3 font-label text-label-sm">اختبار ف2</th>
                              <th className="px-2 py-3 font-label text-label-sm text-light-primary">مجموع ف2</th>
                              <th className="px-3 py-3 font-label text-label-sm">المجموع الكلي</th>
                              <th className="px-3 py-3 font-label text-label-sm">الحالة</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-light-outline-variant">
                            {activeChild.evaluation.subjects.map((subj) => (
                              <tr key={subj.id} className={subj.passed ? '' : 'bg-error-container/20'}>
                                <td className="px-3 py-3 font-title text-title-md">{subj.name}</td>
                                <td className="px-2 py-3 tabular-nums">{subj.term1Coursework}</td>
                                <td className="px-2 py-3 tabular-nums">{subj.term1Exam}</td>
                                <td className={`px-2 py-3 font-label tabular-nums ${subj.term1Passed ? 'text-light-primary' : 'text-error font-bold'}`}>
                                  {subj.term1Total}
                                </td>
                                <td className="px-2 py-3 tabular-nums">{subj.term2Coursework}</td>
                                <td className="px-2 py-3 tabular-nums">{subj.term2Exam}</td>
                                <td className={`px-2 py-3 font-label tabular-nums ${subj.term2Passed ? 'text-light-primary' : 'text-error font-bold'}`}>
                                  {subj.term2Total}
                                </td>
                                <td className="px-3 py-3 font-label text-light-on-surface tabular-nums">
                                  {subj.yearTotal} / {(data.gradingRules.maxCourseworkPerTerm + data.gradingRules.maxExamPerTerm) * 2}
                                </td>
                                <td className="px-3 py-3 font-label text-label-sm">
                                  <span className={subj.passed ? 'text-light-secondary' : 'text-error'}>
                                    {subj.passed ? 'ناجح' : `راسب (${subj.failReason})`}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Student & Guardian Registered Data Summary */}
                    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                      <div>
                        <h3 className="font-title text-title-md text-light-primary mb-2">بيانات الطالب المسجلة</h3>
                        <div className="space-y-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          <div>الاسم: {activeChild.student.name}</div>
                          <div>الهوية الوطنية: {activeChild.student.nationalId} · الرقم الأكاديمي: {activeChild.student.academicId}</div>
                          <div>الصف: {activeChild.student.grade} — شعبة ({activeChild.student.classSection})</div>
                          <div>الملاحظات الصحية: {activeChild.student.medicalNotes || 'لا توجد'}</div>
                        </div>
                      </div>
                      <div>
                        <h3 className="font-title text-title-md text-light-secondary mb-2">بيانات ولي الأمر المعتمدة</h3>
                        <div className="space-y-1 font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          <div>الاسم: {activeChild.student.guardian.name} ({activeChild.student.guardian.relation})</div>
                          <div>الجوال الأساسي: {activeChild.student.guardian.phone} · الطوارئ: {activeChild.student.guardian.altPhone || 'غير مسجل'}</div>
                          <div>العنوان: {activeChild.student.guardian.address}</div>
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* ATTENDANCE & BEHAVIOR TAB */}
                {activeTab === 'attendance' && (
                  <div className="flex flex-col gap-gutter-lg">
                    <DailyDiaryPanel
                      mode="feed"
                      entries={activeChild.dailyDiaryEntries ?? []}
                      studentName={activeChild.student.name}
                    />
                    <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      سجل الحضور اليومي والمواظبة للطالب ({activeChild.student.name})
                    </h2>
                    {activeChild.attendanceLogs.length === 0 ? (
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        لا توجد ملاحظات غياب أو تأخر مسجلة؛ الطالب منتظم بنسبة {activeChild.student.attendanceRate}%.
                      </p>
                    ) : (
                      <div className="divide-y divide-light-outline-variant">
                        {activeChild.attendanceLogs.map((log) => (
                          <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="font-title text-title-md text-light-on-surface">
                                {log.status} — {log.note}
                              </div>
                              <div className="font-body text-body-sm text-light-on-surface-variant">
                                تم الرصد بواسطة: {log.recordedBy}
                                {log.arrivalTime ? ` · الساعة ${log.arrivalTime}` : ''}
                              </div>
                            </div>
                            <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                              {log.date}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    </section>
                  </div>
                )}

                {/* CLASSROOM, ASSIGNMENTS & TEACHERS TAB */}
                {activeTab === 'schedule' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                    <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        معلومات الشعبة الدراسية والواجبات
                      </h2>
                      {activeChild.classSection && (
                        <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm space-y-1">
                          <div className="font-title text-title-md text-light-primary">
                            {activeChild.classSection.grade} — شعبة ({activeChild.classSection.sectionName})
                          </div>
                          <div>رائد الفصل: {activeChild.classSection.homeroomTeacher}</div>
                          <div className="tabular-nums">
                            رمز القاعة: {activeChild.classSection.roomCode} · الحصص اليومية: {activeChild.classSection.dailyPeriods}
                          </div>
                        </div>
                      )}
                      <div className="divide-y divide-light-outline-variant pt-2">
                        {data.assignments.map((asg) => (
                          <div key={asg.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-title text-title-md">{asg.title}</div>
                              <div className="font-body text-body-sm text-light-on-surface-variant">
                                {asg.subject} · {asg.dueDate}
                              </div>
                            </div>
                            <span className="font-label text-label-sm text-light-primary tabular-nums">
                              {asg.score || asg.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">الهيئة التعليمية للصف</h2>
                      <div className="divide-y divide-light-outline-variant">
                        {data.teachers.map((t) => (
                          <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <div className="font-title text-title-md">{t.name}</div>
                              <div className="font-body text-body-sm text-light-on-surface-variant">
                                {t.subject} · {t.classes}
                              </div>
                            </div>
                            <span className="font-body text-body-sm text-light-secondary">{t.status}</span>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="lg:col-span-12 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        جدول الدراسة عن بُعد وحضور الحصص الافتراضية (LiveKit)
                      </h2>
                      {!activeChild.virtualClasses || activeChild.virtualClasses.length === 0 ? (
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                          لا توجد حصص افتراضية مجدولة حالياً لصف الطالب.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
                          {activeChild.virtualClasses.map((vc) => {
                            const attended = vc.joinedSeatNumbers.includes(activeChild.student.seatNumber);
                            return (
                              <div
                                key={vc.id}
                                className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1"
                              >
                                <div className="flex items-center justify-between font-label text-label-sm">
                                  <span className={vc.status === 'live' ? 'text-error font-bold' : 'text-light-primary'}>
                                    {vc.status === 'live' ? 'مباشر الآن' : vc.status === 'scheduled' ? 'مجدولة' : 'منتهية'}
                                  </span>
                                  <span className="tabular-nums text-light-on-surface-variant">
                                    {vc.scheduledDate} · {vc.startTime}
                                  </span>
                                </div>
                                <div className="font-title text-title-md text-light-on-surface">{vc.title}</div>
                                <div className="font-body text-body-sm text-light-on-surface-variant">
                                  {vc.subjectName} · {vc.teacherName}
                                </div>
                                <div className={`font-label text-label-sm mt-1 ${attended ? 'text-light-secondary' : 'text-light-on-surface-variant'}`}>
                                  {attended ? 'تم رصد حضور الطالب عبر البث المباشر (LiveKit)' : 'لم يتم تسجيل دخول الطالب للحصة بعد'}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* TUITION FEES & INSTALLMENTS TAB */}
                {activeTab === 'finance' && (
                  <div className="flex flex-col gap-gutter-lg">
                    {!activeChild.financeSummary ? (
                      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl text-center font-body text-body-md text-light-on-surface-variant">
                        لم يتم إدراج خطة رسوم دراسية لصف الطالب ({activeChild.student.grade}) بعد.
                      </div>
                    ) : (
                      <>
                        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                            <span className="font-label text-label-sm text-light-on-surface-variant">إجمالي الرسوم</span>
                            <strong className="font-headline text-headline-sm text-light-on-surface tabular-nums">
                              {formatMoney(activeChild.financeSummary.totalFeeSar)}
                            </strong>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {activeChild.student.grade}
                            </span>
                          </article>

                          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              {isEn ? 'Paid & Approved' : 'المدفوع والمعتمد'}
                            </span>
                            <strong className="font-headline text-headline-sm text-light-secondary tabular-nums">
                              {formatMoney(activeChild.financeSummary.paidSar)}
                            </strong>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {isEn ? 'Confirmed' : 'مؤكد بالحساب'}
                            </span>
                          </article>

                          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              {isEn ? 'Pending Review' : 'قيد المراجعة'}
                            </span>
                            <strong className="font-headline text-headline-sm text-light-primary tabular-nums">
                              {formatMoney(activeChild.financeSummary.pendingReviewSar)}
                            </strong>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {isEn ? 'Awaiting confirmation' : 'حوالات بانتظار التأكيد'}
                            </span>
                          </article>

                          <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              {isEn ? 'Remaining' : 'المتبقي'}
                            </span>
                            <strong
                              className={`font-headline text-headline-sm tabular-nums ${
                                activeChild.financeSummary.remainingSar > 0 ? 'text-error' : 'text-light-secondary'
                              }`}
                            >
                              {formatMoney(activeChild.financeSummary.remainingSar)}
                            </strong>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                              {activeChild.financeSummary.remainingSar === 0 ? 'خالص السداد' : 'رصيد مستحق'}
                            </span>
                          </article>
                        </section>

                        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                          <h2 className="font-headline text-headline-sm text-light-on-surface">
                            تفاصيل الأقساط المستحقة للطالب ({activeChild.student.name})
                          </h2>
                          <div className="w-full overflow-x-auto">
                            <table className="w-full text-right border-collapse">
                              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                                <tr>
                                  <th className="px-gutter-md py-3 font-label text-label-sm">القسط</th>
                                  <th className="px-gutter-md py-3 font-label text-label-sm">الاستحقاق</th>
                                  <th className="px-gutter-md py-3 font-label text-label-sm">المبلغ</th>
                                  <th className="px-gutter-md py-3 font-label text-label-sm">المسدد</th>
                                  <th className="px-gutter-md py-3 font-label text-label-sm">الحالة</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-light-outline-variant">
                                {activeChild.financeSummary.installments.map((inst) => (
                                  <tr key={inst.id}>
                                    <td className="px-gutter-md py-3 font-title text-title-md">{inst.title}</td>
                                    <td className="px-gutter-md py-3 font-body text-body-sm tabular-nums">{inst.dueDate}</td>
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
                        </section>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                          <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                            <h3 className="font-title text-title-lg text-light-primary border-b border-light-outline-variant pb-2">
                              حسابات السداد المعتمدة في {data.school.name}
                            </h3>
                            {(!data.schoolPaymentMethods || data.schoolPaymentMethods.length === 0) ? (
                              <p className="font-body text-body-sm text-light-on-surface-variant">
                                يرجى السداد مباشرة لدى صندوق الإدارة المالية بالمدرسة.
                              </p>
                            ) : (
                              <div className="flex flex-col gap-3">
                                {data.schoolPaymentMethods.map((pm) => (
                                  <div
                                    key={pm.id}
                                    className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1"
                                  >
                                    <div className="flex items-center justify-between">
                                      <strong className="font-title text-title-md">{pm.title}</strong>
                                      <span className="font-label text-label-sm text-light-primary">{pm.type}</span>
                                    </div>
                                    <div dir="ltr" className="font-label text-label-md text-right tabular-nums">
                                      {pm.accountNumber}
                                    </div>
                                    <div className="font-body text-body-sm text-light-on-surface-variant">
                                      المستفيد: {pm.beneficiaryName}
                                    </div>
                                    {pm.instructions && (
                                      <p className="font-body text-body-sm text-light-on-surface-variant">{pm.instructions}</p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </section>

                          <form
                            onSubmit={(e) => void handleSubmitChildPayment(e)}
                            className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
                          >
                            <h3 className="font-title text-title-lg text-light-secondary border-b border-light-outline-variant pb-2">
                              رفع إشعار سداد أو حوالة بنكية للطالب ({activeChild.student.name})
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
                                  {isEn ? `Amount (${currencySymbol}) *` : `المبلغ (${currencySymbol}) *`}
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  required
                                  value={payAmount}
                                  onChange={(e) => setPayAmount(e.target.value)}
                                  placeholder="مثال: 6000"
                                  className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
                                />
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="font-label text-label-sm">طريقة الدفع *</span>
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
                                <span className="font-label text-label-sm">القسط المستهدف</span>
                                <select
                                  value={payInstallmentTitle}
                                  onChange={(e) => setPayInstallmentTitle(e.target.value)}
                                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                                >
                                  <option value="">دفعة عامة تحت الحساب</option>
                                  {activeChild.financeSummary.installments.map((inst) => (
                                    <option key={inst.id} value={inst.title}>
                                      {inst.title}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="font-label text-label-sm">رقم المرجع / الحوالة *</span>
                                <input
                                  type="text"
                                  dir="ltr"
                                  required
                                  value={payReference}
                                  onChange={(e) => setPayReference(e.target.value)}
                                  placeholder="TRX-441209"
                                  className="px-3 py-2 rounded-lg border border-light-outline-variant text-right tabular-nums"
                                />
                              </label>
                            </div>
                            <label className="flex flex-col gap-1">
                              <span className="font-label text-label-sm">ملاحظة للإدارة المالية</span>
                              <input
                                type="text"
                                value={payNote}
                                onChange={(e) => setPayNote(e.target.value)}
                                placeholder="اسم المحول أو اسم البنك..."
                                className="px-3 py-2 rounded-lg border border-light-outline-variant"
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={paySubmitting}
                              className="self-start px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {paySubmitting ? 'جاري الإرسال...' : 'تأكيد وإرسال إشعار السداد'}
                            </button>
                          </form>
                        </div>

                        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                          <h3 className="font-title text-title-lg text-light-on-surface">
                            سجل الحوالات والدفعات ({activeChild.financeSummary.payments.length})
                          </h3>
                          {activeChild.financeSummary.payments.length === 0 ? (
                            <p className="font-body text-body-sm text-light-on-surface-variant">
                              لم يتم تسجيل أي دفعات لهذا الطالب حتى الآن.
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
                                  {activeChild.financeSummary.payments.map((p) => {
                                    const vNo = p.voucherNumber || p.paymentReference;
                                    const rem =
                                      typeof p.balanceAfterSar === 'number'
                                        ? p.balanceAfterSar
                                        : activeChild.financeSummary?.remainingSar ?? 0;
                                    const waHref = buildVoucherWhatsAppHref({
                                      guardianPhone:
                                        data.parent.phone ||
                                        activeChild.student.guardian?.phone ||
                                        p.guardianPhone ||
                                        '',
                                      schoolName: data.school.name,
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
                          schoolName={data.school.name}
                          schoolLogoUrl={data.schoolLogoUrl}
                          remainingBalanceYer={activeChild.financeSummary.remainingSar}
                          guardianPhone={
                            data.parent.phone ||
                            activeChild.student.guardian?.phone ||
                            activeVoucherPayment?.guardianPhone
                          }
                          onClose={() => setActiveVoucherPayment(null)}
                        />
                      </>
                    )}
                  </div>
                )}

                {/* NOTICES & PARENT INQUIRY/EXCUSE TAB */}
                {activeTab === 'notices' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                    <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        صندوق إشعارات المدرسة والمعلمين
                      </h2>
                      <div className="divide-y divide-light-outline-variant">
                        {childNotices.map((ntc) => (
                          <div key={ntc.id} className="py-3 flex flex-col gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-title text-title-md text-light-on-surface">
                                {ntc.title}
                              </span>
                              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                                {ntc.date}
                              </span>
                            </div>
                            <p className="font-body text-body-md text-light-on-surface-variant">{ntc.body}</p>
                            <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant pt-1">
                              <span>
                                {ntc.senderName} · {ntc.category}
                              </span>
                              {!ntc.read && (
                                <button
                                  type="button"
                                  onClick={() => void handleMarkNoticeRead(ntc.id)}
                                  className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                                >
                                  تحديد كمقروء
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    <form
                      onSubmit={(e) => void handleSendInquiry(e)}
                      className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md h-fit"
                    >
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        تقديم عذر غياب أو رسالة للمدرسة
                      </h2>
                      {feedbackMsg && (
                        <div className="p-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                          {feedbackMsg}
                        </div>
                      )}
                      {errorMsg && (
                        <div className="p-3 rounded-lg bg-error-container text-on-error-container font-label text-label-sm">
                          {errorMsg}
                        </div>
                      )}
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">نوع الرسالة</span>
                        <select
                          value={inquiryCategory}
                          onChange={(e) =>
                            setInquiryCategory(
                              e.target.value as 'عذر غياب' | 'أكاديمي' | 'سلوك' | 'إداري'
                            )
                          }
                          className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                        >
                          <option value="عذر غياب">عذر غياب</option>
                          <option value="أكاديمي">استفسار أكاديمي</option>
                          <option value="سلوك">متابعة سلوكية</option>
                          <option value="إداري">موضوع إداري</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">الموضوع</span>
                        <input
                          type="text"
                          required
                          value={inquiryTitle}
                          onChange={(e) => setInquiryTitle(e.target.value)}
                          placeholder="مثال: عذر طبي لغياب اليوم"
                          className="px-3 py-2 rounded-lg border border-light-outline-variant"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-sm">التفاصيل</span>
                        <textarea
                          rows={3}
                          required
                          value={inquiryBody}
                          onChange={(e) => setInquiryBody(e.target.value)}
                          placeholder="اكتب التفاصيل الموجهة لمدير المدرسة أو المرشد..."
                          className="px-3 py-2 rounded-lg border border-light-outline-variant"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={!data.schoolSettings.allowParentExcuseSubmit}
                        className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
                      >
                        {data.schoolSettings.allowParentExcuseSubmit
                          ? 'إرسال إلى إدارة المدرسة'
                          : 'إرسال الأعذار مغلق حالياً'}
                      </button>
                    </form>
                  </div>
                )}
                {/* HOMEWORK & QUIZZES TAB */}
                {activeTab === 'homework' && (
                  <HomeworkQuizManager
                    token={token}
                    mode="parent"
                    studentSeatNumber={activeChild.student.seatNumber}
                    onAuthError={onAuthError}
                  />
                )}

                {/* DIGITAL STUDENT ID CARD TAB */}
                {activeTab === 'id-card' && (
                  <section className="flex flex-col items-center gap-4 py-2">
                    <SingleStudentIdCard
                      student={activeChild.student}
                      schoolName={data.school.name}
                      schoolSubdomain={data.school.subdomain}
                      academicYear={activeChild.student.academicYear || '2025 - 2026'}
                    />
                  </section>
                )}

                {activeTab === 'schedule' && (
                  <WeeklyTimetableManager
                    token={token}
                    mode="view"
                    studentGrade={activeChild.student.grade}
                    studentSection={activeChild.student.classSection}
                    virtualClasses={activeChild.virtualClasses || []}
                    onAuthError={onAuthError}
                  />
                )}
              </>
            )}
          </>
        )}
      </DashboardShell>

      {printOpen && activeChild && (
        <PrintCertificateModal
          isOpen={printOpen}
          student={activeChild.student}
          evaluation={activeChild.evaluation}
          termPassThreshold={data.gradingRules.termPassThreshold}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </>
  );
};
