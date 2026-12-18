import { renderCurrency } from '../../config/Constants';
import { getDb } from '../client';
import { generateObjectId } from '../objectId';
import type { TCartItem } from '../../types/types';

export interface PosArticleWithPrice {
  _id: string;
  business_id: string;
  sales_point_id: string;
  item_name: string;
  item_description: string;
  item_category: string;
  item_barcode: string;
  item_image: string;
  items_number_stock: number;
  items_number_warehouse: number;
  alert_low_stock: number;
  discount_percentage: number;
  selling_price: number;
  wholesale_price: number;
  cost_price: number;
  currency: string;
}

export type PosPaymentMethod = 'cash' | 'mobile_money' | 'card' | 'credit';

export interface CheckoutInput {
  businessId: string;
  salesPointId?: string | null;
  operatorPhone: string;
  operatorId: string;
  items: TCartItem[];
  paymentMethod: PosPaymentMethod;
  globalDiscountPercent: number;
  buyerName?: string;
  buyerPhone?: string;
  currency: string;
}

export interface CheckoutResult {
  saleIds: string[];
  paymentIds: string[];
  totalAmount: number;
  savedToSqlite: boolean;
}

const PAYMENT_METHOD_CODE: Record<PosPaymentMethod, number> = {
  cash: 0,
  mobile_money: 1,
  card: 2,
  credit: 3,
};

/**
 * Loads all active articles joined with their latest price for the POS screen.
 */
export const getPosArticlesFromSqlite = async (
  businessId: string | null,
  fallbackCurrency = 'USD'
): Promise<PosArticleWithPrice[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const normalizedFallbackCurrency = renderCurrency(fallbackCurrency);

  const rows = await db.select<PosArticleWithPrice[]>(
    `SELECT
      a._id,
      a.business_id,
      COALESCE(a.sales_point_id, '') AS sales_point_id,
      a.item_name,
      COALESCE(a.item_description, '') AS item_description,
      COALESCE(a.item_category, '') AS item_category,
      COALESCE(a.item_barcode, '') AS item_barcode,
      COALESCE(a.item_image, '') AS item_image,
      COALESCE(a.items_number_stock, 0) AS items_number_stock,
      COALESCE(a.items_number_warehouse, 0) AS items_number_warehouse,
      COALESCE(a.alert_low_stock, 5) AS alert_low_stock,
      COALESCE(a.discount_percentage, 0) AS discount_percentage,
      COALESCE(
        (SELECT p.selling_price FROM item_prices p
         WHERE p._id = ('G' || a._id) OR p.item_id = a._id
         ORDER BY CASE WHEN p._id = ('G' || a._id) THEN 0 ELSE 1 END, p.updatedAt DESC, p.rowid DESC
         LIMIT 1),
        0
      ) AS selling_price,
      COALESCE(
        (SELECT p.wholesale_price FROM item_prices p
         WHERE p._id = ('G' || a._id) OR p.item_id = a._id
         ORDER BY CASE WHEN p._id = ('G' || a._id) THEN 0 ELSE 1 END, p.updatedAt DESC, p.rowid DESC
         LIMIT 1),
        (SELECT p.selling_price FROM item_prices p
         WHERE p._id = ('G' || a._id) OR p.item_id = a._id
         ORDER BY CASE WHEN p._id = ('G' || a._id) THEN 0 ELSE 1 END, p.updatedAt DESC, p.rowid DESC
         LIMIT 1),
        0
      ) AS wholesale_price,
      COALESCE(
        (SELECT p.cost_price FROM item_prices p
         WHERE p._id = ('G' || a._id) OR p.item_id = a._id
         ORDER BY CASE WHEN p._id = ('G' || a._id) THEN 0 ELSE 1 END, p.updatedAt DESC, p.rowid DESC
         LIMIT 1),
        0
      ) AS cost_price,
      COALESCE(
        NULLIF(
          NULLIF(
            TRIM(CAST(
              (SELECT p.currency FROM item_prices p
               WHERE p._id = ('G' || a._id) OR p.item_id = a._id
               ORDER BY CASE WHEN p._id = ('G' || a._id) THEN 0 ELSE 1 END, p.updatedAt DESC, p.rowid DESC
               LIMIT 1)
            AS TEXT)),
            ''
          ),
          '0'
        ),
        $2
      ) AS currency
     FROM business_articles a
     WHERE a.business_id = $1 AND a.active != 2
     ORDER BY a.item_name ASC`,
    [businessId, normalizedFallbackCurrency]
  );

  return rows.map((row) => ({
    ...row,
    selling_price: Number(row.selling_price) || 0,
    wholesale_price: Number(row.wholesale_price) || 0,
    cost_price: Number(row.cost_price) || 0,
    currency: renderCurrency(row.currency || normalizedFallbackCurrency),
  }));
};

/**
 * Executes a complete offline-first POS checkout inside `assemble.db`:
 * - Inserts sales (`business_items_sale`, uploaded = 0)
 * - Inserts payments (`payments`, uploaded = 0)
 * - Decrements store stock (`business_articles`)
 * - Logs inventory movements (`inventory_movements`)
 * - Enqueues `newSales` & `newPayments` in `sync_outbox` using Yambi Mobile payload format
 */
export const recordPosCheckoutOffline = async (
  input: CheckoutInput
): Promise<CheckoutResult> => {
  const now = new Date().toISOString();
  const discountFactor = Math.max(
    0,
    Math.min(1, 1 - (input.globalDiscountPercent || 0) / 100)
  );

  const saleIds: string[] = [];
  const paymentIds: string[] = [];
  let grandTotal = 0;

  const db = await getDb();
  const salesPayloadItems: Record<string, unknown>[] = [];
  const paymentsPayloadItems: Record<string, unknown>[] = [];

  for (const item of input.items) {
    const saleId = generateObjectId();
    const paymentId = generateObjectId();
    const movementId = generateObjectId();

    const lineGross = item.unit_price * item.quantity;
    const lineAfterItemDiscount =
      lineGross * (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);
    const lineNet = Number((lineAfterItemDiscount * discountFactor).toFixed(2));
    const lineDiscountValue = Number((lineGross - lineNet).toFixed(2));
    grandTotal = Number((grandTotal + lineNet).toFixed(2));

    const typeSale = item.sale_mode === 'wholesale' ? 1 : 0;
    const paymentMethodCode = PAYMENT_METHOD_CODE[input.paymentMethod] ?? 0;

    saleIds.push(saleId);
    paymentIds.push(paymentId);

    const mobileSalePayload = {
      _id: saleId,
      item_id: item.item_id,
      business_id: input.businessId,
      sales_point_id: input.salesPointId || '',
      number: item.quantity,
      sale_operator: input.operatorPhone || input.operatorId,
      cost_price: item.cost_price || 0,
      selling_price: item.unit_price,
      discount_price: lineDiscountValue,
      type_sale: typeSale,
      buyer_name: input.buyerName?.trim() || '',
      buyer_phone: input.buyerPhone?.trim() || '',
      currency: item.currency || input.currency,
      payment_method: input.paymentMethod,
      agent_paid: input.operatorPhone || input.operatorId,
      sale_active: 1,
      createdAt: now,
      updatedAt: now,
    };

    const mobilePaymentPayload = {
      _id: paymentId,
      sale_id: saleId,
      reservation_id: '',
      item_id: item.item_id,
      business_id: input.businessId,
      sales_point_id: input.salesPointId || '',
      amount: lineNet,
      currency: item.currency || input.currency,
      payment_method: paymentMethodCode,
      payment_status: input.paymentMethod === 'credit' ? 0 : 1,
      payment_details: JSON.stringify({
        method: input.paymentMethod,
        buyer_name: input.buyerName?.trim() || '',
        buyer_phone: input.buyerPhone?.trim() || '',
      }),
      agent_paid: input.operatorPhone || input.operatorId,
      createdAt: now,
      updatedAt: now,
    };

    salesPayloadItems.push(mobileSalePayload);
    paymentsPayloadItems.push(mobilePaymentPayload);

    if (db) {
      // 1. Insert Sale
      await db.execute(
        `INSERT INTO business_items_sale (
          _id, business_id, sales_point_id, item_id, item_name, quantity,
          unit_price, total_price, discount, currency, type_sale, sale_operator,
          buyer_name, buyer_phone, payment_method, status, uploaded, raw_json,
          createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          saleId,
          input.businessId,
          input.salesPointId || '',
          item.item_id,
          item.item_name,
          item.quantity,
          item.unit_price,
          lineNet,
          lineDiscountValue,
          item.currency || input.currency,
          typeSale,
          input.operatorPhone || input.operatorId,
          input.buyerName?.trim() || '',
          input.buyerPhone?.trim() || '',
          input.paymentMethod,
          1,
          0,
          JSON.stringify(mobileSalePayload),
          now,
          now,
        ]
      );

      // 2. Insert Payment
      await db.execute(
        `INSERT INTO payments (
          _id, business_id, sales_point_id, sale_id, reservation_id, amount,
          currency, payment_method, payment_status, operator_id, notes,
          uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          paymentId,
          input.businessId,
          input.salesPointId || '',
          saleId,
          '',
          lineNet,
          item.currency || input.currency,
          input.paymentMethod,
          input.paymentMethod === 'credit' ? 0 : 1,
          input.operatorPhone || input.operatorId,
          mobilePaymentPayload.payment_details,
          0,
          JSON.stringify(mobilePaymentPayload),
          now,
          now,
        ]
      );

      // 3. Decrement Stock & Trace Inventory Movement
      const stockRows = await db.select<Array<{ items_number_stock: number }>>(
        `SELECT items_number_stock FROM business_articles WHERE _id = $1 LIMIT 1`,
        [item.item_id]
      );
      const stockBefore = Number(stockRows[0]?.items_number_stock ?? item.max_stock ?? 0);
      const stockAfter = Math.max(0, stockBefore - item.quantity);

      await db.execute(
        `UPDATE business_articles
         SET items_number_stock = $1, uploaded = 0, updatedAt = $2
         WHERE _id = $3`,
        [stockAfter, now, item.item_id]
      );

      await db.execute(
        `INSERT INTO inventory_movements (
          _id, business_id, sales_point_id, item_id, movement_type, quantity,
          stock_before, stock_after, warehouse_before, warehouse_after, reason,
          operator_id, uploaded, raw_json, createdAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          movementId,
          input.businessId,
          input.salesPointId || '',
          item.item_id,
          'sale',
          item.quantity,
          stockBefore,
          stockAfter,
          0,
          0,
          `POS sale ${saleId}`,
          input.operatorPhone || input.operatorId,
          0,
          JSON.stringify({ saleId, quantity: item.quantity }),
          now,
        ]
      );
    }
  }

  // 4. Enqueue Socket.IO sync events in persistent sync_outbox
  if (db && salesPayloadItems.length > 0) {
    const outboxSalesPayload = JSON.stringify({
      phone_number: input.operatorPhone || input.operatorId,
      items: salesPayloadItems,
    });
    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'sale',
        saleIds.join(','),
        'newSales',
        outboxSalesPayload,
        0,
        'pending',
        now,
        now,
      ]
    );

    const outboxPaymentsPayload = JSON.stringify({
      phone_number: input.operatorPhone || input.operatorId,
      items: paymentsPayloadItems,
    });
    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'payment',
        paymentIds.join(','),
        'newPayments',
        outboxPaymentsPayload,
        0,
        'pending',
        now,
        now,
      ]
    );
  }

  return {
    saleIds,
    paymentIds,
    totalAmount: grandTotal,
    savedToSqlite: Boolean(db),
  };
};
