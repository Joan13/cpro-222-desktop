import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Bookmark,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  CreditCard,
  Download,
  Printer,
  Receipt,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  User,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  PaymentMethodsDonutChart,
  RevenueProfitAreaChart,
} from '../../components/charts/BusinessCharts';
import {
  LowStockRowItem,
  TopArticleRowItem,
} from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { renderCurrency } from '../../config/Constants';
import { getBusinessUsersFromSqlite } from '../../db/repositories/businessManagementRepo';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  buildReportCsv,
  EMPTY_REPORT_DATA,
  getBusinessReportFromSqlite,
  type BusinessReportData,
  type ReportPeriod,
} from '../../db/repositories/reportsRepo';
import { exportCsvFile } from '../../services/nativeDesktopService';
import { triggerNativePrintDialog } from '../../services/printService';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser } from '../../types/types';
import { resolveUserDisplayLabel } from '../../utils/userDisplay';

const PERIODS: Array<{ id: ReportPeriod; labelKey: string }> = [
  { id: 'today', labelKey: 'today' },
  { id: '7d', labelKey: 'weekly' },
  { id: '30d', labelKey: 'monthly' },
  { id: 'all', labelKey: 'all_time' },
];

export const ReportsPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

  const [period, setPeriod] = useState<ReportPeriod>('today');
  const [operatorFilter, setOperatorFilter] = useState<string | null>(null);
  const [currencyFilter, setCurrencyFilter] = useState<string | null>(null);
  const [report, setReport] = useState<BusinessReportData>(EMPTY_REPORT_DATA);
  const [staffList, setStaffList] = useState<TBusinessUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const businesses = await getBusinessesFromSqlite();
      const biz =
        businesses.find((b) => b._id === activeBusinessId) || businesses[0];
      const fallbackCurrency = renderCurrency(biz?.business_currency || 'USD');

      const [data, users] = await Promise.all([
        getBusinessReportFromSqlite({
          businessId: biz?._id || activeBusinessId,
          salesPointId: activeSalesPointId,
          period,
          operatorFilter,
          currencyFilter,
          fallbackCurrency,
        }),
        getBusinessUsersFromSqlite(biz?._id || activeBusinessId),
      ]);
      setReport(data);
      setStaffList(users);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId, currencyFilter, operatorFilter, period]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    setExportingCsv(true);
    setExportFeedback(null);
    try {
      const csv = buildReportCsv(report);
      const filename = `yambi-report-${report.currency.toLowerCase()}-${period}-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;
      const result = await exportCsvFile(filename, csv);
      if (result.ok) {
        setExportFeedback({
          ok: true,
          text: `${t('exported_to')}: ${result.path || filename}`,
        });
      } else {
        setExportFeedback({
          ok: false,
          text: result.message || t('error'),
        });
      }
    } finally {
      setExportingCsv(false);
    }
  };

  const handlePrint = () => {
    void triggerNativePrintDialog();
  };

  const renderGrowthBadge = (
    pct: number | null,
    invertColors = false
  ) => {
    if (pct === null) return null;
    const isUp = pct >= 0;
    const isGood = invertColors ? !isUp : isUp;
    return (
      <YambiBadge tone={isGood ? 'success' : 'error'}>
        <span className="inline-flex items-center gap-0.5 font-mono">
          {isUp ? (
            <ArrowUpRight className="w-3 h-3" />
          ) : (
            <ArrowDownRight className="w-3 h-3" />
          )}
          {`${isUp ? '+' : ''}${pct}%`}
        </span>
      </YambiBadge>
    );
  };

  const kpiCards = [
    {
      id: 'revenue',
      label: t('revenue'),
      value: `${report.totalRevenue.toLocaleString()} ${report.currency}`,
      sub: `${report.salesCount} ${t('sales')} · ${report.itemsSold} ${t('articles')}`,
      badge: renderGrowthBadge(report.revenueGrowthPct),
      icon: TrendingUp,
      color: 'var(--yambi-success)',
    },
    {
      id: 'profit',
      label: t('total_profit'),
      value: `${report.estimatedProfit.toLocaleString()} ${report.currency}`,
      sub: `${t('profit_margin')}: ${report.profitMarginPct}% · ${t('cost_price')}: ${report.totalCost.toLocaleString()}`,
      badge: null,
      icon: BarChart3,
      color: 'var(--yambi-accent)',
    },
    {
      id: 'expenses',
      label: t('expenses'),
      value: `${report.totalExpenses.toLocaleString()} ${report.currency}`,
      sub: `${report.expensesCount} ${t('expenses')}`,
      badge: renderGrowthBadge(report.expensesGrowthPct, true),
      icon: TrendingDown,
      color: 'var(--yambi-error)',
    },
    {
      id: 'net',
      label: t('net_cash'),
      value: `${report.netCashFlow.toLocaleString()} ${report.currency}`,
      sub: `${t('average_order_value')}: ${report.averageOrderValue.toLocaleString()} ${report.currency}`,
      badge: null,
      icon: Wallet,
      color:
        report.netCashFlow >= 0 ? 'var(--yambi-success)' : 'var(--yambi-error)',
    },
  ];

  return (
    <div className="flex flex-col gap-5 yambi-print-area">
      {/* Toolbar: Period pills, Currency Dropdown, Operator Dropdown, Export CSV & Print */}
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap yambi-no-print">
        <div className="flex items-center gap-1.5 flex-wrap">
          {PERIODS.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              variant={period === p.id ? 'default' : 'secondary'}
              onClick={() => setPeriod(p.id)}
            >
              {t(p.labelKey)}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Currency filter DropdownMenu (strict per-currency accounting) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <Coins className="w-3.5 h-3.5" style={{ color: 'var(--yambi-accent)' }} />
                <span className="font-semibold">{report.currency}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {report.availableCurrencies.map((cur) => (
                <DropdownMenuItem
                  key={cur}
                  onSelect={() => setCurrencyFilter(cur)}
                  className="flex items-center justify-between"
                >
                  <span className="font-mono font-medium">{cur}</span>
                  {report.currency === cur && (
                    <Check
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-accent)' }}
                    />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Operator filter DropdownMenu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <User className="w-3.5 h-3.5" />
                <span className="max-w-[140px] truncate">
                  {operatorFilter
                    ? resolveUserDisplayLabel(operatorFilter, {
                        currentUser: user,
                        staffList,
                      })
                    : t('all_users')}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onSelect={() => setOperatorFilter(null)}>
                {t('all_users')}
              </DropdownMenuItem>
              {report.operators.map((op) => (
                <DropdownMenuItem
                  key={op}
                  onSelect={() => setOperatorFilter(op)}
                >
                  {resolveUserDisplayLabel(op, {
                    currentUser: user,
                    staffList,
                  })}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={exportingCsv}
            onClick={() => void handleExportCsv()}
            disabled={report.filteredSales.length === 0}
          >
            {!exportingCsv && <Download className="w-3.5 h-3.5" />}
            <span>CSV</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('print')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            loading={loading}
            onClick={() => void loadReport()}
            title={t('refresh')}
          >
            {!loading && <RefreshCw className="w-4 h-4" />}
          </Button>
        </div>
      </YambiCard>

      {/* CSV Export Feedback Banner */}
      {exportFeedback && (
        <div
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs yambi-no-print"
          style={{
            backgroundColor: exportFeedback.ok
              ? 'rgba(16, 185, 129, 0.1)'
              : 'rgba(239, 68, 68, 0.1)',
            borderColor: exportFeedback.ok
              ? 'var(--yambi-success)'
              : 'var(--yambi-error)',
            color: exportFeedback.ok
              ? 'var(--yambi-success)'
              : 'var(--yambi-error)',
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono">{exportFeedback.text}</span>
          </span>
          <button
            type="button"
            className="opacity-70 hover:opacity-100 font-semibold shrink-0"
            onClick={() => setExportFeedback(null)}
          >
            ×
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05, duration: 0.22 }}
            >
              <YambiCard className="flex flex-col gap-2.5 h-full">
                <div className="flex items-center justify-between gap-2">
                  <TextSmallYambi text={card.label} numberLines={1} />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {card.badge}
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--yambi-like-border)',
                        color: card.color,
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                </div>
                <TextTitleYambi text={card.value} className="font-mono" />
                <TextSmallYambi text={card.sub} numberLines={1} />
              </YambiCard>
            </motion.div>
          );
        })}
      </div>

      {/* Financial Health Strip: Net Profit, Paid vs Debt, Active Reservations */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <YambiCard className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <TextSmallYambi text={t('net_profit')} />
            <BarChart3
              className="w-4 h-4"
              style={{
                color:
                  report.netProfit >= 0
                    ? 'var(--yambi-success)'
                    : 'var(--yambi-error)',
              }}
            />
          </div>
          <YambiText
            size="big"
            bold
            color={report.netProfit >= 0 ? 'success' : 'error'}
            className="font-mono"
            text={`${report.netProfit.toLocaleString()} ${report.currency}`}
          />
          <TextSmallYambi
            text={`${t('total_profit')} (${report.estimatedProfit.toLocaleString()}) − ${t('expenses')} (${report.totalExpenses.toLocaleString()})`}
            numberLines={1}
          />
        </YambiCard>

        <YambiCard className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <TextSmallYambi text={`${t('paid')} / ${t('debt')}`} />
            <CreditCard
              className="w-4 h-4"
              style={{
                color:
                  report.debtAmount > 0
                    ? 'var(--yambi-error)'
                    : 'var(--yambi-success)',
              }}
            />
          </div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <YambiText
              size="big"
              bold
              color="success"
              className="font-mono"
              text={`${report.paidAmount.toLocaleString()} ${report.currency}`}
            />
            <YambiBadge tone={report.debtAmount > 0 ? 'error' : 'default'}>
              {`${t('debt')}: ${report.debtAmount.toLocaleString()} ${report.currency}`}
            </YambiBadge>
          </div>
          <TextSmallYambi
            text={
              report.totalRevenue > 0
                ? `${Math.round((report.paidAmount / report.totalRevenue) * 100)}% ${t('paid')}`
                : `0% ${t('paid')}`
            }
          />
        </YambiCard>

        <YambiCard className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <TextSmallYambi text={t('reservations')} />
            <div className="flex items-center gap-1.5">
              <YambiBadge tone="primary">{report.reservationCount}</YambiBadge>
              <Bookmark className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
            </div>
          </div>
          <YambiText
            size="big"
            bold
            className="font-mono"
            text={`${report.reservationTotal.toLocaleString()} ${report.currency}`}
          />
          <TextSmallYambi
            text={`${t('deposit_amount')}: ${report.reservationDeposit.toLocaleString()} ${report.currency}`}
            numberLines={1}
          />
        </YambiCard>
      </div>

      {/* Daily Revenue & Profit Area Chart (Recharts) */}
      <YambiCard className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
            <TextBigYambi bold text={`${t('revenue')} & ${t('total_profit')} · ${t('daily')}`} />
          </div>
          <div className="flex items-center gap-2">
            <YambiBadge tone="primary">{report.currency}</YambiBadge>
            <YambiBadge tone="default">{report.dailyTrend.length}</YambiBadge>
          </div>
        </div>

        <RevenueProfitAreaChart
          data={report.dailyTrend.map((pt) => ({
            date: pt.date,
            revenue: pt.revenue,
            profit: pt.profit,
            salesCount: pt.count,
          }))}
          currency={report.currency}
          height={240}
          showProfit={true}
        />
      </YambiCard>

      {/* 2-Column Bento: Rapport Z (Payment Breakdown Donut) + Top Selling Articles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <YambiCard className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
              <TextBigYambi bold text={`${t('stats')} Z · ${t('payment_type')}`} />
            </div>
            <YambiBadge tone="primary">
              {report.totalRevenue.toLocaleString()} {report.currency}
            </YambiBadge>
          </div>

          <PaymentMethodsDonutChart
            data={report.paymentBreakdown.map((row) => ({
              name: t(
                row.method === 'mobile_money'
                  ? 'mobile_money'
                  : row.method === 'card'
                    ? 'card'
                    : row.method === 'credit'
                      ? 'debt'
                      : 'cash'
              ),
              value: row.amount,
              count: row.count,
            }))}
            currency={report.currency}
            height={190}
          />
        </YambiCard>

        <YambiCard className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--yambi-success)' }} />
              <TextBigYambi bold text={t('articles')} />
            </div>
            <YambiBadge tone="default">{report.topArticles.length}</YambiBadge>
          </div>

          {report.topArticles.length === 0 ? (
            <div className="py-8 text-center">
              <TextSmallYambi text={t('articles')} />
            </div>
          ) : (
            <div className="divide-y divide-[var(--yambi-border)]">
              {report.topArticles.map((art, i) => (
                <TopArticleRowItem key={art.item_id} article={art} rank={i + 1} />
              ))}
            </div>
          )}
        </YambiCard>
      </div>

      {/* Alerts: Low Stock + Expiring Soon */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <YambiCard className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="w-4 h-4"
                style={{ color: 'var(--yambi-accent-2)' }}
              />
              <TextBigYambi bold text={t('low_stock_index')} />
            </div>
            <YambiBadge
              tone={report.lowStockItems.length > 0 ? 'warning' : 'success'}
            >
              {report.lowStockItems.length}
            </YambiBadge>
          </div>

          {report.lowStockItems.length === 0 ? (
            <div className="py-6 text-center">
              <TextSmallYambi text={t('articles')} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {report.lowStockItems.map((item) => (
                <LowStockRowItem key={item._id} item={item} />
              ))}
            </div>
          )}
        </YambiCard>

        <YambiCard className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="w-4 h-4"
                style={{ color: 'var(--yambi-error)' }}
              />
              <TextBigYambi bold text={t('expiry_date')} />
            </div>
            <YambiBadge
              tone={report.expiringItems.length > 0 ? 'error' : 'success'}
            >
              {report.expiringItems.length}
            </YambiBadge>
          </div>

          {report.expiringItems.length === 0 ? (
            <div className="py-6 text-center">
              <TextSmallYambi text={t('expiry_date')} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {report.expiringItems.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl"
                  style={{ backgroundColor: 'var(--yambi-bg)' }}
                >
                  <YambiText
                    size="small"
                    weight="medium"
                    text={item.item_name}
                    numberLines={1}
                  />
                  <YambiBadge tone="error" className="font-mono">
                    {(item.expiry_date || '').slice(0, 10)}
                  </YambiBadge>
                </div>
              ))}
            </div>
          )}
        </YambiCard>
      </div>
    </div>
  );
};

export default ReportsPage;
