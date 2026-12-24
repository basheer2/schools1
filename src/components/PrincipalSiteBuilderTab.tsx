import React, { useState } from 'react';
import type {
  CustomContentSection,
  DesignBorderRadius,
  DesignCardLayout,
  DesignFontFamily,
  DesignHeroLayout,
  School,
  SchoolFacultyMember,
  SchoolGalleryItem,
  SchoolHomepageConfig,
  SchoolNewsCategory,
  SchoolNewsPost,
} from '../types';
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_SCHOOL_SECTIONS,
  getButtonRadiusClass,
  getContrastForeground,
  getFontCssValue,
  getRadiusClass,
} from '../utils/themeDesign';
import { BrandLogo } from './BrandLogo';

interface PrincipalSiteBuilderTabProps {
  school: School;
  homepageDraft: SchoolHomepageConfig;
  setHomepageDraft: React.Dispatch<React.SetStateAction<SchoolHomepageConfig | null>>;
  schoolNews: SchoolNewsPost[];
  canManageNews: boolean;
  canPublish: boolean;
  imagePresets: { label: string; url: string }[];
  newsCategories: SchoolNewsCategory[];
  onSaveHomepage: (e: React.FormEvent) => Promise<void>;
  onTogglePublish: () => Promise<void>;
  onPublishNews: (
    payload: {
      title: string;
      summary: string;
      body: string;
      category: SchoolNewsCategory;
      eventDate: string;
      imageUrl: string;
      pinned: boolean;
    },
    resetForm: () => void
  ) => Promise<void>;
  onToggleNewsProp: (post: SchoolNewsPost, field: 'pinned' | 'published') => Promise<void>;
  onDeleteNews: (postId: string) => Promise<void>;
  onOpenSchoolSite?: (slug: string) => void;
  onError: (msg: string) => void;
}

export const PrincipalSiteBuilderTab: React.FC<PrincipalSiteBuilderTabProps> = ({
  school,
  homepageDraft,
  setHomepageDraft,
  schoolNews,
  canManageNews,
  canPublish,
  imagePresets,
  newsCategories,
  onSaveHomepage,
  onTogglePublish,
  onPublishNews,
  onToggleNewsProp,
  onDeleteNews,
  onOpenSchoolSite,
  onError,
}) => {
  const [galleryTitle, setGalleryTitle] = useState('');
  const [galleryImageUrl, setGalleryImageUrl] = useState(imagePresets[0]?.url || '');

  const [customTitle, setCustomTitle] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState('');

  const [facultyName, setFacultyName] = useState('');
  const [facultyRole, setFacultyRole] = useState('معلم أول');
  const [facultySubject, setFacultySubject] = useState('');
  const [facultyBio, setFacultyBio] = useState('');

  const [newsForm, setNewsForm] = useState({
    title: '',
    summary: '',
    body: '',
    category: newsCategories[0] || ('أخبار المدرسة' as SchoolNewsCategory),
    eventDate: '',
    imageUrl: imagePresets[0]?.url || '',
    pinned: false,
  });

  const sortedSections = (() => {
    const base =
      homepageDraft.sections && homepageDraft.sections.length > 0
        ? [...homepageDraft.sections]
        : [...DEFAULT_SCHOOL_SECTIONS];
    const existingIds = new Set(base.map((s) => s.id));
    const missing = DEFAULT_SCHOOL_SECTIONS.filter((def) => !existingIds.has(def.id));
    if (missing.length > 0) {
      const contactIdx = base.findIndex((s) => s.type === 'contact');
      if (contactIdx >= 0) {
        base.splice(contactIdx, 0, ...missing);
      } else {
        base.push(...missing);
      }
    }
    return base
      .map((s, idx) => ({ ...s, order: idx + 1 }))
      .sort((a, b) => a.order - b.order);
  })();

  const readImageFile = (
    file: File | undefined,
    onDone: (dataUrl: string) => void,
    clearInput: () => void
  ) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onError('صيغة الصورة غير مدعومة. يرجى اختيار PNG أو JPG أو WEBP.');
      clearInput();
      return;
    }
    if (file.size > 2_000_000) {
      onError('حجم الصورة يجب ألا يتجاوز 2 ميجابايت.');
      clearInput();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onDone(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= sortedSections.length) return;
    const copy = [...sortedSections];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    setHomepageDraft({
      ...homepageDraft,
      sections: copy.map((s, i) => ({ ...s, order: i + 1 })),
    });
  };

  const toggleSectionVisibility = (id: string) => {
    setHomepageDraft({
      ...homepageDraft,
      sections: sortedSections.map((s) =>
        s.id === id ? { ...s, visible: !s.visible } : s
      ),
    });
  };

  const handleAddGalleryItem = () => {
    if (!galleryTitle.trim() || !galleryImageUrl.trim()) {
      onError('يرجى إدخال عنوان الصورة واختيار أو رفع صورة للمعرض.');
      return;
    }
    const nextItem: SchoolGalleryItem = {
      id: `gal-${Date.now().toString(36)}`,
      title: galleryTitle.trim(),
      imageUrl: galleryImageUrl.trim(),
    };
    setHomepageDraft({
      ...homepageDraft,
      gallery: [...(homepageDraft.gallery || []), nextItem],
    });
    setGalleryTitle('');
  };

  const handleDeleteGalleryItem = (id: string) => {
    setHomepageDraft({
      ...homepageDraft,
      gallery: (homepageDraft.gallery || []).filter((g) => g.id !== id),
    });
  };

  const handleAddCustomSection = () => {
    if (!customTitle.trim() || !customBody.trim()) {
      onError('عنوان القسم المخصص ومحتواه مطلوبان.');
      return;
    }
    const nextId = `custom-${Date.now().toString(36)}`;
    const nextCustom: CustomContentSection = {
      id: nextId,
      title: customTitle.trim(),
      body: customBody.trim(),
      imageUrl: customImageUrl.trim() || undefined,
      visible: true,
    };
    setHomepageDraft({
      ...homepageDraft,
      customSections: [...(homepageDraft.customSections || []), nextCustom],
      sections: [
        ...sortedSections,
        {
          id: nextId,
          type: 'custom',
          label: nextCustom.title,
          visible: true,
          order: sortedSections.length + 1,
        },
      ],
    });
    setCustomTitle('');
    setCustomBody('');
    setCustomImageUrl('');
  };

  const handleDeleteCustomSection = (id: string) => {
    setHomepageDraft({
      ...homepageDraft,
      customSections: (homepageDraft.customSections || []).filter((c) => c.id !== id),
      sections: sortedSections
        .filter((s) => s.id !== id)
        .map((s, i) => ({ ...s, order: i + 1 })),
    });
  };

  const handleAddFacultyMember = () => {
    if (!facultyName.trim()) {
      onError('يرجى إدخال اسم عضو الهيئة التعليمية أو الإدارية.');
      return;
    }
    const nextMember: SchoolFacultyMember = {
      id: `fac-${Date.now().toString(36)}`,
      name: facultyName.trim(),
      role: facultyRole.trim() || 'عضو هيئة تعليمية',
      subject: facultySubject.trim(),
      bio: facultyBio.trim(),
    };
    setHomepageDraft({
      ...homepageDraft,
      facultyMembers: [...(homepageDraft.facultyMembers || []), nextMember],
    });
    setFacultyName('');
    setFacultySubject('');
    setFacultyBio('');
  };

  const handleDeleteFacultyMember = (id: string) => {
    setHomepageDraft({
      ...homepageDraft,
      facultyMembers: (homepageDraft.facultyMembers || []).filter((m) => m.id !== id),
    });
  };

  const previewPrimary = homepageDraft.primaryColor || '#1E3A8A';
  const previewAccent = homepageDraft.accentColor || '#006A61';
  const previewBg = homepageDraft.backgroundColor || '#F8FAFC';
  const previewOnPrimary = getContrastForeground(previewPrimary);
  const previewOnAccent = getContrastForeground(previewAccent);
  const previewRadius = getRadiusClass(homepageDraft.borderRadius);
  const previewBtnRadius = getButtonRadiusClass(homepageDraft.borderRadius);

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Header + Public Results Toggle */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md">
        <div>
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            تخصيص تصميم ومحتوى الصفحة الرئيسية للمدرسة
          </h2>
          <p dir="ltr" className="font-body text-body-sm text-light-primary text-right">
            https://{school.subdomain} · ?school={school.subdomain.split('.')[0]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          {/* Public Results Visibility Switch */}
          <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface">
                السماح بعرض نتائج الطلاب في البحث العام
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                {school.resultsPublished
                  ? 'مفعل — تظهر النتائج في البوابة الموحدة وبوابة المدرسة'
                  : 'متوقف — تظهر رسالة: نتائج هذه المدرسة غير متاحة للعرض حالياً'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={school.resultsPublished}
              disabled={!canPublish}
              onClick={() => void onTogglePublish()}
              className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
                school.resultsPublished ? 'bg-light-secondary' : 'bg-light-outline'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  school.resultsPublished ? 'translate-x-0' : '-translate-x-6'
                }`}
              />
            </button>
          </div>

          {onOpenSchoolSite && (
            <button
              type="button"
              onClick={() => onOpenSchoolSite(school.subdomain)}
              className="inline-flex items-center gap-1.5 px-gutter-md py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                visibility
              </span>
              <span>فتح بوابة المدرسة المستقلة</span>
            </button>
          )}
        </div>
      </div>

      {/* School Portal Theme & Content Customizer + Live Preview */}
      <form
        onSubmit={(e) => void onSaveHomepage(e)}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
          <div>
            <h3 className="font-title text-title-lg text-light-primary">
              مصمم الهوية والتخطيط وأقسام بوابة المدرسة
            </h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              تحكم بالشعار والألوان والخط ونمط العرض والمعرض والأقسام مع معاينة فورية.
            </p>
          </div>
          <button
            type="submit"
            disabled={!canManageNews}
            className="inline-flex items-center gap-1.5 px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              save
            </span>
            <span>حفظ وتطبيق تصميم بوابة المدرسة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
          {/* Controls Column */}
          <div className="xl:col-span-7 flex flex-col gap-gutter-md">
            {/* 1. Logo, Colors & Font */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-md text-light-primary">
                1. شعار المدرسة والألوان ونوع الخط
              </h4>

              <div className="flex flex-wrap items-center gap-3 pb-2 border-b border-light-outline-variant">
                <BrandLogo logoUrl={homepageDraft.logoUrl} />
                <label className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary cursor-pointer hover:border-light-primary">
                  <span>رفع شعار المدرسة (PNG/JPG)</span>
                  <input
                    type="file"
                    disabled={!canManageNews}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      readImageFile(
                        e.target.files?.[0],
                        (dataUrl) => setHomepageDraft({ ...homepageDraft, logoUrl: dataUrl }),
                        () => {
                          e.target.value = '';
                        }
                      )
                    }
                    className="sr-only"
                  />
                </label>
                {homepageDraft.logoUrl && (
                  <button
                    type="button"
                    disabled={!canManageNews}
                    onClick={() => setHomepageDraft({ ...homepageDraft, logoUrl: '' })}
                    className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-error font-label text-label-sm cursor-pointer"
                  >
                    استعادة الافتراضي
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اللون الأساسي</span>
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                    <input
                      type="color"
                      disabled={!canManageNews}
                      value={previewPrimary}
                      onChange={(e) =>
                        setHomepageDraft({
                          ...homepageDraft,
                          primaryColor: e.target.value.toUpperCase(),
                        })
                      }
                      className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                      {previewPrimary}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اللون الثانوي</span>
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                    <input
                      type="color"
                      disabled={!canManageNews}
                      value={previewAccent}
                      onChange={(e) =>
                        setHomepageDraft({
                          ...homepageDraft,
                          accentColor: e.target.value.toUpperCase(),
                        })
                      }
                      className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                      {previewAccent}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">لون الخلفية</span>
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                    <input
                      type="color"
                      disabled={!canManageNews}
                      value={previewBg}
                      onChange={(e) =>
                        setHomepageDraft({
                          ...homepageDraft,
                          backgroundColor: e.target.value.toUpperCase(),
                        })
                      }
                      className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                      {previewBg}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">نوع الخط</span>
                  <select
                    disabled={!canManageNews}
                    value={homepageDraft.fontFamily || 'Cairo'}
                    onChange={(e) =>
                      setHomepageDraft({
                        ...homepageDraft,
                        fontFamily: e.target.value as DesignFontFamily,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    {ALLOWED_FONT_FAMILIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-1">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">شكل الواجهة (Hero)</span>
                  <select
                    disabled={!canManageNews}
                    value={homepageDraft.heroStyle || 'split'}
                    onChange={(e) =>
                      setHomepageDraft({
                        ...homepageDraft,
                        heroStyle: e.target.value as DesignHeroLayout,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="split">عرض جانبي</option>
                    <option value="gradient">تدرج لوني</option>
                    <option value="full-image">صورة كاملة خلفية</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">تخطيط البطاقات</span>
                  <select
                    disabled={!canManageNews}
                    value={homepageDraft.cardLayout || 'grid'}
                    onChange={(e) =>
                      setHomepageDraft({
                        ...homepageDraft,
                        cardLayout: e.target.value as DesignCardLayout,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="grid">شبكة (Grid)</option>
                    <option value="list">قائمة (List)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">استدارة الحواف</span>
                  <select
                    disabled={!canManageNews}
                    value={homepageDraft.borderRadius || 'medium'}
                    onChange={(e) =>
                      setHomepageDraft({
                        ...homepageDraft,
                        borderRadius: e.target.value as DesignBorderRadius,
                      })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    <option value="sharp">حادة</option>
                    <option value="medium">متوسطة</option>
                    <option value="rounded">دائرية</option>
                  </select>
                </label>
              </div>
            </div>

            {/* 2. Texts, Vision, Mission, Contact & Hero Photo */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-md text-light-primary">
                2. النصوص الترحيبية والرؤية وبيانات التواصل
              </h4>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">العنوان الترحيبي الرئيسي</span>
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={homepageDraft.heroTitle}
                  onChange={(e) =>
                    setHomepageDraft({ ...homepageDraft, heroTitle: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">الوصف المختصر</span>
                <textarea
                  rows={2}
                  disabled={!canManageNews}
                  value={homepageDraft.heroSubtitle}
                  onChange={(e) =>
                    setHomepageDraft({ ...homepageDraft, heroSubtitle: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">كلمة مدير المدرسة</span>
                <textarea
                  rows={2}
                  disabled={!canManageNews}
                  value={homepageDraft.principalWelcome}
                  onChange={(e) =>
                    setHomepageDraft({ ...homepageDraft, principalWelcome: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الرؤية</span>
                  <input
                    type="text"
                    disabled={!canManageNews}
                    value={homepageDraft.visionStatement}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, visionStatement: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الرسالة</span>
                  <input
                    type="text"
                    disabled={!canManageNews}
                    value={homepageDraft.missionStatement}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, missionStatement: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">هاتف التواصل</span>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canManageNews}
                    value={homepageDraft.contactPhone}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, contactPhone: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">البريد الرسمي</span>
                  <input
                    type="email"
                    dir="ltr"
                    disabled={!canManageNews}
                    value={homepageDraft.contactEmail}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, contactEmail: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الموقع / الحي</span>
                  <input
                    type="text"
                    disabled={!canManageNews}
                    value={homepageDraft.locationLabel}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, locationLabel: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">شعار / مقولة المدرسة</span>
                  <input
                    type="text"
                    disabled={!canManageNews}
                    value={homepageDraft.motto || ''}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, motto: e.target.value })
                    }
                    placeholder="مثال: بالعلم والعمل نصنع المستقبل"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">رقم واتساب التواصل السريع (+967)</span>
                  <input
                    type="tel"
                    dir="ltr"
                    disabled={!canManageNews}
                    value={homepageDraft.whatsappPhone || ''}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, whatsappPhone: e.target.value })
                    }
                    placeholder="+967770099441"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums"
                  />
                </label>
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">صورة الواجهة الرئيسية</span>
                  <div className="flex items-center gap-2">
                    <select
                      disabled={!canManageNews}
                      value={
                        homepageDraft.heroImageUrl?.startsWith('data:')
                          ? 'custom'
                          : homepageDraft.heroImageUrl
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          setHomepageDraft({ ...homepageDraft, heroImageUrl: e.target.value });
                        }
                      }}
                      className="flex-1 px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      {imagePresets.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                      {homepageDraft.heroImageUrl?.startsWith('data:') && (
                        <option value="custom">صورة مرفوعة</option>
                      )}
                    </select>
                    <label className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary cursor-pointer shrink-0">
                      <span>رفع</span>
                      <input
                        type="file"
                        disabled={!canManageNews}
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) =>
                          readImageFile(
                            e.target.files?.[0],
                            (dataUrl) =>
                              setHomepageDraft({ ...homepageDraft, heroImageUrl: dataUrl }),
                            () => {
                              e.target.value = '';
                            }
                          )
                        }
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Sections Manager + Custom Sections */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-md text-light-primary">
                3. ترتيب وإظهار أقسام بوابة المدرسة
              </h4>
              <div className="divide-y divide-light-outline-variant rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
                {sortedSections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-label text-label-sm text-light-primary tabular-nums w-5">
                        {idx + 1}.
                      </span>
                      <span className="font-title text-title-sm">{sec.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canManageNews || idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        aria-label="تحريك للأعلى"
                        className="w-8 h-8 rounded border border-light-outline-variant flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          arrow_upward
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!canManageNews || idx === sortedSections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        aria-label="تحريك للأسفل"
                        className="w-8 h-8 rounded border border-light-outline-variant flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          arrow_downward
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!canManageNews}
                        onClick={() => toggleSectionVisibility(sec.id)}
                        className={`px-3 py-1 rounded border font-label text-label-sm cursor-pointer ${
                          sec.visible
                            ? 'border-light-secondary text-light-secondary'
                            : 'border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {sec.visible ? 'ظاهر' : 'مخفي'}
                      </button>
                      {sec.type === 'custom' && (
                        <button
                          type="button"
                          disabled={!canManageNews}
                          onClick={() => handleDeleteCustomSection(sec.id)}
                          aria-label="حذف القسم المخصص"
                          className="w-8 h-8 rounded border border-error text-error flex items-center justify-center cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Custom Section Inline */}
              <div className="pt-2 border-t border-light-outline-variant flex flex-col gap-2">
                <span className="font-label text-label-sm text-light-secondary">
                  إضافة قسم مخصص لبوابة المدرسة:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!canManageNews}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="عنوان القسم (مثال: النادي العلمي والروبوت)"
                    className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                  <label className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary text-center cursor-pointer">
                    <span>{customImageUrl ? 'تم إرفاق صورة' : 'رفع صورة للقسم (اختياري)'}</span>
                    <input
                      type="file"
                      disabled={!canManageNews}
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        readImageFile(
                          e.target.files?.[0],
                          (d) => setCustomImageUrl(d),
                          () => {
                            e.target.value = '';
                          }
                        )
                      }
                      className="sr-only"
                    />
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canManageNews}
                    value={customBody}
                    onChange={(e) => setCustomBody(e.target.value)}
                    placeholder="تفاصيل القسم..."
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!canManageNews}
                    onClick={handleAddCustomSection}
                    className="px-3 py-1.5 rounded-lg border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer"
                  >
                    + إدراج القسم المخصص
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Photo Gallery Manager */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-md text-light-primary">
                4. معرض الصور والأنشطة ({(homepageDraft.gallery || []).length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                  placeholder="وصف الصورة (مثال: معمل الحاسب)"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
                <div className="flex items-center gap-1.5">
                  <select
                    disabled={!canManageNews}
                    value={galleryImageUrl.startsWith('data:') ? 'custom' : galleryImageUrl}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') setGalleryImageUrl(e.target.value);
                    }}
                    className="flex-1 px-2 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                  >
                    {imagePresets.map((img) => (
                      <option key={img.url} value={img.url}>
                        {img.label}
                      </option>
                    ))}
                    {galleryImageUrl.startsWith('data:') && (
                      <option value="custom">صورة مرفوعة</option>
                    )}
                  </select>
                  <label className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary cursor-pointer shrink-0">
                    <span>رفع</span>
                    <input
                      type="file"
                      disabled={!canManageNews}
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) =>
                        readImageFile(
                          e.target.files?.[0],
                          (d) => setGalleryImageUrl(d),
                          () => {
                            e.target.value = '';
                          }
                        )
                      }
                      className="sr-only"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={!canManageNews}
                  onClick={handleAddGalleryItem}
                  className="px-3 py-2 rounded-lg border border-light-secondary text-light-secondary font-label text-label-sm hover:bg-light-secondary hover:text-light-on-secondary cursor-pointer"
                >
                  + إضافة للمعرض
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                {(homepageDraft.gallery || []).map((g) => (
                  <div
                    key={g.id}
                    className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden flex flex-col"
                  >
                    <img
                      src={g.imageUrl}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full object-cover"
                    />
                    <div className="p-2 flex items-center justify-between gap-2">
                      <span className="font-label text-label-sm truncate">{g.title}</span>
                      <button
                        type="button"
                        disabled={!canManageNews}
                        onClick={() => handleDeleteGalleryItem(g.id)}
                        aria-label="حذف صورة المعرض"
                        className="text-error cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Faculty Showcase & Admission Form Controls */}
            <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
              <h4 className="font-title text-title-md text-light-primary">
                5. الهيئة التعليمية والإدارية وبوابة القبول ({(homepageDraft.facultyMembers || []).length})
              </h4>

              <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-light-outline-variant">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageNews}
                    checked={homepageDraft.showAdmissionForm !== false}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, showAdmissionForm: e.target.checked })
                    }
                    className="w-4 h-4 rounded"
                  />
                  <span className="font-label text-label-sm">إظهار نموذج طلب التحاق طالب جديد</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageNews}
                    checked={homepageDraft.showFacultyShowcase !== false}
                    onChange={(e) =>
                      setHomepageDraft({ ...homepageDraft, showFacultyShowcase: e.target.checked })
                    }
                    className="w-4 h-4 rounded"
                  />
                  <span className="font-label text-label-sm">إظهار قسم الهيئة التعليمية والإدارية</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={facultyName}
                  onChange={(e) => setFacultyName(e.target.value)}
                  placeholder="الاسم الكامل (مثال: أ. خالد العمري)"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={facultyRole}
                  onChange={(e) => setFacultyRole(e.target.value)}
                  placeholder="المسمى الوظيفي (مثال: وكيل الشؤون التعليمية)"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={facultySubject}
                  onChange={(e) => setFacultySubject(e.target.value)}
                  placeholder="التخصص / المادة"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
                <input
                  type="text"
                  disabled={!canManageNews}
                  value={facultyBio}
                  onChange={(e) => setFacultyBio(e.target.value)}
                  placeholder="نبذة مختصرة (اختياري)"
                  className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!canManageNews}
                  onClick={handleAddFacultyMember}
                  className="px-3 py-1.5 rounded-lg border border-light-secondary text-light-secondary font-label text-label-sm hover:bg-light-secondary hover:text-light-on-secondary cursor-pointer"
                >
                  + إضافة عضو للهيئة
                </button>
              </div>

              {(homepageDraft.facultyMembers || []).length > 0 && (
                <div className="divide-y divide-light-outline-variant rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
                  {(homepageDraft.facultyMembers || []).map((m) => (
                    <div key={m.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-title text-title-sm truncate">{m.name}</div>
                        <div className="font-body text-label-sm text-light-on-surface-variant truncate">
                          {m.role}{m.subject ? ` · ${m.subject}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canManageNews}
                        onClick={() => handleDeleteFacultyMember(m.id)}
                        aria-label="حذف العضو"
                        className="text-error cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          delete
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Live Preview Column */}
          <div className="xl:col-span-5 flex flex-col gap-3 sticky top-6">
            <div className="flex items-center justify-between">
              <span className="font-title text-title-md text-light-on-surface">
                معاينة حية لبوابة المدرسة
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {homepageDraft.fontFamily || 'Cairo'} · {homepageDraft.heroStyle || 'split'}
              </span>
            </div>

            <div
              className="border border-light-outline-variant rounded-xl overflow-hidden shadow-md p-3 flex flex-col gap-3"
              style={{
                backgroundColor: previewBg,
                fontFamily: getFontCssValue(homepageDraft.fontFamily),
              }}
            >
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BrandLogo logoUrl={homepageDraft.logoUrl} />
                  <span
                    className="font-title text-title-sm truncate"
                    style={{ color: previewPrimary }}
                  >
                    {school.name}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-1 ${previewBtnRadius} font-label text-label-sm shrink-0`}
                  style={{ backgroundColor: previewPrimary, color: previewOnPrimary }}
                >
                  دخول
                </span>
              </div>

              <div
                className={`${previewRadius} p-4 flex flex-col gap-2`}
                style={
                  homepageDraft.heroStyle === 'gradient'
                    ? {
                        background: `linear-gradient(135deg, ${previewPrimary} 0%, ${previewAccent} 100%)`,
                        color: '#FFFFFF',
                      }
                    : homepageDraft.heroStyle === 'full-image'
                      ? { backgroundColor: previewPrimary, color: previewOnPrimary }
                      : {
                          backgroundColor: '#FFFFFF',
                          color: '#0F172A',
                          border: '1px solid #E2E8F0',
                        }
                }
              >
                <span className="font-label text-label-sm opacity-85">
                  {homepageDraft.locationLabel}
                  {homepageDraft.motto ? ` · «${homepageDraft.motto}»` : ''}
                </span>
                <div className="font-title text-title-md line-clamp-2">
                  {homepageDraft.heroTitle}
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <span
                    className={`px-3 py-1 ${previewBtnRadius} font-label text-label-sm`}
                    style={{ backgroundColor: previewAccent, color: previewOnAccent }}
                  >
                    الاستعلام عن النتائج
                  </span>
                </div>
              </div>

              <div
                className={
                  homepageDraft.cardLayout === 'list'
                    ? 'flex flex-col gap-1.5'
                    : 'grid grid-cols-2 gap-1.5'
                }
              >
                {sortedSections
                  .filter((s) => s.visible)
                  .map((s, idx) => (
                    <div
                      key={s.id}
                      className={`${previewRadius} bg-white border border-slate-200 px-2.5 py-2 font-label text-label-sm text-slate-800 truncate`}
                    >
                      {idx + 1}. {s.label}
                    </div>
                  ))}
              </div>

              {/* Mandatory Fixed Attribution Preview */}
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between text-slate-600">
                <span className="font-body text-label-sm">{school.name}</span>
                <span className="font-label text-label-sm text-slate-800">
                  مدعوم بواسطة منصة نجاح التعليمية
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant">
              تنبيه: تذييل <strong>"مدعوم بواسطة منصة نجاح التعليمية"</strong> ثابت إلزامياً أسفل جميع بوابات المدارس ولا يمكن تعديله أو إخفاؤه.
            </div>
          </div>
        </div>
      </form>

      {/* Publish News Form + News Archive */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onPublishNews(newsForm, () =>
              setNewsForm({
                title: '',
                summary: '',
                body: '',
                category: newsCategories[0] || 'أخبار المدرسة',
                eventDate: '',
                imageUrl: imagePresets[0]?.url || '',
                pinned: false,
              })
            );
          }}
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm"
        >
          <h3 className="font-title text-title-lg text-light-secondary border-b border-light-outline-variant pb-2">
            نشر خبر أو تعميم جديد في صفحة المدرسة
          </h3>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">عنوان الخبر أو التعميم *</span>
            <input
              type="text"
              required
              disabled={!canManageNews}
              value={newsForm.title}
              onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
              placeholder="مثال: انطلاق مسابقة الأولمبياد العلمي بالمدرسة"
              className="px-3 py-2 rounded-lg border border-light-outline-variant"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm">التصنيف</span>
              <select
                disabled={!canManageNews}
                value={newsForm.category}
                onChange={(e) =>
                  setNewsForm({ ...newsForm, category: e.target.value as SchoolNewsCategory })
                }
                className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
              >
                {newsCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm">الصورة المرفقة</span>
              <div className="flex items-center gap-1.5">
                <select
                  disabled={!canManageNews}
                  value={newsForm.imageUrl.startsWith('data:') ? 'custom' : newsForm.imageUrl}
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      setNewsForm({ ...newsForm, imageUrl: e.target.value });
                    }
                  }}
                  className="flex-1 px-2 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                >
                  {imagePresets.map((img) => (
                    <option key={img.url} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                  {newsForm.imageUrl.startsWith('data:') && (
                    <option value="custom">صورة مرفوعة</option>
                  )}
                </select>
                <label className="px-2.5 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary cursor-pointer shrink-0">
                  <span>رفع</span>
                  <input
                    type="file"
                    disabled={!canManageNews}
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) =>
                      readImageFile(
                        e.target.files?.[0],
                        (dataUrl) => setNewsForm((prev) => ({ ...prev, imageUrl: dataUrl })),
                        () => {
                          e.target.value = '';
                        }
                      )
                    }
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">ملخص الخبر</span>
            <input
              type="text"
              disabled={!canManageNews}
              value={newsForm.summary}
              onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })}
              placeholder="سطر تعريفي يظهر في البطاقة..."
              className="px-3 py-2 rounded-lg border border-light-outline-variant"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm">التفاصيل الكاملة *</span>
            <textarea
              rows={3}
              required
              disabled={!canManageNews}
              value={newsForm.body}
              onChange={(e) => setNewsForm({ ...newsForm, body: e.target.value })}
              placeholder="اكتب نص الخبر أو التعميم الرسمي كاملاً..."
              className="px-3 py-2 rounded-lg border border-light-outline-variant"
            />
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageNews}
              checked={newsForm.pinned}
              onChange={(e) => setNewsForm({ ...newsForm, pinned: e.target.checked })}
            />
            <span className="font-label text-label-sm">تثبيت الخبر أعلى صفحة المدرسة</span>
          </label>
          <button
            type="submit"
            disabled={!canManageNews}
            className="mt-1 px-gutter-lg py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md cursor-pointer disabled:opacity-50"
          >
            اعتماد ونشر في بوابة المدرسة
          </button>
        </form>

        <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-lg">
            أرشيف الأخبار والمنشورات ({schoolNews.length})
          </h3>
          <div className="divide-y divide-light-outline-variant">
            {schoolNews.map((post) => (
              <div
                key={post.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-title text-title-md text-light-on-surface">
                    {post.title} · <span className="text-light-primary">{post.category}</span>
                    {post.pinned && <span className="text-light-secondary"> · مثبت</span>}
                    {!post.published && <span className="text-error"> · مخفي</span>}
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    {post.summary}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canManageNews}
                    onClick={() => void onToggleNewsProp(post, 'pinned')}
                    className="px-2.5 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer disabled:opacity-50"
                  >
                    {post.pinned ? 'إلغاء التثبيت' : 'تثبيت'}
                  </button>
                  <button
                    type="button"
                    disabled={!canManageNews}
                    onClick={() => void onToggleNewsProp(post, 'published')}
                    className="px-2.5 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer disabled:opacity-50"
                  >
                    {post.published ? 'إخفاء' : 'إظهار'}
                  </button>
                  <button
                    type="button"
                    disabled={!canManageNews}
                    onClick={() => void onDeleteNews(post.id)}
                    className="px-2.5 py-1 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer disabled:opacity-50"
                  >
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
