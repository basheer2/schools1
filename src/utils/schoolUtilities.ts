import type {
  HomeworkItem,
  MonthlyAssessmentBreakdown,
  QuizQuestion,
  TimetableEntry,
  TimetableWeekday,
} from '../types.ts';
import {
  calculateNetAssessment,
  clampScore,
  MAX_ASSESSMENT_SCORE,
  MAX_HOMEWORK_SCORE,
} from './assessmentCalc.ts';

export interface WeekdayMeta {
  key: TimetableWeekday;
  labelAr: string;
  labelEn: string;
  jsDay: number; // Date.getDay(): 0=Sun..6=Sat
}

/** Yemeni school week (Saturday–Thursday) */
export const YEMEN_SCHOOL_WEEKDAYS: WeekdayMeta[] = [
  { key: 'sat', labelAr: 'السبت', labelEn: 'Saturday', jsDay: 6 },
  { key: 'sun', labelAr: 'الأحد', labelEn: 'Sunday', jsDay: 0 },
  { key: 'mon', labelAr: 'الاثنين', labelEn: 'Monday', jsDay: 1 },
  { key: 'tue', labelAr: 'الثلاثاء', labelEn: 'Tuesday', jsDay: 2 },
  { key: 'wed', labelAr: 'الأربعاء', labelEn: 'Wednesday', jsDay: 3 },
  { key: 'thu', labelAr: 'الخميس', labelEn: 'Thursday', jsDay: 4 },
];

export function getWeekdayLabel(key: TimetableWeekday, lang: 'ar' | 'en' = 'ar'): string {
  const found = YEMEN_SCHOOL_WEEKDAYS.find((d) => d.key === key);
  if (!found) return key;
  return lang === 'en' ? found.labelEn : found.labelAr;
}

export function getTodayWeekdayKey(date: Date = new Date()): TimetableWeekday {
  const jsDay = date.getDay();
  const match = YEMEN_SCHOOL_WEEKDAYS.find((d) => d.jsDay === jsDay);
  // Friday is weekend in Yemen; default to Saturday so today's view always shows the upcoming school day
  return match ? match.key : 'sat';
}

export function parseTimeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return -1;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

export function validateTimetableSlot(input: {
  weekday: TimetableWeekday;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectId: string;
  grade: string;
  classSection: string;
}): { valid: boolean; error?: string } {
  if (!input.grade.trim()) {
    return { valid: false, error: 'يرجى تحديد الصف الدراسي.' };
  }
  if (!input.subjectId.trim()) {
    return { valid: false, error: 'يرجى اختيار المادة الدراسية.' };
  }
  if (!YEMEN_SCHOOL_WEEKDAYS.some((d) => d.key === input.weekday)) {
    return { valid: false, error: 'اليوم الدراسي غير صالح.' };
  }
  const period = Number(input.periodNumber);
  if (!Number.isInteger(period) || period < 1 || period > 8) {
    return { valid: false, error: 'رقم الحصة يجب أن يكون بين 1 و 8.' };
  }
  const start = parseTimeToMinutes(input.startTime);
  const end = parseTimeToMinutes(input.endTime);
  if (start < 0 || end < 0 || end <= start) {
    return { valid: false, error: 'توقيت نهاية الحصة يجب أن يكون بعد وقت البداية.' };
  }
  return { valid: true };
}

export function hasTimetableConflict(
  existing: TimetableEntry[],
  candidate: Pick<TimetableEntry, 'grade' | 'classSection' | 'weekday' | 'periodNumber' | 'startTime' | 'endTime'>,
  ignoreId?: string
): boolean {
  const cStart = parseTimeToMinutes(candidate.startTime);
  const cEnd = parseTimeToMinutes(candidate.endTime);
  return existing.some((entry) => {
    if (ignoreId && entry.id === ignoreId) return false;
    if (entry.grade !== candidate.grade) return false;
    if (entry.classSection !== candidate.classSection) return false;
    if (entry.weekday !== candidate.weekday) return false;
    if (entry.periodNumber === candidate.periodNumber) return true;
    const eStart = parseTimeToMinutes(entry.startTime);
    const eEnd = parseTimeToMinutes(entry.endTime);
    if (cStart >= 0 && cEnd >= 0 && eStart >= 0 && eEnd >= 0) {
      return cStart < eEnd && cEnd > eStart;
    }
    return false;
  });
}

export function isTimetableSlotActiveNow(
  slot: Pick<TimetableEntry, 'weekday' | 'startTime' | 'endTime'>,
  now: Date = new Date()
): boolean {
  const jsDay = now.getDay();
  const match = YEMEN_SCHOOL_WEEKDAYS.find((d) => d.jsDay === jsDay);
  if (!match || match.key !== slot.weekday) return false;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = parseTimeToMinutes(slot.startTime);
  const end = parseTimeToMinutes(slot.endTime);
  if (start < 0 || end < 0) return false;
  return nowMin >= start && nowMin <= end;
}

export function sortTimetableEntries(entries: TimetableEntry[]): TimetableEntry[] {
  const order = new Map(YEMEN_SCHOOL_WEEKDAYS.map((d, i) => [d.key, i]));
  return [...entries].sort((a, b) => {
    const dayDiff = (order.get(a.weekday) ?? 99) - (order.get(b.weekday) ?? 99);
    if (dayDiff !== 0) return dayDiff;
    if (a.periodNumber !== b.periodNumber) return a.periodNumber - b.periodNumber;
    return parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
  });
}

export function gradeQuizSubmission(
  questions: QuizQuestion[] | undefined,
  selectedIndices: number[] | undefined
): { score: number; maxScore: number; correctCount: number; totalQuestions: number } {
  if (!Array.isArray(questions) || questions.length === 0) {
    return { score: 0, maxScore: 0, correctCount: 0, totalQuestions: 0 };
  }
  const answers = Array.isArray(selectedIndices) ? selectedIndices : [];
  let score = 0;
  let maxScore = 0;
  let correctCount = 0;
  questions.forEach((q, idx) => {
    const pts = Number.isFinite(q.points) && q.points > 0 ? q.points : 1;
    maxScore += pts;
    if (answers[idx] === q.correctIndex) {
      score += pts;
      correctCount += 1;
    }
  });
  return {
    score: Math.round(score * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
    correctCount,
    totalQuestions: questions.length,
  };
}

/**
 * Computes the updated Continuous Assessment breakdown (0..20 net) after syncing
 * a graded homework/quiz score.
 * - In `exams_hw_att` mode: updates the `homework` slot (clamped 0..5).
 * - In `monthly_avg` mode: blends/updates the targeted month (clamped 0..20).
 * - In `manual` mode: updates net coursework directly (clamped 0..20).
 */
export function computeSyncedAssessmentScore(params: {
  existingBreakdown?: MonthlyAssessmentBreakdown;
  currentCoursework: number;
  homeworkScore: number;
  homeworkMaxScore: number;
  targetMonth: 1 | 2 | 3;
}): {
  updatedBreakdown: MonthlyAssessmentBreakdown;
  netCoursework: number;
  scaledHomeworkOutOf5: number;
} {
  const safeMax = params.homeworkMaxScore > 0 ? params.homeworkMaxScore : MAX_HOMEWORK_SCORE;
  const ratio = clampScore(params.homeworkScore / safeMax, 0, 1);
  const scaledHomeworkOutOf5 = Math.round(ratio * MAX_HOMEWORK_SCORE * 100) / 100;
  const scaledOutOf20 = Math.round(ratio * MAX_ASSESSMENT_SCORE);

  const prev = params.existingBreakdown;
  if (!prev || prev.mode === 'exams_hw_att') {
    const baseExam20 = prev
      ? clampScore(prev.month1, 0, MAX_ASSESSMENT_SCORE)
      : clampScore(params.currentCoursework, 0, MAX_ASSESSMENT_SCORE);
    const updatedBreakdown: MonthlyAssessmentBreakdown = {
      mode: 'exams_hw_att',
      month1: prev ? clampScore(prev.month1, 0, MAX_ASSESSMENT_SCORE) : baseExam20,
      month2: prev ? clampScore(prev.month2, 0, MAX_ASSESSMENT_SCORE) : baseExam20,
      month3: prev ? clampScore(prev.month3, 0, MAX_ASSESSMENT_SCORE) : baseExam20,
      homework: clampScore(scaledHomeworkOutOf5, 0, MAX_HOMEWORK_SCORE),
      attendance: clampScore(prev?.attendance ?? MAX_HOMEWORK_SCORE, 0, MAX_HOMEWORK_SCORE),
    };
    const netCoursework = calculateNetAssessment(updatedBreakdown, params.currentCoursework);
    return {
      updatedBreakdown,
      netCoursework: clampScore(netCoursework, 0, MAX_ASSESSMENT_SCORE),
      scaledHomeworkOutOf5: updatedBreakdown.homework ?? 0,
    };
  }

  if (prev.mode === 'monthly_avg') {
    const updatedBreakdown: MonthlyAssessmentBreakdown = {
      mode: 'monthly_avg',
      month1: clampScore(params.targetMonth === 1 ? scaledOutOf20 : prev.month1, 0, MAX_ASSESSMENT_SCORE),
      month2: clampScore(params.targetMonth === 2 ? scaledOutOf20 : prev.month2, 0, MAX_ASSESSMENT_SCORE),
      month3: clampScore(params.targetMonth === 3 ? scaledOutOf20 : prev.month3, 0, MAX_ASSESSMENT_SCORE),
      homework: clampScore(scaledHomeworkOutOf5, 0, MAX_HOMEWORK_SCORE),
      attendance: clampScore(prev.attendance ?? 0, 0, MAX_HOMEWORK_SCORE),
    };
    const netCoursework = calculateNetAssessment(updatedBreakdown, params.currentCoursework);
    return {
      updatedBreakdown,
      netCoursework: clampScore(netCoursework, 0, MAX_ASSESSMENT_SCORE),
      scaledHomeworkOutOf5,
    };
  }

  // manual mode: keep breakdown in manual mode, clamp net score cleanly to 0..20
  const updatedBreakdown: MonthlyAssessmentBreakdown = {
    mode: 'manual',
    month1: clampScore(prev.month1, 0, MAX_ASSESSMENT_SCORE),
    month2: clampScore(prev.month2, 0, MAX_ASSESSMENT_SCORE),
    month3: clampScore(prev.month3, 0, MAX_ASSESSMENT_SCORE),
    homework: clampScore(scaledHomeworkOutOf5, 0, MAX_HOMEWORK_SCORE),
    attendance: clampScore(prev.attendance ?? 0, 0, MAX_HOMEWORK_SCORE),
  };
  return {
    updatedBreakdown,
    netCoursework: clampScore(Math.round(params.currentCoursework + (scaledHomeworkOutOf5 - (prev.homework ?? 0))), 0, MAX_ASSESSMENT_SCORE),
    scaledHomeworkOutOf5,
  };
}

export function buildStudentIdQrPayload(params: {
  schoolSubdomain?: string;
  schoolName: string;
  seatNumber: string;
  academicId: string;
  grade: string;
}): string {
  const slug = (params.schoolSubdomain || params.schoolName || 'najah')
    .replace(/\s+/g, '-')
    .toLowerCase();
  return `NAJAH-ID|${slug}|${params.seatNumber}|${params.academicId}|${params.grade}`;
}

export function filterHomeworkForStudent(
  items: HomeworkItem[],
  grade: string,
  classSection: string
): HomeworkItem[] {
  return items.filter(
    (item) =>
      item.grade === grade &&
      (!item.classSection || !classSection || item.classSection === classSection)
  );
}
