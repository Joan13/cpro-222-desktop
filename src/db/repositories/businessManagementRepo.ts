import { getCurrencyCodeFromLabel, renderCurrency } from '../../config/Constants';
import apiClient from '../../services/api';
import { flushSyncOutbox, refreshPendingOutboxBadge } from '../../services/syncEngine';
import { extractUsernameFromRawJson, formatUsername } from '../../utils/userDisplay';
import type {
  TBusiness,
  TBusinessUser,
  TExpense,
  TInventoryMovement,
  TReservation,
  TSale,
  TSellsPoint,
} from '../../types/types';
import { getDb } from '../client';
import { generateObjectId } from '../objectId';

// ============================================================================
// 1. BUSINESSES & SELLS POINTS
// ============================================================================

export interface SaveBusinessInput {
  _id?: string;
  business_name: string;
  business_description?: string;
  business_address?: string;
  business_phone?: string;
  business_email?: string;
  business_currency: string;
  business_type?: string;
  ownerPhone: string;
}

export const saveBusinessOfflineFirst = async (
  input: SaveBusinessInput
): Promise<TBusiness> => {
  const now = new Date().toISOString();
  const isEdit = Boolean(input._id);
  const id = input._id || generateObjectId();

  const entity: TBusiness = {
    _id: id,
    business_name: input.business_name.trim(),
    business_description: input.business_description?.trim() || '',
    business_address: input.business_address?.trim() || '',
    business_phone: input.business_phone?.trim() || input.ownerPhone,
    business_email: input.business_email?.trim() || '',
    business_currency: input.business_currency || '2',
    business_type: input.business_type?.trim() || '',
    business_owner: input.ownerPhone,
    active: 1,
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO businesses (
        _id, business_name, business_description, business_logo, business_phone,
        business_email, business_address, business_country, business_currency,
        business_type, business_owner, tax_rate, active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        entity._id,
        entity.business_name,
        entity.business_description || '',
        '',
        entity.business_phone || '',
        entity.business_email || '',
        entity.business_address || '',
        '',
        entity.business_currency || '2',
        entity.business_type || '',
        entity.business_owner || '',
        0,
        1,
        JSON.stringify(entity),
        now,
        now,
      ]
    );
  }

  // Non-blocking remote sync
  void apiClient
    .post(isEdit ? '/yambi/API/edit_business' : '/yambi/API/new_business', {
      _id: entity._id,
      business_id: entity._id,
      business_name: entity.business_name,
      description_service: entity.business_description,
      business_address: entity.business_address,
      phone_number: input.ownerPhone,
      emails: entity.business_email,
      currency: entity.business_currency,
      category: entity.business_type,
    })
    .catch(() => {});

  return entity;
};

export interface SaveSellsPointInput {
  _id?: string;
  business_id: string;
  sells_point_name: string;
  sells_point_address?: string;
  sells_point_phone?: string;
  tax_rate?: number;
  ownerPhone: string;
}

export const saveSellsPointOfflineFirst = async (
  input: SaveSellsPointInput
): Promise<TSellsPoint> => {
  const now = new Date().toISOString();
  const isEdit = Boolean(input._id);
  const id = input._id || generateObjectId();

  const sp: TSellsPoint = {
    _id: id,
    business_id: input.business_id,
    sells_point_name: input.sells_point_name.trim(),
    sells_point_address: input.sells_point_address?.trim() || '',
    sells_point_phone: input.sells_point_phone?.trim() || input.ownerPhone,
    tax_rate: input.tax_rate || 0,
    active: 1,
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO sells_points (
        _id, business_id, sells_point_name, sells_point_address, sells_point_phone,
        tax_rate, active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        sp._id,
        sp.business_id,
        sp.sells_point_name,
        sp.sells_point_address || '',
        sp.sells_point_phone || '',
        sp.tax_rate || 0,
        1,
        JSON.stringify(sp),
        now,
        now,
      ]
    );
  }

  void apiClient
    .post(isEdit ? '/yambi/API/edit_sales_point' : '/yambi/API/new_sells_point', {
      _id: sp._id,
      business_id: sp.business_id,
      sells_point_name: sp.sells_point_name,
      sells_point_address: sp.sells_point_address,
      phone_number: input.ownerPhone,
      tva: sp.tax_rate,
    })
    .catch(() => {});

  return sp;
};

// ============================================================================
// 2. ARTICLES & ITEM PRICES (OFFLINE-FIRST + SOCKET.IO SYNC)
// ============================================================================

export const hasArticleSales = async (itemId: string): Promise<boolean> => {
  if (!itemId) return false;
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select<Array<{ cnt: number }>>(
    `SELECT COUNT(*) AS cnt FROM business_items_sale WHERE item_id = $1 AND status = 1`,
    [itemId]
  );
  return Number(rows?.[0]?.cnt ?? 0) > 0;
};

export interface SaveArticleInput {
  _id?: string;
  business_id: string;
  sales_point_id?: string | null;
  operatorPhone: string;
  item_name: string;
  item_description?: string;
  item_category?: string;
  item_subcategory?: string;
  item_barcode?: string;
  item_image?: string;
  supplier?: string;
  wholesale_content_number?: number;
  wholesale_and_retail?: boolean;
  items_number_stock: number;
  items_number_warehouse: number;
  alert_low_stock: number;
  discount_percentage?: number;
  discount_start_date?: string;
  discount_end_date?: string;
  manufacture_date?: string;
  expiry_date?: string;
  marketplace_visibility?: number;
  colors?: string[];
  sizes?: string[];
  cost_price: number;
  selling_price: number;
  wholesale_price: number;
  currencyCode: number; // 1..50 (GLOBAL_CURRENCIES)
}

export const saveArticleWithPriceOfflineFirst = async (
  input: SaveArticleInput
): Promise<string> => {
  const now = new Date().toISOString();
  const itemId = input._id || generateObjectId();
  const priceId = `G${itemId}`;

  const itemPayload = {
    _id: itemId,
    business_id: input.business_id,
    sales_point_id: input.sales_point_id || '',
    phone_number: input.operatorPhone,
    item_name: input.item_name.trim(),
    description_item: input.item_description?.trim() || '',
    category: input.item_category?.trim() || '',
    subcategory: input.item_subcategory?.trim() || '',
    barcode: input.item_barcode?.trim() || '',
    images: input.item_image || '',
    supplier: input.supplier?.trim() || '',
    wholesale_content_number: input.wholesale_content_number || 1,
    item_type: input.wholesale_and_retail === false ? 0 : 1,
    items_number_stock: input.items_number_stock,
    items_number_warehouse: input.items_number_warehouse,
    alert_low_stock: input.alert_low_stock,
    discount_percentage: input.discount_percentage || 0,
    discount_start_date: input.discount_start_date || '',
    discount_end_date: input.discount_end_date || '',
    manufacture_date: input.manufacture_date || '',
    expiry_date: input.expiry_date || '',
    marketplace_visibility: input.marketplace_visibility ?? 0,
    colors: JSON.stringify(input.colors || []),
    sizes: JSON.stringify(input.sizes || []),
    item_active: 1,
    uploaded: 0,
    createdAt: now,
    updatedAt: now,
  };

  const pricePayload = {
    _id: priceId,
    item_id: itemId,
    business_id: input.business_id,
    phone_number: input.operatorPhone,
    wholesale_cost_price: String(input.cost_price || 0),
    retail_selling_price: String(input.selling_price || 0),
    wholesale_selling_price: String(input.wholesale_price || input.selling_price || 0),
    currency: input.currencyCode || 2,
    uploaded: 0,
    createdAt: now,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO business_articles (
        _id, business_id, sales_point_id, item_name, item_description, item_category,
        item_barcode, item_image, items_number_stock, items_number_warehouse,
        alert_low_stock, discount_percentage, discount_start_date, discount_end_date,
        expiry_date, variants_json, active, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        itemId,
        input.business_id,
        input.sales_point_id || '',
        itemPayload.item_name,
        itemPayload.description_item,
        itemPayload.category,
        itemPayload.barcode,
        input.item_image || '',
        input.items_number_stock,
        input.items_number_warehouse,
        input.alert_low_stock,
        input.discount_percentage || 0,
        input.discount_start_date || '',
        input.discount_end_date || '',
        input.expiry_date || '',
        JSON.stringify({
          colors: input.colors || [],
          sizes: input.sizes || [],
          subcategory: input.item_subcategory || '',
          supplier: input.supplier || '',
          manufacture_date: input.manufacture_date || '',
          wholesale_content_number: input.wholesale_content_number || 1,
          marketplace_visibility: input.marketplace_visibility ?? 0,
        }),
        1,
        0,
        JSON.stringify(itemPayload),
        now,
        now,
      ]
    );

    await db.execute(
      `INSERT OR REPLACE INTO item_prices (
        _id, item_id, business_id, cost_price, selling_price, wholesale_price,
        currency, active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        priceId,
        itemId,
        input.business_id,
        input.cost_price || 0,
        input.selling_price || 0,
        input.wholesale_price || input.selling_price || 0,
        String(input.currencyCode || 2),
        1,
        JSON.stringify(pricePayload),
        now,
        now,
      ]
    );

    // Enqueue for Socket.IO sync
    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'item',
        itemId,
        'newItems',
        JSON.stringify({
          phone_number: input.operatorPhone,
          items: [itemPayload],
          prices: [pricePayload],
        }),
        0,
        'pending',
        now,
        now,
      ]
    );

    await refreshPendingOutboxBadge();
    void flushSyncOutbox();
  }

  return itemId;
};

export const deleteArticleOfflineFirst = async (
  articleId: string,
  businessId: string,
  operatorPhone: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const now = new Date().toISOString();
  await db.execute(
    `UPDATE business_articles SET active = 0, uploaded = 0, updatedAt = $1 WHERE _id = $2`,
    [now, articleId]
  );

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'item',
      articleId,
      'newItems',
      JSON.stringify({
        phone_number: operatorPhone,
        items: [{ _id: articleId, business_id: businessId, item_active: 0, updatedAt: now }],
      }),
      0,
      'pending',
      now,
      now,
    ]
  );

  await refreshPendingOutboxBadge();
  void flushSyncOutbox();
};

// ============================================================================
// 3. INVENTORY MOVEMENTS
// ============================================================================

export interface InventoryMovementWithItem extends TInventoryMovement {
  item_name?: string;
  item_image?: string;
}

export const getInventoryMovementsFromSqlite = async (
  businessId: string | null
): Promise<InventoryMovementWithItem[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const rows = await db.select<InventoryMovementWithItem[]>(
    `SELECT
      m._id, m.business_id, m.sales_point_id, m.item_id, m.movement_type,
      m.quantity, m.stock_before, m.stock_after, m.warehouse_before,
      m.warehouse_after, m.reason, m.operator_id, m.uploaded, m.createdAt,
      COALESCE(a.item_name, m.item_id) AS item_name,
      COALESCE(a.item_image, '') AS item_image
     FROM inventory_movements m
     LEFT JOIN business_articles a ON a._id = m.item_id
     WHERE m.business_id = $1
     ORDER BY m.createdAt DESC
     LIMIT 200`,
    [businessId]
  );

  return rows.sort(
    (a, b) =>
      (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );
};

export const updateInventoryMovementReasonOfflineFirst = async (
  movementId: string,
  reason: string
): Promise<void> => {
  const db = await getDb();
  if (!db || !movementId) return;
  await db.execute(
    `UPDATE inventory_movements SET reason = $1, uploaded = 0 WHERE _id = $2`,
    [reason.trim(), movementId]
  );
};

export type StockMovementAction =
  | 'restock_store'
  | 'restock_warehouse'
  | 'transfer_warehouse_to_store'
  | 'transfer_store_to_warehouse';

export const recordInventoryMovementOfflineFirst = async (params: {
  businessId: string;
  salesPointId?: string | null;
  itemId: string;
  action: StockMovementAction;
  quantity: number;
  reason?: string;
  operatorPhone: string;
}): Promise<void> => {
  const db = await getDb();
  if (!db || params.quantity <= 0) return;

  const now = new Date().toISOString();
  const movementId = generateObjectId();

  const rows = await db.select<
    Array<{
      items_number_stock: number;
      items_number_warehouse: number;
      raw_json?: string;
    }>
  >(
    `SELECT items_number_stock, items_number_warehouse, raw_json
     FROM business_articles WHERE _id = $1 LIMIT 1`,
    [params.itemId]
  );
  if (!rows.length) return;

  const stockBefore = Number(rows[0].items_number_stock || 0);
  const warehouseBefore = Number(rows[0].items_number_warehouse || 0);

  const ACTION_TO_BACKEND_TYPE: Record<StockMovementAction, number> = {
    restock_warehouse: 1,
    restock_store: 2,
    transfer_store_to_warehouse: 3,
    transfer_warehouse_to_store: 4,
  };

  // Validate transfer availability clearly before mutating
  if (params.action === 'transfer_warehouse_to_store' && warehouseBefore < params.quantity) {
    throw new Error(`Insufficient warehouse stock (${warehouseBefore})`);
  }
  if (params.action === 'transfer_store_to_warehouse' && stockBefore < params.quantity) {
    throw new Error(`Insufficient store stock (${stockBefore})`);
  }

  let stockAfter = stockBefore;
  let warehouseAfter = warehouseBefore;

  if (params.action === 'restock_store') {
    stockAfter = stockBefore + params.quantity;
  } else if (params.action === 'restock_warehouse') {
    warehouseAfter = warehouseBefore + params.quantity;
  } else if (params.action === 'transfer_warehouse_to_store') {
    warehouseAfter = warehouseBefore - params.quantity;
    stockAfter = stockBefore + params.quantity;
  } else if (params.action === 'transfer_store_to_warehouse') {
    stockAfter = stockBefore - params.quantity;
    warehouseAfter = warehouseBefore + params.quantity;
  }

  let parsedItemRaw: Record<string, unknown> = {};
  try {
    parsedItemRaw = JSON.parse(rows[0].raw_json || '{}') || {};
  } catch {
    parsedItemRaw = {};
  }

  const updatedItemPayload = {
    ...parsedItemRaw,
    _id: params.itemId,
    business_id: params.businessId,
    items_number_stock: stockAfter,
    items_number_warehouse: warehouseAfter,
    updatedAt: now,
  };

  await db.execute(
    `UPDATE business_articles
     SET items_number_stock = $1, items_number_warehouse = $2,
         uploaded = 0, raw_json = $3, updatedAt = $4
     WHERE _id = $5`,
    [stockAfter, warehouseAfter, JSON.stringify(updatedItemPayload), now, params.itemId]
  );

  await db.execute(
    `INSERT INTO inventory_movements (
      _id, business_id, sales_point_id, item_id, movement_type, quantity,
      stock_before, stock_after, warehouse_before, warehouse_after, reason,
      operator_id, uploaded, raw_json, createdAt
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      movementId,
      params.businessId,
      params.salesPointId || '',
      params.itemId,
      params.action,
      params.quantity,
      stockBefore,
      stockAfter,
      warehouseBefore,
      warehouseAfter,
      params.reason?.trim() || '',
      params.operatorPhone,
      0,
      JSON.stringify(params),
      now,
    ]
  );

  // Sync to backend `/yambi/API/add_inventory_movement` using exact numeric movement_type (1..4)
  try {
    const res = await apiClient.post('/yambi/API/add_inventory_movement', {
      phone_number: params.operatorPhone,
      business_id: params.businessId,
      item_id: params.itemId,
      movement_type: ACTION_TO_BACKEND_TYPE[params.action],
      quantity: Math.round(params.quantity),
      description: params.reason?.trim() || '',
    });
    if (res?.data?.success === '1') {
      await db.execute(
        `UPDATE inventory_movements SET uploaded = 1 WHERE _id = $1`,
        [movementId]
      );
    }
  } catch {
    // Offline-first: local movement & stock remain saved; newItems outbox will sync stock
  }

  // Always enqueue `newItems` in sync_outbox so other devices receive `itemsChanged` in real time
  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'item',
      params.itemId,
      'newItems',
      JSON.stringify({
        phone_number: params.operatorPhone,
        items: [updatedItemPayload],
      }),
      0,
      'pending',
      now,
      now,
    ]
  );

  await refreshPendingOutboxBadge();
  void flushSyncOutbox();
};

// ============================================================================
// 4. SALES HISTORY
// ============================================================================

export const getSalesHistoryFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null
): Promise<TSale[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const spClause = salesPointId
    ? " AND (s.sales_point_id = $2 OR s.sales_point_id = '' OR s.sales_point_id IS NULL)"
    : '';
  const params = salesPointId ? [businessId, salesPointId] : [businessId];

  const rows = await db.select<TSale[]>(
    `SELECT s._id, s.business_id, s.sales_point_id, s.item_id,
            COALESCE(NULLIF(s.item_name, ''), a.item_name, s.item_id) AS item_name,
            COALESCE(a.item_image, '') AS item_image,
            s.quantity, s.unit_price, s.total_price, s.discount, s.currency,
            s.type_sale, s.sale_operator, s.buyer_name, s.buyer_phone,
            s.payment_method, s.status, s.uploaded, s.createdAt, s.updatedAt
     FROM business_items_sale s
     LEFT JOIN business_articles a ON a._id = s.item_id
     WHERE s.business_id = $1 ${spClause} AND s.status != 2
     ORDER BY s.createdAt DESC
     LIMIT 300`,
    params
  );

  return rows
    .map((s) => ({
      ...s,
      currency: renderCurrency(s.currency),
    }))
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt || '') || 0) -
        (Date.parse(a.createdAt || '') || 0)
    );
};

/**
 * Soft-deletes (cancels) a sale offline-first:
 * - Sets status = 2 in `business_items_sale`
 * - Restores stock in `business_articles` & logs an inventory movement
 * - Enqueues the cancelled sale in `sync_outbox` (`newSales` with `sale_active: 2`)
 */
export const deleteSaleOfflineFirst = async (
  sale: TSale,
  operatorPhone: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const now = new Date().toISOString();

  await db.execute(
    `UPDATE business_items_sale SET status = 2, uploaded = 0, updatedAt = $1 WHERE _id = $2`,
    [now, sale._id]
  );

  // Restore article stock
  const artRows = await db.select<Array<{ items_number_stock: number }>>(
    `SELECT items_number_stock FROM business_articles WHERE _id = $1 LIMIT 1`,
    [sale.item_id]
  );
  if (artRows.length > 0) {
    const stockBefore = Number(artRows[0].items_number_stock || 0);
    const stockAfter = stockBefore + (Number(sale.quantity) || 0);
    await db.execute(
      `UPDATE business_articles SET items_number_stock = $1, uploaded = 0, updatedAt = $2 WHERE _id = $3`,
      [stockAfter, now, sale.item_id]
    );

    const movId = generateObjectId();
    await db.execute(
      `INSERT INTO inventory_movements (
        _id, business_id, sales_point_id, item_id, movement_type, quantity,
        stock_before, stock_after, warehouse_before, warehouse_after, reason,
        operator_id, uploaded, raw_json, createdAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        movId,
        sale.business_id,
        sale.sales_point_id || '',
        sale.item_id,
        'sale_cancel',
        sale.quantity,
        stockBefore,
        stockAfter,
        0,
        0,
        `Cancelled sale ${sale._id}`,
        operatorPhone,
        0,
        JSON.stringify({ cancelledSaleId: sale._id }),
        now,
      ]
    );
  }

  // Enqueue cancellation over Socket.IO (`newSales` with `sale_active: 2`, full Mongoose schema)
  let resolvedSalesPointId = (sale.sales_point_id || '').trim();
  if (!resolvedSalesPointId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [sale.business_id]
    );
    resolvedSalesPointId = spRows[0]?._id || '';
  }

  const cancelPayload = {
    phone_number: operatorPhone,
    items: [
      {
        _id: sale._id,
        item_id: sale.item_id,
        business_id: sale.business_id,
        sales_point_id: resolvedSalesPointId,
        sale_operator: sale.sale_operator || operatorPhone,
        number: Number(sale.quantity) || 1,
        cost_price: '0',
        selling_price: String(sale.unit_price || 0),
        delivery_price: '',
        delivery_address: '',
        delivery_time: '',
        delivery_status: 0,
        discount_price: sale.discount ? String(sale.discount) : '',
        type_sale: Number(sale.type_sale) || 0,
        buyer_name: sale.buyer_name || '',
        buyer_phone: sale.buyer_phone || '',
        currency: getCurrencyCodeFromLabel(sale.currency),
        description: '',
        agent_paid: '',
        country: '',
        sale_active: 2,
        createdAt: sale.createdAt || now,
        updatedAt: now,
      },
    ],
  };

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'sale',
      sale._id,
      'newSales',
      JSON.stringify(cancelPayload),
      0,
      'pending',
      now,
      now,
    ]
  );

  await refreshPendingOutboxBadge();
  void flushSyncOutbox();
};

// ============================================================================
// 5. RESERVATIONS
// ============================================================================

export interface ReservationWithItem extends TReservation {
  item_name?: string;
  item_image?: string;
}

export const getReservationsFromSqlite = async (
  businessId: string | null
): Promise<ReservationWithItem[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const rows = await db.select<
    Array<ReservationWithItem & { confirmed_payments_sum?: number; confirmed_payments_count?: number }>
  >(
    `SELECT
      r._id, r.business_id, r.sales_point_id, r.item_id, r.quantity,
      r.total_amount, r.deposit_amount, r.remaining_amount, r.currency,
      r.buyer_name, r.buyer_phone, r.status, r.due_date, r.operator_id,
      r.uploaded, r.createdAt, r.updatedAt,
      COALESCE(a.item_name, r.item_id) AS item_name,
      COALESCE(a.item_image, '') AS item_image,
      COALESCE(p.paid_sum, 0) AS confirmed_payments_sum,
      COALESCE(p.paid_cnt, 0) AS confirmed_payments_count
     FROM reservations r
     LEFT JOIN business_articles a ON a._id = r.item_id
     LEFT JOIN (
       SELECT reservation_id,
              SUM(CASE WHEN payment_status = 2 THEN amount ELSE 0 END) AS paid_sum,
              SUM(CASE WHEN payment_status = 2 THEN 1 ELSE 0 END) AS paid_cnt
       FROM payments
       WHERE reservation_id != ''
       GROUP BY reservation_id
     ) p ON p.reservation_id = r._id
     WHERE r.business_id = $1 AND r.status != 4
     ORDER BY r.createdAt DESC
     LIMIT 200`,
    [businessId]
  );

  return rows.map((r) => {
    const totalAmt = Number(r.total_amount || 0);
    const storedDeposit = Number(r.deposit_amount || 0);
    const paidFromPayments = Number(r.confirmed_payments_sum || 0);
    const hasConfirmedPayments = Number(r.confirmed_payments_count || 0) > 0;
    const effectiveDeposit = hasConfirmedPayments
      ? Number(Math.min(totalAmt, Math.max(storedDeposit, paidFromPayments)).toFixed(2))
      : storedDeposit;
    const effectiveRemaining = Number(Math.max(0, totalAmt - effectiveDeposit).toFixed(2));
    return {
      _id: r._id,
      business_id: r.business_id,
      sales_point_id: r.sales_point_id,
      item_id: r.item_id,
      quantity: r.quantity,
      total_amount: totalAmt,
      deposit_amount: effectiveDeposit,
      remaining_amount: effectiveRemaining,
      currency: renderCurrency(r.currency),
      buyer_name: r.buyer_name,
      buyer_phone: r.buyer_phone,
      status: r.status,
      due_date: r.due_date,
      operator_id: r.operator_id,
      uploaded: r.uploaded,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      item_name: r.item_name,
      item_image: r.item_image,
    };
  });
};

export const createReservationOfflineFirst = async (params: {
  businessId: string;
  salesPointId?: string | null;
  itemId: string;
  quantity: number;
  totalAmount: number;
  depositAmount: number;
  currency: string;
  buyerName: string;
  buyerPhone: string;
  dueDate?: string;
  operatorPhone: string;
}): Promise<string> => {
  const now = new Date().toISOString();
  const id = generateObjectId();
  const totalAmt = Number((Number(params.totalAmount) || 0).toFixed(2));
  const depAmt = Number(
    Math.min(totalAmt, Math.max(0, Number(params.depositAmount) || 0)).toFixed(2)
  );
  const remaining = Math.max(0, Number((totalAmt - depAmt).toFixed(2)));
  const status = remaining <= 0.009 ? 3 : depAmt > 0 ? 2 : 1;
  const currencyCode = getCurrencyCodeFromLabel(params.currency);

  const db = await getDb();
  let resolvedSpId = (params.salesPointId || '').trim();
  if (db && !resolvedSpId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [params.businessId]
    );
    resolvedSpId = spRows[0]?._id || '';
  }

  // Exact backend Socket.mjs (`newReservations`) & Mobile Realm (`Reservations`) contract
  const payload = {
    _id: id,
    business_id: params.businessId,
    sales_point_id: resolvedSpId,
    item_id: params.itemId,
    customer_id: '',
    customer_name: params.buyerName.trim(),
    customer_phone: params.buyerPhone.trim(),
    quantity: Math.max(1, Math.round(Number(params.quantity) || 1)),
    total_amount: String(totalAmt),
    deposit_amount: String(depAmt),
    remaining_amount: String(remaining),
    currency: currencyCode,
    status,
    sale_id: '',
    due_date: params.dueDate || '',
    operator_id: params.operatorPhone,
    createdAt: now,
    updatedAt: now,
  };

  if (db) {
    await db.execute(
      `INSERT INTO reservations (
        _id, business_id, sales_point_id, item_id, quantity, total_amount,
        deposit_amount, remaining_amount, currency, buyer_name, buyer_phone,
        status, due_date, operator_id, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        id,
        params.businessId,
        resolvedSpId,
        params.itemId,
        payload.quantity,
        totalAmt,
        depAmt,
        remaining,
        renderCurrency(currencyCode),
        payload.customer_name,
        payload.customer_phone,
        status,
        params.dueDate || '',
        params.operatorPhone,
        0,
        JSON.stringify(payload),
        now,
        now,
      ]
    );

    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'reservation',
        id,
        'newReservations',
        JSON.stringify({ phone_number: params.operatorPhone, items: [payload] }),
        0,
        'pending',
        now,
        now,
      ]
    );

    if (depAmt > 0) {
      const paymentId = generateObjectId();
      const pmtPayload = {
        _id: paymentId,
        sale_id: '',
        reservation_id: id,
        item_id: params.itemId,
        business_id: params.businessId,
        sales_point_id: resolvedSpId,
        amount: String(depAmt),
        currency: currencyCode,
        payment_method: 1,
        payment_status: 2,
        payment_details: '{}',
        agent_paid: params.operatorPhone || '',
        createdAt: now,
        updatedAt: now,
      };

      await db.execute(
        `INSERT INTO payments (
          _id, business_id, sales_point_id, sale_id, reservation_id, amount,
          currency, payment_method, payment_status, operator_id, notes,
          uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          paymentId,
          params.businessId,
          resolvedSpId,
          '',
          id,
          depAmt,
          renderCurrency(currencyCode),
          'cash',
          2,
          params.operatorPhone || '',
          '{}',
          0,
          JSON.stringify(pmtPayload),
          now,
          now,
        ]
      );

      await db.execute(
        `INSERT INTO sync_outbox (
          entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          'payment',
          paymentId,
          'newPayments',
          JSON.stringify({ phone_number: params.operatorPhone, items: [pmtPayload] }),
          0,
          'pending',
          now,
          now,
        ]
      );
    }

    await refreshPendingOutboxBadge();
    void flushSyncOutbox();
  }

  return id;
};

export const updateReservationStatusLocal = async (
  reservationId: string,
  status: number,
  operatorPhone?: string,
  saleId?: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;
  const now = new Date().toISOString();
  const rows = await db.select<Array<ReservationWithItem & { raw_json?: string }>>(
    `SELECT * FROM reservations WHERE _id = $1 LIMIT 1`,
    [reservationId]
  );
  const r = rows[0];
  if (!r) return;

  let resolvedSpId = (r.sales_point_id || '').trim();
  if (!resolvedSpId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [r.business_id]
    );
    resolvedSpId = spRows[0]?._id || '';
  }

  const currencyCode = getCurrencyCodeFromLabel(r.currency);
  const resPayload = {
    _id: r._id,
    business_id: r.business_id,
    sales_point_id: resolvedSpId,
    item_id: r.item_id,
    customer_id: '',
    customer_name: r.buyer_name || '',
    customer_phone: r.buyer_phone || '',
    quantity: Math.max(1, Math.round(Number(r.quantity) || 1)),
    total_amount: String(Number(r.total_amount || 0)),
    deposit_amount: String(Number(r.deposit_amount || 0)),
    remaining_amount: String(Number(r.remaining_amount || 0)),
    currency: currencyCode,
    status,
    sale_id: saleId || '',
    createdAt: r.createdAt || now,
    updatedAt: now,
  };

  await db.execute(
    `UPDATE reservations SET status = $1, uploaded = 0, raw_json = $2, updatedAt = $3 WHERE _id = $4`,
    [status, JSON.stringify(resPayload), now, reservationId]
  );

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'reservation',
      reservationId,
      'newReservations',
      JSON.stringify({
        phone_number: operatorPhone || r.operator_id || '',
        items: [resPayload],
      }),
      0,
      'pending',
      now,
      now,
    ]
  );
  await refreshPendingOutboxBadge();
  void flushSyncOutbox();
};

export const addReservationDepositOfflineFirst = async (params: {
  reservation: ReservationWithItem;
  amount: number;
  paymentMethod: 'cash' | 'mobile_money' | 'card';
  operatorPhone: string;
}): Promise<ReservationWithItem | null> => {
  const db = await getDb();
  if (!db) return null;

  const amt = Number((Number(params.amount) || 0).toFixed(2));
  if (amt <= 0) return null;

  const now = new Date().toISOString();
  const r = params.reservation;
  const newDeposit = Number(
    Math.min(r.total_amount, (Number(r.deposit_amount) || 0) + amt).toFixed(2)
  );
  const newRemaining = Number(Math.max(0, r.total_amount - newDeposit).toFixed(2));
  const newStatus = r.status === 1 && newDeposit > 0 ? 2 : r.status;
  const methodCode =
    params.paymentMethod === 'mobile_money'
      ? 2
      : params.paymentMethod === 'card'
        ? 3
        : 1;
  const currencyCode = getCurrencyCodeFromLabel(r.currency);

  let resolvedSpId = (r.sales_point_id || '').trim();
  if (!resolvedSpId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [r.business_id]
    );
    resolvedSpId = spRows[0]?._id || '';
  }

  const paymentId = generateObjectId();
  const pmtPayload = {
    _id: paymentId,
    sale_id: '',
    reservation_id: r._id,
    item_id: r.item_id,
    business_id: r.business_id,
    sales_point_id: resolvedSpId,
    amount: String(amt),
    currency: currencyCode,
    payment_method: methodCode,
    payment_status: 2,
    payment_details: '{}',
    agent_paid: params.operatorPhone || '',
    createdAt: now,
    updatedAt: now,
  };

  // Exact backend Socket.mjs (`newReservations`) & Mobile Realm (`Reservations`) contract
  const resPayload = {
    _id: r._id,
    business_id: r.business_id,
    sales_point_id: resolvedSpId,
    item_id: r.item_id,
    customer_id: '',
    customer_name: r.buyer_name || '',
    customer_phone: r.buyer_phone || '',
    quantity: Math.max(1, Math.round(Number(r.quantity) || 1)),
    total_amount: String(r.total_amount),
    deposit_amount: String(newDeposit),
    remaining_amount: String(newRemaining),
    currency: currencyCode,
    status: newStatus,
    sale_id: '',
    due_date: r.due_date || '',
    operator_id: r.operator_id || params.operatorPhone || '',
    createdAt: r.createdAt || now,
    updatedAt: now,
  };

  await db.execute(
    `UPDATE reservations
     SET deposit_amount = $1, remaining_amount = $2, status = $3,
         uploaded = 0, raw_json = $4, updatedAt = $5
     WHERE _id = $6`,
    [newDeposit, newRemaining, newStatus, JSON.stringify(resPayload), now, r._id]
  );

  await db.execute(
    `INSERT INTO payments (
      _id, business_id, sales_point_id, sale_id, reservation_id, amount,
      currency, payment_method, payment_status, operator_id, notes,
      uploaded, raw_json, createdAt, updatedAt
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      paymentId,
      r.business_id,
      resolvedSpId,
      '',
      r._id,
      amt,
      renderCurrency(r.currency),
      params.paymentMethod,
      2,
      params.operatorPhone || '',
      '{}',
      0,
      JSON.stringify(pmtPayload),
      now,
      now,
    ]
  );

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'reservation',
      r._id,
      'newReservations',
      JSON.stringify({ phone_number: params.operatorPhone, items: [resPayload] }),
      0,
      'pending',
      now,
      now,
    ]
  );

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'payment',
      paymentId,
      'newPayments',
      JSON.stringify({ phone_number: params.operatorPhone, items: [pmtPayload] }),
      0,
      'pending',
      now,
      now,
    ]
  );

  await refreshPendingOutboxBadge();
  void flushSyncOutbox();

  return {
    ...r,
    deposit_amount: newDeposit,
    remaining_amount: newRemaining,
    status: newStatus,
    updatedAt: now,
  };
};

export const convertReservationToSaleOfflineFirst = async (params: {
  reservation: ReservationWithItem;
  paymentMethod: 'cash' | 'mobile_money' | 'card';
  operatorPhone: string;
  operatorId: string;
}): Promise<void> => {
  const r = params.reservation;
  if (Number(r.remaining_amount) > 0.009) {
    throw new Error('Reservation must be fully paid before converting to a sale');
  }
  const { recordPosCheckoutOffline } = await import('./posRepo');
  const qty = Math.max(1, Number(r.quantity) || 1);
  const unitPrice = Number((r.total_amount / qty).toFixed(2));
  const cur = renderCurrency(r.currency);

  const checkoutRes = await recordPosCheckoutOffline({
    businessId: r.business_id,
    salesPointId: r.sales_point_id || '',
    operatorPhone: params.operatorPhone,
    operatorId: params.operatorId,
    items: [
      {
        item_id: r.item_id,
        item_name: r.item_name || r.item_id,
        item_image: r.item_image || '',
        quantity: qty,
        unit_price: unitPrice,
        cost_price: 0,
        currency: cur,
        sale_mode: 'retail',
        discount: 0,
        max_stock: qty,
      },
    ],
    paymentMethod: params.paymentMethod,
    isDebt: false,
    globalDiscountPercent: 0,
    buyerName: r.buyer_name || '',
    buyerPhone: r.buyer_phone || '',
    currency: cur,
  });

  await updateReservationStatusLocal(
    r._id,
    3,
    params.operatorPhone,
    checkoutRes.saleIds[0] || ''
  );
};

// ============================================================================
// 6. EXPENSES (OFFLINE-FIRST + SOCKET.IO SYNC)
// ============================================================================

const parseExpenseRow = (
  row: TExpense & { raw_json?: string }
): TExpense => {
  let raw: Record<string, unknown> = {};
  if (row.raw_json) {
    try {
      const parsed = JSON.parse(row.raw_json);
      if (parsed && typeof parsed === 'object') {
        raw = parsed as Record<string, unknown>;
      }
    } catch {
      raw = {};
    }
  }

  const parsedCategoryId = Number(
    raw.category ?? (Number.isFinite(Number(row.category)) ? Number(row.category) : 0)
  );
  const categoryId = Number.isFinite(parsedCategoryId) && parsedCategoryId > 0 ? parsedCategoryId : 0;
  const currencyCode =
    Number(raw.currency) > 0
      ? Number(raw.currency)
      : getCurrencyCodeFromLabel(row.currency);
  const debt = Number(raw.debt ?? 0) === 1 ? 1 : 0;
  const paymentType =
    raw.payment_type !== undefined
      ? Number(raw.payment_type)
      : debt === 1
      ? 0
      : 1;
  const quantity = Math.max(1, Number(raw.quantity ?? 1) || 1);
  const wallet = Math.max(1, Number(raw.wallet ?? 1) || 1);
  const expenseActive =
    raw.expense_active !== undefined ? Number(raw.expense_active) : 1;

  return {
    _id: row._id,
    business_id: row.business_id,
    sales_point_id: row.sales_point_id || String(raw.sales_point_id || ''),
    title: row.title || String(raw.title || ''),
    category: row.category || (categoryId ? String(categoryId) : ''),
    category_id: categoryId,
    amount: Number(row.amount) || Number(raw.amount) || 0,
    quantity,
    currency: renderCurrency(currencyCode),
    currency_code: currencyCode,
    payment_type: paymentType,
    debt,
    wallet,
    notes: row.notes || String(raw.description || ''),
    operator_id: row.operator_id || String(raw.phone_number || raw.paid_by || ''),
    expense_active: expenseActive,
    uploaded: row.uploaded,
    createdAt: row.createdAt || String(raw.createdAt || ''),
    updatedAt: row.updatedAt || String(raw.updatedAt || ''),
  };
};

export const getExpensesFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null,
  includeDeleted = false
): Promise<TExpense[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const spClause = salesPointId ? ' AND sales_point_id = $2' : '';
  const params = salesPointId ? [businessId, salesPointId] : [businessId];

  const rows = await db.select<Array<TExpense & { raw_json?: string }>>(
    `SELECT _id, business_id, sales_point_id, title, category, amount, currency,
            notes, operator_id, uploaded, raw_json, createdAt, updatedAt
     FROM expenses
     WHERE business_id = $1 ${spClause}
     ORDER BY createdAt DESC
     LIMIT 400`,
    params
  );

  return rows
    .map(parseExpenseRow)
    .filter((e) => (includeDeleted ? true : e.expense_active !== 2))
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );
};

export const syncExpensesFromServer = async (params: {
  businessId: string | null;
  salesPointId?: string | null;
  phoneNumber: string;
  userId?: string;
}): Promise<boolean> => {
  if (!params.businessId || (!params.phoneNumber && !params.userId)) return false;
  try {
    const res = await apiClient.post(
      '/yambi/API/get_expenses',
      {
        phone_number: params.phoneNumber,
        user_id: params.userId || params.phoneNumber,
        flag: params.salesPointId ? 2 : 1,
        business_id: params.businessId,
        sales_point_id: params.salesPointId || '',
      },
      { timeout: 12000 }
    );
    if (res.data?.success !== '1' || !Array.isArray(res.data?.data)) {
      return false;
    }

    const db = await getDb();
    if (!db) return false;

    const dirtyRows = await db.select<{ _id: string }[]>(
      `SELECT _id FROM expenses WHERE uploaded = 0`
    );
    const dirtyIds = new Set(dirtyRows.map((r) => r._id));

    for (const raw of res.data.data as Record<string, unknown>[]) {
      const expId = String(raw._id || '');
      if (!expId || dirtyIds.has(expId)) continue;
      if (Number(raw.expense_active ?? 1) === 2) continue;

      const currencyCode = Number(raw.currency) > 0 ? Number(raw.currency) : 1;
      await db.execute(
        `INSERT OR REPLACE INTO expenses (
          _id, business_id, sales_point_id, title, category, amount, currency,
          notes, operator_id, uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          expId,
          String(raw.business_id || params.businessId),
          String(raw.sales_point_id || ''),
          String(raw.title || ''),
          String(raw.category ?? ''),
          parseFloat(String(raw.amount ?? 0)) || 0,
          String(currencyCode),
          String(raw.description || ''),
          String(raw.phone_number || raw.paid_by || ''),
          1,
          JSON.stringify(raw),
          String(raw.createdAt || ''),
          String(raw.updatedAt || ''),
        ]
      );
    }

    return true;
  } catch (err) {
    console.warn('[businessManagementRepo] syncExpensesFromServer failed:', err);
    return false;
  }
};

export interface CreateExpenseInput {
  businessId: string;
  salesPointId?: string | null;
  title: string;
  categoryId: number;
  categoryName?: string;
  amount: number;
  quantity?: number;
  currencyCode: number;
  paymentType?: number; // 1 = cash, 2 = card, 3 = bank, 0 = debt/unpaid
  debt?: number; // 0 or 1
  wallet?: number; // 1..10
  notes?: string;
  operatorPhone: string;
}

export const createExpenseOfflineFirst = async (
  params: CreateExpenseInput & { _id?: string; createdAt?: string }
): Promise<string> => {
  const now = new Date().toISOString();
  const isEdit = Boolean(params._id);
  const id = params._id || generateObjectId();
  const createdAt = params.createdAt || now;
  const qty = Math.max(1, Math.floor(Number(params.quantity) || 1));
  const isDebt = params.debt === 1 ? 1 : 0;
  const paymentType = isDebt === 1 ? 0 : params.paymentType || 1;
  const wallet = Math.min(10, Math.max(1, Math.floor(Number(params.wallet) || 1)));
  const currencyCode = Number(params.currencyCode) || 1;

  // Exact Yambi Mobile / Mongoose `ExpensesModel` payload
  const backendPayload = {
    _id: id,
    title: params.title.trim(),
    business_id: params.businessId || '',
    sales_point_id: params.salesPointId || '',
    group_id: '',
    paid_by: params.operatorPhone || '',
    approved_by: '',
    receipt: '',
    phone_number: params.operatorPhone || '',
    amount: String(params.amount),
    quantity: qty,
    currency: currencyCode,
    description: params.notes?.trim() || '',
    category: Number(params.categoryId) || 0,
    payment_type: paymentType,
    debt: isDebt,
    expense_active: 1,
    wallet,
    uploaded: 0,
    createdAt,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO expenses (
        _id, business_id, sales_point_id, title, category, amount, currency,
        notes, operator_id, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        id,
        backendPayload.business_id,
        backendPayload.sales_point_id,
        backendPayload.title,
        params.categoryName?.trim() || String(backendPayload.category),
        params.amount,
        String(currencyCode),
        backendPayload.description,
        params.operatorPhone,
        0,
        JSON.stringify(backendPayload),
        createdAt,
        now,
      ]
    );

    if (isEdit) {
      // Remove any stale pending outbox entry for the same expense before queueing the latest version
      await db.execute(
        `DELETE FROM sync_outbox WHERE entity_type = 'expense' AND entity_id = $1 AND status IN ('pending', 'failed')`,
        [id]
      );
    }

    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'expense',
        id,
        'newExpenses',
        JSON.stringify({
          phone_number: params.operatorPhone,
          items: [backendPayload],
        }),
        0,
        'pending',
        now,
        now,
      ]
    );

    await refreshPendingOutboxBadge();
    void flushSyncOutbox();
  }

  return id;
};

export const deleteExpenseLocal = async (
  expenseId: string,
  operatorPhone?: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const existing = await db.select<Array<TExpense & { raw_json?: string }>>(
    `SELECT _id, business_id, sales_point_id, title, category, amount, currency,
            notes, operator_id, uploaded, raw_json, createdAt, updatedAt
     FROM expenses WHERE _id = $1 LIMIT 1`,
    [expenseId]
  );

  if (existing.length === 0) return;

  const parsed = parseExpenseRow(existing[0]);
  const now = new Date().toISOString();
  const deletePayload = {
    _id: parsed._id,
    title: parsed.title,
    business_id: parsed.business_id || '',
    sales_point_id: parsed.sales_point_id || '',
    group_id: '',
    paid_by: parsed.operator_id || operatorPhone || '',
    approved_by: '',
    receipt: '',
    phone_number: parsed.operator_id || operatorPhone || '',
    amount: String(parsed.amount),
    quantity: parsed.quantity || 1,
    currency: parsed.currency_code || getCurrencyCodeFromLabel(parsed.currency),
    description: parsed.notes || '',
    category: parsed.category_id || 0,
    payment_type: parsed.payment_type ?? 1,
    debt: parsed.debt ?? 0,
    expense_active: 2,
    wallet: parsed.wallet || 1,
    createdAt: parsed.createdAt || now,
    updatedAt: now,
  };

  // Soft-delete locally so admins can still view it with the `deleted` flag
  // while excluding it from all totals and statistics.
  await db.execute(
    `UPDATE expenses
     SET uploaded = 0, raw_json = $1, updatedAt = $2
     WHERE _id = $3`,
    [JSON.stringify(deletePayload), now, expenseId]
  );

  if (operatorPhone) {
    await db.execute(
      `DELETE FROM sync_outbox WHERE entity_type = 'expense' AND entity_id = $1 AND status IN ('pending', 'failed')`,
      [expenseId]
    );
    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'expense',
        expenseId,
        'newExpenses',
        JSON.stringify({
          phone_number: operatorPhone,
          items: [deletePayload],
        }),
        0,
        'pending',
        now,
        now,
      ]
    );
    await refreshPendingOutboxBadge();
    void flushSyncOutbox();
  }
};

// ============================================================================
// 7. BUSINESS STAFF / OPERATORS (business_users)
// ============================================================================

export const getBusinessUsersFromSqlite = async (
  businessId: string | null
): Promise<TBusinessUser[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const rows = await db.select<Array<TBusinessUser & { raw_json?: string }>>(
    `SELECT _id, business_id, sales_point_id, user_id, user_names,
            COALESCE(NULLIF(user_id, ''), phone_number, '') AS phone_number,
            level, active, raw_json, createdAt, updatedAt
     FROM business_users
     WHERE business_id = $1 AND active != 2
     ORDER BY level ASC, user_names ASC`,
    [businessId]
  );

  return rows.map((r) => ({
    _id: r._id,
    business_id: r.business_id,
    sales_point_id: r.sales_point_id,
    user_id: r.user_id,
    user_names: r.user_names,
    phone_number: r.phone_number,
    username: extractUsernameFromRawJson(r.raw_json),
    level: r.level,
    active: r.active,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
};

export const saveBusinessUserOfflineFirst = async (params: {
  _id?: string;
  businessId: string;
  salesPointId?: string | null;
  userNames: string;
  phoneNumber: string;
  username?: string;
  level: number;
  active?: number;
  ownerPhone: string;
  createdAt?: string;
}): Promise<string> => {
  const now = new Date().toISOString();
  const isEdit = Boolean(params._id);
  const id = params._id || generateObjectId();
  const effectiveSalesPointId = params.level === 1 ? '' : (params.salesPointId || '');
  const activeFlag = params.active !== undefined ? params.active : 1;
  const memberPhone = params.phoneNumber.trim();
  const normalizedUsername = formatUsername(params.username);

  const businessUserPayload = {
    _id: id,
    business_id: params.businessId,
    sales_point_id: effectiveSalesPointId,
    user_name: params.userNames.trim(),
    user: memberPhone,
    phone_number: params.ownerPhone,
    username: normalizedUsername,
    level: params.level,
    user_active: activeFlag,
    createdAt: params.createdAt || now,
    updatedAt: now,
  };

  const db = await getDb();
  if (db) {
    await db.execute(
      `INSERT OR REPLACE INTO business_users (
        _id, business_id, sales_point_id, user_id, user_names, phone_number,
        level, active, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id,
        params.businessId,
        effectiveSalesPointId,
        memberPhone,
        params.userNames.trim(),
        memberPhone,
        params.level,
        activeFlag,
        JSON.stringify(businessUserPayload),
        businessUserPayload.createdAt,
        now,
      ]
    );
  }

  try {
    const res = await apiClient.post(
      isEdit ? '/yambi/API/edit_business_user' : '/yambi/API/new_business_user',
      isEdit
        ? { business_user: businessUserPayload, flag: 0 }
        : { business_user: businessUserPayload }
    );
    const resolvedUser = String(res?.data?.resolved_user || '').trim();
    if (db && resolvedUser && resolvedUser !== memberPhone) {
      await db.execute(
        `UPDATE business_users SET user_id = $1, phone_number = $1 WHERE _id = $2`,
        [resolvedUser, id]
      );
    }
  } catch {
    // Offline-first: local SQLite record is preserved
  }

  return id;
};
