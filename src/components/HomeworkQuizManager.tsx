import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  AcademicSemester,
  HomeworkItem,
  HomeworkKind,
  HomeworkSubmission,
  QuizQuestion,
  SubjectCatalogItem,
} from '../types';
import { apiFetch, ApiError } from '../api/client';
import { useLocale } from '../contexts/LocaleContext';

interface HomeworkQuizManagerProps {
  token: string;
  mode: 'manage' | 'student' | 'parent';
  grades?: string[];
  sections?: string[];
  subjects?: SubjectCatalogItem[];
  activeAcademicYear?: string;
  activeSemester?: AcademicSemester;
  studentSeatNumber?: string;
  onAuthError?: (status: number, message: string) => void;
}

export const HomeworkQuizManager: React.FC<HomeworkQuizManagerProps> = ({
  token,
  mode,
  grades = [],
  sections = ['أ', 'ب', 'ج'],
  subjects = [],
  activeAcademicYear = '2025 - 2026',
  activeSemester = 'الفصل الدراسي الأول',
  studentSeatNumber,
  onAuthError,
}) => {
  const { lang } = useLocale();
  const isEn = lang === 'en';

  const [items, setItems] = useState<HomeworkItem[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  // Manage creation form
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<HomeworkKind>('quiz');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [grade, setGrade] = useState(grades[0] || '');
  const [classSection, setClassSection] = useState('');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || '');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [maxScore, setMaxScore] = useState(5);
  const [assessmentMonth, setAssessmentMonth] = useState<1 | 2 | 3>(1);
  const [qPrompt, setQPrompt] = useState('');
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qCorrect, setQCorrect] = useState(0);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Student quiz/homework answer states
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState('');
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [gradeInputs, setGradeInputs] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (mode === 'parent' && studentSeatNumber) params.set('seatNumber', studentSeatNumber);
      const res = await apiFetch<{
        items: HomeworkItem[];
        submissions: HomeworkSubmission[];
      }>(
        `/api/school/homework${params.toString() ? `?${params.toString()}` : ''}`,
        {},
        token
      );
      setItems(Array.isArray(res.items) ? res.items : []);
      setSubmissions(Array.isArray(res.submissions) ? res.submissions : []);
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
    void loadData();
  }, [token, studentSeatNumber]);

  useEffect(() => {
    if (!grade && grades.length > 0) setGrade(grades[0]);
    if (!subjectId && subjects.length > 0) setSubjectId(subjects[0].id);
  }, [grades, subjects]);

  const handleAddQuestion = () => {
    if (!qPrompt.trim() || !qOpt0.trim() || !qOpt1.trim()) {
      setErrorMsg(
        isEn ? 'Enter the question and at least 2 options.' : 'يرجى إدخال السؤال وخيارين على الأقل.'
      );
      return;
    }
    const opts = [qOpt0.trim(), qOpt1.trim()];
    if (qOpt2.trim()) opts.push(qOpt2.trim());
    setQuestions((prev) => [
      ...prev,
      {
        id: `q-${Date.now()}-${prev.length}`,
        prompt: qPrompt.trim(),
        options: opts,
        correctIndex: Math.min(qCorrect, opts.length - 1),
        points: 1,
      },
    ]);
    setQPrompt('');
    setQOpt0('');
    setQOpt1('');
    setQOpt2('');
    setQCorrect(0);
    setErrorMsg('');
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setNotice('');
    if (!title.trim()) {
      setErrorMsg(isEn ? 'Please enter a title.' : 'يرجى إدخال عنوان الواجب أو الاختبار.');
      return;
    }
    if (kind === 'quiz' && questions.length === 0) {
      setErrorMsg(
        isEn ? 'Add at least one quiz question first.' : 'يرجى إضافة سؤال واحد على الأقل للاختبار القصير.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const subj = subjects.find((s) => s.id === subjectId);
      const res = await apiFetch<{ item: HomeworkItem; items: HomeworkItem[] }>(
        '/api/teacher/homework',
        {
          method: 'POST',
          body: JSON.stringify({
            academicYear: activeAcademicYear,
            semester: activeSemester,
            grade,
            classSection,
            subjectId,
            subjectName: subj?.name || subjectId,
            kind,
            title: title.trim(),
            description: description.trim(),
            dueDate,
            maxScore: kind === 'quiz' ? questions.reduce((s, q) => s + q.points, 0) : maxScore,
            assessmentMonth,
            questions: kind === 'quiz' ? questions : undefined,
          }),
        },
        token
      );
      setItems(res.items);
      setTitle('');
      setDescription('');
      setQuestions([]);
      setCreateOpen(false);
      setNotice(
        isEn
          ? 'Published! Scores will auto-sync into the 3-month continuous assessment (20 marks).'
          : 'تم نشر الواجب/الاختبار بنجاح! ستُرحَّل الدرجات تلقائياً إلى محصلة الشهور الثلاثة (20 درجة).'
      );
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    try {
      const res = await apiFetch<{ items: HomeworkItem[] }>(
        `/api/teacher/homework/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        token
      );
      setItems(res.items);
      setNotice(isEn ? 'Item removed.' : 'تم حذف التكليف.');
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    }
  };

  const handleStudentSubmit = async (item: HomeworkItem) => {
    setErrorMsg('');
    setNotice('');
    setSubmitting(true);
    try {
      const answersArray =
        item.kind === 'quiz' && item.questions
          ? item.questions.map((_, idx) => quizAnswers[idx] ?? -1)
          : undefined;
      const res = await apiFetch<{
        submission: HomeworkSubmission;
        submissions: HomeworkSubmission[];
        syncedNetCoursework?: number;
      }>(
        `/api/student/homework/${encodeURIComponent(item.id)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            answerText: answerText.trim(),
            quizAnswers: answersArray,
          }),
        },
        token
      );
      setSubmissions(res.submissions);
      setActiveItemId(null);
      setAnswerText('');
      setQuizAnswers({});
      setNotice(
        item.kind === 'quiz'
          ? isEn
            ? `Quiz auto-graded: ${res.submission.score} / ${res.submission.maxScore}. Synced to your continuous assessment!`
            : `تم تصحيح الاختبار تلقائياً! درجتك: ${res.submission.score} / ${res.submission.maxScore} — وتم ترحيلها تلقائياً إلى محصلة المادة.`
          : isEn
            ? 'Homework submitted for teacher grading.'
            : 'تم تسليم الواجب بنجاح وبانتظار تصحيح المعلم.'
      );
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGradeSubmission = async (hwId: string, sub: HomeworkSubmission) => {
    const raw = gradeInputs[sub.id];
    const score = Number(raw);
    if (!Number.isFinite(score) || score < 0 || score > sub.maxScore) {
      setErrorMsg(
        isEn
          ? `Score must be between 0 and ${sub.maxScore}.`
          : `يجب أن تكون الدرجة بين 0 و ${sub.maxScore}.`
      );
      return;
    }
    setErrorMsg('');
    try {
      const res = await apiFetch<{
        submissions: HomeworkSubmission[];
        syncedNetCoursework?: number;
      }>(
        `/api/teacher/homework/${encodeURIComponent(hwId)}/grade/${encodeURIComponent(sub.id)}`,
        {
          method: 'POST',
          body: JSON.stringify({ score }),
        },
        token
      );
      setSubmissions(res.submissions);
      setNotice(
        isEn
          ? `Graded (${score}/${sub.maxScore}) and synced to student continuous assessment!`
          : `تم اعتماد الدرجة (${score}/${sub.maxScore}) وترحيلها تلقائياً لمحصلة الشهور الثلاثة.`
      );
    } catch (err) {
      if (err instanceof ApiError) setErrorMsg(err.message);
    }
  };

  return (
    <section className="flex flex-col gap-5">
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-headline-sm text-light-on-surface flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-light-primary" aria-hidden="true" />
            <span>
              {isEn
                ? 'Homework & Quick Quizzes (Auto-Synced)'
                : 'الواجبات والاختبارات القصيرة (مزامنة تلقائية للمحصلة)'}
            </span>
          </h2>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-0.5">
            {isEn
              ? 'Quiz grades and teacher-scored assignments automatically feed into the 20-mark continuous assessment.'
              : 'الاختبارات القصيرة تُصحَّح تلقائياً وتُرحَّل درجاتها مباشرة إلى محصلة الشهور الثلاثة (20 درجة).'}
          </p>
        </div>

        {mode === 'manage' && (
          <button
            type="button"
            onClick={() => setCreateOpen((p) => !p)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-md cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" aria-hidden="true" />
            <span>{createOpen ? (isEn ? 'Close' : 'إغلاق النموذج') : isEn ? 'New Task / Quiz' : 'إنشاء واجب أو اختبار قصير'}</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-light-secondary-container text-light-on-secondary-container text-body-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-error-container text-on-error-container text-body-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* Creation Form */}
      {mode === 'manage' && createOpen && (
        <form
          onSubmit={handleCreateItem}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as HomeworkKind)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              <option value="quiz">{isEn ? 'Multiple-Choice Quiz (Auto-Graded)' : 'اختبار قصير (تصحيح تلقائي)'}</option>
              <option value="homework">{isEn ? 'Written Homework' : 'واجب منزلي كتابي'}</option>
            </select>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              {grades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={classSection}
              onChange={(e) => setClassSection(e.target.value)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              <option value="">{isEn ? 'All sections' : 'جميع الشعب'}</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {isEn ? `Section ${s}` : `شعبة (${s})`}
                </option>
              ))}
            </select>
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
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isEn ? 'Title...' : 'عنوان الواجب أو الاختبار...'}
              className="sm:col-span-2 px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
              required
            />
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm tabular-nums"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={assessmentMonth}
              onChange={(e) => setAssessmentMonth(Number(e.target.value) as 1 | 2 | 3)}
              className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
            >
              <option value={1}>{isEn ? 'Sync to Month 1 / Homework' : 'ترحيل إلى محصلة الشهر الأول / الواجبات'}</option>
              <option value={2}>{isEn ? 'Sync to Month 2 / Homework' : 'ترحيل إلى محصلة الشهر الثاني / الواجبات'}</option>
              <option value={3}>{isEn ? 'Sync to Month 3 / Homework' : 'ترحيل إلى محصلة الشهر الثالث / الواجبات'}</option>
            </select>
            {kind === 'homework' && (
              <input
                type="number"
                min={1}
                max={20}
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
                placeholder={isEn ? 'Max score (e.g. 5)' : 'الدرجة العظمى (مثال: 5)'}
                className="px-3 py-2 min-h-[44px] rounded-lg border border-light-outline-variant bg-white text-body-sm tabular-nums"
              />
            )}
          </div>

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder={isEn ? 'Instructions for students...' : 'تعليمات أو نص الواجب للطلاب...'}
            className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-body-sm"
          />

          {kind === 'quiz' && (
            <div className="rounded-xl border border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-3">
              <div className="font-title text-[13px] text-light-primary">
                {isEn
                  ? `Quiz Questions (${questions.length})`
                  : `أسئلة الاختبار القصير (${questions.length})`}
              </div>
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="bg-white rounded-lg border border-light-outline-variant px-3 py-2 text-[12px] flex items-center justify-between gap-2"
                >
                  <span>
                    {idx + 1}. {q.prompt} ({isEn ? 'Correct:' : 'الصحيح:'} {q.options[q.correctIndex]})
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => prev.filter((x) => x.id !== q.id))}
                    className="text-error cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder={isEn ? 'Question prompt' : 'نص السؤال'}
                  className="sm:col-span-2 px-3 py-2 min-h-[42px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
                />
                <input
                  type="text"
                  value={qOpt0}
                  onChange={(e) => setQOpt0(e.target.value)}
                  placeholder={isEn ? 'Option 1' : 'الخيار الأول'}
                  className="px-3 py-2 min-h-[42px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
                />
                <input
                  type="text"
                  value={qOpt1}
                  onChange={(e) => setQOpt1(e.target.value)}
                  placeholder={isEn ? 'Option 2' : 'الخيار الثاني'}
                  className="px-3 py-2 min-h-[42px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
                />
                <input
                  type="text"
                  value={qOpt2}
                  onChange={(e) => setQOpt2(e.target.value)}
                  placeholder={isEn ? 'Option 3 (optional)' : 'الخيار الثالث (اختياري)'}
                  className="px-3 py-2 min-h-[42px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
                />
                <select
                  value={qCorrect}
                  onChange={(e) => setQCorrect(Number(e.target.value))}
                  className="px-3 py-2 min-h-[42px] rounded-lg border border-light-outline-variant bg-white text-body-sm"
                >
                  <option value={0}>{isEn ? 'Correct: Option 1' : 'الإجابة الصحيحة: الأول'}</option>
                  <option value={1}>{isEn ? 'Correct: Option 2' : 'الإجابة الصحيحة: الثاني'}</option>
                  <option value={2}>{isEn ? 'Correct: Option 3' : 'الإجابة الصحيحة: الثالث'}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="self-start px-3.5 py-2 min-h-[40px] rounded-lg border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary-container cursor-pointer"
              >
                {isEn ? '+ Add Question' : '+ إضافة السؤال'}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="self-start px-5 py-2.5 min-h-[44px] rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-md cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? isEn
                ? 'Publishing...'
                : 'جاري النشر...'
              : isEn
                ? 'Publish Assignment / Quiz'
                : 'نشر وربط بالمحصلة'}
          </button>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center text-light-on-surface-variant">
          {isEn ? 'Loading homework & quizzes...' : 'جاري تحميل الواجبات والاختبارات...'}
        </div>
      ) : items.length === 0 ? (
        <div className="p-8 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-center text-light-on-surface-variant">
          {isEn
            ? 'No homework or quizzes posted yet.'
            : 'لا توجد واجبات أو اختبارات قصيرة منشورة حالياً.'}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {items.map((item) => {
            const itemSubs = submissions.filter((s) => s.homeworkId === item.id);
            const mySub = itemSubs[0];
            const isExpanded = activeItemId === item.id;
            return (
              <article
                key={item.id}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          item.kind === 'quiz'
                            ? 'bg-light-primary-container text-light-on-primary-container'
                            : 'bg-light-secondary-container text-light-on-secondary-container'
                        }`}
                      >
                        {item.kind === 'quiz'
                          ? isEn
                            ? 'Auto-Graded Quiz'
                            : 'اختبار قصير إلكتروني'
                          : isEn
                            ? 'Homework'
                            : 'واجب منزلي'}
                      </span>
                      <span className="text-light-on-surface-variant">{item.subjectName}</span>
                      <span className="text-light-on-surface-variant tabular-nums">
                        {item.grade}
                        {item.classSection ? ` (${item.classSection})` : ''}
                      </span>
                      <span className="text-light-on-surface-variant tabular-nums">
                        {isEn ? 'Due:' : 'التسليم:'} {item.dueDate}
                      </span>
                    </div>
                    <h3 className="font-title text-title-md text-light-on-surface">{item.title}</h3>
                    {item.description && (
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-lg bg-light-surface-container-low text-[12px] font-bold text-light-primary tabular-nums">
                      {item.maxScore} {isEn ? 'pts' : 'درجة'}
                    </span>
                    {mode === 'manage' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item.id)}
                        aria-label={isEn ? 'Delete' : 'حذف'}
                        className="w-9 h-9 rounded-lg border border-light-outline-variant text-error hover:bg-error-container inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Student View / Submission */}
                {(mode === 'student' || mode === 'parent') && (
                  <div className="pt-2 border-t border-light-outline-variant/60">
                    {mySub ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-light-secondary-container/60 text-light-on-secondary-container text-body-sm">
                        <span className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          {mySub.graded
                            ? isEn
                              ? `Graded: ${mySub.score} / ${mySub.maxScore} (Synced)`
                              : `تم التصحيح والترحيل: ${mySub.score} / ${mySub.maxScore}`
                            : isEn
                              ? 'Submitted — awaiting teacher review'
                              : 'تم التسليم — بانتظار تصحيح المعلم'}
                        </span>
                        <span className="text-[11px] tabular-nums">
                          {new Date(mySub.submittedAt).toLocaleDateString(isEn ? 'en-US' : 'ar-YE')}
                        </span>
                      </div>
                    ) : mode === 'student' ? (
                      isExpanded ? (
                        <div className="flex flex-col gap-3">
                          {item.kind === 'quiz' && item.questions ? (
                            item.questions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                              >
                                <div className="font-label text-label-md text-light-on-surface">
                                  {qIdx + 1}. {q.prompt}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {q.options.map((opt, optIdx) => (
                                    <label
                                      key={optIdx}
                                      className={`flex items-center gap-2 px-3 py-2 min-h-[42px] rounded-lg border cursor-pointer text-body-sm ${
                                        quizAnswers[qIdx] === optIdx
                                          ? 'bg-light-primary-container border-light-primary text-light-on-primary-container font-bold'
                                          : 'bg-white border-light-outline-variant'
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`q-${item.id}-${qIdx}`}
                                        checked={quizAnswers[qIdx] === optIdx}
                                        onChange={() =>
                                          setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                        }
                                      />
                                      <span>{opt}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            ))
                          ) : (
                            <textarea
                              value={answerText}
                              onChange={(e) => setAnswerText(e.target.value)}
                              rows={3}
                              placeholder={isEn ? 'Write your answer here...' : 'اكتب إجابتك هنا...'}
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-white text-body-sm"
                            />
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleStudentSubmit(item)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-sm cursor-pointer disabled:opacity-60"
                            >
                              <Send className="w-4 h-4" aria-hidden="true" />
                              <span>
                                {item.kind === 'quiz'
                                  ? isEn
                                    ? 'Submit & Auto-Grade'
                                    : 'إرسال وتصحيح تلقائي'
                                  : isEn
                                    ? 'Submit Homework'
                                    : 'تسليم الواجب'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveItemId(null)}
                              className="px-4 py-2 min-h-[42px] rounded-lg border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm cursor-pointer"
                            >
                              {isEn ? 'Cancel' : 'إلغاء'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveItemId(item.id);
                            setQuizAnswers({});
                            setAnswerText('');
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-label-sm cursor-pointer"
                        >
                          <span>
                            {item.kind === 'quiz'
                              ? isEn
                                ? 'Start Quiz Now'
                                : 'ابدأ الاختبار القصير الآن'
                              : isEn
                                ? 'Submit Answer'
                                : 'إرسال إجابة الواجب'}
                          </span>
                        </button>
                      )
                    ) : (
                      <div className="text-[12px] text-light-on-surface-variant">
                        {isEn ? 'Not submitted yet.' : 'لم يتم التسليم بعد.'}
                      </div>
                    )}
                  </div>
                )}

                {/* Manage Submissions View */}
                {mode === 'manage' && itemSubs.length > 0 && (
                  <div className="pt-2 border-t border-light-outline-variant/60 flex flex-col gap-2">
                    <div className="text-[12px] font-bold text-light-on-surface-variant">
                      {isEn
                        ? `Submissions (${itemSubs.length})`
                        : `تسليمات الطلاب (${itemSubs.length})`}
                    </div>
                    <div className="divide-y divide-light-outline-variant/50 rounded-lg border border-light-outline-variant overflow-hidden">
                      {itemSubs.map((sub) => (
                        <div
                          key={sub.id}
                          className="px-3 py-2.5 bg-light-surface-container-low/50 flex flex-wrap items-center justify-between gap-2 text-[12px]"
                        >
                          <div className="flex flex-col">
                            <span className="font-bold text-light-on-surface">
                              {sub.studentName} ({sub.seatNumber})
                            </span>
                            {sub.answerText && (
                              <span className="text-light-on-surface-variant mt-0.5">
                                {sub.answerText}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {sub.graded ? (
                              <span className="px-2.5 py-1 rounded bg-light-secondary-container text-light-on-secondary-container font-bold tabular-nums">
                                {sub.score}/{sub.maxScore}{' '}
                                {sub.syncedToAssessment ? (isEn ? '· Synced' : '· مرحّلة') : ''}
                              </span>
                            ) : (
                              <>
                                <input
                                  type="number"
                                  min={0}
                                  max={sub.maxScore}
                                  step={0.5}
                                  value={gradeInputs[sub.id] ?? ''}
                                  onChange={(e) =>
                                    setGradeInputs((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={`0-${sub.maxScore}`}
                                  className="w-20 px-2 py-1.5 rounded border border-light-outline-variant bg-white tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleGradeSubmission(item.id, sub)}
                                  className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-bold cursor-pointer"
                                >
                                  {isEn ? 'Grade & Sync' : 'اعتماد وترحيل'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
