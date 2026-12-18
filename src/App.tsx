import { motion } from 'framer-motion';
import { Globe, Palette, Wifi, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import yambiLogo from './assets/logo_icon.png';
import { SUPPORTED_LANGUAGES, resolveLanguageCode } from './lang/languages';
import { useAppDispatch, useAppSelector } from './store/app/hooks';
import { selectApp } from './store/reducers/appSlice';
import { selectPersistedApp, setLanguageApp, setThemeSet } from './store/reducers/persistedAppSlice';
import { selectTheme, setTheme } from './store/reducers/themeSlice';
import { BASE_THEMES } from './theme/themes';

const THEME_LABEL_KEYS: Record<string, string> = {
  default: 'default_t',
  white: 'white_t',
  dark: 'dark_t',
  black: 'black_t',
};

export function App() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { connected } = useAppSelector(selectApp);
  const { langApp } = useAppSelector(selectPersistedApp);
  const currentTheme = useAppSelector(selectTheme);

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
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="w-full max-w-md rounded-2xl p-8 shadow-lg border flex flex-col items-center gap-6"
        style={{
          backgroundColor: 'var(--yambi-card)',
          borderColor: 'var(--yambi-border)',
        }}
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.08, type: 'spring', stiffness: 260, damping: 22 }}
          className="flex flex-col items-center gap-3"
        >
          <img
            src={yambiLogo}
            alt="Yambi"
            className="w-20 h-20 rounded-2xl object-contain shadow-md"
          />
          <h1 className="text-2xl font-bold tracking-tight">Yambi</h1>
          <p className="text-sm text-center" style={{ color: 'var(--yambi-gray)' }}>
            {t('welcome')} — {t('signin')}
          </p>
        </motion.div>

        {/* Connection status */}
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border"
          style={{
            borderColor: 'var(--yambi-border)',
            color: connected ? 'var(--yambi-success)' : 'var(--yambi-error)',
          }}
        >
          {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span>{connected ? t('online') : t('waiting_for_network')}</span>
        </div>

        {/* Language selector (all 23 locales) */}
        <div className="w-full flex flex-col gap-2">
          <label
            htmlFor="yambi-lang-select"
            className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5"
            style={{ color: 'var(--yambi-gray)' }}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t('language')}</span>
          </label>
          <select
            id="yambi-lang-select"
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

        {/* Theme switcher (prepared for Yambi Theme System) */}
        <div className="w-full flex flex-col gap-2">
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
      </motion.div>
    </div>
  );
}

export default App;
