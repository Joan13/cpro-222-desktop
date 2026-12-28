import { getCurrencyCodeFromLabel, renderCurrency } from '../../config/Constants';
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
  discount_start_date?: string;
  discount_end_date?: string;
  expiry_date?: string;
  variants_json?: string;
  raw_json?: string;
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
  isDebt?: boolean;
  /** Optional upfront deposit amount per ISO currency (e.g. { USD: 10, CDF: 5000 }) */
  depositByCurrency?: Record<string, number>;
  globalDiscountPercent: number;
  buyerName?: string;
  buyerPhone?: string;
  currency: string;
}

export interface CheckoutResult {
  saleIds: string[];
  paymentIds: string[];
  groupedTransactionId: string;
  receiptNumber: string;
  totalAmount: number;
  totalsByCurrency: Record<string, number>;
  savedToSqlite: boolean;
}

const PAYMENT_METHOD_CODE: Record<PosPaymentMethod, number> = {
  cash: 1,
  mobile_money: 2,
  card: 3,
  credit: 1,
};

interface RawArticleRow {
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
  discount_start_date: string;
  discount_end_date: string;
  expiry_date: string;
  variants_json: string;
  raw_json: string;
}

interface RawPriceRow {
  _id: string;
  item_id: string;
  cost_price: number;
  selling_price: number;
  wholesale_price: number;
  currency: string | number;
  updatedAt: string;
}

/**
 * Loads all active articles from `business_articles` and joins them in memory
 * with `item_prices` (matching Yambi Mobile's `ItemPrices` key `"G" + item._id`
 * as well as `item_id == item._id`).
 */
export const getPosArticlesFromSqlite = async (
  businessId: string | null,
  fallbackCurrency = 'USD'
): Promise<PosArticleWithPrice[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  const normalizedFallbackCurrency = renderCurrency(fallbackCurrency);

  const articles = await db.select<RawArticleRow[]>(
    `SELECT
      _id,
      business_id,
      COALESCE(sales_point_id, '') AS sales_point_id,
      item_name,
      COALESCE(item_description, '') AS item_description,
      COALESCE(item_category, '') AS item_category,
      COALESCE(item_barcode, '') AS item_barcode,
      COALESCE(item_image, '') AS item_image,
      COALESCE(items_number_stock, 0) AS items_number_stock,
      COALESCE(items_number_warehouse, 0) AS items_number_warehouse,
      COALESCE(alert_low_stock, 5) AS alert_low_stock,
      COALESCE(discount_percentage, 0) AS discount_percentage,
      COALESCE(discount_start_date, '') AS discount_start_date,
      COALESCE(discount_end_date, '') AS discount_end_date,
      COALESCE(expiry_date, '') AS expiry_date,
      COALESCE(variants_json, '{}') AS variants_json,
      COALESCE(raw_json, '{}') AS raw_json
     FROM business_articles
     WHERE business_id = $1 AND active = 1
     ORDER BY item_name ASC`,
    [businessId]
  );

  let prices: RawPriceRow[] = [];
  try {
    prices = await db.select<RawPriceRow[]>(
      `SELECT _id, item_id, cost_price, selling_price, wholesale_price, currency, updatedAt
       FROM item_prices`
    );
  } catch (err) {
    console.warn('[posRepo] Failed reading item_prices:', err);
  }

  const priceById = new Map<string, RawPriceRow>();
  const priceByItemId = new Map<string, RawPriceRow>();

  for (const p of prices) {
    if (p._id) priceById.set(String(p._id).trim(), p);
    if (p.item_id) priceByItemId.set(String(p.item_id).trim(), p);
  }

  return articles.map((a) => {
    const id = String(a._id).trim();
    const matchedPrice =
      priceById.get(`G${id}`) ||
      priceByItemId.get(id) ||
      priceById.get(id) ||
      null;

    const sellingPrice = Number(matchedPrice?.selling_price) || 0;
    const wholesalePrice =
      Number(matchedPrice?.wholesale_price) || sellingPrice;
    const costPrice = Number(matchedPrice?.cost_price) || 0;

    const rawCur = matchedPrice?.currency;
    const rawCurStr =
      rawCur !== null && rawCur !== undefined ? String(rawCur).trim() : '';
    const currency =
      rawCurStr && rawCurStr !== '0'
        ? renderCurrency(rawCurStr)
        : normalizedFallbackCurrency;

    return {
      ...a,
      selling_price: sellingPrice,
      wholesale_price: wholesalePrice,
      cost_price: costPrice,
      currency,
    };
  });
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
  const totalsByCurrency: Record<string, number> = {};
  const isDebtSale = Boolean(input.isDebt || input.paymentMethod === 'credit');
  const remainingDepositByCurrency: Record<string, number> = {};
  if (isDebtSale && input.depositByCurrency) {
    for (const [cur, amt] of Object.entries(input.depositByCurrency)) {
      const n = Number(amt) || 0;
      if (n > 0) remainingDepositByCurrency[renderCurrency(cur)] = n;
    }
  }

  const db = await getDb();
  const salesPayloadItems: Record<string, unknown>[] = [];
  const paymentsPayloadItems: Record<string, unknown>[] = [];

  // Ensure sales_point_id is always resolved (required by backend Socket.mjs to broadcast salesChanged)
  let resolvedSalesPointId = (input.salesPointId || '').trim();
  let resolvedCountry = '';
  if (db) {
    if (!resolvedSalesPointId) {
      const spRows = await db.select<Array<{ _id: string }>>(
        `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
        [input.businessId]
      );
      resolvedSalesPointId = spRows[0]?._id || '';
    }
    const bizRows = await db.select<Array<{ business_country: string }>>(
      `SELECT business_country FROM businesses WHERE _id = $1 LIMIT 1`,
      [input.businessId]
    );
    resolvedCountry = bizRows[0]?.business_country || '';
  }

  for (const item of input.items) {
    const saleId = generateObjectId();
    const paymentId = generateObjectId();
    const movementId = generateObjectId();

    const lineCurrency = renderCurrency(item.currency || input.currency);
    const lineGross = item.unit_price * item.quantity;
    const lineAfterItemDiscount =
      lineGross * (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);
    const lineNet = Number((lineAfterItemDiscount * discountFactor).toFixed(2));
    const lineDiscountValue = Number((lineGross - lineNet).toFixed(2));
    grandTotal = Number((grandTotal + lineNet).toFixed(2));
    totalsByCurrency[lineCurrency] = Number(
      ((totalsByCurrency[lineCurrency] || 0) + lineNet).toFixed(2)
    );

    // Matches Yambi Mobile convention: type_sale 0 = Paid, 1 = Debt / Credit
    const typeSale = isDebtSale ? 1 : 0;
    const paymentMethodCode = PAYMENT_METHOD_CODE[input.paymentMethod] ?? 1;

    // Allocate upfront deposit (if any) across items of the same currency
    let paymentAmount = lineNet;
    let paymentStatus = 2; // 2 = Success (Paid)
    let agentPaid = input.operatorPhone || input.operatorId;

    if (isDebtSale) {
      const availableDeposit = remainingDepositByCurrency[lineCurrency] || 0;
      if (availableDeposit > 0) {
        const allocated = Number(Math.min(lineNet, availableDeposit).toFixed(2));
        remainingDepositByCurrency[lineCurrency] = Number(
          Math.max(0, availableDeposit - allocated).toFixed(2)
        );
        paymentAmount = allocated;
        paymentStatus = 2; // Partial (or full line) upfront payment succeeded
      } else {
        paymentAmount = lineNet;
        paymentStatus = 1; // 1 = Pending (Unpaid debt)
        agentPaid = '';
      }
    }

    saleIds.push(saleId);
    paymentIds.push(paymentId);

    const lineCurrencyCode = getCurrencyCodeFromLabel(item.currency || input.currency);
    const mobileSalePayload = {
      _id: saleId,
      item_id: item.item_id,
      business_id: input.businessId,
      sales_point_id: resolvedSalesPointId,
      number: Number(item.quantity) || 1,
      sale_operator: input.operatorPhone || input.operatorId,
      cost_price: String(item.cost_price || 0),
      selling_price: String(item.unit_price || 0),
      delivery_price: '',
      delivery_address: '',
      delivery_time: '',
      delivery_status: 0,
      discount_price: lineDiscountValue > 0 ? String(lineDiscountValue) : '',
      type_sale: typeSale,
      buyer_name: input.buyerName?.trim() || '',
      buyer_phone: input.buyerPhone?.trim() || '',
      currency: lineCurrencyCode,
      description: '',
      agent_paid: agentPaid,
      country: resolvedCountry,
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
      sales_point_id: resolvedSalesPointId,
      amount: String(paymentAmount),
      currency: lineCurrencyCode,
      payment_method: paymentMethodCode,
      payment_status: paymentStatus,
      payment_details: JSON.stringify({
        method: input.paymentMethod,
        is_debt: isDebtSale,
        buyer_name: input.buyerName?.trim() || '',
        buyer_phone: input.buyerPhone?.trim() || '',
      }),
      agent_paid: agentPaid,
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
          resolvedSalesPointId,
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
          resolvedSalesPointId,
          saleId,
          '',
          paymentAmount,
          item.currency || input.currency,
          input.paymentMethod,
          paymentStatus,
          agentPaid,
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

  // 4. Always create a GroupedTransaction (multi-article receipt) for this POS checkout
  const groupedTransactionId = generateObjectId();
  const datePart = now.slice(0, 10).replace(/-/g, '');
  const shortSuffix = groupedTransactionId.slice(-4).toUpperCase();
  const receiptNumber = `REC-${datePart}-${shortSuffix}`;

  const groupedPayload = {
    _id: groupedTransactionId,
    receipt_number: receiptNumber,
    business_id: input.businessId,
    sales_point_id: resolvedSalesPointId,
    transactions: JSON.stringify(saleIds),
    payments: JSON.stringify(paymentIds),
    totals_by_currency: JSON.stringify(totalsByCurrency),
    discount_percentage: input.globalDiscountPercent || 0,
    payment_method: input.paymentMethod,
    buyer_name: input.buyerName?.trim() || '',
    buyer_phone: input.buyerPhone?.trim() || '',
    sale_operator: input.operatorPhone || input.operatorId,
    status: 1,
    createdAt: now,
    updatedAt: now,
  };

  if (db && salesPayloadItems.length > 0) {
    await db.execute(
      `INSERT INTO grouped_transactions (
        _id, receipt_number, business_id, sales_point_id, transactions, payments,
        totals_by_currency, discount_percentage, payment_method, buyer_name,
        buyer_phone, sale_operator, status, uploaded, raw_json, createdAt, updatedAt
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        groupedPayload._id,
        groupedPayload.receipt_number,
        groupedPayload.business_id,
        groupedPayload.sales_point_id,
        groupedPayload.transactions,
        groupedPayload.payments,
        groupedPayload.totals_by_currency,
        groupedPayload.discount_percentage,
        groupedPayload.payment_method,
        groupedPayload.buyer_name,
        groupedPayload.buyer_phone,
        groupedPayload.sale_operator,
        1,
        0,
        JSON.stringify(groupedPayload),
        now,
        now,
      ]
    );

    // 5. Enqueue Socket.IO sync events in persistent sync_outbox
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

    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'grouped_transaction',
        groupedTransactionId,
        'newGroupedTransactions',
        JSON.stringify({
          phone_number: input.operatorPhone || input.operatorId,
          items: [groupedPayload],
        }),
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
    groupedTransactionId,
    receiptNumber,
    totalAmount: grandTotal,
    totalsByCurrency,
    savedToSqlite: Boolean(db),
  };
};

export interface PosReservationInput {
  businessId: string;
  salesPointId?: string | null;
  operatorPhone: string;
  operatorId: string;
  items: TCartItem[];
  paymentMethod: 'cash' | 'mobile_money' | 'card';
  depositByCurrency?: Record<string, number>;
  buyerName?: string;
  buyerPhone?: string;
  dueDate?: string;
  currency: string;
}

export interface PosReservationResult {
  reservationIds: string[];
  paymentIds: string[];
  receiptNumber: string;
  totalsByCurrency: Record<string, number>;
}

/**
 * Records a POS cart as Reservations offline-first (`reservations` + optional deposit `payments`)
 * and enqueues `newReservations` (+ `newPayments`) in `sync_outbox`.
 */
export const recordPosReservationOffline = async (
  input: PosReservationInput
): Promise<PosReservationResult> => {
  const now = new Date().toISOString();
  const db = await getDb();

  let resolvedSalesPointId = (input.salesPointId || '').trim();
  if (db && !resolvedSalesPointId) {
    const spRows = await db.select<Array<{ _id: string }>>(
      `SELECT _id FROM sells_points WHERE business_id = $1 AND active != 2 LIMIT 1`,
      [input.businessId]
    );
    resolvedSalesPointId = spRows[0]?._id || '';
  }

  const remainingDepositByCurrency: Record<string, number> = {};
  if (input.depositByCurrency) {
    for (const [cur, amt] of Object.entries(input.depositByCurrency)) {
      const n = Number(amt) || 0;
      if (n > 0) remainingDepositByCurrency[renderCurrency(cur)] = n;
    }
  }

  const reservationIds: string[] = [];
  const paymentIds: string[] = [];
  const totalsByCurrency: Record<string, number> = {};
  const reservationPayloads: Record<string, unknown>[] = [];
  const paymentPayloads: Record<string, unknown>[] = [];
  const methodCode = PAYMENT_METHOD_CODE[input.paymentMethod] ?? 1;

  for (const item of input.items) {
    const resId = generateObjectId();
    const lineCurrency = renderCurrency(item.currency || input.currency);
    const lineCurrencyCode = getCurrencyCodeFromLabel(lineCurrency);
    const lineGross = item.unit_price * item.quantity;
    const lineNet = Number(
      (
        lineGross *
        (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100)
      ).toFixed(2)
    );

    totalsByCurrency[lineCurrency] = Number(
      ((totalsByCurrency[lineCurrency] || 0) + lineNet).toFixed(2)
    );

    const availableDep = remainingDepositByCurrency[lineCurrency] || 0;
    const depositAmount = Number(Math.min(lineNet, availableDep).toFixed(2));
    remainingDepositByCurrency[lineCurrency] = Number(
      Math.max(0, availableDep - depositAmount).toFixed(2)
    );
    const remainingAmount = Number(Math.max(0, lineNet - depositAmount).toFixed(2));
    const status = remainingAmount <= 0.009 ? 3 : depositAmount > 0 ? 2 : 1;

    reservationIds.push(resId);

    // Exact backend Socket.mjs (`newReservations`) & Mobile Realm (`Reservations`) contract
    const resPayload = {
      _id: resId,
      business_id: input.businessId,
      sales_point_id: resolvedSalesPointId,
      item_id: item.item_id,
      customer_id: '',
      customer_name: input.buyerName?.trim() || '',
      customer_phone: input.buyerPhone?.trim() || '',
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      total_amount: String(lineNet),
      deposit_amount: String(depositAmount),
      remaining_amount: String(remainingAmount),
      currency: lineCurrencyCode,
      status,
      sale_id: '',
      due_date: input.dueDate || '',
      operator_id: input.operatorPhone || input.operatorId,
      createdAt: now,
      updatedAt: now,
    };
    reservationPayloads.push(resPayload);

    if (db) {
      await db.execute(
        `INSERT INTO reservations (
          _id, business_id, sales_point_id, item_id, quantity, total_amount,
          deposit_amount, remaining_amount, currency, buyer_name, buyer_phone,
          status, due_date, operator_id, uploaded, raw_json, createdAt, updatedAt
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [
          resId,
          input.businessId,
          resolvedSalesPointId,
          item.item_id,
          resPayload.quantity,
          lineNet,
          depositAmount,
          remainingAmount,
          lineCurrency,
          resPayload.customer_name,
          resPayload.customer_phone,
          status,
          resPayload.due_date,
          resPayload.operator_id,
          0,
          JSON.stringify(resPayload),
          now,
          now,
        ]
      );

      if (depositAmount > 0) {
        const paymentId = generateObjectId();
        paymentIds.push(paymentId);
        const pmtPayload = {
          _id: paymentId,
          sale_id: '',
          reservation_id: resId,
          item_id: item.item_id,
          business_id: input.businessId,
          sales_point_id: resolvedSalesPointId,
          amount: String(depositAmount),
          currency: lineCurrencyCode,
          payment_method: methodCode,
          payment_status: 2,
          payment_details: '{}',
          agent_paid: input.operatorPhone || input.operatorId,
          createdAt: now,
          updatedAt: now,
        };
        paymentPayloads.push(pmtPayload);

        await db.execute(
          `INSERT INTO payments (
            _id, business_id, sales_point_id, sale_id, reservation_id, amount,
            currency, payment_method, payment_status, operator_id, notes,
            uploaded, raw_json, createdAt, updatedAt
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            paymentId,
            input.businessId,
            resolvedSalesPointId,
            '',
            resId,
            depositAmount,
            lineCurrency,
            input.paymentMethod,
            2,
            input.operatorPhone || input.operatorId,
            '{}',
            0,
            JSON.stringify(pmtPayload),
            now,
            now,
          ]
        );
      }
    }
  }

  if (db && reservationPayloads.length > 0) {
    await db.execute(
      `INSERT INTO sync_outbox (
        entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        'reservation',
        reservationIds.join(','),
        'newReservations',
        JSON.stringify({
          phone_number: input.operatorPhone || input.operatorId,
          items: reservationPayloads,
        }),
        0,
        'pending',
        now,
        now,
      ]
    );

    if (paymentPayloads.length > 0) {
      await db.execute(
        `INSERT INTO sync_outbox (
          entity_type, entity_id, event_name, payload_json, attempts, status, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          'payment',
          paymentIds.join(','),
          'newPayments',
          JSON.stringify({
            phone_number: input.operatorPhone || input.operatorId,
            items: paymentPayloads,
          }),
          0,
          'pending',
          now,
          now,
        ]
      );
    }
  }

  const datePart = now.slice(0, 10).replace(/-/g, '');
  const shortSuffix = (reservationIds[0] || generateObjectId()).slice(-4).toUpperCase();
  return {
    reservationIds,
    paymentIds,
    receiptNumber: `RES-${datePart}-${shortSuffix}`,
    totalsByCurrency,
  };
};
