import { DateTime } from 'luxon';
import { resolveLanguageCode, SUPPORTED_LANGUAGES } from '../lang/languages';
import type { TUser } from '../types/types';

// ============================================================================
// Yambi Desktop — Global Constants, Backend URLs & Shared Helpers
// (Mirrors `GlobalVariables.ts` from Yambi Mobile)
// ============================================================================

// Production (default — can also be overridden via `.env` VITE_REMOTE_HOST*)
export const remote_host =
  import.meta.env.VITE_REMOTE_HOST || 'https://server.yambi.net';
export const remote_host_server =
  import.meta.env.VITE_REMOTE_HOST_SERVER || 'https://server.yambi.net';
export const remote_host_web_socket =
  import.meta.env.VITE_REMOTE_HOST_WS || 'wss://server.yambi.net';
export const media_url =
  import.meta.env.VITE_MEDIA_URL || 'https://server.yambi.net/media';
export const socket_path = import.meta.env.VITE_SOCKET_PATH || '/ws';

// Local / Staging presets (uncomment if testing against a local backend):
// export const remote_host = 'http://192.168.43.127:3452';
// export const remote_host_server = 'http://192.168.43.127';
// export const remote_host_web_socket = 'ws://192.168.43.127:3453';
// export const media_url = 'http://192.168.43.127/backnode/media';

// export const remote_host = 'http://147.79.114.220:3452';
// export const remote_host_server = 'http://147.79.114.220';
// export const remote_host_web_socket = 'ws://147.79.114.220:3453';
// export const media_url = 'https://server.yambi.net/backnode/media';

// SMS OTP Provider (Dream Digital)
export const SMS_API_ID = import.meta.env.VITE_SMS_API_ID || '';
export const SMS_API_PASSWORD = import.meta.env.VITE_SMS_API_PASSWORD || '';

// Local SQLite Database
export const SQLITE_DB_NAME = 'assemble.db';
export const SQLITE_DB_URL = `sqlite:${SQLITE_DB_NAME}`;

// App Identity
export const APP_NAME = 'Yambi';
export const APP_VERSION = '0.1.0';

// ============================================================================
// Helper Functions
// ============================================================================

const resolveIntlLocale = (lang?: string): string => {
  const code = resolveLanguageCode(lang);
  return SUPPORTED_LANGUAGES.find((l) => l.code === code)?.intlLocale || 'en';
};

export const getDateFormat = (
  date: string,
  lang?: string,
  flag?: number
): string => {
  if (!date) return '';
  try {
    const dt = DateTime.fromISO(date).setLocale(resolveIntlLocale(lang));
    if (!dt.isValid) return date;
    if (flag === 1) return dt.toFormat('yyyy-MM-dd');
    return dt.toLocaleString(DateTime.DATE_FULL);
  } catch {
    return date;
  }
};

export const getHourFormat = (
  date: string,
  lang?: string,
  flag?: number
): string => {
  if (!date) return '';
  try {
    const dt = DateTime.fromISO(date).setLocale(resolveIntlLocale(lang));
    if (!dt.isValid) return '';
    if (flag === 1) {
      return dt.toLocaleString({
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    return dt.toLocaleString(DateTime.TIME_SIMPLE);
  } catch {
    return '';
  }
};

export const renderDateUpToMilliseconds = (): string => {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const yyyy = today.getFullYear();
  return `${yyyy}${mm}${dd}${today.getHours()}${today.getMinutes()}${today.getSeconds()}${today.getMilliseconds()}`;
};

export const isRealPhoneNumber = (value?: string | null): boolean => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.startsWith('u_') ||
    trimmed.startsWith('G') ||
    trimmed === '0'
  ) {
    return false;
  }
  return /^\+?[0-9\s\-()]{6,20}$/.test(trimmed);
};

export const getUserPrimaryId = (user?: Partial<TUser> | null): string => {
  if (!user) return '';
  return String(user.user_id || user.phone_number || '');
};

export const removeWhiteSpaces = (value: string): string =>
  (value || '').replace(/\s+/g, '');

export const randomString = (length: number): string => {
  const chars =
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const randomInt = (length: number): string => {
  const digits = '0123456789';
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += digits.charAt(Math.floor(Math.random() * digits.length));
  }
  return result;
};

export const resolveMediaUrl = (path?: string | null): string => {
  if (!path) return '';
  const trimmed = path.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const cleanBase = media_url.replace(/\/+$/, '');
  const cleanPath = trimmed.replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}`;
};

/**
 * Resolves a user's profile picture filename into the full Yambi media URL
 * (mirrors mobile: `${media_url}/profile_pictures/${user_profile}`).
 */
export const resolveProfileImageUrl = (userProfile?: string | null): string => {
  if (!userProfile) return '';
  const trimmed = userProfile.trim();
  if (!trimmed || trimmed === '0' || trimmed === 'null' || trimmed === 'undefined') {
    return '';
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  if (trimmed.includes('/')) {
    return resolveMediaUrl(trimmed);
  }
  const cleanBase = media_url.replace(/\/+$/, '');
  return `${cleanBase}/profile_pictures/${trimmed}`;
};

/**
 * Resolves a business logo filename into a full Yambi business logo URL
 * (mirrors mobile: `${media_url}/business_logos/${logo}`).
 */
export const resolveBusinessLogoUrl = (logo?: string | null): string => {
  if (!logo) return '';
  const trimmed = logo.trim();
  if (!trimmed || trimmed === '0' || trimmed === 'null' || trimmed === 'undefined') {
    return '';
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  if (trimmed.includes('/')) {
    return resolveMediaUrl(trimmed);
  }
  const cleanBase = media_url.replace(/\/+$/, '');
  return `${cleanBase}/business_logos/${trimmed}`;
};

/**
 * Resolves ALL image URLs from an article's `images` field (single filename,
 * comma-separated list, or JSON array) into full Yambi item image URLs.
 */
export const resolveItemImageUrls = (rawImages?: string | null): string[] => {
  if (!rawImages) return [];
  const trimmed = rawImages.trim();
  if (!trimmed || trimmed === '[]' || trimmed === 'null') return [];

  let entries: string[] = [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        entries = parsed
          .filter((v): v is string => typeof v === 'string')
          .map((s) => s.trim())
          .filter(Boolean);
      }
    } catch {
      entries = [];
    }
  } else if (trimmed.includes(',')) {
    entries = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    entries = [trimmed];
  }

  const cleanBase = media_url.replace(/\/+$/, '');
  return entries.map((entry) => {
    if (
      entry.startsWith('http://') ||
      entry.startsWith('https://') ||
      entry.startsWith('data:')
    ) {
      return entry;
    }
    if (entry.includes('/')) {
      return resolveMediaUrl(entry);
    }
    return `${cleanBase}/items_images/${entry}`;
  });
};

/**
 * Resolves the first image URL from an article's `images` field
 * (mirrors mobile: `${media_url}/items_images/${firstImg}`).
 */
export const resolveItemImageUrl = (rawImages?: string | null): string => {
  const urls = resolveItemImageUrls(rawImages);
  return urls[0] || '';
};

export const CURRENCY_CODES: Record<number, string> = {
  1: 'CDF',
  2: 'USD',
  3: 'EUR',
  4: 'FCFA',
  5: 'FBU',
  6: 'FRW',
  7: 'ZAR',
  8: 'NGN',
  9: 'EGP',
  10: 'KES',
  11: 'GHS',
  12: 'TZS',
  13: 'UGX',
  14: 'MAD',
  15: 'ETB',
  16: 'XOF',
  17: 'AOA',
  18: 'MUR',
  19: 'TND',
  20: 'ZMW',
  21: 'BWP',
  22: 'MZN',
  23: 'NAD',
  24: 'MWK',
  25: 'SZL',
  26: 'LSL',
  27: 'SCR',
  28: 'DZD',
  29: 'LYD',
  30: 'SDG',
  31: 'GBP',
  32: 'JPY',
  33: 'CNY',
  34: 'CHF',
  35: 'CAD',
  36: 'AUD',
  37: 'INR',
  38: 'BRL',
  39: 'RUB',
  40: 'KRW',
  41: 'MXN',
  42: 'SGD',
  43: 'HKD',
  44: 'NOK',
  45: 'SEK',
  46: 'DKK',
  47: 'PLN',
  48: 'THB',
  49: 'AED',
  50: 'SAR',
};

export const GLOBAL_CURRENCIES: number[] = Object.keys(CURRENCY_CODES).map(Number);

export const renderCurrency = (currency: number | string): string => {
  if (typeof currency === 'string') {
    const trimmed = currency.trim();
    if (!trimmed) return 'USD';
    const asNum = Number(trimmed);
    if (!Number.isNaN(asNum) && CURRENCY_CODES[asNum]) {
      return CURRENCY_CODES[asNum];
    }
    return trimmed;
  }
  return CURRENCY_CODES[currency] || 'USD';
};

export const getCurrencyCodeFromLabel = (label?: string | number): number => {
  if (typeof label === 'number' && CURRENCY_CODES[label]) return label;
  const trimmed = String(label || '').trim().toUpperCase();
  const asNum = Number(trimmed);
  if (!Number.isNaN(asNum) && CURRENCY_CODES[asNum]) return asNum;
  for (const [id, code] of Object.entries(CURRENCY_CODES)) {
    if (code === trimmed) return Number(id);
  }
  return 2; // Default USD
};

export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
};
