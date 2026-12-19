import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import type {
  TAppDescription,
  TBusinessBadge,
  TBusinessSubscription,
  TChatSettings,
  TPersistedStore,
  TThermalPrinterConfig,
} from '../../types/types';

export const defaultThermalPrinterConfig: TThermalPrinterConfig = {
  enabled: false,
  mode: 'network',
  host: '192.168.1.100',
  port: 9100,
  printerName: '',
  paperWidthMm: 80,
  openDrawer: false,
};

export const defaultGlobalChatSettings: TChatSettings = {
  wallpaper: {
    type: 'default',
    showDoodle: true,
    doodleOpacity: 0.35,
  },
  showTimestamps: true,
  showReadReceipts: true,
  showBubbleShadow: false,
  messageSpacing: 4,
  footerStyle: 'large',
  appearanceStyle: 1,
};

export const defaultGlobalGroupChatSettings: TChatSettings = {
  wallpaper: {
    type: 'default',
    showDoodle: true,
    doodleOpacity: 0.35,
  },
  showTimestamps: true,
  showReadReceipts: true,
  showBubbleShadow: false,
  messageSpacing: 4,
  footerStyle: 'large',
  appearanceStyle: 3,
};

export const defaultAppDescription: TAppDescription = {
  type_sale_board: 0,
  after_sale: 1,
  close_sale_board_after_operation: 0,
  require_password_business: false,
  require_password_chat: false,
  require_password_app: false,
  require_password_expenses: false,
  tab_visible_chats: false,
  tab_visible_calls: false,
  tab_visible_marketplace: false,
  tab_visible_business: true,
  tab_visible_events: false,
  tab_visible_expenses: false,
  enable_expense_reminder_notifications: true,
  enable_low_stock_reminder_notifications: true,
  enable_sales_reminder_notifications: true,
};

const initialState: TPersistedStore = {
  langApp: '',
  theme_set: false,
  activeBusinessId: null,
  activeSalesPointId: null,
  sidebarCollapsed: false,
  business_badge: [],
  business_subscriptions: [],
  chatDrafts: {},
  status_badge: 0,
  calls_badge: 0,
  app_description: defaultAppDescription,
  global_chat_settings: defaultGlobalChatSettings,
  global_group_chat_settings: defaultGlobalGroupChatSettings,
  chat_settings: {},
  printerConfig: defaultThermalPrinterConfig,
};

export const persistedAppSlice = createSlice({
  name: 'persistedApp',
  initialState,
  reducers: {
    setThemeSet: (state, action: PayloadAction<boolean>) => {
      state.theme_set = action.payload;
    },
    setLanguageApp: (state, action: PayloadAction<string>) => {
      state.langApp = action.payload;
    },
    setActiveBusinessId: (state, action: PayloadAction<string | null>) => {
      state.activeBusinessId = action.payload;
    },
    setActiveSalesPointId: (state, action: PayloadAction<string | null>) => {
      state.activeSalesPointId = action.payload;
    },
    setSidebarCollapsed: (state, action: PayloadAction<boolean>) => {
      state.sidebarCollapsed = action.payload;
    },
    toggleSidebarCollapsed: (state) => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setAfterSale: (state, action: PayloadAction<number>) => {
      state.app_description.after_sale = action.payload;
    },
    setTypeSaleBoard: (state, action: PayloadAction<number>) => {
      state.app_description.type_sale_board = action.payload;
    },
    setCloseSaleBoardAfterOperation: (state, action: PayloadAction<number>) => {
      state.app_description.close_sale_board_after_operation = action.payload;
    },
    updateAppDescription: (state, action: PayloadAction<Partial<TAppDescription>>) => {
      state.app_description = {
        ...state.app_description,
        ...action.payload,
      };
    },
    setBusinessBadges: (state, action: PayloadAction<TBusinessBadge[]>) => {
      state.business_badge = action.payload;
    },
    setBusinessSubscriptions: (state, action: PayloadAction<TBusinessSubscription[]>) => {
      state.business_subscriptions = action.payload;
    },
    setChatDraft: (state, action: PayloadAction<{ chatId: string; text: string }>) => {
      if (!action.payload.text) {
        delete state.chatDrafts[action.payload.chatId];
      } else {
        state.chatDrafts[action.payload.chatId] = action.payload.text;
      }
    },
    updatePrinterConfig: (
      state,
      action: PayloadAction<Partial<TThermalPrinterConfig>>
    ) => {
      state.printerConfig = {
        ...defaultThermalPrinterConfig,
        ...(state.printerConfig || {}),
        ...action.payload,
      };
    },
    resetPersistedBusinessSelection: (state) => {
      state.activeBusinessId = null;
      state.activeSalesPointId = null;
      state.business_badge = [];
      state.business_subscriptions = [];
    },
  },
});

export const {
  setThemeSet,
  setLanguageApp,
  setActiveBusinessId,
  setActiveSalesPointId,
  setSidebarCollapsed,
  toggleSidebarCollapsed,
  setAfterSale,
  setTypeSaleBoard,
  setCloseSaleBoardAfterOperation,
  updateAppDescription,
  setBusinessBadges,
  setBusinessSubscriptions,
  setChatDraft,
  updatePrinterConfig,
  resetPersistedBusinessSelection,
} = persistedAppSlice.actions;

export const selectPersistedApp = (state: RootState) => state.persisted_app;
export default persistedAppSlice.reducer;
