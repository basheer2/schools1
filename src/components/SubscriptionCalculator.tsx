import React from 'react';
import type { DesignBorderRadius, SubscriptionPlanConfig } from '../types';
import {
  getButtonRadiusClass,
  getContrastForeground,
  getRadiusClass,
} from '../utils/themeDesign';
import { useLocale } from '../contexts/LocaleContext';

interface SubscriptionCalculatorProps {
  studentCount: number;
  onStudentCountChange: (nextCount: number) => void;
  recommendedPlan: SubscriptionPlanConfig | null;
  primaryColor: string;
  accentColor: string;
  borderRadius?: DesignBorderRadius;
  onChooseRecommended: (planId: string) => void;
}

export const SubscriptionCalculator: React.FC<SubscriptionCalculatorProps> = ({
  studentCount,
  onStudentCountChange,
  recommendedPlan,
  primaryColor,
  accentColor,
  borderRadius,
  onChooseRecommended,
}) => {
  const { lang, formatMoney, localizeDuration } = useLocale();
  const cardRadius = getRadiusClass(borderRadius);
  const btnRadius = getButtonRadiusClass(borderRadius);
  const onPrimary = getContrastForeground(primaryColor);

  const safeCount = Math.max(50, Math.min(3000, studentCount));

  return (
    <div
      className={`${cardRadius} border border-light-outline-variant bg-light-surface p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center`}
    >
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor="plan-student-slider"
            className="font-title text-title-md text-light-on-surface"
          >
            {lang === 'en'
              ? 'Calculate the right plan for your school by student count'
              : 'احسب الباقة المناسبة لمدرستك حسب عدد الطلاب'}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              aria-label={lang === 'en' ? 'Number of students' : 'عدد طلاب المدرسة'}
              min={50}
              max={5000}
              step={50}
              value={studentCount}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) onStudentCountChange(Math.max(1, Math.min(5000, n)));
              }}
              className="w-24 min-h-[38px] px-2.5 py-1 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-center font-title text-title-sm tabular-nums"
              style={{ color: primaryColor }}
            />
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {lang === 'en' ? 'students' : 'طالب'}
            </span>
          </div>
        </div>

        <input
          id="plan-student-slider"
          type="range"
          min={50}
          max={2500}
          step={50}
          value={Math.min(2500, safeCount)}
          onChange={(e) => onStudentCountChange(Number(e.target.value))}
          className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-light-outline-variant"
          style={{ accentColor: primaryColor }}
        />

        <div className="flex items-center justify-between font-body text-label-sm text-light-on-surface-variant tabular-nums">
          <span>50</span>
          <span>350</span>
          <span>1,200</span>
          <span>2,500+</span>
        </div>
      </div>

      <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-start xl:items-center justify-between gap-4 border-t lg:border-t-0 lg:border-r border-light-outline-variant pt-4 lg:pt-0 lg:pr-6">
        {recommendedPlan ? (
          <>
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-label text-label-sm" style={{ color: accentColor }}>
                {lang === 'en' ? 'Recommended tier' : 'الباقة الأنسب لحجم مدرستك'}
              </span>
              <div className="font-headline text-headline-sm text-light-on-surface">
                {lang === 'ar' ? `باقة ${recommendedPlan.name}` : recommendedPlan.name}
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {formatMoney(recommendedPlan.priceSar)} /{' '}
                {localizeDuration(recommendedPlan.durationLabel)} ·{' '}
                {recommendedPlan.unlimitedStudents || recommendedPlan.maxStudents >= 10000
                  ? lang === 'en'
                    ? 'Unlimited students'
                    : 'عدد غير محدود'
                  : lang === 'en'
                    ? `Up to ${recommendedPlan.maxStudents.toLocaleString('en-US')}`
                    : `حتى ${recommendedPlan.maxStudents.toLocaleString('en-US')} طالب`}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChooseRecommended(recommendedPlan.id)}
              className={`min-h-[42px] px-4 py-2 ${btnRadius} font-label text-label-sm whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer`}
              style={{ backgroundColor: primaryColor, color: onPrimary }}
            >
              {lang === 'en' ? 'Select Plan' : 'اختيار الباقة'}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
};
