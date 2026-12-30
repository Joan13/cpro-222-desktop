import apiClient from './api';
import { getDb } from '../db/client';
import { upsertGroupedTransactionsInSqlite } from '../db/repositories/groupedTransactionsRepo';
import store from '../store/app/store';
import { setBusinessSubscriptions } from '../store/reducers/persistedAppSlice';
import { normalizeSubscriptionRecord } from '../utils/subscriptionRules';

const parseNumericPrice = (val: unknown): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).trim().replace(/\s+/g, '').replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
};

const upsertItemsAndPrices = async (
  items: Record<string, unknown>[],
  prices: Record<string, unknown>[],
  fallbackBusinessId?: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  // Never overwrite locally modified articles (uploaded = 0) with stale server data
  const dirtyRows = await db.select<Array<{ _id: string }>>(
    `SELECT _id FROM business_articles WHERE uploaded = 0`
  );
  const dirtyItemIds = new Set(dirtyRows.map((r) => r._id));

  for (const it of items) {
    const itemId = String(it._id || '');
    if (!itemId || dirtyItemIds.has(itemId)) continue;
    await db.execute(
      `INSERT OR REPLACE INTO business_articles (
        _id, business_id, sales_point_id, item_name, item_description, item_category,
        item_barcode, item_image, items_number_stock, items_number_warehouse,
        alert_low_stock, discount_percentage, discount_start_date, discount_end_date,
        expiry_date, variants_json, active, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        itemId,
        String(it.business_id || fallbackBusinessId || ''),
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
        String(p.business_id || fallbackBusinessId || ''),
        parseNumericPrice(p.wholesale_cost_price ?? p.cost_price),
        parseNumericPrice(p.retail_selling_price ?? p.selling_price),
        parseNumericPrice(p.wholesale_selling_price ?? p.wholesale_price),
        String(p.currency ?? ''),
        1,
        JSON.stringify(p),
        String(p.createdAt || ''),
        String(p.updatedAt || ''),
      ]
    );
  }
};

/**
 * Fetches the latest catalog (`items` + `item_prices`) for a specific business
 * using `/yambi/API/get_business` (mirrors Yambi Mobile `BusinessItems.tsx`)
 * and saves them into `assemble.db`.
 */
export const syncBusinessCatalogFromServer = async (
  businessId: string | null
): Promise<boolean> => {
  if (!businessId) return false;
  try {
    const res = await apiClient.post(
      '/yambi/API/get_business',
      {
        business_id: businessId,
        include_catalog: true,
      },
      { timeout: 12000 }
    );
    if (res.data?.success !== '1') return false;

    const payloadItems = Array.isArray(res.data.items)
      ? (res.data.items as Record<string, unknown>[])
      : [];
    const payloadPrices = Array.isArray(res.data.item_prices)
      ? (res.data.item_prices as Record<string, unknown>[])
      : Array.isArray(res.data.prices)
      ? (res.data.prices as Record<string, unknown>[])
      : [];

    await upsertItemsAndPrices(payloadItems, payloadPrices, businessId);
    return true;
  } catch (err) {
    console.warn('[businessSyncService] get_business failed:', err);
    return false;
  }
};

export const reconcilePaymentBalancesInSqlite = async (): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  // 1. Reconcile reservation deposit_amount & remaining_amount from confirmed payments (payment_status = 2)
  const resPaymentAggs = await db.select<
    Array<{ reservation_id: string; paid_sum: number }>
  >(
    `SELECT reservation_id,
            SUM(CASE WHEN payment_status = 2 THEN amount ELSE 0 END) AS paid_sum
     FROM payments
     WHERE reservation_id != ''
     GROUP BY reservation_id`
  );

  for (const agg of resPaymentAggs) {
    if (!agg.reservation_id) continue;
    const resRows = await db.select<
      Array<{ total_amount: number; deposit_amount: number; status: number }>
    >(
      `SELECT total_amount, deposit_amount, status FROM reservations WHERE _id = $1 LIMIT 1`,
      [agg.reservation_id]
    );
    const res = resRows[0];
    if (!res) continue;
    const totalAmt = Number(res.total_amount || 0);
    const paidSum = Number((Number(agg.paid_sum) || 0).toFixed(2));
    const effectiveDeposit = Number(
      Math.min(totalAmt, Math.max(Number(res.deposit_amount || 0), paidSum)).toFixed(2)
    );
    const effectiveRemaining = Number(Math.max(0, totalAmt - effectiveDeposit).toFixed(2));
    const nextStatus =
      res.status === 1 && effectiveDeposit > 0 ? 2 : res.status;
    await db.execute(
      `UPDATE reservations
       SET deposit_amount = $1, remaining_amount = $2, status = $3
       WHERE _id = $4`,
      [effectiveDeposit, effectiveRemaining, nextStatus, agg.reservation_id]
    );
  }

  // 2. Reconcile sale debt flags (type_sale = 0 when confirmed payments cover total_price)
  const salePaymentAggs = await db.select<
    Array<{ sale_id: string; paid_sum: number }>
  >(
    `SELECT sale_id,
            SUM(CASE WHEN payment_status = 2 THEN amount ELSE 0 END) AS paid_sum
     FROM payments
     WHERE sale_id != ''
     GROUP BY sale_id`
  );

  for (const agg of salePaymentAggs) {
    if (!agg.sale_id) continue;
    const saleRows = await db.select<
      Array<{ total_price: number; type_sale: number }>
    >(
      `SELECT total_price, type_sale FROM business_items_sale WHERE _id = $1 LIMIT 1`,
      [agg.sale_id]
    );
    const s = saleRows[0];
    if (!s) continue;
    const totalPrice = Number(s.total_price || 0);
    const paidSum = Number((Number(agg.paid_sum) || 0).toFixed(2));
    if (totalPrice > 0 && paidSum >= totalPrice - 0.009 && Number(s.type_sale) !== 0) {
      await db.execute(
        `UPDATE business_items_sale SET type_sale = 0 WHERE _id = $1`,
        [agg.sale_id]
      );
    }
  }
};

export const upsertSalesInSqlite = async (
  sales: Record<string, unknown>[]
): Promise<void> => {
  const db = await getDb();
  if (!db || sales.length === 0) return;

  for (const s of sales) {
    const saleId = String(s._id || '');
    if (!saleId) continue;
    const qty = parseNumericPrice(s.number ?? s.quantity ?? 1) || 1;
    const unitPrice = parseNumericPrice(s.selling_price ?? s.unit_price ?? 0);
    const totalPrice =
      s.total_price !== undefined
        ? parseNumericPrice(s.total_price)
        : Number((qty * unitPrice).toFixed(2));
    await db.execute(
      `INSERT OR REPLACE INTO business_items_sale (
        _id, business_id, sales_point_id, item_id, item_name, quantity,
        unit_price, total_price, discount, currency, type_sale, sale_operator,
        buyer_name, buyer_phone, payment_method, status, uploaded, raw_json,
        createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [
        saleId,
        String(s.business_id || ''),
        String(s.sales_point_id || ''),
        String(s.item_id || ''),
        String(s.item_name || ''),
        qty,
        unitPrice,
        totalPrice,
        parseNumericPrice(s.discount_price ?? s.discount ?? 0),
        String(s.currency ?? '2'),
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
};

export const upsertPaymentsInSqlite = async (
  payments: Record<string, unknown>[]
): Promise<void> => {
  const db = await getDb();
  if (!db || payments.length === 0) return;

  for (const pay of payments) {
    const payId = String(pay._id || '');
    if (!payId) continue;
    let businessId = String(pay.business_id || '');
    const spId = String(pay.sales_point_id || '');
    if (!businessId && spId) {
      const spRows = await db.select<Array<{ business_id: string }>>(
        `SELECT business_id FROM sells_points WHERE _id = $1 LIMIT 1`,
        [spId]
      );
      businessId = spRows[0]?.business_id || '';
    }
    const methodRaw = pay.payment_method;
    const methodNormalized =
      String(methodRaw) === '2' || String(methodRaw).toLowerCase() === 'mobile_money'
        ? 'mobile_money'
        : String(methodRaw) === '3' || String(methodRaw).toLowerCase() === 'card'
          ? 'card'
          : 'cash';

    await db.execute(
      `INSERT OR REPLACE INTO payments (
        _id, business_id, sales_point_id, sale_id, reservation_id, amount,
        currency, payment_method, payment_status, operator_id, notes,
        uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        payId,
        businessId,
        spId,
        String(pay.sale_id || ''),
        String(pay.reservation_id || ''),
        parseNumericPrice(pay.amount ?? 0),
        String(pay.currency ?? '2'),
        methodNormalized,
        parseInt(String(pay.payment_status ?? 2), 10) || 2,
        String(pay.agent_paid || pay.operator_id || ''),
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

  await reconcilePaymentBalancesInSqlite();
};

export const upsertReservationsInSqlite = async (
  reservations: Record<string, unknown>[]
): Promise<void> => {
  const db = await getDb();
  if (!db || reservations.length === 0) return;

  for (const r of reservations) {
    const resId = String(r._id || '');
    if (!resId) continue;
    const totalAmt = parseNumericPrice(r.total_amount ?? 0);
    const depositAmt = parseNumericPrice(r.deposit_amount ?? 0);
    const remainingAmt =
      r.remaining_amount !== undefined &&
      r.remaining_amount !== null &&
      r.remaining_amount !== ''
        ? parseNumericPrice(r.remaining_amount)
        : Math.max(0, Number((totalAmt - depositAmt).toFixed(2)));

    await db.execute(
      `INSERT OR REPLACE INTO reservations (
        _id, business_id, sales_point_id, item_id, quantity, total_amount,
        deposit_amount, remaining_amount, currency, buyer_name, buyer_phone,
        status, due_date, operator_id, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        resId,
        String(r.business_id || ''),
        String(r.sales_point_id || ''),
        String(r.item_id || ''),
        parseNumericPrice(r.quantity ?? 1) || 1,
        totalAmt,
        depositAmt,
        remainingAmt,
        String(r.currency ?? '2'),
        String(r.customer_name || r.buyer_name || ''),
        String(r.customer_phone || r.buyer_phone || ''),
        parseInt(String(r.status ?? 1), 10) || 1,
        String(r.due_date || ''),
        String(r.operator_id || ''),
        1,
        JSON.stringify(r),
        String(r.createdAt || ''),
        String(r.updatedAt || ''),
      ]
    );
  }

  await reconcilePaymentBalancesInSqlite();
};

/**
 * Pulls all businesses, sells points, items, prices, sales, reservations & payments for the user
 * via `/yambi/API/check_data` (mirrors Yambi Mobile `Businesses.tsx`).
 */
export const syncAllBusinessDataFromServer = async (
  phoneNumber: string
): Promise<boolean> => {
  if (!phoneNumber) return false;
  try {
    const db = await getDb();
    let pendingPaymentsPayload: Record<string, unknown>[] = [];
    if (db) {
      const localUnsyncedPayments = await db.select<Array<{ raw_json?: string }>>(
        `SELECT raw_json FROM payments WHERE uploaded = 0 LIMIT 100`
      );
      pendingPaymentsPayload = localUnsyncedPayments
        .map((row) => {
          try {
            return row.raw_json
              ? (JSON.parse(row.raw_json) as Record<string, unknown>)
              : null;
          } catch {
            return null;
          }
        })
        .filter((x): x is Record<string, unknown> => x !== null);
    }

    const res = await apiClient.post(
      '/yambi/API/check_data',
      {
        o_items: [],
        o_prices: [],
        o_sales: [],
        o_payments: pendingPaymentsPayload,
        phone_number: phoneNumber,
      },
      { timeout: 15000 }
    );
    if (res.data?.success !== '1') return false;

    if (!db) return false;

    const businesses: Record<string, unknown>[] = Array.isArray(res.data.businesses)
      ? res.data.businesses
      : [];
    const sellsPoints: Record<string, unknown>[] = Array.isArray(res.data.sells_points)
      ? res.data.sells_points
      : [];
    const items: Record<string, unknown>[] = Array.isArray(res.data.items)
      ? res.data.items
      : [];
    const prices: Record<string, unknown>[] = Array.isArray(res.data.prices)
      ? res.data.prices
      : [];
    const sales: Record<string, unknown>[] = Array.isArray(res.data.sales)
      ? res.data.sales
      : [];
    const payments: Record<string, unknown>[] = Array.isArray(res.data.payments)
      ? res.data.payments
      : [];
    const reservations: Record<string, unknown>[] = Array.isArray(
      res.data.reservations
    )
      ? res.data.reservations
      : [];
    const businessUsers: Record<string, unknown>[] = Array.isArray(res.data.users)
      ? res.data.users
      : [];
    const groupedTransactions: Record<string, unknown>[] = Array.isArray(
      res.data.grouped_transactions
    )
      ? res.data.grouped_transactions
      : [];
    const businessSubscriptions: Record<string, unknown>[] = Array.isArray(
      res.data.business_subscriptions
    )
      ? res.data.business_subscriptions
      : [];

    if (businessSubscriptions.length > 0) {
      store.dispatch(
        setBusinessSubscriptions(
          businessSubscriptions.map((sub) => normalizeSubscriptionRecord(sub))
        )
      );
    }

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

    await upsertItemsAndPrices(items, prices);

    for (const bu of businessUsers) {
      const buId = String(bu._id || '');
      if (!buId) continue;
      // On the backend, `bu.user` is the staff member's phone/ID, while `bu.phone_number` is the owner's phone.
      const memberPhone = String(bu.user || bu.phone_number || '').trim();
      await db.execute(
        `INSERT OR REPLACE INTO business_users (
          _id, business_id, sales_point_id, user_id, user_names, phone_number,
          level, active, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          buId,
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

    await upsertSalesInSqlite(sales);
    await upsertReservationsInSqlite(reservations);
    await upsertPaymentsInSqlite(payments);
    await upsertGroupedTransactionsInSqlite(groupedTransactions);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('yambi:sync-data-updated'));
    }

    return true;
  } catch (err) {
    console.warn('[businessSyncService] check_data failed:', err);
    return false;
  }
};
