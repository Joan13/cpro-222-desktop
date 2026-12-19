import { renderCurrency } from '../../config/Constants';
import { getDb } from '../client';
import {
  computeSalePaymentSummary,
  type SalePaymentRow,
} from './paymentsRepo';
import type { TBusiness, TItem, TSale, TSellsPoint } from '../../types/types';

export type DashboardPeriod = 'today' | '7d' | '30d' | 'all';

export interface CurrencyDashboardStat {
  currency: string;
  revenue: number;
  cost: number;
  profit: number;
  profitPct: number;
  expenses: number;
  outstandingDebts: number;
  salesCount: number;
  itemsSold: number;
}

export interface DailyCurrencyPoint {
  date: string;
  revenue: number;
  profit: number;
  expenses: number;
  salesCount: number;
}

export interface DashboardSummary {
  periodSalesCount: number;
  totalArticles: number;
  lowStockCount: number;
  pendingReservationsCount: number;
  currency: string;
  availableCurrencies: string[];
  currencyStats: CurrencyDashboardStat[];
  dailySeriesByCurrency: Record<string, DailyCurrencyPoint[]>;
  recentSales: TSale[];
  lowStockItems: TItem[];
}

export const EMPTY_DASHBOARD_SUMMARY: DashboardSummary = {
  periodSalesCount: 0,
  totalArticles: 0,
  lowStockCount: 0,
  pendingReservationsCount: 0,
  currency: 'USD',
  availableCurrencies: [],
  currencyStats: [],
  dailySeriesByCurrency: {},
  recentSales: [],
  lowStockItems: [],
};

const getStartIsoForPeriod = (period: DashboardPeriod): string | null => {
  const now = new Date();
  if (period === 'all') return null;
  if (period === 'today') {
    return `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
  }
  const days = period === '7d' ? 7 : 30;
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return `${start.toISOString().slice(0, 10)}T00:00:00.000Z`;
};

export const getBusinessesFromSqlite = async (): Promise<TBusiness[]> => {
  const db = await getDb();
  if (!db) return [];

  return db.select<TBusiness[]>(
    `SELECT _id, business_name, business_description, business_logo, business_phone,
            business_email, business_address, business_country, business_currency,
            business_type, business_owner, tax_rate, active, createdAt, updatedAt
     FROM businesses
     WHERE active != 2
     ORDER BY business_name ASC`
  );
};

export const getSellsPointsFromSqlite = async (
  businessId: string
): Promise<TSellsPoint[]> => {
  const db = await getDb();
  if (!db || !businessId) return [];

  return db.select<TSellsPoint[]>(
    `SELECT _id, business_id, sells_point_name, sells_point_address, sells_point_phone,
            tax_rate, active, createdAt, updatedAt
     FROM sells_points
     WHERE business_id = $1 AND active != 2
     ORDER BY sells_point_name ASC`,
    [businessId]
  );
};

interface PeriodSaleRow {
  _id: string;
  item_id: string;
  quantity: number;
  total_price: number;
  currency: string;
  type_sale: number;
  payment_method: string;
  raw_json?: string;
  createdAt: string;
}

interface RawPriceCostRow {
  _id: string;
  item_id: string;
  cost_price: number;
}

interface PeriodExpenseRow {
  amount: number;
  currency: string;
  createdAt: string;
}

export const getDashboardSummaryFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null,
  fallbackCurrency = 'USD',
  period: DashboardPeriod = 'today',
  dateRange?: { from: string; to: string }
): Promise<DashboardSummary> => {
  const normalizedCurrency = renderCurrency(fallbackCurrency);
  const db = await getDb();
  if (!db || !businessId) {
    return { ...EMPTY_DASHBOARD_SUMMARY, currency: normalizedCurrency };
  }

  const spFilter = salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const spSalesJoinFilter = salesPointId
    ? " AND (s.sales_point_id = $2 OR s.sales_point_id = '' OR s.sales_point_id IS NULL)"
    : '';
  const baseParams = salesPointId ? [businessId, salesPointId] : [businessId];

  const hasCustomRange = Boolean(dateRange?.from || dateRange?.to);
  let dateClause = '';
  let joinDateClause = '';
  let periodParams: (string | number)[] = baseParams;

  if (hasCustomRange) {
    const startDay = (dateRange?.from || dateRange?.to || '').slice(0, 10);
    const endDay = (dateRange?.to || dateRange?.from || '').slice(0, 10);
    const p1 = baseParams.length + 1;
    const p2 = baseParams.length + 2;
    dateClause = ` AND substr(createdAt, 1, 10) >= $${p1} AND substr(createdAt, 1, 10) <= $${p2}`;
    joinDateClause = ` AND substr(s.createdAt, 1, 10) >= $${p1} AND substr(s.createdAt, 1, 10) <= $${p2}`;
    periodParams = [...baseParams, startDay, endDay];
  } else {
    const startIso = getStartIsoForPeriod(period);
    if (startIso) {
      const p1 = baseParams.length + 1;
      dateClause = ` AND createdAt >= $${p1}`;
      periodParams = [...baseParams, startIso];
    }
  }

  const [
    periodSales,
    periodExpenses,
    allPayments,
    priceRows,
    articleRows,
    lowStockCountRows,
    resRows,
    recentSales,
    lowStockItems,
  ] = await Promise.all([
    db.select<PeriodSaleRow[]>(
      `SELECT _id, item_id, quantity, total_price, currency, type_sale, payment_method, raw_json, createdAt
       FROM business_items_sale
       WHERE business_id = $1 ${spFilter} AND status != 2 ${dateClause}`,
      periodParams
    ),
    db.select<Array<PeriodExpenseRow & { raw_json?: string }>>(
      `SELECT amount, currency, raw_json, createdAt
       FROM expenses
       WHERE business_id = $1 ${spFilter} ${dateClause}
         AND COALESCE(raw_json, '') NOT LIKE '%"expense_active":2%'`,
      periodParams
    ),
    db.select<SalePaymentRow[]>(
      `SELECT * FROM payments WHERE business_id = $1`,
      [businessId]
    ),
    db.select<RawPriceCostRow[]>(
      `SELECT _id, item_id, cost_price FROM item_prices WHERE business_id = $1`,
      [businessId]
    ),
    db.select<Array<{ count: number }>>(
      `SELECT COUNT(*) AS count FROM business_articles WHERE business_id = $1 AND active = 1`,
      [businessId]
    ),
    db.select<Array<{ count: number }>>(
      `SELECT COUNT(*) AS count
       FROM business_articles
       WHERE business_id = $1 AND active = 1 AND items_number_stock <= alert_low_stock`,
      [businessId]
    ),
    db.select<Array<{ count: number }>>(
      `SELECT COUNT(*) AS count
       FROM reservations
       WHERE business_id = $1 ${spFilter} AND status IN (1, 2)`,
      baseParams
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
       WHERE s.business_id = $1 ${spSalesJoinFilter} AND s.status != 2 ${joinDateClause}
       ORDER BY s.createdAt DESC
       LIMIT 40`,
      hasCustomRange ? periodParams : baseParams
    ),
    db.select<TItem[]>(
      `SELECT _id, business_id, sales_point_id, item_name, item_category, item_image,
              items_number_stock, items_number_warehouse, alert_low_stock, active
       FROM business_articles
       WHERE business_id = $1 AND active = 1 AND items_number_stock <= alert_low_stock
       ORDER BY items_number_stock ASC
       LIMIT 6`,
      [businessId]
    ),
  ]);

  // Index payments by sale_id & cost_price by item_id
  const paymentsBySale = new Map<string, SalePaymentRow[]>();
  for (const p of allPayments) {
    if (!p.sale_id) continue;
    const arr = paymentsBySale.get(p.sale_id) || [];
    arr.push(p);
    paymentsBySale.set(p.sale_id, arr);
  }

  const costByItemId = new Map<string, number>();
  for (const pr of priceRows) {
    if (pr.item_id) costByItemId.set(pr.item_id, Number(pr.cost_price) || 0);
    if (pr._id && pr._id.startsWith('G')) {
      costByItemId.set(pr._id.slice(1), Number(pr.cost_price) || 0);
    }
  }

  // Strictly aggregate per currency — never mix currencies
  const statsMap = new Map<string, CurrencyDashboardStat>();
  const dailyMap = new Map<string, Map<string, DailyCurrencyPoint>>();

  const ensureBucket = (rawCur: string | undefined): CurrencyDashboardStat => {
    const cur = renderCurrency(rawCur || normalizedCurrency);
    let bucket = statsMap.get(cur);
    if (!bucket) {
      bucket = {
        currency: cur,
        revenue: 0,
        cost: 0,
        profit: 0,
        profitPct: 0,
        expenses: 0,
        outstandingDebts: 0,
        salesCount: 0,
        itemsSold: 0,
      };
      statsMap.set(cur, bucket);
    }
    return bucket;
  };

  const ensureDayPoint = (cur: string, isoDate: string): DailyCurrencyPoint => {
    const dayKey = (isoDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
    let curDays = dailyMap.get(cur);
    if (!curDays) {
      curDays = new Map<string, DailyCurrencyPoint>();
      dailyMap.set(cur, curDays);
    }
    let pt = curDays.get(dayKey);
    if (!pt) {
      pt = { date: dayKey, revenue: 0, profit: 0, expenses: 0, salesCount: 0 };
      curDays.set(dayKey, pt);
    }
    return pt;
  };

  for (const s of periodSales) {
    const bucket = ensureBucket(s.currency);
    const qty = Number(s.quantity) || 0;
    const total = Number(s.total_price) || 0;

    let unitCost = 0;
    if (s.raw_json) {
      try {
        const parsed = JSON.parse(s.raw_json) as { cost_price?: number | string };
        unitCost = Number(parsed?.cost_price) || 0;
      } catch {
        // Ignore
      }
    }
    if (unitCost <= 0) {
      unitCost = costByItemId.get(s.item_id) || 0;
    }

    const paySummary = computeSalePaymentSummary(
      s,
      paymentsBySale.get(s._id) || []
    );

    const lineCost = unitCost * qty;
    bucket.revenue = Number((bucket.revenue + total).toFixed(2));
    bucket.cost = Number((bucket.cost + lineCost).toFixed(2));
    bucket.outstandingDebts = Number(
      (bucket.outstandingDebts + paySummary.remainingAmount).toFixed(2)
    );
    bucket.salesCount += 1;
    bucket.itemsSold += qty;

    const pt = ensureDayPoint(bucket.currency, s.createdAt);
    pt.revenue = Number((pt.revenue + total).toFixed(2));
    pt.profit = Number((pt.profit + (total - lineCost)).toFixed(2));
    pt.salesCount += 1;
  }

  for (const exp of periodExpenses) {
    let qty = 1;
    let isDeleted = false;
    if (exp.raw_json) {
      try {
        const parsed = JSON.parse(exp.raw_json) as {
          quantity?: number | string;
          expense_active?: number | string;
        };
        if (Number(parsed?.expense_active) === 2) isDeleted = true;
        qty = Math.max(1, Number(parsed?.quantity) || 1);
      } catch {
        // Ignore
      }
    }
    if (isDeleted) continue;
    const bucket = ensureBucket(exp.currency);
    const amt = (Number(exp.amount) || 0) * qty;
    bucket.expenses = Number((bucket.expenses + amt).toFixed(2));
    const pt = ensureDayPoint(bucket.currency, exp.createdAt);
    pt.expenses = Number((pt.expenses + amt).toFixed(2));
  }

  const dailySeriesByCurrency: Record<string, DailyCurrencyPoint[]> = {};
  for (const [cur, dayMap] of dailyMap.entries()) {
    dailySeriesByCurrency[cur] = Array.from(dayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }

  const currencyStats = Array.from(statsMap.values())
    .map((b) => {
      const profit = Number((b.revenue - b.cost).toFixed(2));
      const profitPct =
        b.revenue > 0 ? Number(((profit / b.revenue) * 100).toFixed(1)) : 0;
      return { ...b, profit, profitPct };
    })
    .sort((a, b) => b.salesCount - a.salesCount || b.revenue - a.revenue);

  const normalizedRecent = recentSales.map((s) => ({
    ...s,
    currency: renderCurrency(s.currency || normalizedCurrency),
  }));

  const currencySet = new Set<string>();
  for (const c of currencyStats) currencySet.add(c.currency);
  for (const s of normalizedRecent) currencySet.add(s.currency);
  if (currencySet.size === 0) currencySet.add(normalizedCurrency);

  return {
    periodSalesCount: periodSales.length,
    totalArticles: Number(articleRows[0]?.count || 0),
    lowStockCount: Number(lowStockCountRows[0]?.count || 0),
    pendingReservationsCount: Number(resRows[0]?.count || 0),
    currency: normalizedCurrency,
    availableCurrencies: Array.from(currencySet),
    currencyStats,
    dailySeriesByCurrency,
    recentSales: normalizedRecent,
    lowStockItems,
  };
};

export interface SidebarSectionCounts {
  articles: number;
  sales: number;
  reservations: number;
  inventory: number;
  expenses: number;
  staff: number;
  businesses: number;
}

export const EMPTY_SIDEBAR_COUNTS: SidebarSectionCounts = {
  articles: 0,
  sales: 0,
  reservations: 0,
  inventory: 0,
  expenses: 0,
  staff: 0,
  businesses: 0,
};

export const getSidebarCountsFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null
): Promise<SidebarSectionCounts> => {
  const db = await getDb();
  if (!db || !businessId) return EMPTY_SIDEBAR_COUNTS;

  const spClause = salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const params = salesPointId ? [businessId, salesPointId] : [businessId];

  const [art, sal, res, inv, exp, stf, biz] = await Promise.all([
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM business_articles WHERE business_id = $1 AND active = 1`,
      [businessId]
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM business_items_sale WHERE business_id = $1 ${spClause} AND status != 2`,
      params
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM reservations WHERE business_id = $1 AND status IN (1, 2)`,
      [businessId]
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM business_articles WHERE business_id = $1 AND active = 1 AND items_number_stock <= alert_low_stock`,
      [businessId]
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM expenses
       WHERE business_id = $1 ${spClause}
         AND COALESCE(raw_json, '') NOT LIKE '%"expense_active":2%'`,
      params
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM business_users WHERE business_id = $1 AND active != 2`,
      [businessId]
    ),
    db.select<Array<{ c: number }>>(
      `SELECT COUNT(*) AS c FROM businesses WHERE active != 2`
    ),
  ]);

  return {
    articles: Number(art[0]?.c || 0),
    sales: Number(sal[0]?.c || 0),
    reservations: Number(res[0]?.c || 0),
    inventory: Number(inv[0]?.c || 0),
    expenses: Number(exp[0]?.c || 0),
    staff: Number(stf[0]?.c || 0),
    businesses: Number(biz[0]?.c || 0),
  };
};
