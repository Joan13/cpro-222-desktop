import { getDb } from '../client';
import { generateObjectId } from '../objectId';
import {
  parseStringArray,
  type TCatalogStyleId,
} from '../../pages/business/catalog/catalogTemplates';

/**
 * Full Yambi Mobile Realm-parity Catalog model stored locally in `assemble.db` (`business_catalogs`).
 */
export interface TBusinessCatalog {
  _id: string;
  business_id: string;
  sales_point_id: string;
  title: string;
  subtitle: string;
  style_id: TCatalogStyleId;
  color_theme_id: string;
  item_ids: string[];
  show_prices: boolean;
  show_discounts: boolean;
  show_descriptions: boolean;
  show_variants: boolean;
  show_pos_info: boolean;
  show_qr_code: boolean;
  catalog_active: number;
  created_by: string;
  createdAt: string;
  updatedAt: string;
}

interface RawCatalogRow {
  _id: string;
  business_id: string;
  catalog_name: string;
  catalog_description: string;
  items_json: string;
  active: number;
  raw_json?: string;
  createdAt: string;
  updatedAt: string;
}

const mapRowToCatalog = (r: RawCatalogRow): TBusinessCatalog => {
  let raw: Record<string, unknown> = {};
  if (r.raw_json) {
    try {
      const parsed = JSON.parse(r.raw_json);
      if (parsed && typeof parsed === 'object') {
        raw = parsed as Record<string, unknown>;
      }
    } catch {
      raw = {};
    }
  }

  const itemIds = parseStringArray(raw.item_ids ?? r.items_json);
  const flagBool = (val: unknown, fallback = true): boolean => {
    if (val === undefined || val === null) return fallback;
    if (typeof val === 'boolean') return val;
    return Number(val) === 1;
  };

  return {
    _id: r._id,
    business_id: r.business_id,
    sales_point_id: String(raw.sales_point_id || ''),
    title: String(raw.title ?? r.catalog_name ?? ''),
    subtitle: String(raw.subtitle ?? r.catalog_description ?? ''),
    style_id: (String(raw.style_id || 'modern_bento') as TCatalogStyleId),
    color_theme_id: String(raw.color_theme_id || 'yambi_blue'),
    item_ids: itemIds,
    show_prices: flagBool(raw.show_prices, true),
    show_discounts: flagBool(raw.show_discounts, true),
    show_descriptions: flagBool(raw.show_descriptions, true),
    show_variants: flagBool(raw.show_variants, true),
    show_pos_info: flagBool(raw.show_pos_info, true),
    show_qr_code: flagBool(raw.show_qr_code, true),
    catalog_active: r.active,
    created_by: String(raw.created_by || ''),
    createdAt: String(raw.createdAt || r.createdAt || ''),
    updatedAt: String(raw.updatedAt || r.updatedAt || ''),
  };
};

const serializeCatalogForStorage = (entity: TBusinessCatalog) => ({
  _id: entity._id,
  business_id: entity.business_id,
  sales_point_id: entity.sales_point_id,
  title: entity.title,
  subtitle: entity.subtitle,
  style_id: entity.style_id,
  color_theme_id: entity.color_theme_id,
  item_ids: JSON.stringify(entity.item_ids),
  show_prices: entity.show_prices ? 1 : 0,
  show_discounts: entity.show_discounts ? 1 : 0,
  show_descriptions: entity.show_descriptions ? 1 : 0,
  show_variants: entity.show_variants ? 1 : 0,
  show_pos_info: entity.show_pos_info ? 1 : 0,
  show_qr_code: entity.show_qr_code ? 1 : 0,
  catalog_active: entity.catalog_active,
  created_by: entity.created_by,
  createdAt: entity.createdAt,
  updatedAt: entity.updatedAt,
});

export const getCatalogsFromSqlite = async (
  businessId: string | null
): Promise<TBusinessCatalog[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const rows = await db.select<RawCatalogRow[]>(
    `SELECT _id, business_id, catalog_name, catalog_description, items_json,
            active, raw_json, createdAt, updatedAt
     FROM business_catalogs
     WHERE business_id = $1 AND active = 1
     ORDER BY updatedAt DESC`,
    [businessId]
  );

  return rows
    .map(mapRowToCatalog)
    .sort(
      (a, b) =>
        (Date.parse(b.updatedAt || b.createdAt || '') || 0) -
        (Date.parse(a.updatedAt || a.createdAt || '') || 0)
    );
};

export interface SaveCatalogInput {
  _id?: string;
  business_id: string;
  sales_point_id?: string;
  title: string;
  subtitle?: string;
  style_id: TCatalogStyleId;
  color_theme_id: string;
  item_ids: string[];
  show_prices: boolean;
  show_discounts: boolean;
  show_descriptions: boolean;
  show_variants: boolean;
  show_pos_info: boolean;
  show_qr_code: boolean;
  created_by?: string;
  createdAt?: string;
}

/**
 * Persists a business catalog strictly locally in `assemble.db` (`business_catalogs`).
 * Matches Yambi Mobile Realm storage 1:1.
 */
export const saveCatalogOfflineFirst = async (
  input: SaveCatalogInput
): Promise<TBusinessCatalog> => {
  const now = new Date().toISOString();
  const id = input._id || generateObjectId();
  const createdAt = input.createdAt || now;

  const entity: TBusinessCatalog = {
    _id: id,
    business_id: input.business_id,
    sales_point_id: input.sales_point_id || '',
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || '',
    style_id: input.style_id || 'modern_bento',
    color_theme_id: input.color_theme_id || 'yambi_blue',
    item_ids: input.item_ids,
    show_prices: input.show_prices,
    show_discounts: input.show_discounts,
    show_descriptions: input.show_descriptions,
    show_variants: input.show_variants,
    show_pos_info: input.show_pos_info,
    show_qr_code: input.show_qr_code,
    catalog_active: 1,
    created_by: input.created_by || '',
    createdAt,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    // 9 columns -> 9 placeholders ($1..$9)
    await db.execute(
      `INSERT OR REPLACE INTO business_catalogs (
        _id, business_id, catalog_name, catalog_description, items_json,
        active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        entity._id,
        entity.business_id,
        entity.title,
        entity.subtitle,
        JSON.stringify(entity.item_ids),
        1,
        JSON.stringify(serializeCatalogForStorage(entity)),
        entity.createdAt,
        entity.updatedAt,
      ]
    );
  }

  return entity;
};

/**
 * Live quick-switch update for style or color theme inside Catalog Studio.
 */
export const updateCatalogAppearanceLocal = async (
  catalog: TBusinessCatalog,
  patch: Partial<Pick<TBusinessCatalog, 'style_id' | 'color_theme_id'>>
): Promise<TBusinessCatalog> => {
  return saveCatalogOfflineFirst({
    ...catalog,
    style_id: patch.style_id ?? catalog.style_id,
    color_theme_id: patch.color_theme_id ?? catalog.color_theme_id,
  });
};

/**
 * Duplicates a catalog locally with a new ObjectId (matches mobile `handleDuplicateCatalog`).
 */
export const duplicateCatalogLocal = async (
  catalog: TBusinessCatalog
): Promise<TBusinessCatalog> => {
  return saveCatalogOfflineFirst({
    business_id: catalog.business_id,
    sales_point_id: catalog.sales_point_id,
    title: `${catalog.title} (Copie)`,
    subtitle: catalog.subtitle,
    style_id: catalog.style_id,
    color_theme_id: catalog.color_theme_id,
    item_ids: [...catalog.item_ids],
    show_prices: catalog.show_prices,
    show_discounts: catalog.show_discounts,
    show_descriptions: catalog.show_descriptions,
    show_variants: catalog.show_variants,
    show_pos_info: catalog.show_pos_info,
    show_qr_code: catalog.show_qr_code,
    created_by: catalog.created_by,
  });
};

/**
 * Soft-deletes a catalog locally (`active = 0`). Inventory articles are never deleted.
 */
export const deleteCatalogLocal = async (catalogId: string): Promise<void> => {
  const db = await getDb();
  if (!db) return;
  await db.execute(
    `UPDATE business_catalogs SET active = 0, updatedAt = $1 WHERE _id = $2`,
    [new Date().toISOString(), catalogId]
  );
};
