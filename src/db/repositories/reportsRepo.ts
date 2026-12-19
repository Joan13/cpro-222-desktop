import { DateTime } from 'luxon';
import { renderCurrency } from '../../config/Constants';
import type { TExpense, TItem, TReservation, TSale } from '../../types/types';
import { getDb } from '../client';
import { computeSalePaymentSummary, type SalePaymentRow } from './paymentsRepo';

export type ReportPeriod = 'today' | '7d' | '30d' | 'all';

export interface PaymentBreakdownRow {
  method: string;
  count: number;
  amount: number;
  percentage: number;
  currency: string;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  revenue: number;
  profit: number;
  expenses: number;
  count: number;
}

export interface TopArticleRow {
  item_id: string;
  item_name: string;
  quantity: number;
  revenue: number;
  profit: number;
  currency: string;
}

export interface ReportSaleRow extends TSale {
  cost_price: number;
  profit: number;
  paid_amount: number;
  remaining_amount: number;
}

export interface BusinessReportData {
  period: ReportPeriod;
  currency: string;
  availableCurrencies: string[];
  totalRevenue: number;
  totalCost: number;
  salesCount: number;
  itemsSold: number;
  averageOrderValue: number;
  /** Gross profit = totalRevenue - totalCost */
  estimatedProfit: number;
  profitMarginPct: number;
  /** Net profit = estimatedProfit - totalExpenses */
  netProfit: number;
  /** Actual cash collected from sales (paid + partial deposits) */
  paidAmount: number;
  /** Outstanding unpaid debt on sales */
  debtAmount: number;
  totalExpenses: number;
  expensesCount: number;
  /** Active reservations metrics (status 1 or 2) */
  reservationCount: number;
  reservationTotal: number;
  reservationDeposit: number;
  reservationRemaining: number;
  /** Real net cash = (paidAmount + reservationDeposit) - totalExpenses */
  netCashFlow: number;
  /** Period-over-period comparison */
  prevRevenue: number;
  revenueGrowthPct: number | null;
  prevExpenses: number;
  expensesGrowthPct: number | null;
  paymentBreakdown: PaymentBreakdownRow[];
  dailyTrend: DailyTrendPoint[];
  topArticles: TopArticleRow[];
  lowStockItems: TItem[];
  expiringItems: TItem[];
  operators: string[];
  filteredSales: ReportSaleRow[];
}

export const EMPTY_REPORT_DATA: BusinessReportData = {
  period: 'today',
  currency: 'USD',
  availableCurrencies: ['USD'],
  totalRevenue: 0,
  totalCost: 0,
  salesCount: 0,
  itemsSold: 0,
  averageOrderValue: 0,
  estimatedProfit: 0,
  profitMarginPct: 0,
  netProfit: 0,
  paidAmount: 0,
  debtAmount: 0,
  totalExpenses: 0,
  expensesCount: 0,
  reservationCount: 0,
  reservationTotal: 0,
  reservationDeposit: 0,
  reservationRemaining: 0,
  netCashFlow: 0,
  prevRevenue: 0,
  revenueGrowthPct: null,
  prevExpenses: 0,
  expensesGrowthPct: null,
  paymentBreakdown: [],
  dailyTrend: [],
  topArticles: [],
  lowStockItems: [],
  expiringItems: [],
  operators: [],
  filteredSales: [],
};

interface PeriodBounds {
  startDay: string | null;
  endDay: string | null;
  prevStartDay: string | null;
  prevEndDay: string | null;
}

const getPeriodBounds = (period: ReportPeriod): PeriodBounds => {
  const now = DateTime.now();
  if (period === 'today') {
    const today = now.toFormat('yyyy-MM-dd');
    const yesterday = now.minus({ days: 1 }).toFormat('yyyy-MM-dd');
    return {
      startDay: today,
      endDay: today,
      prevStartDay: yesterday,
      prevEndDay: yesterday,
    };
  }
  if (period === '7d') {
    const start = now.minus({ days: 6 });
    const prevEnd = start.minus({ days: 1 });
    const prevStart = prevEnd.minus({ days: 6 });
    return {
      startDay: start.toFormat('yyyy-MM-dd'),
      endDay: now.toFormat('yyyy-MM-dd'),
      prevStartDay: prevStart.toFormat('yyyy-MM-dd'),
      prevEndDay: prevEnd.toFormat('yyyy-MM-dd'),
    };
  }
  if (period === '30d') {
    const start = now.minus({ days: 29 });
    const prevEnd = start.minus({ days: 1 });
    const prevStart = prevEnd.minus({ days: 29 });
    return {
      startDay: start.toFormat('yyyy-MM-dd'),
      endDay: now.toFormat('yyyy-MM-dd'),
      prevStartDay: prevStart.toFormat('yyyy-MM-dd'),
      prevEndDay: prevEnd.toFormat('yyyy-MM-dd'),
    };
  }
  return { startDay: null, endDay: null, prevStartDay: null, prevEndDay: null };
};

interface PriceCostRow {
  _id: string;
  item_id: string;
  cost_price: number;
}

type RawSaleRow = TSale & { raw_json?: string };
type RawExpenseRow = TExpense & { raw_json?: string };

const calcGrowthPct = (current: number, previous: number): number | null => {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
};

/**
 * Computes exact per-currency offline Business analytics & Rapport Z directly from `assemble.db`,
 * aligned with Yambi Mobile's `BusinessOverviewGraphs.tsx` formulas.
 */
export const getBusinessReportFromSqlite = async (params: {
  businessId: string | null;
  salesPointId?: string | null;
  period: ReportPeriod;
  operatorFilter?: string | null;
  currencyFilter?: string | null;
  fallbackCurrency?: string;
}): Promise<BusinessReportData> => {
  const defaultCurrency = renderCurrency(params.fallbackCurrency || 'USD');
  const db = await getDb();
  if (!db || !params.businessId) {
    return {
      ...EMPTY_REPORT_DATA,
      period: params.period,
      currency: defaultCurrency,
      availableCurrencies: [defaultCurrency],
    };
  }

  const spSalesClause = params.salesPointId
    ? " AND (s.sales_point_id = $2 OR s.sales_point_id = '' OR s.sales_point_id IS NULL)"
    : '';
  const spGenericClause = params.salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const baseArgs = params.salesPointId
    ? [params.businessId, params.salesPointId]
    : [params.businessId];

  const [allSales, allExpenses, allReservations, allPayments, allArticles, allPrices] =
    await Promise.all([
      db.select<RawSaleRow[]>(
        `SELECT s._id, s.business_id, s.sales_point_id, s.item_id,
                COALESCE(NULLIF(s.item_name, ''), a.item_name, s.item_id) AS item_name,
                s.quantity, s.unit_price, s.total_price, s.discount, s.currency,
                s.type_sale, s.sale_operator, s.buyer_name, s.buyer_phone,
                s.payment_method, s.status, s.uploaded, s.raw_json, s.createdAt, s.updatedAt
         FROM business_items_sale s
         LEFT JOIN business_articles a ON a._id = s.item_id
         WHERE s.business_id = $1 ${spSalesClause} AND s.status != 2
         ORDER BY s.createdAt DESC`,
        baseArgs
      ),
      db.select<RawExpenseRow[]>(
        `SELECT _id, business_id, sales_point_id, title, category, amount, currency,
                notes, operator_id, uploaded, raw_json, createdAt, updatedAt
         FROM expenses
         WHERE business_id = $1 ${spGenericClause}
           AND COALESCE(raw_json, '') NOT LIKE '%"expense_active":2%'
         ORDER BY createdAt DESC`,
        baseArgs
      ),
      db.select<TReservation[]>(
        `SELECT _id, business_id, sales_point_id, item_id, quantity, total_amount,
                deposit_amount, remaining_amount, currency, buyer_name, buyer_phone,
                status, due_date, operator_id, uploaded, createdAt, updatedAt
         FROM reservations
         WHERE business_id = $1 ${spGenericClause} AND status IN (1, 2)
         ORDER BY createdAt DESC`,
        baseArgs
      ),
      db.select<SalePaymentRow[]>(
        `SELECT _id, business_id, sales_point_id, sale_id, reservation_id, amount,
                currency, payment_method, payment_status, operator_id, notes,
                uploaded, createdAt, updatedAt
         FROM payments
         WHERE business_id = $1`,
        [params.businessId]
      ),
      db.select<TItem[]>(
        `SELECT _id, business_id, sales_point_id, item_name, item_category, item_image,
                items_number_stock, items_number_warehouse, alert_low_stock, expiry_date, active
         FROM business_articles
         WHERE business_id = $1 AND active = 1
         ORDER BY items_number_stock ASC`,
        [params.businessId]
      ),
      db
        .select<PriceCostRow[]>(
          `SELECT _id, item_id, cost_price FROM item_prices WHERE business_id = $1`,
          [params.businessId]
        )
        .catch(() => [] as PriceCostRow[]),
    ]);

  // Distinct operators for filter dropdown
  const operatorSet = new Set<string>();
  for (const s of allSales) {
    if (s.sale_operator?.trim()) operatorSet.add(s.sale_operator.trim());
  }
  const operators = Array.from(operatorSet).sort();

  // Discover all distinct currencies across sales, expenses, and reservations
  const currencySet = new Set<string>();
  for (const s of allSales) {
    if (s.currency) currencySet.add(renderCurrency(s.currency));
  }
  for (const e of allExpenses) {
    if (e.currency) currencySet.add(renderCurrency(e.currency));
  }
  for (const r of allReservations) {
    if (r.currency) currencySet.add(renderCurrency(r.currency));
  }
  if (currencySet.size === 0) currencySet.add(defaultCurrency);
  const availableCurrencies = Array.from(currencySet);

  const selectedCurrency =
    params.currencyFilter && availableCurrencies.includes(params.currencyFilter)
      ? params.currencyFilter
      : availableCurrencies.includes(defaultCurrency)
      ? defaultCurrency
      : availableCurrencies[0];

  // Payments lookup map by sale_id
  const paymentsBySale = new Map<string, SalePaymentRow[]>();
  for (const p of allPayments) {
    if (!p.sale_id) continue;
    const list = paymentsBySale.get(p.sale_id) || [];
    list.push(p);
    paymentsBySale.set(p.sale_id, list);
  }

  // Cost price lookup Map (matches "G" + item_id and item_id)
  const costById = new Map<string, number>();
  const costByItemId = new Map<string, number>();
  for (const p of allPrices) {
    const cost = Number(p.cost_price) || 0;
    if (p._id) costById.set(String(p._id).trim(), cost);
    if (p.item_id) costByItemId.set(String(p.item_id).trim(), cost);
  }

  const bounds = getPeriodBounds(params.period);
  const inCurrentPeriod = (iso?: string) => {
    if (!bounds.startDay) return true;
    const day = (iso || '').slice(0, 10);
    return Boolean(day && day >= bounds.startDay && (!bounds.endDay || day <= bounds.endDay));
  };
  const inPrevPeriod = (iso?: string) => {
    if (!bounds.prevStartDay || !bounds.prevEndDay) return false;
    const day = (iso || '').slice(0, 10);
    return Boolean(day && day >= bounds.prevStartDay && day <= bounds.prevEndDay);
  };

  let totalRevenue = 0;
  let totalCost = 0;
  let itemsSold = 0;
  let paidAmount = 0;
  let debtAmount = 0;
  let prevRevenue = 0;

  const paymentMap = new Map<string, { count: number; amount: number }>();
  const dailyMap = new Map<
    string,
    { revenue: number; profit: number; expenses: number; count: number }
  >();
  const articleMap = new Map<
    string,
    { item_name: string; quantity: number; revenue: number; profit: number; currency: string }
  >();
  const filteredSales: ReportSaleRow[] = [];

  for (const sale of allSales) {
    const saleCur = renderCurrency(sale.currency || defaultCurrency);
    if (saleCur !== selectedCurrency) continue;
    if (params.operatorFilter && sale.sale_operator !== params.operatorFilter) {
      continue;
    }

    const rev = Number(sale.total_price) || 0;
    if (inPrevPeriod(sale.createdAt)) {
      prevRevenue += rev;
      continue;
    }
    if (!inCurrentPeriod(sale.createdAt)) continue;

    const qty = Math.max(1, Number(sale.quantity) || 1);
    const itemId = String(sale.item_id || '').trim();

    // Match mobile: prefer cost_price saved on the sale itself, then fallback to item_prices
    let unitCost = 0;
    if (sale.raw_json) {
      try {
        const raw = JSON.parse(sale.raw_json) as { cost_price?: number | string };
        unitCost = Number(raw?.cost_price) || 0;
      } catch {
        // ignore
      }
    }
    if (unitCost <= 0) {
      unitCost =
        costById.get(`G${itemId}`) ??
        costByItemId.get(itemId) ??
        costById.get(itemId) ??
        0;
    }

    const lineCost = unitCost * qty;
    const lineProfit = rev - lineCost;
    const paySummary = computeSalePaymentSummary(
      sale,
      paymentsBySale.get(sale._id) || []
    );

    totalRevenue += rev;
    totalCost += lineCost;
    itemsSold += qty;
    paidAmount += paySummary.paidAmount;
    if (paySummary.remainingAmount > 0) {
      debtAmount += paySummary.remainingAmount;
    }

    filteredSales.push({
      ...sale,
      currency: saleCur,
      cost_price: Number(unitCost.toFixed(2)),
      profit: Number(lineProfit.toFixed(2)),
      paid_amount: paySummary.paidAmount,
      remaining_amount: paySummary.remainingAmount,
    });

    // Payment breakdown (Rapport Z) — reflect actual debt status
    const method =
      paySummary.remainingAmount > 0.009 && paySummary.paidAmount <= 0.009
        ? 'credit'
        : (sale.payment_method || 'cash').toLowerCase();
    const prevPay = paymentMap.get(method) || { count: 0, amount: 0 };
    paymentMap.set(method, {
      count: prevPay.count + 1,
      amount: prevPay.amount + rev,
    });

    // Daily trend
    const dayKey = (sale.createdAt || '').slice(0, 10);
    if (dayKey) {
      const prevDay = dailyMap.get(dayKey) || {
        revenue: 0,
        profit: 0,
        expenses: 0,
        count: 0,
      };
      dailyMap.set(dayKey, {
        revenue: prevDay.revenue + rev,
        profit: prevDay.profit + lineProfit,
        expenses: prevDay.expenses,
        count: prevDay.count + 1,
      });
    }

    // Top articles
    const prevArt = articleMap.get(itemId) || {
      item_name: sale.item_name || itemId,
      quantity: 0,
      revenue: 0,
      profit: 0,
      currency: saleCur,
    };
    articleMap.set(itemId, {
      item_name: prevArt.item_name,
      quantity: prevArt.quantity + qty,
      revenue: prevArt.revenue + rev,
      profit: prevArt.profit + lineProfit,
      currency: prevArt.currency,
    });
  }

  // Expenses (strictly active, filtered by selectedCurrency, amount * quantity)
  let totalExpenses = 0;
  let expensesCount = 0;
  let prevExpenses = 0;

  for (const exp of allExpenses) {
    let qty = 1;
    let isDeleted = false;
    if (exp.raw_json) {
      try {
        const raw = JSON.parse(exp.raw_json) as {
          quantity?: number | string;
          expense_active?: number | string;
        };
        if (Number(raw?.expense_active) === 2) isDeleted = true;
        qty = Math.max(1, Number(raw?.quantity) || 1);
      } catch {
        // ignore
      }
    }
    if (isDeleted) continue;

    const expCur = renderCurrency(exp.currency || defaultCurrency);
    if (expCur !== selectedCurrency) continue;

    const lineExp = (Number(exp.amount) || 0) * qty;
    if (inPrevPeriod(exp.createdAt)) {
      prevExpenses += lineExp;
      continue;
    }
    if (!inCurrentPeriod(exp.createdAt)) continue;

    totalExpenses += lineExp;
    expensesCount += 1;

    const dayKey = (exp.createdAt || '').slice(0, 10);
    if (dayKey) {
      const prevDay = dailyMap.get(dayKey) || {
        revenue: 0,
        profit: 0,
        expenses: 0,
        count: 0,
      };
      dailyMap.set(dayKey, {
        ...prevDay,
        expenses: prevDay.expenses + lineExp,
      });
    }
  }

  // Active Reservations (filtered by selectedCurrency & period)
  let reservationCount = 0;
  let reservationTotal = 0;
  let reservationDeposit = 0;
  let reservationRemaining = 0;

  for (const res of allReservations) {
    const resCur = renderCurrency(res.currency || defaultCurrency);
    if (resCur !== selectedCurrency) continue;
    if (!inCurrentPeriod(res.createdAt)) continue;

    reservationCount += 1;
    reservationTotal += Number(res.total_amount) || 0;
    reservationDeposit += Number(res.deposit_amount) || 0;
    reservationRemaining += Number(res.remaining_amount) || 0;
  }

  const salesCount = filteredSales.length;
  const averageOrderValue = salesCount > 0 ? totalRevenue / salesCount : 0;
  const estimatedProfit = totalRevenue - totalCost;
  const profitMarginPct =
    totalRevenue > 0 ? (estimatedProfit / totalRevenue) * 100 : 0;
  const netProfit = estimatedProfit - totalExpenses;
  const netCashFlow = paidAmount + reservationDeposit - totalExpenses;

  const paymentBreakdown: PaymentBreakdownRow[] = Array.from(
    paymentMap.entries()
  )
    .map(([method, stats]) => ({
      method,
      count: stats.count,
      amount: Number(stats.amount.toFixed(2)),
      percentage:
        totalRevenue > 0 ? Math.round((stats.amount / totalRevenue) * 100) : 0,
      currency: selectedCurrency,
    }))
    .sort((a, b) => b.amount - a.amount);

  const dailyTrend: DailyTrendPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, stats]) => ({
      date,
      label: date.slice(5),
      revenue: Number(stats.revenue.toFixed(2)),
      profit: Number(stats.profit.toFixed(2)),
      expenses: Number(stats.expenses.toFixed(2)),
      count: stats.count,
    }));

  const topArticles: TopArticleRow[] = Array.from(articleMap.entries())
    .map(([item_id, stats]) => ({
      item_id,
      item_name: stats.item_name,
      quantity: stats.quantity,
      revenue: Number(stats.revenue.toFixed(2)),
      profit: Number(stats.profit.toFixed(2)),
      currency: stats.currency,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);

  const lowStockItems = allArticles
    .filter((a) => a.items_number_stock <= a.alert_low_stock)
    .slice(0, 10);

  const thresholdDate = DateTime.now().plus({ days: 30 }).toFormat('yyyy-MM-dd');
  const expiringItems = allArticles
    .filter((a) => {
      const exp = (a.expiry_date || '').trim().slice(0, 10);
      return Boolean(exp && /^\d{4}-\d{2}-\d{2}$/.test(exp) && exp <= thresholdDate);
    })
    .sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || ''))
    .slice(0, 10);

  return {
    period: params.period,
    currency: selectedCurrency,
    availableCurrencies,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalCost: Number(totalCost.toFixed(2)),
    salesCount,
    itemsSold,
    averageOrderValue: Number(averageOrderValue.toFixed(2)),
    estimatedProfit: Number(estimatedProfit.toFixed(2)),
    profitMarginPct: Number(profitMarginPct.toFixed(1)),
    netProfit: Number(netProfit.toFixed(2)),
    paidAmount: Number(paidAmount.toFixed(2)),
    debtAmount: Number(debtAmount.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    expensesCount,
    reservationCount,
    reservationTotal: Number(reservationTotal.toFixed(2)),
    reservationDeposit: Number(reservationDeposit.toFixed(2)),
    reservationRemaining: Number(reservationRemaining.toFixed(2)),
    netCashFlow: Number(netCashFlow.toFixed(2)),
    prevRevenue: Number(prevRevenue.toFixed(2)),
    revenueGrowthPct: calcGrowthPct(totalRevenue, prevRevenue),
    prevExpenses: Number(prevExpenses.toFixed(2)),
    expensesGrowthPct: calcGrowthPct(totalExpenses, prevExpenses),
    paymentBreakdown,
    dailyTrend,
    topArticles,
    lowStockItems,
    expiringItems,
    operators,
    filteredSales,
  };
};

/**
 * Generates a UTF-8 BOM CSV string for Rapport Z / Sales Export (per currency, with profit & debt details).
 */
export const buildReportCsv = (report: BusinessReportData): string => {
  const escapeCsv = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines: string[] = [
    [
      'Date',
      'Item',
      'Quantity',
      'Unit Price',
      'Cost Price',
      'Total',
      'Profit',
      'Paid',
      'Debt',
      'Currency',
      'Payment Method',
      'Operator',
      'Buyer',
    ].join(','),
  ];

  for (const s of report.filteredSales) {
    lines.push(
      [
        s.createdAt || '',
        s.item_name || s.item_id,
        s.quantity,
        s.unit_price,
        s.cost_price,
        s.total_price,
        s.profit,
        s.paid_amount,
        s.remaining_amount,
        s.currency,
        s.payment_method || 'cash',
        s.sale_operator || '',
        s.buyer_name || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  }

  return `\uFEFF${lines.join('\n')}`;
};
