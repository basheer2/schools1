import type { PublicSchoolSummary, SubscriptionPlanConfig } from '../types.ts';

export const YEMENI_GOVERNORATES: readonly string[] = [
  'صنعاء',
  'عدن',
  'تعز',
  'إب',
  'حضرموت',
  'الحديدة',
  'ذمار',
  'مأرب',
  'المكلا',
  'عمران',
  'حجة',
  'لحج',
  'أبين',
  'شبوة',
  'الضالع',
  'البيضاء',
] as const;

export function inferSchoolGovernorate(
  schoolName: string,
  locationLabel?: string
): string {
  const haystack = `${locationLabel || ''} ${schoolName || ''}`;
  for (const gov of YEMENI_GOVERNORATES) {
    if (haystack.includes(gov)) {
      return gov === 'المكلا' ? 'حضرموت' : gov;
    }
  }
  return 'صنعاء';
}

export function filterDirectorySchools(
  schools: PublicSchoolSummary[],
  searchQuery: string,
  governorate: string
): PublicSchoolSummary[] {
  const q = searchQuery.trim().toLowerCase();
  const gov = governorate.trim();
  return schools.filter((s) => {
    const resolvedGov = s.governorate || inferSchoolGovernorate(s.name, s.locationLabel);
    if (gov && gov !== 'الكل' && gov !== 'all' && resolvedGov !== gov) {
      return false;
    }
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.subdomain.toLowerCase().includes(q) ||
      resolvedGov.toLowerCase().includes(q) ||
      (s.locationLabel || '').toLowerCase().includes(q)
    );
  });
}

export function recommendSubscriptionPlan(
  plans: SubscriptionPlanConfig[],
  studentCount: number
): SubscriptionPlanConfig | null {
  const active = plans.filter((p) => p.active);
  if (active.length === 0) return null;
  const count = Math.max(1, Math.round(Number(studentCount) || 1));

  const finiteSorted = active
    .filter((p) => !p.unlimitedStudents && p.maxStudents > 0 && p.maxStudents < 10000)
    .sort((a, b) => a.maxStudents - b.maxStudents);

  const fitting = finiteSorted.find((p) => count <= p.maxStudents);
  if (fitting) return fitting;

  const unlimited = active.find((p) => p.unlimitedStudents || p.maxStudents >= 10000);
  if (unlimited) return unlimited;

  return finiteSorted[finiteSorted.length - 1] || active[0];
}

export interface AdmissionValidationResult {
  valid: boolean;
  error?: string;
  sanitized?: {
    studentName: string;
    gradeLevel: string;
    previousSchool: string;
    guardianPhone: string;
    notes: string;
  };
}

export function validateAdmissionPayload(raw: {
  studentName?: unknown;
  gradeLevel?: unknown;
  previousSchool?: unknown;
  guardianPhone?: unknown;
  notes?: unknown;
}): AdmissionValidationResult {
  const studentName = typeof raw.studentName === 'string' ? raw.studentName.trim().slice(0, 120) : '';
  const gradeLevel = typeof raw.gradeLevel === 'string' ? raw.gradeLevel.trim().slice(0, 80) : '';
  const previousSchool =
    typeof raw.previousSchool === 'string' ? raw.previousSchool.trim().slice(0, 120) : '';
  const guardianPhone =
    typeof raw.guardianPhone === 'string' ? raw.guardianPhone.trim().slice(0, 30) : '';
  const notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 400) : '';

  if (studentName.length < 3) {
    return { valid: false, error: 'يرجى إدخال اسم الطالب الرباعي أو الثلاثي (3 أحرف على الأقل).' };
  }
  if (!gradeLevel) {
    return { valid: false, error: 'يرجى اختيار الصف الدراسي المطلوب الالتحاق به.' };
  }
  if (previousSchool.length < 2) {
    return { valid: false, error: 'يرجى إدخال اسم المدرسة السابقة (أو كتابة: مستجد).' };
  }
  const digits = guardianPhone.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) {
    return { valid: false, error: 'يرجى إدخال رقم هاتف ولي أمر صحيح (8 إلى 15 رقماً).' };
  }

  return {
    valid: true,
    sanitized: {
      studentName,
      gradeLevel,
      previousSchool,
      guardianPhone,
      notes,
    },
  };
}
