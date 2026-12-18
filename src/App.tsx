import { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Globe, LogOut, Palette, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import yambiLogo from './assets/logo_icon.png';
import LogoutConfirmModal from './components/auth/LogoutConfirmModal';
import SignInPage from './pages/auth/SignInPage';
import { SUPPORTED_LANGUAGES, resolveLanguageCode } from './lang/languages';
import { useAppDispatch, useAppSelector } from './store/app/hooks';
import { selectApp } from './store/reducers/appSlice';
import {
  selectPersistedApp,
  setLanguageApp,
  setThemeSet,
} from './store/reducers/persistedAppSlice';
import { selectTheme, setTheme } from './store/reducers/themeSlice';
import { selectIsAuthenticated, selectUser } from './store/reducers/userSlice';
import { BASE_THEMES } from './theme/themes';

const THEME_LABEL_KEYS: Record<string, string> = {
  default: 'default_t',
  white: 'white_t',
  dark: 'dark_t',
  black: 'black_t',
};

const AuthenticatedPlaceholder = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { connected } = useAppSelector(selectApp);
  const { langApp } = useAppSelector(selectPersistedApp);
  const currentTheme = useAppSelector(selectTheme);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const activeLang = resolveLanguageCode(langApp || undefined);

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-6 transition-colors duration-200"
      style={{
        backgroundColor: 'var(--yambi-bg)',
        color: 'var(--yambi-text)',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md rounded-3xl p-8 shadow-xl border flex flex-col items-center gap-6"
        style={{
          backgroundColor: 'var(--yambi-card)',
          borderColor: 'var(--yambi-border)',
        }}
      >
        <img
          src={yambiLogo}
          alt="Yambi"
          className="w-16 h-16 rounded-2xl object-contain shadow-md"
        />

        <div className="text-center flex flex-col gap-1">
          <h1 className="text-xl font-bold">
            {t('welcome')}, {user.user_names}
          </h1>
          <p className="text-xs font-mono" style={{ color: 'var(--yambi-gray)' }}>
            {user.username || user.phone_number}
          </p>
        </div>

        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border"
          style={{
            borderColor: 'var(--yambi-border)',
            color: connected ? 'var(--yambi-success)' : 'var(--yambi-error)',
          }}
        >
          {connected ? (
            <Wifi className="w-3.5 h-3.5" />
          ) : (
            <WifiOff className="w-3.5 h-3.5" />
          )}
          <span>{connected ? t('online') : t('waiting_for_network')}</span>
        </div>

        {/* Language */}
        <div className="w-full flex flex-col gap-1.5">
          <label
            htmlFor="auth-lang-select"
            className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5"
            style={{ color: 'var(--yambi-gray)' }}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t('language')}</span>
          </label>
          <select
            id="auth-lang-select"
            value={activeLang}
            onChange={(e) => dispatch(setLanguageApp(e.target.value))}
            className="w-full rounded-xl px-3.5 py-2.5 text-sm border outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              color: 'var(--yambi-text)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName} ({lang.shortCode})
              </option>
            ))}
          </select>
        </div>

        {/* Themes */}
        <div className="w-full flex flex-col gap-1.5">
          <div
            className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5"
            style={{ color: 'var(--yambi-gray)' }}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{t('themes')}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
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
                  className="rounded-xl py-2 px-2 text-xs font-medium border transition-all cursor-pointer"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--yambi-btn-bg)'
                      : 'var(--yambi-bg)',
                    color: isSelected
                      ? 'var(--yambi-btn-fg)'
                      : 'var(--yambi-text)',
                    borderColor: isSelected
                      ? 'var(--yambi-btn-bg)'
                      : 'var(--yambi-border)',
                  }}
                >
                  {t(THEME_LABEL_KEYS[themeItem.name] || 'default_t')}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="w-full py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 border hover:opacity-85 transition-opacity cursor-pointer"
          style={{
            borderColor: 'var(--yambi-error)',
            color: 'var(--yambi-error)',
          }}
        >
          <LogOut className="w-4 h-4" />
          <span>{t('signout')}</span>
        </button>
      </motion.div>

      <LogoutConfirmModal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
      />
    </div>
  );
};

export function App() {
  const isAuthenticated = useAppSelector(selectIsAuthenticated);

  return (
    <Routes>
      <Route
        path="/signin"
        element={isAuthenticated ? <Navigate to="/" replace /> : <SignInPage />}
      />
      <Route
        path="/*"
        element={
          isAuthenticated ? (
            <AuthenticatedPlaceholder />
          ) : (
            <Navigate to="/signin" replace />
          )
        }
      />
    </Routes>
  );
}

export default App;
