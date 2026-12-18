import { useState } from 'react';
import { Bell, Globe, LogOut, Palette, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LogoutConfirmModal from '../../components/auth/LogoutConfirmModal';
import { Button } from '../../components/ui/button';
import LanguageDropdown from '../../components/ui/LanguageDropdown';
import { Switch } from '../../components/ui/switch';
import { YambiAvatar, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  selectPersistedApp,
  setThemeSet,
  updateAppDescription,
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
  const { app_description } = useAppSelector(selectPersistedApp);
  const [logoutOpen, setLogoutOpen] = useState(false);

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

        <div className="flex flex-col divide-y" style={{ borderColor: 'var(--yambi-border)' }}>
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

      <LogoutConfirmModal open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
};

export default SettingsPage;
