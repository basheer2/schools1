import type { PermissionKey, SubjectCatalogItem, UserRole } from '../types.ts';

export interface PermissionMeta {
  key: PermissionKey;
  label: string;
  description: string;
  scope: 'school' | 'platform';
}

export const SUBJECT_CATALOG: SubjectCatalogItem[] = [
  { id: 'arabic', name: 'اللغة العربية' },
  { id: 'math', name: 'الرياضيات' },
  { id: 'physics', name: 'الفيزياء' },
  { id: 'chemistry', name: 'الكيمياء' },
  { id: 'english', name: 'اللغة الإنجليزية' },
  { id: 'biology', name: 'الأحياء' },
];

export const PERMISSION_CATALOG: PermissionMeta[] = [
  {
    key: 'view_grades',
    label: 'استعراض الدرجات والكشوف',
    description: 'الاطلاع على كشوف الدرجات وتقارير الأوائل والرسوب للمواد المصرح بها',
    scope: 'school',
  },
  {
    key: 'edit_grades',
    label: 'رصد وتعديل الدرجات',
    description: 'تعديل محصلة أعمال السنة ودرجات الاختبارات ضمن المواد والصفوف المخصصة',
    scope: 'school',
  },
  {
    key: 'publish_results',
    label: 'نشر النتائج والترحيل',
    description: 'اعتماد نشر النتائج على بوابة المدرسة وجدولة الترحيل السنوي',
    scope: 'school',
  },
  {
    key: 'manage_students',
    label: 'إدارة ملفات الطلاب وأولياء الأمور',
    description: 'تسجيل الطلاب المستجدين والمنقولين ومرفقاتهم وبيانات أولياء الأمور',
    scope: 'school',
  },
  {
    key: 'manage_classes',
    label: 'إدارة الصفوف والشعب الدراسية',
    description: 'إضافة وتعديل الصفوف الدراسية والشعب وتوزيع المعلمين والغرف',
    scope: 'school',
  },
  {
    key: 'manage_academic_years',
    label: 'إدارة الأعوام الدراسية',
    description: 'فتح أعوام دراسية جديدة وتفعيل العام النشط وأرشفة الأعوام السابقة',
    scope: 'school',
  },
  {
    key: 'manage_attendance',
    label: 'رصد الحضور والسلوك',
    description: 'تسجيل الحضور والغياب اليومي وتقييم السلوك والملاحظات للطلاب المخصصين',
    scope: 'school',
  },
  {
    key: 'manage_accounts',
    label: 'إدارة الحسابات والصلاحيات',
    description: 'إنشاء حسابات المعلمين والمشرفين وتحديد صلاحيات المواد والصفوف',
    scope: 'school',
  },
  {
    key: 'manage_school_settings',
    label: 'إعدادات المدرسة والفصل الدراسي',
    description: 'التحكم في ضوابط الطالب والفصل الدراسي وقفل الرصد وبوابة ولي الأمر',
    scope: 'school',
  },
  {
    key: 'manage_school_news',
    label: 'إدارة صفحة المدرسة والأخبار',
    description: 'نشر الأخبار والتعاميم والتحكم في محتوى الصفحة الرئيسية والنطاق الفرعي للمدرسة',
    scope: 'school',
  },
  {
    key: 'manage_biometrics',
    label: 'إدارة الدخول بالبصمة والأمان',
    description: 'تفعيل أو إيقاف الدخول ببصمة الإصبع ومراجعة سجل التدقيق الأمني',
    scope: 'school',
  },
  {
    key: 'manage_virtual_classes',
    label: 'إدارة الدراسة عن بُعد (LiveKit)',
    description: 'إنشاء وجدولة وبث الحصص الافتراضية المباشرة ومتابعة حضور الطلاب عن بُعد',
    scope: 'school',
  },
  {
    key: 'communicate_parents',
    label: 'التواصل مع أولياء الأمور',
    description: 'إرسال الإشعارات والتقارير الأكاديمية والرد على الأعذار',
    scope: 'school',
  },
  {
    key: 'manage_platform',
    label: 'إدارة المنصة السحابية والباقات',
    description: 'إضافة المدارس، تخصيص الباقات، وإعدادات المنصة السحابية دون الاطلاع على بيانات الطلاب',
    scope: 'platform',
  },
];

export const SCHOOL_ASSIGNABLE_PERMISSIONS: PermissionMeta[] = PERMISSION_CATALOG.filter(
  (p) => p.scope === 'school'
);

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  owner: ['manage_platform'],
  principal: SCHOOL_ASSIGNABLE_PERMISSIONS.map((p) => p.key),
  control: [
    'view_grades',
    'edit_grades',
    'publish_results',
    'manage_students',
    'manage_classes',
    'manage_school_news',
  ],
  teacher: [
    'view_grades',
    'manage_attendance',
    'manage_virtual_classes',
    'communicate_parents',
  ],
  parent: ['view_grades'],
  student: ['view_grades'],
};

export const ROLE_LABELS_AR: Record<UserRole, string> = {
  student: 'طالب',
  parent: 'ولي أمر',
  teacher: 'معلم',
  control: 'كنترول / مشرف',
  principal: 'مدير مدرسة',
  owner: 'مالك المنصة',
};

export function hasPermission(
  permissions: PermissionKey[] | undefined,
  required: PermissionKey
): boolean {
  if (!permissions) return false;
  return permissions.includes(required);
}

export function hasGradeManagementAccess(
  role: UserRole | undefined,
  permissions: PermissionKey[] | undefined,
  explicitCanManageGrades?: boolean
): boolean {
  if (role === 'principal') return true;
  if (role === 'owner' || role === 'student' || role === 'parent') return false;
  if (explicitCanManageGrades === true) return true;
  if (explicitCanManageGrades === false) return false;
  return hasPermission(permissions, 'edit_grades');
}
