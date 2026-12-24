export type ScreenView =
  | 'portal'
  | 'school-site'
  | 'login'
  | 'student'
  | 'parent'
  | 'teacher'
  | 'control'
  | 'principal'
  | 'owner';

export type UserRole = 'student' | 'parent' | 'teacher' | 'control' | 'principal' | 'owner';

export type AccountStatus = 'active' | 'suspended';

export type PermissionKey =
  | 'view_grades'
  | 'edit_grades'
  | 'publish_results'
  | 'manage_students'
  | 'manage_classes'
  | 'manage_academic_years'
  | 'manage_attendance'
  | 'manage_accounts'
  | 'manage_school_settings'
  | 'manage_school_news'
  | 'manage_biometrics'
  | 'manage_virtual_classes'
  | 'communicate_parents'
  | 'manage_platform';

export interface TeacherGradeSubjectPair {
  grade: string;
  subjectId: string;
}

export interface TeacherScopeAssignment {
  allowedSubjects: string[];
  allowedGrades: string[];
  allowedSections: string[];
  assignments?: TeacherGradeSubjectPair[];
  canEditAssessment?: boolean;
}

export interface AuthSession {
  role: UserRole;
  name: string;
  email: string;
  title: string;
  schoolName: string;
  academicId?: string;
  permissions: PermissionKey[];
  linkedSeatNumbers?: string[];
  mustChangePassword?: boolean;
  passwordResetReason?: 'initial_setup' | 'temporary_reset';
  teacherScope?: TeacherScopeAssignment;
  biometricEnabled?: boolean;
  biometricRegistered?: boolean;
  canManageGrades?: boolean;
}

export interface ManagedUser {
  id: string;
  role: UserRole;
  identifier: string;
  name: string;
  title: string;
  schoolName: string;
  academicId?: string;
  seatNumber?: string;
  phone?: string;
  status: AccountStatus;
  permissions: PermissionKey[];
  linkedSeatNumbers?: string[];
  teacherScope?: TeacherScopeAssignment;
  mustChangePassword?: boolean;
  biometricEnabled?: boolean;
  biometricRegistered?: boolean;
  canManageGrades?: boolean;
  hasPassword: boolean;
  createdAt: string;
  isDemo?: boolean;
}

export type SchoolStatus = 'active' | 'suspended';

export type SubscriptionPlan = 'المؤسسية' | 'المتقدمة' | 'الأساسية';

export interface School {
  id: string;
  name: string;
  subdomain: string;
  plan: SubscriptionPlan;
  studentCount: number;
  status: SchoolStatus;
  icon: string;
  iconVariant: 'primary' | 'secondary' | 'primary-container' | 'surface' | 'secondary-container';
  resultsPublished: boolean;
  yearRolloverScheduled: boolean;
  monthlyRevenueSar: number;
  isDemo?: boolean;
}

export interface PublishedPeriodSummary {
  academicYear: string;
  grade: string;
  semester: AcademicSemester;
}

export interface PublicSchoolSummary {
  id: string;
  name: string;
  subdomain: string;
  status: SchoolStatus;
  resultsPublished: boolean;
  showSchoolHonorRoll?: boolean;
  governorate?: string;
  locationLabel?: string;
  studentCount?: number;
  logoUrl?: string;
  academicYears?: string[];
  grades?: string[];
  publishedPeriods?: PublishedPeriodSummary[];
}

export interface DemoDataCounts {
  schools: number;
  students: number;
  users: number;
  announcements: number;
  financeRecords: number;
  news: number;
  total: number;
}

export interface SubjectCatalogItem {
  id: string;
  name: string;
}

export type AssessmentCalcMode = 'manual' | 'exams_hw_att' | 'monthly_avg';

export interface MonthlyAssessmentBreakdown {
  mode: AssessmentCalcMode;
  month1: number;      // 0-20 (monthly_avg or exams_hw_att exam score)
  month2: number;      // 0-20
  month3: number;      // 0-20
  homework?: number;   // 0-5 (used in exams_hw_att)
  attendance?: number; // 0-5 (used in exams_hw_att)
}

export interface SubjectGrade {
  id: string;
  name: string;
  term1Coursework: number;
  term1Exam: number;
  term2Coursework: number;
  term2Exam: number;
  term1Assessment?: MonthlyAssessmentBreakdown;
  term2Assessment?: MonthlyAssessmentBreakdown;
  term1Absent?: boolean;
  term2Absent?: boolean;
}

export type SubjectScoreField =
  | 'term1Coursework'
  | 'term1Exam'
  | 'term2Coursework'
  | 'term2Exam';

export interface EvaluatedSubject extends SubjectGrade {
  term1Total: number;
  term2Total: number;
  yearTotal: number;
  term1Passed: boolean;
  term2Passed: boolean;
  passed: boolean;
  failReason: string | null;
}

export interface StudentEvaluation {
  totalScore: number;
  maxScore: number;
  percentage: number;
  appreciation: string;
  hasFailedSubject: boolean;
  overallPassed: boolean;
  failedSubjectsCount: number;
  topRank: number | null; // 1..10 for top students
  rankLabel: string;
  subjects: EvaluatedSubject[];
}

export interface LeaderboardEntry {
  rank: number;
  rankLabel: string;
  seatNumber: string;
  name: string;
  schoolName: string;
  grade: string;
  academicYear: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  appreciation: string;
}

export interface GradeLeaderboardGroup {
  grade: string;
  academicYear: string;
  students: LeaderboardEntry[];
}

export interface GuardianInfo {
  name: string;
  relation: 'الأب' | 'الأم' | 'الأخ' | 'الوصي';
  nationalId: string;
  phone: string;
  altPhone?: string;
  email: string;
  address: string;
  job?: string;
}

export type StudentEnrollmentStatus = 'active' | 'transferred' | 'suspended';

export type StudentAdmissionType = 'مستجد' | 'منقول';

export interface StudentAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  documentType: 'شهادة انتقال' | 'بيان درجات' | 'ملف صحي / سلوكي' | 'صورة هوية';
  uploadedAt: string;
  dataUrl: string;
}

export interface StudentRecord {
  seatNumber: string;
  academicId: string;
  name: string;
  schoolName: string;
  grade: string;
  classSection: string;
  academicYear: string;
  nationalId: string;
  birthDate: string;
  birthPlace?: string;
  gender: 'ذكر' | 'أنثى';
  nationality: string;
  bloodType?: string;
  address?: string;
  studentPhone?: string;
  enrollmentStatus: StudentEnrollmentStatus;
  admissionType: StudentAdmissionType;
  previousSchoolName?: string;
  previousAcademicYear?: string;
  transferApprovalNumber?: string;
  transferReason?: string;
  transferAttachments?: StudentAttachment[];
  behaviorScore: number;
  attendanceRate: number;
  medicalNotes?: string;
  /** Optional profile photo strictly restricted to male students for optional photo check-in. */
  photoDataUrl?: string;
  guardian: GuardianInfo;
  subjects: SubjectGrade[];
  isDemo?: boolean;
}

export type AcademicSemester = 'الفصل الدراسي الأول' | 'الفصل الدراسي الثاني';

export interface SchoolAcademicYear {
  id: string;
  schoolName: string;
  label: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: 'نشط' | 'مؤرشف' | 'قادم';
  isPublished?: boolean;
  isLocked?: boolean;
}

export interface AcademicPeriodLock {
  id: string;
  schoolName: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  isPublished: boolean;
  isLocked: boolean;
  unlockedByEmergency?: boolean;
  unlockedBy?: string;
  unlockedAt?: string;
  lockedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  isDemo?: boolean;
}

export interface SchoolGradeLevel {
  id: string;
  schoolName: string;
  name: string;
  stage: 'الابتدائية' | 'المتوسطة' | 'الثانوية';
  order: number;
  active: boolean;
}

export interface ClassRoomSection {
  id: string;
  schoolName: string;
  grade: string;
  sectionName: string;
  homeroomTeacher: string;
  capacity: number;
  roomCode: string;
  dailyPeriods: number;
  virtualRoomEnabled: boolean;
  active: boolean;
}

export type SchoolNewsCategory =
  | 'أخبار المدرسة'
  | 'تعاميم إدارية'
  | 'أنشطة وفعاليات'
  | 'جدول اختبارات'
  | 'إنجازات وتكريم';

export interface SchoolNewsPost {
  id: string;
  schoolName: string;
  title: string;
  summary: string;
  body: string;
  category: SchoolNewsCategory;
  imageUrl?: string;
  eventDate?: string;
  publishedAt: string;
  authorName: string;
  pinned: boolean;
  published: boolean;
  isDemo?: boolean;
}

export type DesignFontFamily =
  | 'Cairo'
  | 'Tajawal'
  | 'IBM Plex Sans Arabic'
  | 'Readex Pro';

export type DesignHeroLayout = 'full-image' | 'gradient' | 'split';
export type DesignCardLayout = 'grid' | 'list';
export type DesignBorderRadius = 'sharp' | 'medium' | 'rounded';

export interface CustomContentSection {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaTarget?: string;
  visible: boolean;
}

export type PlatformSectionKey =
  | 'hero'
  | 'announcements'
  | 'platform-features'
  | 'results-lookup'
  | 'honor-roll'
  | 'subscription-plans'
  | 'school-registration'
  | 'faq'
  | 'contact-directory';

export interface PlatformSectionConfig {
  id: string;
  type: PlatformSectionKey | 'custom';
  label: string;
  visible: boolean;
  order: number;
}

export interface PlatformThemeConfig {
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: DesignFontFamily;
  heroStyle: DesignHeroLayout;
  cardLayout: DesignCardLayout;
  borderRadius: DesignBorderRadius;
  sections: PlatformSectionConfig[];
  customSections: CustomContentSection[];
}

export type SchoolSectionKey =
  | 'hero'
  | 'principal-welcome'
  | 'results-lookup'
  | 'honor-roll'
  | 'admissions'
  | 'news-announcements'
  | 'gallery'
  | 'faculty'
  | 'contact';

export interface SchoolSectionConfig {
  id: string;
  type: SchoolSectionKey | 'custom';
  label: string;
  visible: boolean;
  order: number;
}

export interface SchoolGalleryItem {
  id: string;
  title: string;
  imageUrl: string;
}

export interface SchoolFacultyMember {
  id: string;
  name: string;
  role: string;
  subject?: string;
  bio?: string;
  photoUrl?: string;
}

export interface SchoolHomepageConfig {
  schoolName: string;
  logoUrl?: string;
  motto?: string;
  heroTitle: string;
  heroSubtitle: string;
  principalWelcome: string;
  visionStatement: string;
  missionStatement: string;
  contactPhone: string;
  whatsappPhone?: string;
  contactEmail: string;
  locationLabel: string;
  heroImageUrl: string;
  showNewsFeed: boolean;
  showResultsWidget: boolean;
  showAdmissionForm?: boolean;
  showFacultyShowcase?: boolean;
  facultyMembers?: SchoolFacultyMember[];
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  fontFamily: DesignFontFamily;
  heroStyle: DesignHeroLayout;
  cardLayout: DesignCardLayout;
  borderRadius: DesignBorderRadius;
  gallery: SchoolGalleryItem[];
  sections: SchoolSectionConfig[];
  customSections: CustomContentSection[];
}

export type StudentAdmissionStatus = 'new' | 'approved' | 'rejected';

export interface StudentAdmissionApplication {
  id: string;
  referenceCode: string;
  schoolName: string;
  studentName: string;
  gradeLevel: string;
  previousSchool: string;
  guardianPhone: string;
  notes?: string;
  status: StudentAdmissionStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface SchoolSettings {
  schoolName: string;
  principalName: string;
  activeSemester: 'الفصل الدراسي الأول' | 'الفصل الدراسي الثاني';
  semesterStartDate: string;
  semesterEndDate: string;
  dailyPeriodsCount: number;
  periodDurationMinutes: number;
  maxAbsencePercent: number;
  behaviorStartScore: number;
  lockTeacherGradeEntry: boolean;
  allowParentPortal: boolean;
  allowParentExcuseSubmit: boolean;
  allowStudentCertificatePrint: boolean;
  showSchoolHonorRoll: boolean;
  requireGuardianApprovalForTransfer: boolean;
  allowBiometricLogin: boolean;
  biometricAllowedRoles: UserRole[];
  enforceStrongPasswords: boolean;
  allowVirtualClasses: boolean;
  autoRecordVirtualAttendance: boolean;
  jitsiCustomDomain?: string;
  certificateFooterNote: string;
  schoolAnnouncement: string;
  /** Smart attendance mode: QR only for all students, or optional photo match for males + QR only for females. */
  attendanceMode?: AttendanceMode;
  aiChatSettings?: AIChatSettings;
}

export type AttendanceMode = 'qr_only' | 'male_photo_female_qr';

export type DailyDiaryTag =
  | 'متميز ومشارك'
  | 'أنجز الواجب'
  | 'لم يحل الواجب'
  | 'تأخر صباحي'
  | 'ملاحظة سلوكية';

export interface DailyDiaryEntry {
  id: string;
  schoolName: string;
  academicYear: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  classSection: string;
  date: string;
  tags: DailyDiaryTag[];
  note: string;
  meritPoints: number;
  badge?: string;
  recordedBy: string;
  recordedByRole: 'teacher' | 'principal';
  createdAt: string;
}

export type VirtualClassStatus = 'scheduled' | 'live' | 'ended';

export interface VirtualClassSession {
  id: string;
  schoolName: string;
  academicYear: string;
  subjectId: string;
  subjectName: string;
  title: string;
  description?: string;
  grade: string;
  classSection: string;
  teacherId: string;
  teacherName: string;
  roomName: string;
  jitsiServerUrl: string;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  status: VirtualClassStatus;
  allowStudentMicOnEntry: boolean;
  allowStudentCameraOnEntry: boolean;
  joinedSeatNumbers: string[];
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
}

export interface SecurityAuditEntry {
  id: string;
  scope: 'school' | 'platform';
  schoolName?: string;
  actorIdentifier: string;
  actorRole: string;
  action: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export interface AttendanceLogEntry {
  id: string;
  seatNumber: string;
  schoolName: string;
  date: string;
  status: 'حاضر' | 'غائب' | 'متأخر' | 'بعذر مقبول';
  note: string;
  recordedBy: string;
  arrivalTime?: string;
  verificationMethod?: 'qr' | 'male_photo' | 'manual';
}

export interface ParentNotification {
  id: string;
  schoolName: string;
  seatNumber: string;
  studentName: string;
  senderName: string;
  senderRole: 'principal' | 'teacher' | 'control' | 'parent';
  category: 'أكاديمي' | 'حضور' | 'سلوك' | 'إداري' | 'عذر غياب';
  title: string;
  body: string;
  date: string;
  read: boolean;
}

export interface HistoricalTranscript {
  year: string;
  grade: string;
  school: string;
  percentage: number;
  status: 'ناجح' | 'راسب';
  verificationCode: string;
}

export interface RecordedLesson {
  id: string;
  subject: string;
  title: string;
  teacher: string;
  duration: string;
  date: string;
  watched: boolean;
}

export interface AssignmentItem {
  id: string;
  subject: string;
  title: string;
  dueDate: string;
  status: 'مكتمل' | 'قيد التسليم' | 'اختبار قادم';
  score?: string;
  submittedAnswer?: string;
}

export type SocialPlatformKey =
  | 'whatsapp'
  | 'facebook'
  | 'x'
  | 'instagram'
  | 'telegram'
  | 'youtube'
  | 'email'
  | 'phone';

export interface SocialLinkEntry {
  value: string;
  visible: boolean;
}

export type PlatformSocialLinks = Record<SocialPlatformKey, SocialLinkEntry>;

export interface TrustStatItem {
  id: string;
  value: string;
  label: string;
}

export interface ValuePropositionItem {
  id: string;
  icon: string;
  title: string;
  description: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface PlatformSettings {
  platformName: string;
  platformTagline: string;
  logoUrl?: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl?: string;
  contactAddress: string;
  supportEmail: string;
  supportPhone: string;
  activeAcademicYear: string;
  jitsiServerUrl: string;
  allowSelfRegistration: boolean;
  maintenanceMode: boolean;
  showHomeLeaderboard: boolean;
  allowPublicResultLookup: boolean;
  allowCertificatePrinting: boolean;
  announcementBanner: string;
  maxCourseworkPerTerm: number;
  maxExamPerTerm: number;
  termPassThreshold: number;
  honorRollTopCount: number;
  homeLeaderboardLimit: number;
  trustStats?: TrustStatItem[];
  valuePropositions?: ValuePropositionItem[];
  faqs?: FaqItem[];
  socialLinks?: PlatformSocialLinks;
  brochurePdfUrl?: string;
  promoVoiceoverUrl?: string;
  themeConfig: PlatformThemeConfig;
  aiChatSettings?: AIChatSettings;
}

export type AIChatScope = 'platform' | 'school';

export interface AIChatSettings {
  enabled: boolean;
  welcomeMessage: string;
  customKnowledgeBase: string;
}

export interface AIChatLead {
  id: string;
  scope: AIChatScope;
  schoolName?: string;
  schoolSlug?: string;
  googleSub: string;
  name: string;
  email: string;
  picture?: string;
  messageCount: number;
  lastMessage?: string;
  firstSeenAt: string;
  lastActiveAt: string;
}

export type AIChatActionType =
  | 'lookup_results'
  | 'open_admissions'
  | 'register_school'
  | 'whatsapp';

export interface AIChatAction {
  type: AIChatActionType;
  label: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  actions?: AIChatAction[];
}

export interface AIChatVisitorProfile {
  googleSub: string;
  name: string;
  email: string;
  picture?: string;
  idToken: string;
}

export interface PlatformAnnouncement {
  id: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  ctaLabel: string;
  ctaTarget:
    | '#lookup-section'
    | '#subscription-plans'
    | '#school-registration'
    | '#honor-roll-leaderboard';
  imageUrl?: string;
  active: boolean;
  order: number;
  createdAt: string;
  isDemo?: boolean;
}

export type PlanDurationLabel = 'شهري' | 'فصلي' | 'سنوي';

export interface SubscriptionPlanConfig {
  id: string;
  name: string;
  targetAudience?: string;
  badgeText?: string;
  priceSar: number;
  durationLabel: PlanDurationLabel;
  maxStudents: number;
  unlimitedStudents?: boolean;
  features: string[];
  highlighted?: boolean;
  active: boolean;
}

export type PaymentMethodType = 'تحويل بنكي' | 'محفظة إلكترونية' | 'دفع نقدي';

export interface PaymentMethodConfig {
  id: string;
  type: PaymentMethodType;
  title: string;
  accountNumber: string;
  beneficiaryName: string;
  instructions: string;
  active: boolean;
}

export type SchoolJoinRequestStatus = 'pending' | 'approved' | 'rejected';

export interface SchoolJoinRequest {
  id: string;
  schoolName: string;
  subdomain: string;
  principalName: string;
  principalEmail: string;
  phone: string;
  planId: string;
  planName: string;
  planPriceSar: number;
  paymentMethodId: string;
  paymentMethodTitle: string;
  paymentReference: string;
  receiptImageDataUrl?: string;
  status: SchoolJoinRequestStatus;
  rejectionReason?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export type PrincipalPasswordResetRequestStatus =
  | 'pending'
  | 'issued'
  | 'completed'
  | 'dismissed';

export interface PrincipalPasswordResetRequest {
  id: string;
  schoolName: string;
  principalUserId: string;
  principalName: string;
  principalIdentifier: string;
  note?: string;
  status: PrincipalPasswordResetRequestStatus;
  requestedAt: string;
  issuedAt?: string;
  issuedBy?: string;
  completedAt?: string;
}

export interface TuitionInstallmentTemplate {
  id: string;
  title: string;
  amountSar: number;
  dueDate: string;
}

export interface GradeFeeStructure {
  id: string;
  schoolName: string;
  academicYear: string;
  grade: string;
  totalTuitionSar: number;
  installments: TuitionInstallmentTemplate[];
  notes?: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface SchoolPaymentMethodConfig {
  id: string;
  schoolName: string;
  type: PaymentMethodType;
  title: string;
  accountNumber: string;
  beneficiaryName: string;
  instructions: string;
  active: boolean;
}

export type FeePaymentStatus = 'confirmed' | 'pending_review' | 'rejected';

export interface StudentFeePayment {
  id: string;
  schoolName: string;
  academicYear: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  installmentId?: string;
  installmentTitle?: string;
  amountSar: number;
  paymentMethodTitle: string;
  paymentReference: string;
  receiptNote?: string;
  paidAt: string;
  paidTime?: string;
  voucherNumber?: string;
  balanceAfterSar?: number;
  guardianPhone?: string;
  status: FeePaymentStatus;
  submittedByRole: 'principal' | 'parent' | 'student';
  recordedBy: string;
  isDemo?: boolean;
}

export interface StudentInstallmentProgress extends TuitionInstallmentTemplate {
  paidTowardsSar: number;
  status: 'مدفوع' | 'مدفوع جزئياً' | 'مستحق';
}

export interface StudentFinanceSummary {
  seatNumber: string;
  studentName: string;
  grade: string;
  academicYear: string;
  totalFeeSar: number;
  paidSar: number;
  pendingReviewSar: number;
  remainingSar: number;
  installments: StudentInstallmentProgress[];
  payments: StudentFeePayment[];
}

export type TimetableWeekday =
  | 'sat'
  | 'sun'
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu';

export interface TimetableEntry {
  id: string;
  schoolName: string;
  grade: string;
  classSection: string;
  weekday: TimetableWeekday;
  periodNumber: number; // 1..8
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectId: string;
  subjectName: string;
  teacherId?: string;
  teacherName: string;
  roomLabel?: string;
  virtualClassId?: string;
  updatedAt: string;
}

export type HomeworkKind = 'homework' | 'quiz';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  points: number;
}

export interface HomeworkItem {
  id: string;
  schoolName: string;
  academicYear: string;
  semester: AcademicSemester;
  grade: string;
  classSection: string; // '' means all sections of grade
  subjectId: string;
  subjectName: string;
  kind: HomeworkKind;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  maxScore: number; // usually 5 for continuous assessment sync or 10/20
  assessmentMonth: 1 | 2 | 3; // which month or homework component to sync into
  questions?: QuizQuestion[];
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface HomeworkSubmission {
  id: string;
  homeworkId: string;
  schoolName: string;
  seatNumber: string;
  studentName: string;
  grade: string;
  classSection: string;
  answerText?: string;
  quizAnswers?: number[];
  score: number;
  maxScore: number;
  graded: boolean;
  gradedBy?: string;
  feedback?: string;
  syncedToAssessment: boolean;
  syncedScoreValue?: number;
  submittedAt: string;
  gradedAt?: string;
}
