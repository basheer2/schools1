import React, { useMemo, useState } from 'react';
import type { DesignBorderRadius, PublicSchoolSummary } from '../types';
import {
  filterDirectorySchools,
  inferSchoolGovernorate,
} from '../utils/portalEnhancements';
import {
  getButtonRadiusClass,
  getContrastForeground,
  getRadiusClass,
} from '../utils/themeDesign';
import { useLocale } from '../contexts/LocaleContext';
import { BrandLogo } from './BrandLogo';

interface SchoolsDirectorySectionProps {
  schools: PublicSchoolSummary[];
  primaryColor: string;
  accentColor: string;
  borderRadius?: DesignBorderRadius;
  onVisitSchool: (slug: string) => void;
  onLookupSchoolResults: (schoolName: string) => void;
}

const CORE_GOVERNORATES = ['الكل', 'صنعاء', 'عدن', 'تعز', 'إب', 'حضرموت', 'الحديدة', 'ذمار'];

export const SchoolsDirectorySection: React.FC<SchoolsDirectorySectionProps> = ({
  schools,
  primaryColor,
  accentColor,
  borderRadius,
  onVisitSchool,
  onLookupSchoolResults,
}) => {
  const { lang } = useLocale();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGov, setSelectedGov] = useState('الكل');

  const cardRadius = getRadiusClass(borderRadius);
  const btnRadius = getButtonRadiusClass(borderRadius);
  const onPrimary = getContrastForeground(primaryColor);

  const governorateOptions = useMemo(() => {
    const present = new Set(
      schools.map((s) => s.governorate || inferSchoolGovernorate(s.name, s.locationLabel))
    );
    const merged = new Set([...CORE_GOVERNORATES, ...Array.from(present)]);
    return Array.from(merged);
  }, [schools]);

  const filteredSchools = useMemo(
    () => filterDirectorySchools(schools, searchQuery, selectedGov),
    [schools, searchQuery, selectedGov]
  );

  return (
    <section
      id="schools-directory"
      className="py-14 lg:py-16 border-b border-light-outline-variant bg-light-surface no-print"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <span className="font-label text-label-sm" style={{ color: accentColor }}>
              {lang === 'en' ? 'Verified Cloud Network' : 'شبكة المدارس المفعلة سحابياً'}
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface text-balance">
              {lang === 'en' ? 'Verified Schools Directory' : 'دليل المدارس المعتمدة'}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {lang === 'en'
                ? 'Search partner schools across Yemen and jump directly to each school’s official portal or results lookup.'
                : 'ابحث باسم المدرسة أو صفّ حسب المحافظة اليمنية لزيارة البوابة المستقلة لأي مدرسة أو الاستعلام عن نتائج طلابها مباشرة.'}
            </p>
          </div>

          <div className="w-full lg:w-80 relative">
            <label htmlFor="directory-search-input" className="sr-only">
              {lang === 'en' ? 'Search school name' : 'البحث باسم المدرسة'}
            </label>
            <span
              className="material-symbols-outlined text-title-md text-light-outline absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="directory-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'en' ? 'Search by school name...' : 'ابحث باسم المدرسة أو النطاق...'}
              className="w-full min-h-[44px] pr-10 pl-4 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-body text-body-md focus:border-light-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Governorate Filter Bar */}
        <div
          className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant w-fit max-w-full"
          role="tablist"
          aria-label={lang === 'en' ? 'Filter by governorate' : 'تصفية حسب المحافظة'}
        >
          {governorateOptions.map((gov) => {
            const active = selectedGov === gov;
            const label = gov === 'الكل' && lang === 'en' ? 'All' : gov;
            return (
              <button
                key={gov}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGov(gov)}
                className={`px-3.5 py-2 min-h-[38px] rounded-lg font-label text-label-sm whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'shadow-sm'
                    : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-lowest/70'
                }`}
                style={
                  active
                    ? { backgroundColor: primaryColor, color: onPrimary }
                    : undefined
                }
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Directory Grid */}
        {filteredSchools.length === 0 ? (
          <div
            className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-10 text-center flex flex-col items-center gap-3`}
          >
            <span className="material-symbols-outlined text-display-sm text-light-outline" aria-hidden="true">
              location_searching
            </span>
            <p className="font-title text-title-md text-light-on-surface">
              {lang === 'en'
                ? 'No schools match your search right now'
                : 'لا توجد مدارس مطابقة لخيارات البحث الحالية'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedGov('الكل');
              }}
              className={`px-4 py-2 ${btnRadius} border border-light-outline-variant font-label text-label-sm cursor-pointer`}
              style={{ color: primaryColor }}
            >
              {lang === 'en' ? 'Reset filters' : 'عرض جميع المدارس'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSchools.map((s) => {
              const gov = s.governorate || inferSchoolGovernorate(s.name, s.locationLabel);
              const slug = s.subdomain.split('.')[0] || s.id;
              return (
                <article
                  key={s.id}
                  className={`${cardRadius} border border-light-outline-variant bg-light-surface-container-lowest p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-light-primary/50 transition-colors`}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start gap-3">
                      <BrandLogo logoUrl={s.logoUrl} size="sm" />
                      <div className="flex flex-col min-w-0 flex-1 gap-0.5">
                        <h3 className="font-title text-title-md text-light-on-surface leading-snug">
                          {s.name}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-light-on-surface-variant">
                          <span>{gov}</span>
                          {s.studentCount ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {s.studentCount.toLocaleString('en-US')}{' '}
                                {lang === 'en' ? 'students' : 'طالب'}
                              </span>
                            </>
                          ) : null}
                          <span aria-hidden="true">·</span>
                          <span
                            className="font-label text-label-sm"
                            style={{
                              color: s.status === 'active' ? accentColor : '#B3261E',
                            }}
                          >
                            {s.status === 'active'
                              ? lang === 'en'
                                ? 'Active'
                                : 'مفعلة'
                              : lang === 'en'
                                ? 'Suspended'
                                : 'معلقة'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-body-sm text-light-on-surface-variant border-t border-light-outline-variant/60 pt-2.5">
                      <span dir="ltr" className="font-mono text-label-sm truncate">
                        {s.subdomain}
                      </span>
                      <span className="font-body text-label-sm shrink-0">
                        {s.resultsPublished
                          ? lang === 'en'
                            ? 'Results open'
                            : 'النتائج منشورة'
                          : lang === 'en'
                            ? 'Pending release'
                            : 'بانتظار النشر'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onVisitSchool(slug)}
                      className={`flex-1 min-h-[40px] px-3 py-2 ${btnRadius} font-label text-label-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:opacity-90 transition-opacity cursor-pointer`}
                      style={{ backgroundColor: primaryColor, color: onPrimary }}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        language
                      </span>
                      <span>
                        {lang === 'en' ? 'Visit School Portal' : 'زيارة بوابة المدرسة'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLookupSchoolResults(s.name)}
                      aria-label={
                        lang === 'en'
                          ? `Lookup results for ${s.name}`
                          : `الاستعلام عن نتائج ${s.name}`
                      }
                      className={`min-h-[40px] px-3 py-2 ${btnRadius} border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer`}
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        fact_check
                      </span>
                      <span>{lang === 'en' ? 'Results' : 'النتائج'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
