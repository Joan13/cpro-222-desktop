import { renderCurrency } from '../../config/Constants';
import { flushSyncOutbox, refreshPendingOutboxBadge } from '../../services/syncEngine';
import type { TGroupedTransaction, TSale } from '../../types/types';
import { getDb } from '../client';
import { deleteSaleOfflineFirst } from './businessManagementRepo';
import { computeSalePaymentSummary, type SalePaymentRow } from './paymentsRepo';

export type ReceiptPaymentStatus = 'paid' | 'partial' | 'debt';

export interface GroupedReceiptWithItems extends TGroupedTransaction {
  transactionIds: string[];
  sales: TSale[];
  totalsMap: Record<string, number>;
  paymentStatus: ReceiptPaymentStatus;
  paidByCurrency: Record<string, number>;
  remainingByCurrency: Record<string, number>;
}

export const parseTransactionIds = (raw: string): string[] => {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    } catch {
      // Fall through to CSV split
    }
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export const parseTotalsByCurrency = (raw: string): Record<string, number> => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(parsed)) {
        out[renderCurrency(k)] = Number(v) || 0;
      }
      return out;
    }
  } catch {
    // Ignore parse error
  }
  return {};
};

/**
 * Upserts grouped transactions received from `/yambi/API/check_data` or `/yambi/API/signup`.
 */
export const upsertGroupedTransactionsInSqlite = async (
  rows: Record<string, unknown>[]
): Promise<void> => {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const db = await getDb();
  if (!db) return;

  for (const g of rows) {
    const id = String(g._id || '').trim();
    if (!id) continue;
    await db.execute(
      `INSERT OR REPLACE INTO grouped_transactions (
        _id, receipt_number, business_id, sales_point_id, transactions, payments,
        totals_by_currency, discount_percentage, payment_method, buyer_name,
        buyer_phone, sale_operator, status, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        id,
        String(g.receipt_number || ''),
        String(g.business_id || ''),
        String(g.sales_point_id || ''),
        typeof g.transactions === 'string'
          ? g.transactions
          : JSON.stringify(g.transactions || []),
        typeof g.payments === 'string'
          ? g.payments
          : JSON.stringify(g.payments || []),
        typeof g.totals_by_currency === 'string'
          ? g.totals_by_currency
          : JSON.stringify(g.totals_by_currency || {}),
        Number(g.discount_percentage) || 0,
        String(g.payment_method || 'cash'),
        String(g.buyer_name || ''),
        String(g.buyer_phone || ''),
        String(g.sale_operator || ''),
        parseInt(String(g.status ?? 1), 10) || 1,
        1,
        JSON.stringify(g),
        String(g.createdAt || ''),
        String(g.updatedAt || ''),
      ]
    );
  }
};

/**
 * Loads grouped receipts for the active business & sales point, joined in memory
 * with their individual `business_items_sale` lines (with article names resolved).
 */
export const getGroupedTransactionsFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null
): Promise<GroupedReceiptWithItems[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const spClause = salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const params = salesPointId ? [businessId, salesPointId] : [businessId];

  const [groups, allSales, allPayments] = await Promise.all([
    db.select<TGroupedTransaction[]>(
      `SELECT _id, receipt_number, business_id, sales_point_id, transactions, payments,
              totals_by_currency, discount_percentage, payment_method, buyer_name,
              buyer_phone, sale_operator, status, uploaded, createdAt, updatedAt
       FROM grouped_transactions
       WHERE business_id = $1 ${spClause} AND status != 2
       ORDER BY createdAt DESC
       LIMIT 200`,
      params
    ),
    db.select<TSale[]>(
      `SELECT s._id, s.business_id, s.sales_point_id, s.item_id,
              COALESCE(NULLIF(s.item_name, ''), a.item_name, s.item_id) AS item_name,
              COALESCE(a.item_image, '') AS item_image,
              s.quantity, s.unit_price, s.total_price, s.discount, s.currency,
              s.type_sale, s.sale_operator, s.buyer_name, s.buyer_phone,
              s.payment_method, s.status, s.uploaded, s.createdAt, s.updatedAt
       FROM business_items_sale s
       LEFT JOIN business_articles a ON a._id = s.item_id
       WHERE s.business_id = $1`,
      [businessId]
    ),
    db.select<SalePaymentRow[]>(
      `SELECT * FROM payments WHERE business_id = $1`,
      [businessId]
    ),
  ]);

  const saleMap = new Map<string, TSale>();
  for (const s of allSales) {
    saleMap.set(s._id, { ...s, currency: renderCurrency(s.currency) });
  }

  const paymentsBySaleId = new Map<string, SalePaymentRow[]>();
  for (const p of allPayments) {
    if (!p.sale_id) continue;
    const list = paymentsBySaleId.get(p.sale_id) || [];
    list.push(p);
    paymentsBySaleId.set(p.sale_id, list);
  }

  return groups.map((g) => {
    const txIds = parseTransactionIds(g.transactions);
    const sales = txIds
      .map((id) => saleMap.get(id))
      .filter((s): s is TSale => Boolean(s));

    let totalsMap = parseTotalsByCurrency(g.totals_by_currency);
    if (Object.keys(totalsMap).length === 0 && sales.length > 0) {
      totalsMap = {};
      for (const s of sales) {
        const cur = renderCurrency(s.currency);
        totalsMap[cur] = Number(((totalsMap[cur] || 0) + s.total_price).toFixed(2));
      }
    }

    const paidByCurrency: Record<string, number> = {};
    const remainingByCurrency: Record<string, number> = {};
    let hasAnyPaid = false;
    let hasAnyRemaining = false;

    for (const s of sales) {
      const cur = renderCurrency(s.currency);
      const summary = computeSalePaymentSummary(s, paymentsBySaleId.get(s._id) || []);
      paidByCurrency[cur] = Number(
        ((paidByCurrency[cur] || 0) + summary.paidAmount).toFixed(2)
      );
      remainingByCurrency[cur] = Number(
        ((remainingByCurrency[cur] || 0) + summary.remainingAmount).toFixed(2)
      );
      if (summary.paidAmount > 0.009) hasAnyPaid = true;
      if (summary.remainingAmount > 0.009) hasAnyRemaining = true;
    }

    const paymentStatus: ReceiptPaymentStatus = !hasAnyRemaining
      ? 'paid'
      : hasAnyPaid
        ? 'partial'
        : 'debt';

    return {
      ...g,
      transactionIds: txIds,
      sales,
      totalsMap,
      paymentStatus,
      paidByCurrency,
      remainingByCurrency,
    };
  }).sort(
    (a, b) =>
      (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );
};

/**
 * Cancels/soft-deletes an entire grouped receipt and restores stock for all its active sales.
 */
export const deleteGroupedTransactionOfflineFirst = async (
  receipt: GroupedReceiptWithItems,
  operatorPhone: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const now = new Date().toISOString();

  // 1. Cancel each active sale & restore stock
  for (const sale of receipt.sales) {
    if (sale.status !== 2) {
      await deleteSaleOfflineFirst(sale, operatorPhone);
    }
  }

  // 2. Mark grouped transaction cancelled
  await db.execute(
    `UPDATE grouped_transactions SET status = 2, uploaded = 0, updatedAt = $1 WHERE _id = $2`,
    [now, receipt._id]
  );

  // 3. Enqueue cancellation over Socket.IO
  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'grouped_transaction',
      receipt._id,
      'newGroupedTransactions',
      JSON.stringify({
        phone_number: operatorPhone,
        items: [{ _id: receipt._id, business_id: receipt.business_id, status: 2, updatedAt: now }],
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
