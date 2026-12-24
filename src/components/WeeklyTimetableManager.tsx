import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, Plus, Radio, Trash2, Video } from 'lucide-react';
import type {
  SubjectCatalogItem,
  TimetableEntry,
  TimetableWeekday,
  VirtualClassSession,
} from '../types';
import { apiFetch, ApiError } from '../api/client';
import {
  getTodayWeekdayKey,
  getWeekdayLabel,
  isTimetableSlotActiveNow,
  sortTimetableEntries,
  YEMEN_SCHOOL_WEEKDAYS,
} from '../utils/schoolUtilities';
import { useLocale } from '../contexts/LocaleContext';

interface WeeklyTimetableManagerProps {
  token: string;
  mode: 'manage' | 'view';
  grades?: string[];
  sections?: string[];
  subjects?: SubjectCatalogItem[];
  virtualClasses?: VirtualClassSession[];
  studentGrade?: string;
  studentSection?: string;
  onJoinVirtualClass?: (virtualClassId: string) => void;
  onAuthError?: (status: number, message: string) => void;
}

export const WeeklyTimetableManager: React.FC<WeeklyTimetableManagerProps> = ({
  token,
  mode,
  grades = [],
  sections = ['أ', 'ب', 'ج'],
  subjects = [],
  virtualClasses = [],
  studentGrade,
  studentSection,
  onJoinVirtualClass,
  onAuthError,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';

  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const [selectedGrade, setSelectedGrade] = useState(studentGrade || grades[0] || '');
  const [selectedSection, setSelectedSection] = useState(studentSection || sections[0] || 'أ');
  const [activeDay, setActiveDay] = useState<TimetableWeekday>(() => getTodayWeekdayKey());

  // Builder form state
  const [weekday, setWeekday] = useState<TimetableWeekday>(() => getTodayWeekdayKey());
  const [periodNumber, setPeriodNumber] = useState(1);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('08:45');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [teacherName, setTeacherName] = useState('');
  const [roomLabel, setRoomLabel] = useState('');
  const [virtualClassId, setVirtualClassId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTimetable = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (mode === 'view' && studentGrade) params.set('grade', studentGrade);
      if (mode === 'view' && studentSection) params.set('classSection', studentSection);
      const res = await apiFetch<{ entries: TimetableEntry[] }>(
        `/api/school/timetable${params.toString() ? `?${params.toString()}` : ''}`,
        {},
        token
      );
      setEntries(Array.isArray(res.entries) ? res.entries : []);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 && onAuthError) onAuthError(err.status, err.message);
        else setErrorMsg(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTimetable();
  }, [token, studentGrade, studentSection]);

  useEffect(() => {
    if (!selectedGrade && grades.length > 0) setSelectedGrade(grades[0]);
    if (!subjectId && subjects.length > 0) setSubjectId(subjects[0].id);
  }, [grades, subjects]);

  const filteredEntries = useMemo(() => {
    return sortTimetableEntries(
      entries.filter((e) => {
        if (mode === 'manage') {
          if (selectedGrade && e.grade !== selectedGrade) return false;
          if (selectedSection && e.classSection !== selectedSection) return false;
        }
        return true;
      })
    );
  }, [entries, mode, selectedGrade, selectedSection]);

  const todayKey = getTodayWeekdayKey();
  const todayEntries = filteredEntries.filter((e) => e.weekday === todayKey);

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    setSaving(true);
    try {
      const subj = subjects.find((s) => s.id === subjectId);
      const res = await apiFetch<{ entries: TimetableEntry[] }>(
        '/api/principal/timetable',
        {
          method: 'POST',
          body: JSON.stringify({
            grade: selectedGrade,
            classSection: selectedSection,
            weekday,
            periodNumber,
            startTime,
            endTime,
            subjectId,
            subjectName: subj?.name || subjectId,
            teacherName: teacherName.trim() || (isEn ? 'Subject Teacher' : 'معلم المادة'),
            roomLabel: roomLabel.trim() || undefined,
            virtualClassId: virtualClassId || undefined,
          }),
        },
        token
      );
      setEntries(res.entries);
      setNotice(isEn ? 'Class slot added to weekly timetable.' : 'تمت إضافة الحصة إلى الجدول الأسبوعي بنجاح.');
      setRoomLabel('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401 && onAuthError) onAuthError(err.status, err.message);
        else setErrorMsg(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    setErrorMsg('');
    try {
      const res = await apiFetch<{ entries: TimetableEntry[] }>(
        `/api/principal/timetable/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        token
      );
      setEntries(res.entries);
      setNotice(isEn ? 'Class slot removed.' : 'تم حذف الحصة من الجدول.');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      }
    }
  };

  const findLiveClass = (vcId?: string) =>
    vcId ? virtualClasses.find((vc) => vc.id === vcId) : undefined;

  return (
    <section className="flex flex-col gap-5">
      {/* Header */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface flex items-center gap-2">
              <CalendarDays className="w-5 h-5 text-light-primary" aria-hidden="true" />
              <span>
                {mode === 'manage'
                  ? isEn
                    ? 'Weekly Class Timetable Builder'
                    : 'جدول الحصص الأسبوعي الذكي'
                  : isEn
                    ? "Today's & Weekly Timetable"
                    : 'جدول حصص اليوم والأسبوع'}
              </span>
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
              {isEn
                ? 'Saturday–Thursday Yemeni school schedule linked directly to live virtual classrooms.'
                : 'جدول الأسبوع الدراسي اليمني (السبت – الخميس) مرتبط مباشرة بالفصول الافتراضية المباشرة (LiveKit).'}
            </p>
          </div>
          {mode === 'manage' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedGrade}
                onChange={(e) => setSelectedGrade(e.target.value)}
                aria-label={isEn ? 'Grade' : 'الصف'}
                className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                aria-label={isEn ? 'Section' : 'الشعبة'}
                className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-light-surface-container-low text-body-sm"
              >
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {isEn ? `Section ${sec}` : `شعبة (${sec})`}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {notice && (
          <div className="px-4 py-2.5 rounded-lg bg-light-secondary-container text-light-on-secondary-container text-body-sm font-medium">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="px-4 py-2.5 rounded-lg bg-error-container text-on-error-container text-body-sm font-medium">
            {errorMsg}
          </div>
        )}

        {/* Manage Form */}
        {mode === 'manage' && (
          <form
            onSubmit={handleAddEntry}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-light-outline-variant"
          >
            <select
              value={weekday}
              onChange={(e) => setWeekday(e.target.value as TimetableWeekday)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              {YEMEN_SCHOOL_WEEKDAYS.map((d) => (
                <option key={d.key} value={d.key}>
                  {isEn ? d.labelEn : d.labelAr}
                </option>
              ))}
            </select>

            <select
              value={periodNumber}
              onChange={(e) => setPeriodNumber(Number(e.target.value))}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm tabular-nums"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                <option key={p} value={p}>
                  {isEn ? `Period ${p}` : `الحصة ${p}`}
                </option>
              ))}
            </select>

            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              aria-label={isEn ? 'Start time' : 'وقت البداية'}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm tabular-nums"
              required
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              aria-label={isEn ? 'End time' : 'وقت النهاية'}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm tabular-nums"
              required
            />

            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder={isEn ? 'Teacher name' : 'اسم المعلم'}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            />

            <select
              value={virtualClassId}
              onChange={(e) => setVirtualClassId(e.target.value)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              <option value="">
                {isEn ? 'No LiveKit link (in-person)' : 'حضوري (بدون رابط بث مباشر)'}
              </option>
              {virtualClasses.map((vc) => (
                <option key={vc.id} value={vc.id}>
                  {vc.title} ({vc.status === 'live' ? (isEn ? 'LIVE' : 'مباشر') : vc.startTime})
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-lg bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-md cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? (isEn ? 'Saving...' : 'جاري الحفظ...') : isEn ? 'Add Slot' : 'إضافة حصة'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Today's Highlight Strip (for Students/Parents) */}
      {mode === 'view' && todayEntries.length > 0 && (
        <div className="bg-gradient-to-l from-[#0f4c5c] to-[#1d5e72] text-white rounded-xl p-4 flex flex-col gap-3 shadow-sm">
          <div className="flex items-center gap-2 font-title text-title-md">
            <Clock className="w-4 h-4" aria-hidden="true" />
            <span>
              {isEn
                ? `Today's Classes (${getWeekdayLabel(todayKey, 'en')})`
                : `حصص اليوم (${getWeekdayLabel(todayKey, 'ar')})`}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {todayEntries.map((slot) => {
              const vc = findLiveClass(slot.virtualClassId);
              const isLive = vc?.status === 'live' || isTimetableSlotActiveNow(slot);
              return (
                <div
                  key={slot.id}
                  className="bg-white/12 border border-white/20 rounded-xl p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span>
                      {isEn ? `Period ${slot.periodNumber}` : `الحصة ${slot.periodNumber}`}
                    </span>
                    <span className="tabular-nums opacity-90">
                      {slot.startTime} - {slot.endTime}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-[14px]">{slot.subjectName}</div>
                    <div className="text-[12px] text-white/80">{slot.teacherName}</div>
                  </div>
                  {vc && onJoinVirtualClass && (
                    <button
                      type="button"
                      onClick={() => onJoinVirtualClass(vc.id)}
                      className={`mt-1 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-[12px] font-bold cursor-pointer ${
                        isLive
                          ? 'bg-rose-500 text-white animate-pulse'
                          : 'bg-white text-[#0f4c5c] hover:bg-slate-100'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isLive
                          ? isEn
                            ? 'Join Live Class Now'
                            : 'دخول الحصة المباشرة الآن'
                          : isEn
                            ? 'Open Virtual Class'
                            : 'فتح الفصل الافتراضي'}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Day Selector Pills */}
      <div className="flex flex-wrap gap-2">
        {YEMEN_SCHOOL_WEEKDAYS.map((day) => {
          const count = filteredEntries.filter((e) => e.weekday === day.key).length;
          const active = activeDay === day.key;
          return (
            <button
              key={day.key}
              type="button"
              onClick={() => setActiveDay(day.key)}
              className={`px-3.5 py-2 min-h-[44px] rounded-xl font-label text-label-sm border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-light-primary text-light-on-primary border-light-primary'
                  : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low'
              }`}
            >
              <span>{isEn ? day.labelEn : day.labelAr}</span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-light-surface-container-low text-light-on-surface-variant'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Day Schedule Cards */}
      {loading ? (
        <div className="p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center text-light-on-surface-variant">
          {isEn ? 'Loading timetable...' : 'جاري تحميل الجدول الأسبوعي...'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredEntries.filter((e) => e.weekday === activeDay).length === 0 ? (
            <div className="col-span-full p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center text-light-on-surface-variant">
              {isEn
                ? 'No classes scheduled for this day yet.'
                : 'لا توجد حصص مجدولة لهذا اليوم بعد.'}
            </div>
          ) : (
            filteredEntries
              .filter((e) => e.weekday === activeDay)
              .map((entry) => {
                const vc = findLiveClass(entry.virtualClassId);
                const isLive = vc?.status === 'live';
                return (
                  <article
                    key={entry.id}
                    className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-light-primary-container text-light-on-primary-container">
                          {isEn ? `Period ${entry.periodNumber}` : `الحصة ${entry.periodNumber}`}
                        </span>
                        <span className="text-[12px] font-semibold text-light-on-surface-variant tabular-nums">
                          {entry.startTime} – {entry.endTime}
                        </span>
                      </div>
                      <h3 className="font-title text-title-md text-light-on-surface mt-1">
                        {entry.subjectName}
                      </h3>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {entry.teacherName}
                        {entry.roomLabel ? ` · ${entry.roomLabel}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60">
                      {vc && onJoinVirtualClass ? (
                        <button
                          type="button"
                          onClick={() => onJoinVirtualClass(vc.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-[12px] font-bold cursor-pointer ${
                            isLive
                              ? 'bg-error text-on-error animate-pulse'
                              : 'bg-light-primary text-light-on-primary hover:bg-light-secondary'
                          }`}
                        >
                          <Video className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {isLive
                              ? isEn
                                ? 'Live Now'
                                : 'دخول مباشر الآن'
                              : isEn
                                ? 'LiveKit Link'
                                : 'دخول البث'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-light-on-surface-variant">
                          {entry.grade} ({entry.classSection})
                        </span>
                      )}

                      {mode === 'manage' && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteEntry(entry.id)}
                          aria-label={isEn ? 'Delete slot' : 'حذف الحصة'}
                          className="w-9 h-9 rounded-lg border border-light-outline-variant text-error hover:bg-error-container inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
          )}
        </div>
      )}
    </section>
  );
};
