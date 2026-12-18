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
} from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import appReducer from '../reducers/appSlice';
import userReducer from '../reducers/userSlice';
import themeReducer from '../reducers/themeSlice';
import persistedAppReducer from '../reducers/persistedAppSlice';

const persistConfig = {
  key: 'yambi_desktop_root',
  storage,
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
