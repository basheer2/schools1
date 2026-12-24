import { Capacitor } from '@capacitor/core';
import { emitSaveFeedback } from '../utils/feedbackBus';
import {
  DEFAULT_MOBILE_API_BASE_URL,
  resolveApiBaseUrl,
  resolveApiUrl,
} from '../utils/mobileConfig';

export const DEFAULT_API_BASE_URL = DEFAULT_MOBILE_API_BASE_URL;

export const API_BASE_URL = resolveApiBaseUrl({
  envBaseUrl: import.meta.env.VITE_API_BASE_URL as string | undefined,
  isNativePlatform: typeof window !== 'undefined' && Capacitor.isNativePlatform(),
  protocol: typeof window !== 'undefined' ? window.location.protocol : '',
});

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ApiFeedbackOptions {
  successMessage?: string;
  silent?: boolean;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const SILENT_AUTH_ROUTES = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/biometric/challenge',
  '/api/auth/biometric/register/options',
  '/api/auth/biometric/verify',
]);

function resolveDefaultSaveMessage(url: string, method: string): string {
  const pathOnly = url.split('?')[0];
  if (pathOnly.startsWith('/api/principal/students')) {
    return method === 'POST'
      ? 'تم حفظ وإضافة ملف الطالب وولي الأمر فوراً بنجاح.'
      : 'تم حفظ تحديثات ملف الطالب بنجاح.';
  }
  if (pathOnly.startsWith('/api/principal/academic-years')) {
    return method === 'POST'
      ? 'تم حفظ وإضافة العام الدراسي الجديد بنجاح.'
      : 'تم تحديث وحفظ حالة العام الدراسي.';
  }
  if (pathOnly.startsWith('/api/principal/grades-catalog')) {
    return method === 'POST'
      ? 'تم حفظ وإضافة الصف الدراسي الجديد بنجاح.'
      : 'تم تحديث وحفظ حالة الصف الدراسي.';
  }
  if (pathOnly.startsWith('/api/principal/classes')) {
    return method === 'POST'
      ? 'تم حفظ وإضافة الشعبة الدراسية بنجاح.'
      : 'تم تحديث وحفظ بيانات الشعبة.';
  }
  if (pathOnly.startsWith('/api/principal/users')) {
    if (method === 'DELETE') return 'تم حذف الحساب وحفظ التغييرات.';
    return method === 'POST'
      ? 'تم إنشاء وحفظ الحساب الجديد وصلاحياته بنجاح.'
      : 'تم حفظ تعديلات الحساب والصلاحيات بنجاح.';
  }
  if (pathOnly.startsWith('/api/principal/news') || pathOnly.startsWith('/api/teacher/news')) {
    if (method === 'DELETE') return 'تم حذف الخبر المدرسي وحفظ التغييرات.';
    return method === 'POST'
      ? 'تم حفظ ونشر الخبر المدرسي بنجاح.'
      : 'تم تحديث الخبر المدرسي وحفظه.';
  }
  if (pathOnly.startsWith('/api/principal/homepage')) {
    return 'تم حفظ إعدادات البوابة الإلكترونية للمدرسة بنجاح.';
  }
  if (pathOnly.startsWith('/api/principal/settings')) {
    return 'تم حفظ إعدادات المدرسة فوراً بنجاح.';
  }
  if (pathOnly.startsWith('/api/principal/notices') || pathOnly.startsWith('/api/parent/notices')) {
    return method === 'PATCH' ? 'تم تحديث وحفظ حالة الإشعار.' : 'تم إرسال وحفظ الرسالة بنجاح.';
  }
  if (pathOnly.includes('/virtual-classes')) {
    if (pathOnly.endsWith('/join')) return 'تم تسجيل حضورك والانضمام للحصة الافتراضية بنجاح.';
    if (method === 'DELETE') return 'تم حذف الحصة الافتراضية وحفظ التغييرات.';
    return method === 'POST'
      ? 'تم حفظ الحصة الافتراضية (LiveKit) بنجاح.'
      : 'تم تحديث وحفظ حالة الحصة الافتراضية.';
  }
  if (
    pathOnly === '/api/teacher/grades' ||
    pathOnly === '/api/control/grades' ||
    pathOnly === '/api/principal/grades'
  ) {
    return 'تم حفظ الدرجة فوراً بنجاح.';
  }
  if (pathOnly === '/api/principal/academic-locks/publish') {
    return 'تم اعتماد ونشر النتائج وإغلاق الفترة الدراسية بنجاح.';
  }
  if (pathOnly === '/api/principal/academic-locks/unlock') {
    return 'تم فتح القفل الطارئ للفترة الدراسية للتصحيح.';
  }
  if (pathOnly === '/api/principal/academic-locks/lock') {
    return 'تم إعادة قفل واعتماد الفترة الدراسية بنجاح.';
  }
  if (pathOnly === '/api/teacher/attendance') {
    return 'تم حفظ سجل الحضور والغياب بنجاح.';
  }
  if (pathOnly === '/api/control/students') {
    return 'تم حفظ وإضافة الطالب في سجلات الكنترول بنجاح.';
  }
  if (pathOnly === '/api/control/users/password' || pathOnly === '/api/owner/users/password') {
    return 'تم حفظ كلمة المرور الجديدة بنجاح.';
  }
  if (pathOnly.endsWith('/publish') || pathOnly === '/api/control/rollover') {
    return 'تم حفظ حالة النشر والترحيل بنجاح.';
  }
  if (pathOnly.startsWith('/api/owner/schools')) {
    return method === 'POST'
      ? 'تم حفظ المدرسة الجديدة وحساب مديرها بنجاح.'
      : 'تم حفظ تحديثات اشتراك المدرسة بنجاح.';
  }
  if (pathOnly.startsWith('/api/owner/password-reset-requests')) {
    return 'تم حفظ ومعالجة طلب استعادة كلمة المرور بنجاح.';
  }
  if (pathOnly.startsWith('/api/owner/users')) {
    return method === 'POST'
      ? 'تم إنشاء وحفظ حساب مشرف المنصة بنجاح.'
      : 'تم حفظ تعديلات حساب مشرف المنصة.';
  }
  if (pathOnly === '/api/owner/settings') {
    return 'تم حفظ إعدادات المنصة السحابية بنجاح.';
  }
  if (pathOnly === '/api/owner/reset') {
    return 'تمت استعادة وحفظ الإعدادات الافتراضية.';
  }
  if (pathOnly.startsWith('/api/student/lessons')) {
    return 'تم حفظ تقدم متابعة الدرس.';
  }
  if (pathOnly.startsWith('/api/student/assignments')) {
    return 'تم تسليم وحفظ إجابة الواجب بنجاح.';
  }
  if (pathOnly === '/api/auth/setup') {
    return 'تم حفظ وتشفير كلمات المرور الأولية بنجاح.';
  }
  if (pathOnly === '/api/auth/change-password') {
    return 'تم حفظ كلمة المرور الجديدة وتأمين الجلسة بنجاح.';
  }
  if (pathOnly === '/api/auth/forgot-password') {
    return 'تم إرسال طلب استعادة كلمة المرور بنجاح.';
  }
  if (pathOnly === '/api/auth/biometric/register/verify') {
    return 'تم حفظ وربط بصمة الإصبع بالحساب بنجاح.';
  }
  return 'تم الحفظ الفوري للبيانات بنجاح.';
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
  feedback?: ApiFeedbackOptions
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (token && token !== '__cookie_session__') {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const pathOnly = url.split('?')[0];
  const shouldNotify =
    !feedback?.silent &&
    MUTATING_METHODS.has(method) &&
    !SILENT_AUTH_ROUTES.has(pathOnly);

  let res: Response;
  const resolvedUrl = resolveApiUrl(url, API_BASE_URL);
  try {
    res = await fetch(resolvedUrl, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (networkErr) {
    const msg = 'تعذر الاتصال بالخادم لحفظ البيانات. تأكد من الاتصال وحاول مرة أخرى.';
    if (shouldNotify) {
      emitSaveFeedback('error', msg);
    }
    throw networkErr;
  }

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!res.ok) {
    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : 'تعذر إتمام الطلب. يرجى التحقق من الصلاحيات والمحاولة مرة أخرى.';
    if (shouldNotify) {
      emitSaveFeedback('error', msg);
    }
    throw new ApiError(res.status, msg);
  }

  if (shouldNotify) {
    emitSaveFeedback(
      'success',
      feedback?.successMessage || resolveDefaultSaveMessage(url, method),
      { mutationPath: pathOnly }
    );
  }

  return parsed as T;
}
