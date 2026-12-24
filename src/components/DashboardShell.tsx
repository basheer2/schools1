import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Zap,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useLocale } from '../contexts/LocaleContext';

export interface DashboardNavItem {
  id: string;
  label: string;
  labelEn?: string;
  icon: string; // Material symbol name
  badge?: number;
  mobilePrimary?: boolean;
  onSelect?: () => void;
}

export interface DashboardNavCategory {
  id: string;
  title: string;
  titleEn?: string;
  icon?: string;
  items: DashboardNavItem[];
}

export interface DashboardQuickAction {
  id: string;
  label: string;
  labelEn?: string;
  icon: string;
  onClick: () => void;
  variant?: 'primary' | 'default';
}

export interface DashboardNotificationItem {
  id: string;
  title: string;
  subtitle?: string;
  onClick?: () => void;
}

export interface DashboardShellProps {
  brandTitle: string;
  brandSubtitle: string;
  logoUrl?: string;
  roleBadge: string;
  roleBadgeEn?: string;
  contextTitle: string;
  activeId: string;
  onSelect: (id: string) => void;
  categories: DashboardNavCategory[];
  quickActions?: DashboardQuickAction[];
  notifications?: DashboardNotificationItem[];
  mobilePrimaryIds?: string[];
  footerMetaLabel?: string;
  footerMetaValue?: string;
  footerExtra?: React.ReactNode;
  onLogout: () => void;
  showCurrency?: boolean;
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  brandTitle,
  brandSubtitle,
  logoUrl,
  roleBadge,
  roleBadgeEn,
  contextTitle,
  activeId,
  onSelect,
  categories,
  quickActions = [],
  notifications = [],
  mobilePrimaryIds,
  footerMetaLabel,
  footerMetaValue,
  footerExtra,
  onLogout,
  showCurrency = false,
  children,
}) => {
  const { lang, dir } = useLocale();
  const isEn = lang === 'en';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const quickRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    categories.forEach((cat) => {
      initial[cat.id] = true;
    });
    return initial;
  });

  // Close popovers on outside click / Escape
  useEffect(() => {
    const handlePointer = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setQuickOpen(false);
        setNotifOpen(false);
        setDrawerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const allItems = categories.flatMap((c) => c.items);
  const totalUnread = notifications.length;

  const mobileBarItems: DashboardNavItem[] = (() => {
    if (mobilePrimaryIds && mobilePrimaryIds.length > 0) {
      const picked = mobilePrimaryIds
        .map((id) => allItems.find((item) => item.id === id))
        .filter(Boolean) as DashboardNavItem[];
      if (picked.length > 0) return picked.slice(0, 4);
    }
    const flagged = allItems.filter((item) => item.mobilePrimary);
    if (flagged.length >= 4) return flagged.slice(0, 4);
    return allItems.slice(0, 4);
  })();

  const handleSelectItem = (item: DashboardNavItem) => {
    if (item.onSelect) {
      item.onSelect();
    } else {
      onSelect(item.id);
    }
    setDrawerOpen(false);
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const renderSidebarNav = (inDrawer: boolean) => (
    <nav
      aria-label={isEn ? 'Dashboard navigation' : 'قائمة لوحة التحكم'}
      className="flex flex-col gap-3 flex-1 overflow-y-auto px-3 py-3"
    >
      {categories.map((cat) => {
        const isGroupOpen = openGroups[cat.id] ?? true;
        const catTitle = isEn && cat.titleEn ? cat.titleEn : cat.title;
        return (
          <div key={cat.id} className="flex flex-col gap-1">
            {(!sidebarCollapsed || inDrawer) && (
              <button
                type="button"
                onClick={() => toggleGroup(cat.id)}
                className="flex items-center justify-between px-2.5 py-1.5 text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer rounded-md"
              >
                <span className="font-label text-[11px] font-bold tracking-wide uppercase truncate">
                  {catTitle}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    isGroupOpen ? '' : isEn ? '-rotate-90' : 'rotate-90'
                  }`}
                  aria-hidden="true"
                />
              </button>
            )}

            {(isGroupOpen || (sidebarCollapsed && !inDrawer)) && (
              <div className="flex flex-col gap-0.5">
                {cat.items.map((item) => {
                  const isActive = activeId === item.id;
                  const itemLabel = isEn && item.labelEn ? item.labelEn : item.label;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      aria-current={isActive ? 'page' : undefined}
                      title={sidebarCollapsed && !inDrawer ? itemLabel : undefined}
                      className={`group w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[44px] rounded-xl transition-all cursor-pointer ${
                        isEn ? 'text-left' : 'text-right'
                      } ${
                        isActive
                          ? 'bg-light-primary text-light-on-primary shadow-sm font-label text-label-md'
                          : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface font-label text-label-md'
                      } ${sidebarCollapsed && !inDrawer ? 'justify-center px-2' : ''}`}
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] shrink-0 ${
                          isActive ? 'text-light-on-primary' : 'text-light-primary/80 group-hover:text-light-primary'
                        }`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      {(!sidebarCollapsed || inDrawer) && (
                        <>
                          <span className="flex-1 truncate text-[13px] font-semibold leading-5">
                            {itemLabel}
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold inline-flex items-center justify-center tabular-nums shrink-0 ${
                                isActive
                                  ? 'bg-white/25 text-white'
                                  : 'bg-error text-on-error'
                              }`}
                            >
                              {item.badge > 99 ? '99+' : item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  const borderSide = dir === 'rtl' ? 'border-l' : 'border-r';
  const drawerPosition = dir === 'rtl' ? 'right-0' : 'left-0';

  return (
    <div className="min-h-screen flex bg-light-surface overflow-x-clip">
      {/* Desktop Categorized Collapsible Sidebar */}
      <aside
        aria-label={isEn ? 'Sidebar menu' : 'القائمة الجانبية'}
        className={`hidden md:flex md:flex-col shrink-0 sticky top-0 h-screen bg-light-surface-container-lowest ${borderSide} border-light-outline-variant transition-[width] duration-200 z-30 no-print ${
          sidebarCollapsed ? 'md:w-[76px]' : 'md:w-[280px]'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-light-outline-variant min-h-[68px]">
          <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'justify-center w-full' : ''}`}>
            <BrandLogo size="sm" logoUrl={logoUrl} />
            {!sidebarCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="font-title text-title-md text-light-primary leading-tight truncate">
                  {brandTitle}
                </span>
                <span className="font-body text-[12px] text-light-on-surface-variant truncate">
                  {brandSubtitle}
                </span>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              aria-label={isEn ? 'Collapse sidebar' : 'طي القائمة الجانبية'}
              className="w-8 h-8 rounded-lg hover:bg-light-surface-container-low text-light-on-surface-variant inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              {dir === 'rtl' ? (
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label={isEn ? 'Expand sidebar' : 'توسيع القائمة الجانبية'}
            className="mx-auto mt-2 w-9 h-9 rounded-lg border border-light-outline-variant hover:bg-light-surface-container-low text-light-primary inline-flex items-center justify-center cursor-pointer"
          >
            {dir === 'rtl' ? (
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}

        {renderSidebarNav(false)}

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
          {!sidebarCollapsed && footerMetaValue && (
            <div className="px-2 py-1 flex flex-col gap-0.5">
              <span className="font-label text-[11px] text-light-on-surface-variant">
                {footerMetaLabel}
              </span>
              <span className="font-title text-[13px] text-light-secondary truncate tabular-nums">
                {footerMetaValue}
              </span>
            </div>
          )}
          {!sidebarCollapsed && footerExtra}
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-error font-label text-label-sm hover:bg-error-container transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>{isEn ? 'Sign Out' : 'تسجيل الخروج'}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Full navigation menu' : 'القائمة الكاملة'}
        >
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            className={`absolute top-0 bottom-0 ${drawerPosition} w-[84vw] max-w-[320px] bg-light-surface-container-lowest shadow-2xl flex flex-col`}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-light-outline-variant">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandLogo size="sm" logoUrl={logoUrl} />
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-md text-light-primary truncate">
                    {brandTitle}
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant truncate">
                    {brandSubtitle}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={isEn ? 'Close menu' : 'إغلاق القائمة'}
                className="w-10 h-10 rounded-lg bg-light-surface-container-low inline-flex items-center justify-center text-light-on-surface shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {renderSidebarNav(true)}

            <div className="p-4 border-t border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2.5">
              {footerMetaValue && (
                <div className="flex flex-col">
                  <span className="font-label text-[11px] text-light-on-surface-variant">
                    {footerMetaLabel}
                  </span>
                  <span className="font-title text-[13px] text-light-secondary tabular-nums">
                    {footerMetaValue}
                  </span>
                </div>
              )}
              {footerExtra}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onLogout();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] rounded-xl border border-light-outline-variant bg-light-surface-container-lowest text-error font-label text-label-sm hover:bg-error-container cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>{isEn ? 'Sign Out' : 'تسجيل الخروج'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column: Executive Top Header + Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest/95 backdrop-blur border-b border-light-outline-variant px-3 sm:px-6 min-h-[68px] flex items-center justify-between gap-2 sm:gap-4 no-print">
          {/* Left/Right Context */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={isEn ? 'Open full menu' : 'فتح القائمة الكاملة'}
              className="md:hidden w-11 h-11 rounded-xl bg-light-surface-container-low text-light-on-surface inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="md:hidden shrink-0">
              <BrandLogo size="sm" logoUrl={logoUrl} />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-title text-[14px] sm:text-title-md text-light-on-surface truncate">
                  {contextTitle}
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-light-primary-container text-light-on-primary-container text-[11px] font-bold whitespace-nowrap shrink-0">
                  {isEn && roleBadgeEn ? roleBadgeEn : roleBadge}
                </span>
              </div>
              <span className="sm:hidden text-[11px] font-semibold text-light-primary truncate">
                {isEn && roleBadgeEn ? roleBadgeEn : roleBadge}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <LanguageSwitcher variant="light" showCurrency={showCurrency} compact />
            </div>
            <div className="sm:hidden">
              <LanguageSwitcher variant="light" compact />
            </div>

            {/* Notification Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setQuickOpen(false);
                }}
                aria-label={isEn ? 'Notifications' : 'التنبيهات'}
                className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low inline-flex items-center justify-center text-light-on-surface cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
                {totalUnread > 0 && (
                  <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  className={`absolute top-full mt-2 w-72 sm:w-80 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xl p-2 z-40 ${
                    dir === 'rtl' ? 'left-0' : 'right-0'
                  }`}
                >
                  <div className="px-2.5 py-2 border-b border-light-outline-variant flex items-center justify-between">
                    <span className="font-title text-[13px] text-light-on-surface">
                      {isEn ? 'Notifications' : 'التنبيهات والإشعارات'}
                    </span>
                    <span className="text-[11px] font-bold text-light-primary tabular-nums">
                      {totalUnread}
                    </span>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-[12px] text-light-on-surface-variant">
                      {isEn ? 'No new notifications right now.' : 'لا توجد تنبيهات جديدة حالياً.'}
                    </div>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-light-outline-variant/60">
                      {notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            n.onClick?.();
                            setNotifOpen(false);
                          }}
                          className={`w-full px-3 py-2.5 hover:bg-light-surface-container-low rounded-lg transition-colors cursor-pointer ${
                            isEn ? 'text-left' : 'text-right'
                          }`}
                        >
                          <div className="font-label text-[13px] text-light-on-surface">{n.title}</div>
                          {n.subtitle && (
                            <div className="font-body text-[11px] text-light-on-surface-variant mt-0.5">
                              {n.subtitle}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Quick Actions Dropdown */}
            {quickActions.length > 0 && (
              <div ref={quickRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setQuickOpen((p) => !p);
                    setNotifOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 h-10 sm:h-11 rounded-xl bg-light-primary text-light-on-primary hover:bg-light-secondary font-label text-[12px] sm:text-[13px] font-bold whitespace-nowrap cursor-pointer shadow-sm"
                >
                  <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {isEn ? 'Quick Actions' : 'إجراءات سريعة'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
                {quickOpen && (
                  <div
                    className={`absolute top-full mt-2 w-60 rounded-xl border border-light-outline-variant bg-light-surface-container-lowest shadow-xl p-1.5 z-40 flex flex-col gap-1 ${
                      dir === 'rtl' ? 'left-0' : 'right-0'
                    }`}
                  >
                    {quickActions.map((qa) => (
                      <button
                        key={qa.id}
                        type="button"
                        onClick={() => {
                          setQuickOpen(false);
                          qa.onClick();
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] rounded-lg hover:bg-light-surface-container-low transition-colors cursor-pointer ${
                          isEn ? 'text-left' : 'text-right'
                        } ${
                          qa.variant === 'primary'
                            ? 'text-light-primary font-bold'
                            : 'text-light-on-surface font-medium'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          {qa.icon}
                        </span>
                        <span className="text-[13px] truncate">
                          {isEn && qa.labelEn ? qa.labelEn : qa.label}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Scrollable Content Region */}
        <main className="flex-1 min-w-0 p-3 sm:p-5 md:p-6 pb-24 md:pb-8 flex flex-col gap-6 max-w-6xl mx-auto w-full">
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation Bar (Top 4 Daily Actions + Full Menu) */}
      <nav
        aria-label={isEn ? 'Quick mobile navigation' : 'شريط التنقل السريع'}
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest/98 backdrop-blur border-t border-light-outline-variant grid grid-cols-5 px-1 py-1 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] no-print"
      >
        {mobileBarItems.map((item) => {
          const isActive = activeId === item.id;
          const itemLabel = isEn && item.labelEn ? item.labelEn : item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectItem(item)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[52px] rounded-lg cursor-pointer transition-colors ${
                isActive ? 'text-light-primary' : 'text-light-on-surface-variant'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[21px] ${
                  isActive ? 'scale-105' : ''
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="text-[10px] font-bold leading-tight truncate max-w-[68px]">
                {itemLabel}
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="absolute top-1 end-2 min-w-[16px] h-4 px-1 rounded-full bg-error text-on-error text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[52px] rounded-lg text-light-on-surface-variant hover:text-light-primary cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
          <span className="text-[10px] font-bold leading-tight">
            {isEn ? 'Menu' : 'القائمة'}
          </span>
        </button>
      </nav>
    </div>
  );
};
