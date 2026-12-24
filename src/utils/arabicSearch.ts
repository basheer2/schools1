/**
 * Arabic-aware smart normalization and fuzzy search helpers for Student Names and Seat Numbers.
 * Handles alef/hamza variants (أ / إ / آ / ٱ -> ا), ta marbuta (ة -> ه), alef maqsura (ى -> ي),
 * removes diacritics (tashkeel) and tatweel, and converts Arabic-Indic digits (٠-٩ -> 0-9).
 */

const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_REGEX = /\u0640/g;

export function normalizeArabicText(input: string): string {
  if (!input) return '';
  return input
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(ARABIC_TATWEEL_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function matchesStudentSmartSearch(
  student: { name: string; seatNumber: string; academicId?: string },
  query: string
): boolean {
  const normQuery = normalizeArabicText(query);
  if (!normQuery) return true;

  const normSeat = normalizeArabicText(student.seatNumber);
  const normAcademicId = normalizeArabicText(student.academicId || '');
  if (normSeat.includes(normQuery) || (normAcademicId && normAcademicId.includes(normQuery))) {
    return true;
  }

  const normName = normalizeArabicText(student.name);
  if (normName.includes(normQuery)) {
    return true;
  }

  // Tokenized fuzzy match: every search token matches part of the normalized name
  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    return tokens.every((token) => normName.includes(token));
  }

  return false;
}
