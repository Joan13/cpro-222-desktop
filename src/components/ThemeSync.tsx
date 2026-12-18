import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../store/app/hooks';
import { selectTheme } from '../store/reducers/themeSlice';
import { selectPersistedApp } from '../store/reducers/persistedAppSlice';
import { setConnected } from '../store/reducers/appSlice';
import { applyThemeCssVariables } from '../theme/themes';
import { applyAppLanguage } from '../lang/i18n';
import { getDb } from '../db/client';

/**
 * Synchronizes global desktop runtime state:
 * - Projects Redux `app_theme` into CSS custom properties & dark mode class
 * - Syncs Redux `persisted_app.langApp` with i18next & RTL document direction
 * - Tracks browser/Tauri online/offline status in Redux `app.connected`
 * - Initializes local SQLite `assemble.db` & migrations on startup
 */
export const ThemeSync = () => {
  const dispatch = useAppDispatch();
  const theme = useAppSelector(selectTheme);
  const { langApp } = useAppSelector(selectPersistedApp);

  useEffect(() => {
    applyThemeCssVariables(theme);
  }, [theme]);

  useEffect(() => {
    applyAppLanguage(langApp || undefined);
  }, [langApp]);

  useEffect(() => {
    const handleOnline = () => dispatch(setConnected(true));
    const handleOffline = () => dispatch(setConnected(false));

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    dispatch(setConnected(navigator.onLine));

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [dispatch]);

  useEffect(() => {
    void getDb().catch((err) => {
      console.error('[assemble.db] Initialization failed:', err);
    });
  }, []);

  return null;
};

export default ThemeSync;
