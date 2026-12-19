import { DateTime } from 'luxon';
import { renderCurrency } from '../../config/Constants';
import type { TExpense, TItem, TSale } from '../../types/types';
import { getDb } from '../client';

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
  count: number;
}

export interface TopArticleRow {
  item_id: string;
  item_name: string;
  quantity: number;
  revenue: number;
  currency: string;
}

export interface BusinessReportData {
  period: ReportPeriod;
  currency: string;
  totalRevenue: number;
  salesCount: number;
  averageOrderValue: number;
  estimatedProfit: number;
  profitMarginPct: number;
  totalExpenses: number;
  netCashFlow: number;
  paymentBreakdown: PaymentBreakdownRow[];
  dailyTrend: DailyTrendPoint[];
  topArticles: TopArticleRow[];
  lowStockItems: TItem[];
  expiringItems: TItem[];
  operators: string[];
  filteredSales: TSale[];
}

export const EMPTY_REPORT_DATA: BusinessReportData = {
  period: 'today',
  currency: 'USD',
  totalRevenue: 0,
  salesCount: 0,
  averageOrderValue: 0,
  estimatedProfit: 0,
  profitMarginPct: 0,
  totalExpenses: 0,
  netCashFlow: 0,
  paymentBreakdown: [],
  dailyTrend: [],
  topArticles: [],
  lowStockItems: [],
  expiringItems: [],
  operators: [],
  filteredSales: [],
};

const getStartDateIso = (period: ReportPeriod): string | null => {
  const now = DateTime.now();
  if (period === 'today') return now.startOf('day').toISO();
  if (period === '7d') return now.minus({ days: 6 }).startOf('day').toISO();
  if (period === '30d') return now.minus({ days: 29 }).startOf('day').toISO();
  return null;
};

interface PriceCostRow {
  _id: string;
  item_id: string;
  cost_price: number;
}

/**
 * Computes complete offline Business analytics & Rapport Z directly from `assemble.db`.
 */
export const getBusinessReportFromSqlite = async (params: {
  businessId: string | null;
  salesPointId?: string | null;
  period: ReportPeriod;
  operatorFilter?: string | null;
  fallbackCurrency?: string;
}): Promise<BusinessReportData> => {
  const currency = renderCurrency(params.fallbackCurrency || 'USD');
  const db = await getDb();
  if (!db || !params.businessId) {
    return { ...EMPTY_REPORT_DATA, period: params.period, currency };
  }

  const spSalesClause = params.salesPointId
    ? " AND (s.sales_point_id = $2 OR s.sales_point_id = '' OR s.sales_point_id IS NULL)"
    : '';
  const spExpenseClause = params.salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const baseArgs = params.salesPointId
    ? [params.businessId, params.salesPointId]
    : [params.businessId];

  const [allSales, allExpenses, allArticles, allPrices] = await Promise.all([
    db.select<TSale[]>(
      `SELECT s._id, s.business_id, s.sales_point_id, s.item_id,
              COALESCE(NULLIF(s.item_name, ''), a.item_name, s.item_id) AS item_name,
              s.quantity, s.unit_price, s.total_price, s.discount, s.currency,
              s.type_sale, s.sale_operator, s.buyer_name, s.buyer_phone,
              s.payment_method, s.status, s.uploaded, s.createdAt, s.updatedAt
       FROM business_items_sale s
       LEFT JOIN business_articles a ON a._id = s.item_id
       WHERE s.business_id = $1 ${spSalesClause} AND s.status != 2
       ORDER BY s.createdAt DESC`,
      baseArgs
    ),
    db.select<TExpense[]>(
      `SELECT _id, business_id, sales_point_id, title, category, amount, currency,
              notes, operator_id, uploaded, createdAt, updatedAt
       FROM expenses
       WHERE business_id = $1 ${spExpenseClause}
         AND COALESCE(raw_json, '') NOT LIKE '%"expense_active":2%'
       ORDER BY createdAt DESC`,
      baseArgs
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
      .select<PriceCostRow[]>(`SELECT _id, item_id, cost_price FROM item_prices`)
      .catch(() => [] as PriceCostRow[]),
  ]);

  // Distinct operators for filter dropdown
  const operatorSet = new Set<string>();
  for (const s of allSales) {
    if (s.sale_operator?.trim()) operatorSet.add(s.sale_operator.trim());
  }
  const operators = Array.from(operatorSet).sort();

  // Filter by period & operator
  const startIso = getStartDateIso(params.period);
  const startDayPrefix = startIso ? startIso.slice(0, 10) : null;

  const filteredSales = allSales
    .filter((s) => {
      if (params.operatorFilter && s.sale_operator !== params.operatorFilter) {
        return false;
      }
      if (startDayPrefix) {
        const day = (s.createdAt || '').slice(0, 10);
        if (!day || day < startDayPrefix) return false;
      }
      return true;
    })
    .map((s) => ({ ...s, currency: renderCurrency(s.currency || currency) }));

  const filteredExpenses = allExpenses.filter((e) => {
    if (startDayPrefix) {
      const day = (e.createdAt || '').slice(0, 10);
      if (!day || day < startDayPrefix) return false;
    }
    return true;
  });

  // Cost price lookup Map (matches "G" + item_id and item_id)
  const costById = new Map<string, number>();
  const costByItemId = new Map<string, number>();
  for (const p of allPrices) {
    const cost = Number(p.cost_price) || 0;
    if (p._id) costById.set(String(p._id).trim(), cost);
    if (p.item_id) costByItemId.set(String(p.item_id).trim(), cost);
  }

  let totalRevenue = 0;
  let totalCost = 0;

  const paymentMap = new Map<string, { count: number; amount: number }>();
  const dailyMap = new Map<string, { revenue: number; count: number }>();
  const articleMap = new Map<
    string,
    { item_name: string; quantity: number; revenue: number; currency: string }
  >();

  for (const sale of filteredSales) {
    const rev = Number(sale.total_price) || 0;
    const qty = Number(sale.quantity) || 1;
    const itemId = String(sale.item_id || '').trim();
    const unitCost =
      costById.get(`G${itemId}`) ??
      costByItemId.get(itemId) ??
      costById.get(itemId) ??
      0;

    totalRevenue += rev;
    totalCost += unitCost * qty;

    // Payment breakdown (Rapport Z)
    const method = (sale.payment_method || 'cash').toLowerCase();
    const prevPay = paymentMap.get(method) || { count: 0, amount: 0 };
    paymentMap.set(method, {
      count: prevPay.count + 1,
      amount: prevPay.amount + rev,
    });

    // Daily trend
    const dayKey = (sale.createdAt || '').slice(0, 10);
    if (dayKey) {
      const prevDay = dailyMap.get(dayKey) || { revenue: 0, count: 0 };
      dailyMap.set(dayKey, {
        revenue: prevDay.revenue + rev,
        count: prevDay.count + 1,
      });
    }

    // Top articles
    const prevArt = articleMap.get(itemId) || {
      item_name: sale.item_name || itemId,
      quantity: 0,
      revenue: 0,
      currency: sale.currency || currency,
    };
    articleMap.set(itemId, {
      item_name: prevArt.item_name,
      quantity: prevArt.quantity + qty,
      revenue: prevArt.revenue + rev,
      currency: prevArt.currency,
    });
  }

  const totalExpenses = filteredExpenses.reduce(
    (acc, e) => acc + (Number(e.amount) || 0),
    0
  );
  const salesCount = filteredSales.length;
  const averageOrderValue = salesCount > 0 ? totalRevenue / salesCount : 0;
  const estimatedProfit = totalRevenue - totalCost;
  const profitMarginPct =
    totalRevenue > 0 ? (estimatedProfit / totalRevenue) * 100 : 0;
  const netCashFlow = totalRevenue - totalExpenses;

  const activeCurrency = filteredSales[0]?.currency || currency;

  const paymentBreakdown: PaymentBreakdownRow[] = Array.from(
    paymentMap.entries()
  )
    .map(([method, stats]) => ({
      method,
      count: stats.count,
      amount: Number(stats.amount.toFixed(2)),
      percentage:
        totalRevenue > 0 ? Math.round((stats.amount / totalRevenue) * 100) : 0,
      currency: activeCurrency,
    }))
    .sort((a, b) => b.amount - a.amount);

  const dailyTrend: DailyTrendPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, stats]) => ({
      date,
      label: date.slice(5), // MM-DD
      revenue: Number(stats.revenue.toFixed(2)),
      count: stats.count,
    }));

  const topArticles: TopArticleRow[] = Array.from(articleMap.entries())
    .map(([item_id, stats]) => ({
      item_id,
      item_name: stats.item_name,
      quantity: stats.quantity,
      revenue: Number(stats.revenue.toFixed(2)),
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
    currency: activeCurrency,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    salesCount,
    averageOrderValue: Number(averageOrderValue.toFixed(2)),
    estimatedProfit: Number(estimatedProfit.toFixed(2)),
    profitMarginPct: Number(profitMarginPct.toFixed(1)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    netCashFlow: Number(netCashFlow.toFixed(2)),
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
 * Generates a UTF-8 BOM CSV string for Rapport Z / Sales Export.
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
    ['Date', 'Item', 'Quantity', 'Unit Price', 'Total', 'Currency', 'Payment Method', 'Operator', 'Buyer'].join(','),
  ];

  for (const s of report.filteredSales) {
    lines.push(
      [
        s.createdAt || '',
        s.item_name || s.item_id,
        s.quantity,
        s.unit_price,
        s.total_price,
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
