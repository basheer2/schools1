import React, { useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  GradeFeeStructure,
  PaymentMethodType,
  SchoolAcademicYear,
  SchoolPaymentMethodConfig,
  StudentFeePayment,
  StudentFinanceSummary,
  StudentRecord,
  TuitionInstallmentTemplate,
} from '../types';
import { useLocale } from '../contexts/LocaleContext';
import { PaymentVoucherModal } from './PaymentVoucherModal';
import { buildVoucherWhatsAppHref } from '../utils/operationsUtils';

interface PrincipalFinanceTabProps {
  token: string;
  schoolName?: string;
  schoolLogoUrl?: string;
  canManageSettings: boolean;
  academicYears: SchoolAcademicYear[];
  gradeOptions: string[];
  students: StudentRecord[];
  gradeFeeStructures: GradeFeeStructure[];
  schoolPaymentMethods: SchoolPaymentMethodConfig[];
  studentFeePayments: StudentFeePayment[];
  financeSummaries: Record<string, StudentFinanceSummary>;
  onFinanceUpdated: (patch: {
    gradeFeeStructures?: GradeFeeStructure[];
    schoolPaymentMethods?: SchoolPaymentMethodConfig[];
    studentFeePayments?: StudentFeePayment[];
    financeSummaries?: Record<string, StudentFinanceSummary>;
  }) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const PrincipalFinanceTab: React.FC<PrincipalFinanceTabProps> = ({
  token,
  schoolName = 'المدرسة',
  schoolLogoUrl,
  canManageSettings,
  academicYears,
  gradeOptions,
  students,
  gradeFeeStructures,
  schoolPaymentMethods,
  studentFeePayments,
  financeSummaries,
  onFinanceUpdated,
  onNotice,
  onError,
}) => {
  const { formatMoney, currencySymbol, localizeGrade, localizePaymentType, isEn } = useLocale();
  const [activeVoucherPayment, setActiveVoucherPayment] = useState<StudentFeePayment | null>(null);
  const defaultYear =
    academicYears.find((y) => y.isActive)?.label || academicYears[0]?.label || '2025 - 2026';
  const defaultGrade = gradeOptions[0] || students[0]?.grade || 'الثالث الثانوي — علمي';

  // Grade fee & installment builder state
  const [feeGrade, setFeeGrade] = useState(defaultGrade);
  const [feeYear, setFeeYear] = useState(defaultYear);
  const [feeNotes, setFeeNotes] = useState('');
  const [installmentsDraft, setInstallmentsDraft] = useState<TuitionInstallmentTemplate[]>([
    { id: 'inst-1', title: 'القسط الأول (الفصل الأول)', amountSar: 6000, dueDate: '2025-09-10' },
    { id: 'inst-2', title: 'القسط الثاني (منتصف العام)', amountSar: 6000, dueDate: '2026-01-15' },
  ]);

  // Payment method CRUD state
  const [pmForm, setPmForm] = useState<{
    id: string;
    type: PaymentMethodType;
    title: string;
    accountNumber: string;
    beneficiaryName: string;
    instructions: string;
    active: boolean;
  }>({
    id: '',
    type: 'تحويل بنكي',
    title: '',
    accountNumber: '',
    beneficiaryName: '',
    instructions: '',
    active: true,
  });

  // Record student payment state
  const [paySeat, setPaySeat] = useState(students[0]?.seatNumber || '');
  const [payAmount, setPayAmount] = useState('3000');
  const [payMethodTitle, setPayMethodTitle] = useState(
    schoolPaymentMethods[0]?.title || 'دفع مباشر بمقر المدرسة'
  );
  const [payInstallmentTitle, setPayInstallmentTitle] = useState('');
  const [payReference, setPayReference] = useState('');
  const [payNote, setPayNote] = useState('');

  // Ledger filter state
  const [ledgerGrade, setLedgerGrade] = useState('all');
  const [ledgerSearch, setLedgerSearch] = useState('');

  const totals = useMemo(() => {
    let totalDue = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    for (const st of students) {
      const s = financeSummaries[st.seatNumber];
      if (s) {
        totalDue += s.totalFeeSar;
        totalPaid += s.paidSar;
        totalRemaining += s.remainingSar;
      }
    }
    const pendingCount = studentFeePayments.filter((p) => p.status === 'pending_review').length;
    return { totalDue, totalPaid, totalRemaining, pendingCount };
  }, [students, financeSummaries, studentFeePayments]);

  const pendingPayments = useMemo(
    () => studentFeePayments.filter((p) => p.status === 'pending_review'),
    [studentFeePayments]
  );

  const filteredLedgerStudents = useMemo(() => {
    const q = ledgerSearch.trim();
    return students.filter((st) => {
      const gOk = ledgerGrade === 'all' || st.grade === ledgerGrade;
      const qOk = !q || st.name.includes(q) || st.seatNumber.includes(q);
      return gOk && qOk;
    });
  }, [students, ledgerGrade, ledgerSearch]);

  const loadExistingFeeForSelection = (gradeVal: string, yearVal: string) => {
    const found = gradeFeeStructures.find(
      (f) => f.grade === gradeVal && f.academicYear === yearVal
    );
    if (found) {
      setFeeNotes(found.notes || '');
      setInstallmentsDraft(
        found.installments.length > 0
          ? found.installments
          : [{ id: 'inst-1', title: 'القسط الأول', amountSar: found.totalTuitionSar, dueDate: '2025-09-10' }]
      );
    }
  };

  const draftSum = installmentsDraft.reduce((s, x) => s + (Number(x.amountSar) || 0), 0);

  const handleSaveGradeFee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        gradeFeeStructures: GradeFeeStructure[];
        financeSummaries: Record<string, StudentFinanceSummary>;
      }>(
        '/api/principal/finance/grade-fees',
        {
          method: 'PUT',
          body: JSON.stringify({
            grade: feeGrade,
            academicYear: feeYear,
            totalTuitionSar: draftSum,
            installments: installmentsDraft,
            notes: feeNotes,
          }),
        },
        token
      );
      onFinanceUpdated({
        gradeFeeStructures: res.gradeFeeStructures,
        financeSummaries: res.financeSummaries,
      });
      onNotice(`تم حفظ هيكل الرسوم والأقساط للصف (${feeGrade}).`);
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleDeleteGradeFee = async (id: string) => {
    try {
      const res = await apiFetch<{ gradeFeeStructures: GradeFeeStructure[] }>(
        `/api/principal/finance/grade-fees/${id}`,
        { method: 'DELETE' },
        token
      );
      onFinanceUpdated({ gradeFeeStructures: res.gradeFeeStructures });
      onNotice('تم حذف هيكل الرسوم المحدد.');
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = pmForm.id
        ? await apiFetch<{ schoolPaymentMethods: SchoolPaymentMethodConfig[] }>(
            `/api/principal/finance/payment-methods/${pmForm.id}`,
            { method: 'PATCH', body: JSON.stringify(pmForm) },
            token
          )
        : await apiFetch<{ schoolPaymentMethods: SchoolPaymentMethodConfig[] }>(
            '/api/principal/finance/payment-methods',
            { method: 'POST', body: JSON.stringify(pmForm) },
            token
          );
      onFinanceUpdated({ schoolPaymentMethods: res.schoolPaymentMethods });
      setPmForm({
        id: '',
        type: 'تحويل بنكي',
        title: '',
        accountNumber: '',
        beneficiaryName: '',
        instructions: '',
        active: true,
      });
      onNotice(pmForm.id ? 'تم تحديث وسيلة الدفع المدرسية.' : 'تمت إضافة وسيلة دفع جديدة للمدرسة.');
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleTogglePm = async (pm: SchoolPaymentMethodConfig) => {
    try {
      const res = await apiFetch<{ schoolPaymentMethods: SchoolPaymentMethodConfig[] }>(
        `/api/principal/finance/payment-methods/${pm.id}`,
        { method: 'PATCH', body: JSON.stringify({ active: !pm.active }) },
        token
      );
      onFinanceUpdated({ schoolPaymentMethods: res.schoolPaymentMethods });
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleDeletePm = async (id: string) => {
    try {
      const res = await apiFetch<{ schoolPaymentMethods: SchoolPaymentMethodConfig[] }>(
        `/api/principal/finance/payment-methods/${id}`,
        { method: 'DELETE' },
        token
      );
      onFinanceUpdated({ schoolPaymentMethods: res.schoolPaymentMethods });
      onNotice('تم حذف وسيلة الدفع.');
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{
        payment?: StudentFeePayment;
        studentFeePayments: StudentFeePayment[];
        financeSummaries: Record<string, StudentFinanceSummary>;
      }>(
        '/api/principal/finance/payments',
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: paySeat,
            amountSar: Number(payAmount) || 0,
            paymentMethodTitle: payMethodTitle,
            installmentTitle: payInstallmentTitle || undefined,
            paymentReference: payReference || undefined,
            receiptNote: payNote || undefined,
          }),
        },
        token
      );
      onFinanceUpdated({
        studentFeePayments: res.studentFeePayments,
        financeSummaries: res.financeSummaries,
      });
      if (res.payment) {
        setActiveVoucherPayment(res.payment);
      }
      setPayReference('');
      setPayNote('');
      onNotice('تم تسجيل الدفعة المالية وإصدار سند القبض الرسمي بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  const handleReviewPayment = async (
    paymentId: string,
    status: 'confirmed' | 'rejected'
  ) => {
    try {
      const res = await apiFetch<{
        studentFeePayments: StudentFeePayment[];
        financeSummaries: Record<string, StudentFinanceSummary>;
      }>(
        `/api/principal/finance/payments/${paymentId}`,
        { method: 'PATCH', body: JSON.stringify({ status }) },
        token
      );
      onFinanceUpdated({
        studentFeePayments: res.studentFeePayments,
        financeSummaries: res.financeSummaries,
      });
      onNotice(status === 'confirmed' ? 'تم تأكيد واعتماد الحوالة المالية.' : 'تم رفض إشعار الحوالة.');
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Financial KPI Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            {isEn ? 'Total Scheduled Tuition' : 'إجمالي الرسوم الدراسية المقررة'}
          </span>
          <span className="font-headline text-headline-md text-light-primary tabular-nums">
            {formatMoney(totals.totalDue)}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            {isEn ? 'Total Collected (Approved)' : 'إجمالي المبالغ المحصلة المعتمدة'}
          </span>
          <span className="font-headline text-headline-md text-light-secondary tabular-nums">
            {formatMoney(totals.totalPaid)}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            {isEn ? 'Outstanding Balance' : 'الرصيد المتبقي قيد التحصيل'}
          </span>
          <span className="font-headline text-headline-md text-error tabular-nums">
            {formatMoney(totals.totalRemaining)}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant">
            {isEn ? 'Pending Payment Notices' : 'حوالات الطلاب وأولياء الأمور المعلقة'}
          </span>
          <span className="font-headline text-headline-md text-light-primary tabular-nums">
            {totals.pendingCount} {isEn ? 'pending' : 'إشعار سداد'}
          </span>
        </div>
      </section>

      {/* Pending Transfer Approvals Queue */}
      {pendingPayments.length > 0 && (
        <section className="bg-light-surface-container-lowest border border-light-primary/40 rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-sm text-light-primary">
            إشعارات الحوالات البنكية الواردة من الطلاب وأولياء الأمور ({pendingPayments.length})
          </h2>
          <div className="divide-y divide-light-outline-variant">
            {pendingPayments.map((p) => (
              <div
                key={p.id}
                className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md text-light-on-surface">
                    {p.studentName} (جلوس <span className="tabular-nums">{p.seatNumber}</span>) ·{' '}
                    <strong className="text-light-primary tabular-nums">
                      {formatMoney(p.amountSar)}
                    </strong>
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {p.paymentMethodTitle} · المرجع:{' '}
                    <code dir="ltr" className="font-mono text-light-on-surface">
                      {p.paymentReference}
                    </code>{' '}
                    · بواسطة: {p.recordedBy} ({p.paidAt})
                  </span>
                  {p.receiptNote && (
                    <span className="font-body text-body-sm text-light-secondary">
                      ملاحظة: {p.receiptNote}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() => void handleReviewPayment(p.id, 'confirmed')}
                    className="px-3 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
                  >
                    اعتماد وتأكيد السداد
                  </button>
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() => void handleReviewPayment(p.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer disabled:opacity-50"
                  >
                    رفض
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1. Grade Fee Structure & Installments + 2. Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={(e) => void handleSaveGradeFee(e)}
          className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <h3 className="font-title text-title-lg text-light-primary border-b border-light-outline-variant pb-2">
            إعداد الرسوم الدراسية والأقساط لكل صف
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">الصف الدراسي</span>
              <select
                value={feeGrade}
                onChange={(e) => {
                  setFeeGrade(e.target.value);
                  loadExistingFeeForSelection(e.target.value, feeYear);
                }}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              >
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">العام الدراسي</span>
              <select
                value={feeYear}
                onChange={(e) => {
                  setFeeYear(e.target.value);
                  loadExistingFeeForSelection(feeGrade, e.target.value);
                }}
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
              >
                {academicYears.map((y) => (
                  <option key={y.id} value={y.label}>
                    {y.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="font-label text-label-sm text-light-on-surface">
              جدول الأقساط ({installmentsDraft.length}) — الإجمالي:{' '}
              <strong className="text-light-primary tabular-nums">
                {formatMoney(draftSum)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() =>
                setInstallmentsDraft((prev) => [
                  ...prev,
                  {
                    id: `inst-${Date.now()}`,
                    title: `القسط ${prev.length + 1}`,
                    amountSar: 3000,
                    dueDate: '2026-03-01',
                  },
                ])
              }
              className="px-2.5 py-1 rounded border border-light-primary text-light-primary font-label text-label-sm cursor-pointer"
            >
              + إضافة قسط
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {installmentsDraft.map((inst, idx) => (
              <div
                key={inst.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant items-center"
              >
                <input
                  type="text"
                  value={inst.title}
                  onChange={(e) =>
                    setInstallmentsDraft((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                    )
                  }
                  placeholder="اسم القسط"
                  className="sm:col-span-5 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest"
                />
                <input
                  type="number"
                  min={0}
                  value={inst.amountSar}
                  onChange={(e) =>
                    setInstallmentsDraft((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, amountSar: Number(e.target.value) || 0 } : x
                      )
                    )
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                />
                <input
                  type="date"
                  value={inst.dueDate}
                  onChange={(e) =>
                    setInstallmentsDraft((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, dueDate: e.target.value } : x))
                    )
                  }
                  className="sm:col-span-3 px-2 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                />
                <button
                  type="button"
                  disabled={installmentsDraft.length <= 1}
                  onClick={() =>
                    setInstallmentsDraft((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="حذف القسط"
                  className="sm:col-span-1 text-error disabled:opacity-30 cursor-pointer flex justify-center"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    delete
                  </span>
                </button>
              </div>
            ))}
          </div>

          <input
            type="text"
            value={feeNotes}
            onChange={(e) => setFeeNotes(e.target.value)}
            placeholder="ملاحظات اختيارية (مثال: يشمل الكتب والأنشطة)"
            className="px-3 py-2 rounded-lg border border-light-outline-variant"
          />

          <button
            type="submit"
            disabled={!canManageSettings}
            className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
          >
            حفظ هيكل الرسوم للصف
          </button>

          {gradeFeeStructures.length > 0 && (
            <div className="pt-2 border-t border-light-outline-variant divide-y divide-light-outline-variant">
              {gradeFeeStructures.map((gf) => (
                <div key={gf.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-title text-title-sm">
                      {localizeGrade(gf.grade)} ({gf.academicYear})
                    </div>
                    <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {isEn ? 'Total' : 'الإجمالي'}: {formatMoney(gf.totalTuitionSar)} · {gf.installments.length}{' '}
                      {isEn ? 'installments' : 'أقساط'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() => void handleDeleteGradeFee(gf.id)}
                    className="text-error font-label text-label-sm cursor-pointer disabled:opacity-40"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>

        {/* School Payment Methods Management */}
        <div className="lg:col-span-6 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-lg text-light-secondary border-b border-light-outline-variant pb-2">
            طرق الدفع والحسابات البنكية للمدرسة
          </h3>
          <form
            onSubmit={(e) => void handleSavePaymentMethod(e)}
            className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={pmForm.type}
                onChange={(e) =>
                  setPmForm({ ...pmForm, type: e.target.value as PaymentMethodType })
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              >
                <option value="تحويل بنكي">تحويل بنكي</option>
                <option value="محفظة إلكترونية">محفظة إلكترونية</option>
                <option value="دفع نقدي">دفع نقدي</option>
              </select>
              <input
                type="text"
                required
                value={pmForm.title}
                onChange={(e) => setPmForm({ ...pmForm, title: e.target.value })}
                placeholder="اسم البنك أو المحفظة *"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              />
              <input
                type="text"
                dir="ltr"
                required
                value={pmForm.accountNumber}
                onChange={(e) => setPmForm({ ...pmForm, accountNumber: e.target.value })}
                placeholder="رقم الحساب / الآيبان *"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums"
              />
              <input
                type="text"
                value={pmForm.beneficiaryName}
                onChange={(e) => setPmForm({ ...pmForm, beneficiaryName: e.target.value })}
                placeholder="اسم الحساب المستفيد"
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              />
              <input
                type="text"
                value={pmForm.instructions}
                onChange={(e) => setPmForm({ ...pmForm, instructions: e.target.value })}
                placeholder="تعليمات لولي الأمر"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              {pmForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setPmForm({
                      id: '',
                      type: 'تحويل بنكي',
                      title: '',
                      accountNumber: '',
                      beneficiaryName: '',
                      instructions: '',
                      active: true,
                    })
                  }
                  className="font-label text-label-sm text-error cursor-pointer"
                >
                  إلغاء
                </button>
              )}
              <button
                type="submit"
                disabled={!canManageSettings}
                className="px-gutter-md py-2 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer disabled:opacity-50"
              >
                {pmForm.id ? 'تحديث الوسيلة' : '+ إضافة وسيلة دفع'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-light-outline-variant">
            {schoolPaymentMethods.map((pm) => (
              <div key={pm.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-title text-title-sm">
                    [{localizePaymentType(pm.type)}] {pm.title}
                  </div>
                  <div className="font-body text-body-sm text-light-on-surface-variant">
                    <code dir="ltr" className="font-mono text-light-primary">
                      {pm.accountNumber}
                    </code>{' '}
                    · {pm.beneficiaryName}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() => void handleTogglePm(pm)}
                    className={`px-2.5 py-1 rounded border font-label text-label-sm cursor-pointer ${
                      pm.active
                        ? 'border-light-secondary text-light-secondary'
                        : 'border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {pm.active ? 'مفعلة' : 'مخفية'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPmForm({ ...pm })}
                    className="px-2.5 py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm cursor-pointer"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    disabled={!canManageSettings}
                    onClick={() => void handleDeletePm(pm.id)}
                    className="px-2.5 py-1 rounded border border-error text-error font-label text-label-sm cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Record Payment + Student Financial Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={(e) => void handleRecordPayment(e)}
          className="lg:col-span-4 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <h3 className="font-title text-title-lg text-light-primary border-b border-light-outline-variant pb-2">
            تسجيل دفعة رسوم لطالب
          </h3>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">الطالب *</span>
            <select
              value={paySeat}
              onChange={(e) => setPaySeat(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
            >
              {students.map((st) => (
                <option key={st.seatNumber} value={st.seatNumber}>
                  {st.name} ({st.seatNumber}) — {isEn ? 'Due' : 'متبقي'}{' '}
                  {formatMoney(financeSummaries[st.seatNumber]?.remainingSar ?? 0)}
                </option>
              ))}
            </select>
          </label>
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
              className="px-3 py-2 rounded-lg border border-light-outline-variant tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">وسيلة الدفع</span>
            <select
              value={payMethodTitle}
              onChange={(e) => setPayMethodTitle(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
            >
              {schoolPaymentMethods.map((m) => (
                <option key={m.id} value={m.title}>
                  {m.title}
                </option>
              ))}
              <option value="دفع مباشر بمقر المدرسة">دفع مباشر بمقر المدرسة</option>
            </select>
          </label>
          <input
            type="text"
            value={payInstallmentTitle}
            onChange={(e) => setPayInstallmentTitle(e.target.value)}
            placeholder="اسم القسط (اختياري)"
            className="px-3 py-2 rounded-lg border border-light-outline-variant"
          />
          <input
            type="text"
            dir="ltr"
            value={payReference}
            onChange={(e) => setPayReference(e.target.value)}
            placeholder="رقم السند / المرجع (تلقائي إن تُرك فارغاً)"
            className="px-3 py-2 rounded-lg border border-light-outline-variant text-right tabular-nums"
          />
          <input
            type="text"
            value={payNote}
            onChange={(e) => setPayNote(e.target.value)}
            placeholder="ملاحظة مالية"
            className="px-3 py-2 rounded-lg border border-light-outline-variant"
          />
          <button
            type="submit"
            disabled={!canManageSettings || !paySeat}
            className="mt-1 px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
          >
            اعتماد وتسجيل الدفعة
          </button>
        </form>

        <section className="lg:col-span-8 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-title text-title-lg">سجل الرسوم والأقساط للطلاب</h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ledgerGrade}
                onChange={(e) => setLedgerGrade(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              >
                <option value="all">كل الصفوف</option>
                {gradeOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="بحث بالاسم أو الجلوس..."
                className="px-3 py-1.5 rounded-lg border border-light-outline-variant"
              />
            </div>
          </div>

          <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3 py-3 font-label text-label-sm">الطالب</th>
                  <th className="px-3 py-3 font-label text-label-sm">الصف</th>
                  <th className="px-3 py-3 font-label text-label-sm">الرسوم</th>
                  <th className="px-3 py-3 font-label text-label-sm">المدفوع</th>
                  <th className="px-3 py-3 font-label text-label-sm">المتبقي</th>
                  <th className="px-3 py-3 font-label text-label-sm">تحصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredLedgerStudents.map((st) => {
                  const sum = financeSummaries[st.seatNumber] || {
                    totalFeeSar: 0,
                    paidSar: 0,
                    pendingReviewSar: 0,
                    remainingSar: 0,
                  };
                  return (
                    <tr key={st.seatNumber} className="hover:bg-light-surface-container-low">
                      <td className="px-3 py-3">
                        <div className="font-title text-title-sm">{st.name}</div>
                        <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                          {st.seatNumber}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-body text-body-sm">{localizeGrade(st.grade)}</td>
                      <td className="px-3 py-3 font-label text-label-sm tabular-nums">
                        {formatMoney(sum.totalFeeSar)}
                      </td>
                      <td className="px-3 py-3 font-label text-label-sm text-light-secondary tabular-nums">
                        {formatMoney(sum.paidSar)}
                      </td>
                      <td
                        className={`px-3 py-3 font-label text-label-sm tabular-nums ${
                          sum.remainingSar > 0 ? 'text-error' : 'text-light-secondary'
                        }`}
                      >
                        {formatMoney(sum.remainingSar)}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setPaySeat(st.seatNumber);
                            if (sum.remainingSar > 0) setPayAmount(String(sum.remainingSar));
                          }}
                          className="px-2.5 py-1 rounded border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer"
                        >
                          تحديد
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Official Numbered Receipt Vouchers Register */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <h3 className="font-title text-title-lg text-light-on-surface">
          السندات المالية الرسمية وطباعة الإيصالات ({studentFeePayments.length})
        </h3>
        {studentFeePayments.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant">
            لا توجد سندات قبض مسجلة بعد.
          </p>
        ) : (
          <div className="w-full overflow-x-auto rounded-lg border border-light-outline-variant">
            <table className="w-full text-right border-collapse">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">رقم السند</th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">الطالب/ة</th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">التاريخ</th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">المبلغ (ر.ي)</th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">طريقة الدفع</th>
                  <th className="px-3 py-2.5 font-label text-label-sm whitespace-nowrap">إجراءات السند</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
                {studentFeePayments.map((p) => {
                  const st = students.find((s) => s.seatNumber === p.seatNumber);
                  const rem =
                    typeof p.balanceAfterSar === 'number'
                      ? p.balanceAfterSar
                      : financeSummaries[p.seatNumber]?.remainingSar ?? 0;
                  const vNo = p.voucherNumber || p.paymentReference;
                  const waHref = buildVoucherWhatsAppHref({
                    guardianPhone: st?.guardian?.phone || p.guardianPhone || '',
                    schoolName,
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
                    <tr key={p.id} className="hover:bg-light-surface-container-low/50">
                      <td className="px-3 py-2.5 font-mono text-label-sm tabular-nums whitespace-nowrap" dir="ltr">
                        #{vNo}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-title text-body-sm">{p.studentName}</div>
                        <div className="text-label-sm text-light-on-surface-variant tabular-nums">{p.seatNumber}</div>
                      </td>
                      <td className="px-3 py-2.5 tabular-nums whitespace-nowrap">
                        {p.paidAt} {p.paidTime ? `· ${p.paidTime}` : ''}
                      </td>
                      <td className="px-3 py-2.5 font-label text-label-sm tabular-nums whitespace-nowrap">
                        {p.amountSar.toLocaleString('en-US')} ر.ي
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{p.paymentMethodTitle}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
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
        schoolName={schoolName}
        schoolLogoUrl={schoolLogoUrl}
        remainingBalanceYer={
          activeVoucherPayment
            ? financeSummaries[activeVoucherPayment.seatNumber]?.remainingSar ?? 0
            : 0
        }
        guardianPhone={
          activeVoucherPayment
            ? students.find((s) => s.seatNumber === activeVoucherPayment.seatNumber)?.guardian?.phone ||
              activeVoucherPayment.guardianPhone
            : undefined
        }
        onClose={() => setActiveVoucherPayment(null)}
      />
    </div>
  );
};
