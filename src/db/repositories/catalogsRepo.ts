import { getDb } from '../client';
import { generateObjectId } from '../objectId';

export interface TBusinessCatalog {
  _id: string;
  business_id: string;
  catalog_name: string;
  catalog_description: string;
  item_ids: string[];
  style_id: string;
  active: number;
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

  return rows.map((r) => {
    let itemIds: string[] = [];
    try {
      const parsed = JSON.parse(r.items_json || '[]');
      if (Array.isArray(parsed)) {
        itemIds = parsed.map((v) => String(v)).filter(Boolean);
      }
    } catch {
      itemIds = [];
    }
    let styleId = 'modern';
    if (r.raw_json) {
      try {
        const raw = JSON.parse(r.raw_json) as { style_id?: string };
        if (raw?.style_id) styleId = raw.style_id;
      } catch {
        // ignore
      }
    }
    return {
      _id: r._id,
      business_id: r.business_id,
      catalog_name: r.catalog_name || '',
      catalog_description: r.catalog_description || '',
      item_ids: itemIds,
      style_id: styleId,
      active: r.active,
      createdAt: r.createdAt || '',
      updatedAt: r.updatedAt || '',
    };
  });
};

export const saveCatalogOfflineFirst = async (input: {
  _id?: string;
  business_id: string;
  catalog_name: string;
  catalog_description?: string;
  item_ids: string[];
  style_id?: string;
  createdAt?: string;
}): Promise<TBusinessCatalog> => {
  const now = new Date().toISOString();
  const id = input._id || generateObjectId();
  const createdAt = input.createdAt || now;
  const entity: TBusinessCatalog = {
    _id: id,
    business_id: input.business_id,
    catalog_name: input.catalog_name.trim(),
    catalog_description: input.catalog_description?.trim() || '',
    item_ids: input.item_ids,
    style_id: input.style_id || 'modern',
    active: 1,
    createdAt,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO business_catalogs (
        _id, business_id, catalog_name, catalog_description, items_json,
        active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        entity._id,
        entity.business_id,
        entity.catalog_name,
        entity.catalog_description,
        JSON.stringify(entity.item_ids),
        1,
        JSON.stringify(entity),
        entity.createdAt,
        entity.updatedAt,
      ]
    );
  }

  return entity;
};

export const deleteCatalogLocal = async (catalogId: string): Promise<void> => {
  const db = await getDb();
  if (!db) return;
  await db.execute(
    `UPDATE business_catalogs SET active = 2, updatedAt = $1 WHERE _id = $2`,
    [new Date().toISOString(), catalogId]
  );
};
