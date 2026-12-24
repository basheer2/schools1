import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { MessageCircle, Printer, Receipt, X } from 'lucide-react';
import type { StudentFeePayment } from '../types';
import {
  buildVoucherVerificationPayload,
  buildVoucherWhatsAppHref,
} from '../utils/operationsUtils';
import { BrandLogo } from './BrandLogo';

interface PaymentVoucherModalProps {
  payment: StudentFeePayment | null;
  schoolName: string;
  schoolLogoUrl?: string;
  remainingBalanceYer: number;
  guardianPhone?: string;
  onClose: () => void;
}

export const PaymentVoucherModal: React.FC<PaymentVoucherModalProps> = ({
  payment,
  schoolName,
  schoolLogoUrl,
  remainingBalanceYer,
  guardianPhone,
  onClose,
}) => {
  const [format, setFormat] = useState<'a4' | 'thermal'>('a4');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const voucherNumber =
    payment?.voucherNumber || payment?.paymentReference || `REC-${payment?.id.slice(-6) || '0001'}`;
  const effectivePhone = guardianPhone || payment?.guardianPhone || '';
  const effectiveRemaining = Math.max(
    0,
    typeof payment?.balanceAfterSar === 'number'
      ? payment.balanceAfterSar
      : remainingBalanceYer
  );

  useEffect(() => {
    if (!payment) {
      setQrDataUrl('');
      return;
    }
    const payload = buildVoucherVerificationPayload(
      { ...payment, voucherNumber },
      schoolName
    );
    QRCode.toDataURL(payload, { width: 160, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [payment, schoolName, voucherNumber]);

  if (!payment) return null;

  const waHref = buildVoucherWhatsAppHref({
    guardianPhone: effectivePhone,
    schoolName,
    voucherNumber,
    studentName: payment.studentName,
    grade: payment.grade,
    academicYear: payment.academicYear,
    amountYer: payment.amountSar,
    remainingYer: effectiveRemaining,
    paymentMethodTitle: payment.paymentMethodTitle,
    paidAt: payment.paidAt,
    paidTime: payment.paidTime,
  });

  const handlePrint = () => {
    document.body.classList.toggle('print-thermal-voucher', format === 'thermal');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('print-thermal-voucher');
    }, 300);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto voucher-print-overlay"
      onClick={onClose}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-payment-voucher,
          #printable-payment-voucher * {
            visibility: visible;
          }
          #printable-payment-voucher {
            position: fixed;
            inset: 0;
            margin: 0 auto;
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
          }
          body.print-thermal-voucher #printable-payment-voucher {
            width: 80mm !important;
            max-width: 80mm !important;
            padding: 6mm !important;
            font-size: 11px !important;
          }
        }
      `}</style>

      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-light-surface-container-lowest rounded-2xl border border-light-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Top Modal Action Bar (hidden when printing) */}
        <div className="px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-light-primary" aria-hidden="true" />
            <span className="font-title text-title-sm text-light-on-surface">
              سند قبض رسمي رقم #{voucherNumber}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-light-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`px-3 py-1.5 font-label text-label-sm cursor-pointer ${
                  format === 'a4'
                    ? 'bg-light-primary text-white'
                    : 'bg-light-surface-container-lowest text-light-on-surface'
                }`}
              >
                A4 رسمي
              </button>
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`px-3 py-1.5 font-label text-label-sm cursor-pointer ${
                  format === 'thermal'
                    ? 'bg-light-primary text-white'
                    : 'bg-light-surface-container-lowest text-light-on-surface'
                }`}
              >
                إيصال حراري 80mm
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary text-white font-label text-label-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>طباعة السند / حفظ PDF</span>
            </button>

            {waHref && waHref !== '#' && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-label text-label-sm"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>إرسال السند عبر واتساب</span>
              </a>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق السند"
              className="w-8 h-8 rounded-lg border border-light-outline-variant flex items-center justify-center cursor-pointer hover:bg-light-surface-container"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Official Voucher Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex justify-center bg-light-surface-container-low/40">
          <div
            id="printable-payment-voucher"
            className={`w-full bg-white text-slate-900 border border-slate-300 rounded-xl p-5 sm:p-7 flex flex-col gap-5 shadow-sm ${
              format === 'thermal' ? 'max-w-[320px] text-xs gap-3 p-4' : ''
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo logoUrl={schoolLogoUrl} />
                <div className="flex flex-col min-w-0">
                  <h2 className={`font-headline text-slate-900 ${format === 'thermal' ? 'text-sm' : 'text-headline-sm'}`}>
                    {schoolName}
                  </h2>
                  <span className="font-body text-slate-600 text-body-sm">
                    سند قبض مالي رسمي — رسوم دراسية
                  </span>
                </div>
              </div>
              <div className="text-left shrink-0 flex flex-col gap-0.5 tabular-nums">
                <span className="font-label text-label-sm text-slate-500">رقم السند</span>
                <span className="font-mono font-bold text-slate-900 text-title-sm" dir="ltr">
                  #{voucherNumber}
                </span>
                <span className="font-body text-label-sm text-slate-600">
                  {payment.paidAt} {payment.paidTime ? `· ${payment.paidTime}` : ''}
                </span>
              </div>
            </div>

            {/* Key Amount Highlight */}
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3">
              <span className="font-title text-body-md text-emerald-950">
                المبلغ المستلم
              </span>
              <span className={`font-headline text-emerald-900 tabular-nums ${format === 'thermal' ? 'text-lg' : 'text-headline-md'}`}>
                {payment.amountSar.toLocaleString('en-US')} ر.ي
              </span>
            </div>

            {/* Structured Receipt Details */}
            <div className={`grid gap-2.5 border border-slate-200 rounded-lg p-3.5 ${format === 'thermal' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">اسم الطالب/ة</span>
                <span className="font-title text-slate-900">{payment.studentName}</span>
              </div>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">الصف / رقم الجلوس</span>
                <span className="font-body text-slate-900 tabular-nums">
                  {payment.grade} · {payment.seatNumber}
                </span>
              </div>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">العام الدراسي</span>
                <span className="font-body text-slate-900 tabular-nums">{payment.academicYear}</span>
              </div>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">طريقة الدفع</span>
                <span className="font-body text-slate-900">{payment.paymentMethodTitle}</span>
              </div>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">البيان / القسط</span>
                <span className="font-body text-slate-900">
                  {payment.installmentTitle || payment.receiptNote || 'دفعة من الرسوم الدراسية'}
                </span>
              </div>
              <div className="flex justify-between sm:flex-col gap-0.5">
                <span className="text-slate-500 font-label text-label-sm">الرصيد المتبقي بعد السداد</span>
                <span className="font-title text-slate-900 tabular-nums">
                  {effectiveRemaining.toLocaleString('en-US')} ر.ي
                </span>
              </div>
            </div>

            {/* Footer: Accountant Signature + Verification QR */}
            <div className="flex items-end justify-between gap-4 pt-3 border-t border-slate-200">
              <div className="flex flex-col gap-5 flex-1">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-slate-500">المحاسب / المستلم</span>
                  <span className="font-body text-body-sm text-slate-900">{payment.recordedBy}</span>
                </div>
                <div className="border-t border-dashed border-slate-400 pt-1 w-44 text-center font-label text-label-sm text-slate-500">
                  توقيع وختم المحاسب
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 shrink-0">
                {qrDataUrl && (
                  <img
                    src={qrDataUrl}
                    alt="رمز التحقق من السند"
                    className={`border border-slate-200 rounded p-1 bg-white ${format === 'thermal' ? 'w-20 h-20' : 'w-24 h-24'}`}
                  />
                )}
                <span className="font-label text-label-sm text-slate-500">QR للتحقق الرسمي</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
