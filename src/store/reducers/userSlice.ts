import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../app/store';
import type { TUser } from '../../types/types';

export const initialUserState: TUser = {
  user_id: '0',
  user_names: '',
  username: '',
  phone_number: '',
  gender: 0,
  birth_date: '',
  country: '',
  user_profile: '',
  profession: '',
  notification_token: '',
  bio: '',
  user_email: '',
  google_sub: '',
  apple_sub: '',
  auth_providers: ['phone'],
  user_address: '',
  status_information: '',
  user_password: '',
  account_privacy: 0,
  user_level: 0,
  user_active: 1,
  user_verified: 0,
  user_verified_at: '',
  createdAt: '',
  updatedAt: '',
};

export const userSlice = createSlice({
  name: 'user_data',
  initialState: initialUserState,
  reducers: {
    updateUser: (_state, action: PayloadAction<Partial<TUser>>) => ({
      ...initialUserState,
      ...action.payload,
      username: action.payload.username || '',
      user_level: action.payload.user_level || 0,
      user_active: action.payload.user_active ?? 1,
      user_verified: action.payload.user_verified || 0,
      user_verified_at: action.payload.user_verified_at || '',
      auth_providers: action.payload.auth_providers || ['phone'],
    }),
    updateUserProfile: (state, action: PayloadAction<string>) => {
      state.user_profile = action.payload;
    },
    clearUser: () => initialUserState,
  },
});

export const { updateUser, updateUserProfile, clearUser } = userSlice.actions;
export const selectUser = (state: RootState) => state.user_data;
export const selectIsAuthenticated = (state: RootState) =>
  Boolean(state.user_data.user_id && state.user_data.user_id !== '0');

export default userSlice.reducer;
