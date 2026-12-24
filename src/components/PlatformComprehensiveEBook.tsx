import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { SubscriptionPlanConfig } from '../types';
import { BrandLogo } from './BrandLogo';
import {
  ArchitectureDiagramSvg,
  AssessmentEquationSvg,
  BackupSecurityDiagramSvg,
  ErrorProofControlSvg,
  InteractiveWhiteboardSvg,
  LiveKitLowBandwidthSvg,
  NavigationUxDiagramSvg,
  OnboardingFlowDiagramSvg,
  StudentIdQrDiagramSvg,
  SubdomainIsolationSvg,
} from './ebook/EBookDiagrams';

export interface PlatformComprehensiveEBookProps {
  isOpen: boolean;
  onClose: () => void;
  platformName?: string;
  platformTagline?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  contactAddress?: string;
  supportEmail?: string;
  supportPhone?: string;
  plans?: SubscriptionPlanConfig[];
}

const TOTAL_PAGES = 25;

const TOC_ENTRIES: Array<{ page: number; title: string; section: string }> = [
  { page: 1, title: 'صفحة الغلاف الرسمية', section: 'المقدمة' },
  { page: 2, title: 'فهرس المحتويات التفصيلي', section: 'المقدمة' },
  { page: 3, title: 'الرؤية العامة والبنية السحابية للمنصة', section: 'الأساس المعماري' },
  { page: 4, title: 'نظام التنقل الحديث وتجربة المستخدم', section: 'الواجهة والتجربة' },
  { page: 5, title: 'الصفحة الرئيسية وبوابة الزوار والتسويق', section: 'البوابة العامة' },
  { page: 6, title: 'رحلة تسجيل واعتماد المدارس الجديدة', section: 'التأسيس والانضمام' },
  { page: 7, title: 'لوحة تحكم مالك المنصة — التصميم والمحتوى', section: 'إدارة المنصة' },
  { page: 8, title: 'لوحة تحكم مالك المنصة — الباقات والمدفوعات وتهيئة الإطلاق', section: 'إدارة المنصة' },
  { page: 9, title: 'البوابات المستقلة والنطاقات الفرعية للمدارس', section: 'الهوية المستقلة' },
  { page: 10, title: 'لوحة مدير المدرسة — التأسيس والشؤون التعليمية', section: 'الإدارة المدرسية' },
  { page: 11, title: 'الجدول الدراسي الأسبوعي والبطاقة المدرسية الذكية', section: 'الأدوات اليومية' },
  { page: 12, title: 'إدارة المعلمين ومصفوفة الصلاحيات الدقيقة', section: 'الصلاحيات والحوكمة' },
  { page: 13, title: 'نظام الواجبات والاختبارات الإلكترونية القصيرة', section: 'التعلم والتقويم' },
  { page: 14, title: 'الفصول الافتراضية والبث المباشر منخفض الاستهلاك', section: 'التعليم عن بُعد' },
  { page: 15, title: 'أدوات التفاعل وضبط الصف المباشر', section: 'التعليم عن بُعد' },
  { page: 16, title: 'نظام التقييم والمحصلة الثلاثية (٢٠ + ٣٠ = ٥٠ درجة)', section: 'الكنترول والدرجات' },
  { page: 17, title: 'نظام الكنترول والرصد الخالي من الأخطاء', section: 'الكنترول والدرجات' },
  { page: 18, title: 'الأرشفة الأكاديمية والسجل التاريخي للطلاب', section: 'الأرشيف والسجلات' },
  { page: 19, title: 'بوابة النتائج والشهادات وأوائل الطلبة', section: 'النتائج والتقارير' },
  { page: 20, title: 'الإدارة المالية والرسوم الدراسية والأقساط', section: 'الشؤون المالية' },
  { page: 21, title: 'مركز الإشعارات عبر الواتساب والرسائل النصية', section: 'التواصل الأسري' },
  { page: 22, title: 'دليل لوحة تحكم الطالب الشامل', section: 'بوابات المستفيدين' },
  { page: 23, title: 'دليل لوحة تحكم ولي الأمر الشامل', section: 'بوابات المستفيدين' },
  { page: 24, title: 'الأمان وعزل البيانات والنسخ الاحتياطي السحابي والمحلي', section: 'الأمن والاستمرارية' },
  { page: 25, title: 'خطة البدء السريع والأسئلة الشائعة والتواصل', section: 'الختام' },
];

interface EBookPageShellProps {
  pageNumber: number;
  chapterBadge: string;
  title: string;
  subtitle?: string;
  platformName: string;
  primaryColor: string;
  accentColor: string;
  children: React.ReactNode;
}

const EBookPageShell: React.FC<EBookPageShellProps> = ({
  pageNumber,
  chapterBadge,
  title,
  subtitle,
  platformName,
  primaryColor,
  accentColor,
  children,
}) => (
  <article
    className="ebook-page bg-white rounded-xl border border-slate-200 shadow-md p-6 sm:p-9 flex flex-col justify-between gap-4 min-h-[1040px] text-slate-900 relative"
    dir="rtl"
  >
    {/* الترويسة العلوية الثابتة */}
    <div>
      <header className="flex items-center justify-between border-b-2 pb-2.5 mb-5" style={{ borderColor: primaryColor }}>
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-6 rounded-sm inline-block shrink-0"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
          <span className="font-title text-sm font-extrabold" style={{ color: primaryColor }}>
            {platformName}
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-xs font-semibold text-slate-600">
            الدليل الموسوعي الشامل للوظائف والأنظمة
          </span>
        </div>
        <span
          className="px-2.5 py-0.5 rounded text-[11px] font-bold text-white shrink-0"
          style={{ backgroundColor: primaryColor }}
        >
          {chapterBadge}
        </span>
      </header>

      {/* عنوان الفصل */}
      <div className="mb-4">
        <h2
          className="font-display text-xl sm:text-2xl font-extrabold leading-snug"
          style={{ color: primaryColor }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {/* محتوى الصفحة */}
      <div className="flex flex-col gap-3.5 text-[12.5px] leading-relaxed text-slate-800">
        {children}
      </div>
    </div>

    {/* التذييل والترقيم السفلي */}
    <footer className="flex items-center justify-between border-t border-slate-200 pt-2.5 mt-4 text-[11px] text-slate-500">
      <span className="font-semibold text-slate-600">
        {platformName} — الطبعة العربية الرسمية ٢٠٢٦
      </span>
      <span className="font-bold tabular-nums px-2.5 py-0.5 rounded bg-slate-100 text-slate-800">
        صفحة {pageNumber} من {TOTAL_PAGES}
      </span>
    </footer>
  </article>
);

const InfoCard: React.FC<{
  heading: string;
  body: string;
  accentColor: string;
}> = ({ heading, body, accentColor }) => (
  <div
    className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 flex flex-col gap-1 border-r-4"
    style={{ borderRightColor: accentColor }}
  >
    <h3 className="font-title text-[13px] font-bold text-slate-900">{heading}</h3>
    <p className="text-[11.5px] text-slate-700 leading-relaxed">{body}</p>
  </div>
);

const HighlightBanner: React.FC<{
  title: string;
  text: string;
  primaryColor: string;
}> = ({ title, text, primaryColor }) => (
  <div
    className="rounded-lg px-4 py-3 text-white flex flex-col gap-0.5"
    style={{ backgroundColor: primaryColor }}
  >
    <span className="font-title text-[12.5px] font-extrabold text-teal-200">{title}</span>
    <p className="text-[11.5px] leading-relaxed text-slate-100">{text}</p>
  </div>
);

const BulletList: React.FC<{ items: string[]; accentColor: string }> = ({ items, accentColor }) => (
  <ul className="flex flex-col gap-1.5 pr-1">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2 text-[12px] text-slate-800 leading-relaxed">
        <span
          className="mt-1.5 w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

export const PlatformComprehensiveEBook: React.FC<PlatformComprehensiveEBookProps> = ({
  isOpen,
  onClose,
  platformName = 'منصة نجاح التعليمية',
  platformTagline = 'المنظومة السحابية المتكاملة لإدارة المدارس الذكية، الفصول الافتراضية، الكنترول، والنتائج الإلكترونية — مهيأة بالكامل للمدارس اليمنية والعربية.',
  logoUrl,
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
  contactAddress = 'صنعاء — شارع حدة، الجمهورية اليمنية',
  supportEmail = 'support@najah-edu.ye',
  supportPhone = '+967 770 099 441',
  plans = [],
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-ebook');
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('afterprint', handleAfterPrint);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('printing-ebook');
      window.removeEventListener('afterprint', handleAfterPrint);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handlePrintPdf = () => {
    document.body.classList.add('printing-ebook');
    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const defaultPlans = [
    { name: 'باقة الانطلاقة', audience: 'للمدارس الصغيرة والمعاهد (حتى ١٥٠ طالباً)', price: '٤٥,٠٠٠ ر.ي / شهرياً' },
    { name: 'باقة التميز', audience: 'للمدارس الأهلية المتوسطة (حتى ٥٠٠ طالب)', price: '٩٥,٠٠٠ ر.ي / شهرياً' },
    { name: 'الباقة المؤسسية', audience: 'للمجمعات التعليمية والمدارس الكبرى (بلا حدود)', price: '١٨٠,٠٠٠ ر.ي / شهرياً' },
  ];

  const displayedPlans =
    plans.length > 0
      ? plans.slice(0, 3).map((p) => ({
          name: p.name,
          audience: p.targetAudience || (p.unlimitedStudents ? 'عدد طلاب غير محدود' : `حتى ${p.maxStudents} طالب`),
          price: `${Number(p.priceSar || 0).toLocaleString('ar-YE')} ر.ي / ${p.durationLabel}`,
        }))
      : defaultPlans;

  return createPortal(
    <div
      id="platform-ebook-modal-backdrop"
      className="fixed inset-0 z-[95] bg-slate-950/80 backdrop-blur-xs overflow-y-auto flex justify-center p-2 sm:p-6"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[840px] flex flex-col gap-5 my-auto">
        {/* شريط المعاينة العلوي — يختفي تلقائياً عند الطباعة */}
        <div
          className="no-print sticky top-2 z-30 flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-xl"
          dir="rtl"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg text-white flex items-center justify-center shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <span className="material-symbols-outlined text-xl" aria-hidden="true">
                auto_stories
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-title text-sm font-extrabold text-slate-900 truncate">
                الدليل الموسوعي الشامل — {platformName}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                كتاب إلكتروني مطبوع من ٢٥ صفحة بمقاس رسمي — جاهز للطباعة والحفظ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-white font-label text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                picture_as_pdf
              </span>
              <span>حفظ الكتاب كملف PDF / طباعة</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 font-label text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                close
              </span>
              <span>إغلاق المعاينة</span>
            </button>
          </div>
        </div>

        {/* وثيقة الكتاب الإلكتروني: 25 صفحة A4 متتالية */}
        <div id="platform-ebook-document" className="flex flex-col gap-6" dir="rtl">
          {/* ================ الصفحة 1: صفحة الغلاف الرسمية ================ */}
          <article
            className="ebook-page rounded-xl border border-slate-200 shadow-lg overflow-hidden flex flex-col justify-between p-8 sm:p-12 text-white relative min-h-[1040px]"
            style={{
              background: `linear-gradient(155deg, ${primaryColor} 0%, #0F172A 58%, ${accentColor} 100%)`,
            }}
            dir="rtl"
          >
            {/* زخرفة هندسية */}
            <svg
              viewBox="0 0 600 840"
              className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
              aria-hidden="true"
            >
              <circle cx="95" cy="140" r="180" fill="none" stroke="#FFFFFF" strokeWidth="2" />
              <circle cx="95" cy="140" r="120" fill="none" stroke="#5EEAD4" strokeWidth="2" />
              <polygon points="600,560 320,840 600,840" fill="#5EEAD4" />
              <line x1="0" y1="620" x2="600" y2="260" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="8 8" />
              <rect x="40" y="720" width="90" height="90" fill="none" stroke="#FFFFFF" strokeWidth="1.5" transform="rotate(20 85 765)" />
            </svg>

            {/* رأس الغلاف */}
            <div className="relative z-10 flex items-center justify-between border-b border-white/25 pb-6">
              <div className="flex items-center gap-4">
                <div className="bg-white p-2.5 rounded-2xl shadow-md">
                  <BrandLogo logoUrl={logoUrl} size="md" />
                </div>
                <div>
                  <span className="block font-display text-2xl font-extrabold">{platformName}</span>
                  <span className="block text-sm text-teal-200 font-semibold">
                    الإصدار الموسوعي المعتمد — الطبعة الرابعة (٢٠٢٦)
                  </span>
                </div>
              </div>
              <span className="px-3.5 py-1.5 rounded-lg bg-white/15 border border-white/25 text-xs font-bold">
                ٢٥ صفحة مرجعية
              </span>
            </div>

            {/* وسط الغلاف */}
            <div className="relative z-10 flex flex-col gap-6 my-auto py-10 max-w-2xl">
              <div className="inline-flex items-center gap-2 self-start px-4 py-1.5 rounded-lg bg-teal-400/20 border border-teal-200/40 text-teal-200 text-xs font-bold">
                <span>كتاب إلكتروني تعليمي ومرجع تشغيلي متكامل</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-extrabold leading-[1.35]">
                الدليل الموسوعي الشامل: شرح كافة وظائف ومميزات وأنظمة منصة نجاح التعليمية
              </h1>

              <p className="text-base sm:text-lg text-slate-100/95 leading-loose border-r-4 border-teal-300 pr-4">
                دليل عملي مصوّر ومفصّل يشرح تهيئة المنصة للمدارس اليمنية والعربية، بدءاً من إدارة الاشتراكات والبوابات المستقلة، مروراً بالفصول الافتراضية والكنترول الثلاثي، وصولاً إلى الإدارة المالية والأمان والنسخ الاحتياطي.
              </p>

              <p className="text-sm text-slate-200/90 leading-relaxed">{platformTagline}</p>

              {/* بطاقات أبرز المؤشرات */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                {[
                  { value: '٢٠ + ٣٠', label: 'معادلة الفصل الدراسي' },
                  { value: '١٠٠٪', label: 'دعم عربي من اليمين لليسار' },
                  { value: '٨٠٪ أقل', label: 'توفير بيانات البث المباشر' },
                  { value: 'ر.ي', label: 'تهيئة كاملة لليمن' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-white/12 border border-white/25 p-3.5 text-center"
                  >
                    <div className="font-display text-xl font-extrabold text-teal-200 tabular-nums">
                      {stat.value}
                    </div>
                    <div className="text-[11px] text-white/90 mt-1">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* تذييل الغلاف */}
            <div className="relative z-10 border-t border-white/25 pt-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-100">
              <div className="flex flex-col gap-1">
                <span className="font-bold text-teal-200">بيانات التواصل والدعم الفني</span>
                <span>{contactAddress}</span>
                <span>
                  الهاتف: {supportPhone} — البريد: {supportEmail}
                </span>
              </div>
              <div className="text-left">
                <span className="block font-bold">رقم الإصدار: ٤٫٠ — ٢٠٢٦</span>
                <span className="block text-teal-200 mt-1 font-bold">صفحة ١ من ٢٥</span>
              </div>
            </div>
          </article>

          {/* ================ الصفحة 2: فهرس المحتويات التفصيلي ================ */}
          <EBookPageShell
            pageNumber={2}
            chapterBadge="فهرس الكتاب"
            title="فهرس المحتويات التفصيلي"
            subtitle="خريطة مرجعية دقيقة تتيح لإدارات المدارس والمعلمين وأولياء الأمور الوصول السريع إلى كل فصل من فصول الدليل الـ ٢٥."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[TOC_ENTRIES.slice(0, 13), TOC_ENTRIES.slice(13)].map((column, colIdx) => (
                <table key={colIdx} className="w-full border-collapse border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="text-white" style={{ backgroundColor: colIdx === 0 ? primaryColor : accentColor }}>
                      <th className="p-2 text-right border border-slate-300">الفصل وموضوع الصفحة</th>
                      <th className="p-2 text-center border border-slate-300 w-16">الصفحة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {column.map((row) => (
                      <tr key={row.page} className="even:bg-slate-50">
                        <td className="px-2 py-2 border border-slate-200">
                          <div className="font-bold text-slate-900">{row.title}</div>
                          <div className="text-[10px] text-slate-500">{row.section}</div>
                        </td>
                        <td className="px-2 py-2 border border-slate-200 text-center font-extrabold tabular-nums" style={{ color: primaryColor }}>
                          {row.page}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>

            <HighlightBanner
              title="كيف تستخدم هذا الدليل الموسوعي؟"
              text="صُمّم كل فصل في صفحة مستقلة متكاملة يمكن طباعتها أو مشاركتها مباشرة مع فريق المدرسة. نوصي بالبدء بقراءة الفصول (٣–٦) لفهم الرؤية والبنية، ثم الفصول (١٠–١٩) لتدريب الإدارة والمعلمين والكنترول، وأخيراً الفصول (٢٠–٢٥) للتشغيل المالي والتواصل والأمان."
              primaryColor={primaryColor}
            />

            <div className="grid grid-cols-3 gap-3 mt-1">
              <InfoCard heading="الجهات المستفيدة" body="مالك المنصة، مدراء المدارس، فرق الكنترول، المعلمون، الطلاب، وأولياء الأمور." accentColor={accentColor} />
              <InfoCard heading="الملاءمة المحلية" body="مهيأة بالكامل لسلّم الصفوف اليمني، العملة المحلية، ومحافظ الدفع المعتمدة." accentColor={primaryColor} />
              <InfoCard heading="التصميم للطباعة" body="مضبوطة بمقاس الورق القياسي مع فواصل صفحات دقيقة وترويسة وتذييل ثابتين." accentColor={accentColor} />
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 3: الرؤية العامة والبنية السحابية ================ */}
          <EBookPageShell
            pageNumber={3}
            chapterBadge="الفصل ٣"
            title="الرؤية العامة والبنية السحابية للمنصة"
            subtitle="تحويل المؤسسات التعليمية إلى منظومات ذكية سحابية سريعة وآمنة تخدم مئات المدارس في وقت واحد دون تداخل للبيانات."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              تأسست <strong>{platformName}</strong> لتقديم حلٍّ تعليميّ سحابيٍّ متكامل يجمع بين سهولة الاستخدام وقوة الأنظمة الإدارية والأكاديمية المتقدمة. تعتمد المنصة على بنية <strong>متعددة المدارس (السحابة المشتركة المعزولة)</strong> بحيث تعمل كل مدرسة ضمن بيئتها المستقلة تماماً مع الاستفادة الفورية من التحديثات والتحسينات المركزية.
            </p>

            <ArchitectureDiagramSvg primaryColor={primaryColor} accentColor={accentColor} />

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-44">الركيزة المعمارية</th>
                  <th className="p-2 text-right border border-slate-300">الوصف التشغيلي</th>
                  <th className="p-2 text-right border border-slate-300 w-44">الأثر المباشر للمدرسة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">العزل الكامل للبيانات</td>
                  <td className="p-2 border border-slate-200">كل سجل طالب أو درجة أو فاتورة يُربط بمعرّف المدرسة الخاص به على مستوى الخادم.</td>
                  <td className="p-2 border border-slate-200">حماية تامة للخصوصية ومنع أي تسريب بين المدارس.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">ثنائية اللغة والاتجاه</td>
                  <td className="p-2 border border-slate-200">اللغة العربية هي الأساس من اليمين إلى اليسار مع إمكانية التبديل الفوري للإنجليزية.</td>
                  <td className="p-2 border border-slate-200">مناسبة للمدارس الأهلية والعالمية وثنائية اللغة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">السرعة مع الإنترنت الضعيف</td>
                  <td className="p-2 border border-slate-200">واجهات خفيفة متجاوبة وتخزين مؤقت ذكي يعمل بسلاسة على الجوالات وشبكات الجيل الثالث.</td>
                  <td className="p-2 border border-slate-200">وصول مستمر للطلاب وأولياء الأمور دون انقطاع.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">قواعد بيانات سحابية موثوقة</td>
                  <td className="p-2 border border-slate-200">حفظ متزامن للسجلات مع طبقة نسخ احتياطي محلي وسحابي معزول لكل مدرسة.</td>
                  <td className="p-2 border border-slate-200">استمرارية العمل واسترجاع فوري عند الحاجة.</td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-3">
              <InfoCard heading="رؤيتنا التعليمية" body="تمكين كل مدرسة عربية ويمنية من امتلاك منظومة رقمية متكاملة خلال دقائق، دون الحاجة لشراء خوادم مكلفة أو توظيف فرق صيانة متخصصة." accentColor={accentColor} />
              <InfoCard heading="تجربة موحدة عبر جميع الأجهزة" body="يعمل النظام بنفس الكفاءة على أجهزة الحاسوب المكتبية، الأجهزة اللوحية، والهواتف الذكية بمختلف أحجام شاشاتها دون الحاجة لتثبيت تطبيقات معقدة." accentColor={primaryColor} />
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 4: نظام التنقل الحديث وتجربة المستخدم ================ */}
          <EBookPageShell
            pageNumber={4}
            chapterBadge="الفصل ٤"
            title="نظام التنقل الحديث وتجربة المستخدم"
            subtitle="هندسة واجهات ذكية تقضي على تكدّس التبويبات وتمنح كل مستخدم وصولاً فورياً إلى مهامه اليومية."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              أُعيد تصميم جميع لوحات التحكم في المنصة (المالك، المدير، المعلم، الطالب، وولي الأمر) باستخدام <strong>هيكل تنقل موحد</strong> يفصل الوظائف في مجموعات منطقية واضحة، مما يختصر وقت التدريب ويجعل العمل اليومي سلساً ومريحاً للعين.
            </p>

            <NavigationUxDiagramSvg primaryColor={primaryColor} accentColor={accentColor} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <InfoCard
                heading="القائمة الجانبية القابلة للطي"
                body="تظهر على الحاسوب في الجهة اليمنى (في الوضع العربي) وتجمع الأقسام ضمن فئات واضحة مع شارات عدد التنبيهات وإمكانية طيّها لتوسيع مساحة العمل."
                accentColor={primaryColor}
              />
              <InfoCard
                heading="الشريط السفلي السريع للجوال"
                body="على الهواتف الذكية يظهر شريط سفلي ثابت يضم أهم أربعة إجراءات يومية بالإضافة إلى زر «القائمة الكاملة» الذي يفتح الدرج الجانبي المنزلق."
                accentColor={accentColor}
              />
              <InfoCard
                heading="الترويسة التنفيذية والإجراءات السريعة"
                body="تعرض الترويسة العلوية شارة دور المستخدم، اسم المدرسة، جرس الإشعارات، مبدّل اللغة، وقائمة «إجراءات سريعة» للوصول بضغطة واحدة."
                accentColor={primaryColor}
              />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: accentColor }}>
                  <th className="p-2 text-right border border-slate-300">عنصر الواجهة</th>
                  <th className="p-2 text-right border border-slate-300">السلوك على الحاسوب</th>
                  <th className="p-2 text-right border border-slate-300">السلوك على الهاتف الذكي</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">التنقل بين الأقسام</td>
                  <td className="p-2 border border-slate-200">قائمة جانبية يمنى مصنفة وقابلة للطي</td>
                  <td className="p-2 border border-slate-200">شريط سفلي سريع مع درج منزلق كامل</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">مقاسات أزرار اللمس</td>
                  <td className="p-2 border border-slate-200">ارتفاع مريح وخطوط عربية واضحة ومتباينة</td>
                  <td className="p-2 border border-slate-200">حد أدنى مريح للمس لمنع الضغط الخاطئ</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">عرض الجداول والشهادات</td>
                  <td className="p-2 border border-slate-200">توزيع كامل متوازن بدون قصّ للأعمدة</td>
                  <td className="p-2 border border-slate-200">تنسيق مضغوط بدون تمرير أفقي مزعج</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 5: الصفحة الرئيسية وبوابة الزوار ================ */}
          <EBookPageShell
            pageNumber={5}
            chapterBadge="الفصل ٥"
            title="الصفحة الرئيسية وبوابة الزوار والتسويق"
            subtitle="واجهة تجارية احترافية تعرّف بالمنصة، تعرض الفيديو التفاعلي بالصوت العربي، وتستقبل طلبات تسجيل المدارس الجديدة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              تجمع الصفحة الرئيسية بين الطابع التسويقي الجذاب والوظائف الخدمية المباشرة للطلاب وأولياء الأمور والمدارس الراغبة في الاشتراك. جميع أقسامها قابلة للتعديل والتخصيص بالكامل من لوحة تحكم مالك المنصة دون كتابة سطر برمجي واحد.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-44">القسم</th>
                  <th className="p-2 text-right border border-slate-300">المحتوى والوظيفة الرئيسية</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">القسم الترحيبي الرئيسي</td>
                  <td className="p-2 border border-slate-200">العنوان التسويقي، الوصف الموجز، أزرار الدعوة للتسجيل والاستعلام عن النتائج، وزر تحميل هذا الكتاب الإلكتروني.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">مشغل الفيديو التعريفي</td>
                  <td className="p-2 border border-slate-200">فيديو موشن جرافيكس مدمج بالكامل (٩٠ ثانية و٨ مشاهد) مع تعليق صوتي عربي متزامن، ترجمة نصية فورية، وشريط تقدم وفصول قابلة للنقر.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">شريط الإعلانات والأخبار</td>
                  <td className="p-2 border border-slate-200">عرض الإعلانات الرسمية ومواعيد صدور النتائج والعروض الترويجية للمدارس الجديدة بأسلوب تفاعلي متجدد.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">مميزات المنصة</td>
                  <td className="p-2 border border-slate-200">بطاقات منظمة تبرز قوة البث المباشر، البوابات المستقلة، الأرشفة، العزل والخصوصية، المالية، وإشعارات الواتساب.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">باقات الاشتراك والأسعار</td>
                  <td className="p-2 border border-slate-200">جدول باقات مرن بالريال اليمني يوضح السقف الاستيعابي والمميزات مع زر اختيار مباشر ينقل إلى نموذج التسجيل.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الاستعلام الفوري والأوائل</td>
                  <td className="p-2 border border-slate-200">محرك بحث فوري برقم الجلوس ولوحة شرف أعلى خمسة طلاب متفوقين لكل صف دراسي.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الأسئلة الشائعة والتواصل</td>
                  <td className="p-2 border border-slate-200">إجابات واضحة على استفسارات المدارس بالإضافة إلى أيقونات التواصل الاجتماعي وروابط الدعم المباشر.</td>
                </tr>
              </tbody>
            </table>

            <HighlightBanner
              title="ميزة الفيديو التفاعلي بدون روابط خارجية"
              text="يعمل الفيديو التعريفي داخل المتصفح مباشرة بدون الاعتماد على منصات فيديو خارجية قد تكون محجوبة أو بطيئة، مع إمكانية رفع ملف صوتي خاص من لوحة تحكم مالك المنصة في أي وقت."
              primaryColor={accentColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 6: رحلة تسجيل واعتماد المدارس ================ */}
          <EBookPageShell
            pageNumber={6}
            chapterBadge="الفصل ٦"
            title="رحلة تسجيل واعتماد المدارس الجديدة"
            subtitle="مسار رقمي مبسط يبدأ من تعبئة نموذج الانضمام في الصفحة الرئيسية وينتهي بتشغيل المدرسة بكامل خصائصها في دقائق."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <OnboardingFlowDiagramSvg primaryColor={primaryColor} accentColor={accentColor} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard
                heading="أولاً: بيانات المدرسة والمدير"
                body="يدخل المتقدم اسم المدرسة الرسمي، النطاق الفرعي المقترح، اسم مدير المدرسة، بريده الإلكتروني، رقم الجوال اليمني (+٩٦٧)، وكلمة مرور قوية."
                accentColor={primaryColor}
              />
              <InfoCard
                heading="ثانياً: الباقة وإثبات السداد"
                body="يختار الباقة المناسبة لحجم مدرسته ووسيلة الدفع المحلية (مثل الكريمي جوال، جوالي، ون كاش، أو التحويل البنكي) ثم يدخل رقم المرجع ويرفق صورة الإيصال."
                accentColor={accentColor}
              />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-36">حالة الطلب</th>
                  <th className="p-2 text-right border border-slate-300">ما يحدث في النظام</th>
                  <th className="p-2 text-right border border-slate-300 w-44">الإجراء التالي</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold text-amber-700">قيد المراجعة</td>
                  <td className="p-2 border border-slate-200">يصل الطلب فوراً إلى جرس الإشعارات في لوحة مالك المنصة مع تفاصيل الباقة والإيصال المرفق.</td>
                  <td className="p-2 border border-slate-200">فحص المبلغ والمرجع البنكي.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold text-emerald-700">مقبول ومفعّل</td>
                  <td className="p-2 border border-slate-200">ينشئ النظام بيئة المدرسة المعزولة ونطاقها الفرعي وحساب مديرها آلياً ويُفعّل اشتراكها.</td>
                  <td className="p-2 border border-slate-200">دخول المدير وبدء التأسيس.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold text-rose-700">مرفوض مع السبب</td>
                  <td className="p-2 border border-slate-200">تُحفظ ملاحظة سبب الرفض (مثل نقص بيانات التحويل) دون إنشاء أي بيانات وهمية.</td>
                  <td className="p-2 border border-slate-200">تصحيح الطلب وإعادة إرساله.</td>
                </tr>
              </tbody>
            </table>

            <BulletList
              accentColor={accentColor}
              items={[
                'التحقق التلقائي من عدم تكرار النطاق الفرعي أو البريد الإلكتروني قبل قبول الطلب.',
                'توليد كلمة مرور مشفّرة لحساب مدير المدرسة مع احترام جدار الخصوصية التام بعد التأسيس.',
                'إمكانية إضافة المدرسة يدوياً ومباشرة من داخل لوحة المالك عبر زر الإجراءات السريعة.',
              ]}
            />
          </EBookPageShell>

          {/* ================ الصفحة 7: لوحة تحكم مالك المنصة (الجزء الأول) ================ */}
          <EBookPageShell
            pageNumber={7}
            chapterBadge="الفصل ٧"
            title="لوحة تحكم مالك المنصة — التصميم والمحتوى"
            subtitle="تحكم مركزي مرن في الهوية البصرية، ترتيب أقسام الواجهة الرئيسية، الإعلانات الترويجية، وقنوات التواصل الرسمية."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              يتمتع مالك المنصة بمحرر بصري شامل داخل قسم <strong>«تخصيص الواجهة والتسويق»</strong> يمكّنه من تحديث كل تفصيل يراه الزوار فورياً دون الحاجة لتعديل الشيفرة البرمجية أو إعادة تشغيل الخادم.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="محرر الألوان والخطوط والهوية" body="تغيير اسم المنصة، الشعار، اللون الأساسي واللون الثانوي، نمط الحواف (حاد، متوسط، مستدير)، ونمط تخطيط القسم الترحيبي." accentColor={primaryColor} />
              <InfoCard heading="إدارة وترتيب الأقسام" body="إظهار أو إخفاء أي قسم في الصفحة الرئيسية وإعادة ترتيب ظهورها للأعلى والأسفل مع إمكانية إضافة أقسام محتوى مخصصة." accentColor={accentColor} />
              <InfoCard heading="إدارة الإعلانات والكتيب والفيديو" body="إضافة وتعديل الإعلانات الترويجية، رفع ملف صوتي مخصص للفيديو التعريفي، وإدراج رابط إضافي للكتيب الإلكتروني عند الحاجة." accentColor={accentColor} />
              <InfoCard heading="روابط التواصل الاجتماعي" body="إدارة روابط واتساب، منصة إكس، تيليجرام، يوتيوب، فيسبوك، إنستغرام، البريد الإلكتروني، والهاتف الموحد مع تفعيل أو تعطيل كل قناة." accentColor={primaryColor} />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">الفئة في قائمة المالك</th>
                  <th className="p-2 text-right border border-slate-300">المحتويات والوظائف الرئيسية</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الرئيسية والإحصائيات</td>
                  <td className="p-2 border border-slate-200">مؤشرات المدارس النشطة، إجمالي الطلاب، الطلبات المعلقة، والإيراد الشهري.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">إدارة المدارس والطلبات</td>
                  <td className="p-2 border border-slate-200">اعتماد طلبات الانضمام، دليل المدارس، ترقية الباقات، التعليق، والنطاقات الفرعية.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الباقات والمدفوعات</td>
                  <td className="p-2 border border-slate-200">الباقات التجارية وطرق الدفع المحلية في اليمن وإعدادات العملات.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">تخصيص الواجهة والتسويق</td>
                  <td className="p-2 border border-slate-200">محرر التصميم، النصوص التسويقية، الأسئلة الشائعة، الإعلانات، والفيديو.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">النظام والنسخ الاحتياطي</td>
                  <td className="p-2 border border-slate-200">النسخ الاحتياطي المعزول، طلبات استعادة المدراء، التدقيق، وتهيئة الإطلاق.</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 8: لوحة تحكم مالك المنصة (الجزء الثاني) ================ */}
          <EBookPageShell
            pageNumber={8}
            chapterBadge="الفصل ٨"
            title="لوحة تحكم مالك المنصة — الباقات والمدفوعات وتهيئة الإطلاق"
            subtitle="إدارة مرنة للباقات، تفعيل طرق الدفع المحلية في اليمن، وتصفية البيانات التجريبية بضغطة زر واحدة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <h3 className="font-title text-sm font-extrabold" style={{ color: primaryColor }}>
              أولاً: هيكل باقات الاشتراك المعتمدة (بالريال اليمني)
            </h3>
            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">اسم الباقة</th>
                  <th className="p-2 text-right border border-slate-300">الفئة المستهدفة</th>
                  <th className="p-2 text-center border border-slate-300">السعر المرجعي</th>
                </tr>
              </thead>
              <tbody>
                {displayedPlans.map((pl) => (
                  <tr key={pl.name} className="even:bg-slate-50">
                    <td className="p-2 border border-slate-200 font-bold">{pl.name}</td>
                    <td className="p-2 border border-slate-200">{pl.audience}</td>
                    <td className="p-2 border border-slate-200 text-center font-extrabold tabular-nums" style={{ color: accentColor }}>
                      {pl.price}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 className="font-title text-sm font-extrabold mt-1" style={{ color: primaryColor }}>
              ثانياً: طرق الدفع المحلية المدعومة في السوق اليمني
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { name: 'الكريمي جوال', type: 'محفظة وحساب بنكي' },
                { name: 'محفظة جوالي', type: 'محفظة إلكترونية' },
                { name: 'محفظة ون كاش', type: 'محفظة إلكترونية' },
                { name: 'محفظة فلوسك', type: 'محفظة إلكترونية' },
                { name: 'موبايل موني', type: 'محفظة إلكترونية' },
                { name: 'التحويل البنكي', type: 'البنوك اليمنية المعتمدة' },
              ].map((m) => (
                <div key={m.name} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
                  <div className="font-bold text-[12px] text-slate-900">{m.name}</div>
                  <div className="text-[10.5px] text-slate-600">{m.type}</div>
                </div>
              ))}
            </div>

            <InfoCard
              heading="ثالثاً: إعدادات العملة وتهيئة الإطلاق"
              body="يُعتمد الريال اليمني (ر.ي) كعملة افتراضية في كافة الباقات والرسوم والتقارير مع إمكانية عرض المقابل التقريبي بالريال السعودي أو الدولار. كما تتوفر أداة آمنة لحذف البيانات التجريبية فقط بضغطة زر مع إبقاء إعدادات المنصة وحسابات المالكين الحقيقية سليمة تماماً."
              accentColor={accentColor}
            />

            <HighlightBanner
              title="تنبيه أمان حول أداة حذف البيانات التجريبية"
              text="تطلب الأداة تأكيداً صريحاً داخل نافذة حوارية آمنة وتعرض عداداً دقيقاً للسجلات التجريبية قبل تنفيذ الحذف، ولا تمس أي مدرسة حقيقية معتمدة."
              primaryColor={primaryColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 9: البوابات المستقلة والنطاقات الفرعية ================ */}
          <EBookPageShell
            pageNumber={9}
            chapterBadge="الفصل ٩"
            title="البوابات المستقلة والنطاقات الفرعية للمدارس"
            subtitle="تمتلك كل مدرسة موقعاً إلكترونياً مستقلاً يعكس هويتها الخاصة مع الحفاظ على العلامة التجارية للمنصة الأم."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              من أبرز المزايا التنافسية للمنصة أن كل مدرسة مشتركة تحصل تلقائياً على <strong>بوابة عامة مستقلة ونطاق فرعي مخصص</strong> يعرض اسم المدرسة، شعارها، ألوانها الرسمية، أخبارها، معرض صورها، ونتائج طلابها دون الحاجة لتصميم موقع خارجي مستقل.
            </p>

            <SubdomainIsolationSvg primaryColor={primaryColor} accentColor={accentColor} />

            <BulletList
              accentColor={accentColor}
              items={[
                'التخصيص الكامل للهوية البصرية: رفع شعار المدرسة، اختيار الصورة الرئيسية، وتحديد الألوان المناسبة لهوية المؤسسة.',
                'نشر الأخبار والإعلانات والفعاليات: تحرير المقالات المدرسية وتصنيفها (إعلان رسمي، فعالية، تكريم، جدول اختبارات).',
                'دليل البوابة العامة: إظهار قسم الاستعلام عن نتائج طلاب المدرسة ولوحة شرف الأوائل الخاصة بها فقط.',
                'حفظ الحقوق المؤسسية: يثبّت النظام شريط حقوق «منصة نجاح التعليمية» في أسفل جميع صفحات المدارس الفرعية.',
              ]}
            />

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">عنصر البوابة المستقلة</th>
                  <th className="p-2 text-right border border-slate-300">الجهة المخولة بالتعديل</th>
                  <th className="p-2 text-right border border-slate-300">أثره للزوار وأولياء الأمور</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الشعار والألوان والنصوص</td>
                  <td className="p-2 border border-slate-200">مدير المدرسة</td>
                  <td className="p-2 border border-slate-200">انطباع مؤسسي موثوق يعكس هوية المدرسة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الأخبار والفعاليات اليومية</td>
                  <td className="p-2 border border-slate-200">المدير أو المعلم المصرّح له</td>
                  <td className="p-2 border border-slate-200">متابعة فورية لأخبار المدرسة دون الاعتماد على الورق.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">شريط الحقوق السفلي</td>
                  <td className="p-2 border border-slate-200">مثبت تلقائياً من المنصة</td>
                  <td className="p-2 border border-slate-200">يوثّق اعتماد المدرسة على البنية الرسمية للمنصة.</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 10: لوحة مدير المدرسة ================ */}
          <EBookPageShell
            pageNumber={10}
            chapterBadge="الفصل ١٠"
            title="لوحة مدير المدرسة — التأسيس والشؤون التعليمية"
            subtitle="مركز القيادة الشامل لتنظيم الأعوام الدراسية، الصفوف، الشعب، المواد، وملفات الطلاب وأولياء الأمور."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              يُدير مدير المدرسة كافة تفاصيل مدرسته من لوحة موحدة مقسمة إلى ست فئات رئيسية تغطي الجوانب الأكاديمية والإدارية والمالية والتقنية، مع عرض فوري لمؤشرات الحضور اليومي وتحصيل الرسوم والحصص المباشرة النشطة.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="الأعوام والفصول الدراسية" body="إنشاء الأعوام الدراسية، تحديد العام والفصل النشط، متابعة حالة النشر والقفل لكل فصل دراسي، وترحيل الطلاب بين الصفوف." accentColor={primaryColor} />
              <InfoCard heading="سلّم الصفوف والشعب" body="يدعم النظام مراحل التعليم الأساسي (الصف الأول حتى التاسع) والمرحلة الثانوية (الأول، الثاني، الثالث بقسميه العلمي والأدبي) مع الشعب المتعددة." accentColor={accentColor} />
              <InfoCard heading="دليل المواد الدراسية" body="إدارة المواد الدراسية المعتمدة لكل صف مثل القرآن الكريم، التربية الإسلامية، اللغة العربية، الرياضيات، العلوم، واللغة الإنجليزية." accentColor={primaryColor} />
              <InfoCard heading="سجلات الطلاب وأولياء الأمور" body="تسجيل طالب مستجد أو منقول مع حفظ بيانات ولي الأمر، رقم الجوال، الملاحظات الصحية، المرفقات، والرقم الأكاديمي الدائم." accentColor={primaryColor} />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: accentColor }}>
                  <th className="p-2 text-right border border-slate-300">خطوة التأسيس</th>
                  <th className="p-2 text-right border border-slate-300">البيانات المطلوبة</th>
                  <th className="p-2 text-right border border-slate-300">النتيجة داخل النظام</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">١. العام والفصل</td>
                  <td className="p-2 border border-slate-200">اسم العام الدراسي والفصل النشط</td>
                  <td className="p-2 border border-slate-200">تفعيل السياق الأكاديمي لكافة اللوحات.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٢. الصفوف والشعب</td>
                  <td className="p-2 border border-slate-200">المرحلة، الشعبة، والسعة الاستيعابية</td>
                  <td className="p-2 border border-slate-200">جاهزية التوزيع وبناء الجدول الأسبوعي.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٣. الطلاب وأولياء الأمور</td>
                  <td className="p-2 border border-slate-200">الاسم، رقم الجلوس، الجوال، وحالة القيد</td>
                  <td className="p-2 border border-slate-200">إصدار الحسابات وبطاقات الهوية تلقائياً.</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 11: الجدول الأسبوعي والبطاقة الذكية ================ */}
          <EBookPageShell
            pageNumber={11}
            chapterBadge="الفصل ١١"
            title="الجدول الدراسي الأسبوعي والبطاقة المدرسية الذكية"
            subtitle="تنظيم الحصص الأسبوعية وربطها بالبث المباشر، وإصدار بطاقات الطلاب الرسمية المزودة برمز الاستجابة السريعة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <h3 className="font-title text-sm font-extrabold" style={{ color: primaryColor }}>
              أولاً: بناء جدول الحصص الأسبوعي (السبت — الخميس)
            </h3>
            <p>
              يتوافق مولّد الجدول مع الأسبوع الدراسي الرسمي في اليمن (من السبت إلى الخميس) ويتيح تحديد رقم الحصة (١ إلى ٨)، وقت البداية والنهاية، المادة، المعلم، والقاعة. يمنع النظام تلقائياً أي تعارض زمني لنفس الصف والشعبة، ويمكن ربط أي حصة مباشرة بغرفة فصل افتراضي ليظهر زر دخول نابض للطالب وقت الحصة.
            </p>

            <h3 className="font-title text-sm font-extrabold mt-1" style={{ color: primaryColor }}>
              ثانياً: البطاقة المدرسية الذكية برمز الاستجابة السريعة
            </h3>
            <StudentIdQrDiagramSvg primaryColor={primaryColor} accentColor={accentColor} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="محتويات البطاقة الرسمية" body="اسم المدرسة وشعارها، العام الدراسي، اسم الطالب، رقم الجلوس، الرقم الأكاديمي، الصف والشعبة، هاتف ولي الأمر، ورمز تحقق فريد قابل للمسح." accentColor={primaryColor} />
              <InfoCard heading="الطباعة الجماعية والعرض الرقمي" body="يمكن للمدير تصفية البطاقات حسب الصف وطباعتها دفعة واحدة على ورق قياسي، كما يستطيع الطالب وولي الأمر عرض البطاقة الرقمية مباشرة من هواتفهما." accentColor={accentColor} />
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 12: إدارة المعلمين ومصفوفة الصلاحيات ================ */}
          <EBookPageShell
            pageNumber={12}
            chapterBadge="الفصل ١٢"
            title="إدارة المعلمين ومصفوفة الصلاحيات الدقيقة"
            subtitle="نظام صلاحيات متعدد الأدوار يفرض الفصل الكامل للمهام ويقيّد كل معلم بمواده وصفوفه المسندة إليه فقط."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              تطبّق المنصة مبدأ <strong>الحد الأدنى من الصلاحيات</strong> بحيث لا يستطيع أي مستخدم تنفيذ إجراء خارج دوره المعتمد على الخادم. حتى المعلم يُحصر وصوله في <strong>الأزواج الدقيقة (الصف + المادة)</strong> المسندة إليه من مدير المدرسة.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">الوظيفة / الصلاحية</th>
                  <th className="p-1.5 text-center border border-slate-300">المالك</th>
                  <th className="p-1.5 text-center border border-slate-300">المدير</th>
                  <th className="p-1.5 text-center border border-slate-300">الكنترول</th>
                  <th className="p-1.5 text-center border border-slate-300">المعلم</th>
                  <th className="p-1.5 text-center border border-slate-300">الطالب</th>
                  <th className="p-1.5 text-center border border-slate-300">ولي الأمر</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['إدارة المدارس والباقات والتسويق', 'نعم', 'لا', 'لا', 'لا', 'لا', 'لا'],
                  ['تأسيس الأعوام والصفوف والمواد', 'لا', 'نعم', 'لا', 'لا', 'لا', 'لا'],
                  ['الاطلاع على ملفات ودرجات الطلاب', 'لا (معزول)', 'نعم', 'نعم', 'صفوفه فقط', 'نفسه فقط', 'أبناؤه فقط'],
                  ['إدخال وتعديل درجات المواد', 'لا', 'نعم', 'بتفويض', 'بتفويض', 'لا', 'لا'],
                  ['إدارة الفصول المباشرة والواجبات', 'لا', 'نعم', 'لا', 'نعم', 'حضور وحل', 'متابعة'],
                  ['اعتماد وقفل النتائج النهائية', 'لا', 'نعم', 'مراجعة', 'لا', 'لا', 'لا'],
                  ['الإدارة المالية والأقساط', 'لا', 'نعم', 'لا', 'لا', 'إشعار سداد', 'إشعار سداد'],
                  ['النسخ الاحتياطي للمدرسة', 'منصة فقط', 'مدرسته فقط', 'لا', 'لا', 'لا', 'لا'],
                ].map((r) => (
                  <tr key={r[0]} className="even:bg-slate-50">
                    <td className="p-2 border border-slate-200 font-bold">{r[0]}</td>
                    {r.slice(1).map((cell, i) => (
                      <td
                        key={i}
                        className={`p-1.5 border border-slate-200 text-center font-semibold ${
                          cell === 'نعم'
                            ? 'text-emerald-700 bg-emerald-50/50'
                            : cell === 'لا' || cell.startsWith('لا')
                              ? 'text-slate-400'
                              : 'text-blue-800'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>

            <HighlightBanner
              title="حماية خصوصية المعلم والمدرسة"
              text="إذا كان المعلم مُسنداً لتدريس «الرياضيات — الصف التاسع» فقط، فلن تظهر له مادة أخرى أو صف آخر حتى لو حاول الوصول عبر رابط مباشر، وذلك بفضل التحقق الصارم في الخادم."
              primaryColor={accentColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 13: نظام الواجبات والاختبارات القصيرة ================ */}
          <EBookPageShell
            pageNumber={13}
            chapterBadge="الفصل ١٣"
            title="نظام الواجبات والاختبارات الإلكترونية القصيرة"
            subtitle="دورة تقويم رقمية متكاملة تربط الواجبات والاختبارات القصيرة مباشرةً بمحصلة الشهور الثلاثة دون إعادة إدخال."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              يتيح هذا النظام للمعلمين ومدراء المدارس إنشاء واجبات كتابية أو <strong>اختبارات قصيرة متعددة الخيارات</strong> مخصصة لكل صف وشعبة ومادة، مع تحديد موعد التسليم والدرجة العظمى والشهر المستهدف في سجل المحصلة.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <InfoCard heading="١. إنشاء التكليف أو الاختبار" body="يحدد المعلم النوع (واجب كتابي أو اختبار متعدد الخيارات)، يضيف الأسئلة والخيارات والإجابة الصحيحة، وينشره لطلابه." accentColor={primaryColor} />
              <InfoCard heading="٢. الحل والتصحيح الفوري" body="يحل الطالب الاختبار من هاتفه أو حاسوبه؛ تُخفى الإجابات الصحيحة تماماً في المتصفح ويُصحّح الاختبار على الخادم لحظة الإرسال." accentColor={accentColor} />
              <InfoCard heading="٣. الترحيل التلقائي للمحصلة" body="تُحوّل الدرجة المكتسبة وتُرحّل تلقائياً إلى سجل المحصلة التراكمية (من ٢٠ درجة) مع إشعار فوري للمعلم والطالب." accentColor={primaryColor} />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">نوع النشاط</th>
                  <th className="p-2 text-right border border-slate-300">آلية التصحيح</th>
                  <th className="p-2 text-right border border-slate-300">طريقة الترحيل للمحصلة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">اختبار قصير متعدد الخيارات</td>
                  <td className="p-2 border border-slate-200">تصحيح تلقائي فوري على الخادم فور التسليم</td>
                  <td className="p-2 border border-slate-200">ترحيل فوري مضبوط ضمن حدود ٠ إلى ٢٠ درجة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">واجب منزلي كتابي</td>
                  <td className="p-2 border border-slate-200">مراجعة المعلم للإجابة وإدخال الدرجة المستحقة</td>
                  <td className="p-2 border border-slate-200">ترحيل مباشر فور ضغط المعلم على «اعتماد وترحيل».</td>
                </tr>
              </tbody>
            </table>

            <BulletList
              accentColor={accentColor}
              items={[
                'منع التسليم المكرر لنفس الطالب بعد اعتماد إجابته الأولى لضمان النزاهة.',
                'متابعة ولي الأمر لحالة تسليم ودرجة كل واجب واختبار مباشرة من حسابه.',
              ]}
            />
          </EBookPageShell>

          {/* ================ الصفحة 14: الفصول الافتراضية والبث منخفض الاستهلاك ================ */}
          <EBookPageShell
            pageNumber={14}
            chapterBadge="الفصل ١٤"
            title="الفصول الافتراضية والبث المباشر منخفض الاستهلاك"
            subtitle="تقنية بث مباشر متطورة صُممت خصيصاً للعمل بكفاءة عالية حتى مع شبكات الإنترنت الضعيفة والمتقطعة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              توفّر المنصة قاعات فصول افتراضية متكاملة مدمجة داخل النظام بدون الحاجة لبرامج خارجية أو روابط مبعثرة. يدخل المعلم والطالب بنقرة واحدة إلى غرفة آمنة وموثقة بالصلاحية والاسم الكامل ورقم الجلوس.
            </p>

            <LiveKitLowBandwidthSvg primaryColor={primaryColor} accentColor={accentColor} />

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: accentColor }}>
                  <th className="p-2 text-right border border-slate-300">ميزة البث</th>
                  <th className="p-2 text-right border border-slate-300">كيف تخدم الطالب والمعلم</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">التكيف التلقائي للجودة</td>
                  <td className="p-2 border border-slate-200">تُخفض المنصة جودة الصورة تلقائياً عند ضعف الشبكة مع الحفاظ على وضوح الصوت دون انقطاع الحصة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">وضع توفير البيانات الفائق</td>
                  <td className="p-2 border border-slate-200">يستطيع الطالب تفعيل وضع الصوت والسبورة فقط لاستهلاك أقل من باقة الإنترنت ومتابعة الشرح بوضوح.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">ربط الحصص بالجدول</td>
                  <td className="p-2 border border-slate-200">تظهر الحصة المباشرة تلقائياً في جدول الطالب وتُصدر تنبيهاً فور بدء المعلم للبث.</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 15: أدوات التفاعل وضبط الصف المباشر ================ */}
          <EBookPageShell
            pageNumber={15}
            chapterBadge="الفصل ١٥"
            title="أدوات التفاعل وضبط الصف المباشر"
            subtitle="تجربة صفية حقيقية داخل البث المباشر تمنح المعلم سيطرة كاملة وتفاعلاً فورياً مع جميع الطلاب."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <InteractiveWhiteboardSvg primaryColor={primaryColor} accentColor={accentColor} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="السبورة التفاعلية المتزامنة" body="تشمل أقلاماً بألوان متعددة، ممحاة دقيقة، التحكم بسماكة الخط، التراجع، مسح السبورة، وإدراج صور الدروس والشرائح للشرح عليها مباشرة." accentColor={primaryColor} />
              <InfoCard heading="إدارة الصوت والمشاركات" body="يملك المعلم زر «كتم صوت الجميع» للحفاظ على هدوء الحصة، وفتح الميكروفون للطالب الذي يضغط على زر «رفع اليد» بالترتيب." accentColor={accentColor} />
              <InfoCard heading="التصويت والاستطلاعات السريعة" body="إطلاق أسئلة سريعة أثناء الشرح لقياس مدى استيعاب الطلاب ورؤية نسب الإجابات لحظياً على الشاشة." accentColor={accentColor} />
              <InfoCard heading="تصدير كشف الحضور التلقائي" body="يسجّل النظام دخول كل طالب برقم جلوسه ووقت الانضمام آلياً ويتيح تصدير كشف الحضور بضغطة زر بعد انتهاء الحصة." accentColor={primaryColor} />
            </div>

            <HighlightBanner
              title="الفرق بين الشرائح والتفاعل المباشر"
              text="يمكن للمعلم والطالب التبديل أثناء الحصة بين عرض البث المرئي وعرض الشرائح والأسئلة التفاعلية، بما يناسب سرعة الإنترنت المتاحة لكل مستخدم."
              primaryColor={primaryColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 16: نظام التقييم والمحصلة الثلاثية ================ */}
          <EBookPageShell
            pageNumber={16}
            chapterBadge="الفصل ١٦"
            title="نظام التقييم والمحصلة الثلاثية (٢٠ + ٣٠ = ٥٠ درجة)"
            subtitle="معادلات تقييم دقيقة مطابقة لنظام التعليم اليمني تجمع بين متابعة الشهور الثلاثة والاختبار النهائي."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <AssessmentEquationSvg primaryColor={primaryColor} accentColor={accentColor} />

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">نمط احتساب المحصلة</th>
                  <th className="p-2 text-right border border-slate-300">المعادلة الحسابية</th>
                  <th className="p-2 text-right border border-slate-300">متى يُستخدم؟</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">متوسط الشهور الثلاثة</td>
                  <td className="p-2 border border-slate-200">(الشهر الأول + الثاني + الثالث) ÷ ٣ — مع جبر الكسور (٠٫٥ فأكثر لأعلى)</td>
                  <td className="p-2 border border-slate-200">عند رصد درجة إجمالية من ٢٠ لكل شهر.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">اختبارات + واجبات + مواظبة</td>
                  <td className="p-2 border border-slate-200">متوسط الاختبارات (من ١٠) + الواجبات (من ٥) + الحضور والمشاركة (من ٥)</td>
                  <td className="p-2 border border-slate-200">للتفصيل التربوي وربط الواجبات تلقائياً.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">الإدخال اليدوي الصافي</td>
                  <td className="p-2 border border-slate-200">إدخال صافي المحصلة مباشرة ضمن الحدود الآمنة (٠ إلى ٢٠ درجة)</td>
                  <td className="p-2 border border-slate-200">عند استيراد المحصلة الجاهزة من السجلات الورقية.</td>
                </tr>
              </tbody>
            </table>

            <h3 className="font-title text-sm font-extrabold" style={{ color: primaryColor }}>
              سلّم التقديرات الرسمية المعتمد (وزارة التربية والتعليم — اليمن)
            </h3>
            <div className="grid grid-cols-5 gap-2 text-center text-[11px]">
              {[
                { label: 'ممتاز', range: '٩٠٪ — ١٠٠٪', bg: '#DCFCE7', fg: '#166534' },
                { label: 'جيد جداً', range: '٨٠٪ — ٨٩٪', bg: '#DBEAFE', fg: '#1E40AF' },
                { label: 'جيد', range: '٧٠٪ — ٧٩٪', bg: '#CCFBF1', fg: '#115E59' },
                { label: 'مقبول', range: '٥٠٪ — ٦٩٪', bg: '#FEF3C7', fg: '#92400E' },
                { label: 'راسب', range: 'أقل من ٥٠٪', bg: '#FEE2E2', fg: '#991B1B' },
              ].map((t) => (
                <div key={t.label} className="rounded-lg p-2 border border-slate-200" style={{ backgroundColor: t.bg, color: t.fg }}>
                  <div className="font-extrabold">{t.label}</div>
                  <div className="text-[10px] tabular-nums mt-0.5">{t.range}</div>
                </div>
              ))}
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 17: نظام الكنترول والرصد الخالي من الأخطاء ================ */}
          <EBookPageShell
            pageNumber={17}
            chapterBadge="الفصل ١٧"
            title="نظام الكنترول والرصد الخالي من الأخطاء"
            subtitle="بيئة رصد مصممة خصيصاً للقضاء على أخطاء الإدخال البشري وحماية الأعوام المعتمدة من التلاعب أو التعديل غير المقصود."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <ErrorProofControlSvg primaryColor={primaryColor} accentColor={accentColor} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="واجهة بطاقة الطالب الفردية" body="تركيز كامل على طالب واحد في كل مرة مع شريط تنقل سريع (السابق / التالي) وعرض واضح لكل مادة ومجموعها وتقديرها المباشر." accentColor={primaryColor} />
              <InfoCard heading="الاستيراد السريع من ملفات الجداول" body="تصدير قالب جاهز بأسماء الطلاب وأرقام الجلوس، تعبئة الدرجات، وإعادة استيرادها مع معاينة فورية تكشف أي رقم خاطئ أو غير مطابق." accentColor={accentColor} />
              <InfoCard heading="النطق الصوتي العربي للتحقق" body="تقرأ المنصة الدرجة المدخلة بصوت عربي واضح لمساعدة موظف الكنترول على مطابقة ما يُكتب على الشاشة مع الكشف الورقي." accentColor={accentColor} />
              <InfoCard heading="قفل الأعوام الدراسية المعتمدة" body="فور اعتماد النتيجة ونشرها يُقفل السجل (للقراءة فقط) فلا يمكن تعديله من أي حساب إلا بإجراء فك قفل موثق بصلاحية مدير المدرسة." accentColor={primaryColor} />
            </div>

            <BulletList
              accentColor={accentColor}
              items={[
                'رفض تلقائي لأي درجة محصلة تفوق ٢٠ أو درجة اختبار تفوق ٣٠ أو أي قيمة سالبة.',
                'تحديد العام الدراسي والفصل والصف قبل فتح مساحة الرصد لمنع الخلط بين الصفوف.',
                'تسجيل كل عملية حفظ أو تعديل أو قفل في سجل التدقيق الأمني باسم المستخدم والوقت.',
              ]}
            />
          </EBookPageShell>

          {/* ================ الصفحة 18: الأرشفة الأكاديمية والسجل التاريخي ================ */}
          <EBookPageShell
            pageNumber={18}
            chapterBadge="الفصل ١٨"
            title="الأرشفة الأكاديمية والسجل التاريخي للطلاب"
            subtitle="حفظ رقمي دائم يرافق الطالب عبر جميع الأعوام الدراسية والصفوف التي ينتقل منها دون فقدان أي درجة أو شهادة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              تمتلك المنصة نظام أرشفة تاريخية يربط جميع سجلات الطالب <strong>برقمه الأكاديمي الدائم</strong>، مما يضمن بقاء شهاداته وكشوف درجاته السابقة محفوظة ومتاحة للطباعة والمراجعة حتى بعد ترفيعه إلى الصف التالي أو تخرجه من المدرسة.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">البيان المؤرشف</th>
                  <th className="p-2 text-right border border-slate-300">طريقة الحفظ والحماية</th>
                  <th className="p-2 text-right border border-slate-300">إمكانية الوصول</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">كشوف درجات الأعوام السابقة</td>
                  <td className="p-2 border border-slate-200">سجل مقفل غير قابل للتعديل مرتبط بالعام والصف</td>
                  <td className="p-2 border border-slate-200">المدير، الطالب، وولي الأمر</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">المعدل السنوي والترتيب</td>
                  <td className="p-2 border border-slate-200">محفوظ مع رمز التحقق الرسمي للشهادة</td>
                  <td className="p-2 border border-slate-200">عرض وطباعة كوثيقة رسمية</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">كشوف المدرسة المجمعة</td>
                  <td className="p-2 border border-slate-200">مفهرسة حسب العام والفصل والصف والشعبة</td>
                  <td className="p-2 border border-slate-200">إدارة المدرسة والكنترول</td>
                </tr>
              </tbody>
            </table>

            <HighlightBanner
              title="وداعاً لضياع الملفات الورقية وتكرار الأرشفة"
              text="يمكن للمدرسة استخراج نسخة طبق الأصل من كشف درجات أي طالب لأي عام سابق خلال ثوانٍ معدودة، مما يرفع سرعة خدمة أولياء الأمور والجهات التعليمية الرسمية."
              primaryColor={accentColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 19: بوابة النتائج والشهادات والأوائل ================ */}
          <EBookPageShell
            pageNumber={19}
            chapterBadge="الفصل ١٩"
            title="بوابة النتائج والشهادات وأوائل الطلبة"
            subtitle="استعلام فوري برقم الجلوس بدون تمرير أفقي مزعج، مع طباعة الشهادة الرسمية في صفحة واحدة أنيقة."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="محرك البحث الذكي برقم الجلوس" body="يختار الطالب المدرسة، العام الدراسي، الفصل، والصف ثم يدخل رقم الجلوس فتظهر نتيجته الرسمية فوراً بوضوح كامل على الهاتف والحاسوب." accentColor={primaryColor} />
              <InfoCard heading="الاختيار الذكي للفصل الدراسي" body="إذا لم تُنشر نتائج الفصل الثاني بعد، يظهر خيار «الفصل الدراسي الأول» فقط؛ وبعد نشر الثاني يظهر تلقائياً خيار «النتيجة النهائية السنوية (من ١٠٠)»." accentColor={accentColor} />
              <InfoCard heading="طباعة الشهادة في صفحة واحدة" body="تنسيق طباعة دقيق يُخفي الأزرار والقوائم تلقائياً ويضمن خروج الشهادة كاملة بترويسة المدرسة وجدول الدرجات والتوقيعات في ورقة واحدة." accentColor={accentColor} />
              <InfoCard heading="لوحة شرف أوائل الطلبة الخمسة" body="تعرض تلقائياً قائمة أعلى خمسة طلاب متفوقين حسب المدرسة والعام والصف والفصل لتكريم المتميزين وتشجيع التنافس الإيجابي." accentColor={primaryColor} />
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300">حالة النتيجة</th>
                  <th className="p-2 text-right border border-slate-300">العرض للمستفيد</th>
                  <th className="p-2 text-right border border-slate-300">القرار التلقائي في الشهادة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold text-emerald-700">ناجح في جميع المواد</td>
                  <td className="p-2 border border-slate-200">معدل إجمالي وتقدير بالدرجات</td>
                  <td className="p-2 border border-slate-200">ناجح ومنقول للصف التالي</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold text-rose-700">دون الحد الأدنى في مادة</td>
                  <td className="p-2 border border-slate-200">تمييز واضح للمادة التي تحتاج معالجة</td>
                  <td className="p-2 border border-slate-200">مكمل — دور ثانٍ</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 20: الإدارة المالية والرسوم والأقساط ================ */}
          <EBookPageShell
            pageNumber={20}
            chapterBadge="الفصل ٢٠"
            title="الإدارة المالية والرسوم الدراسية والأقساط"
            subtitle="ضبط مالي دقيق للرسوم بالريال اليمني، جدولة الأقساط لكل صف، ومتابعة الدفعات وإشعارات السداد بكل شفافية."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              تُغني الإدارة المالية المدمجة عن الدفاتر الورقية والجداول المتفرقة؛ إذ تتيح لمدير المدرسة تحديد الرسوم السنوية بالريال اليمني (ر.ي) وتقسيمها إلى أقساط بمواعيد استحقاق واضحة تنعكس تلقائياً في حسابات الطلاب وأولياء الأمور.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: accentColor }}>
                  <th className="p-2 text-right border border-slate-300">الوحدة المالية</th>
                  <th className="p-2 text-right border border-slate-300">الوظيفة التفصيلية</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">هياكل الرسوم والأقساط</td>
                  <td className="p-2 border border-slate-200">تحديد إجمالي الرسوم لكل صف وتوزيعها على دفعات محددة التاريخ (القسط الأول، الثاني، الثالث).</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">حسابات الدفع الخاصة بالمدرسة</td>
                  <td className="p-2 border border-slate-200">عرض أرقام حسابات ومحافظ المدرسة المعتمدة لأولياء الأمور لإتمام التحويلات بسهولة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">تسجيل واعتماد الدفعات</td>
                  <td className="p-2 border border-slate-200">مراجعة إشعارات السداد المرفوعة من أولياء الأمور واعتمادها أو رفضها مع تحديث الرصيد المتبقي لحظياً.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">مؤشرات التحصيل المالي</td>
                  <td className="p-2 border border-slate-200">لوحة تعرض إجمالي الرسوم المطلوبة، المبالغ المحصّلة، الدفعات قيد المراجعة، والمتبقي على كل طالب.</td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-3 gap-3 text-center">
              <InfoCard heading="مدفوع بالكامل" body="عند سداد كامل قيمة القسط وتأكيد السند من الإدارة المالية." accentColor="#15803D" />
              <InfoCard heading="مدفوع جزئياً" body="عند سداد جزء من القسط مع توضيح المتبقي بدقة." accentColor="#D97706" />
              <InfoCard heading="مستحق" body="قسط قادم أو متأخر يمكن إرسال تذكير بشأنه عبر الواتساب." accentColor="#B91C1C" />
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 21: مركز الإشعارات عبر الواتساب والرسائل ================ */}
          <EBookPageShell
            pageNumber={21}
            chapterBadge="الفصل ٢١"
            title="مركز الإشعارات عبر الواتساب والرسائل النصية"
            subtitle="تواصل سريع ومباشر مع أولياء الأمور بالصيغة المحلية (+٩٦٧) باستخدام قوالب احترافية جاهزة للإرسال الفوري."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              يختصر مركز الإشعارات ساعات من الاتصالات الهاتفية اليومية، حيث يتيح اختيار طالب واحد أو مجموعة طلاب من صف معين، ثم تعبئة قالب رسالة احترافي جاهز باسم الطالب وتفاصيله وإرساله مباشرة عبر الواتساب أو الرسائل النصية.
            </p>

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-40">نوع القالب الجاهز</th>
                  <th className="p-2 text-right border border-slate-300">نموذج مختصر لمحتوى الرسالة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">إشعار غياب أو تأخر</td>
                  <td className="p-2 border border-slate-200">«ولي أمر الطالب الكريم، نود إفادتكم بتسجيل غياب ابنكم اليوم، نرجو التواصل لإبداء العذر الرسمي.»</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">تذكير بموعد قسط</td>
                  <td className="p-2 border border-slate-200">«نذكّركم بقرب موعد استحقاق القسط الدراسي المتبقي، ويمكنكم رفع إشعار السداد عبر بوابة ولي الأمر.»</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">إعلان صدور النتائج</td>
                  <td className="p-2 border border-slate-200">«يسعدنا إبلاغكم باعتماد ونشر نتائج الفصل الدراسي؛ يمكنكم الاستعلام وطباعة الشهادة برقم الجلوس.»</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">إشعار سلوكي أو تكريم</td>
                  <td className="p-2 border border-slate-200">«تتقدم إدارة المدرسة بخالص التهنئة لتفوق ابنكم والتزامه المتميز خلال هذا الشهر الدراسي.»</td>
                </tr>
              </tbody>
            </table>

            <HighlightBanner
              title="تهيئة ذكية لأرقام الهواتف اليمنية"
              text="يتعرف النظام تلقائياً على الأرقام المحلية التي تبدأ بـ (٧٧، ٧٨، ٧٣، ٧١، ٧٠) ويضيف رمز الدولة (+٩٦٧) لضمان نجاح الإرسال المباشر دون تعديل يدوي."
              primaryColor={accentColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 22: دليل لوحة تحكم الطالب الشامل ================ */}
          <EBookPageShell
            pageNumber={22}
            chapterBadge="الفصل ٢٢"
            title="دليل لوحة تحكم الطالب الشامل"
            subtitle="بوابة تعليمية متكاملة تجمع كل ما يحتاجه الطالب في يومه الدراسي ضمن خمس فئات واضحة وسريعة الوصول."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-44">فئة لوحة الطالب</th>
                  <th className="p-2 text-right border border-slate-300">الوظائف والخدمات المتاحة للطالب</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">١. اليوم الدراسي والجدول</td>
                  <td className="p-2 border border-slate-200">عرض حصص اليوم والجدول الأسبوعي مع زر نابض «دخول الحصة المباشرة الآن» عند بدء البث، بالإضافة إلى مكتبة الدروس المسجلة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٢. الواجبات والاختبارات</td>
                  <td className="p-2 border border-slate-200">حل الواجبات الكتابية والاختبارات القصيرة متعددة الخيارات مع تصحيح فوري وترحيل تلقائي للدرجة إلى المحصلة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٣. الدرجات والشهادات والأرشيف</td>
                  <td className="p-2 border border-slate-200">متابعة تفاصيل المحصلة الثلاثية والاختبارات، طباعة الشهادات الرسمية في صفحة واحدة، وتصفح سجل الأعوام السابقة.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٤. الرسوم والأقساط</td>
                  <td className="p-2 border border-slate-200">استعراض إجمالي الرسوم، المبلغ المدفوع، المتبقي، مواعيد الأقساط، وإمكانية إرسال إشعار سداد للمراجعة المالية.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">٥. الحضور والبطاقة المدرسية</td>
                  <td className="p-2 border border-slate-200">عرض البطاقة المدرسية الرقمية المزودة برمز الاستجابة السريعة، الرقم الأكاديمي الدائم، وتفعيل الدخول بالبصمة.</td>
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-2 gap-3">
              <InfoCard heading="سهولة الوصول من الهاتف" body="يوفّر الشريط السفلي في جوال الطالب وصولاً مباشراً بضغطة واحدة إلى الحصص المباشرة، الواجبات، النتائج، والرسوم." accentColor={accentColor} />
              <InfoCard heading="أمان الحساب الشخصي" body="يدعم حساب الطالب تسجيل الدخول بكلمة المرور أو بصمة الجهاز المتاحة، ولا يمكنه الاطلاع إلا على درجاته وبياناته الخاصة فقط." accentColor={primaryColor} />
            </div>
          </EBookPageShell>

          {/* ================ الصفحة 23: دليل لوحة تحكم ولي الأمر الشامل ================ */}
          <EBookPageShell
            pageNumber={23}
            chapterBadge="الفصل ٢٣"
            title="دليل لوحة تحكم ولي الأمر الشامل"
            subtitle="متابعة تربوية ومالية دقيقة لجميع الأبناء المسجلين في المدرسة من حساب واحد موثق وآمن."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <p>
              يستطيع ولي الأمر الذي لديه أكثر من ابن في نفس المدرسة التنقل بين ملفات أبنائه بضغطة زر واحدة من أعلى اللوحة، مع تحديث فوري لكافة الإحصائيات والدرجات وسجلات الحضور والرسوم لكل طالب.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoCard heading="المؤشرات الأكاديمية الفورية" body="ملخص شامل يعرض المجموع الكلي، النسبة المئوية، التقدير العام، الترتيب على الصف، مع تنبيه واضح عند وجود أي مادة تحتاج لدعم علاجي." accentColor={primaryColor} />
              <InfoCard heading="الحضور والسلوك والمواظبة" body="متابعة نسبة الانتظام وسجلات الغياب والتأخر وملاحظات السلوك اليومية مع إمكانية رفع الأعذار الرسمية مباشرة لإدارة المدرسة." accentColor={accentColor} />
              <InfoCard heading="الجدول والواجبات والبطاقة الرقمية" body="الاطلاع على الجدول الأسبوعي، حالة تسليم الواجبات والاختبارات القصيرة، وعرض بطاقة الهوية المدرسية الرقمية لكل ابن." accentColor={accentColor} />
              <InfoCard heading="الشفافية المالية وإشعارات السداد" body="معرفة الرسوم الإجمالية والأقساط المدفوعة والمتبقية ومواعيد الاستحقاق، ورفع إشعارات التحويل البنكي أو المحفظة للمراجعة." accentColor={primaryColor} />
            </div>

            <HighlightBanner
              title="طباعة شهادة الطالب في أي وقت"
              text="بمجرد اعتماد المدرسة للنتائج وتفعيل خيار الطباعة، يستطيع ولي الأمر طباعة شهادة ابنه الرسمية أو حفظها مباشرة من لوحة التحكم دون الحاجة لمراجعة المدرسة."
              primaryColor={primaryColor}
            />
          </EBookPageShell>

          {/* ================ الصفحة 24: الأمان وعزل البيانات والنسخ الاحتياطي ================ */}
          <EBookPageShell
            pageNumber={24}
            chapterBadge="الفصل ٢٤"
            title="الأمان وعزل البيانات والنسخ الاحتياطي السحابي والمحلي"
            subtitle="حماية مؤسسية متعددة الطبقات تضمن استمرارية عمل المدرسة وسرية بياناتها وملكية نسخها الاحتياطية بالكامل."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <BackupSecurityDiagramSvg primaryColor={primaryColor} accentColor={accentColor} />

            <table className="w-full border-collapse border border-slate-300 text-[11.5px]">
              <thead>
                <tr className="text-white" style={{ backgroundColor: primaryColor }}>
                  <th className="p-2 text-right border border-slate-300 w-44">طبقة الحماية</th>
                  <th className="p-2 text-right border border-slate-300">الآلية المطبقة</th>
                </tr>
              </thead>
              <tbody>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">العزل التام بين المدارس</td>
                  <td className="p-2 border border-slate-200">كل مدرسة تمتلك نطاقاً معزولاً؛ ولا يمكن لمالك المنصة نفسه الاطلاع على ملفات الطلاب أو درجاتهم.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">النسخ الاحتياطي السحابي</td>
                  <td className="p-2 border border-slate-200">ربط حساب جوجل درايف الخاص بإدارة المدرسة لتنفيذ نسخ احتياطي تلقائي ومجدول بعيداً عن أي طرف خارجي.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">النسخ المحلي بضغطة زر</td>
                  <td className="p-2 border border-slate-200">تصدير ملف نسخة كاملة لقاعدة بيانات المدرسة على حاسوب المدير مع إمكانية الاستعادة الآمنة بعد التحقق.</td>
                </tr>
                <tr className="even:bg-slate-50">
                  <td className="p-2 border border-slate-200 font-bold">تشفير الحسابات واستعادتها</td>
                  <td className="p-2 border border-slate-200">تشفير كلمات المرور بخوارزميات حديثة، رموز تحقق مؤقتة لاستعادة كلمة المرور عبر البريد الإلكتروني، وإلزام التغيير بعد كلمة المرور المؤقتة.</td>
                </tr>
              </tbody>
            </table>
          </EBookPageShell>

          {/* ================ الصفحة 25: خطة البدء السريع والأسئلة الشائعة والتواصل ================ */}
          <EBookPageShell
            pageNumber={25}
            chapterBadge="الفصل ٢٥ — الختام"
            title="خطة البدء السريع والأسئلة الشائعة والتواصل"
            subtitle="خارطة طريق عملية لتشغيل مدرستك خلال أيام قليلة، مع إجابات واضحة لأكثر الاستفسارات شيوعاً."
            platformName={platformName}
            primaryColor={primaryColor}
            accentColor={accentColor}
          >
            <h3 className="font-title text-sm font-extrabold" style={{ color: primaryColor }}>
              خطة تفعيل مدرستك في خمس خطوات واضحة
            </h3>
            <div className="grid grid-cols-5 gap-2 text-center text-[10.5px]">
              {[
                { n: '١', t: 'التسجيل والاعتماد' },
                { n: '٢', t: 'تخصيص البوابة والشعار' },
                { n: '٣', t: 'إدخال الصفوف والطلاب' },
                { n: '٤', t: 'تعيين المعلمين والجدول' },
                { n: '٥', t: 'إطلاق النتائج والمالية' },
              ].map((s) => (
                <div key={s.n} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 flex flex-col items-center gap-1">
                  <span className="w-6 h-6 rounded-full text-white font-extrabold flex items-center justify-center" style={{ backgroundColor: accentColor }}>
                    {s.n}
                  </span>
                  <span className="font-bold text-slate-900 leading-tight">{s.t}</span>
                </div>
              ))}
            </div>

            <h3 className="font-title text-sm font-extrabold mt-1" style={{ color: primaryColor }}>
              أبرز الأسئلة الشائعة وإجاباتها
            </h3>
            <div className="flex flex-col gap-2">
              {[
                { q: 'هل تعمل المنصة والفصول الافتراضية على الإنترنت الضعيف؟', a: 'نعم، صُممت الواجهات لتكون خفيفة جداً مع وضع توفير البيانات الفائق (الصوت والسبورة فقط) للعمل بثبات على الشبكات البطيئة.' },
                { q: 'هل يمكن الاحتفاظ بنسخة احتياطية مستقلة لبيانات مدرستنا؟', a: 'بالتأكيد، نوفر النسخ التلقائي على حساب جوجل درايف الخاص بمدرستكم بالإضافة إلى زر تصدير واستعادة محلية بضغطة زر.' },
                { q: 'هل يدعم النظام المحصلة الثلاثية من ٢٠ درجة والاختبار من ٣٠ درجة؟', a: 'نعم، يدعم المعادلات الرسمية الكاملة مع جبر الكسور وإغلاق الأعوام المعتمدة لمنع التعديل غير المصرّح به.' },
                { q: 'هل يستطيع المعلم تعديل درجات مواد أخرى أو صفوف غير صفوفه؟', a: 'لا، تمنع الصلاحيات الصارمة على الخادم أي معلم من الوصول لغير المواد والصفوف المسندة إليه من مدير المدرسة.' },
              ].map((faq) => (
                <div key={faq.q} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="font-bold text-[12px]" style={{ color: primaryColor }}>
                    س: {faq.q}
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5 leading-relaxed">ج: {faq.a}</div>
                </div>
              ))}
            </div>

            {/* بطاقة الختام والتواصل */}
            <div
              className="rounded-xl p-5 text-white flex flex-col gap-2.5 mt-2"
              style={{ background: `linear-gradient(135deg, ${primaryColor} 0%, ${accentColor} 100%)` }}
            >
              <div className="font-display text-lg font-extrabold">
                ابدأ التحوّل الرقمي لمدرستك مع {platformName} اليوم
              </div>
              <p className="text-xs text-slate-100 leading-relaxed">
                فريقنا جاهز لدعم إدارتكم في التأسيس والتدريب والتهيئة الكاملة لضمان انتقال سلس ومريح لجميع المعلمين والطلاب وأولياء الأمور.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-white/25 text-[11px]">
                <div>
                  <span className="text-teal-200 block font-bold">العنوان</span>
                  <span>{contactAddress}</span>
                </div>
                <div>
                  <span className="text-teal-200 block font-bold">الهاتف والواتساب</span>
                  <span>{supportPhone}</span>
                </div>
                <div>
                  <span className="text-teal-200 block font-bold">البريد الإلكتروني</span>
                  <span>{supportEmail}</span>
                </div>
              </div>
            </div>
          </EBookPageShell>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default PlatformComprehensiveEBook;
