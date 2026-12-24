import React from 'react';

interface DiagramProps {
  primaryColor?: string;
  accentColor?: string;
}

const FONT = "'Cairo', 'Tajawal', sans-serif";

/** الصفحة 3: رسم توضيحي للبنية السحابية متعددة المدارس */
export const ArchitectureDiagramSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 220"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="مخطط البنية السحابية متعددة المدارس وعزل البيانات"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="220" fill="#F8FAFC" />
    {/* الطبقة العليا */}
    <rect x="190" y="14" width="340" height="44" rx="10" fill={primaryColor} />
    <text x="360" y="34" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700">
      السحابة المركزية — منصة نجاح التعليمية
    </text>
    <text x="360" y="50" textAnchor="middle" fill="#BFDBFE" fontSize="10">
      بنية متعددة المدارس مع فصل تام للملفات والصلاحيات
    </text>

    {/* خطوط الربط */}
    <line x1="360" y1="58" x2="360" y2="86" stroke={accentColor} strokeWidth="2.5" />
    <line x1="125" y1="86" x2="595" y2="86" stroke={accentColor} strokeWidth="2.5" />
    <line x1="125" y1="86" x2="125" y2="104" stroke={accentColor} strokeWidth="2.5" />
    <line x1="360" y1="86" x2="360" y2="104" stroke={accentColor} strokeWidth="2.5" />
    <line x1="595" y1="86" x2="595" y2="104" stroke={accentColor} strokeWidth="2.5" />

    {/* 3 مدارس معزولة */}
    {[
      { x: 30, title: 'بيئة المدرسة الأولى', sub: 'نطاق مستقل وبيانات معزولة', color: '#0F766E' },
      { x: 265, title: 'بيئة المدرسة الثانية', sub: 'هوية وشعار وصلاحيات مستقلة', color: primaryColor },
      { x: 500, title: 'بيئة المدرسة الثالثة', sub: 'أرشيف ونسخ احتياطي خاص', color: '#1E40AF' },
    ].map((box) => (
      <g key={box.x}>
        <rect x={box.x} y="104" width="190" height="72" rx="10" fill="#FFFFFF" stroke={box.color} strokeWidth="2" />
        <rect x={box.x} y="104" width="190" height="24" rx="8" fill={box.color} />
        <text x={box.x + 95} y="121" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700">
          {box.title}
        </text>
        <text x={box.x + 95} y="144" textAnchor="middle" fill="#334155" fontSize="10.5" fontWeight="600">
          {box.sub}
        </text>
        <text x={box.x + 95} y="162" textAnchor="middle" fill="#64748B" fontSize="9.5">
          طلاب • معلمون • درجات • مالية
        </text>
      </g>
    ))}

    {/* شريط القاعدة */}
    <rect x="60" y="188" width="600" height="22" rx="6" fill="#E2E8F0" />
    <text x="360" y="203" textAnchor="middle" fill="#1E293B" fontSize="10.5" fontWeight="700">
      جدار عزل بيانات صارم: لا يمكن لأي مدرسة الاطلاع على سجلات مدرسة أخرى إطلاقاً
    </text>
  </svg>
);

/** الصفحة 4: مخطط نظام التنقل الحديث وتجربة المستخدم */
export const NavigationUxDiagramSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 225"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="مخطط تجربة التنقل في الحاسوب والهاتف الذكي"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="225" fill="#F8FAFC" />
    {/* إطار الحاسوب */}
    <rect x="24" y="18" width="460" height="190" rx="10" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
    <rect x="24" y="18" width="460" height="28" rx="8" fill={primaryColor} />
    <text x="254" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">
      واجهة الحاسوب — الشريط العلوي والإجراءات السريعة
    </text>

    {/* القائمة الجانبية اليمنى */}
    <rect x="354" y="48" width="128" height="158" fill="#EFF6FF" stroke="#BFDBFE" strokeWidth="1" />
    <text x="418" y="68" textAnchor="middle" fill={primaryColor} fontSize="10.5" fontWeight="700">
      قائمة جانبية يمنى
    </text>
    {['المؤشرات العامة', 'الشؤون التعليمية', 'الفصول والواجبات', 'الكنترول والدرجات', 'المالية والتواصل'].map((lbl, i) => (
      <g key={lbl}>
        <rect
          x="364"
          y={78 + i * 24}
          width="108"
          height="19"
          rx="4"
          fill={i === 0 ? primaryColor : '#FFFFFF'}
          stroke={i === 0 ? primaryColor : '#CBD5E1'}
        />
        <text
          x="418"
          y={91 + i * 24}
          textAnchor="middle"
          fill={i === 0 ? '#FFFFFF' : '#334155'}
          fontSize="9.5"
          fontWeight="600"
        >
          {lbl}
        </text>
      </g>
    ))}

    {/* منطقة المحتوى */}
    <rect x="38" y="58" width="302" height="32" rx="6" fill="#CCFBF1" stroke={accentColor} />
    <text x="189" y="78" textAnchor="middle" fill="#115E59" fontSize="10" fontWeight="700">
      شريط الإجراءات السريعة • جرس الإشعارات • مبدّل اللغة
    </text>
    <rect x="38" y="100" width="94" height="44" rx="6" fill="#F1F5F9" stroke="#CBD5E1" />
    <rect x="142" y="100" width="94" height="44" rx="6" fill="#F1F5F9" stroke="#CBD5E1" />
    <rect x="246" y="100" width="94" height="44" rx="6" fill="#F1F5F9" stroke="#CBD5E1" />
    <text x="85" y="126" textAnchor="middle" fill="#334155" fontSize="9.5" fontWeight="700">مؤشر الأداء</text>
    <text x="189" y="126" textAnchor="middle" fill="#334155" fontSize="9.5" fontWeight="700">الحضور اليومي</text>
    <text x="293" y="126" textAnchor="middle" fill="#334155" fontSize="9.5" fontWeight="700">الحصص المباشرة</text>
    <rect x="38" y="154" width="302" height="44" rx="6" fill="#F8FAFC" stroke="#CBD5E1" strokeDasharray="4 3" />
    <text x="189" y="180" textAnchor="middle" fill="#475569" fontSize="10">مساحة العمل الرئيسية المنظمة بدون تكدّس تبويبات</text>

    {/* إطار الجوال */}
    <rect x="526" y="18" width="166" height="190" rx="18" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2.5" />
    <rect x="536" y="34" width="146" height="22" rx="5" fill={primaryColor} />
    <text x="609" y="49" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700">
      عرض الهاتف الذكي
    </text>
    <rect x="538" y="64" width="142" height="46" rx="6" fill="#F1F5F9" stroke="#CBD5E1" />
    <text x="609" y="90" textAnchor="middle" fill="#334155" fontSize="9.5" fontWeight="600">بطاقات مرنة ومتجاوبة</text>
    <rect x="538" y="118" width="142" height="46" rx="6" fill="#CCFBF1" stroke={accentColor} />
    <text x="609" y="144" textAnchor="middle" fill="#115E59" fontSize="9.5" fontWeight="700">قائمة جانبية منزلقة</text>
    <rect x="534" y="172" width="150" height="28" rx="6" fill="#0F172A" />
    <text x="609" y="190" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="700">
      شريط سفلي سريع + القائمة
    </text>
  </svg>
);

/** الصفحة 6: رحلة تسجيل واعتماد المدارس الجديدة */
export const OnboardingFlowDiagramSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => {
  const steps = [
    { num: '١', title: 'إدخال بيانات المدرسة', sub: 'الاسم والنطاق الفرعي' },
    { num: '٢', title: 'اختيار الباقة والسداد', sub: 'إرفاق سند التحويل' },
    { num: '٣', title: 'مراجعة مالك المنصة', sub: 'التحقق من الإيصال' },
    { num: '٤', title: 'تفعيل فوري للمدرسة', sub: 'إطلاق البوابة والمدير' },
  ];
  return (
    <svg
      viewBox="0 0 720 140"
      className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
      role="img"
      aria-label="خطوات تسجيل واعتماد مدرسة جديدة"
      style={{ fontFamily: FONT }}
    >
      <rect x="0" y="0" width="720" height="140" fill="#F8FAFC" />
      {steps.map((st, idx) => {
        // من اليمين إلى اليسار (اتجاه عربي)
        const x = 538 - idx * 172;
        return (
          <g key={st.num}>
            <rect x={x} y="24" width="150" height="92" rx="12" fill="#FFFFFF" stroke={idx === 3 ? accentColor : primaryColor} strokeWidth="2" />
            <circle cx={x + 75} cy="48" r="14" fill={idx === 3 ? accentColor : primaryColor} />
            <text x={x + 75} y="53" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="800">
              {st.num}
            </text>
            <text x={x + 75} y="80" textAnchor="middle" fill="#0F172A" fontSize="11" fontWeight="700">
              {st.title}
            </text>
            <text x={x + 75} y="99" textAnchor="middle" fill="#475569" fontSize="9.5">
              {st.sub}
            </text>
            {idx < 3 && (
              <path
                d={`M ${x - 2} 70 L ${x - 20} 70 M ${x - 14} 64 L ${x - 20} 70 L ${x - 14} 76`}
                fill="none"
                stroke={accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
};

/** الصفحة 9: البوابات المستقلة والنطاقات الفرعية */
export const SubdomainIsolationSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 175"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="تخصيص البوابة المستقلة لكل مدرسة مع حقوق المنصة"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="175" fill="#F8FAFC" />
    <rect x="30" y="16" width="660" height="142" rx="12" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2" />
    <rect x="30" y="16" width="660" height="30" rx="10" fill={primaryColor} />
    <text x="360" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
      بوابة المدرسة الإلكترونية المستقلة — عنوان فرعي خاص وهوية بصرية كاملة
    </text>
    {[
      { x: 500, label: 'شعار وألوان المدرسة', desc: 'تخصيص فوري للهوية' },
      { x: 278, label: 'أخبار وإعلانات المدرسة', desc: 'معرض صور وفعاليات' },
      { x: 56, label: 'بوابة النتائج والأوائل', desc: 'بحث فوري برقم الجلوس' },
    ].map((c) => (
      <g key={c.x}>
        <rect x={c.x} y="62" width="166" height="58" rx="8" fill="#EFF6FF" stroke="#93C5FD" />
        <text x={c.x + 83} y="86" textAnchor="middle" fill={primaryColor} fontSize="11" fontWeight="700">
          {c.label}
        </text>
        <text x={c.x + 83} y="106" textAnchor="middle" fill="#334155" fontSize="9.5">
          {c.desc}
        </text>
      </g>
    ))}
    <rect x="30" y="132" width="660" height="26" rx="6" fill={accentColor} />
    <text x="360" y="149" textAnchor="middle" fill="#FFFFFF" fontSize="10.5" fontWeight="700">
      شريط حقوق ثابت أسفل البوابة: جميع الحقوق محفوظة — مدعوم بواسطة منصة نجاح التعليمية
    </text>
  </svg>
);

/** الصفحة 11: البطاقة المدرسية الذكية برمز الاستجابة السريعة */
export const StudentIdQrDiagramSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 175"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="نموذج البطاقة المدرسية الذكية المزودة برمز الاستجابة السريعة"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="175" fill="#F8FAFC" />
    <rect x="170" y="14" width="380" height="146" rx="14" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2.5" />
    <rect x="170" y="14" width="380" height="36" rx="11" fill={primaryColor} />
    <text x="530" y="37" textAnchor="end" fill="#FFFFFF" fontSize="12" fontWeight="800">
      البطاقة المدرسية الرسمية للطالب
    </text>
    <text x="190" y="36" textAnchor="start" fill="#99F6E4" fontSize="10" fontWeight="700">
      العام ١٤٤٧ / ٢٠٢٦
    </text>

    {/* بيانات الطالب يميناً */}
    <text x="530" y="72" textAnchor="end" fill="#64748B" fontSize="9.5">اسم الطالب الثلاثي</text>
    <text x="530" y="89" textAnchor="end" fill="#0F172A" fontSize="12.5" fontWeight="800">أحمد محمد عبدالله اليماني</text>
    <text x="530" y="111" textAnchor="end" fill="#64748B" fontSize="9.5">الصف والشعبة</text>
    <text x="530" y="126" textAnchor="end" fill="#1E293B" fontSize="11" fontWeight="700">الثالث الثانوي العلمي — شعبة (أ)</text>
    <text x="530" y="147" textAnchor="end" fill={accentColor} fontSize="10.5" fontWeight="700">رقم الجلوس: ٢٠٤٨١٥</text>

    {/* مربع رمز الاستجابة السريعة يساراً */}
    <rect x="194" y="64" width="78" height="78" rx="8" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1.5" />
    <rect x="202" y="72" width="18" height="18" fill="#0F172A" />
    <rect x="206" y="76" width="10" height="10" fill="#FFFFFF" />
    <rect x="246" y="72" width="18" height="18" fill="#0F172A" />
    <rect x="250" y="76" width="10" height="10" fill="#FFFFFF" />
    <rect x="202" y="116" width="18" height="18" fill="#0F172A" />
    <rect x="206" y="120" width="10" height="10" fill="#FFFFFF" />
    <rect x="228" y="96" width="10" height="10" fill="#0F172A" />
    <rect x="246" y="112" width="8" height="8" fill="#0F172A" />
    <rect x="234" y="122" width="14" height="10" fill={accentColor} />
    <text x="233" y="154" textAnchor="middle" fill="#475569" fontSize="8.5" fontWeight="700">رمز التحقق السريع</text>
  </svg>
);

/** الصفحة 14: البث المباشر ووضع توفير الإنترنت */
export const LiveKitLowBandwidthSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 165"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="مقارنة وضع البث الكامل ووضع توفير الإنترنت الفائق"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="165" fill="#F8FAFC" />
    {/* بطاقة الوضع الكامل */}
    <rect x="380" y="18" width="312" height="130" rx="10" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2" />
    <rect x="380" y="18" width="312" height="28" rx="8" fill={primaryColor} />
    <text x="536" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700">
      وضع البث الكامل (شبكة جيدة)
    </text>
    <text x="536" y="68" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="700">
      صوت عالي الوضوح + كاميرا المعلم + مشاركة الشاشة
    </text>
    <rect x="416" y="84" width="240" height="16" rx="8" fill="#E2E8F0" />
    <rect x="416" y="84" width="192" height="16" rx="8" fill={primaryColor} />
    <text x="536" y="120" textAnchor="middle" fill="#475569" fontSize="10">
      تكيف تلقائي للدقة عند تذبذب السرعة دون انقطاع
    </text>

    {/* بطاقة توفير البيانات */}
    <rect x="28" y="18" width="312" height="130" rx="10" fill="#FFFFFF" stroke={accentColor} strokeWidth="2" />
    <rect x="28" y="18" width="312" height="28" rx="8" fill={accentColor} />
    <text x="184" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700">
      وضع توفير الإنترنت الفائق (شبكة ضعيفة)
    </text>
    <text x="184" y="68" textAnchor="middle" fill="#0F172A" fontSize="10.5" fontWeight="700">
      صوت واضح فقط + السبورة التفاعلية بدون فيديو ثقيل
    </text>
    <rect x="64" y="84" width="240" height="16" rx="8" fill="#E2E8F0" />
    <rect x="64" y="84" width="54" height="16" rx="8" fill={accentColor} />
    <text x="184" y="120" textAnchor="middle" fill="#0F766E" fontSize="10" fontWeight="700">
      استهلاك أقل بنسبة تصل إلى ٨٠٪ من باقة البيانات
    </text>
  </svg>
);

/** الصفحة 15: السبورة التفاعلية وأدوات ضبط الصف */
export const InteractiveWhiteboardSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 185"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="مخطط السبورة التفاعلية وأدوات إدارة الصف المباشر"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="185" fill="#F8FAFC" />
    <rect x="24" y="14" width="672" height="156" rx="12" fill="#0F172A" />
    {/* شريط الأدوات العلوي */}
    <rect x="42" y="26" width="636" height="28" rx="6" fill="#1E293B" />
    <text x="360" y="44" textAnchor="middle" fill="#E2E8F0" fontSize="10.5" fontWeight="700">
      أدوات السبورة: قلم بألوان متعددة  •  ممحاة  •  إدراج صور الدروس  •  تراجع ومسح  •  حفظ لقطة
    </text>

    {/* اللوحة البيضاء */}
    <rect x="190" y="64" width="488" height="92" rx="8" fill="#FFFFFF" />
    <text x="434" y="92" textAnchor="middle" fill={primaryColor} fontSize="13" fontWeight="800">
      مساحة الشرح التفاعلية المتزامنة بين المعلم والطلاب
    </text>
    <line x1="250" y1="108" x2="618" y2="108" stroke={accentColor} strokeWidth="2.5" strokeDasharray="6 4" />
    <text x="434" y="132" textAnchor="middle" fill="#334155" fontSize="11">
      كل رسمة أو ملاحظة يكتبها المعلم تظهر فوراً على شاشات جميع الطلاب الحاضرين
    </text>

    {/* لوحة التحكم الجانبية للمعلم */}
    <rect x="42" y="64" width="136" height="92" rx="8" fill="#1E293B" stroke="#334155" />
    <text x="110" y="84" textAnchor="middle" fill="#5EEAD4" fontSize="10.5" fontWeight="700">ضبط الصف المباشر</text>
    <text x="110" y="104" textAnchor="middle" fill="#FFFFFF" fontSize="9.5">• كتم صوت الجميع</text>
    <text x="110" y="121" textAnchor="middle" fill="#FFFFFF" fontSize="9.5">• قائمة رفع اليد</text>
    <text x="110" y="138" textAnchor="middle" fill="#FFFFFF" fontSize="9.5">• تصويت وحضور آلي</text>
  </svg>
);

/** الصفحة 16: معادلة المحصلة الثلاثية 20 + 30 = 50 درجة */
export const AssessmentEquationSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 155"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="معادلة توزيع الدرجات: المحصلة الثلاثية 20 + الاختبار 30 = 50 درجة للفصل"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="155" fill="#F8FAFC" />
    {/* المحصلة */}
    <rect x="476" y="24" width="214" height="106" rx="12" fill="#FFFFFF" stroke={accentColor} strokeWidth="2.5" />
    <text x="583" y="48" textAnchor="middle" fill={accentColor} fontSize="11.5" fontWeight="800">
      المحصلة التراكمية (٣ أشهر)
    </text>
    <text x="583" y="84" textAnchor="middle" fill="#0F172A" fontSize="30" fontWeight="800">٢٠</text>
    <text x="583" y="108" textAnchor="middle" fill="#475569" fontSize="10">متوسط (الشهر ١ + ٢ + ٣) مع الجبر</text>

    <text x="454" y="85" textAnchor="middle" fill={primaryColor} fontSize="28" fontWeight="800">+</text>

    {/* الاختبار النهائي */}
    <rect x="266" y="24" width="166" height="106" rx="12" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2.5" />
    <text x="349" y="48" textAnchor="middle" fill={primaryColor} fontSize="11.5" fontWeight="800">
      اختبار نهاية الفصل
    </text>
    <text x="349" y="84" textAnchor="middle" fill="#0F172A" fontSize="30" fontWeight="800">٣٠</text>
    <text x="349" y="108" textAnchor="middle" fill="#475569" fontSize="10">الدرجة التحريرية الرسمية</text>

    <text x="242" y="85" textAnchor="middle" fill={primaryColor} fontSize="28" fontWeight="800">=</text>

    {/* المجموع الفصلي والسنوي */}
    <rect x="30" y="24" width="190" height="106" rx="12" fill={primaryColor} />
    <text x="125" y="48" textAnchor="middle" fill="#BFDBFE" fontSize="11" fontWeight="700">
      مجموع الفصل الدراسي
    </text>
    <text x="125" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="30" fontWeight="800">٥٠</text>
    <text x="125" y="109" textAnchor="middle" fill="#99F6E4" fontSize="10.5" fontWeight="700">
      النتيجة السنوية (فصلان) = ١٠٠ درجة
    </text>
  </svg>
);

/** الصفحة 17: حواجز الأمان ومنع الأخطاء في الكنترول */
export const ErrorProofControlSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => {
  const gates = [
    { x: 540, title: 'حاجز الحدود الرقمية', desc: 'رفض أي درجة تفوق العظمى' },
    { x: 372, title: 'النطق الصوتي العربي', desc: 'قراءة الدرجة فور إدخالها' },
    { x: 204, title: 'المطابقة المزدوجة', desc: 'مراجعة قبل الاعتماد النهائي' },
    { x: 36, title: 'قفل العام المعتمد', desc: 'منع أي تعديل بعد النشر' },
  ];
  return (
    <svg
      viewBox="0 0 720 140"
      className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
      role="img"
      aria-label="أربع طبقات لمنع أخطاء رصد الدرجات وحماية النتائج"
      style={{ fontFamily: FONT }}
    >
      <rect x="0" y="0" width="720" height="140" fill="#F8FAFC" />
      {gates.map((g, i) => (
        <g key={g.title}>
          <rect x={g.x} y="24" width="146" height="90" rx="10" fill={i === 3 ? primaryColor : '#FFFFFF'} stroke={i === 3 ? primaryColor : accentColor} strokeWidth="2" />
          <text x={g.x + 73} y="56" textAnchor="middle" fill={i === 3 ? '#FFFFFF' : primaryColor} fontSize="11" fontWeight="800">
            {g.title}
          </text>
          <text x={g.x + 73} y="82" textAnchor="middle" fill={i === 3 ? '#DBEAFE' : '#475569'} fontSize="9.5">
            {g.desc}
          </text>
          {i < 3 && (
            <path
              d={`M ${g.x - 3} 69 L ${g.x - 19} 69 M ${g.x - 13} 63 L ${g.x - 19} 69 L ${g.x - 13} 75`}
              fill="none"
              stroke={accentColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>
      ))}
    </svg>
  );
};

/** الصفحة 24: طبقات الأمان والنسخ الاحتياطي السحابي والمحلي */
export const BackupSecurityDiagramSvg: React.FC<DiagramProps> = ({
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
}) => (
  <svg
    viewBox="0 0 720 175"
    className="w-full h-auto rounded-lg border border-slate-200 bg-slate-50"
    role="img"
    aria-label="منظومة الأمان وعزل البيانات والنسخ الاحتياطي السحابي والمحلي"
    style={{ fontFamily: FONT }}
  >
    <rect x="0" y="0" width="720" height="175" fill="#F8FAFC" />
    {/* مركز بيانات المدرسة */}
    <rect x="255" y="16" width="210" height="48" rx="10" fill={primaryColor} />
    <text x="360" y="37" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">
      قاعدة بيانات المدرسة المعزولة
    </text>
    <text x="360" y="53" textAnchor="middle" fill="#BFDBFE" fontSize="9.5">
      صلاحيات مشفّرة وسجل تدقيق كامل
    </text>

    <line x1="310" y1="64" x2="185" y2="96" stroke={accentColor} strokeWidth="2.5" />
    <line x1="410" y1="64" x2="535" y2="96" stroke={primaryColor} strokeWidth="2.5" />

    {/* السحابة */}
    <rect x="44" y="96" width="282" height="62" rx="10" fill="#CCFBF1" stroke={accentColor} strokeWidth="2" />
    <text x="185" y="121" textAnchor="middle" fill="#115E59" fontSize="11.5" fontWeight="800">
      نسخ احتياطي سحابي معزول
    </text>
    <text x="185" y="142" textAnchor="middle" fill="#134E4A" fontSize="10">
      حفظ تلقائي ومجدول على حساب جوجل درايف للمدرسة
    </text>

    {/* المحلي */}
    <rect x="394" y="96" width="282" height="62" rx="10" fill="#DBEAFE" stroke={primaryColor} strokeWidth="2" />
    <text x="535" y="121" textAnchor="middle" fill={primaryColor} fontSize="11.5" fontWeight="800">
      نسخ احتياطي محلي بضغطة زر
    </text>
    <text x="535" y="142" textAnchor="middle" fill="#1E3A8A" fontSize="10">
      تصدير واستعادة كاملة لملف بيانات المدرسة على الحاسوب
    </text>
  </svg>
);
