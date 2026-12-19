import { getCurrencyCodeFromLabel } from '../../config/Constants';
import { getDb } from '../client';
import { generateObjectId } from '../objectId';
import { flushSyncOutbox, refreshPendingOutboxBadge } from '../../services/syncEngine';
import type { TSale } from '../../types/types';

export interface SalePaymentRow {
  _id: string;
  business_id: string;
  sales_point_id: string;
  sale_id: string;
  reservation_id: string;
  amount: number;
  currency: string;
  payment_method: string;
  payment_status: number; // 1 = Pending, 2 = Success, 3 = Failed, 4 = Cancelled
  operator_id: string;
  notes: string;
  uploaded: number;
  raw_json?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalePaymentSummary {
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  isPaid: boolean;
  isPartial: boolean;
  isDebt: boolean;
}

export const PAYMENT_METHOD_NAME_TO_CODE: Record<string, number> = {
  cash: 1,
  mobile_money: 2,
  card: 3,
  '1': 1,
  '2': 2,
  '3': 3,
};

export const PAYMENT_METHOD_CODE_TO_NAME: Record<number, 'cash' | 'mobile_money' | 'card'> = {
  1: 'cash',
  2: 'mobile_money',
  3: 'card',
};

export const normalizePaymentMethodCode = (method: string | number | undefined): number => {
  if (typeof method === 'number' && method >= 1 && method <= 3) return method;
  const key = String(method || 'cash').trim().toLowerCase();
  return PAYMENT_METHOD_NAME_TO_CODE[key] ?? 1;
};

/**
 * Port of Yambi Mobile's `getSalePaymentDetails`:
 * Computes paid/remaining balances for a sale using its `payments` records
 * (payment_status === 2 = Success, 1 = Pending, 4 = Cancelled), with safe
 * legacy fallback for sales without payment rows.
 */
export const computeSalePaymentSummary = (
  sale: Pick<TSale, 'total_price' | 'type_sale' | 'payment_method'>,
  payments: SalePaymentRow[]
): SalePaymentSummary => {
  const totalAmount = Number((Number(sale.total_price) || 0).toFixed(2));

  if (payments.length > 0) {
    const confirmedPaid = payments
      .filter((p) => Number(p.payment_status) === 2)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    // Backward-compatibility: earlier desktop cash sales stored payment_status = 1
    // with type_sale = 0 and payment_method != 'credit'.
    const isLegacyDesktopPaid =
      confirmedPaid === 0 &&
      Number(sale.type_sale) === 0 &&
      String(sale.payment_method || '').toLowerCase() !== 'credit' &&
      payments.every((p) => Number(p.payment_status) === 1);

    const paidAmount = Number(
      (isLegacyDesktopPaid ? totalAmount : confirmedPaid).toFixed(2)
    );
    const remainingAmount = Math.max(
      0,
      Number((totalAmount - paidAmount).toFixed(2))
    );
    const isPaid = remainingAmount <= 0.009;
    return {
      totalAmount,
      paidAmount,
      remainingAmount,
      isPaid,
      isPartial: !isPaid && paidAmount > 0,
      isDebt: !isPaid,
    };
  }

  // Legacy fallback: type_sale === 0 means Paid immediately, 1 means Debt
  const isPaid =
    Number(sale.type_sale) === 0 &&
    String(sale.payment_method || '').toLowerCase() !== 'credit';

  return {
    totalAmount,
    paidAmount: isPaid ? totalAmount : 0,
    remainingAmount: isPaid ? 0 : totalAmount,
    isPaid,
    isPartial: false,
    isDebt: !isPaid,
  };
};

export const getPaymentsForSaleFromSqlite = async (
  saleId: string
): Promise<SalePaymentRow[]> => {
  const db = await getDb();
  if (!db || !saleId) return [];

  return db.select<SalePaymentRow[]>(
    `SELECT * FROM payments
     WHERE sale_id = $1
     ORDER BY createdAt ASC`,
    [saleId]
  );
};

export const getPaymentsForReservationFromSqlite = async (
  reservationId: string
): Promise<SalePaymentRow[]> => {
  const db = await getDb();
  if (!db || !reservationId) return [];

  return db.select<SalePaymentRow[]>(
    `SELECT * FROM payments
     WHERE reservation_id = $1
     ORDER BY createdAt ASC`,
    [reservationId]
  );
};

export const getPaymentsBySaleIdsFromSqlite = async (
  saleIds: string[]
): Promise<Map<string, SalePaymentRow[]>> => {
  const map = new Map<string, SalePaymentRow[]>();
  const db = await getDb();
  if (!db || saleIds.length === 0) return map;

  const placeholders = saleIds.map((_, i) => `$${i + 1}`).join(',');
  const rows = await db.select<SalePaymentRow[]>(
    `SELECT * FROM payments
     WHERE sale_id IN (${placeholders})
     ORDER BY createdAt ASC`,
    saleIds
  );

  for (const row of rows) {
    const existing = map.get(row.sale_id) || [];
    existing.push(row);
    map.set(row.sale_id, existing);
  }
  return map;
};

export interface AddSalePaymentInput {
  sale: TSale;
  amount: number;
  paymentMethod: 'cash' | 'mobile_money' | 'card';
  operatorPhone: string;
}

/**
 * Records an installment / full settlement payment for an existing sale offline-first,
 * matching Yambi Mobile's `EditSalePayments.tsx` (`payment_status = 2`).
 */
export const addSalePaymentOfflineFirst = async (
  input: AddSalePaymentInput
): Promise<SalePaymentRow | null> => {
  const db = await getDb();
  if (!db) return null;

  const now = new Date().toISOString();
  const paymentId = generateObjectId();
  const methodCode = normalizePaymentMethodCode(input.paymentMethod);
  const amountNum = Number((Number(input.amount) || 0).toFixed(2));
  if (amountNum <= 0) return null;

  let resolvedSalesPointId = (input.sale.sales_point_id || '').trim();
  if (!resolvedSalesPointId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [input.sale.business_id]
    );
    resolvedSalesPointId = spRows[0]?._id || '';
  }

  const currencyCode = getCurrencyCodeFromLabel(input.sale.currency);

  const mobilePayload = {
    _id: paymentId,
    sale_id: input.sale._id,
    reservation_id: '',
    item_id: input.sale.item_id,
    business_id: input.sale.business_id,
    sales_point_id: resolvedSalesPointId,
    amount: String(amountNum),
    currency: currencyCode,
    payment_method: methodCode,
    payment_status: 2, // Success
    payment_details: '{}',
    agent_paid: input.operatorPhone || '',
    uploaded: 0,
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
      input.sale.business_id,
      input.sale.sales_point_id || '',
      input.sale._id,
      '',
      amountNum,
      input.sale.currency,
      input.paymentMethod,
      2,
      input.operatorPhone || '',
      '{}',
      0,
      JSON.stringify(mobilePayload),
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
      JSON.stringify({
        phone_number: input.operatorPhone || '',
        items: [mobilePayload],
      }),
      0,
      'pending',
      now,
      now,
    ]
  );

  // If total confirmed payments now cover the full sale amount, clear the debt flag (`type_sale = 0`)
  const updatedPayments = await getPaymentsForSaleFromSqlite(input.sale._id);
  const updatedSummary = computeSalePaymentSummary(input.sale, updatedPayments);
  if (updatedSummary.isPaid) {
    await db.execute(
      `UPDATE business_items_sale
       SET type_sale = 0, updatedAt = $1
       WHERE _id = $2`,
      [now, input.sale._id]
    );
  }

  await refreshPendingOutboxBadge();
  void flushSyncOutbox();

  return {
    _id: paymentId,
    business_id: input.sale.business_id,
    sales_point_id: input.sale.sales_point_id || '',
    sale_id: input.sale._id,
    reservation_id: '',
    amount: amountNum,
    currency: input.sale.currency,
    payment_method: input.paymentMethod,
    payment_status: 2,
    operator_id: input.operatorPhone || '',
    notes: '{}',
    uploaded: 0,
    raw_json: JSON.stringify(mobilePayload),
    createdAt: now,
    updatedAt: now,
  };
};

/**
 * Cancels a recorded payment (`payment_status = 4`) offline-first and syncs via `newPayments`.
 */
export const cancelSalePaymentOfflineFirst = async (
  payment: SalePaymentRow,
  operatorPhone: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const now = new Date().toISOString();
  let parsedRaw: Record<string, unknown> = {};
  try {
    parsedRaw = JSON.parse(payment.raw_json || '{}') || {};
  } catch {
    parsedRaw = {};
  }

  const updatedPayload = {
    ...parsedRaw,
    _id: payment._id,
    sale_id: payment.sale_id,
    business_id: payment.business_id,
    sales_point_id: payment.sales_point_id || '',
    amount: String(payment.amount),
    currency: getCurrencyCodeFromLabel(payment.currency),
    payment_method: normalizePaymentMethodCode(payment.payment_method),
    payment_status: 4, // Cancelled
    agent_paid: payment.operator_id || operatorPhone || '',
    updatedAt: now,
  };

  await db.execute(
    `UPDATE payments
     SET payment_status = 4, uploaded = 0, raw_json = $1, updatedAt = $2
     WHERE _id = $3`,
    [JSON.stringify(updatedPayload), now, payment._id]
  );

  await db.execute(
    `INSERT INTO sync_outbox (
      entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      'payment',
      payment._id,
      'newPayments',
      JSON.stringify({
        phone_number: operatorPhone || '',
        items: [updatedPayload],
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
