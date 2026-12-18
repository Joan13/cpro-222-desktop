import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import type { TAppStore, TCartItem, TDesktopModuleId } from '../../types/types';

const initialState: TAppStore = {
  activeModule: 'home',
  activeBusinessSection: 'overview',
  loading: false,
  loading_button: false,
  loading_header: false,
  modal_app: false,
  connected: typeof navigator !== 'undefined' ? navigator.onLine : true,
  socketConnected: false,
  isSyncing: false,
  syncPendingCount: 0,
  lastSyncedAt: null,
  text_business_search: '',
  business_items_filter: '',
  search_yambi_text: '',
  search_yambi: false,
  posCart: [],
  business_opened: false,
  chat_opened: false,
  app_opened: false,
  expenses_opened: false,
};

export const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setActiveModule: (state, action: PayloadAction<TDesktopModuleId>) => {
      state.activeModule = action.payload;
    },
    setActiveBusinessSection: (state, action: PayloadAction<string>) => {
      state.activeBusinessSection = action.payload;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.loading = action.payload;
    },
    setLoadingButton: (state, action: PayloadAction<boolean>) => {
      state.loading_button = action.payload;
    },
    setLoadingHeader: (state, action: PayloadAction<boolean>) => {
      state.loading_header = action.payload;
    },
    setShowModalApp: (state, action: PayloadAction<boolean>) => {
      state.modal_app = action.payload;
    },
    setConnected: (state, action: PayloadAction<boolean>) => {
      state.connected = action.payload;
    },
    setSocketConnected: (state, action: PayloadAction<boolean>) => {
      state.socketConnected = action.payload;
    },
    setIsSyncing: (state, action: PayloadAction<boolean>) => {
      state.isSyncing = action.payload;
    },
    setSyncPendingCount: (state, action: PayloadAction<number>) => {
      state.syncPendingCount = action.payload;
    },
    setLastSyncedAt: (state, action: PayloadAction<string | null>) => {
      state.lastSyncedAt = action.payload;
    },
    setTextBusinessSearch: (state, action: PayloadAction<string>) => {
      state.text_business_search = action.payload;
    },
    setBusinessItemsFilter: (state, action: PayloadAction<string>) => {
      state.business_items_filter = action.payload;
    },
    setSearchYambiText: (state, action: PayloadAction<string>) => {
      state.search_yambi_text = action.payload;
    },
    setSearchYambi: (state, action: PayloadAction<boolean>) => {
      state.search_yambi = action.payload;
    },
    addToPosCart: (state, action: PayloadAction<TCartItem>) => {
      const existing = state.posCart.find(
        (item) =>
          item.item_id === action.payload.item_id &&
          item.sale_mode === action.payload.sale_mode
      );
      if (existing) {
        existing.quantity = Math.min(existing.quantity + action.payload.quantity, existing.max_stock || 999999);
      } else {
        state.posCart.push(action.payload);
      }
    },
    updatePosCartQuantity: (
      state,
      action: PayloadAction<{ item_id: string; sale_mode: 'retail' | 'wholesale'; quantity: number }>
    ) => {
      const idx = state.posCart.findIndex(
        (item) =>
          item.item_id === action.payload.item_id &&
          item.sale_mode === action.payload.sale_mode
      );
      if (idx !== -1) {
        if (action.payload.quantity <= 0) {
          state.posCart.splice(idx, 1);
        } else {
          state.posCart[idx].quantity = action.payload.quantity;
        }
      }
    },
    removeFromPosCart: (
      state,
      action: PayloadAction<{ item_id: string; sale_mode: 'retail' | 'wholesale' }>
    ) => {
      state.posCart = state.posCart.filter(
        (item) =>
          !(
            item.item_id === action.payload.item_id &&
            item.sale_mode === action.payload.sale_mode
          )
      );
    },
    clearPosCart: (state) => {
      state.posCart = [];
    },
    resetAppTransientState: () => initialState,
  },
});

export const {
  setActiveModule,
  setActiveBusinessSection,
  setLoading,
  setLoadingButton,
  setLoadingHeader,
  setShowModalApp,
  setConnected,
  setSocketConnected,
  setIsSyncing,
  setSyncPendingCount,
  setLastSyncedAt,
  setTextBusinessSearch,
  setBusinessItemsFilter,
  setSearchYambiText,
  setSearchYambi,
  addToPosCart,
  updatePosCartQuantity,
  removeFromPosCart,
  clearPosCart,
  resetAppTransientState,
} = appSlice.actions;

export const selectApp = (state: RootState) => state.app;
export default appSlice.reducer;
