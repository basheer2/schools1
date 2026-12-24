import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentIdQrPayload,
  computeSyncedAssessmentScore,
  filterHomeworkForStudent,
  getTodayWeekdayKey,
  getWeekdayLabel,
  gradeQuizSubmission,
  hasTimetableConflict,
  isTimetableSlotActiveNow,
  sortTimetableEntries,
  validateTimetableSlot,
} from './schoolUtilities.ts';
import type { HomeworkItem, TimetableEntry } from '../types.ts';

describe('schoolUtilities', () => {
  it('maps Yemeni school week days and labels accurately', () => {
    assert.equal(getWeekdayLabel('sat', 'ar'), 'السبت');
    assert.equal(getWeekdayLabel('thu', 'en'), 'Thursday');
    // Friday (2025-12-26) defaults to Saturday
    assert.equal(getTodayWeekdayKey(new Date('2025-12-26T09:00:00')), 'sat');
    // Sunday (2025-12-28) maps to 'sun'
    assert.equal(getTodayWeekdayKey(new Date('2025-12-28T09:00:00')), 'sun');
  });

  it('validates timetable slots and detects period/time conflicts', () => {
    const ok = validateTimetableSlot({
      weekday: 'sun',
      periodNumber: 1,
      startTime: '08:00',
      endTime: '08:45',
      subjectId: 'math',
      grade: 'الصف الثالث الثانوي',
      classSection: 'أ',
    });
    assert.equal(ok.valid, true);

    const badTime = validateTimetableSlot({
      weekday: 'sun',
      periodNumber: 1,
      startTime: '09:00',
      endTime: '08:30',
      subjectId: 'math',
      grade: 'الصف الثالث الثانوي',
      classSection: 'أ',
    });
    assert.equal(badTime.valid, false);

    const existing: TimetableEntry[] = [
      {
        id: 'tt-1',
        schoolName: 'مدرسة النور',
        grade: 'الصف الثالث الثانوي',
        classSection: 'أ',
        weekday: 'sun',
        periodNumber: 1,
        startTime: '08:00',
        endTime: '08:45',
        subjectId: 'math',
        subjectName: 'الرياضيات',
        teacherName: 'أ. خالد',
        updatedAt: '2025-12-28T00:00:00Z',
      },
    ];

    assert.equal(
      hasTimetableConflict(existing, {
        grade: 'الصف الثالث الثانوي',
        classSection: 'أ',
        weekday: 'sun',
        periodNumber: 2,
        startTime: '08:30',
        endTime: '09:15',
      }),
      true
    );

    assert.equal(
      hasTimetableConflict(existing, {
        grade: 'الصف الثالث الثانوي',
        classSection: 'ب',
        weekday: 'sun',
        periodNumber: 1,
        startTime: '08:00',
        endTime: '08:45',
      }),
      false
    );
  });

  it('detects active live slot and sorts entries chronologically', () => {
    const sunNine = new Date('2025-12-28T09:15:00'); // Sunday
    assert.equal(
      isTimetableSlotActiveNow({ weekday: 'sun', startTime: '09:00', endTime: '09:45' }, sunNine),
      true
    );
    assert.equal(
      isTimetableSlotActiveNow({ weekday: 'mon', startTime: '09:00', endTime: '09:45' }, sunNine),
      false
    );

    const sorted = sortTimetableEntries([
      {
        id: '2',
        schoolName: 'س',
        grade: 'أ',
        classSection: 'أ',
        weekday: 'mon',
        periodNumber: 1,
        startTime: '08:00',
        endTime: '08:45',
        subjectId: 'ar',
        subjectName: 'عربي',
        teacherName: 'معلم',
        updatedAt: '',
      },
      {
        id: '1',
        schoolName: 'س',
        grade: 'أ',
        classSection: 'أ',
        weekday: 'sat',
        periodNumber: 2,
        startTime: '08:50',
        endTime: '09:35',
        subjectId: 'math',
        subjectName: 'رياضيات',
        teacherName: 'معلم',
        updatedAt: '',
      },
    ]);
    assert.equal(sorted[0].id, '1');
  });

  it('auto-grades multiple-choice quizzes accurately', () => {
    const result = gradeQuizSubmission(
      [
        { id: 'q1', prompt: '2+2=?', options: ['3', '4', '5'], correctIndex: 1, points: 2 },
        { id: 'q2', prompt: '3×3=?', options: ['6', '9', '12'], correctIndex: 1, points: 3 },
      ],
      [1, 0]
    );
    assert.equal(result.score, 2);
    assert.equal(result.maxScore, 5);
    assert.equal(result.correctCount, 1);
    assert.equal(result.totalQuestions, 2);
  });

  it('syncs homework score into continuous assessment clamped to 0..20', () => {
    const examsMode = computeSyncedAssessmentScore({
      existingBreakdown: {
        mode: 'exams_hw_att',
        month1: 18,
        month2: 18,
        month3: 18,
        homework: 1,
        attendance: 5,
      },
      currentCoursework: 15,
      homeworkScore: 5,
      homeworkMaxScore: 5,
      targetMonth: 1,
    });
    assert.equal(examsMode.scaledHomeworkOutOf5, 5);
    assert.equal(examsMode.netCoursework, 19); // 9 + 5 + 5

    const monthlyMode = computeSyncedAssessmentScore({
      existingBreakdown: {
        mode: 'monthly_avg',
        month1: 10,
        month2: 18,
        month3: 18,
        homework: 0,
        attendance: 0,
      },
      currentCoursework: 15,
      homeworkScore: 10,
      homeworkMaxScore: 10,
      targetMonth: 1,
    });
    assert.equal(monthlyMode.updatedBreakdown.month1, 20);
    assert.ok(monthlyMode.netCoursework >= 0 && monthlyMode.netCoursework <= 20);
  });

  it('builds QR payload and filters homework by grade/section', () => {
    const qr = buildStudentIdQrPayload({
      schoolSubdomain: 'alnoor-school',
      schoolName: 'مدرسة النور',
      seatNumber: '1045',
      academicId: 'NAJ-2026-01',
      grade: 'الصف الثالث الثانوي',
    });
    assert.ok(qr.startsWith('NAJAH-ID|alnoor-school|1045|NAJ-2026-01|'));

    const items: HomeworkItem[] = [
      {
        id: 'hw-1',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        semester: 'الفصل الدراسي الأول',
        grade: 'الصف الثالث الثانوي',
        classSection: '',
        subjectId: 'math',
        subjectName: 'الرياضيات',
        kind: 'homework',
        title: 'واجب',
        description: '',
        dueDate: '2026-01-10',
        maxScore: 5,
        assessmentMonth: 1,
        createdByUserId: 'u1',
        createdByName: 'أ. خالد',
        createdAt: '',
      },
      {
        id: 'hw-2',
        schoolName: 'مدرسة النور',
        academicYear: '2025 - 2026',
        semester: 'الفصل الدراسي الأول',
        grade: 'الصف الثالث الثانوي',
        classSection: 'ب',
        subjectId: 'math',
        subjectName: 'الرياضيات',
        kind: 'quiz',
        title: 'اختبار',
        description: '',
        dueDate: '2026-01-10',
        maxScore: 5,
        assessmentMonth: 1,
        createdByUserId: 'u1',
        createdByName: 'أ. خالد',
        createdAt: '',
      },
    ];
    assert.equal(filterHomeworkForStudent(items, 'الصف الثالث الثانوي', 'أ').length, 1);
  });
});
