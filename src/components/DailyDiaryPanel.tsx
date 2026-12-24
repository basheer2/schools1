import React, { useMemo, useState } from 'react';
import {
  Award,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Plus,
  Star,
  AlertCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type { DailyDiaryEntry, DailyDiaryTag, StudentRecord } from '../types';
import {
  computeDiaryMeritSummary,
  DIARY_ALL_TAGS,
  DIARY_BADGES,
  DIARY_TAG_META,
} from '../utils/operationsUtils';

interface DailyDiaryPanelProps {
  mode: 'manage' | 'feed';
  role?: 'principal' | 'teacher';
  token?: string;
  students?: StudentRecord[];
  entries: DailyDiaryEntry[];
  studentName?: string;
  onEntriesUpdated?: (entries: DailyDiaryEntry[]) => void;
}

function getTagClassName(tag: DailyDiaryTag, active: boolean): string {
  const tone = DIARY_TAG_META[tag].tone;
  if (!active) {
    return 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:bg-light-surface-container';
  }
  if (tone === 'positive') {
    return 'bg-emerald-600 text-white border-emerald-700';
  }
  if (tone === 'warning') {
    return 'bg-amber-600 text-white border-amber-700';
  }
  return 'bg-red-600 text-white border-red-700';
}

export const DailyDiaryPanel: React.FC<DailyDiaryPanelProps> = ({
  mode,
  role = 'teacher',
  token = '',
  students = [],
  entries,
  studentName,
  onEntriesUpdated,
}) => {
  const [selectedGrade, setSelectedGrade] = useState('all');
  const [selectedSeat, setSelectedSeat] = useState(students[0]?.seatNumber || '');
  const [selectedTags, setSelectedTags] = useState<DailyDiaryTag[]>(['متميز ومشارك']);
  const [note, setNote] = useState('');
  const [meritPoints, setMeritPoints] = useState(3);
  const [badge, setBadge] = useState<string>('نجم المشاركة');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const grades = useMemo(
    () => Array.from(new Set(students.map((s) => s.grade))).filter(Boolean),
    [students]
  );

  const filteredStudents = useMemo(
    () =>
      selectedGrade === 'all'
        ? students
        : students.filter((s) => s.grade === selectedGrade),
    [students, selectedGrade]
  );

  const summary = useMemo(() => computeDiaryMeritSummary(entries), [entries]);

  const toggleTag = (tag: DailyDiaryTag) => {
    setSelectedTags((prev) => {
      const exists = prev.includes(tag);
      const next = exists ? prev.filter((t) => t !== tag) : [...prev, tag];
      const totalDefault = next.reduce((acc, t) => acc + DIARY_TAG_META[t].defaultMerit, 0);
      setMeritPoints(totalDefault);
      if (!exists && DIARY_TAG_META[tag].badgeSuggestion) {
        setBadge(DIARY_TAG_META[tag].badgeSuggestion || '');
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const seat = selectedSeat || filteredStudents[0]?.seatNumber || '';
    if (!seat) {
      setFeedback({ type: 'err', text: 'يرجى اختيار الطالب أولاً.' });
      return;
    }
    if (selectedTags.length === 0 && !note.trim()) {
      setFeedback({ type: 'err', text: 'يرجى اختيار وسم واحد على الأقل أو كتابة ملاحظة.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    const endpoint = role === 'principal' ? '/api/principal/diary' : '/api/teacher/diary';
    try {
      const res = await apiFetch<{ entry: DailyDiaryEntry; entries: DailyDiaryEntry[] }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            seatNumber: seat,
            tags: selectedTags,
            note: note.trim(),
            meritPoints,
            badge: meritPoints > 0 && badge ? badge : undefined,
          }),
        },
        token,
        { successMessage: 'تم حفظ الملاحظة اليومية في دفتر المتابعة.' }
      );
      setNote('');
      setFeedback({
        type: 'ok',
        text: `تم تسجيل الملاحظة للطالب ${res.entry.studentName} وإرسالها لملفه اليومي.`,
      });
      if (onEntriesUpdated) {
        onEntriesUpdated(res.entries);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof ApiError
            ? err.message
            : 'تعذر حفظ الملاحظة اليومية حالياً.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      dir="rtl"
      data-testid="daily-diary-panel"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-6 shadow-sm flex flex-col gap-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-outline-variant pb-4">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-lg bg-light-primary/10 text-light-primary border border-light-outline-variant flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              دفتر المتابعة اليومي والانضباط السلوكي
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {mode === 'manage'
                ? 'سجّل ملاحظات الأداء اليومي وحالة الواجبات ونقاط التميز والأوسمة بنقرة واحدة.'
                : `سجل زمني فوري للمتابعة اليومية، الواجبات، السلوك، وأوسمة التميز${studentName ? ` — ${studentName}` : ''}.`}
            </p>
          </div>
        </div>

        {/* Merit & Badges Summary Strip */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 font-label text-label-sm tabular-nums">
            <Star className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <span>نقاط التميز: {summary.totalPoints >= 0 ? `+${summary.totalPoints}` : summary.totalPoints}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 font-label text-label-sm tabular-nums">
            <Award className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <span>الأوسمة: {summary.badges.length}</span>
          </span>
        </div>
      </div>

      {/* Earned Badges Shelf */}
      {summary.badges.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low/50">
          <span className="font-label text-label-sm text-light-on-surface-variant ml-1">
            أوسمة التميز المكتسبة:
          </span>
          {summary.badges.map((b) => (
            <span
              key={b}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 text-amber-950 font-label text-label-sm"
            >
              <Award className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              {b}
            </span>
          ))}
        </div>
      )}

      {/* Teacher / Principal Quick-Log Form */}
      {mode === 'manage' && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-light-outline-variant bg-light-surface-container-low/40 p-4 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-light-on-surface">تصفية حسب الصف</label>
              <select
                value={selectedGrade}
                onChange={(e) => {
                  const g = e.target.value;
                  setSelectedGrade(g);
                  const first = g === 'all' ? students[0] : students.find((s) => s.grade === g);
                  if (first) setSelectedSeat(first.seatNumber);
                }}
                className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                <option value="all">جميع الصفوف</option>
                {grades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-light-on-surface">اختر الطالب/ة</label>
              <select
                value={selectedSeat}
                onChange={(e) => setSelectedSeat(e.target.value)}
                className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              >
                {filteredStudents.map((st) => (
                  <option key={st.seatNumber} value={st.seatNumber}>
                    {st.name} — {st.seatNumber} ({st.classSection})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface">
              وسوم سريعة بنقرة واحدة
            </span>
            <div className="flex flex-wrap gap-2">
              {DIARY_ALL_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-lg border font-label text-label-sm transition-colors cursor-pointer ${getTagClassName(
                      tag,
                      active
                    )}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-3 flex flex-col gap-1">
              <label className="font-label text-label-sm text-light-on-surface">
                نقاط التحفيز / السلوك
              </label>
              <input
                type="number"
                min={-10}
                max={20}
                value={meritPoints}
                onChange={(e) => setMeritPoints(Number(e.target.value) || 0)}
                className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-4 flex flex-col gap-1">
              <label className="font-label text-label-sm text-light-on-surface">
                وسام التميز (اختياري)
              </label>
              <select
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                disabled={meritPoints <= 0}
                className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm disabled:opacity-50"
              >
                <option value="">بدون وسام</option>
                {DIARY_BADGES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5 flex flex-col gap-1">
              <label className="font-label text-label-sm text-light-on-surface">
                ملاحظة تفصيلية (اختياري)
              </label>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="اكتب ملاحظة يومية واضحة لولي الأمر والطالب..."
                className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm"
              />
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 font-body text-body-sm flex items-center gap-2 ${
                feedback.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-light-primary text-white font-label text-label-md hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'جارٍ الحفظ...' : 'إضافة لدفتر المتابعة اليومي'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Chronological Timeline Feed */}
      <div className="flex flex-col gap-3">
        {entries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-light-outline-variant py-10 text-center font-body text-body-sm text-light-on-surface-variant">
            لا توجد ملاحظات يومية مسجلة حتى الآن.
          </div>
        ) : (
          entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-4 flex flex-col gap-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {mode === 'manage' && (
                    <span className="font-title text-body-md text-light-on-surface">
                      {entry.studentName}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 font-body text-label-sm text-light-on-surface-variant tabular-nums">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    {entry.date}
                  </span>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    بواسطة: {entry.recordedBy}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {entry.meritPoints !== 0 && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-label text-label-sm tabular-nums ${
                        entry.meritPoints > 0
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-red-50 text-red-900 border-red-200'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" aria-hidden="true" />
                      {entry.meritPoints > 0 ? `+${entry.meritPoints}` : entry.meritPoints}
                    </span>
                  )}
                  {entry.badge && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-900 font-label text-label-sm">
                      <Award className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                      {entry.badge}
                    </span>
                  )}
                </div>
              </div>

              {entry.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {entry.tags.map((tag) => {
                    const tone = DIARY_TAG_META[tag]?.tone || 'neutral';
                    return (
                      <span
                        key={`${entry.id}-${tag}`}
                        className={`px-2.5 py-0.5 rounded border text-label-sm font-label ${
                          tone === 'positive'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : tone === 'warning'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-red-50 text-red-900 border-red-200'
                        }`}
                      >
                        {tag}
                      </span>
                    );
                  })}
                </div>
              )}

              {entry.note && (
                <p className="font-body text-body-sm text-light-on-surface leading-relaxed">
                  {entry.note}
                </p>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
};
