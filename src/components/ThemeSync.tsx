import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../store/app/hooks';
import { selectTheme } from '../store/reducers/themeSlice';
import { selectPersistedApp } from '../store/reducers/persistedAppSlice';
import { selectApp, setConnected, setSyncPendingCount } from '../store/reducers/appSlice';
import { selectIsAuthenticated, selectUser, updateUser } from '../store/reducers/userSlice';
import { applyThemeCssVariables } from '../theme/themes';
import { applyAppLanguage } from '../lang/i18n';
import { getDb } from '../db/client';
import {
  getPendingOutboxCount,
  getStoredUserFromSqlite,
} from '../db/repositories/authRepo';
import { syncAllBusinessDataFromServer } from '../services/businessSyncService';
import { connectSocket, disconnectSocket } from '../services/socket';
import { flushSyncOutbox } from '../services/syncEngine';

/**
 * Synchronizes global desktop runtime state:
 * - Projects Redux `app_theme` into CSS custom properties & dark mode class
 * - Syncs Redux `persisted_app.langApp` with i18next & RTL document direction
 * - Tracks browser/Tauri online/offline status in Redux `app.connected`
 * - Initializes local SQLite `assemble.db`, restores offline session if needed, and connects Socket.IO
 */
export const ThemeSync = () => {
  const dispatch = useAppDispatch();
  const theme = useAppSelector(selectTheme);
  const { langApp } = useAppSelector(selectPersistedApp);
  const { connected, socketConnected } = useAppSelector(selectApp);
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const user = useAppSelector(selectUser);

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

  // Initialize assemble.db & restore offline session from SQLite if Redux was empty
  useEffect(() => {
    let active = true;
    const bootstrapOfflineDb = async () => {
      try {
        await getDb();
        const storedUser = await getStoredUserFromSqlite();
        if (active && storedUser && !isAuthenticated) {
          dispatch(updateUser(storedUser));
        }
        const pending = await getPendingOutboxCount();
        if (active) {
          dispatch(setSyncPendingCount(pending));
        }
      } catch (err) {
        console.error('[assemble.db] Initialization failed:', err);
      }
    };
    void bootstrapOfflineDb();
    return () => {
      active = false;
    };
  }, [dispatch, isAuthenticated]);

  // Connect Socket.IO & sync latest business data automatically when authenticated & online
  useEffect(() => {
    if (isAuthenticated && connected && user.user_id && user.user_id !== '0') {
      connectSocket(user.user_id, user.phone_number);
      if (user.phone_number) {
        void syncAllBusinessDataFromServer(user.phone_number);
      }
    } else if (!isAuthenticated) {
      disconnectSocket();
    }
  }, [isAuthenticated, connected, user.user_id, user.phone_number]);

  // Automatically flush offline sync_outbox when online & socket connected
  useEffect(() => {
    if (isAuthenticated && connected && socketConnected) {
      void flushSyncOutbox();
    }
  }, [isAuthenticated, connected, socketConnected]);

  return null;
};

export default ThemeSync;
