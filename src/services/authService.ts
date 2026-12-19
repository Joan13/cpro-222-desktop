import apiClient from './api';
import { disconnectSocket } from './socket';
import { SMS_API_ID, SMS_API_PASSWORD } from '../config/env';
import { getDb } from '../db/client';
import {
  clearAllLocalUserData,
  getPendingOutboxCount,
  saveUserToSqlite,
} from '../db/repositories/authRepo';
import { upsertGroupedTransactionsInSqlite } from '../db/repositories/groupedTransactionsRepo';
import type { AppDispatch } from '../store/app/store';
import { resetAppTransientState } from '../store/reducers/appSlice';
import {
  resetPersistedBusinessSelection,
  setActiveBusinessId,
  setActiveSalesPointId,
} from '../store/reducers/persistedAppSlice';
import { clearUser, updateUser } from '../store/reducers/userSlice';
import type { TUser } from '../types/types';

export interface ExistingPhoneUserInfo {
  exists: boolean;
  user_names?: string;
  username?: string;
  user_profile?: string;
  country?: string;
  gender?: number;
}

export interface SignupRequestPayload {
  names: string;
  username: string;
  phone_number: string;
  gender: number;
  country: string;
  contacts: unknown[];
  google_email: string;
}

export type SyncProgressCallback = (progress: number) => void;

/**
 * Normalizes a Yambi username to lowercase with a single leading `@`.
 */
export const normalizeUsername = (raw: string): string => {
  const clean = (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_.]/g, '');
  return clean ? `@${clean}` : '';
};

export const validateUsernameFormat = (
  username: string
): { valid: boolean; errorKey?: string } => {
  if (!username) {
    return { valid: false, errorKey: 'username_invalid' };
  }
  const clean = username.startsWith('@') ? username.slice(1) : username;
  if (clean.length < 3 || clean.length > 20) {
    return { valid: false, errorKey: 'username_invalid' };
  }
  if (!/^[a-z0-9_.]{3,20}$/.test(clean)) {
    return { valid: false, errorKey: 'username_invalid' };
  }
  return { valid: true };
};

export const generateSuggestedUsername = (names: string): string => {
  if (!names || names.trim().length === 0) {
    const rand = Math.floor(100 + Math.random() * 900);
    return `@user_${rand}`;
  }
  const parts = names
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);

  let base = parts.join('_');
  if (!base) base = 'user';
  if (base.length > 15) base = base.substring(0, 15);

  const randomSuffix = Math.floor(100 + Math.random() * 900);
  return `@${base}_${randomSuffix}`;
};

export const generateSixDigitCode = (): string => {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return String(digits);
};

/**
 * Checks whether a username is available on the Yambi backend.
 */
export const checkUsernameAvailability = async (
  username: string,
  currentUserId?: string
): Promise<{ available: boolean; reason?: string }> => {
  const formatted = normalizeUsername(username);
  const validation = validateUsernameFormat(formatted);
  if (!validation.valid) {
    return { available: false, reason: validation.errorKey };
  }

  try {
    const response = await apiClient.post(
      '/yambi/API/check_username',
      {
        username: formatted,
        user_id: currentUserId,
      },
      { timeout: 8000 }
    );

    const data = response?.data;
    if (data) {
      if (data.available !== undefined) {
        return {
          available: Boolean(data.available),
          reason: data.available ? undefined : 'username_taken',
        };
      }
      if (data.success === '1' || data.status === 200) {
        return { available: true };
      }
      if (data.success === '0' || data.status === 409) {
        return { available: false, reason: 'username_taken' };
      }
    }
    return { available: true };
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 409) {
      return { available: false, reason: 'username_taken' };
    }
    return { available: true };
  }
};

/**
 * Checks whether a phone number already belongs to a registered Yambi user.
 * Mirrors mobile: /yambi/API/check_phone_number with fallback to /yambi/API/fetch_user_data.
 */
export const checkExistingUserByPhone = async (
  fullPhoneNumber: string
): Promise<ExistingPhoneUserInfo> => {
  const cleanPhone = fullPhoneNumber.trim();
  if (!cleanPhone) {
    return { exists: false };
  }

  try {
    const res = await apiClient.post(
      '/yambi/API/check_phone_number',
      { phone_number: cleanPhone },
      { timeout: 6000 }
    );
    const data = res.data;
    if (
      data?.success === '1' ||
      data?.message === '1' ||
      data?.user ||
      data?.data ||
      data?.assemble
    ) {
      const u = data.user || data.data || data.assemble || {};
      if (u.user_names || u.phone_number || u._id) {
        return {
          exists: true,
          user_names: u.user_names || '',
          username: u.username ? normalizeUsername(u.username) : '',
          user_profile: u.user_profile || '',
          country: u.country || '',
          gender:
            typeof u.gender === 'number'
              ? u.gender
              : parseInt(String(u.gender), 10) || 0,
        };
      }
    }
  } catch {
    // Fallback to fetch_user_data below
  }

  try {
    const res = await apiClient.post(
      '/yambi/API/fetch_user_data',
      { user: cleanPhone },
      { timeout: 6000 }
    );
    const data = res.data;
    if (
      data?.success === '1' &&
      data?.assemble &&
      (data.assemble.user_names || data.assemble.phone_number)
    ) {
      const u = data.assemble;
      return {
        exists: true,
        user_names: u.user_names || '',
        username: u.username ? normalizeUsername(u.username) : '',
        user_profile: u.user_profile || '',
        country: u.country || '',
        gender:
          typeof u.gender === 'number'
            ? u.gender
            : parseInt(String(u.gender), 10) || 0,
      };
    }
  } catch {
    // Proceed as normal signup flow
  }

  return { exists: false };
};

/**
 * Triggers SMS OTP dispatch via the same provider used by Yambi Mobile.
 */
export const sendSmsOtpCode = async (
  targetFullPhone: string,
  code: string,
  verificationMessagePrefix: string
): Promise<void> => {
  if (!SMS_API_ID || !SMS_API_PASSWORD) {
    // Dev/local environment without SMS credentials configured
    return;
  }

  const smsURL =
    'https://api2.dream-digital.info/api/SendSMS?' +
    `api_id=${encodeURIComponent(SMS_API_ID)}` +
    `&api_password=${encodeURIComponent(SMS_API_PASSWORD)}` +
    '&sms_type=T&encoding=T&sender_id=Yambi' +
    `&phonenumber=${encodeURIComponent(targetFullPhone)}` +
    `&textmessage=${encodeURIComponent(`${verificationMessagePrefix} ${code}`)}`;

  try {
    await fetch(smsURL, {
      method: 'GET',
      redirect: 'follow',
      mode: 'no-cors',
    });
  } catch {
    // Non-blocking (mirrors mobile behavior)
  }
};

/**
 * Calls /yambi/API/signup to authenticate or create the Yambi account.
 */
export const submitPhoneSignup = async (payload: SignupRequestPayload) => {
  const response = await apiClient.post('/yambi/API/signup', payload, {
    timeout: 20000,
  });
  return response.data;
};

/**
 * Hydrates the authentication payload returned by /yambi/API/signup (or /yambi/API/auth/oauth)
 * into local SQLite `assemble.db` and dispatches user/selection state to Redux.
 */
export const syncAuthPayloadToSqliteAndStore = async ({
  data,
  dispatch,
  fallbackNames = '',
  fallbackUsername = '',
  onProgress,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  dispatch: AppDispatch;
  fallbackNames?: string;
  fallbackUsername?: string;
  onProgress?: SyncProgressCallback;
}): Promise<TUser> => {
  onProgress?.(10);

  const assemble = data?.assemble || {};
  const businesses: Record<string, unknown>[] = Array.isArray(data?.businesses)
    ? data.businesses
    : [];
  const sellsPoints: Record<string, unknown>[] = Array.isArray(data?.sells_points)
    ? data.sells_points
    : [];
  const businessUsers: Record<string, unknown>[] = Array.isArray(data?.users)
    ? data.users
    : [];
  const items: Record<string, unknown>[] = Array.isArray(data?.items)
    ? data.items
    : [];
  const prices: Record<string, unknown>[] = Array.isArray(data?.prices)
    ? data.prices
    : [];
  const sales: Record<string, unknown>[] = Array.isArray(data?.sales)
    ? data.sales
    : [];
  const payments: Record<string, unknown>[] = Array.isArray(data?.payments)
    ? data.payments
    : [];
  const groupedTransactions: Record<string, unknown>[] = Array.isArray(
    data?.grouped_transactions
  )
    ? data.grouped_transactions
    : [];

  const resolvedUserId = String(
    assemble._id || assemble.user_id || assemble.phone_number || ''
  );

  const userData: TUser = {
    user_id: resolvedUserId,
    user_names: String(assemble.user_names || fallbackNames || ''),
    username: assemble.username
      ? normalizeUsername(String(assemble.username))
      : fallbackUsername
      ? normalizeUsername(fallbackUsername)
      : '',
    phone_number: String(assemble.phone_number || resolvedUserId || ''),
    gender:
      typeof assemble.gender === 'number'
        ? assemble.gender
        : parseInt(String(assemble.gender), 10) || 0,
    birth_date: String(assemble.birth_date || ''),
    country: String(assemble.country || ''),
    user_profile: String(assemble.user_profile || ''),
    profession: String(assemble.profession || ''),
    bio: String(assemble.bio || ''),
    user_email: String(assemble.user_email || ''),
    google_sub: String(assemble.google_sub || ''),
    apple_sub: String(assemble.apple_sub || ''),
    auth_providers: Array.isArray(assemble.auth_providers)
      ? assemble.auth_providers.map(String)
      : ['phone'],
    user_address: String(assemble.user_address || ''),
    status_information: String(
      assemble.status_information || 'Yambi is you and I, toi et moi :)'
    ),
    user_password: String(assemble.user_password || ''),
    account_privacy:
      typeof assemble.account_privacy === 'number'
        ? assemble.account_privacy
        : parseInt(String(assemble.account_privacy), 10) || 0,
    user_level: Number(assemble.user_level) || 0,
    user_active: Number(assemble.user_active) || 1,
    user_verified: Number(assemble.user_verified) || 0,
    user_verified_at: String(assemble.user_verified_at || ''),
    notification_token: String(assemble.notification_token || ''),
    createdAt: String(assemble.createdAt || ''),
    updatedAt: String(assemble.updatedAt || ''),
  };

  try {
    await saveUserToSqlite(userData);
  } catch (err) {
    console.error('[authService] Failed saving user_data to assemble.db:', err);
  }
  onProgress?.(25);

  let db = null;
  try {
    db = await getDb();
  } catch (err) {
    console.error('[authService] Failed opening assemble.db during hydration:', err);
  }

  if (db) {
    try {
    // 1. Businesses
    for (const b of businesses) {
      if (parseInt(String(b.business_active ?? 1), 10) === 2) continue;
      await db.execute(
        `INSERT OR REPLACE INTO businesses (
          _id, business_name, business_description, business_logo, business_phone,
          business_email, business_address, business_country, business_currency,
          business_type, business_owner, tax_rate, active, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          String(b._id || ''),
          String(b.business_name || ''),
          String(b.description_service || b.slogan || ''),
          String(b.logo || ''),
          String(b.phone_number || ''),
          String(b.emails || ''),
          String(b.business_address || ''),
          String(b.country || ''),
          String(b.currency || 'USD'),
          String(b.category || ''),
          String(b.phone_number || ''),
          0,
          parseInt(String(b.business_active ?? 1), 10) || 1,
          JSON.stringify(b),
          String(b.createdAt || ''),
          String(b.updatedAt || ''),
        ]
      );
    }
    onProgress?.(40);

    // 2. Sells Points
    for (const sp of sellsPoints) {
      if (parseInt(String(sp.sells_point_active ?? 1), 10) === 2) continue;
      await db.execute(
        `INSERT OR REPLACE INTO sells_points (
          _id, business_id, sells_point_name, sells_point_address, sells_point_phone,
          tax_rate, active, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          String(sp._id || ''),
          String(sp.business_id || ''),
          String(sp.sells_point_name || ''),
          String(sp.sells_point_address || ''),
          String(sp.phone_number || ''),
          parseFloat(String(sp.tva ?? 0)) || 0,
          parseInt(String(sp.sells_point_active ?? 1), 10) || 1,
          JSON.stringify(sp),
          String(sp.createdAt || ''),
          String(sp.updatedAt || ''),
        ]
      );
    }
    onProgress?.(52);

    // 3. Business Users
    for (const bu of businessUsers) {
      const memberPhone = String(bu.user || bu.phone_number || '').trim();
      await db.execute(
        `INSERT OR REPLACE INTO business_users (
          _id, business_id, sales_point_id, user_id, user_names, phone_number,
          level, active, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          String(bu._id || ''),
          String(bu.business_id || ''),
          String(bu.sales_point_id || ''),
          memberPhone,
          String(bu.user_name || ''),
          memberPhone,
          parseInt(String(bu.level ?? 3), 10) || 3,
          bu.user_active !== undefined ? parseInt(String(bu.user_active), 10) : 1,
          JSON.stringify(bu),
          String(bu.createdAt || ''),
          String(bu.updatedAt || ''),
        ]
      );
    }
    onProgress?.(64);

    // 4. Articles
    for (const it of items) {
      await db.execute(
        `INSERT OR REPLACE INTO business_articles (
          _id, business_id, sales_point_id, item_name, item_description, item_category,
          item_barcode, item_image, items_number_stock, items_number_warehouse,
          alert_low_stock, discount_percentage, discount_start_date, discount_end_date,
          expiry_date, variants_json, active, uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
        [
          String(it._id || ''),
          String(it.business_id || ''),
          String(it.sales_point_id || ''),
          String(it.item_name || ''),
          String(it.description_item || it.slogan || ''),
          String(it.category || ''),
          String(it.barcode || ''),
          String(it.images || ''),
          parseFloat(String(it.items_number_stock ?? 0)) || 0,
          parseFloat(String(it.items_number_warehouse ?? 0)) || 0,
          parseFloat(String(it.alert_low_stock ?? 5)) || 5,
          parseFloat(String(it.discount_percentage ?? 0)) || 0,
          String(it.discount_start_date || ''),
          String(it.discount_end_date || ''),
          String(it.expiry_date || ''),
          JSON.stringify({
            colors: it.colors,
            sizes: it.sizes,
            weights: it.weights,
          }),
          it.item_active !== undefined && it.item_active !== null && !Number.isNaN(parseInt(String(it.item_active), 10))
            ? parseInt(String(it.item_active), 10)
            : 1,
          1,
          JSON.stringify(it),
          String(it.createdAt || ''),
          String(it.updatedAt || ''),
        ]
      );
    }
    onProgress?.(76);

    // 5. Prices
    const parseNum = (val: unknown): number => {
      if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
      if (val === null || val === undefined) return 0;
      const n = parseFloat(String(val).trim().replace(/\s+/g, '').replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    };

    for (const p of prices) {
      const priceId = String(p._id || '').trim();
      const rawItemId = String(p.item_id || '').trim();
      const itemId =
        rawItemId || (priceId.startsWith('G') ? priceId.slice(1) : priceId);
      if (!priceId) continue;
      await db.execute(
        `INSERT OR REPLACE INTO item_prices (
          _id, item_id, business_id, cost_price, selling_price, wholesale_price,
          currency, active, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          priceId,
          itemId,
          String(p.business_id || ''),
          parseNum(p.wholesale_cost_price ?? p.cost_price),
          parseNum(p.retail_selling_price ?? p.selling_price),
          parseNum(p.wholesale_selling_price ?? p.wholesale_price),
          String(p.currency ?? ''),
          1,
          JSON.stringify(p),
          String(p.createdAt || ''),
          String(p.updatedAt || ''),
        ]
      );
    }
    onProgress?.(85);

    // 6. Sales
    for (const s of sales) {
      const qty = parseFloat(String(s.number ?? 1)) || 1;
      const unitPrice = parseFloat(String(s.selling_price ?? 0)) || 0;
      await db.execute(
        `INSERT OR REPLACE INTO business_items_sale (
          _id, business_id, sales_point_id, item_id, item_name, quantity,
          unit_price, total_price, discount, currency, type_sale, sale_operator,
          buyer_name, buyer_phone, payment_method, status, uploaded, raw_json,
          createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          String(s._id || ''),
          String(s.business_id || ''),
          String(s.sales_point_id || ''),
          String(s.item_id || ''),
          String(s.item_name || ''),
          qty,
          unitPrice,
          qty * unitPrice,
          parseFloat(String(s.discount_price ?? 0)) || 0,
          String(s.currency ?? 'USD'),
          parseInt(String(s.type_sale ?? 0), 10) || 0,
          String(s.sale_operator || ''),
          String(s.buyer_name || ''),
          String(s.buyer_phone || ''),
          String(s.payment_method || 'cash'),
          parseInt(String(s.sale_active ?? 1), 10) || 1,
          1,
          JSON.stringify(s),
          String(s.createdAt || ''),
          String(s.updatedAt || ''),
        ]
      );
    }
    onProgress?.(93);

    // 7. Payments
    for (const pay of payments) {
      await db.execute(
        `INSERT OR REPLACE INTO payments (
          _id, business_id, sales_point_id, sale_id, reservation_id, amount,
          currency, payment_method, payment_status, operator_id, notes,
          uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          String(pay._id || ''),
          String(pay.business_id || ''),
          String(pay.sales_point_id || ''),
          String(pay.sale_id || ''),
          String(pay.reservation_id || ''),
          parseFloat(String(pay.amount ?? 0)) || 0,
          String(pay.currency ?? '0'),
          String(pay.payment_method ?? '0'),
          parseInt(String(pay.payment_status ?? 1), 10) || 1,
          String(pay.agent_paid || ''),
          typeof pay.payment_details === 'string'
            ? pay.payment_details
            : JSON.stringify(pay.payment_details || {}),
          1,
          JSON.stringify(pay),
          String(pay.createdAt || ''),
          String(pay.updatedAt || ''),
        ]
      );
    }
    await upsertGroupedTransactionsInSqlite(groupedTransactions);
    } catch (err) {
      console.error('[authService] SQLite hydration error:', err);
    }
  }

  // Update Redux store & auto-select first active business / sales point
  dispatch(updateUser(userData));

  const firstActiveBusiness = businesses.find(
    (b) => parseInt(String(b.business_active ?? 1), 10) !== 2
  );
  if (firstActiveBusiness?._id) {
    const bizId = String(firstActiveBusiness._id);
    dispatch(setActiveBusinessId(bizId));
    const firstSp = sellsPoints.find(
      (sp) =>
        String(sp.business_id) === bizId &&
        parseInt(String(sp.sells_point_active ?? 1), 10) !== 2
    );
    if (firstSp?._id) {
      dispatch(setActiveSalesPointId(String(firstSp._id)));
    }
  }

  onProgress?.(100);
  return userData;
};

/**
 * Checks pending outbox operations before logging out.
 */
export const checkUnsyncedBeforeLogout = async (): Promise<number> => {
  return getPendingOutboxCount();
};

/**
 * Performs a clean logout: disconnects socket, wipes local SQLite tables, resets Redux state.
 */
export const performLogout = async (dispatch: AppDispatch): Promise<void> => {
  disconnectSocket();
  await clearAllLocalUserData();
  dispatch(clearUser());
  dispatch(resetPersistedBusinessSelection());
  dispatch(resetAppTransientState());
};
