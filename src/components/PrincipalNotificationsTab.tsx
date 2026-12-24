import React, { useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  ParentNotification,
  StudentFinanceSummary,
  StudentRecord,
} from '../types';
import { buildSmsHref, buildWhatsAppHref } from '../utils/themeDesign';

interface PrincipalNotificationsTabProps {
  token: string;
  schoolName: string;
  students: StudentRecord[];
  gradeOptions: string[];
  sectionOptions: string[];
  financeSummaries: Record<string, StudentFinanceSummary>;
  canCommunicateParents: boolean;
  onParentNoticesUpdated: (notices: ParentNotification[]) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

type TemplateKey = 'tuition_reminder' | 'results_published' | 'absence_alert' | 'custom';

const TEMPLATES: Record<
  TemplateKey,
  { label: string; title: string; category: ParentNotification['category']; body: string }
> = {
  tuition_reminder: {
    label: 'تذكير بقسط دراسي',
    title: 'تذكير بسداد الأقساط الدراسية',
    category: 'إداري',
    body: 'السلام عليكم ولي أمر الطالب {اسم_الطالب} (رقم الجلوس {رقم_الجلوس} - {الصف}) في {المدرسة}، نذكركم بأن الرصيد المتبقي من الرسوم الدراسية هو {المتبقي_مالي} ر.ي. شاكرين تعاونكم.',
  },
  results_published: {
    label: 'إعلان نشر النتائج',
    title: 'إعلان صدور النتائج الدراسية',
    category: 'أكاديمي',
    body: 'تهنئكم إدارة {المدرسة} بنشر نتائج الفصل الدراسي الحالي. يمكنكم الاستعلام فوراً عن نتيجة الطالب {اسم_الطالب} برقم الجلوس ({رقم_الجلوس}) عبر بوابة المدرسة.',
  },
  absence_alert: {
    label: 'تنبيه غياب / تأخر',
    title: 'إشعار متابعة الحضور والانضباط',
    category: 'حضور',
    body: 'ولي أمر الطالب {اسم_الطالب} ({الصف}) في {المدرسة}، نود إشعاركم بضرورة التواصل مع المرشد الطلابي لمتابعة انتظام حضور الطالب خلال هذا الأسبوع.',
  },
  custom: {
    label: 'رسالة مخصصة',
    title: 'إشعار إداري من المدرسة',
    category: 'إداري',
    body: 'عزيزي ولي أمر الطالب {اسم_الطالب} ({الصف})، تود إدارة {المدرسة} إعلامكم بالتالي: ',
  },
};

const VARIABLES = [
  '{اسم_الطالب}',
  '{رقم_الجلوس}',
  '{الصف}',
  '{المتبقي_مالي}',
  '{المدرسة}',
];

export const PrincipalNotificationsTab: React.FC<PrincipalNotificationsTabProps> = ({
  token,
  schoolName,
  students,
  gradeOptions,
  sectionOptions,
  financeSummaries,
  canCommunicateParents,
  onParentNoticesUpdated,
  onNotice,
  onError,
}) => {
  const [targetMode, setTargetMode] = useState<'single' | 'grade'>('single');
  const [selectedSeat, setSelectedSeat] = useState(students[0]?.seatNumber || '');
  const [selectedGrade, setSelectedGrade] = useState(gradeOptions[0] || '');
  const [selectedSection, setSelectedSection] = useState('all');

  const [templateKey, setTemplateKey] = useState<TemplateKey>('tuition_reminder');
  const [messageTitle, setMessageTitle] = useState(TEMPLATES.tuition_reminder.title);
  const [messageBody, setMessageBody] = useState(TEMPLATES.tuition_reminder.body);
  const [sendingPortal, setSendingPortal] = useState(false);

  const recipients = useMemo(() => {
    if (targetMode === 'single') {
      const match = students.find((s) => s.seatNumber === selectedSeat);
      return match ? [match] : [];
    }
    return students.filter((s) => {
      const gOk = !selectedGrade || s.grade === selectedGrade;
      const secOk = selectedSection === 'all' || s.classSection === selectedSection;
      return gOk && secOk;
    });
  }, [targetMode, students, selectedSeat, selectedGrade, selectedSection]);

  const interpolateMessage = (st: StudentRecord, raw: string) => {
    const remaining = financeSummaries[st.seatNumber]?.remainingSar ?? 0;
    return raw
      .replace(/\{اسم_الطالب\}/g, st.name)
      .replace(/\{رقم_الجلوس\}/g, st.seatNumber)
      .replace(/\{الصف\}/g, st.grade)
      .replace(/\{المتبقي_مالي\}/g, remaining.toLocaleString('en-US'))
      .replace(/\{المدرسة\}/g, schoolName);
  };

  const handleTemplateChange = (key: TemplateKey) => {
    setTemplateKey(key);
    setMessageTitle(TEMPLATES[key].title);
    setMessageBody(TEMPLATES[key].body);
  };

  const handleSendPortalNotices = async () => {
    if (recipients.length === 0 || !messageBody.trim()) {
      onError('يرجى تحديد المستلمين وكتابة نص الرسالة.');
      return;
    }
    setSendingPortal(true);
    try {
      let latestNotices: ParentNotification[] = [];
      for (const st of recipients) {
        const res = await apiFetch<{ parentNotices: ParentNotification[] }>(
          '/api/principal/notices',
          {
            method: 'POST',
            body: JSON.stringify({
              seatNumber: st.seatNumber,
              category: TEMPLATES[templateKey].category,
              title: messageTitle.trim() || TEMPLATES[templateKey].title,
              body: interpolateMessage(st, messageBody),
            }),
          },
          token
        );
        latestNotices = res.parentNotices;
      }
      onParentNoticesUpdated(latestNotices);
      onNotice(`تم إرسال الإشعار داخل بوابة أولياء الأمور إلى (${recipients.length}) طالب بنجاح.`);
    } catch (err) {
      if (err instanceof ApiError) onError(err.message);
    } finally {
      setSendingPortal(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="border-b border-light-outline-variant pb-3">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            مركز إشعارات واتساب والرسائل النصية (WhatsApp & SMS)
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant">
            اختر طالباً محدداً أو صفاً كاملاً، واختر القالب المناسب لإرسال الرسالة مباشرة عبر واتساب أو SMS مع تخصيص البيانات تلقائياً.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          {/* Targeting & Message Composer */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-2 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant self-start">
              <button
                type="button"
                onClick={() => setTargetMode('single')}
                className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer ${
                  targetMode === 'single'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                طالب محدد
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('grade')}
                className={`px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer ${
                  targetMode === 'grade'
                    ? 'bg-light-primary text-light-on-primary shadow-sm'
                    : 'text-light-on-surface-variant'
                }`}
              >
                صف / شعبة كاملة
              </button>
            </div>

            {targetMode === 'single' ? (
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">اختر الطالب وولي الأمر</span>
                <select
                  value={selectedSeat}
                  onChange={(e) => setSelectedSeat(e.target.value)}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                >
                  {students.map((st) => (
                    <option key={st.seatNumber} value={st.seatNumber}>
                      {st.name} ({st.seatNumber}) — ولي الأمر: {st.guardian.name} ({st.guardian.phone})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الصف الدراسي</span>
                  <select
                    value={selectedGrade}
                    onChange={(e) => setSelectedGrade(e.target.value)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    {gradeOptions.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الشعبة</span>
                  <select
                    value={selectedSection}
                    onChange={(e) => setSelectedSection(e.target.value)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="all">جميع الشعب</option>
                    {sectionOptions.map((sec) => (
                      <option key={sec} value={sec}>
                        شعبة {sec}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">قالب الرسالة الجاهز</span>
              <select
                value={templateKey}
                onChange={(e) => handleTemplateChange(e.target.value as TemplateKey)}
                className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              >
                {(Object.keys(TEMPLATES) as TemplateKey[]).map((k) => (
                  <option key={k} value={k}>
                    {TEMPLATES[k].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">عنوان الإشعار (للبوابة الداخلية)</span>
              <input
                type="text"
                value={messageTitle}
                onChange={(e) => setMessageTitle(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">نص الرسالة (يُخصص تلقائياً لكل طالب)</span>
              <textarea
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                className="px-3 py-2 rounded-lg border border-light-outline-variant"
              />
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                إدراج متغير:
              </span>
              {VARIABLES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMessageBody((prev) => `${prev} ${v}`.trim())}
                  className="px-2 py-1 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-label-sm text-light-primary hover:border-light-primary cursor-pointer"
                >
                  {v}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={!canCommunicateParents || sendingPortal || recipients.length === 0}
              onClick={() => void handleSendPortalNotices()}
              className="mt-1 inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                notifications_active
              </span>
              <span>
                {sendingPortal
                  ? 'جاري الحفظ...'
                  : `إرسال كإشعار داخل بوابة أولياء الأمور (${recipients.length})`}
              </span>
            </button>
          </div>

          {/* Direct WhatsApp & SMS Links Per Recipient */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-title text-title-md text-light-on-surface">
                قائمة المستلمين والإرسال المباشر ({recipients.length})
              </h3>
            </div>

            {recipients.length === 0 ? (
              <div className="p-gutter-lg rounded-lg border border-light-outline-variant bg-light-surface-container-low text-center font-body text-body-sm text-light-on-surface-variant">
                لا يوجد طلاب مطابقون للتصفية المحددة.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-1">
                {recipients.map((st) => {
                  const personalized = interpolateMessage(st, messageBody);
                  const phone = st.guardian.phone || st.studentPhone || '';
                  const waHref = buildWhatsAppHref(phone, personalized);
                  const smsHref = buildSmsHref(phone, personalized);
                  return (
                    <article
                      key={st.seatNumber}
                      className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-title text-title-sm text-light-on-surface">
                            {st.name} ·{' '}
                            <span className="text-light-primary tabular-nums">{st.seatNumber}</span>
                          </div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">
                            ولي الأمر: {st.guardian.name} ·{' '}
                            <span dir="ltr" className="tabular-nums">
                              {phone || 'لا يوجد رقم مسجل'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {phone ? (
                            <>
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm hover:opacity-90"
                              >
                                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                                  chat
                                </span>
                                <span>واتساب</span>
                              </a>
                              <a
                                href={smsHref}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary"
                              >
                                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                                  sms
                                </span>
                                <span>SMS</span>
                              </a>
                            </>
                          ) : (
                            <span className="font-label text-label-sm text-error">
                              أضف رقم جوال في ملف الطالب
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="p-2 rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                        {personalized}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
