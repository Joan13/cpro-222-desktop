import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Check,
  ChevronDown,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  UserCog,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import yambiLogo from '../assets/logo_icon.png';
import LogoutConfirmModal from '../components/auth/LogoutConfirmModal';
import DesktopAccessGate from '../components/business/DesktopAccessGate';
import { Button } from '../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { isMacOS, WindowControls } from '../components/ui/WindowControls';
import { YambiAvatar, YambiBadge } from '../components/ui/YambiCard';
import { YambiText } from '../components/ui/YambiText';
import { isTauriRuntime } from '../db/client';
import { getBusinessUsersFromSqlite } from '../db/repositories/businessManagementRepo';
import {
  EMPTY_SIDEBAR_COUNTS,
  getBusinessesFromSqlite,
  getSellsPointsFromSqlite,
  getSidebarCountsFromSqlite,
  type SidebarSectionCounts,
} from '../db/repositories/businessRepo';
import { triggerManualSync } from '../services/syncEngine';
import { formatUsername, isOpaqueUserId } from '../utils/userDisplay';
import {
  BUSINESS_SECTIONS,
  YAMBI_MODULES,
  type BusinessSectionId,
} from '../modules/registry';
import { useAppDispatch, useAppSelector } from '../store/app/hooks';
import {
  selectApp,
  setActiveBusinessSection,
  setActiveModule,
  setTextBusinessSearch,
} from '../store/reducers/appSlice';
import {
  selectPersistedApp,
  setActiveBusinessId,
  setActiveSalesPointId,
  setThemeSet,
  toggleSidebarCollapsed,
} from '../store/reducers/persistedAppSlice';
import { selectTheme, setTheme } from '../store/reducers/themeSlice';
import { selectUser } from '../store/reducers/userSlice';
import { darkTheme, whiteTheme } from '../theme/themes';
import type { TBusiness, TBusinessUser, TDesktopModuleId, TSellsPoint } from '../types/types';
import { resolveBusinessPermissions } from '../utils/businessPermissions';
import {
  fetchBusinessSubscriptionHistory,
  getBusinessPlanLimits,
  getUnlockedSalesPointIds,
} from '../utils/subscriptionRules';

interface DesktopShellProps {
  children: ReactNode;
}

export const DesktopShell = ({ children }: DesktopShellProps) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const currentTheme = useAppSelector(selectTheme);
  const {
    activeModule,
    activeBusinessSection,
    connected,
    isSyncing,
    syncPendingCount,
    text_business_search,
  } = useAppSelector(selectApp);
  const {
    activeBusinessId,
    activeSalesPointId,
    sidebarCollapsed,
    business_subscriptions,
  } = useAppSelector(selectPersistedApp);

  const [businesses, setBusinesses] = useState<TBusiness[]>([]);
  const [sellsPoints, setSellsPoints] = useState<TSellsPoint[]>([]);
  const [staffList, setStaffList] = useState<TBusinessUser[]>([]);
  const [sectionCounts, setSectionCounts] =
    useState<SidebarSectionCounts>(EMPTY_SIDEBAR_COUNTS);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const reserveMacTrafficLights = isTauriRuntime() && isMacOS();

  // Load live sidebar counts for active business & sales point
  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      const counts = await getSidebarCountsFromSqlite(
        activeBusinessId,
        activeSalesPointId
      );
      if (active) setSectionCounts(counts);
    };
    void loadCounts();
    return () => {
      active = false;
    };
  }, [activeBusinessId, activeSalesPointId, activeBusinessSection, syncPendingCount]);

  // Load businesses from local assemble.db
  useEffect(() => {
    let active = true;
    void getBusinessesFromSqlite().then((list) => {
      if (!active) return;
      setBusinesses(list);
      if (list.length > 0 && (!activeBusinessId || !list.some((b) => b._id === activeBusinessId))) {
        dispatch(setActiveBusinessId(list[0]._id));
      }
    });
    return () => {
      active = false;
    };
  }, [activeBusinessId, dispatch]);

  // Load staff list & sells points for selected business
  useEffect(() => {
    let active = true;
    if (!activeBusinessId) {
      setSellsPoints([]);
      setStaffList([]);
      return;
    }
    void Promise.all([
      getSellsPointsFromSqlite(activeBusinessId),
      getBusinessUsersFromSqlite(activeBusinessId),
    ]).then(([list, users]) => {
      if (!active) return;
      setSellsPoints(list);
      setStaffList(users);
      if (
        list.length > 0 &&
        (!activeSalesPointId || !list.some((sp) => sp._id === activeSalesPointId))
      ) {
        dispatch(setActiveSalesPointId(list[0]._id));
      } else if (list.length === 0 && activeSalesPointId) {
        dispatch(setActiveSalesPointId(null));
      }
    });
    return () => {
      active = false;
    };
  }, [activeBusinessId, activeSalesPointId, dispatch]);

  // Refresh live subscription history when active business changes or reconnects
  useEffect(() => {
    if (!activeBusinessId || !connected) return;
    void fetchBusinessSubscriptionHistory(activeBusinessId);
  }, [activeBusinessId, connected]);

  const activeBusiness = useMemo(
    () => businesses.find((b) => b._id === activeBusinessId) || null,
    [businesses, activeBusinessId]
  );

  const permissions = useMemo(
    () => resolveBusinessPermissions(user, activeBusiness, staffList),
    [user, activeBusiness, staffList]
  );

  const planLimits = useMemo(
    () => getBusinessPlanLimits(activeBusinessId, business_subscriptions || []),
    [activeBusinessId, business_subscriptions]
  );

  const businessNeedsDesktopUpgrade =
    Boolean(activeBusinessId) && !planLimits.hasDesktopAccess;

  const isAlwaysAllowedSection =
    activeModule === 'settings' ||
    (activeModule === 'business' &&
      (activeBusinessSection === 'subscriptions' ||
        activeBusinessSection === 'businesses'));

  const isDesktopLocked = businessNeedsDesktopUpgrade && !isAlwaysAllowedSection;

  const accessibleSellsPoints = useMemo(() => {
    const unlockedIds = getUnlockedSalesPointIds(
      sellsPoints,
      planLimits.plan.maxPointsOfSale
    );
    const unlocked = sellsPoints.filter((sp) => unlockedIds.has(sp._id));
    if (!permissions.canSwitchSalesPoint && permissions.assignedSalesPointId) {
      return unlocked.filter((sp) => sp._id === permissions.assignedSalesPointId);
    }
    return unlocked;
  }, [
    sellsPoints,
    planLimits.plan.maxPointsOfSale,
    permissions.canSwitchSalesPoint,
    permissions.assignedSalesPointId,
  ]);

  const visibleBusinessSections = useMemo(
    () => BUSINESS_SECTIONS.filter((sec) => permissions.canViewSection(sec.id)),
    [permissions]
  );

  // Enforce assigned POS for managers/cashiers & redirect away from forbidden sections
  useEffect(() => {
    if (
      !permissions.canSwitchSalesPoint &&
      permissions.assignedSalesPointId &&
      activeSalesPointId !== permissions.assignedSalesPointId
    ) {
      dispatch(setActiveSalesPointId(permissions.assignedSalesPointId));
    }
  }, [
    permissions.canSwitchSalesPoint,
    permissions.assignedSalesPointId,
    activeSalesPointId,
    dispatch,
  ]);

  useEffect(() => {
    if (
      activeModule === 'business' &&
      !permissions.isRevoked &&
      !permissions.canViewSection(activeBusinessSection as BusinessSectionId)
    ) {
      dispatch(setActiveBusinessSection('pos'));
    }
  }, [activeModule, activeBusinessSection, permissions, dispatch]);

  // Global desktop keyboard shortcuts (Cmd/Ctrl+K, F1, F2, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        dispatch(setActiveModule('business'));
        dispatch(setActiveBusinessSection('pos'));
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        dispatch(setActiveModule('business'));
        dispatch(setActiveBusinessSection('articles'));
        return;
      }
      if (e.key === 'Escape') {
        if (document.activeElement === searchInputRef.current) {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const primaryModules = YAMBI_MODULES.filter(
    (m) => m.placement === 'primary' && m.enabled
  );
  const utilityModules = YAMBI_MODULES.filter(
    (m) => m.placement === 'utility' && m.enabled
  );

  const handleSelectModule = (id: TDesktopModuleId) => {
    dispatch(setActiveModule(id));
  };

  const handleSelectBusinessSection = (sectionId: BusinessSectionId) => {
    dispatch(setActiveModule('business'));
    dispatch(setActiveBusinessSection(sectionId));
  };

  const handleQuickThemeToggle = () => {
    const next = currentTheme.dark ? whiteTheme : darkTheme;
    dispatch(setTheme(next));
    dispatch(setThemeSet(true));
  };

  const activeSectionMeta = BUSINESS_SECTIONS.find(
    (s) => s.id === activeBusinessSection
  );

  const headerTitle =
    activeModule === 'home'
      ? t('home')
      : activeModule === 'settings'
      ? t('settings')
      : activeSectionMeta
      ? t(activeSectionMeta.labelKey)
      : t('business');

  return (
    <div
      className="h-screen w-screen flex overflow-hidden select-none transition-colors duration-200"
      style={{
        backgroundColor: 'var(--yambi-bg)',
        color: 'var(--yambi-text)',
      }}
    >
      {/* ==================== 1. FAR-LEFT NAVIGATION RAIL ==================== */}
      <aside
        data-tauri-drag-region
        className={`${
          reserveMacTrafficLights ? 'w-[76px] pt-10' : 'w-[68px] pt-4'
        } pb-4 shrink-0 h-full border-r flex flex-col items-center justify-between z-20`}
        style={{
          backgroundColor: 'var(--yambi-card)',
          borderColor: 'var(--yambi-border)',
        }}
      >
        {/* Top: Logo + Primary Modules */}
        <div className="flex flex-col items-center gap-4 w-full">
          <button
            type="button"
            onClick={() => handleSelectModule('home')}
            title="Yambi"
            className="w-11 h-11 rounded-2xl overflow-hidden shadow-xs hover:scale-105 transition-transform cursor-pointer flex items-center justify-center"
          >
            <img
              src={yambiLogo}
              alt="Yambi"
              className="w-10 h-10 rounded-xl object-contain"
            />
          </button>

          <div
            className="w-8 h-px"
            style={{ backgroundColor: 'var(--yambi-border)' }}
          />

          <nav className="flex flex-col items-center gap-2 w-full px-2">
            {primaryModules.map((mod) => {
              const Icon = mod.icon;
              const isActive = activeModule === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => handleSelectModule(mod.id)}
                  title={t(mod.labelKey)}
                  className="relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer"
                  style={{
                    color: isActive
                      ? 'var(--yambi-btn-fg)'
                      : 'var(--yambi-nav-inactive)',
                  }}
                >
                  {isActive && (
                    <motion.span
                      layoutId="yambi-rail-active-indicator"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 rounded-2xl"
                      style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
                    />
                  )}
                  <Icon className="w-5 h-5 relative z-10" />
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom: Sync status, Theme toggle, Settings, Profile */}
        <div className="flex flex-col items-center gap-2.5 w-full px-2">
          {/* Online/Offline & clickable manual sync indicator */}
          <button
            type="button"
            onClick={() => void triggerManualSync()}
            title={connected ? t('online') : t('waiting_for_network')}
            className="relative w-9 h-9 rounded-xl flex items-center justify-center border hover:opacity-80 transition-opacity cursor-pointer"
            style={{
              borderColor: 'var(--yambi-border)',
              color: connected ? 'var(--yambi-success)' : 'var(--yambi-error)',
            }}
          >
            {isSyncing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : connected ? (
              <Wifi className="w-4 h-4" />
            ) : (
              <WifiOff className="w-4 h-4" />
            )}
            {syncPendingCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--yambi-home-badge-bg)',
                  color: 'var(--yambi-home-badge-fg)',
                }}
              >
                {syncPendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleQuickThemeToggle}
            title={t('themes')}
            className="w-10 h-10 rounded-xl flex items-center justify-center hover:opacity-80 transition-opacity cursor-pointer"
            style={{ color: 'var(--yambi-nav-inactive)' }}
          >
            {currentTheme.dark ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          {utilityModules.map((mod) => {
            const Icon = mod.icon;
            const isActive = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSelectModule(mod.id)}
                title={t(mod.labelKey)}
                className="relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer"
                style={{
                  color: isActive
                    ? 'var(--yambi-btn-fg)'
                    : 'var(--yambi-nav-inactive)',
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="yambi-rail-active-indicator"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl"
                    style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
              </button>
            );
          })}

          <div
            className="w-8 h-px my-0.5"
            style={{ backgroundColor: 'var(--yambi-border)' }}
          />

          {/* User Avatar DropdownMenu (Identity Card + Profile, Settings, Theme, Sign out) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title={user.user_names || 'Yambi'}
                className="cursor-pointer hover:opacity-85 transition-opacity rounded-full focus:outline-none"
              >
                <YambiAvatar
                  src={user.user_profile}
                  name={user.user_names}
                  size="sm"
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="right"
              align="end"
              sideOffset={12}
              className="w-64 p-2"
            >
              {/* Identity Card */}
              <div
                className="rounded-xl p-3 mb-1.5 border flex items-center gap-3"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <YambiAvatar
                  src={user.user_profile}
                  name={user.user_names}
                  size="md"
                />
                <div className="min-w-0 flex flex-col gap-0.5">
                  <YambiText
                    size="normal"
                    bold
                    text={user.user_names || 'Yambi'}
                    numberLines={1}
                  />
                  {user.username && (
                    <YambiText
                      size="xsmall"
                      color="high"
                      weight="semibold"
                      className="font-mono"
                      text={formatUsername(user.username)}
                      numberLines={1}
                    />
                  )}
                  {(user.user_email ||
                    (user.phone_number && !isOpaqueUserId(user.phone_number))) && (
                    <YambiText
                      size="xsmall"
                      color="gray"
                      className="font-mono"
                      text={user.user_email || user.phone_number}
                      numberLines={1}
                    />
                  )}
                </div>
              </div>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={() => handleSelectModule('settings')}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <UserCog className="w-4 h-4 shrink-0" />
                <span>{t('edit_profile')}</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => handleSelectModule('settings')}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                <Settings className="w-4 h-4 shrink-0" />
                <span>{t('settings')}</span>
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={handleQuickThemeToggle}
                className="flex items-center gap-2.5 cursor-pointer"
              >
                {currentTheme.dark ? (
                  <Sun className="w-4 h-4 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 shrink-0" />
                )}
                <span>{t('themes')}</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={() => setLogoutOpen(true)}
                className="flex items-center gap-2.5 cursor-pointer text-[var(--yambi-error)] focus:text-[var(--yambi-error)]"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>{t('signout')}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* ==================== 2. CONTEXTUAL LEFT PANEL ==================== */}
      <AnimatePresence initial={false}>
        {!sidebarCollapsed && (
          <motion.aside
            key="yambi-left-context-panel"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 256, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeInOut' }}
            className="h-full shrink-0 border-r flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--yambi-card)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Panel Header (draggable window region) */}
            <div
              data-tauri-drag-region
              className="h-[60px] px-4 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <YambiText
                  size="big"
                  bold
                  text={
                    activeModule === 'settings'
                      ? t('settings')
                      : t('business')
                  }
                  className="truncate"
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => dispatch(toggleSidebarCollapsed())}
                aria-label="Collapse panel"
              >
                <PanelLeftClose className="w-4 h-4" />
              </Button>
            </div>

            {/* Contextual Body */}
            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-4">
              {activeModule === 'settings' ? (
                <div className="flex flex-col gap-1">
                  <YambiText
                    size="xsmall"
                    color="gray"
                    uppercase
                    weight="semibold"
                    className="px-2.5 pb-1"
                    text={t('general')}
                  />
                  <div
                    className="px-3 py-2.5 rounded-xl flex items-center gap-2.5"
                    style={{ backgroundColor: 'var(--yambi-like-border)' }}
                  >
                    <YambiAvatar
                      src={user.user_profile}
                      name={user.user_names}
                      size="sm"
                    />
                    <div className="min-w-0 flex flex-col">
                      <YambiText
                        size="small"
                        bold
                        text={user.user_names || 'Yambi'}
                        numberLines={1}
                      />
                      <YambiText
                        size="xsmall"
                        color="gray"
                        text={user.username || user.phone_number}
                        numberLines={1}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Business & Sales Point Selectors (shadcn DropdownMenu) */}
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-col gap-1">
                      <div className="px-1 flex items-center gap-1.5">
                        <Building2
                          className="w-3.5 h-3.5"
                          style={{ color: 'var(--yambi-gray)' }}
                        />
                        <YambiText
                          size="xsmall"
                          color="gray"
                          uppercase
                          weight="semibold"
                          text={t('business')}
                        />
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full justify-between h-9 px-3"
                          >
                            <YambiText
                              size="small"
                              weight="semibold"
                              text={
                                businesses.find((b) => b._id === activeBusinessId)
                                  ?.business_name || t('businesses')
                              }
                              numberLines={1}
                            />
                            <ChevronDown
                              className="w-3.5 h-3.5 shrink-0 opacity-70"
                              style={{ color: 'var(--yambi-gray)' }}
                            />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-56 max-h-72 overflow-y-auto">
                          <DropdownMenuLabel>{t('businesses')}</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {businesses.length === 0 ? (
                            <DropdownMenuItem disabled>
                              <YambiText size="small" color="gray" text={t('businesses')} />
                            </DropdownMenuItem>
                          ) : (
                            businesses.map((biz) => {
                              const isSelected = biz._id === activeBusinessId;
                              const bizHasDesktop = getBusinessPlanLimits(
                                biz._id,
                                business_subscriptions || []
                              ).hasDesktopAccess;
                              return (
                                <DropdownMenuItem
                                  key={biz._id}
                                  onSelect={() => dispatch(setActiveBusinessId(biz._id))}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <YambiText
                                    size="small"
                                    weight={isSelected ? 'semibold' : 'normal'}
                                    text={biz.business_name}
                                    numberLines={1}
                                  />
                                  <span className="flex items-center gap-1.5 shrink-0">
                                    {!bizHasDesktop && (
                                      <Lock
                                        className="w-3.5 h-3.5 opacity-60"
                                        style={{ color: 'var(--yambi-gray)' }}
                                      />
                                    )}
                                    {isSelected && (
                                      <Check
                                        className="w-4 h-4 shrink-0"
                                        style={{ color: 'var(--yambi-btn-bg)' }}
                                      />
                                    )}
                                  </span>
                                </DropdownMenuItem>
                              );
                            })
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {accessibleSellsPoints.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <div className="px-1 flex items-center gap-1.5">
                          <MapPin
                            className="w-3.5 h-3.5"
                            style={{ color: 'var(--yambi-gray)' }}
                          />
                          <YambiText
                            size="xsmall"
                            color="gray"
                            uppercase
                            weight="semibold"
                            text={t('sales_point')}
                          />
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={
                                !permissions.canSwitchSalesPoint &&
                                accessibleSellsPoints.length <= 1
                              }
                              className="w-full justify-between h-9 px-3"
                            >
                              <YambiText
                                size="small"
                                weight="medium"
                                text={
                                  accessibleSellsPoints.find(
                                    (sp) => sp._id === activeSalesPointId
                                  )?.sells_point_name || t('sales_point')
                                }
                                numberLines={1}
                              />
                              <ChevronDown
                                className="w-3.5 h-3.5 shrink-0 opacity-70"
                                style={{ color: 'var(--yambi-gray)' }}
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-56 max-h-72 overflow-y-auto">
                            <DropdownMenuLabel>{t('sells_points')}</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {accessibleSellsPoints.map((sp) => {
                              const isSelected = sp._id === activeSalesPointId;
                              return (
                                <DropdownMenuItem
                                  key={sp._id}
                                  onSelect={() =>
                                    dispatch(setActiveSalesPointId(sp._id))
                                  }
                                  className="flex items-center justify-between gap-2"
                                >
                                  <YambiText
                                    size="small"
                                    weight={isSelected ? 'semibold' : 'normal'}
                                    text={sp.sells_point_name}
                                    numberLines={1}
                                  />
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: 'var(--yambi-btn-bg)' }}
                                    />
                                  )}
                                </DropdownMenuItem>
                              );
                            })}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>

                  {/* Business Navigation List */}
                  <nav className="flex flex-col gap-1">
                    <YambiText
                      size="xsmall"
                      color="gray"
                      uppercase
                      weight="semibold"
                      className="px-2.5 pb-1"
                      text={t('business_services')}
                    />
                    {visibleBusinessSections.map((sec) => {
                      const Icon = sec.icon;
                      const isSelected =
                        activeModule === 'business' &&
                        activeBusinessSection === sec.id;
                      const countMap: Partial<Record<BusinessSectionId, number>> = {
                        articles: sectionCounts.articles,
                        sales: sectionCounts.sales,
                        reservations: sectionCounts.reservations,
                        inventory: sectionCounts.inventory,
                        expenses: sectionCounts.expenses,
                        staff: sectionCounts.staff,
                        businesses: sectionCounts.businesses,
                      };
                      const countVal = countMap[sec.id];
                      const isSectionLocked =
                        businessNeedsDesktopUpgrade &&
                        sec.id !== 'subscriptions' &&
                        sec.id !== 'businesses';
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => handleSelectBusinessSection(sec.id)}
                          className={`relative w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            isSectionLocked && !isSelected ? 'opacity-65' : ''
                          }`}
                          style={{
                            color: isSelected
                              ? 'var(--yambi-btn-fg)'
                              : 'var(--yambi-text)',
                          }}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="yambi-left-panel-active"
                              transition={{
                                type: 'spring',
                                stiffness: 380,
                                damping: 32,
                              }}
                              className="absolute inset-0 rounded-xl"
                              style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
                            />
                          )}
                          <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0" />
                            <YambiText
                              size="small"
                              weight={isSelected ? 'semibold' : 'medium'}
                              color={isSelected ? 'button_foreground_color' : 'default'}
                              text={t(sec.labelKey)}
                              numberLines={1}
                            />
                          </span>
                          <span className="relative z-10 flex items-center gap-1.5 shrink-0">
                            {isSectionLocked ? (
                              <Lock
                                className="w-3.5 h-3.5 opacity-75"
                                style={{
                                  color: isSelected
                                    ? 'var(--yambi-btn-fg)'
                                    : 'var(--yambi-gray)',
                                }}
                              />
                            ) : (
                              <>
                                {countVal !== undefined && countVal > 0 && (
                                  <span
                                    className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-mono font-semibold flex items-center justify-center"
                                    style={{
                                      backgroundColor: isSelected
                                        ? 'rgba(255,255,255,0.22)'
                                        : sec.id === 'inventory'
                                          ? 'rgba(245, 158, 11, 0.16)'
                                          : 'var(--yambi-like-border)',
                                      color: isSelected
                                        ? 'var(--yambi-btn-fg)'
                                        : sec.id === 'inventory'
                                          ? '#d97706'
                                          : 'var(--yambi-gray)',
                                    }}
                                  >
                                    {countVal > 999 ? '999+' : countVal}
                                  </span>
                                )}
                                {sec.shortcut && (
                                  <span
                                    className="text-[10px] font-mono px-1.5 py-0.5 rounded-md opacity-75"
                                    style={{
                                      backgroundColor: isSelected
                                        ? 'rgba(255,255,255,0.2)'
                                        : 'var(--yambi-like-border)',
                                    }}
                                  >
                                    {sec.shortcut}
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </nav>
                </>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ==================== 3. MAIN WORKSPACE (RIGHT) ==================== */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        {/* Contextual Top Header (draggable window region + integrated OS controls) */}
        <header
          data-tauri-drag-region
          className="h-[60px] px-5 border-b flex items-center justify-between gap-4 shrink-0"
          style={{
            backgroundColor: 'var(--yambi-card)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {sidebarCollapsed && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => dispatch(toggleSidebarCollapsed())}
                aria-label="Expand panel"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </Button>
            )}
            <YambiText
              as="h1"
              size="big"
              bold
              text={headerTitle}
              numberLines={1}
            />
          </div>

          <div className="flex items-center gap-3">
            {/* Global quick search */}
            <div
              className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border w-64"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <Search
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={text_business_search}
                onChange={(e) => dispatch(setTextBusinessSearch(e.target.value))}
                placeholder={t('search')}
                className="w-full bg-transparent text-xs outline-none"
                style={{ color: 'var(--yambi-text)' }}
              />
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded-md shrink-0"
                style={{
                  backgroundColor: 'var(--yambi-like-border)',
                  color: 'var(--yambi-gray)',
                }}
              >
                ⌘K
              </span>
            </div>

            <YambiBadge tone={connected ? 'success' : 'error'}>
              {connected ? t('online') : t('waiting_for_network')}
            </YambiBadge>

            {activeModule !== 'settings' && !businessNeedsDesktopUpgrade && (
              <Button
                size="sm"
                onClick={() => handleSelectBusinessSection('pos')}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('new_sale')}</span>
              </Button>
            )}

            <WindowControls />
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 overflow-y-auto p-5 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeModule}-${activeBusinessSection}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-7xl mx-auto"
            >
              {permissions.isRevoked && activeModule !== 'settings' ? (
                <div
                  className="rounded-2xl border p-10 flex flex-col items-center justify-center text-center gap-3 max-w-md mx-auto mt-16"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-error)',
                  }}
                >
                  <Lock className="w-10 h-10" style={{ color: 'var(--yambi-error)' }} />
                  <YambiText size="big" bold color="error" text={t('access_revoked')} />
                </div>
              ) : isDesktopLocked && activeBusinessId ? (
                <DesktopAccessGate
                  businessId={activeBusinessId}
                  businessName={activeBusiness?.business_name}
                  planInfo={planLimits}
                  onViewSubscriptions={() => handleSelectBusinessSection('subscriptions')}
                  onSwitchBusiness={() => handleSelectBusinessSection('businesses')}
                />
              ) : (
                children
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <LogoutConfirmModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
      />
    </div>
  );
};

export default DesktopShell;
