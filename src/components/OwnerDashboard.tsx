import React, { useEffect, useMemo, useState } from 'react';
import { apiFetch, ApiError } from '../api/client';
import type {
  CustomContentSection,
  DemoDataCounts,
  DesignBorderRadius,
  DesignCardLayout,
  DesignFontFamily,
  DesignHeroLayout,
  FaqItem,
  ManagedUser,
  PaymentMethodConfig,
  PaymentMethodType,
  PlanDurationLabel,
  PlatformAnnouncement,
  PlatformSettings,
  PlatformSocialLinks,
  PlatformThemeConfig,
  PrincipalPasswordResetRequest,
  School,
  SchoolJoinRequest,
  SecurityAuditEntry,
  SocialPlatformKey,
  SubscriptionPlan,
  SubscriptionPlanConfig,
  TrustStatItem,
  ValuePropositionItem,
} from '../types';
import {
  INITIAL_FAQS,
  INITIAL_TRUST_STATS,
  INITIAL_VALUE_PROPOSITIONS,
} from '../data/platformData';
import {
  ALLOWED_FONT_FAMILIES,
  DEFAULT_PLATFORM_SOCIAL_LINKS,
  DEFAULT_PLATFORM_THEME,
  getButtonRadiusClass,
  getContrastForeground,
  getFontCssValue,
  getRadiusClass,
  SOCIAL_CHANNEL_META,
  SOCIAL_PLATFORM_ORDER,
} from '../utils/themeDesign';
import { BrandLogo } from './BrandLogo';
import { DashboardShell, type DashboardNavCategory, type DashboardQuickAction } from './DashboardShell';
import { CloudPersistenceCard } from './CloudPersistenceCard';
import { DriveBackupController } from './DriveBackupController';
import { AIChatSettingsPanel } from './AIChatSettingsPanel';
import { emitSaveFeedback } from '../utils/feedbackBus';
import { useLocale } from '../contexts/LocaleContext';
import { CURRENCY_META, CURRENCY_ORDER, type CurrencyCode } from '../utils/localization';

interface OwnerDashboardProps {
  token: string;
  onAuthError: (status: number, message: string) => void;
  onLogout: () => void;
  onOpenSchoolSite?: (slug: string) => void;
}

interface OwnerDashboardData {
  schools: School[];
  platformSettings: PlatformSettings;
  announcements?: PlatformAnnouncement[];
  subscriptionPlans?: SubscriptionPlanConfig[];
  paymentMethods?: PaymentMethodConfig[];
  schoolJoinRequests?: SchoolJoinRequest[];
  ownerUsers: ManagedUser[];
  securityAuditLogs: SecurityAuditEntry[];
  passwordResetRequests: PrincipalPasswordResetRequest[];
  academicYears: string[];
  saasSummary: {
    totalSchoolsCount: number;
    activeSchoolsCount: number;
    suspendedSchoolsCount: number;
    totalContractedSeats: number;
    monthlyRevenueSar: number;
  };
  demoDataCounts?: DemoDataCounts;
}

type OwnerNav =
  | 'overview'
  | 'schools'
  | 'join-requests'
  | 'landing'
  | 'billing'
  | 'domains'
  | 'reset-requests'
  | 'access'
  | 'settings';

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  token,
  onAuthError,
  onLogout,
  onOpenSchoolSite,
}) => {
  const { formatMoney, currencySymbol, localizeDuration, isEn, currency, setCurrency, lang } =
    useLocale();
  const [data, setData] = useState<OwnerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<OwnerNav>('overview');
  const [noticeText, setNoticeText] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [voiceoverUploading, setVoiceoverUploading] = useState<boolean>(false);
  const [purgeDemoModalOpen, setPurgeDemoModalOpen] = useState(false);
  const [demoActionBusy, setDemoActionBusy] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [managedSchool, setManagedSchool] = useState<School | null>(null);
  const [schoolSearch, setSchoolSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Add school + ONE-TIME Principal provisioning form state
  const [newName, setNewName] = useState('');
  const [newSubdomain, setNewSubdomain] = useState('');
  const [newPlan, setNewPlan] = useState<SubscriptionPlan>('المتقدمة');
  const [newCount, setNewCount] = useState('650');
  const [principalName, setPrincipalName] = useState('');
  const [principalIdentifier, setPrincipalIdentifier] = useState('');
  const [principalPassword, setPrincipalPassword] = useState('');

  // Comprehensive settings draft
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings | null>(null);

  // Co-owner admin accounts management (strictly owner role only)
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({});
  const [createOwnerModalOpen, setCreateOwnerModalOpen] = useState(false);
  const [newOwnerForm, setNewOwnerForm] = useState({
    name: '',
    identifier: '',
    title: 'مشرف المنصة السحابية',
    password: '',
  });

  // Principal password reset notifications & temporary password issuance
  const [activeResetRequest, setActiveResetRequest] =
    useState<PrincipalPasswordResetRequest | null>(null);
  const [tempPasswordInput, setTempPasswordInput] = useState('');
  const [resetActionBusy, setResetActionBusy] = useState(false);
  const [issuedTempResult, setIssuedTempResult] = useState<{
    schoolName: string;
    principalName: string;
    principalIdentifier: string;
    temporaryPassword: string;
  } | null>(null);
  const [copiedTemp, setCopiedTemp] = useState(false);

  // School Join Requests review state
  const [joinFilter, setJoinFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [previewReceiptReq, setPreviewReceiptReq] = useState<SchoolJoinRequest | null>(null);
  const [rejectModalReq, setRejectModalReq] = useState<SchoolJoinRequest | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [joinBusyId, setJoinBusyId] = useState<string>('');

  // Hero Announcements CRUD state
  const [annForm, setAnnForm] = useState<{
    id: string;
    title: string;
    subtitle: string;
    badgeText: string;
    ctaLabel: string;
    ctaTarget: PlatformAnnouncement['ctaTarget'];
    imageUrl: string;
    order: number;
    active: boolean;
  }>({
    id: '',
    title: '',
    subtitle: '',
    badgeText: 'عرض خاص',
    ctaLabel: 'اشترك الآن',
    ctaTarget: '#subscription-plans',
    imageUrl: '/src/assets/images/school_campus_hero_1796497465407.jpg',
    order: 1,
    active: true,
  });

  // Subscription Plans CRUD state
  const [planForm, setPlanForm] = useState<{
    id: string;
    name: string;
    targetAudience: string;
    badgeText: string;
    priceSar: string;
    durationLabel: PlanDurationLabel;
    maxStudents: string;
    unlimitedStudents: boolean;
    featuresText: string;
    highlighted: boolean;
    active: boolean;
  }>({
    id: '',
    name: '',
    targetAudience: '',
    badgeText: '',
    priceSar: '2000',
    durationLabel: 'شهري',
    maxStudents: '800',
    unlimitedStudents: false,
    featuresText: '',
    highlighted: false,
    active: true,
  });

  // Payment Methods CRUD state
  const [pmForm, setPmForm] = useState<{
    id: string;
    type: PaymentMethodType;
    title: string;
    accountNumber: string;
    beneficiaryName: string;
    instructions: string;
    active: boolean;
  }>({
    id: '',
    type: 'تحويل بنكي',
    title: '',
    accountNumber: '',
    beneficiaryName: '',
    instructions: '',
    active: true,
  });

  // Custom Content Section form state for Platform Theme Customizer
  const [customSecForm, setCustomSecForm] = useState<{
    id: string;
    title: string;
    body: string;
    imageUrl: string;
    ctaLabel: string;
    ctaTarget: string;
  }>({
    id: '',
    title: '',
    body: '',
    imageUrl: '',
    ctaLabel: '',
    ctaTarget: '#school-registration',
  });

  useEffect(() => {
    let active = true;
    const loadDashboard = (initialLoad: boolean) => {
      apiFetch<OwnerDashboardData>('/api/owner/dashboard', {}, token)
        .then((res) => {
          if (!active) return;
          setData(res);
          if (initialLoad) {
            setSettingsDraft({
              ...res.platformSettings,
              heroImageUrl:
                res.platformSettings.heroImageUrl ||
                '/src/assets/images/saas_smart_school_hero_1797538332611.jpg',
              trustStats: res.platformSettings.trustStats?.length
                ? res.platformSettings.trustStats
                : INITIAL_TRUST_STATS,
              valuePropositions: res.platformSettings.valuePropositions?.length
                ? res.platformSettings.valuePropositions
                : INITIAL_VALUE_PROPOSITIONS,
              faqs: res.platformSettings.faqs?.length
                ? res.platformSettings.faqs
                : INITIAL_FAQS,
            });
          }
        })
        .catch((err) => {
          if (active && err instanceof ApiError) onAuthError(err.status, err.message);
        })
        .finally(() => {
          if (active && initialLoad) setLoading(false);
        });
    };

    loadDashboard(true);
    const intervalId = window.setInterval(() => {
      loadDashboard(false);
    }, 15000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token, onAuthError]);

  const schools = useMemo(() => data?.schools ?? [], [data]);
  const announcements = useMemo(() => data?.announcements ?? [], [data]);
  const subscriptionPlans = useMemo(() => data?.subscriptionPlans ?? [], [data]);
  const paymentMethods = useMemo(() => data?.paymentMethods ?? [], [data]);
  const schoolJoinRequests = useMemo(() => data?.schoolJoinRequests ?? [], [data]);
  const pendingJoinRequestsCount = useMemo(
    () => schoolJoinRequests.filter((r) => r.status === 'pending').length,
    [schoolJoinRequests]
  );
  const filteredJoinRequests = useMemo(
    () =>
      joinFilter === 'all'
        ? schoolJoinRequests
        : schoolJoinRequests.filter((r) => r.status === joinFilter),
    [schoolJoinRequests, joinFilter]
  );
  const ownerUsers = useMemo(() => data?.ownerUsers ?? [], [data]);
  const securityAuditLogs = useMemo(() => data?.securityAuditLogs ?? [], [data]);
  const passwordResetRequests = useMemo(() => data?.passwordResetRequests ?? [], [data]);
  const pendingResetRequestsCount = useMemo(
    () => passwordResetRequests.filter((r) => r.status === 'pending').length,
    [passwordResetRequests]
  );

  const filteredSchools = useMemo(() => {
    return schools.filter((s) => {
      const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
      const q = schoolSearch.trim();
      const matchesSearch = !q || s.name.includes(q) || s.subdomain.includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [schools, statusFilter, schoolSearch]);

  if (loading || !data || !settingsDraft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface font-body text-body-lg text-light-on-surface-variant">
        جاري التحقق من صلاحية مالك المنصة وتحميل مركز التحكم السحابي...
      </div>
    );
  }

  const getIconContainerClass = (variant: School['iconVariant']) => {
    switch (variant) {
      case 'primary':
        return 'bg-light-primary text-light-on-primary';
      case 'secondary':
        return 'bg-light-secondary text-light-on-secondary';
      case 'primary-container':
        return 'bg-light-primary-container text-light-on-primary-container';
      case 'secondary-container':
        return 'bg-light-secondary-container text-light-on-secondary-container';
      default:
        return 'bg-light-surface-container text-light-on-surface-variant';
    }
  };

  const getPlanTextClass = (plan: SubscriptionPlan) => {
    if (plan === 'المؤسسية') return 'text-light-primary';
    if (plan === 'المتقدمة') return 'text-light-secondary';
    return 'text-light-on-surface-variant';
  };

  const handleToggleStatus = async (school: School) => {
    const isCurrentlyActive = school.status === 'active';
    setErrorBanner('');
    try {
      const res = await apiFetch<{ schools: School[] }>(
        `/api/owner/schools/${school.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'toggle-status' }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schools: res.schools } : prev));
      setNoticeText(
        isCurrentlyActive
          ? `تم تعليق اشتراك ${school.name} مؤقتاً.`
          : `تم تفعيل اشتراك ${school.name} بنجاح.`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const handleUpdatePlan = async (school: School, plan: SubscriptionPlan) => {
    setErrorBanner('');
    try {
      const res = await apiFetch<{ schools: School[] }>(
        `/api/owner/schools/${school.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'update-plan', plan }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schools: res.schools } : prev));
      setNoticeText(`تم تحديث باقة ${school.name} إلى الباقة ${plan}.`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (
      !newName.trim() ||
      !newSubdomain.trim() ||
      !principalName.trim() ||
      !principalIdentifier.trim() ||
      principalPassword.trim().length < 6
    ) {
      const msg =
        'يرجى إدخال اسم المدرسة والنطاق الفرعي مع بيانات مدير المدرسة المبدئية (الاسم والمعرف وكلمة مرور 6 أحرف+).';
      setErrorBanner(msg);
      emitSaveFeedback('error', msg);
      return;
    }

    const cleanSub = newSubdomain.includes('.')
      ? newSubdomain.trim().toLowerCase()
      : `${newSubdomain.trim().toLowerCase()}.najah-edu.sa`;

    try {
      const res = await apiFetch<{
        school: School;
        schools: School[];
        provisionedPrincipal: { identifier: string; schoolName: string; mustChangePassword: boolean };
      }>(
        '/api/owner/schools',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newName.trim(),
            subdomain: cleanSub,
            plan: newPlan,
            studentCount: Math.max(50, Number(newCount) || 500),
            principalName: principalName.trim(),
            principalIdentifier: principalIdentifier.trim(),
            principalPassword: principalPassword.trim(),
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, schools: res.schools } : prev));
      setNoticeText(
        `تم تأسيس "${res.school.name}" (${cleanSub}) وإنشاء حساب مديرها لمرة واحدة (${res.provisionedPrincipal.identifier}). سيُجبر المدير على تغيير كلمة المرور عند أول تسجيل دخول.`
      );
      setNewName('');
      setNewSubdomain('');
      setNewCount('650');
      setPrincipalName('');
      setPrincipalIdentifier('');
      setPrincipalPassword('');
      setAddModalOpen(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const applySettingsUpdate = async (nextSettings: PlatformSettings, msg: string) => {
    setErrorBanner('');
    try {
      const res = await apiFetch<{ platformSettings: PlatformSettings }>(
        '/api/owner/settings',
        {
          method: 'PUT',
          body: JSON.stringify(nextSettings),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, platformSettings: res.platformSettings } : prev));
      setSettingsDraft(res.platformSettings);
      setNoticeText(msg);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    await applySettingsUpdate(
      settingsDraft,
      'تم حفظ إعدادات المنصة السحابية وتطبيقها على مستوى النظام.'
    );
  };

  const handleQuickToggle = async (
    key:
      | 'maintenanceMode'
      | 'allowPublicResultLookup'
      | 'showHomeLeaderboard'
      | 'allowCertificatePrinting'
      | 'allowSelfRegistration',
    label: string
  ) => {
    const updated: PlatformSettings = {
      ...data.platformSettings,
      [key]: !data.platformSettings[key],
    };
    await applySettingsUpdate(
      updated,
      `تم ${updated[key] ? 'تفعيل' : 'تعطيل'} (${label}) بنجاح.`
    );
  };

  const handleResetDemoData = async () => {
    try {
      const res = await apiFetch<{
        schools: School[];
        platformSettings: PlatformSettings;
        demoDataCounts?: DemoDataCounts;
      }>('/api/owner/reset', { method: 'POST' }, token);
      setData((prev) =>
        prev
          ? {
              ...prev,
              schools: res.schools,
              platformSettings: res.platformSettings,
              demoDataCounts: res.demoDataCounts ?? prev.demoDataCounts,
            }
          : prev
      );
      setSettingsDraft(res.platformSettings);
      setNoticeText('تمت استعادة الإعدادات الافتراضية للمنصة السحابية بنجاح.');
    } catch (err) {
      if (err instanceof ApiError) onAuthError(err.status, err.message);
    }
  };

  const handlePurgeDemoData = async () => {
    setDemoActionBusy(true);
    setErrorBanner('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        purged: DemoDataCounts;
        demoDataCounts: DemoDataCounts;
      }>('/api/owner/demo-data/purge', { method: 'POST' }, token);
      setPurgeDemoModalOpen(false);
      await refreshOwnerDashboard();
      const msg = `تم حذف ${res.purged.total} سجل وهمي وتهيئة المنصة للإطلاق الفعلي مع الحفاظ على حساب المالك والبيانات الحقيقية.`;
      setNoticeText(msg);
      emitSaveFeedback('success', msg);
    } catch (err) {
      if (err instanceof ApiError) {
        onAuthError(err.status, err.message);
        setErrorBanner(err.message);
      } else {
        setErrorBanner('تعذر حذف البيانات التجريبية.');
      }
    } finally {
      setDemoActionBusy(false);
    }
  };

  const handleRestoreDemoData = async () => {
    setDemoActionBusy(true);
    setErrorBanner('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        restoredCount: number;
        demoDataCounts: DemoDataCounts;
      }>('/api/owner/demo-data/restore', { method: 'POST' }, token);
      await refreshOwnerDashboard();
      const msg = `تمت إعادة توليد البيانات التجريبية اليمنية بنجاح (${res.restoredCount} سجل مضاف دون المساس بالبيانات الفعلية).`;
      setNoticeText(msg);
      emitSaveFeedback('success', msg);
    } catch (err) {
      if (err instanceof ApiError) {
        onAuthError(err.status, err.message);
        setErrorBanner(err.message);
      } else {
        setErrorBanner('تعذر إعادة توليد البيانات التجريبية.');
      }
    } finally {
      setDemoActionBusy(false);
    }
  };

  const handleCreateOwnerAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      const res = await apiFetch<{ user: ManagedUser; ownerUsers: ManagedUser[] }>(
        '/api/owner/users',
        {
          method: 'POST',
          body: JSON.stringify({
            role: 'owner',
            name: newOwnerForm.name,
            identifier: newOwnerForm.identifier,
            title: newOwnerForm.title,
            password: newOwnerForm.password,
          }),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, ownerUsers: res.ownerUsers } : prev));
      setCreateOwnerModalOpen(false);
      setNewOwnerForm({ name: '', identifier: '', title: 'مشرف المنصة السحابية', password: '' });
      setNoticeText(`تم إنشاء حساب مشرف المنصة (${res.user.name}) بنجاح.`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const handleUpdateOwnerUser = async (userId: string, body: Record<string, unknown>, msg: string) => {
    setErrorBanner('');
    try {
      const res = await apiFetch<{ user: ManagedUser; ownerUsers: ManagedUser[] }>(
        `/api/owner/users/${userId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(body),
        },
        token
      );
      setData((prev) => (prev ? { ...prev, ownerUsers: res.ownerUsers } : prev));
      setPasswordDrafts((prev) => ({ ...prev, [userId]: '' }));
      setNoticeText(msg);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const refreshOwnerDashboard = async () => {
    setErrorBanner('');
    try {
      const res = await apiFetch<OwnerDashboardData>('/api/owner/dashboard', {}, token);
      setData(res);
      setSettingsDraft(res.platformSettings);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    }
  };

  const handleIssueTempPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeResetRequest) return;
    const trimmedTemp = tempPasswordInput.trim();
    if (trimmedTemp && trimmedTemp.length < 6) {
      const msg = 'كلمة المرور المؤقتة يجب ألا تقل عن 6 أحرف، أو اتركها فارغة للتوليد التلقائي.';
      setErrorBanner(msg);
      emitSaveFeedback('error', msg);
      return;
    }

    setErrorBanner('');
    setResetActionBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        temporaryPassword: string;
        request: PrincipalPasswordResetRequest;
        passwordResetRequests: PrincipalPasswordResetRequest[];
      }>(
        `/api/owner/password-reset-requests/${activeResetRequest.id}/issue-temporary`,
        {
          method: 'POST',
          body: JSON.stringify({
            temporaryPassword: trimmedTemp || undefined,
          }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, passwordResetRequests: res.passwordResetRequests } : prev
      );
      setIssuedTempResult({
        schoolName: activeResetRequest.schoolName,
        principalName: activeResetRequest.principalName,
        principalIdentifier: activeResetRequest.principalIdentifier,
        temporaryPassword: res.temporaryPassword,
      });
      setCopiedTemp(false);
      setNoticeText(
        `تم إصدار كلمة مرور مؤقتة لمدير "${activeResetRequest.schoolName}". سيُطلب منه تعيين كلمة مرور جديدة عند الدخول بها.`
      );
      setActiveResetRequest(null);
      setTempPasswordInput('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    } finally {
      setResetActionBusy(false);
    }
  };

  const handleDismissResetRequest = async (reqItem: PrincipalPasswordResetRequest) => {
    setErrorBanner('');
    setResetActionBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        passwordResetRequests: PrincipalPasswordResetRequest[];
      }>(
        `/api/owner/password-reset-requests/${reqItem.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ action: 'dismiss' }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, passwordResetRequests: res.passwordResetRequests } : prev
      );
      setNoticeText(`تم إغلاق طلب استعادة كلمة المرور لمدرسة "${reqItem.schoolName}".`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    } finally {
      setResetActionBusy(false);
    }
  };

  // School Join Request Approval / Rejection
  const handleApproveJoinRequest = async (reqItem: SchoolJoinRequest) => {
    setErrorBanner('');
    setJoinBusyId(reqItem.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        school: School;
        schools: School[];
        schoolJoinRequests: SchoolJoinRequest[];
      }>(`/api/owner/school-requests/${reqItem.id}/approve`, { method: 'POST' }, token);
      setData((prev) =>
        prev
          ? {
              ...prev,
              schools: res.schools,
              schoolJoinRequests: res.schoolJoinRequests,
            }
          : prev
      );
      setNoticeText(
        `تمت الموافقة وتفعيل مدرسة "${reqItem.schoolName}" وحساب مديرها (${reqItem.principalEmail}) بنجاح.`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    } finally {
      setJoinBusyId('');
    }
  };

  const handleRejectJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalReq) return;
    setErrorBanner('');
    setJoinBusyId(rejectModalReq.id);
    try {
      const res = await apiFetch<{
        ok: boolean;
        schoolJoinRequests: SchoolJoinRequest[];
      }>(
        `/api/owner/school-requests/${rejectModalReq.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ rejectionReason: rejectReasonInput.trim() }),
        },
        token
      );
      setData((prev) =>
        prev ? { ...prev, schoolJoinRequests: res.schoolJoinRequests } : prev
      );
      setNoticeText(`تم رفض طلب تسجيل "${rejectModalReq.schoolName}".`);
      setRejectModalReq(null);
      setRejectReasonInput('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) onAuthError(err.status, err.message);
        else setErrorBanner(err.message);
      }
    } finally {
      setJoinBusyId('');
    }
  };

  // Logo upload helper (PNG/JPG/WEBP <= 1.5MB)
  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settingsDraft) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorBanner('صيغة الشعار غير مدعومة. اختر PNG أو JPG أو WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 1_500_000) {
      setErrorBanner('حجم صورة الشعار يجب ألا يتجاوز 1.5 ميجابايت.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsDraft({ ...settingsDraft, logoUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  // Hero cover image upload helper (PNG/JPG/WEBP <= 2MB)
  const handleHeroImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settingsDraft) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorBanner('صيغة صورة الغلاف غير مدعومة. اختر PNG أو JPG أو WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 2_000_000) {
      setErrorBanner('حجم صورة الغلاف يجب ألا يتجاوز 2 ميجابايت.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsDraft({ ...settingsDraft, heroImageUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  // Announcement image upload helper
  const handleAnnImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorBanner('صيغة صورة الإعلان غير مدعومة. اختر PNG أو JPG أو WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 2_000_000) {
      setErrorBanner('حجم صورة الإعلان يجب ألا يتجاوز 2 ميجابايت.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAnnForm((prev) => ({ ...prev, imageUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  // Hero Announcements CRUD handlers
  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (!annForm.title.trim() || !annForm.subtitle.trim()) {
      setErrorBanner('عنوان الإعلان ووصفه مطلوبان.');
      return;
    }
    try {
      const payload = {
        title: annForm.title.trim(),
        subtitle: annForm.subtitle.trim(),
        badgeText: annForm.badgeText.trim(),
        ctaLabel: annForm.ctaLabel.trim() || 'اكتشف المزيد',
        ctaTarget: annForm.ctaTarget,
        imageUrl: annForm.imageUrl,
        order: Number(annForm.order) || 1,
        active: annForm.active,
      };
      const res = annForm.id
        ? await apiFetch<{ announcements: PlatformAnnouncement[] }>(
            `/api/owner/announcements/${annForm.id}`,
            { method: 'PATCH', body: JSON.stringify(payload) },
            token
          )
        : await apiFetch<{ announcements: PlatformAnnouncement[] }>(
            '/api/owner/announcements',
            { method: 'POST', body: JSON.stringify(payload) },
            token
          );
      setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
      setNoticeText(annForm.id ? 'تم تحديث الإعلان في الواجهة الرئيسية.' : 'تمت إضافة الإعلان للواجهة الرئيسية.');
      setAnnForm({
        id: '',
        title: '',
        subtitle: '',
        badgeText: 'عرض خاص',
        ctaLabel: 'اشترك الآن',
        ctaTarget: '#subscription-plans',
        imageUrl: '/src/assets/images/school_campus_hero_1796497465407.jpg',
        order: (res.announcements?.length || 0) + 1,
        active: true,
      });
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleToggleAnnouncement = async (item: PlatformAnnouncement) => {
    try {
      const res = await apiFetch<{ announcements: PlatformAnnouncement[] }>(
        `/api/owner/announcements/${item.id}`,
        { method: 'PATCH', body: JSON.stringify({ active: !item.active }) },
        token
      );
      setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const res = await apiFetch<{ announcements: PlatformAnnouncement[] }>(
        `/api/owner/announcements/${id}`,
        { method: 'DELETE' },
        token
      );
      setData((prev) => (prev ? { ...prev, announcements: res.announcements } : prev));
      setNoticeText('تم حذف الإعلان.');
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  // Subscription Plans CRUD handlers
  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (!planForm.name.trim()) {
      setErrorBanner('يرجى إدخال اسم الباقة.');
      return;
    }
    const features = planForm.featuresText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const payload = {
      name: planForm.name.trim(),
      targetAudience: planForm.targetAudience.trim(),
      badgeText: planForm.badgeText.trim(),
      priceSar: Math.max(0, Number(planForm.priceSar) || 0),
      durationLabel: planForm.durationLabel,
      maxStudents: planForm.unlimitedStudents
        ? 100000
        : Math.max(10, Number(planForm.maxStudents) || 100),
      unlimitedStudents: planForm.unlimitedStudents,
      features,
      highlighted: planForm.highlighted,
      active: planForm.active,
    };
    try {
      const res = planForm.id
        ? await apiFetch<{ subscriptionPlans: SubscriptionPlanConfig[] }>(
            `/api/owner/plans/${planForm.id}`,
            { method: 'PATCH', body: JSON.stringify(payload) },
            token
          )
        : await apiFetch<{ subscriptionPlans: SubscriptionPlanConfig[] }>(
            '/api/owner/plans',
            { method: 'POST', body: JSON.stringify(payload) },
            token
          );
      setData((prev) => (prev ? { ...prev, subscriptionPlans: res.subscriptionPlans } : prev));
      setNoticeText(planForm.id ? 'تم تحديث بيانات الباقة.' : 'تمت إضافة باقة الاشتراك الجديدة.');
      setPlanForm({
        id: '',
        name: '',
        targetAudience: '',
        badgeText: '',
        priceSar: '2000',
        durationLabel: 'شهري',
        maxStudents: '800',
        unlimitedStudents: false,
        featuresText: '',
        highlighted: false,
        active: true,
      });
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleTogglePlanActive = async (plan: SubscriptionPlanConfig) => {
    try {
      const res = await apiFetch<{ subscriptionPlans: SubscriptionPlanConfig[] }>(
        `/api/owner/plans/${plan.id}`,
        { method: 'PATCH', body: JSON.stringify({ active: !plan.active }) },
        token
      );
      setData((prev) => (prev ? { ...prev, subscriptionPlans: res.subscriptionPlans } : prev));
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      const res = await apiFetch<{ subscriptionPlans: SubscriptionPlanConfig[] }>(
        `/api/owner/plans/${id}`,
        { method: 'DELETE' },
        token
      );
      setData((prev) => (prev ? { ...prev, subscriptionPlans: res.subscriptionPlans } : prev));
      setNoticeText('تم حذف الباقة.');
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  // Payment Methods CRUD handlers
  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    if (!pmForm.title.trim() || !pmForm.accountNumber.trim()) {
      setErrorBanner('يرجى إدخال اسم طريقة الدفع ورقم الحساب / المرجع.');
      return;
    }
    const payload = {
      type: pmForm.type,
      title: pmForm.title.trim(),
      accountNumber: pmForm.accountNumber.trim(),
      beneficiaryName: pmForm.beneficiaryName.trim(),
      instructions: pmForm.instructions.trim(),
      active: pmForm.active,
    };
    try {
      const res = pmForm.id
        ? await apiFetch<{ paymentMethods: PaymentMethodConfig[] }>(
            `/api/owner/payment-methods/${pmForm.id}`,
            { method: 'PATCH', body: JSON.stringify(payload) },
            token
          )
        : await apiFetch<{ paymentMethods: PaymentMethodConfig[] }>(
            '/api/owner/payment-methods',
            { method: 'POST', body: JSON.stringify(payload) },
            token
          );
      setData((prev) => (prev ? { ...prev, paymentMethods: res.paymentMethods } : prev));
      setNoticeText(pmForm.id ? 'تم تحديث طريقة الدفع.' : 'تمت إضافة طريقة الدفع بنجاح.');
      setPmForm({
        id: '',
        type: 'تحويل بنكي',
        title: '',
        accountNumber: '',
        beneficiaryName: '',
        instructions: '',
        active: true,
      });
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleTogglePaymentMethod = async (pm: PaymentMethodConfig) => {
    try {
      const res = await apiFetch<{ paymentMethods: PaymentMethodConfig[] }>(
        `/api/owner/payment-methods/${pm.id}`,
        { method: 'PATCH', body: JSON.stringify({ active: !pm.active }) },
        token
      );
      setData((prev) => (prev ? { ...prev, paymentMethods: res.paymentMethods } : prev));
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const handleDeletePaymentMethod = async (id: string) => {
    try {
      const res = await apiFetch<{ paymentMethods: PaymentMethodConfig[] }>(
        `/api/owner/payment-methods/${id}`,
        { method: 'DELETE' },
        token
      );
      setData((prev) => (prev ? { ...prev, paymentMethods: res.paymentMethods } : prev));
      setNoticeText('تم حذف طريقة الدفع.');
    } catch (err) {
      if (err instanceof ApiError) setErrorBanner(err.message);
    }
  };

  const ownerCategories: DashboardNavCategory[] = [
    {
      id: 'owner-overview',
      title: 'الرئيسية والإحصائيات',
      titleEn: 'Overview & KPIs',
      items: [
        {
          id: 'overview',
          label: 'لوحة المؤشرات العامة',
          labelEn: 'Overview',
          icon: 'space_dashboard',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'owner-schools',
      title: 'إدارة المدارس والطلبات',
      titleEn: 'Schools & Onboarding',
      items: [
        {
          id: 'join-requests',
          label: 'طلبات تسجيل المدارس',
          labelEn: 'Join Requests',
          icon: 'domain_add',
          badge: pendingJoinRequestsCount,
          mobilePrimary: true,
        },
        {
          id: 'schools',
          label: 'دليل المدارس والاشتراكات',
          labelEn: 'Schools Directory',
          icon: 'domain',
          mobilePrimary: true,
        },
        {
          id: 'domains',
          label: 'النطاقات الفرعية',
          labelEn: 'Subdomains',
          icon: 'dns',
        },
      ],
    },
    {
      id: 'owner-billing',
      title: 'الباقات والمدفوعات',
      titleEn: 'Plans & Billing',
      items: [
        {
          id: 'billing',
          label: 'الباقات وطرق الدفع اليمنية',
          labelEn: 'Plans & Payments',
          icon: 'payments',
          mobilePrimary: true,
        },
      ],
    },
    {
      id: 'owner-marketing',
      title: 'تخصيص الواجهة والتسويق',
      titleEn: 'Landing Page & Media',
      items: [
        {
          id: 'landing',
          label: 'الصفحة الرئيسية والفيديو والكتيب',
          labelEn: 'Landing & Media',
          icon: 'web',
        },
      ],
    },
    {
      id: 'owner-system',
      title: 'النظام والنسخ الاحتياطي',
      titleEn: 'System & Backups',
      items: [
        {
          id: 'settings',
          label: 'إعدادات النظام والتقييم',
          labelEn: 'System Settings',
          icon: 'tune',
        },
        {
          id: 'reset-requests',
          label: 'استعادة حسابات المدراء',
          labelEn: 'Password Resets',
          icon: 'notifications_active',
          badge: pendingResetRequestsCount,
        },
        {
          id: 'access',
          label: 'مشرفو المنصة والتدقيق',
          labelEn: 'Access & Audit',
          icon: 'security',
        },
      ],
    },
  ];

  const ownerQuickActions: DashboardQuickAction[] = [
    {
      id: 'qa-add-school',
      label: 'إضافة مدرسة جديدة وتعيين مديرها',
      labelEn: 'Add New School',
      icon: 'add_business',
      variant: 'primary',
      onClick: () => {
        setErrorBanner('');
        setAddModalOpen(true);
      },
    },
    {
      id: 'qa-join-requests',
      label: 'مراجعة طلبات التسجيل',
      labelEn: 'Review Join Requests',
      icon: 'domain_add',
      onClick: () => {
        void refreshOwnerDashboard();
        setActiveNav('join-requests');
      },
    },
    {
      id: 'qa-landing',
      label: 'تعديل الصفحة الرئيسية والكتيب',
      labelEn: 'Customize Landing Page',
      icon: 'web',
      onClick: () => {
        setSettingsDraft(data.platformSettings);
        setActiveNav('landing');
      },
    },
    {
      id: 'qa-settings',
      label: 'النظام والبيانات التجريبية',
      labelEn: 'System & Demo Data',
      icon: 'tune',
      onClick: () => {
        setSettingsDraft(data.platformSettings);
        setActiveNav('settings');
      },
    },
  ];

  const ownerNotifications = [
    ...(pendingJoinRequestsCount > 0
      ? [
          {
            id: 'notif-joins',
            title: `طلبات تسجيل مدارس قيد المراجعة (${pendingJoinRequestsCount})`,
            subtitle: 'راجع إيصالات الدفع وفعّل اشتراكات المدارس الجديدة.',
            onClick: () => setActiveNav('join-requests'),
          },
        ]
      : []),
    ...(pendingResetRequestsCount > 0
      ? [
          {
            id: 'notif-resets',
            title: `طلبات استعادة كلمة مرور مدراء (${pendingResetRequestsCount})`,
            subtitle: 'إصدار كلمة مرور مؤقتة آمنة لمدير المدرسة.',
            onClick: () => setActiveNav('reset-requests'),
          },
        ]
      : []),
  ];

  return (
    <>
      <DashboardShell
        brandTitle={data.platformSettings.platformName}
        brandSubtitle="مالك المنصة السحابية"
        logoUrl={data.platformSettings.logoUrl}
        roleBadge="مالك المنصة"
        roleBadgeEn="Platform Owner"
        contextTitle={data.platformSettings.platformName}
        activeId={activeNav}
        onSelect={(id) => {
          if (id === 'settings' || id === 'landing') {
            setSettingsDraft(data.platformSettings);
          }
          if (id === 'reset-requests' || id === 'join-requests') {
            void refreshOwnerDashboard();
          }
          setActiveNav(id as OwnerNav);
        }}
        categories={ownerCategories}
        quickActions={ownerQuickActions}
        notifications={ownerNotifications}
        mobilePrimaryIds={['overview', 'join-requests', 'schools', 'billing']}
        footerMetaLabel="العام الدراسي المرجعي"
        footerMetaValue={data.platformSettings.activeAcademicYear}
        onLogout={onLogout}
        showCurrency
      >
        <DriveBackupController token={token} scope={{ role: 'owner' }} />
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs min-w-0">
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-light-on-surface">
              مركز إدارة اشتراكات المنصة (SaaS)
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              تأسيس المدارس، تخصيص الباقات، وإنشاء حساب مدير المدرسة مرة واحدة مع احترام خصوصية بيانات الطلاب والمعلمين.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-gutter-sm w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                setSettingsDraft(data.platformSettings);
                setActiveNav('settings');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-gutter-md py-3 min-h-[44px] rounded-lg border border-light-primary text-light-primary font-label text-label-md hover:bg-light-primary-container transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">tune</span>
              <span>إعدادات المنصة</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorBanner('');
                setAddModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 min-h-[44px] rounded-lg bg-light-primary text-light-on-primary font-label text-label-md sm:text-label-lg shadow-sm hover:bg-light-secondary cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add_business</span>
              <span>إضافة مدرسة وتعيين مديرها</span>
            </button>
          </div>
        </header>

        {/* Strict Privacy Isolation Notice */}
        <section
          role="status"
          className="rounded-lg border border-light-primary/30 bg-light-primary-container/60 text-light-on-primary-container px-gutter-lg py-gutter-md flex items-start gap-gutter-sm"
        >
          <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
            privacy_tip
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-title-md">جدار العزل وخصوصية المدارس مفعل</span>
            <p className="font-body text-body-sm">
              طبقاً لسياسة الخصوصية: لا يملك مالك المنصة صلاحية الاطلاع على ملفات الطلاب أو درجاتهم، ولا يمكنه تعديل كلمة مرور أي مدير مدرسة إلا استجابةً لإشعار "نسيت كلمة المرور" الوارد من المدير نفسه بإصدار كلمة مرور مؤقتة.
            </p>
          </div>
        </section>

        {/* Pending New School Join Requests Alert */}
        {pendingJoinRequestsCount > 0 && (
          <section
            role="status"
            className="rounded-lg border border-light-secondary/40 bg-light-secondary-container text-light-on-secondary-container px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
          >
            <div className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
                domain_add
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md">
                  يوجد ({pendingJoinRequestsCount}) طلب انضمام جديد لمدرسة بانتظار المراجعة وتفعيل الاشتراك
                </span>
                <p className="font-body text-body-sm">
                  راجع بيانات المدرسة وإيصال الدفع المرفق ثم اضغط "موافقة وتفعيل" لإنشاء المدرسة وحساب مديرها تلقائياً.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('join-requests')}
              className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer whitespace-nowrap shrink-0"
            >
              مراجعة طلبات الانضمام
            </button>
          </section>
        )}

        {/* Principal Forgot-Password Notification Alert */}
        {pendingResetRequestsCount > 0 && (
          <section
            role="alert"
            className="rounded-lg border border-error/40 bg-error-container text-on-error-container px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
          >
            <div className="flex items-start gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg shrink-0" aria-hidden="true">
                notifications_active
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md">
                  إشعار عاجل: طلب استعادة كلمة مرور من مدير مدرسة ({pendingResetRequestsCount})
                </span>
                <p className="font-body text-body-sm">
                  يوجد طلب قيد الانتظار لإعادة تعيين كلمة مرور مؤقتة لحساب مدير مدرسة. عند تسجيل دخوله بها سيُلزم النظام بتعيين كلمة مرور جديدة.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveNav('reset-requests')}
              className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer whitespace-nowrap shrink-0"
            >
              مراجعة وإصدار كلمة مرور مؤقتة
            </button>
          </section>
        )}

        {/* One-time Issued Temporary Password Display */}
        {issuedTempResult && (
          <section
            role="status"
            className="rounded-lg border border-light-secondary/40 bg-light-secondary-container text-light-on-secondary-container px-gutter-lg py-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-2 font-title text-title-md">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  key
                </span>
                <span>
                  كلمة المرور المؤقتة الصادرة لمدير {issuedTempResult.schoolName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIssuedTempResult(null)}
                aria-label="إغلاق بطاقة كلمة المرور المؤقتة"
                className="cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
              </button>
            </div>
            <p className="font-body text-body-sm">
              سلّم كلمة المرور المؤقتة التالية للمدير ({issuedTempResult.principalName} ·{' '}
              <span dir="ltr">{issuedTempResult.principalIdentifier}</span>). فور تسجيل الدخول بها سيُطلب منه تعيين كلمة مرور جديدة دائمة:
            </p>
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <code
                dir="ltr"
                className="px-gutter-md py-2 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant font-mono text-title-md text-light-primary tabular-nums select-all"
              >
                {issuedTempResult.temporaryPassword}
              </code>
              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard) {
                    void navigator.clipboard.writeText(issuedTempResult.temporaryPassword);
                    setCopiedTemp(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                  {copiedTemp ? 'check' : 'content_copy'}
                </span>
                <span>{copiedTemp ? 'تم النسخ' : 'نسخ كلمة المرور'}</span>
              </button>
            </div>
          </section>
        )}

        {/* SaaS-Only Metrics Cards */}
        <section
          aria-label="مؤشرات اشتراكات المنصة"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
        >
          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">المدارس المسجلة</span>
              <span className="font-headline text-headline-lg text-light-primary tabular-nums">
                {data.saasSummary.totalSchoolsCount}
              </span>
              <span className="font-body text-body-sm text-light-secondary">
                {data.saasSummary.activeSchoolsCount} نشطة · {data.saasSummary.suspendedSchoolsCount} معلقة
              </span>
            </div>
            <div className="w-11 h-11 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-sm">apartment</span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">السعة المتعاقد عليها</span>
              <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
                {data.saasSummary.totalContractedSeats.toLocaleString('en-US')}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">مقعد اشتراك سحابي</span>
            </div>
            <div className="w-11 h-11 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-sm">domain_verification</span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">الإيرادات الشهرية</span>
              <span className="font-headline text-headline-md text-light-primary tabular-nums">
                {formatMoney(data.saasSummary.monthlyRevenueSar)}
              </span>
              <span className="font-body text-body-sm text-light-secondary">من اشتراكات الباقات النشطة</span>
            </div>
            <div className="w-11 h-11 rounded-md bg-light-primary-container text-light-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-sm">account_balance_wallet</span>
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex items-center justify-between gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-light-on-surface-variant">مشرفو المنصة</span>
              <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
                {ownerUsers.length}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                {securityAuditLogs.length} حدث أمني مسجل
              </span>
            </div>
            <div className="w-11 h-11 rounded-md bg-light-secondary-container text-light-on-secondary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-headline-sm">shield_person</span>
            </div>
          </article>
        </section>

        {(noticeText || errorBanner) && (
          <div
            role="status"
            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-3 rounded-lg border ${
              errorBanner
                ? 'bg-error-container text-on-error-container border-error/30'
                : 'bg-light-secondary-container text-light-on-secondary-container border-light-outline-variant'
            }`}
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {errorBanner ? 'error' : 'check_circle'}
              </span>
              <span className="font-label text-label-md">{errorBanner || noticeText}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNoticeText('');
                setErrorBanner('');
              }}
              aria-label="إغلاق التنبيه"
              className="cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
            </button>
          </div>
        )}

        {activeNav === 'overview' && (
          <div className="flex flex-col gap-gutter-xl">
            <CloudPersistenceCard
              token={token}
              scope={{ role: 'owner' }}
              onRestored={refreshOwnerDashboard}
            />

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    مفاتيح التحكم الفوري في المنصة
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    تحكم مركزي في الخدمات العامة للمنصة دون التدخل في البيانات الداخلية للمدارس.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsDraft(data.platformSettings);
                    setActiveNav('settings');
                  }}
                  className="px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                >
                  الإعدادات التفصيلية
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                {[
                  {
                    key: 'allowPublicResultLookup' as const,
                    label: 'بوابة الاستعلام العام',
                    desc: 'السماح بالبحث برقم الجلوس',
                    icon: 'fact_check',
                  },
                  {
                    key: 'showHomeLeaderboard' as const,
                    label: `لوحة الشرف (${data.platformSettings.homeLeaderboardLimit} أوائل)`,
                    desc: 'عرض جدول الأوائل في الرئيسية',
                    icon: 'emoji_events',
                  },
                  {
                    key: 'allowCertificatePrinting' as const,
                    label: 'طباعة الشهادات PDF',
                    desc: 'إتاحة طباعة الشهادات المعتمدة',
                    icon: 'print',
                  },
                  {
                    key: 'allowSelfRegistration' as const,
                    label: 'طلبات اشتراك المدارس',
                    desc: 'استقبال طلبات انضمام مدارس جديدة',
                    icon: 'domain_add',
                  },
                  {
                    key: 'maintenanceMode' as const,
                    label: 'وضع الصيانة المجدولة',
                    desc: 'عرض تنبيه صيانة أعلى البوابات',
                    icon: 'engineering',
                  },
                ].map((ctrl) => {
                  const enabled = data.platformSettings[ctrl.key];
                  const isWarning = ctrl.key === 'maintenanceMode' && enabled;
                  return (
                    <div
                      key={ctrl.key}
                      className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-start gap-2.5">
                        <span
                          className={`material-symbols-outlined text-title-lg ${
                            isWarning ? 'text-error' : 'text-light-primary'
                          }`}
                          aria-hidden="true"
                        >
                          {ctrl.icon}
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-light-on-surface">{ctrl.label}</span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">{ctrl.desc}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={() => void handleQuickToggle(ctrl.key, ctrl.label)}
                        className={`relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          isWarning
                            ? 'bg-error'
                            : enabled
                              ? 'bg-light-secondary'
                              : 'bg-light-outline'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-light-surface-container-lowest shadow-sm transition-transform ${
                            enabled ? 'translate-x-0' : '-translate-x-6'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {(activeNav === 'schools' || activeNav === 'overview') && (
          <section aria-label="جدول إدارة المدارس المشتركة" className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  المدارس المشتركة والباقات
                </h2>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  إدارة الباقة وتفعيل أو تعليق الاشتراك ومعاينة النطاق الفرعي للمدرسة فقط.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-gutter-sm w-full sm:w-auto">
                <div className="flex items-center gap-1 p-1 bg-light-surface-container-low rounded-lg border border-light-outline-variant self-start sm:self-auto">
                  {(['all', 'active', 'suspended'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 min-h-[36px] rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {st === 'all' ? 'الكل' : st === 'active' ? 'النشطة' : 'المعلقة'}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                  placeholder="بحث عن مدرسة..."
                  className="w-full sm:w-56 min-h-[42px] px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm focus:border-light-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Mobile Stacked Cards (360px+) */}
            <div className="md:hidden flex flex-col gap-3">
              {filteredSchools.map((school) => {
                const isActive = school.status === 'active';
                return (
                  <article
                    key={school.id}
                    className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-4 shadow-sm flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${getIconContainerClass(
                            school.iconVariant
                          )}`}
                          aria-hidden="true"
                        >
                          <span className="material-symbols-outlined text-title-lg">{school.icon}</span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-md text-light-on-surface truncate">
                            {school.name}
                          </span>
                          <span dir="ltr" className="font-body text-body-sm text-light-on-surface-variant text-right truncate">
                            {school.subdomain}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`font-label text-label-sm shrink-0 ${
                          isActive ? 'text-light-secondary' : 'text-error'
                        }`}
                      >
                        {isActive ? 'نشط' : 'معلق'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-light-surface-container-low text-body-sm font-body">
                      <div>
                        <span className="text-light-on-surface-variant">الباقة: </span>
                        <strong className={getPlanTextClass(school.plan)}>{school.plan}</strong>
                      </div>
                      <div className="tabular-nums">
                        <span className="text-light-on-surface-variant">المقاعد: </span>
                        <strong className="text-light-on-surface">{school.studentCount.toLocaleString('en-US')}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setManagedSchool(school)}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-label-md" aria-hidden="true">tune</span>
                        <span>تغيير الباقة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(school)}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-lg bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer whitespace-nowrap"
                      >
                        <span>{isActive ? 'تعليق' : 'تفعيل'}</span>
                      </button>
                      {onOpenSchoolSite && (
                        <button
                          type="button"
                          onClick={() => onOpenSchoolSite(school.subdomain.split('.')[0] || school.id)}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-secondary font-label text-label-sm hover:bg-light-secondary-container cursor-pointer whitespace-nowrap"
                        >
                          <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                            open_in_new
                          </span>
                          <span>معاينة البوابة المستقلة</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block w-full overflow-x-auto rounded-lg border border-light-outline-variant bg-light-surface-container-lowest shadow-sm">
              <table className="w-full text-right border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">المدرسة</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">النطاق الفرعي</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الباقة</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">المقاعد المتعاقد عليها</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">الاشتراك</th>
                    <th className="px-gutter-md py-3.5 font-label text-label-md">إجراءات المنصة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredSchools.map((school) => {
                    const isActive = school.status === 'active';
                    return (
                      <tr key={school.id} className="hover:bg-light-surface-container-low transition-colors">
                        <td className="px-gutter-md py-4">
                          <div className="flex items-center gap-gutter-sm">
                            <div
                              className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${getIconContainerClass(
                                school.iconVariant
                              )}`}
                              aria-hidden="true"
                            >
                              <span className="material-symbols-outlined text-title-lg">{school.icon}</span>
                            </div>
                            <span className="font-title text-title-md text-light-on-surface">{school.name}</span>
                          </div>
                        </td>
                        <td className="px-gutter-md py-4 font-body text-body-md text-light-on-surface-variant" dir="ltr">
                          {school.subdomain}
                        </td>
                        <td className={`px-gutter-md py-4 font-label text-label-md ${getPlanTextClass(school.plan)}`}>
                          {school.plan}
                        </td>
                        <td className="px-gutter-md py-4 font-label text-label-lg text-light-on-surface tabular-nums">
                          {school.studentCount.toLocaleString('en-US')}
                        </td>
                        <td className="px-gutter-md py-4">
                          <span
                            className={`font-label text-label-sm ${
                              isActive ? 'text-light-secondary' : 'text-error'
                            }`}
                          >
                            {isActive ? 'نشط' : 'معلق'}
                          </span>
                        </td>
                        <td className="px-gutter-md py-4">
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            <button
                              type="button"
                              onClick={() => setManagedSchool(school)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-light-surface-container-lowest text-light-primary border border-light-outline-variant font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-label-md" aria-hidden="true">tune</span>
                              <span>تغيير الباقة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleStatus(school)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-light-surface-container-low text-light-on-surface font-label text-label-sm hover:bg-light-surface-container cursor-pointer"
                            >
                              <span>{isActive ? 'تعليق' : 'تفعيل'}</span>
                            </button>
                            {onOpenSchoolSite && (
                              <button
                                type="button"
                                onClick={() => onOpenSchoolSite(school.subdomain.split('.')[0] || school.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-secondary font-label text-label-sm hover:bg-light-secondary-container cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                                  open_in_new
                                </span>
                                <span>معاينة البوابة</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeNav === 'join-requests' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  طلبات تسجيل المدارس الجديدة وإيصالات الدفع
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  الموافقة تُفعّل المدرسة وتؤسس حساب مديرها فوراً بكلمة المرور التي اختارها أثناء التقديم.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-light-surface-container-low rounded-lg border border-light-outline-variant">
                  {(
                    [
                      { id: 'pending', label: 'قيد المراجعة' },
                      { id: 'approved', label: 'مقبولة' },
                      { id: 'rejected', label: 'مرفوضة' },
                      { id: 'all', label: 'الكل' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setJoinFilter(tab.id)}
                      className={`px-3 py-1 rounded-md font-label text-label-sm cursor-pointer ${
                        joinFilter === tab.id
                          ? 'bg-light-surface-container-lowest text-light-primary shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void refreshOwnerDashboard()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">refresh</span>
                  <span>تحديث</span>
                </button>
              </div>
            </div>

            {filteredJoinRequests.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-gutter-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-headline-lg text-light-outline" aria-hidden="true">
                  inbox
                </span>
                <span className="font-title text-title-md text-light-on-surface">
                  لا توجد طلبات تسجيل مدارس في هذا القسم حالياً
                </span>
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {filteredJoinRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="py-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-title text-title-lg text-light-on-surface">
                          {reqItem.schoolName}
                        </span>
                        <span dir="ltr" className="font-body text-body-sm text-light-primary">
                          ({reqItem.subdomain})
                        </span>
                        <span
                          className={`font-label text-label-sm ${
                            reqItem.status === 'approved'
                              ? 'text-light-secondary'
                              : reqItem.status === 'rejected'
                                ? 'text-error'
                                : 'text-light-primary'
                          }`}
                        >
                          · {reqItem.status === 'pending' ? 'قيد المراجعة' : reqItem.status === 'approved' ? 'تم التفعيل' : 'مرفوض'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-body text-body-sm text-light-on-surface-variant">
                        <span>المدير: <strong className="text-light-on-surface">{reqItem.principalName}</strong></span>
                        <span dir="ltr">{reqItem.principalEmail}</span>
                        <span dir="ltr" className="tabular-nums">{reqItem.phone}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-body text-body-sm text-light-on-surface-variant">
                        <span>{isEn ? 'Plan:' : 'الباقة:'} <strong className="text-light-primary">{reqItem.planName} ({formatMoney(reqItem.planPriceSar)})</strong></span>
                        <span>الدفع: {reqItem.paymentMethodTitle}</span>
                        <span>المرجع: <code dir="ltr" className="font-mono text-light-on-surface">{reqItem.paymentReference}</code></span>
                        <span className="tabular-nums">بتاريخ: {reqItem.submittedAt}</span>
                      </div>
                      {reqItem.rejectionReason && (
                        <p className="font-body text-body-sm text-error">
                          سبب الرفض: {reqItem.rejectionReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                      {reqItem.receiptImageDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewReceiptReq(reqItem)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-label-lg" aria-hidden="true">receipt_long</span>
                          <span>معاينة الإيصال</span>
                        </button>
                      )}
                      {reqItem.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={joinBusyId === reqItem.id}
                            onClick={() => void handleApproveJoinRequest(reqItem)}
                            className="inline-flex items-center gap-1 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">check_circle</span>
                            <span>{joinBusyId === reqItem.id ? 'جاري التفعيل...' : 'موافقة وتفعيل المدرسة'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={joinBusyId === reqItem.id}
                            onClick={() => {
                              setRejectReasonInput('');
                              setRejectModalReq(reqItem);
                            }}
                            className="inline-flex items-center gap-1 px-gutter-md py-2 rounded-lg border border-error text-error font-label text-label-sm hover:bg-error-container disabled:opacity-50 cursor-pointer"
                          >
                            <span>رفض</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeNav === 'landing' && (
          <div className="flex flex-col gap-gutter-xl">
            {/* Landing Page Theme, Layout, Sections Manager & Live Preview */}
            {(() => {
              const currentTheme: PlatformThemeConfig =
                settingsDraft.themeConfig || DEFAULT_PLATFORM_THEME;
              const sortedSections = [...(currentTheme.sections || DEFAULT_PLATFORM_THEME.sections)].sort(
                (a, b) => a.order - b.order
              );
              const updateTheme = (patch: Partial<PlatformThemeConfig>) => {
                setSettingsDraft({
                  ...settingsDraft,
                  themeConfig: {
                    ...currentTheme,
                    ...patch,
                  },
                });
              };
              const movePlatformSection = (idx: number, dir: -1 | 1) => {
                const targetIdx = idx + dir;
                if (targetIdx < 0 || targetIdx >= sortedSections.length) return;
                const copy = [...sortedSections];
                const [item] = copy.splice(idx, 1);
                copy.splice(targetIdx, 0, item);
                updateTheme({
                  sections: copy.map((s, i) => ({ ...s, order: i + 1 })),
                });
              };
              const togglePlatformSection = (id: string) => {
                updateTheme({
                  sections: sortedSections.map((s) =>
                    s.id === id ? { ...s, visible: !s.visible } : s
                  ),
                });
              };
              const handleSaveCustomSection = (e: React.FormEvent) => {
                e.preventDefault();
                if (!customSecForm.title.trim() || !customSecForm.body.trim()) {
                  setErrorBanner('عنوان القسم المخصص ومحتواه مطلوبان.');
                  return;
                }
                const nextId =
                  customSecForm.id || `custom-${Date.now().toString(36)}`;
                const item: CustomContentSection = {
                  id: nextId,
                  title: customSecForm.title.trim(),
                  body: customSecForm.body.trim(),
                  imageUrl: customSecForm.imageUrl.trim() || undefined,
                  ctaLabel: customSecForm.ctaLabel.trim() || undefined,
                  ctaTarget: customSecForm.ctaTarget.trim() || undefined,
                  visible: true,
                };
                const existingList = currentTheme.customSections || [];
                const updatedCustom = customSecForm.id
                  ? existingList.map((c) => (c.id === nextId ? item : c))
                  : [...existingList, item];
                const existsInSections = sortedSections.some((s) => s.id === nextId);
                const updatedSections = existsInSections
                  ? sortedSections.map((s) =>
                      s.id === nextId ? { ...s, label: item.title, visible: true } : s
                    )
                  : [
                      ...sortedSections,
                      {
                        id: nextId,
                        type: 'custom' as const,
                        label: item.title,
                        visible: true,
                        order: sortedSections.length + 1,
                      },
                    ];
                updateTheme({
                  customSections: updatedCustom,
                  sections: updatedSections.map((s, i) => ({ ...s, order: i + 1 })),
                });
                setCustomSecForm({
                  id: '',
                  title: '',
                  body: '',
                  imageUrl: '',
                  ctaLabel: '',
                  ctaTarget: '#school-registration',
                });
              };
              const handleDeleteCustomSection = (id: string) => {
                updateTheme({
                  customSections: (currentTheme.customSections || []).filter(
                    (c) => c.id !== id
                  ),
                  sections: sortedSections
                    .filter((s) => s.id !== id)
                    .map((s, i) => ({ ...s, order: i + 1 })),
                });
              };
              const handleCustomSecImageUpload = (
                e: React.ChangeEvent<HTMLInputElement>
              ) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                  setErrorBanner('صيغة الصورة غير مدعومة. اختر PNG أو JPG أو WEBP.');
                  e.target.value = '';
                  return;
                }
                if (file.size > 2_000_000) {
                  setErrorBanner('حجم الصورة يجب ألا يتجاوز 2 ميجابايت.');
                  e.target.value = '';
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    setCustomSecForm((prev) => ({
                      ...prev,
                      imageUrl: reader.result as string,
                    }));
                  }
                };
                reader.readAsDataURL(file);
              };

              const previewPrimary = currentTheme.primaryColor;
              const previewAccent = currentTheme.accentColor;
              const previewOnPrimary = getContrastForeground(previewPrimary);
              const previewOnAccent = getContrastForeground(previewAccent);
              const previewRadius = getRadiusClass(currentTheme.borderRadius);
              const previewBtnRadius = getButtonRadiusClass(currentTheme.borderRadius);

              return (
                <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant pb-3">
                    <div>
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        تخصيص تصميم وتنسيق الصفحة الرئيسية للمنصة
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        تحكم كامل في الألوان والخطوط ونمط العرض وإدارة الأقسام وإعادة ترتيبها مع معاينة فورية قبل الحفظ.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateTheme(DEFAULT_PLATFORM_THEME)}
                        className="px-3 py-2 rounded-lg border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
                      >
                        استعادة التصميم الافتراضي
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void applySettingsUpdate(
                            settingsDraft,
                            'تم حفظ وتطبيق تصميم وتنسيق الصفحة الرئيسية للمنصة بنجاح.'
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          palette
                        </span>
                        <span>حفظ وتطبيق التصميم</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
                    {/* Controls Column */}
                    <div className="xl:col-span-7 flex flex-col gap-gutter-md">
                      {/* 1. Colors & Typography */}
                      <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-title text-title-md text-light-primary">
                            1. الألوان والهوية البصرية ونوع الخط
                          </h3>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[
                              { label: 'الأزرق الملكي', p: '#1E3A8A', a: '#006A61', bg: '#F8FAFC' },
                              { label: 'الأخضر الزمردي', p: '#065F46', a: '#D97706', bg: '#F8FAF9' },
                              { label: 'العنابي الأكاديمي', p: '#7C2D12', a: '#0F766E', bg: '#FDFBF9' },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  updateTheme({
                                    primaryColor: preset.p,
                                    accentColor: preset.a,
                                    backgroundColor: preset.bg,
                                  })
                                }
                                className="px-2.5 py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm hover:border-light-primary cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">اللون الأساسي (Primary)</span>
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                              <input
                                type="color"
                                value={currentTheme.primaryColor}
                                onChange={(e) =>
                                  updateTheme({ primaryColor: e.target.value.toUpperCase() })
                                }
                                className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                                {currentTheme.primaryColor}
                              </span>
                            </div>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">اللون الثانوي (Accent)</span>
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                              <input
                                type="color"
                                value={currentTheme.accentColor}
                                onChange={(e) =>
                                  updateTheme({ accentColor: e.target.value.toUpperCase() })
                                }
                                className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                                {currentTheme.accentColor}
                              </span>
                            </div>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">لون الخلفية</span>
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest">
                              <input
                                type="color"
                                value={currentTheme.backgroundColor}
                                onChange={(e) =>
                                  updateTheme({ backgroundColor: e.target.value.toUpperCase() })
                                }
                                className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                              />
                              <span dir="ltr" className="font-mono text-body-sm tabular-nums">
                                {currentTheme.backgroundColor}
                              </span>
                            </div>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">نوع الخط</span>
                            <select
                              value={currentTheme.fontFamily}
                              onChange={(e) =>
                                updateTheme({ fontFamily: e.target.value as DesignFontFamily })
                              }
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            >
                              {ALLOWED_FONT_FAMILIES.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </div>

                      {/* 2. Layout & Style */}
                      <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                        <h3 className="font-title text-title-md text-light-primary">
                          2. تخطيط وتنسيق العرض (Layout & Style)
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">شكل القسم الافتتاحي (Hero)</span>
                            <select
                              value={currentTheme.heroStyle}
                              onChange={(e) =>
                                updateTheme({ heroStyle: e.target.value as DesignHeroLayout })
                              }
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            >
                              <option value="split">عرض جانبي (نص + شريط عروض)</option>
                              <option value="gradient">تدرج لوني تفاعلي</option>
                              <option value="full-image">صورة كاملة خلفية</option>
                            </select>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">تخطيط البطاقات</span>
                            <select
                              value={currentTheme.cardLayout}
                              onChange={(e) =>
                                updateTheme({ cardLayout: e.target.value as DesignCardLayout })
                              }
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            >
                              <option value="grid">شبكة (Grid)</option>
                              <option value="list">قائمة أفقية (List)</option>
                            </select>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">استدارة الحواف</span>
                            <select
                              value={currentTheme.borderRadius}
                              onChange={(e) =>
                                updateTheme({ borderRadius: e.target.value as DesignBorderRadius })
                              }
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            >
                              <option value="sharp">حواف حادة</option>
                              <option value="medium">استدارة متوسطة</option>
                              <option value="rounded">حواف دائرية</option>
                            </select>
                          </label>
                        </div>
                      </div>

                      {/* 3. Sections Manager (Show/Hide + Reorder) */}
                      <div className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm">
                        <h3 className="font-title text-title-md text-light-primary">
                          3. إدارة وإعادة ترتيب أقسام الصفحة الرئيسية
                        </h3>
                        <div className="divide-y divide-light-outline-variant rounded-lg border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
                          {sortedSections.map((sec, idx) => (
                            <div
                              key={sec.id}
                              className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-label text-label-sm text-light-primary tabular-nums w-5">
                                  {idx + 1}.
                                </span>
                                <span className="font-title text-title-sm text-light-on-surface">
                                  {sec.label}
                                </span>
                                {sec.type === 'custom' && (
                                  <span className="font-label text-label-sm text-light-secondary">
                                    (قسم مخصص)
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => movePlatformSection(idx, -1)}
                                  aria-label="تحريك للأعلى"
                                  className="w-8 h-8 rounded border border-light-outline-variant flex items-center justify-center disabled:opacity-40 hover:bg-light-surface-container-low cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    arrow_upward
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === sortedSections.length - 1}
                                  onClick={() => movePlatformSection(idx, 1)}
                                  aria-label="تحريك للأسفل"
                                  className="w-8 h-8 rounded border border-light-outline-variant flex items-center justify-center disabled:opacity-40 hover:bg-light-surface-container-low cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    arrow_downward
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => togglePlatformSection(sec.id)}
                                  className={`px-3 py-1 rounded border font-label text-label-sm cursor-pointer ${
                                    sec.visible
                                      ? 'border-light-secondary text-light-secondary'
                                      : 'border-light-outline-variant text-light-on-surface-variant'
                                  }`}
                                >
                                  {sec.visible ? 'ظاهر' : 'مخفي'}
                                </button>
                                {sec.type === 'custom' && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomSection(sec.id)}
                                    aria-label="حذف القسم المخصص"
                                    className="w-8 h-8 rounded border border-error text-error flex items-center justify-center cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                      delete
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 4. Add Custom Content Section */}
                      <form
                        onSubmit={handleSaveCustomSection}
                        className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-title text-title-md text-light-primary">
                            4. إضافة قسم مخصص (نص + صورة اختيارية)
                          </h3>
                          {customSecForm.id && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustomSecForm({
                                  id: '',
                                  title: '',
                                  body: '',
                                  imageUrl: '',
                                  ctaLabel: '',
                                  ctaTarget: '#school-registration',
                                })
                              }
                              className="font-label text-label-sm text-error cursor-pointer"
                            >
                              إلغاء التعديل
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span className="font-label text-label-sm">عنوان القسم *</span>
                            <input
                              type="text"
                              value={customSecForm.title}
                              onChange={(e) =>
                                setCustomSecForm({ ...customSecForm, title: e.target.value })
                              }
                              placeholder="مثال: الشراكات الأكاديمية والاعتماد الدولي"
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span className="font-label text-label-sm">محتوى القسم *</span>
                            <textarea
                              rows={2}
                              value={customSecForm.body}
                              onChange={(e) =>
                                setCustomSecForm({ ...customSecForm, body: e.target.value })
                              }
                              placeholder="اكتب النص التعريفي أو الرسالة الترويجية..."
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">نص زر الإجراء (اختياري)</span>
                            <input
                              type="text"
                              value={customSecForm.ctaLabel}
                              onChange={(e) =>
                                setCustomSecForm({ ...customSecForm, ctaLabel: e.target.value })
                              }
                              placeholder="مثال: تواصل معنا"
                              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                          <div className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">صورة القسم (اختياري)</span>
                            <label className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary text-center cursor-pointer hover:border-light-primary">
                              <span>{customSecForm.imageUrl ? 'تم إرفاق صورة (تغيير)' : 'رفع صورة للقسم'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleCustomSecImageUpload}
                                className="sr-only"
                              />
                            </label>
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            className="px-gutter-md py-2 rounded-lg border border-light-primary text-light-primary font-label text-label-sm hover:bg-light-primary hover:text-light-on-primary cursor-pointer"
                          >
                            إدراج القسم في الصفحة الرئيسية
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Live Preview Column */}
                    <div className="xl:col-span-5 flex flex-col gap-2 sticky top-20">
                      <div className="flex items-center justify-between">
                        <span className="font-title text-title-md text-light-on-surface">
                          معاينة فورية للتصميم والتنسيق
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {currentTheme.fontFamily} · {currentTheme.heroStyle}
                        </span>
                      </div>

                      <div
                        className="border border-light-outline-variant rounded-xl overflow-hidden shadow-md p-3 flex flex-col gap-3"
                        style={{
                          backgroundColor: currentTheme.backgroundColor,
                          fontFamily: getFontCssValue(currentTheme.fontFamily),
                        }}
                      >
                        {/* Mini Header */}
                        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <BrandLogo logoUrl={settingsDraft.logoUrl} />
                            <span className="font-title text-title-sm" style={{ color: previewPrimary }}>
                              {settingsDraft.platformName}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-1 ${previewBtnRadius} font-label text-label-sm`}
                            style={{ backgroundColor: previewPrimary, color: previewOnPrimary }}
                          >
                            تسجيل الدخول
                          </span>
                        </div>

                        {/* Mini Hero */}
                        <div
                          className={`${previewRadius} p-4 flex flex-col gap-2`}
                          style={
                            currentTheme.heroStyle === 'gradient'
                              ? {
                                  background: `linear-gradient(135deg, ${previewPrimary} 0%, ${previewAccent} 100%)`,
                                  color: '#FFFFFF',
                                }
                              : currentTheme.heroStyle === 'full-image'
                                ? { backgroundColor: previewPrimary, color: previewOnPrimary }
                                : {
                                    backgroundColor: '#FFFFFF',
                                    color: '#0F172A',
                                    border: '1px solid #E2E8F0',
                                  }
                          }
                        >
                          <span className="font-label text-label-sm opacity-85">
                            الواجهة ({currentTheme.heroStyle === 'split' ? 'عرض جانبي' : currentTheme.heroStyle === 'gradient' ? 'تدرج لوني' : 'صورة كاملة'})
                          </span>
                          <div className="font-title text-title-md line-clamp-2">
                            {settingsDraft.heroTitle}
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <span
                              className={`px-3 py-1 ${previewBtnRadius} font-label text-label-sm`}
                              style={{ backgroundColor: previewAccent, color: previewOnAccent }}
                            >
                              سجّل مدرستك وابدأ الآن
                            </span>
                          </div>
                        </div>

                        {/* Mini Visible Ordered Sections Preview */}
                        <div
                          className={
                            currentTheme.cardLayout === 'list'
                              ? 'flex flex-col gap-2'
                              : 'grid grid-cols-2 gap-2'
                          }
                        >
                          {sortedSections
                            .filter((s) => s.visible)
                            .map((sec, idx) => (
                              <div
                                key={sec.id}
                                className={`${previewRadius} bg-white border border-slate-200 p-2.5 flex items-center justify-between gap-2`}
                              >
                                <span className="font-label text-label-sm text-slate-800 truncate">
                                  {idx + 1}. {sec.label}
                                </span>
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: idx % 2 === 0 ? previewPrimary : previewAccent,
                                  }}
                                />
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              );
            })()}

            {/* Landing Page Hero Copy, Logo, and Contact Details */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void applySettingsUpdate(
                  settingsDraft,
                  'تم حفظ إعدادات الصفحة الرئيسية والشعار وبيانات التواصل.'
                );
              }}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="border-b border-light-outline-variant pb-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إعدادات الصفحة الرئيسية والشعار وبيانات التواصل
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تحكم في نصوص الواجهة الرئيسية والشعار الرسمي وبيانات التواصل الظاهرة للزوار والمدارس.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">اسم المنصة</span>
                  <input
                    type="text"
                    value={settingsDraft.platformName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, platformName: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">شعار المنصة (اختياري)</span>
                  <div className="flex items-center gap-3">
                    <BrandLogo logoUrl={settingsDraft.logoUrl} />
                    <label className="px-3 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer">
                      <span>رفع شعار جديد</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {settingsDraft.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setSettingsDraft({ ...settingsDraft, logoUrl: '' })}
                        className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-error font-label text-label-sm cursor-pointer"
                      >
                        استعادة الافتراضي
                      </button>
                    )}
                  </div>
                </div>

                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-sm">العنوان الرئيسي في الواجهة (Hero Title)</span>
                  <input
                    type="text"
                    value={settingsDraft.heroTitle}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, heroTitle: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>

                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-sm">النص التعريفي في الواجهة (Hero Subtitle)</span>
                  <textarea
                    rows={2}
                    value={settingsDraft.heroSubtitle}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })}
                    className="px-gutter-md py-2 rounded-lg border border-light-outline-variant"
                  />
                </label>

                <div className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-sm">صورة الغلاف الرئيسية (Hero Image)</span>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={settingsDraft.heroImageUrl || ''}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, heroImageUrl: e.target.value })}
                      placeholder="/src/assets/images/saas_smart_school_hero_1797538332611.jpg"
                      className="flex-1 px-gutter-md py-2 rounded-lg border border-light-outline-variant text-right"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="px-3 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer whitespace-nowrap">
                        <span>رفع صورة الغلاف</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleHeroImageFileChange}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft({
                            ...settingsDraft,
                            heroImageUrl: '/src/assets/images/saas_smart_school_hero_1797538332611.jpg',
                          })
                        }
                        className="px-2.5 py-2 rounded-lg border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm cursor-pointer whitespace-nowrap"
                      >
                        الافتراضية
                      </button>
                    </div>
                  </div>
                </div>

                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-sm">شريط الإعلانات العلوي</span>
                  <input
                    type="text"
                    value={settingsDraft.announcementBanner}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementBanner: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">بريد الدعم والتواصل</span>
                  <input
                    type="email"
                    dir="ltr"
                    value={settingsDraft.supportEmail}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">هاتف الدعم الموحد</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.supportPhone}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-sm">العنوان والمقر الرسمي</span>
                  <input
                    type="text"
                    value={settingsDraft.contactAddress}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, contactAddress: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
              </div>

              <div className="flex justify-end pt-2 border-t border-light-outline-variant">
                <button
                  type="submit"
                  className="w-full sm:w-auto min-h-[44px] px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                >
                  حفظ نصوص الواجهة وبيانات التواصل
                </button>
              </div>
            </form>

            {/* SaaS Marketing Sections Editor: Trust Stats, Value Propositions, FAQ */}
            {(() => {
              const trustStats: TrustStatItem[] = settingsDraft.trustStats?.length
                ? settingsDraft.trustStats
                : INITIAL_TRUST_STATS;
              const valuePropositions: ValuePropositionItem[] =
                settingsDraft.valuePropositions?.length
                  ? settingsDraft.valuePropositions
                  : INITIAL_VALUE_PROPOSITIONS;
              const faqs: FaqItem[] = settingsDraft.faqs?.length
                ? settingsDraft.faqs
                : INITIAL_FAQS;

              const iconChoices = [
                { value: 'video_camera_front', label: 'بث وفيديو (video_camera_front)' },
                { value: 'domain', label: 'بوابة مستقلة (domain)' },
                { value: 'verified', label: 'شهادات واعتماد (verified)' },
                { value: 'shield_lock', label: 'أمان ونسخ احتياطي (shield_lock)' },
                { value: 'account_balance_wallet', label: 'إدارة مالية (account_balance_wallet)' },
                { value: 'chat', label: 'إشعارات وتواصل (chat)' },
                { value: 'speed', label: 'سرعة فائقة (speed)' },
                { value: 'school', label: 'مؤسسة تعليمية (school)' },
                { value: 'auto_awesome', label: 'مزايا ذكية (auto_awesome)' },
                { value: 'support_agent', label: 'دعم فني (support_agent)' },
              ];

              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void applySettingsUpdate(
                      {
                        ...settingsDraft,
                        trustStats,
                        valuePropositions,
                        faqs,
                      },
                      'تم حفظ أرقام الثقة وبطاقات المميزات والأسئلة الشائعة بنجاح.'
                    );
                  }}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg"
                >
                  <div className="border-b border-light-outline-variant pb-3">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      تخصيص أقسام التسويق (أرقام الثقة، المميزات، والأسئلة الشائعة)
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      عدّل شريط الإحصائيات أسفل الهيرو، وبطاقات المزايا الست في قسم &quot;لماذا تختار منصة نجاح؟&quot;، وأسئلة البوابة الشائعة.
                    </p>
                  </div>

                  {/* 1. Trust Stats Strip */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-title text-title-md text-light-primary">
                        شريط أرقام الثقة والانتشار ({trustStats.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft({
                            ...settingsDraft,
                            trustStats: [
                              ...trustStats,
                              { id: `stat-${Date.now()}`, value: '+100', label: 'مؤشر نجاح جديد' },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                      >
                        + إضافة مؤشر
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {trustStats.map((stat, idx) => (
                        <div
                          key={stat.id}
                          className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-end gap-2"
                        >
                          <label className="flex-1 flex flex-col gap-1 min-w-0">
                            <span className="font-label text-label-sm">الرقم / القيمة</span>
                            <input
                              type="text"
                              value={stat.value}
                              onChange={(e) => {
                                const next = [...trustStats];
                                next[idx] = { ...stat, value: e.target.value };
                                setSettingsDraft({ ...settingsDraft, trustStats: next });
                              }}
                              className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                          <label className="flex-[1.5] flex flex-col gap-1 min-w-0">
                            <span className="font-label text-label-sm">الوصف المختصر</span>
                            <input
                              type="text"
                              value={stat.label}
                              onChange={(e) => {
                                const next = [...trustStats];
                                next[idx] = { ...stat, label: e.target.value };
                                setSettingsDraft({ ...settingsDraft, trustStats: next });
                              }}
                              className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                          {trustStats.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSettingsDraft({
                                  ...settingsDraft,
                                  trustStats: trustStats.filter((_, i) => i !== idx),
                                })
                              }
                              className="min-h-[40px] px-2.5 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer shrink-0"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2. Value Propositions */}
                  <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-title text-title-md text-light-primary">
                        بطاقات &quot;لماذا تختار منصة نجاح؟&quot; ({valuePropositions.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft({
                            ...settingsDraft,
                            valuePropositions: [
                              ...valuePropositions,
                              {
                                id: `vp-${Date.now()}`,
                                icon: 'auto_awesome',
                                title: 'ميزة جديدة للمنصة',
                                description: 'أضف شرحاً مختصراً للفائدة المقدمة للمدرسة.',
                              },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                      >
                        + إضافة ميزة
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {valuePropositions.map((vp, idx) => (
                        <div
                          key={vp.id}
                          className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
                                {vp.icon}
                              </span>
                              <span className="font-label text-label-sm text-light-on-surface-variant">
                                بطاقة #{idx + 1}
                              </span>
                            </div>
                            {valuePropositions.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettingsDraft({
                                    ...settingsDraft,
                                    valuePropositions: valuePropositions.filter((_, i) => i !== idx),
                                  })
                                }
                                className="px-2 py-1 rounded border border-error text-error font-label text-label-sm cursor-pointer"
                              >
                                حذف
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="flex flex-col gap-1">
                              <span className="font-label text-label-sm">الأيقونة</span>
                              <select
                                value={vp.icon}
                                onChange={(e) => {
                                  const next = [...valuePropositions];
                                  next[idx] = { ...vp, icon: e.target.value };
                                  setSettingsDraft({ ...settingsDraft, valuePropositions: next });
                                }}
                                className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                              >
                                {iconChoices.map((ic) => (
                                  <option key={ic.value} value={ic.value}>
                                    {ic.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-label text-label-sm">العنوان</span>
                              <input
                                type="text"
                                value={vp.title}
                                onChange={(e) => {
                                  const next = [...valuePropositions];
                                  next[idx] = { ...vp, title: e.target.value };
                                  setSettingsDraft({ ...settingsDraft, valuePropositions: next });
                                }}
                                className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                              />
                            </label>
                          </div>
                          <label className="flex flex-col gap-1">
                            <span className="font-label text-label-sm">الوصف</span>
                            <textarea
                              rows={2}
                              value={vp.description}
                              onChange={(e) => {
                                const next = [...valuePropositions];
                                next[idx] = { ...vp, description: e.target.value };
                                setSettingsDraft({ ...settingsDraft, valuePropositions: next });
                              }}
                              className="px-2.5 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. FAQ Accordion Items */}
                  <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-title text-title-md text-light-primary">
                        الأسئلة الشائعة ({faqs.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft({
                            ...settingsDraft,
                            faqs: [
                              ...faqs,
                              {
                                id: `faq-${Date.now()}`,
                                question: 'سؤال شائع جديد؟',
                                answer: 'أدخل الإجابة الواضحة للمدارس وأولياء الأمور هنا.',
                              },
                            ],
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container-low cursor-pointer"
                      >
                        + إضافة سؤال جديد
                      </button>
                    </div>
                    <div className="flex flex-col gap-3">
                      {faqs.map((faq, idx) => (
                        <div
                          key={faq.id}
                          className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              السؤال #{idx + 1}
                            </span>
                            {faqs.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSettingsDraft({
                                    ...settingsDraft,
                                    faqs: faqs.filter((_, i) => i !== idx),
                                  })
                                }
                                className="px-2 py-1 rounded border border-error text-error font-label text-label-sm cursor-pointer"
                              >
                                حذف
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={faq.question}
                            onChange={(e) => {
                              const next = [...faqs];
                              next[idx] = { ...faq, question: e.target.value };
                              setSettingsDraft({ ...settingsDraft, faqs: next });
                            }}
                            placeholder="نص السؤال"
                            className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-title text-title-sm"
                          />
                          <textarea
                            rows={2}
                            value={faq.answer}
                            onChange={(e) => {
                              const next = [...faqs];
                              next[idx] = { ...faq, answer: e.target.value };
                              setSettingsDraft({ ...settingsDraft, faqs: next });
                            }}
                            placeholder="نص الإجابة"
                            className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-light-outline-variant">
                    <button
                      type="submit"
                      className="w-full sm:w-auto min-h-[44px] px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                    >
                      حفظ أقسام التسويق والأسئلة الشائعة
                    </button>
                  </div>
                </form>
              );
            })()}

            {/* Platform Social Media Hub Management */}
            {(() => {
              const socialLinks: PlatformSocialLinks =
                settingsDraft.socialLinks || DEFAULT_PLATFORM_SOCIAL_LINKS;
              const updateSocialField = (
                key: SocialPlatformKey,
                patch: Partial<{ value: string; visible: boolean }>
              ) => {
                const currentEntry = socialLinks[key] || { value: '', visible: true };
                setSettingsDraft({
                  ...settingsDraft,
                  socialLinks: {
                    ...socialLinks,
                    [key]: {
                      ...currentEntry,
                      ...patch,
                    },
                  },
                });
              };

              return (
                <form
                  id="owner-social-links-section"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void applySettingsUpdate(
                      settingsDraft,
                      'تم حفظ وتحديث حسابات التواصل الاجتماعي للمنصة بنجاح.'
                    );
                  }}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-light-outline-variant pb-3">
                    <div>
                      <h2 className="font-headline text-headline-sm text-light-on-surface">
                        حسابات التواصل الاجتماعي للمنصة
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        أضف روابط التواصل الرسمية وتحكم في إظهارها أو إخفائها في الصفحة الرئيسية وتذييل المنصة. يتم إخفاء أي قناة فارغة تلقائياً.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    {SOCIAL_PLATFORM_ORDER.map((channelKey) => {
                      const meta = SOCIAL_CHANNEL_META[channelKey];
                      const entry = socialLinks[channelKey] || { value: '', visible: true };
                      return (
                        <div
                          key={channelKey}
                          className="p-3.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="font-title text-title-sm"
                              style={{ color: meta.brandColor }}
                            >
                              {meta.label}
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={entry.visible}
                              onClick={() =>
                                updateSocialField(channelKey, { visible: !entry.visible })
                              }
                              className={`min-h-[34px] px-3 py-1 rounded-md border font-label text-label-sm cursor-pointer transition-colors ${
                                entry.visible
                                  ? 'border-light-secondary bg-light-secondary-container text-light-on-secondary-container'
                                  : 'border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant'
                              }`}
                            >
                              {entry.visible ? 'ظاهر' : 'مخفي'}
                            </button>
                          </div>

                          <input
                            type={meta.inputType}
                            dir={meta.dir}
                            value={entry.value}
                            onChange={(e) =>
                              updateSocialField(channelKey, { value: e.target.value })
                            }
                            placeholder={meta.placeholder}
                            className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right font-body text-body-md focus:border-light-primary focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      اترك الحقل فارغاً أو بدّل الحالة إلى &quot;مخفي&quot; لإخفاء الأيقونة من الواجهة العامة فوراً.
                    </span>
                    <button
                      type="submit"
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        share
                      </span>
                      <span>حفظ حسابات التواصل الاجتماعي</span>
                    </button>
                  </div>
                </form>
              );
            })()}

            {/* Hero Announcements / Slider CRUD */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
              <div className="border-b border-light-outline-variant pb-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة الإعلانات والعروض الترويجية (Hero Slider)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تظهر الشرائح المفعلة مباشرة في شريط الإعلانات التفاعلي بالصفحة الرئيسية للمنصة.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSaveAnnouncement(e)}
                className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-primary">
                    {annForm.id ? 'تعديل الإعلان المحدد' : 'إضافة إعلان أو عرض ترويجي جديد'}
                  </span>
                  {annForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setAnnForm({
                          id: '',
                          title: '',
                          subtitle: '',
                          badgeText: 'عرض خاص',
                          ctaLabel: 'اشترك الآن',
                          ctaTarget: '#subscription-plans',
                          imageUrl: '/src/assets/images/school_campus_hero_1796497465407.jpg',
                          order: announcements.length + 1,
                          active: true,
                        })
                      }
                      className="font-label text-label-sm text-error cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">عنوان الإعلان *</span>
                    <input
                      type="text"
                      required
                      value={annForm.title}
                      onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                      placeholder="مثال: خصم 20% للاشتراك السنوي للمدارس الجديدة"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">وسم مختصر (اختياري)</span>
                    <input
                      type="text"
                      value={annForm.badgeText}
                      onChange={(e) => setAnnForm({ ...annForm, badgeText: e.target.value })}
                      placeholder="مثال: عرض ترويجي"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>

                  <label className="flex flex-col gap-1 md:col-span-2">
                    <span className="font-label text-label-sm">نص الإعلان التفصيلي *</span>
                    <input
                      type="text"
                      required
                      value={annForm.subtitle}
                      onChange={(e) => setAnnForm({ ...annForm, subtitle: e.target.value })}
                      placeholder="اشرح تفاصيل العرض أو الإعلان للزوار"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">نص الزر</span>
                    <input
                      type="text"
                      value={annForm.ctaLabel}
                      onChange={(e) => setAnnForm({ ...annForm, ctaLabel: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">وجهة الزر في الصفحة</span>
                    <select
                      value={annForm.ctaTarget}
                      onChange={(e) =>
                        setAnnForm({
                          ...annForm,
                          ctaTarget: e.target.value as PlatformAnnouncement['ctaTarget'],
                        })
                      }
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="#lookup-section">قسم البحث عن النتائج</option>
                      <option value="#subscription-plans">قسم باقات الاشتراك</option>
                      <option value="#school-registration">نموذج تسجيل مدرسة جديدة</option>
                      <option value="#honor-roll-leaderboard">قسم لوحة الشرف والأوائل</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">صورة خلفية جاهزة</span>
                    <select
                      value={
                        annForm.imageUrl.startsWith('data:')
                          ? 'custom'
                          : annForm.imageUrl
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          setAnnForm({ ...annForm, imageUrl: e.target.value });
                        }
                      }}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="/src/assets/images/school_campus_hero_1796497465407.jpg">
                        الحرم التعليمي الحديث
                      </option>
                      <option value="/src/assets/images/school_science_lab_1796497466613.jpg">
                        المختبرات والفصول الافتراضية
                      </option>
                      <option value="/src/assets/images/school_awards_ceremony_1796497466681.jpg">
                        حفل تكريم الأوائل
                      </option>
                      {annForm.imageUrl.startsWith('data:') && (
                        <option value="custom">صورة مرفوعة مخصصة</option>
                      )}
                    </select>
                  </label>

                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">أو رفع صورة مخصصة (PNG/JPG)</span>
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:border-light-primary cursor-pointer">
                        <span>اختر صورة الإعلان</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleAnnImageUpload}
                          className="sr-only"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 font-label text-label-sm">
                        <span>الترتيب:</span>
                        <input
                          type="number"
                          min={1}
                          value={annForm.order}
                          onChange={(e) => setAnnForm({ ...annForm, order: Number(e.target.value) || 1 })}
                          className="w-16 px-2 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
                  >
                    {annForm.id ? 'حفظ تعديلات الإعلان' : 'إضافة الإعلان إلى الواجهة'}
                  </button>
                </div>
              </form>

              <div className="divide-y divide-light-outline-variant">
                {announcements.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-16 h-12 rounded object-cover border border-light-outline-variant shrink-0"
                        />
                      )}
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-light-on-surface">
                          <span className="tabular-nums text-light-primary">#{item.order}</span> · {item.title}
                        </span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {item.subtitle}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleAnnouncement(item)}
                        className={`px-3 py-1.5 rounded-lg border font-label text-label-sm cursor-pointer ${
                          item.active
                            ? 'border-light-secondary text-light-secondary'
                            : 'border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {item.active ? 'مفعل' : 'متوقف'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAnnForm({
                            id: item.id,
                            title: item.title,
                            subtitle: item.subtitle,
                            badgeText: item.badgeText || '',
                            ctaLabel: item.ctaLabel,
                            ctaTarget: item.ctaTarget,
                            imageUrl:
                              item.imageUrl ||
                              '/src/assets/images/school_campus_hero_1796497465407.jpg',
                            order: item.order,
                            active: item.active,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(item.id)}
                        className="px-3 py-1.5 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeNav === 'billing' && (
          <div className="flex flex-col gap-gutter-xl">
            {/* Subscription Plans Management */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
              <div className="border-b border-light-outline-variant pb-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة باقات الاشتراك والمميزات
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تظهر الباقات المفعلة للزوار في الصفحة الرئيسية ونموذج تسجيل المدارس الجديدة.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSavePlan(e)}
                className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-primary">
                    {planForm.id ? `تعديل باقة (${planForm.name})` : 'إنشاء باقة اشتراك جديدة'}
                  </span>
                  {planForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlanForm({
                          id: '',
                          name: '',
                          targetAudience: '',
                          badgeText: '',
                          priceSar: '2000',
                          durationLabel: 'شهري',
                          maxStudents: '800',
                          unlimitedStudents: false,
                          featuresText: '',
                          highlighted: false,
                          active: true,
                        })
                      }
                      className="font-label text-label-sm text-error cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">اسم الباقة *</span>
                    <input
                      type="text"
                      required
                      value={planForm.name}
                      onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                      placeholder="مثال: باقة التميز"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">
                      {isEn ? `Price (${currencySymbol}) *` : `السعر (${currencySymbol}) *`}
                    </span>
                    <input
                      type="number"
                      min={0}
                      required
                      value={planForm.priceSar}
                      onChange={(e) => setPlanForm({ ...planForm, priceSar: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">دورة الفوترة</span>
                    <select
                      value={planForm.durationLabel}
                      onChange={(e) =>
                        setPlanForm({ ...planForm, durationLabel: e.target.value as PlanDurationLabel })
                      }
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="شهري">شهري</option>
                      <option value="فصلي">فصلي</option>
                      <option value="سنوي">سنوي</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">الحد الأقصى للطلاب</span>
                    <input
                      type="number"
                      min={10}
                      required={!planForm.unlimitedStudents}
                      disabled={planForm.unlimitedStudents}
                      value={planForm.unlimitedStudents ? '100000' : planForm.maxStudents}
                      onChange={(e) => setPlanForm({ ...planForm, maxStudents: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums disabled:opacity-50"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">الفئة المستهدفة (اختياري)</span>
                    <input
                      type="text"
                      value={planForm.targetAudience}
                      onChange={(e) => setPlanForm({ ...planForm, targetAudience: e.target.value })}
                      placeholder="مثال: للمدارس الأهلية المتوسطة (حتى 500 طالب)"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">شارة التمييز (اختياري)</span>
                    <input
                      type="text"
                      value={planForm.badgeText}
                      onChange={(e) => setPlanForm({ ...planForm, badgeText: e.target.value })}
                      placeholder="مثال: الأكثر طلباً ⭐"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
                    <span className="font-label text-label-sm">مميزات الباقة (ميزة في كل سطر)</span>
                    <textarea
                      rows={3}
                      value={planForm.featuresText}
                      onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })}
                      placeholder={'استعلام النتائج العام وبوابة المدرسة\nفصول افتراضية بالسبورة التفاعلية\nنسخ احتياطي سحابي عبر Google Drive'}
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-label text-label-sm">
                      <input
                        type="checkbox"
                        checked={planForm.highlighted}
                        onChange={(e) => setPlanForm({ ...planForm, highlighted: e.target.checked })}
                        className="w-4 h-4 rounded text-light-primary"
                      />
                      <span>تمييز كباقة &quot;الأكثر طلباً&quot; في الرئيسية</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-label text-label-sm">
                      <input
                        type="checkbox"
                        checked={planForm.unlimitedStudents}
                        onChange={(e) => setPlanForm({ ...planForm, unlimitedStudents: e.target.checked })}
                        className="w-4 h-4 rounded text-light-primary"
                      />
                      <span>عدد طلاب غير محدود</span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
                  >
                    {planForm.id ? 'تحديث الباقة' : 'إضافة الباقة'}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                {subscriptionPlans.map((tier) => (
                  <div
                    key={tier.id}
                    className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col justify-between gap-gutter-sm"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-title-lg text-light-primary">{tier.name}</span>
                        <span className={`font-label text-label-sm ${tier.active ? 'text-light-secondary' : 'text-error'}`}>
                          {tier.active ? 'مفعلة' : 'مخفية'}
                        </span>
                      </div>
                      {tier.targetAudience && (
                        <span className="font-body text-body-sm text-light-on-surface-variant">
                          {tier.targetAudience}
                        </span>
                      )}
                      <span className="font-headline text-headline-sm text-light-secondary tabular-nums">
                        {formatMoney(tier.priceSar)} / {localizeDuration(tier.durationLabel)}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                        {tier.unlimitedStudents || tier.maxStudents >= 10000
                          ? 'عدد طلاب غير محدود'
                          : `حتى ${tier.maxStudents.toLocaleString('en-US')} طالب`}{' '}
                        · {tier.features.length} ميزة
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-light-outline-variant">
                      <button
                        type="button"
                        onClick={() =>
                          setPlanForm({
                            id: tier.id,
                            name: tier.name,
                            targetAudience: tier.targetAudience || '',
                            badgeText: tier.badgeText || '',
                            priceSar: String(tier.priceSar),
                            durationLabel: tier.durationLabel,
                            maxStudents: String(tier.maxStudents),
                            unlimitedStudents: Boolean(tier.unlimitedStudents),
                            featuresText: tier.features.join('\n'),
                            highlighted: Boolean(tier.highlighted),
                            active: tier.active,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-primary cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePlanActive(tier)}
                        className="px-2.5 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer"
                      >
                        {tier.active ? 'إخفاء' : 'تفعيل'}
                      </button>
                      {subscriptionPlans.length > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeletePlan(tier.id)}
                          className="px-2.5 py-1 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer"
                        >
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Payment Methods CRUD */}
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
              <div className="border-b border-light-outline-variant pb-2">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إدارة طرق الدفع والتحويل المالي
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  حدّد الحسابات البنكية والمحافظ الإلكترونية وخيارات الدفع النقدي الظاهرة عند تسجيل مدرسة جديدة.
                </p>
              </div>

              <form
                onSubmit={(e) => void handleSavePaymentMethod(e)}
                className="p-gutter-md rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-title text-title-md text-light-primary">
                    {pmForm.id ? 'تعديل طريقة الدفع' : 'إضافة طريقة دفع جديدة'}
                  </span>
                  {pmForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setPmForm({
                          id: '',
                          type: 'تحويل بنكي',
                          title: '',
                          accountNumber: '',
                          beneficiaryName: '',
                          instructions: '',
                          active: true,
                        })
                      }
                      className="font-label text-label-sm text-error cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">النوع</span>
                    <select
                      value={pmForm.type}
                      onChange={(e) =>
                        setPmForm({ ...pmForm, type: e.target.value as PaymentMethodType })
                      }
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    >
                      <option value="تحويل بنكي">تحويل بنكي</option>
                      <option value="محفظة إلكترونية">محفظة إلكترونية</option>
                      <option value="دفع نقدي">دفع نقدي</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">اسم البنك / الوسيلة *</span>
                    <input
                      type="text"
                      required
                      value={pmForm.title}
                      onChange={(e) => setPmForm({ ...pmForm, title: e.target.value })}
                      placeholder="مثال: بنك اليمن والكويت / الكريمي جوال"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">رقم الحساب / الآيبان / المحفظة *</span>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={pmForm.accountNumber}
                      onChange={(e) => setPmForm({ ...pmForm, accountNumber: e.target.value })}
                      placeholder="YE... / 77..."
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-right tabular-nums"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">اسم المستفيد</span>
                    <input
                      type="text"
                      value={pmForm.beneficiaryName}
                      onChange={(e) => setPmForm({ ...pmForm, beneficiaryName: e.target.value })}
                      placeholder="شركة منصة نجاح للأنظمة التعليمية"
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">تعليمات الدفع للمدرسة</span>
                    <input
                      type="text"
                      value={pmForm.instructions}
                      onChange={(e) => setPmForm({ ...pmForm, instructions: e.target.value })}
                      placeholder="أرفق صورة الإيصال وأدخل رقم المرجع..."
                      className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary cursor-pointer"
                  >
                    {pmForm.id ? 'تحديث وسيلة الدفع' : 'إضافة وسيلة الدفع'}
                  </button>
                </div>
              </form>

              <div className="divide-y divide-light-outline-variant">
                {paymentMethods.map((pm) => (
                  <div key={pm.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-title text-title-md text-light-on-surface">
                        [{pm.type}] {pm.title}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        الحساب: <code dir="ltr" className="font-mono text-light-primary">{pm.accountNumber}</code> · المستفيد: {pm.beneficiaryName}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleTogglePaymentMethod(pm)}
                        className={`px-3 py-1.5 rounded-lg border font-label text-label-sm cursor-pointer ${
                          pm.active
                            ? 'border-light-secondary text-light-secondary'
                            : 'border-light-outline-variant text-light-on-surface-variant'
                        }`}
                      >
                        {pm.active ? 'مفعلة' : 'معطلة'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPmForm({
                            id: pm.id,
                            type: pm.type,
                            title: pm.title,
                            accountNumber: pm.accountNumber,
                            beneficiaryName: pm.beneficiaryName,
                            instructions: pm.instructions,
                            active: pm.active,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm cursor-pointer"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePaymentMethod(pm.id)}
                        className="px-3 py-1.5 rounded-lg border border-error text-error font-label text-label-sm cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">فواتير واشتراكات المدارس</h2>

              {/* Mobile Stacked Cards (360px+) */}
              <div className="md:hidden flex flex-col gap-2.5">
                {schools.map((s) => (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-title text-title-md text-light-on-surface">{s.name}</span>
                      <span className={`font-label text-label-sm shrink-0 ${s.status === 'active' ? 'text-light-secondary' : 'text-error'}`}>
                        {s.status === 'active' ? 'مدفوعة' : 'معلق'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-body-sm font-body">
                      <span className="text-light-on-surface-variant">الباقة: {s.plan}</span>
                      <span className="font-label text-light-primary tabular-nums">
                        {formatMoney(s.monthlyRevenueSar)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block w-full overflow-x-auto rounded-lg border border-light-outline-variant">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-3 font-label text-label-md">المدرسة</th>
                      <th className="px-gutter-md py-3 font-label text-label-md">الباقة</th>
                      <th className="px-gutter-md py-3 font-label text-label-md">الاشتراك الشهري</th>
                      <th className="px-gutter-md py-3 font-label text-label-md">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {schools.map((s) => (
                      <tr key={s.id}>
                        <td className="px-gutter-md py-3 font-title text-title-md">{s.name}</td>
                        <td className="px-gutter-md py-3 font-body text-body-md">{s.plan}</td>
                        <td className="px-gutter-md py-3 font-label text-label-md tabular-nums">
                          {formatMoney(s.monthlyRevenueSar)}
                        </td>
                        <td className="px-gutter-md py-3 font-label text-label-sm">
                          <span className={s.status === 'active' ? 'text-light-secondary' : 'text-error'}>
                            {s.status === 'active' ? 'مدفوعة' : 'معلق'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {activeNav === 'domains' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface">النطاقات الفرعية المخصصة للمدارس</h2>
            <div className="divide-y divide-light-outline-variant">
              {schools.map((s) => (
                <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-title text-title-md">{s.name}</span>
                  <div className="flex items-center gap-gutter-md">
                    <span dir="ltr" className="font-body text-body-md text-light-primary">
                      https://{s.subdomain}
                    </span>
                    {onOpenSchoolSite && (
                      <button
                        type="button"
                        onClick={() => onOpenSchoolSite(s.subdomain.split('.')[0] || s.id)}
                        className="px-3 py-1 rounded-lg border border-light-outline-variant font-label text-label-sm text-light-secondary hover:bg-light-secondary-container cursor-pointer"
                      >
                        فتح صفحة المدرسة
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeNav === 'reset-requests' && (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant pb-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  إشعارات وطلبات استعادة كلمة مرور مدراء المدارس
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  تصل هذه الإشعارات عند ضغط مدير المدرسة على "نسيت كلمة المرور؟" في بوابة الدخول، وتتيح لك إصدار كلمة مرور مؤقتة تجبر المدير على تغييرها فور دخوله.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshOwnerDashboard()}
                className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-low cursor-pointer"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">refresh</span>
                <span>تحديث الإشعارات</span>
              </button>
            </div>

            {passwordResetRequests.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-gutter-sm text-light-on-surface-variant">
                <span className="material-symbols-outlined text-headline-lg text-light-outline" aria-hidden="true">
                  notifications_none
                </span>
                <span className="font-title text-title-md text-light-on-surface">
                  لا توجد طلبات استعادة كلمة مرور حالياً
                </span>
                <p className="font-body text-body-sm max-w-md">
                  عندما يطلب أحد مدراء المدارس إعادة تعيين كلمة المرور عبر صفحة تسجيل الدخول سيظهر الإشعار هنا فوراً.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant">
                {passwordResetRequests.map((reqItem) => {
                  const statusLabel =
                    reqItem.status === 'pending'
                      ? 'بانتظار إصدار كلمة مرور مؤقتة'
                      : reqItem.status === 'issued'
                        ? 'تم إصدار كلمة مرور مؤقتة — بانتظار تعيين المدير كلمة مرور جديدة'
                        : reqItem.status === 'completed'
                          ? 'مكتمل — قام المدير بتغيير كلمة المرور بنجاح'
                          : 'مغلق / مرفوض';
                  const statusTone =
                    reqItem.status === 'pending'
                      ? 'text-error'
                      : reqItem.status === 'completed'
                        ? 'text-light-secondary'
                        : reqItem.status === 'issued'
                          ? 'text-light-primary'
                          : 'text-light-on-surface-variant';

                  return (
                    <div
                      key={reqItem.id}
                      className="py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
                    >
                      <div className="flex flex-col gap-1">
                        <span className="font-title text-title-md text-light-on-surface">
                          {reqItem.schoolName} — {reqItem.principalName}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-light-on-surface-variant">
                          <span dir="ltr">{reqItem.principalIdentifier}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">تاريخ الطلب: {reqItem.requestedAt}</span>
                          {reqItem.issuedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">تاريخ المعالجة: {reqItem.issuedAt}</span>
                            </>
                          )}
                          {reqItem.completedAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">اكتمل التغيير: {reqItem.completedAt}</span>
                            </>
                          )}
                        </div>
                        {reqItem.note && (
                          <p className="font-body text-body-sm text-light-on-surface">
                            ملاحظة المدير: {reqItem.note}
                          </p>
                        )}
                        <span className={`font-label text-label-sm ${statusTone}`}>
                          {statusLabel}
                        </span>
                      </div>

                      {reqItem.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-gutter-xs shrink-0">
                          <button
                            type="button"
                            disabled={resetActionBusy}
                            onClick={() => {
                              setErrorBanner('');
                              setTempPasswordInput('');
                              setActiveResetRequest(reqItem);
                            }}
                            className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary disabled:opacity-50 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                              lock_reset
                            </span>
                            <span>إصدار كلمة مرور مؤقتة</span>
                          </button>
                          <button
                            type="button"
                            disabled={resetActionBusy}
                            onClick={() => void handleDismissResetRequest(reqItem)}
                            className="px-gutter-md py-2 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-low disabled:opacity-50 cursor-pointer"
                          >
                            إغلاق الطلب
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeNav === 'access' && (
          <div className="flex flex-col gap-gutter-lg">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    حسابات إدارة المنصة السحابية (مشرفو المنصة فقط)
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    لا تظهر هنا حسابات مدراء المدارس أو المعلمين أو الطلاب حفاظاً على استقلالية وخصوصية كل مدرسة.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOwnerModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-gutter-md py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
                  <span>إضافة مشرف منصة</span>
                </button>
              </div>

              {/* Mobile Stacked Admin Cards (360px+) */}
              <div className="md:hidden flex flex-col gap-3">
                {ownerUsers.map((u) => (
                  <div
                    key={u.id}
                    className="p-3.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-md text-light-on-surface truncate">{u.name}</span>
                        <span className="font-body text-body-sm text-light-on-surface-variant">{u.title}</span>
                        <span dir="ltr" className="font-body text-body-sm text-light-primary text-right truncate">
                          {u.identifier}
                        </span>
                      </div>
                      <span className={`font-label text-label-sm shrink-0 ${u.status === 'active' ? 'text-light-secondary' : 'text-error'}`}>
                        {u.status === 'active' ? 'نشط' : 'معلق'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
                      <input
                        type="password"
                        value={passwordDrafts[u.id] || ''}
                        onChange={(e) =>
                          setPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                        }
                        placeholder="كلمة مرور جديدة (8+ أحرف)"
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest text-body-sm"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateOwnerUser(
                              u.id,
                              { status: u.status === 'active' ? 'suspended' : 'active' },
                              `تم تحديث حالة الحساب (${u.name}).`
                            )
                          }
                          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm cursor-pointer"
                        >
                          {u.status === 'active' ? 'تعليق' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const pw = (passwordDrafts[u.id] || '').trim();
                            if (pw.length < 8) {
                              const msg =
                                'كلمة مرور مشرف المنصة يجب أن لا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.';
                              setErrorBanner(msg);
                              emitSaveFeedback('error', msg);
                              return;
                            }
                            void handleUpdateOwnerUser(
                              u.id,
                              { password: pw },
                              `تم تحديث كلمة مرور (${u.name}) وتجديد الجلسة.`
                            );
                          }}
                          className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                        >
                          حفظ كلمة المرور
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block w-full overflow-x-auto rounded-lg border border-light-outline-variant">
                <table className="w-full text-right border-collapse">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th className="px-3 py-3 font-label text-label-md">الاسم والمسمى</th>
                      <th className="px-3 py-3 font-label text-label-md">البريد</th>
                      <th className="px-3 py-3 font-label text-label-md">الحالة</th>
                      <th className="px-3 py-3 font-label text-label-md">إدارة الحساب</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {ownerUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-light-surface-container-low">
                        <td className="px-3 py-3">
                          <div className="font-title text-title-md">{u.name}</div>
                          <div className="font-body text-body-sm text-light-on-surface-variant">{u.title}</div>
                        </td>
                        <td dir="ltr" className="px-3 py-3 font-body text-body-sm text-right">
                          {u.identifier}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`font-label text-label-sm ${u.status === 'active' ? 'text-light-secondary' : 'text-error'}`}>
                            {u.status === 'active' ? 'نشط' : 'معلق'}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleUpdateOwnerUser(
                                  u.id,
                                  { status: u.status === 'active' ? 'suspended' : 'active' },
                                  `تم تحديث حالة الحساب (${u.name}).`
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer"
                            >
                              {u.status === 'active' ? 'تعليق' : 'تفعيل'}
                            </button>
                            <input
                              type="password"
                              value={passwordDrafts[u.id] || ''}
                              onChange={(e) =>
                                setPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                              }
                              placeholder="كلمة مرور جديدة (8+)"
                              className="w-40 px-2 py-1.5 rounded-lg border border-light-outline-variant text-body-sm"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const pw = (passwordDrafts[u.id] || '').trim();
                                if (pw.length < 8) {
                                  const msg =
                                    'كلمة مرور مشرف المنصة يجب أن لا تقل عن 8 أحرف وتحتوي حروفاً وأرقاماً.';
                                  setErrorBanner(msg);
                                  emitSaveFeedback('error', msg);
                                  return;
                                }
                                void handleUpdateOwnerUser(
                                  u.id,
                                  { password: pw },
                                  `تم تحديث كلمة مرور (${u.name}) وتجديد الجلسة.`
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                            >
                              حفظ
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                سجل التدقيق الأمني على مستوى المنصة
              </h2>
              <div className="divide-y divide-light-outline-variant">
                {securityAuditLogs.map((log) => (
                  <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-light-on-surface">{log.action}</span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">{log.detail}</span>
                    </div>
                    <div className="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant">
                      <span dir="ltr">{log.actorIdentifier}</span>
                      <span>·</span>
                      <span className="tabular-nums">{log.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeNav === 'settings' && (
          <div className="flex flex-col gap-gutter-lg">
            <AIChatSettingsPanel scope="platform" token={token} />

            <CloudPersistenceCard
              token={token}
              scope={{ role: 'owner' }}
              onRestored={refreshOwnerDashboard}
            />

            {/* Owner-Only Demo Data & Launch Reset Control Card */}
            <section
              id="demo-data-management"
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                      cleaning_services
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <h2 className="font-headline text-headline-sm text-light-on-surface">
                      إدارة البيانات التجريبية وتهيئة الإطلاق (Demo Data &amp; Launch Reset)
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      تحكم في السجلات التجريبية اليمنية المميزة بوسم <code className="font-mono text-xs px-1 py-0.5 rounded bg-light-surface-container-low">isDemo</code> فقط — لا يؤثر الحذف على حساب المالك أو المدارس والبيانات المضافة يدوياً أو الباقات.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface whitespace-nowrap self-start sm:self-center tabular-nums">
                  إجمالي السجلات الوهمية النشطة: <strong>{data.demoDataCounts?.total ?? 0}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'مدارس تجريبية', value: data.demoDataCounts?.schools ?? 0, icon: 'domain' },
                  { label: 'طلاب تجريبيون', value: data.demoDataCounts?.students ?? 0, icon: 'school' },
                  { label: 'حسابات تجريبية', value: data.demoDataCounts?.users ?? 0, icon: 'group' },
                  { label: 'إعلانات المنصة', value: data.demoDataCounts?.announcements ?? 0, icon: 'campaign' },
                  { label: 'سجلات مالية', value: data.demoDataCounts?.financeRecords ?? 0, icon: 'payments' },
                  { label: 'أخبار مدرسية', value: data.demoDataCounts?.news ?? 0, icon: 'newspaper' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3 rounded-lg bg-light-surface border border-light-outline-variant flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1 text-light-on-surface-variant">
                      <span className="font-label text-label-sm truncate">{stat.label}</span>
                      <span className="material-symbols-outlined text-title-sm shrink-0" aria-hidden="true">
                        {stat.icon}
                      </span>
                    </div>
                    <strong className="font-headline text-headline-sm text-light-on-surface tabular-nums">
                      {stat.value}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  disabled={demoActionBusy}
                  onClick={() => void handleRestoreDemoData()}
                  className="inline-flex items-center justify-center gap-2 px-gutter-md py-2.5 min-h-[42px] rounded-lg border border-light-primary text-light-primary font-label text-label-md hover:bg-light-primary-container transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    restart_alt
                  </span>
                  <span>إعادة توليد بيانات تجريبية للاختبار</span>
                </button>
                <button
                  type="button"
                  disabled={demoActionBusy || (data.demoDataCounts?.total ?? 0) === 0}
                  onClick={() => setPurgeDemoModalOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-gutter-md py-2.5 min-h-[42px] rounded-lg bg-error text-white font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    delete_sweep
                  </span>
                  <span>حذف جميع البيانات والسجلات الوهمية والبدء الفعلي</span>
                </button>
              </div>
            </section>

            <form onSubmit={(e) => void handleSaveSettings(e)} className="flex flex-col gap-gutter-lg">
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-2">
                1. الهوية السحابية والعام الدراسي وشريط الإعلانات
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">اسم المنصة</span>
                  <input
                    type="text"
                    value={settingsDraft.platformName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, platformName: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">العام الدراسي المرجعي</span>
                  <select
                    value={settingsDraft.activeAcademicYear}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, activeAcademicYear: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest tabular-nums"
                  >
                    {data.academicYears.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">الوصف الترحيبي للمنصة</span>
                  <input
                    type="text"
                    value={settingsDraft.platformTagline}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, platformTagline: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">بريد الدعم الفني</span>
                  <input
                    type="email"
                    dir="ltr"
                    value={settingsDraft.supportEmail}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">هاتف الدعم الموحد</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.supportPhone}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">خادم الفصول الافتراضية (LiveKit)</span>
                  <input
                    type="url"
                    dir="ltr"
                    value={settingsDraft.jitsiServerUrl}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, jitsiServerUrl: e.target.value })}
                    placeholder="wss://your-project.livekit.cloud"
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md">شريط الإعلانات العام</span>
                  <input
                    type="text"
                    value={settingsDraft.announcementBanner}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementBanner: e.target.value })}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant"
                  />
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">
                    عملة عرض الأسعار الافتراضية داخل لوحة الإدارة (العملة الأساسية: الريال اليمني ر.ي / YER)
                  </span>
                  <select
                    aria-label="عملة عرض الأسعار"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest max-w-sm"
                  >
                    {CURRENCY_ORDER.map((code) => {
                      const meta = CURRENCY_META[code];
                      return (
                        <option key={code} value={code}>
                          {lang === 'en' ? `${meta.labelEn} (${meta.symbolEn})` : `${meta.labelAr} (${meta.symbolAr})`}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label className="flex flex-col gap-1 md:col-span-2">
                  <span className="font-label text-label-md">
                    رابط ملف PDF مخصص للدليل التعريفي (اختياري — اتركه فارغاً لاستخدام مولّد الكتاب الإلكتروني المدمج)
                  </span>
                  <input
                    type="url"
                    dir="ltr"
                    value={settingsDraft.brochurePdfUrl || ''}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, brochurePdfUrl: e.target.value })
                    }
                    placeholder="https://example.com/najah-brochure.pdf"
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-right"
                  />
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    يُقبل فقط رابط يبدأ بـ https:// أو http:// — وعند تركه فارغاً يُفتح الدليل التفاعلي متعدد الصفحات بصيغة A4 تلقائياً.
                  </span>
                </label>

                <div className="md:col-span-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low/50 p-4 flex flex-col gap-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        التعليق الصوتي العربي للفيديو التعريفي في الواجهة الرئيسية (اختياري)
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface-variant">
                        ارفع ملف MP3 مسجّلاً في الاستوديو أو ضع رابطاً مباشراً — وعند تركه فارغاً يعمل التعليق الصوتي العربي المدمج تلقائياً (`ar-SA`).
                      </span>
                    </div>
                    {settingsDraft.promoVoiceoverUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettingsDraft({ ...settingsDraft, promoVoiceoverUrl: '' })
                        }
                        className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-white text-error text-xs font-semibold hover:bg-error-container cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-sm" aria-hidden="true">
                          delete
                        </span>
                        <span>إزالة والعودة للصوت المدمج</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="url"
                      dir="ltr"
                      value={settingsDraft.promoVoiceoverUrl || ''}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, promoVoiceoverUrl: e.target.value })
                      }
                      placeholder="https://example.com/najah-voiceover.mp3"
                      className="flex-1 px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-white text-right"
                    />
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:opacity-95 transition-opacity cursor-pointer shrink-0">
                      <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                        upload
                      </span>
                      <span>{voiceoverUploading ? 'جارٍ الرفع...' : 'رفع ملف MP3'}</span>
                      <input
                        type="file"
                        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
                        className="sr-only"
                        disabled={voiceoverUploading}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          if (file.size > 10 * 1024 * 1024) {
                            const msg = 'حجم الملف الصوتي يتجاوز الحد المسموح (10 ميجابايت).';
                            setErrorBanner(msg);
                            emitSaveFeedback('error', msg);
                            return;
                          }
                          setVoiceoverUploading(true);
                          setErrorBanner('');
                          try {
                            const dataUrl = await new Promise<string>((resolve, reject) => {
                              const reader = new FileReader();
                              reader.onload = () =>
                                resolve(typeof reader.result === 'string' ? reader.result : '');
                              reader.onerror = () => reject(new Error('تعذر قراءة الملف الصوتي.'));
                              reader.readAsDataURL(file);
                            });
                            const res = await apiFetch<{
                              ok: boolean;
                              promoVoiceoverUrl: string;
                              platformSettings: PlatformSettings;
                            }>(
                              '/api/owner/voiceover-upload',
                              {
                                method: 'POST',
                                body: JSON.stringify({ fileName: file.name, dataUrl }),
                              },
                              token
                            );
                            setSettingsDraft({
                              ...settingsDraft,
                              promoVoiceoverUrl: res.promoVoiceoverUrl,
                            });
                            setNoticeText('تم رفع ملف التعليق الصوتي MP3 وتفعيله على الفيديو التعريفي.');
                            emitSaveFeedback('success', 'تم رفع وتفعيل ملف التعليق الصوتي بنجاح.');
                          } catch (err) {
                            const msg =
                              err instanceof Error
                                ? err.message
                                : 'تعذر رفع ملف التعليق الصوتي.';
                            setErrorBanner(msg);
                            emitSaveFeedback('error', msg);
                          } finally {
                            setVoiceoverUploading(false);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
              <h2 className="font-headline text-headline-sm text-light-on-surface border-b border-light-outline-variant pb-2">
                2. قواعد التقييم الموحدة وبوابات الخدمة
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">أعمال السنة (فصل)</span>
                  <input
                    type="number"
                    min={5}
                    max={40}
                    value={settingsDraft.maxCourseworkPerTerm}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        maxCourseworkPerTerm: Number(e.target.value) || 20,
                      })
                    }
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الاختبار (فصل)</span>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    value={settingsDraft.maxExamPerTerm}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        maxExamPerTerm: Number(e.target.value) || 30,
                      })
                    }
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-error">حد النجاح الأدنى</span>
                  <input
                    type="number"
                    min={1}
                    max={settingsDraft.maxCourseworkPerTerm + settingsDraft.maxExamPerTerm}
                    value={settingsDraft.termPassThreshold}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        termPassThreshold: Number(e.target.value) || 25,
                      })
                    }
                    className="px-gutter-md py-2.5 rounded-lg border border-error tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">ترتيب الشهادة (1–N)</span>
                  <input
                    type="number"
                    min={3}
                    max={10}
                    value={settingsDraft.honorRollTopCount}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        honorRollTopCount: Number(e.target.value) || 10,
                      })
                    }
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">أوائل الرئيسية/صف</span>
                  <input
                    type="number"
                    min={3}
                    max={10}
                    value={settingsDraft.homeLeaderboardLimit}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        homeLeaderboardLimit: Number(e.target.value) || 5,
                      })
                    }
                    className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant tabular-nums"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => void handleResetDemoData()}
                  className="px-gutter-md py-2.5 rounded-lg border border-error text-error font-label text-label-md hover:bg-error-container cursor-pointer"
                >
                  استعادة الإعدادات الافتراضية
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                >
                  حفظ إعدادات المنصة
                </button>
              </div>
            </section>
          </form>
          </div>
        )}
      </DashboardShell>

      {/* Add School + One-Time Principal Provisioning Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg text-light-on-surface">
                إضافة مدرسة وتعيين حساب مديرها (مرة واحدة)
              </h2>
              <button type="button" onClick={() => setAddModalOpen(false)} className="cursor-pointer p-1">
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>

            <form onSubmit={(e) => void handleCreateSchool(e)} className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="p-3 rounded-lg bg-light-primary-container text-light-on-primary-container font-body text-body-sm">
                يُنشأ حساب مدير المدرسة لمرة واحدة عند تأسيس المدرسة. سيُجبر المدير على تغيير كلمة المرور عند أول دخول ولن يملك مالك المنصة أي وصول لحسابه أو لبيانات مدرسته.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="font-label text-label-sm">اسم المدرسة *</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="مثال: مدارس الإبداع الأهلية"
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">النطاق الفرعي *</span>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newSubdomain}
                    onChange={(e) => setNewSubdomain(e.target.value)}
                    placeholder="ibdaa.najah-edu.sa"
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant text-right min-h-[42px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">الباقة</span>
                  <select
                    value={newPlan}
                    onChange={(e) => setNewPlan(e.target.value as SubscriptionPlan)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest min-h-[42px]"
                  >
                    <option value="الأساسية">الأساسية</option>
                    <option value="المتقدمة">المتقدمة</option>
                    <option value="المؤسسية">المؤسسية</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm">السعة المتعاقد عليها (طالب)</span>
                  <input
                    type="number"
                    min={50}
                    value={newCount}
                    onChange={(e) => setNewCount(e.target.value)}
                    className="px-3 py-2.5 rounded-lg border border-light-outline-variant tabular-nums min-h-[42px]"
                  />
                </label>
              </div>

              <div className="border-t border-light-outline-variant pt-gutter-sm flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-light-primary">
                  حساب مدير المدرسة الأولي (تغيير كلمة المرور إجباري)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="font-label text-label-sm">اسم مدير المدرسة الكامل *</span>
                    <input
                      type="text"
                      required
                      value={principalName}
                      onChange={(e) => setPrincipalName(e.target.value)}
                      placeholder="أ. عبدالله بن محمد السالم"
                      className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">بريد / معرف المدير *</span>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={principalIdentifier}
                      onChange={(e) => setPrincipalIdentifier(e.target.value)}
                      placeholder="principal@ibdaa.najah-edu.sa"
                      className="px-3 py-2.5 rounded-lg border border-light-outline-variant text-right min-h-[42px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">كلمة المرور المبدئية (6+ أحرف) *</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={principalPassword}
                      onChange={(e) => setPrincipalPassword(e.target.value)}
                      placeholder="كلمة مرور مؤقتة لأول دخول"
                      className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant font-label text-label-md min-h-[40px] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary min-h-[40px] cursor-pointer"
                >
                  إنشاء المدرسة وحساب المدير
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Subscription Plan Modal */}
      {managedSchool && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg">تعديل باقة المدرسة</h2>
              <button type="button" onClick={() => setManagedSchool(null)} className="cursor-pointer p-1">
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-md">
              <span className="font-title text-title-md">{managedSchool.name}</span>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">الباقة</span>
                <select
                  value={schools.find((s) => s.id === managedSchool.id)?.plan || managedSchool.plan}
                  onChange={(e) => void handleUpdatePlan(managedSchool, e.target.value as SubscriptionPlan)}
                  className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest min-h-[42px]"
                >
                  <option value="الأساسية">الأساسية</option>
                  <option value="المتقدمة">المتقدمة</option>
                  <option value="المؤسسية">المؤسسية</option>
                </select>
              </label>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setManagedSchool(null)}
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md min-h-[40px] cursor-pointer"
                >
                  تم
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Co-Owner Platform Admin Modal */}
      {createOwnerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg">إضافة مشرف منصة سحابية</h2>
              <button type="button" onClick={() => setCreateOwnerModalOpen(false)} className="cursor-pointer p-1">
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleCreateOwnerAdmin(e)} className="p-gutter-lg flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">الاسم الكامل *</span>
                <input
                  type="text"
                  required
                  value={newOwnerForm.name}
                  onChange={(e) => setNewOwnerForm({ ...newOwnerForm, name: e.target.value })}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">البريد الإلكتروني *</span>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={newOwnerForm.identifier}
                  onChange={(e) => setNewOwnerForm({ ...newOwnerForm, identifier: e.target.value })}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant text-right min-h-[42px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">المسمى الوظيفي</span>
                <input
                  type="text"
                  value={newOwnerForm.title}
                  onChange={(e) => setNewOwnerForm({ ...newOwnerForm, title: e.target.value })}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">كلمة المرور (8 أحرف+) *</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newOwnerForm.password}
                  onChange={(e) => setNewOwnerForm({ ...newOwnerForm, password: e.target.value })}
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
                />
              </label>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOwnerModalOpen(false)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-sm min-h-[40px] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm min-h-[40px] cursor-pointer"
                >
                  إنشاء الحساب
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Temporary Password for School Principal Modal */}
      {activeResetRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg text-light-on-surface">
                إصدار كلمة مرور مؤقتة لمدير المدرسة
              </h2>
              <button
                type="button"
                onClick={() => setActiveResetRequest(null)}
                className="cursor-pointer p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>

            <form
              onSubmit={(e) => void handleIssueTempPassword(e)}
              className="p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="p-3 rounded-lg bg-light-primary-container text-light-on-primary-container font-body text-body-sm flex flex-col gap-1">
                <span className="font-title text-title-md">{activeResetRequest.schoolName}</span>
                <span className="break-words">
                  المدير: {activeResetRequest.principalName} (
                  <span dir="ltr">{activeResetRequest.principalIdentifier}</span>)
                </span>
                <span>
                  عند تسجيل دخول المدير بهذه الكلمة المؤقتة، سيُجبره النظام تلقائياً على إدخال كلمة مرور جديدة دائمة.
                </span>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">
                  كلمة المرور المؤقتة (اتركها فارغة للتوليد التلقائي الآمن)
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={tempPasswordInput}
                  onChange={(e) => setTempPasswordInput(e.target.value)}
                  placeholder="مثال: Tmp#2026School أو اتركه فارغاً"
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant text-right font-mono min-h-[42px]"
                />
              </label>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setActiveResetRequest(null)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-sm min-h-[40px] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={resetActionBusy}
                  className="px-gutter-lg py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm hover:bg-light-secondary disabled:opacity-50 min-h-[40px] cursor-pointer"
                >
                  {resetActionBusy ? 'جاري الإصدار...' : 'اعتماد وإصدار كلمة المرور المؤقتة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Receipt Preview Modal */}
      {previewReceiptReq && previewReceiptReq.receiptImageDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg text-light-on-surface">
                إيصال السداد — {previewReceiptReq.schoolName}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewReceiptReq(null)}
                className="cursor-pointer p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="text-body-sm font-body text-light-on-surface-variant break-words">
                مرجع التحويل: <code dir="ltr" className="font-mono text-light-primary">{previewReceiptReq.paymentReference}</code> · وسيلة الدفع: {previewReceiptReq.paymentMethodTitle}
              </div>
              <div className="rounded-lg border border-light-outline-variant overflow-hidden bg-light-surface max-h-[60vh] flex items-center justify-center">
                <img
                  src={previewReceiptReq.receiptImageDataUrl}
                  alt={`إيصال سداد ${previewReceiptReq.schoolName}`}
                  className="max-h-[58vh] w-auto object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject School Join Request Modal */}
      {rejectModalReq && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md my-auto max-h-[90vh] overflow-y-auto rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl">
            <header className="px-gutter-lg py-gutter-md bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between sticky top-0 z-10">
              <h2 className="font-title text-title-lg text-error">رفض طلب تسجيل المدرسة</h2>
              <button type="button" onClick={() => setRejectModalReq(null)} className="cursor-pointer p-1">
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>
            <form onSubmit={(e) => void handleRejectJoinRequest(e)} className="p-gutter-lg flex flex-col gap-gutter-md">
              <p className="font-body text-body-sm text-light-on-surface-variant">
                أنت على وشك رفض طلب انضمام <strong>{rejectModalReq.schoolName}</strong>. يمكنك كتابة سبب الرفض للسجل الإداري:
              </p>
              <input
                type="text"
                maxLength={240}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="مثال: تعذر التحقق من مرجع الحوالة البنكية"
                className="px-3 py-2.5 rounded-lg border border-light-outline-variant min-h-[42px]"
              />
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModalReq(null)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-sm min-h-[40px] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={joinBusyId === rejectModalReq.id}
                  className="px-gutter-lg py-2 rounded-lg bg-error text-white font-label text-label-sm disabled:opacity-50 min-h-[40px] cursor-pointer"
                >
                  تأكيد الرفض
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Safe Demo Data Purge */}
      {purgeDemoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="purge-demo-modal-title"
        >
          <div className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-xl overflow-hidden">
            <header className="px-gutter-lg py-gutter-md bg-error-container text-on-error-container flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  warning
                </span>
                <h2 id="purge-demo-modal-title" className="font-title text-title-md">
                  تأكيد حذف البيانات التجريبية وتهيئة الإطلاق
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPurgeDemoModalOpen(false)}
                aria-label="إغلاق"
                className="cursor-pointer p-1"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </header>
            <div className="p-gutter-lg flex flex-col gap-4">
              <p className="font-body text-body-md text-light-on-surface leading-relaxed">
                سيتم حذف جميع السجلات الوهمية المميزة بـ <code className="font-mono text-xs px-1 py-0.5 rounded bg-light-surface-container-low">isDemo</code> وعددها الإجمالي{' '}
                <strong className="tabular-nums">{data?.demoDataCounts?.total ?? 0}</strong> سجل (مدارس، طلاب، حسابات تجريبية، إعلانات، سجلات مالية، أخبار).
              </p>
              <div className="p-3 rounded-lg bg-success-container/60 border border-success/30 text-on-success-container font-body text-body-sm">
                <strong>البيانات المحمية ولن تُحذف:</strong> حساب مالك المنصة الرئيسي، جميع المدارس والطلاب والمستخدمين المضافين يدوياً، خطط الاشتراك، وإعدادات الهوية المخصصة لصفحة الهبوط.
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={demoActionBusy}
                  onClick={() => setPurgeDemoModalOpen(false)}
                  className="px-gutter-md py-2 rounded-lg border border-light-outline-variant font-label text-label-sm min-h-[40px] cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={demoActionBusy}
                  onClick={() => void handlePurgeDemoData()}
                  className="px-gutter-lg py-2 rounded-lg bg-error text-white font-label text-label-sm disabled:opacity-50 min-h-[40px] cursor-pointer"
                >
                  {demoActionBusy ? 'جاري التهيئة والحذف...' : 'نعم، احذف السجلات الوهمية فقط'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
