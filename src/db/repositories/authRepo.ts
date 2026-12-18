import { getDb } from '../client';
import type { TUser } from '../../types/types';

interface SqliteUserRow {
  user_id: string;
  user_names: string;
  username: string;
  phone_number: string;
  gender: number;
  birth_date: string;
  country: string;
  user_profile: string;
  profession: string;
  notification_token: string;
  bio: string;
  user_email: string;
  google_sub: string;
  apple_sub: string;
  auth_providers_json: string;
  user_address: string;
  status_information: string;
  user_password: string;
  account_privacy: number;
  user_level: number;
  user_active: number;
  user_verified: number;
  user_verified_at: string;
  createdAt: string;
  updatedAt: string;
}

const mapRowToUser = (row: SqliteUserRow): TUser => {
  let providers: string[] = ['phone'];
  try {
    const parsed = JSON.parse(row.auth_providers_json || '["phone"]');
    if (Array.isArray(parsed)) providers = parsed.map(String);
  } catch {
    providers = ['phone'];
  }

  return {
    user_id: row.user_id,
    user_names: row.user_names || '',
    username: row.username || '',
    phone_number: row.phone_number || '',
    gender: Number(row.gender) || 0,
    birth_date: row.birth_date || '',
    country: row.country || '',
    user_profile: row.user_profile || '',
    profession: row.profession || '',
    notification_token: row.notification_token || '',
    bio: row.bio || '',
    user_email: row.user_email || '',
    google_sub: row.google_sub || '',
    apple_sub: row.apple_sub || '',
    auth_providers: providers,
    user_address: row.user_address || '',
    status_information: row.status_information || '',
    user_password: row.user_password || '',
    account_privacy: Number(row.account_privacy) || 0,
    user_level: Number(row.user_level) || 0,
    user_active: Number(row.user_active) || 1,
    user_verified: Number(row.user_verified) || 0,
    user_verified_at: row.user_verified_at || '',
    createdAt: row.createdAt || '',
    updatedAt: row.updatedAt || '',
  };
};

export const getStoredUserFromSqlite = async (): Promise<TUser | null> => {
  const db = await getDb();
  if (!db) return null;

  const rows = await db.select<SqliteUserRow[]>(
    `SELECT * FROM user_data WHERE user_id IS NOT NULL AND user_id != '0' LIMIT 1`
  );
  if (!rows.length) return null;
  return mapRowToUser(rows[0]);
};

export const saveUserToSqlite = async (user: TUser): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  await db.execute(
    `INSERT OR REPLACE INTO user_data (
      user_id, user_names, username, phone_number, gender, birth_date, country,
      user_profile, profession, notification_token, bio, user_email, google_sub,
      apple_sub, auth_providers_json, user_address, status_information, user_password,
      account_privacy, user_level, user_active, user_verified, user_verified_at,
      createdAt, updatedAt
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13,
      $14, $15, $16, $17, $18,
      $19, $20, $21, $22, $23,
      $24, $25
    )`,
    [
      user.user_id,
      user.user_names,
      user.username,
      user.phone_number,
      user.gender,
      user.birth_date,
      user.country,
      user.user_profile,
      user.profession,
      user.notification_token,
      user.bio,
      user.user_email,
      user.google_sub,
      user.apple_sub,
      JSON.stringify(user.auth_providers || ['phone']),
      user.user_address,
      user.status_information,
      user.user_password,
      user.account_privacy,
      user.user_level,
      user.user_active,
      user.user_verified,
      user.user_verified_at,
      user.createdAt,
      user.updatedAt,
    ]
  );
};

export const getPendingOutboxCount = async (): Promise<number> => {
  const db = await getDb();
  if (!db) return 0;

  const rows = await db.select<Array<{ count: number }>>(
    `SELECT COUNT(*) AS count FROM sync_outbox WHERE status != 'done'`
  );
  return Number(rows[0]?.count || 0);
};

export const clearAllLocalUserData = async (): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const tables = [
    'sync_outbox',
    'payments',
    'business_items_sale',
    'reservations',
    'inventory_movements',
    'expenses',
    'item_prices',
    'business_articles',
    'business_catalogs',
    'business_users',
    'sells_points',
    'businesses',
    'user_data',
  ];

  for (const table of tables) {
    await db.execute(`DELETE FROM ${table}`);
  }
};
