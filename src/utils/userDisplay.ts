import type { TBusinessUser, TUser } from '../types/types';

export const isOpaqueUserId = (value?: string | null): boolean => {
  const s = String(value || '').trim();
  if (!s) return false;
  if (s.startsWith('u_')) return true;
  if (/^[a-f0-9]{24}$/i.test(s)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
    return true;
  }
  return false;
};

export const formatUsername = (username?: string | null): string => {
  const s = String(username || '').trim();
  if (!s) return '';
  return s.startsWith('@') ? s : `@${s}`;
};

export const extractUsernameFromRawJson = (rawJson?: string | null): string => {
  if (!rawJson) return '';
  try {
    const parsed = JSON.parse(rawJson) as {
      username?: string;
      user_username?: string;
    };
    return formatUsername(parsed?.username || parsed?.user_username || '');
  } catch {
    return '';
  }
};

/**
 * Resolves an operator / staff identifier (which may be a phone number, `@username`,
 * or opaque OAuth ID like `u_...`) into a human-friendly label, prioritizing
 * `@username` over opaque IDs.
 */
export const resolveUserDisplayLabel = (
  rawIdentifier: string | undefined | null,
  options?: {
    currentUser?: Partial<TUser> | null;
    staffList?: Array<TBusinessUser & { username?: string }> | null;
    fallbackName?: string;
  }
): string => {
  const raw = String(rawIdentifier || '').trim();
  const currentUser = options?.currentUser;
  const staffList = options?.staffList || [];

  // 1. Match current logged-in user
  if (
    raw &&
    currentUser &&
    (raw === currentUser.user_id ||
      raw === currentUser.phone_number ||
      (currentUser.username &&
        formatUsername(raw).toLowerCase() ===
          formatUsername(currentUser.username).toLowerCase()))
  ) {
    const uname = formatUsername(currentUser.username);
    if (uname) return uname;
    if (currentUser.user_names) return currentUser.user_names;
    if (currentUser.phone_number && !isOpaqueUserId(currentUser.phone_number)) {
      return currentUser.phone_number;
    }
  }

  // 2. Match against business_users directory
  if (raw && staffList.length > 0) {
    const matched = staffList.find(
      (m) => m.user_id === raw || m.phone_number === raw || m._id === raw
    );
    if (matched) {
      const uname = formatUsername(matched.username);
      if (uname) return uname;
      if (matched.user_names) return matched.user_names;
      if (matched.phone_number && !isOpaqueUserId(matched.phone_number)) {
        return matched.phone_number;
      }
    }
  }

  // 3. If raw is opaque (e.g. `u_...`), never expose the raw ID if we have a fallback name
  if (isOpaqueUserId(raw)) {
    return options?.fallbackName?.trim() || 'Yambi';
  }

  return raw || options?.fallbackName?.trim() || '';
};
