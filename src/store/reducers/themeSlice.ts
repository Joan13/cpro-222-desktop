import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import type { TTheme } from '../../types/types';
import { whiteTheme } from '../../theme/themes';

const initialState: TTheme = whiteTheme;

export const themeSlice = createSlice({
  name: 'theme',
  initialState,
  reducers: {
    setTheme: (state, action: PayloadAction<TTheme>) => {
      state.dark = action.payload.dark;
      state.name = action.payload.name;
      state.statusbar = action.payload.statusbar;
      state.colors = {
        ...action.payload.colors,
        certified_badge: action.payload.colors.certified_badge || '#1DA1F2',
      };
    },
  },
});

export const { setTheme } = themeSlice.actions;
export const selectTheme = (state: RootState) => state.app_theme;
export default themeSlice.reducer;
