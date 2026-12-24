import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type { StudentAdmissionApplication, StudentAdmissionStatus } from '../types';
import { buildWhatsAppHref } from '../utils/themeDesign';

interface PrincipalAdmissionsInboxProps {
  token: string;
  schoolName: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
}

const STATUS_LABELS: Record<StudentAdmissionStatus, string> = {
  new: 'طلب جديد',
  approved: 'مقبول',
  rejected: 'مرفوض',
};

export const PrincipalAdmissionsInbox: React.FC<PrincipalAdmissionsInboxProps> = ({
  token,
  schoolName,
  onNotice,
  onError,
  onPendingCountChange,
}) => {
  const [items, setItems] = useState<StudentAdmissionApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | StudentAdmissionStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAdmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        admissions: StudentAdmissionApplication[];
        pendingCount: number;
      }>('/api/principal/admissions', {}, token);
      setItems(res.admissions);
      onPendingCountChange?.(res.pendingCount);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'تعذر تحميل طلبات الالتحاق.');
    } finally {
      setLoading(false);
    }
  }, [token, onError, onPendingCountChange]);

  useEffect(() => {
    void loadAdmissions();
  }, [loadAdmissions]);

  const handleStatusUpdate = async (id: string, status: StudentAdmissionStatus) => {
    setBusyId(id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        admissions: StudentAdmissionApplication[];
        pendingCount: number;
      }>(
        `/api/principal/admissions/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
        token
      );
      setItems(res.admissions);
      onPendingCountChange?.(res.pendingCount);
      onNotice(
        status === 'approved'
          ? 'تم قبول طلب الالتحاق بنجاح.'
          : status === 'rejected'
            ? 'تم رفض طلب الالتحاق.'
            : 'تمت إعادة الطلب إلى حالة قيد المراجعة.'
      );
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'تعذر تحديث حالة الطلب.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = filter === 'all' ? items : items.filter((a) => a.status === filter);
  const counts = {
    all: items.length,
    new: items.filter((a) => a.status === 'new').length,
    approved: items.filter((a) => a.status === 'approved').length,
    rejected: items.filter((a) => a.status === 'rejected').length,
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            طلبات الالتحاق الجديدة — {schoolName}
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            استقبل طلبات التسجيل الواردة من بوابة المدرسة المستقلة، وتواصل مع أولياء الأمور عبر واتساب مباشرة.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAdmissions()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            refresh
          </span>
          <span>تحديث القائمة</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant self-start">
        {(
          [
            { id: 'all', label: `الكل (${counts.all})` },
            { id: 'new', label: `جديد (${counts.new})` },
            { id: 'approved', label: `مقبول (${counts.approved})` },
            { id: 'rejected', label: `مرفوض (${counts.rejected})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-md font-label text-label-sm tabular-nums cursor-pointer transition-colors ${
              filter === tab.id
                ? 'bg-light-primary text-light-on-primary shadow-sm'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-10 text-center font-body text-body-md text-light-on-surface-variant">
          جاري تحميل طلبات الالتحاق...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-10 text-center flex flex-col items-center gap-2">
          <span className="material-symbols-outlined text-display-sm text-light-outline" aria-hidden="true">
            inbox
          </span>
          <p className="font-title text-title-md text-light-on-surface">
            لا توجد طلبات التحاق ضمن هذا التصنيف حالياً
          </p>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            أي طلب جديد يُرسله أولياء الأمور من نموذج «طلب التحاق طالب جديد» في بوابة المدرسة سيظهر هنا فوراً.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((app) => {
            const waHref = buildWhatsAppHref(
              app.guardianPhone,
              `مرحباً ولي أمر الطالب ${app.studentName}، بخصوص طلب الالتحاق رقم (${app.referenceCode}) في ${schoolName} للصف (${app.gradeLevel}).`
            );
            return (
              <article
                key={app.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col">
                      <h3 className="font-title text-title-md text-light-on-surface">
                        {app.studentName}
                      </h3>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        {app.gradeLevel} · {app.referenceCode}
                      </span>
                    </div>
                    <span
                      className={`font-label text-label-sm shrink-0 ${
                        app.status === 'approved'
                          ? 'text-light-secondary'
                          : app.status === 'rejected'
                            ? 'text-error'
                            : 'text-light-primary'
                      }`}
                    >
                      {STATUS_LABELS[app.status]}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-light-outline-variant/60 font-body text-body-sm text-light-on-surface-variant">
                    <div>
                      <strong className="text-light-on-surface">المدرسة السابقة:</strong>{' '}
                      {app.previousSchool}
                    </div>
                    <div>
                      <strong className="text-light-on-surface">هاتف ولي الأمر:</strong>{' '}
                      <span dir="ltr" className="tabular-nums">
                        {app.guardianPhone}
                      </span>
                    </div>
                  </div>
                  {app.notes && (
                    <p className="font-body text-body-sm text-light-on-surface-variant bg-light-surface-container-low rounded-lg p-2.5">
                      {app.notes}
                    </p>
                  )}
                  <span className="font-body text-label-sm text-light-on-surface-variant tabular-nums">
                    تاريخ التقديم: {app.submittedAt.slice(0, 10)}
                    {app.reviewedBy ? ` · المراجع: ${app.reviewedBy}` : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant">
                  <button
                    type="button"
                    disabled={busyId === app.id || app.status === 'approved'}
                    onClick={() => void handleStatusUpdate(app.id, 'approved')}
                    className="px-3.5 py-2 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm disabled:opacity-45 cursor-pointer"
                  >
                    قبول الطلب
                  </button>
                  <button
                    type="button"
                    disabled={busyId === app.id || app.status === 'rejected'}
                    onClick={() => void handleStatusUpdate(app.id, 'rejected')}
                    className="px-3.5 py-2 rounded-lg border border-error text-error font-label text-label-sm disabled:opacity-45 cursor-pointer"
                  >
                    رفض
                  </button>
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low mr-auto"
                  >
                    <span className="material-symbols-outlined text-title-md text-[#16A34A]" aria-hidden="true">
                      chat
                    </span>
                    <span>تواصل واتساب</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
