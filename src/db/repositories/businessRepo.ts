import { renderCurrency } from '../../config/Constants';
import { getDb } from '../client';
import type { TBusiness, TItem, TSale, TSellsPoint } from '../../types/types';

export interface DashboardSummary {
  todayRevenue: number;
  todaySalesCount: number;
  totalArticles: number;
  lowStockCount: number;
  pendingReservationsCount: number;
  currency: string;
  recentSales: TSale[];
  lowStockItems: TItem[];
}

export const EMPTY_DASHBOARD_SUMMARY: DashboardSummary = {
  todayRevenue: 0,
  todaySalesCount: 0,
  totalArticles: 0,
  lowStockCount: 0,
  pendingReservationsCount: 0,
  currency: 'USD',
  recentSales: [],
  lowStockItems: [],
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

export const getDashboardSummaryFromSqlite = async (
  businessId: string | null,
  salesPointId?: string | null,
  fallbackCurrency = 'USD'
): Promise<DashboardSummary> => {
  const normalizedCurrency = renderCurrency(fallbackCurrency);
  const db = await getDb();
  if (!db || !businessId) {
    return { ...EMPTY_DASHBOARD_SUMMARY, currency: normalizedCurrency };
  }

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const spFilter = salesPointId
    ? " AND (sales_point_id = $2 OR sales_point_id = '' OR sales_point_id IS NULL)"
    : '';
  const spSalesJoinFilter = salesPointId
    ? " AND (s.sales_point_id = $2 OR s.sales_point_id = '' OR s.sales_point_id IS NULL)"
    : '';
  const baseParams = salesPointId ? [businessId, salesPointId] : [businessId];

  const [todayRows, articleRows, lowStockCountRows, resRows, recentSales, lowStockItems] =
    await Promise.all([
      db.select<Array<{ revenue: number; count: number }>>(
        `SELECT COALESCE(SUM(total_price), 0) AS revenue, COUNT(*) AS count
         FROM business_items_sale
         WHERE business_id = $1 ${spFilter} AND status != 2 AND createdAt LIKE $${baseParams.length + 1}`,
        [...baseParams, `${todayPrefix}%`]
      ),
      db.select<Array<{ count: number }>>(
        `SELECT COUNT(*) AS count FROM business_articles WHERE business_id = $1 AND active != 2`,
        [businessId]
      ),
      db.select<Array<{ count: number }>>(
        `SELECT COUNT(*) AS count
         FROM business_articles
         WHERE business_id = $1 AND active != 2 AND items_number_stock <= alert_low_stock`,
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
         WHERE s.business_id = $1 ${spSalesJoinFilter} AND s.status != 2
         ORDER BY s.createdAt DESC
         LIMIT 6`,
        baseParams
      ),
      db.select<TItem[]>(
        `SELECT _id, business_id, sales_point_id, item_name, item_category, item_image,
                items_number_stock, items_number_warehouse, alert_low_stock, active
         FROM business_articles
         WHERE business_id = $1 AND active != 2 AND items_number_stock <= alert_low_stock
         ORDER BY items_number_stock ASC
         LIMIT 6`,
        [businessId]
      ),
    ]);

  return {
    todayRevenue: Number(todayRows[0]?.revenue || 0),
    todaySalesCount: Number(todayRows[0]?.count || 0),
    totalArticles: Number(articleRows[0]?.count || 0),
    lowStockCount: Number(lowStockCountRows[0]?.count || 0),
    pendingReservationsCount: Number(resRows[0]?.count || 0),
    currency: normalizedCurrency,
    recentSales: recentSales.map((s) => ({
      ...s,
      currency: renderCurrency(s.currency || normalizedCurrency),
    })),
    lowStockItems,
  };
};
