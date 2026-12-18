import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  type WebStorage,
} from 'redux-persist';
import appReducer from '../reducers/appSlice';
import userReducer from '../reducers/userSlice';
import themeReducer from '../reducers/themeSlice';
import persistedAppReducer from '../reducers/persistedAppSlice';

/**
 * Native ESM-safe WebStorage adapter for redux-persist (avoids CJS interop bugs
 * with `redux-persist/lib/storage` in Vite 8 / Rolldown).
 */
const safeLocalStorage: WebStorage = {
  getItem: (key: string): Promise<string | null> => {
    try {
      return Promise.resolve(window.localStorage.getItem(key));
    } catch {
      return Promise.resolve(null);
    }
  },
  setItem: (key: string, value: string): Promise<void> => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota / private mode errors
    }
    return Promise.resolve();
  },
  removeItem: (key: string): Promise<void> => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore errors
    }
    return Promise.resolve();
  },
};

const persistConfig = {
  key: 'yambi_desktop_root',
  storage: safeLocalStorage,
  whitelist: ['app_theme', 'user_data', 'persisted_app'],
};

const rootReducers = combineReducers({
  app: appReducer,
  user_data: userReducer,
  app_theme: themeReducer,
  persisted_app: persistedAppReducer,
});

const persistedReducer = persistReducer(persistConfig, rootReducers);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const persistor = persistStore(store);
export default store;
