import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from './api/client';
import { ExamControlDashboard } from './components/ExamControlDashboard';
import { ForcePasswordChangeScreen } from './components/ForcePasswordChangeScreen';
import { LoginPage } from './components/LoginPage';
import { OwnerDashboard } from './components/OwnerDashboard';
import { ParentDashboard } from './components/ParentDashboard';
import { ResultsPortal } from './components/ResultsPortal';
import { SchoolPrincipalDashboard } from './components/SchoolPrincipalDashboard';
import { SchoolSubdomainSite } from './components/SchoolSubdomainSite';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { StudentDashboard } from './components/StudentDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ToastCenter } from './components/ToastCenter';
import { useLocale } from './contexts/LocaleContext';
import { initNativeBridge } from './utils/nativeBridge';
import type { AuthSession, ScreenView, UserRole } from './types';

const PROTECTED_ROLES: UserRole[] = [
  'student',
  'parent',
  'teacher',
  'control',
  'principal',
  'owner',
];

const ROLE_TITLES: Record<UserRole, string> = {
  student: 'لوحة الطالب',
  parent: 'بوابة ولي الأمر',
  teacher: 'لوحة المعلم',
  control: 'لوحة الكنترول',
  principal: 'لوحة مدير المدرسة',
  owner: 'لوحة مالك المنصة',
};

function getResetTokenFromLocation(): string {
  return new URLSearchParams(window.location.search).get('reset_token')?.trim() || '';
}

function parseRouteFromLocation(): { screen: ScreenView; schoolSlug: string } {
  if (getResetTokenFromLocation()) {
    return { screen: 'login', schoolSlug: '' };
  }
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  if (rawHash.startsWith('school/')) {
    const slug = decodeURIComponent(rawHash.slice('school/'.length).trim());
    if (slug) {
      return { screen: 'school-site', schoolSlug: slug };
    }
  }
  if (
    rawHash === 'portal' ||
    rawHash === 'login' ||
    rawHash === 'student' ||
    rawHash === 'parent' ||
    rawHash === 'teacher' ||
    rawHash === 'control' ||
    rawHash === 'principal' ||
    rawHash === 'owner'
  ) {
    return { screen: rawHash, schoolSlug: '' };
  }
  const querySchool = new URLSearchParams(window.location.search).get('school')?.trim();
  if (querySchool) {
    return { screen: 'school-site', schoolSlug: querySchool };
  }
  return { screen: 'portal', schoolSlug: '' };
}

function isProtectedScreen(screen: ScreenView): screen is UserRole {
  return (PROTECTED_ROLES as string[]).includes(screen);
}

export default function App() {
  const { dir, t, localizeRoleTitle, lang } = useLocale();
  // In-memory session synced with HttpOnly server session cookie across reloads
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(true);
  const initialRoute = parseRouteFromLocation();
  const [activeScreen, setActiveScreen] = useState<ScreenView>(initialRoute.screen);
  const [schoolSlug, setSchoolSlug] = useState<string>(initialRoute.schoolSlug);
  const [resetToken, setResetToken] = useState<string>(() => getResetTokenFromLocation());
  const [authNotice, setAuthNotice] = useState<string>('');
  const [forbiddenMessage, setForbiddenMessage] = useState<string>('');
  const [platformName, setPlatformName] = useState<string>('منصة نجاح التعليمية');
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);

  const navigate = useCallback((next: ScreenView) => {
    setActiveScreen(next);
    setForbiddenMessage('');
    if (next !== 'school-site') {
      setSchoolSlug('');
      const targetHash = `#/${next}`;
      const params = new URLSearchParams(window.location.search);
      if (params.has('school')) {
        params.delete('school');
        const nextSearch = params.toString();
        const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${targetHash}`;
        window.history.pushState(null, '', cleanUrl);
      } else if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    }
  }, []);

  const navigateToSchoolSite = useCallback((slug: string) => {
    const clean = slug.trim().replace(/\.najah-edu\.sa$/i, '');
    if (!clean) return;
    setSchoolSlug(clean);
    setActiveScreen('school-site');
    setForbiddenMessage('');
    const params = new URLSearchParams(window.location.search);
    params.set('school', clean);
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.pushState(null, '', nextUrl);
  }, []);

  useEffect(() => {
    apiFetch<{ platformName: string; maintenanceMode: boolean }>('/api/public/context')
      .then((ctx) => {
        setPlatformName(ctx.platformName);
        setMaintenanceMode(ctx.maintenanceMode);
      })
      .catch(() => {
        // fallback defaults already set
      });
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ user: AuthSession }>('/api/auth/me', {}, null, { silent: true })
      .then((res) => {
        if (!active || !res?.user) return;
        setToken('__cookie_session__');
        setSession(res.user);
        setActiveScreen((prevScreen) => {
          if (prevScreen === 'login' && !getResetTokenFromLocation()) {
            const targetHash = `#/${res.user.role}`;
            if (window.location.hash !== targetHash) {
              window.location.hash = targetHash;
            }
            return res.user.role;
          }
          return prevScreen;
        });
      })
      .catch(() => {
        // No active server cookie session
      })
      .finally(() => {
        if (active) setRestoringSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onRouteChange = () => {
      const parsed = parseRouteFromLocation();
      setResetToken(getResetTokenFromLocation());
      setActiveScreen(parsed.screen);
      setSchoolSlug(parsed.schoolSlug);
      setForbiddenMessage('');
    };
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, []);

  useEffect(() => {
    return initNativeBridge({
      onNavigatePortal: () => navigate('portal'),
    });
  }, [navigate]);

  const handleLoginSuccess = useCallback(
    (newToken: string, newSession: AuthSession) => {
      setToken(newToken);
      setSession(newSession);
      setAuthNotice('');
      setForbiddenMessage('');
      navigate(newSession.role);
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setSession(null);
    setAuthNotice('');
    setForbiddenMessage('');
    navigate('login');
    try {
      await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, currentToken, {
        silent: true,
      });
    } catch {
      // session already cleared locally
    }
  }, [token, navigate]);

  const clearResetTokenFromUrl = useCallback(() => {
    setResetToken('');
    const params = new URLSearchParams(window.location.search);
    if (params.has('reset_token')) {
      params.delete('reset_token');
      const nextSearch = params.toString();
      const cleanUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || '#/login'}`;
      window.history.replaceState(null, '', cleanUrl);
    }
  }, []);

  const handlePasswordResetComplete = useCallback(
    (message: string) => {
      clearResetTokenFromUrl();
      setToken(null);
      setSession(null);
      setForbiddenMessage('');
      setAuthNotice(message);
      navigate('login');
    },
    [clearResetTokenFromUrl, navigate]
  );

  const handleAuthError = useCallback(
    (status: number, message: string) => {
      if (status === 401) {
        setToken(null);
        setSession(null);
        setAuthNotice(message || 'انتهت جلسة الدخول. يرجى تسجيل الدخول مجدداً.');
        navigate('login');
      } else if (status === 403) {
        setForbiddenMessage(message || 'غير مصرح لك بالوصول إلى هذه الصفحة بهذه الصلاحية.');
      }
    },
    [navigate]
  );

  const isAuthenticated = Boolean(token && session);
  const mustChangePasswordGate = Boolean(isAuthenticated && session?.mustChangePassword);
  const needsAuthRedirect = !restoringSession && isProtectedScreen(activeScreen) && !isAuthenticated;
  const isRoleMismatch =
    !restoringSession &&
    isProtectedScreen(activeScreen) &&
    isAuthenticated &&
    session !== null &&
    session.role !== activeScreen;

  const effectiveNotice =
    authNotice ||
    (needsAuthRedirect ? t('app.authRequiredNotice') : '');

  const displayedPlatformName =
    lang === 'en' && platformName === 'منصة نجاح التعليمية' ? t('app.name') : platformName;

  return (
    <div dir={dir} className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Top Bar (hidden on unauthenticated public landing page to avoid duplicate navbars) */}
      {(activeScreen !== 'portal' || isAuthenticated) && (
      <div className="bg-dark-surface text-dark-on-surface border-b border-dark-outline-variant px-gutter-md py-2 no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="font-label text-label-sm text-dark-secondary whitespace-nowrap">
              {displayedPlatformName}
            </span>
            {session && (
              <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-dark-surface-container text-dark-on-surface-variant font-label text-label-sm whitespace-nowrap">
                <span className="material-symbols-outlined text-label-md" aria-hidden="true">verified_user</span>
                <span>
                  {session.name} ({localizeRoleTitle(session.role)})
                </span>
              </span>
            )}
          </div>

          <nav
            aria-label={lang === 'ar' ? 'التنقل العام والمصادق عليه' : 'Global navigation'}
            className="flex items-center gap-2 overflow-x-auto max-w-full"
          >
            <LanguageSwitcher variant="dark" compact />
            <PWAInstallButton variant="dark" compact />

            <button
              type="button"
              onClick={() => navigate('portal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change cursor-pointer ${
                activeScreen === 'portal'
                  ? 'bg-dark-primary text-dark-on-primary'
                  : 'text-dark-on-surface-variant hover:bg-dark-surface-container-low hover:text-dark-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">fact_check</span>
              <span>{t('app.resultsPortal')}</span>
            </button>

            {isAuthenticated && session ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate(session.role)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change cursor-pointer ${
                    activeScreen === session.role
                      ? 'bg-dark-primary text-dark-on-primary'
                      : 'text-dark-on-surface-variant hover:bg-dark-surface-container-low hover:text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">dashboard</span>
                  <span>
                    {t('app.myDashboard')} ({localizeRoleTitle(session.role)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 text-error-container hover:bg-error hover:text-on-error transition-colors duration-state-change cursor-pointer"
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">logout</span>
                  <span>{t('app.logout')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthNotice('');
                  navigate('login');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 transition-colors duration-state-change cursor-pointer ${
                  activeScreen === 'login' || needsAuthRedirect
                    ? 'bg-dark-primary text-dark-on-primary'
                    : 'text-dark-on-surface-variant hover:bg-dark-surface-container-low hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-label-lg" aria-hidden="true">lock</span>
                <span>{t('app.login')}</span>
              </button>
            )}
          </nav>
        </div>
      </div>
      )}

      {/* Maintenance Notice Banner if enabled */}
      {maintenanceMode && (
        <div
          role="status"
          className="bg-error-container text-on-error-container px-gutter-md py-2 text-center font-label text-label-sm no-print"
        >
          {t('app.maintenanceBanner')}
        </div>
      )}

      {/* Active Screen with Strict RBAC + Forced Password Change Gate */}
      <div className="flex-1">
        {restoringSession && (activeScreen === 'login' || isProtectedScreen(activeScreen)) && (
          <div className="min-h-[calc(100vh-80px)] flex items-center justify-center p-gutter-lg bg-light-surface">
            <div className="flex flex-col items-center gap-gutter-sm text-center">
              <span className="material-symbols-outlined text-headline-lg text-light-primary" aria-hidden="true">
                verified_user
              </span>
              <p className="font-body text-body-lg text-light-on-surface-variant">
                {t('app.restoringSession')}
              </p>
            </div>
          </div>
        )}

        {activeScreen === 'portal' && (
          <ResultsPortal
            session={session}
            onOpenLogin={() => {
              setAuthNotice('');
              navigate('login');
            }}
            onGoToDashboard={() => session && navigate(session.role)}
            onOpenSchoolSite={navigateToSchoolSite}
          />
        )}

        {activeScreen === 'school-site' && schoolSlug && (
          <SchoolSubdomainSite
            slug={schoolSlug}
            onBackToPortal={() => navigate('portal')}
            onOpenLogin={() => {
              setAuthNotice('');
              navigate('login');
            }}
          />
        )}

        {!restoringSession && (activeScreen === 'login' || needsAuthRedirect) && (
          <LoginPage
            authNotice={effectiveNotice}
            resetToken={resetToken}
            onClearResetToken={clearResetTokenFromUrl}
            onPasswordResetComplete={handlePasswordResetComplete}
            onLoginSuccess={handleLoginSuccess}
            onBackToPortal={() => {
              clearResetTokenFromUrl();
              setAuthNotice('');
              navigate('portal');
            }}
          />
        )}

        {mustChangePasswordGate && isProtectedScreen(activeScreen) && token && session && (
          <ForcePasswordChangeScreen
            token={token}
            session={session}
            onPasswordChanged={(nextToken, updatedSession) => {
              setToken(nextToken);
              setSession(updatedSession);
              setForbiddenMessage('');
              navigate(updatedSession.role);
            }}
            onLogout={() => void handleLogout()}
          />
        )}

        {!mustChangePasswordGate && (isRoleMismatch || forbiddenMessage) && session && (
          <div className="min-h-[calc(100vh-80px)] flex items-center justify-center p-gutter-lg bg-light-surface">
            <div
              role="alert"
              className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl shadow-md flex flex-col items-center text-center gap-gutter-md"
            >
              <div className="w-14 h-14 rounded-full bg-error-container text-on-error-container flex items-center justify-center">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">gpp_bad</span>
              </div>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                {t('app.forbiddenTitle')}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {forbiddenMessage ||
                  (lang === 'ar'
                    ? `حسابك الحالي (${session.name}) يملك صلاحية "${ROLE_TITLES[session.role]}" فقط، ولا يمكنه فتح "${
                        isProtectedScreen(activeScreen) ? ROLE_TITLES[activeScreen] : 'هذه اللوحة'
                      }".`
                    : `Your account (${session.name}) only has access to "${localizeRoleTitle(session.role)}" and cannot open "${
                        isProtectedScreen(activeScreen) ? localizeRoleTitle(activeScreen) : 'this dashboard'
                      }".`)}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate(session.role)}
                  className="px-gutter-lg py-2.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-secondary cursor-pointer"
                >
                  {t('app.goToMyDashboard')} {localizeRoleTitle(session.role)}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('portal')}
                  className="px-gutter-md py-2.5 rounded-lg border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                >
                  {t('app.backToPortal')}
                </button>
              </div>
            </div>
          </div>
        )}

        {!mustChangePasswordGate &&
          activeScreen === 'student' &&
          token &&
          session?.role === 'student' &&
          !forbiddenMessage && (
            <StudentDashboard
              token={token}
              session={session}
              onSessionUpdate={setSession}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
            />
          )}

        {!mustChangePasswordGate &&
          activeScreen === 'parent' &&
          token &&
          session?.role === 'parent' &&
          !forbiddenMessage && (
            <ParentDashboard
              token={token}
              session={session}
              onSessionUpdate={setSession}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
            />
          )}

        {!mustChangePasswordGate &&
          activeScreen === 'teacher' &&
          token &&
          session?.role === 'teacher' &&
          !forbiddenMessage && (
            <TeacherDashboard
              token={token}
              session={session}
              onSessionUpdate={setSession}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
            />
          )}

        {!mustChangePasswordGate &&
          activeScreen === 'control' &&
          token &&
          session?.role === 'control' &&
          !forbiddenMessage && (
            <ExamControlDashboard
              token={token}
              session={session}
              onSessionUpdate={setSession}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
            />
          )}

        {!mustChangePasswordGate &&
          activeScreen === 'principal' &&
          token &&
          session?.role === 'principal' &&
          !forbiddenMessage && (
            <SchoolPrincipalDashboard
              token={token}
              session={session}
              onSessionUpdate={setSession}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
              onOpenSchoolSite={navigateToSchoolSite}
            />
          )}

        {!mustChangePasswordGate &&
          activeScreen === 'owner' &&
          token &&
          session?.role === 'owner' &&
          !forbiddenMessage && (
            <OwnerDashboard
              token={token}
              onAuthError={handleAuthError}
              onLogout={() => void handleLogout()}
              onOpenSchoolSite={navigateToSchoolSite}
            />
          )}
      </div>
      <OfflineIndicator />
      <ToastCenter />
    </div>
  );
}
