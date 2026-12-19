import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Database,
  Globe,
  HardDriveDownload,
  LogOut,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Trash2,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LogoutConfirmModal from '../../components/auth/LogoutConfirmModal';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import LanguageDropdown from '../../components/ui/LanguageDropdown';
import { Switch } from '../../components/ui/switch';
import { YambiAvatar, YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import {
  createDatabaseBackup,
  deleteDatabaseBackup,
  formatFileSize,
  getDatabaseInfo,
  listSystemPrinters,
  openCashDrawer,
  printEscPosReceipt,
  restoreDatabaseBackup,
  type DatabaseInfo,
} from '../../services/nativeDesktopService';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  defaultThermalPrinterConfig,
  selectPersistedApp,
  setThemeSet,
  updateAppDescription,
  updatePrinterConfig,
} from '../../store/reducers/persistedAppSlice';
import { selectTheme, setTheme } from '../../store/reducers/themeSlice';
import { selectUser } from '../../store/reducers/userSlice';
import { BASE_THEMES } from '../../theme/themes';

const THEME_LABEL_KEYS: Record<string, string> = {
  default: 'default_t',
  white: 'white_t',
  dark: 'dark_t',
  black: 'black_t',
};

export const SettingsPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const currentTheme = useAppSelector(selectTheme);
  const { app_description, printerConfig: rawPrinterConfig } =
    useAppSelector(selectPersistedApp);
  const printerConfig = {
    ...defaultThermalPrinterConfig,
    ...(rawPrinterConfig || {}),
  };

  const [logoutOpen, setLogoutOpen] = useState(false);

  // Native Thermal Printer state
  const [systemPrinters, setSystemPrinters] = useState<string[]>([]);
  const [printerFeedback, setPrinterFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [testingPrint, setTestingPrint] = useState(false);

  // Native assemble.db Backup & Restore state
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [loadingDbInfo, setLoadingDbInfo] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmRestoreFile, setConfirmRestoreFile] = useState<string | null>(
    null
  );
  const [restoringFile, setRestoringFile] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const loadNativeInfo = useCallback(async () => {
    setLoadingDbInfo(true);
    try {
      const [info, printers] = await Promise.all([
        getDatabaseInfo(),
        listSystemPrinters(),
      ]);
      setDbInfo(info);
      setSystemPrinters(printers);
    } finally {
      setLoadingDbInfo(false);
    }
  }, []);

  useEffect(() => {
    void loadNativeInfo();
  }, [loadNativeInfo]);

  const handleTestPrint = async () => {
    setTestingPrint(true);
    setPrinterFeedback(null);
    try {
      const res = await printEscPosReceipt(printerConfig, {
        title: 'Yambi',
        subtitle: t('thermal_printer'),
        receipt_number: 'TEST-0001',
        date_str: new Date().toLocaleString(),
        payment_method: t('cash'),
        lines: [
          { name: t('test_print'), qty_price: '1 x 0', total: '0' },
        ],
        totals: [{ label: t('total_amount'), value: '0' }],
        footer: 'Yambi Desktop POS',
      });
      setPrinterFeedback({ ok: res.ok, text: res.message });
    } finally {
      setTestingPrint(false);
    }
  };

  const handleOpenDrawer = async () => {
    setPrinterFeedback(null);
    const res = await openCashDrawer(printerConfig);
    setPrinterFeedback({ ok: res.ok, text: res.message });
  };

  const handleBackupNow = async () => {
    setCreatingBackup(true);
    setBackupFeedback(null);
    try {
      const created = await createDatabaseBackup('manual');
      if (created) {
        setBackupFeedback({ ok: true, text: `${t('backup_created')} (${created.filename})` });
        await loadNativeInfo();
      }
    } catch (err) {
      setBackupFeedback({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestore = async (filename: string) => {
    setRestoringFile(filename);
    setBackupFeedback(null);
    try {
      await restoreDatabaseBackup(filename);
      setConfirmRestoreFile(null);
      setBackupFeedback({ ok: true, text: t('backup_restored') });
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setBackupFeedback({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setRestoringFile(null);
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    await deleteDatabaseBackup(filename);
    await loadNativeInfo();
  };

  return (
    <div className="flex flex-col gap-5 max-w-3xl">
      {/* Account */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi text={t('account')} />
        </div>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <YambiAvatar
              src={user.user_profile}
              name={user.user_names}
              size="lg"
            />
            <div className="flex flex-col">
              <YambiText size="big" bold text={user.user_names || 'Yambi'} />
              <TextSmallYambi text={user.username || user.phone_number} />
              {user.phone_number && (
                <TextSmallYambi text={user.phone_number} />
              )}
            </div>
          </div>

          <Button variant="destructive" size="sm" onClick={() => setLogoutOpen(true)}>
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('signout')}</span>
          </Button>
        </div>
      </YambiCard>

      {/* Themes */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi text={t('themes')} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BASE_THEMES.map((themeItem) => {
            const isSelected = currentTheme.name === themeItem.name;
            return (
              <button
                key={themeItem.name}
                type="button"
                onClick={() => {
                  dispatch(setTheme(themeItem));
                  dispatch(setThemeSet(true));
                }}
                className="rounded-2xl p-3 border-2 flex flex-col gap-2.5 text-left transition-all cursor-pointer"
                style={{
                  backgroundColor: themeItem.colors.background,
                  borderColor: isSelected
                    ? 'var(--yambi-btn-bg)'
                    : themeItem.colors.border,
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-full border"
                    style={{
                      backgroundColor: themeItem.colors.primary,
                      borderColor: themeItem.colors.border,
                    }}
                  />
                  <span
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: themeItem.colors.button_background_color }}
                  />
                  <span
                    className="w-4 h-4 rounded-full"
                    style={{ backgroundColor: themeItem.colors.high_color }}
                  />
                </div>
                <span
                  className="text-xs font-bold"
                  style={{ color: themeItem.colors.text }}
                >
                  {t(THEME_LABEL_KEYS[themeItem.name] || 'default_t')}
                </span>
              </button>
            );
          })}
        </div>
      </YambiCard>

      {/* Language (shadcn DropdownMenu) */}
      <YambiCard className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi text={t('language')} />
        </div>
        <div className="w-fit">
          <LanguageDropdown align="start" />
        </div>
      </YambiCard>

      {/* Notifications (shadcn Switch) */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi text={t('notifications')} />
        </div>

        <div className="flex flex-col divide-y divide-[var(--yambi-border)]">
          <div className="py-3 flex items-center justify-between gap-4">
            <YambiText size="normal" weight="medium" text={t('low_stock_index')} />
            <Switch
              checked={app_description.enable_low_stock_reminder_notifications}
              onCheckedChange={(checked) =>
                dispatch(
                  updateAppDescription({
                    enable_low_stock_reminder_notifications: checked,
                  })
                )
              }
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <YambiText size="normal" weight="medium" text={t('sales')} />
            <Switch
              checked={app_description.enable_sales_reminder_notifications}
              onCheckedChange={(checked) =>
                dispatch(
                  updateAppDescription({
                    enable_sales_reminder_notifications: checked,
                  })
                )
              }
            />
          </div>

          <div className="py-3 flex items-center justify-between gap-4">
            <YambiText size="normal" weight="medium" text={t('expenses')} />
            <Switch
              checked={app_description.enable_expense_reminder_notifications}
              onCheckedChange={(checked) =>
                dispatch(
                  updateAppDescription({
                    enable_expense_reminder_notifications: checked,
                  })
                )
              }
            />
          </div>
        </div>
      </YambiCard>

      {/* Thermal Printer (ESC/POS) */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
            <TextBigYambi text={t('thermal_printer')} />
          </div>
          <Switch
            checked={printerConfig.enabled}
            onCheckedChange={(checked) =>
              dispatch(updatePrinterConfig({ enabled: checked }))
            }
          />
        </div>

        <div className="flex flex-col gap-3">
          {/* Connection Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              variant={printerConfig.mode === 'network' ? 'default' : 'outline'}
              onClick={() => dispatch(updatePrinterConfig({ mode: 'network' }))}
            >
              {t('printer_mode_network')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={printerConfig.mode === 'system' ? 'default' : 'outline'}
              onClick={() => dispatch(updatePrinterConfig({ mode: 'system' }))}
            >
              {t('printer_mode_system')}
            </Button>
          </div>

          {printerConfig.mode === 'network' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <TextSmallYambi uppercase weight="semibold" text={t('printer_host')} />
                <input
                  type="text"
                  value={printerConfig.host}
                  onChange={(e) =>
                    dispatch(updatePrinterConfig({ host: e.target.value }))
                  }
                  placeholder="192.168.1.100"
                  className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
              </div>
              <div className="flex flex-col gap-1">
                <TextSmallYambi uppercase weight="semibold" text={t('printer_port')} />
                <input
                  type="number"
                  value={printerConfig.port}
                  onChange={(e) =>
                    dispatch(
                      updatePrinterConfig({
                        port: parseInt(e.target.value, 10) || 9100,
                      })
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1 justify-between"
                  >
                    <span className="truncate">
                      {printerConfig.printerName || t('printer_mode_system')}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                  {systemPrinters.length === 0 ? (
                    <DropdownMenuItem disabled>
                      <span className="text-xs opacity-70">—</span>
                    </DropdownMenuItem>
                  ) : (
                    systemPrinters.map((name) => (
                      <DropdownMenuItem
                        key={name}
                        onSelect={() =>
                          dispatch(updatePrinterConfig({ printerName: name }))
                        }
                      >
                        <span className="text-xs truncate">{name}</span>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => void loadNativeInfo()}
                title={t('refresh')}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {/* Paper Width & Cash Drawer */}
          <div className="flex items-center justify-between gap-4 flex-wrap pt-1">
            <div className="flex items-center gap-2">
              <TextSmallYambi uppercase weight="semibold" text={t('paper_width')} />
              <div className="inline-flex gap-1.5">
                {([58, 80] as const).map((w) => (
                  <Button
                    key={w}
                    type="button"
                    size="sm"
                    variant={printerConfig.paperWidthMm === w ? 'default' : 'outline'}
                    onClick={() => dispatch(updatePrinterConfig({ paperWidthMm: w }))}
                    className="h-7 px-2.5 text-xs font-mono"
                  >
                    {w}mm
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <YambiText size="small" weight="medium" text={t('open_cash_drawer')} />
              <Switch
                checked={printerConfig.openDrawer}
                onCheckedChange={(checked) =>
                  dispatch(updatePrinterConfig({ openDrawer: checked }))
                }
              />
            </div>
          </div>

          {/* Test Print & Open Cash Drawer */}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={testingPrint}
              onClick={() => void handleTestPrint()}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('test_print')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleOpenDrawer()}
            >
              <span>{t('open_cash_drawer')}</span>
            </Button>
          </div>

          {printerFeedback && (
            <YambiText
              size="small"
              color={printerFeedback.ok ? 'success' : 'error'}
              text={printerFeedback.text}
            />
          )}
        </div>
      </YambiCard>

      {/* Database Backup & Restore (assemble.db) */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
            <TextBigYambi text={t('database_backup')} />
          </div>
          <div className="flex items-center gap-2">
            {dbInfo?.db_exists && (
              <YambiBadge tone="default" className="font-mono">
                assemble.db · {formatFileSize(dbInfo.db_size_bytes)}
              </YambiBadge>
            )}
            <Button
              type="button"
              size="sm"
              loading={creatingBackup}
              onClick={() => void handleBackupNow()}
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              <span>{t('backup_now')}</span>
            </Button>
          </div>
        </div>

        <TextSmallYambi text={t('auto_backup_info')} />

        {backupFeedback && (
          <YambiText
            size="small"
            color={backupFeedback.ok ? 'success' : 'error'}
            text={backupFeedback.text}
          />
        )}

        {loadingDbInfo ? (
          <TextSmallYambi text="..." />
        ) : !dbInfo || dbInfo.backups.length === 0 ? (
          <TextSmallYambi text={t('no_backups_yet')} />
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {dbInfo.backups.slice(0, 10).map((b) => {
              const isConfirming = confirmRestoreFile === b.filename;
              return (
                <div
                  key={b.filename}
                  className="py-2.5 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="min-w-0 flex flex-col">
                    <YambiText
                      size="small"
                      weight="semibold"
                      className="font-mono"
                      text={b.filename}
                      numberLines={1}
                    />
                    <TextSmallYambi
                      text={`${formatFileSize(b.size_bytes)} · ${new Date(
                        b.modified_epoch_ms
                      ).toLocaleString()}`}
                    />
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <TextSmallYambi
                        color="error"
                        text={t('restore_backup_confirm')}
                        className="max-w-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={Boolean(restoringFile)}
                        onClick={() => setConfirmRestoreFile(null)}
                      >
                        {t('cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        loading={restoringFile === b.filename}
                        onClick={() => void handleRestore(b.filename)}
                      >
                        {t('restore_backup')}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setConfirmRestoreFile(b.filename)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('restore_backup')}</span>
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => void handleDeleteBackup(b.filename)}
                        title={t('delete')}
                      >
                        <Trash2
                          className="w-3.5 h-3.5"
                          style={{ color: 'var(--yambi-error)' }}
                        />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </YambiCard>

      <LogoutConfirmModal open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
};

export default SettingsPage;
