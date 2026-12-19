import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { DateTime } from 'luxon';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Coins,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import SaleDetailModal from '../../components/business/SaleDetailModal';
import {
  RevenueProfitAreaChart,
  RevenueVsExpensesBarChart,
} from '../../components/charts/BusinessCharts';
import { LowStockRowItem, SaleRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DateRangePicker,
  type DateRangeValue,
} from '../../components/ui/DatePicker';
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
import {
  EMPTY_DASHBOARD_SUMMARY,
  getBusinessesFromSqlite,
  getDashboardSummaryFromSqlite,
  type DashboardPeriod,
  type DashboardSummary,
} from '../../db/repositories/businessRepo';
import { resolveLanguageCode, SUPPORTED_LANGUAGES } from '../../lang/languages';
import type { BusinessSectionId } from '../../modules/registry';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  setActiveBusinessSection,
  setActiveModule,
} from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TSale } from '../../types/types';

const PERIODS: Array<{ id: DashboardPeriod; labelKey: string }> = [
  { id: 'today', labelKey: 'today' },
  { id: '7d', labelKey: 'weekly' },
  { id: '30d', labelKey: 'monthly' },
  { id: 'all', labelKey: 'all_time' },
];

export const HomeDashboardPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);

  const [period, setPeriod] = useState<DashboardPeriod>('today');
  const [dateRange, setDateRange] = useState<DateRangeValue>({ from: '', to: '' });
  const [selectedCurrency, setSelectedCurrency] = useState<string>('__all__');
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_DASHBOARD_SUMMARY);
  const [selectedSale, setSelectedSale] = useState<TSale | null>(null);
  const [businessName, setBusinessName] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const handleSelectSale = useCallback((sale: TSale) => {
    setSelectedSale(sale);
  }, []);

  const activeLangCode = resolveLanguageCode(langApp || undefined);
  const intlLocale =
    SUPPORTED_LANGUAGES.find((l) => l.code === activeLangCode)?.intlLocale || 'en';

  const formattedToday = DateTime.now()
    .setLocale(intlLocale)
    .toLocaleString(DateTime.DATE_FULL);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const businesses = await getBusinessesFromSqlite();
      const activeBiz = businesses.find((b) => b._id === activeBusinessId) || businesses[0];
      setBusinessName(activeBiz?.business_name || '');

      const data = await getDashboardSummaryFromSqlite(
        activeBiz?._id || activeBusinessId,
        activeSalesPointId,
        activeBiz?.business_currency || 'USD',
        period,
        dateRange.from || dateRange.to ? dateRange : undefined
      );
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId, dateRange, period]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const navigateBusiness = (section: BusinessSectionId) => {
    dispatch(setActiveModule('business'));
    dispatch(setActiveBusinessSection(section));
  };

  const visibleCurrencyStats = useMemo(() => {
    if (selectedCurrency === '__all__') return summary.currencyStats;
    return summary.currencyStats.filter((c) => c.currency === selectedCurrency);
  }, [selectedCurrency, summary.currencyStats]);

  const visibleRecentSales = useMemo(() => {
    const base =
      selectedCurrency === '__all__'
        ? summary.recentSales
        : summary.recentSales.filter((s) => s.currency === selectedCurrency);
    return base.slice(0, 8);
  }, [selectedCurrency, summary.recentSales]);

  const visibleSalesCount = useMemo(() => {
    if (selectedCurrency === '__all__') return summary.periodSalesCount;
    return visibleCurrencyStats.reduce((sum, c) => sum + c.salesCount, 0);
  }, [selectedCurrency, summary.periodSalesCount, visibleCurrencyStats]);

  const activeChartCurrency = useMemo(() => {
    if (selectedCurrency !== '__all__') return selectedCurrency;
    return summary.currencyStats[0]?.currency || summary.currency;
  }, [selectedCurrency, summary.currency, summary.currencyStats]);

  const activeChartSeries = useMemo(
    () => summary.dailySeriesByCurrency[activeChartCurrency] || [],
    [activeChartCurrency, summary.dailySeriesByCurrency]
  );

  const countCards = [
    {
      id: 'sales',
      label:
        selectedCurrency === '__all__'
          ? t('sales')
          : `${t('sales')} (${selectedCurrency})`,
      value: String(visibleSalesCount),
      icon: Receipt,
      accent: 'var(--yambi-accent)',
      onClick: () => navigateBusiness('sales'),
    },
    {
      id: 'articles',
      label: t('articles'),
      value: String(summary.totalArticles),
      icon: Package,
      accent: 'var(--yambi-accent-2)',
      onClick: () => navigateBusiness('articles'),
    },
    {
      id: 'reservations',
      label: t('reservations'),
      value: String(summary.pendingReservationsCount),
      icon: ShoppingBag,
      accent: 'var(--yambi-btn-bg)',
      onClick: () => navigateBusiness('reservations'),
    },
    {
      id: 'alerts',
      label: t('low_stock_index'),
      value: String(summary.lowStockCount),
      icon: AlertTriangle,
      accent: summary.lowStockCount > 0 ? 'var(--yambi-error)' : 'var(--yambi-gray)',
      onClick: () => navigateBusiness('inventory'),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Hero Greeting Banner */}
      <YambiCard padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <YambiText
                as="h2"
                size="homeTitle"
                bold
                text={`${t('welcome')}, ${user.user_names || 'Yambi'}`}
              />
              {businessName && (
                <YambiBadge tone="primary">{businessName}</YambiBadge>
              )}
            </div>
            <TextSmallYambi text={formattedToday} />
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDashboard()}
              loading={loading}
            >
              {!loading && <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t('refresh')}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigateBusiness('articles')}
            >
              <Package className="w-3.5 h-3.5" />
              <span>{t('articles')}</span>
            </Button>
            <Button size="sm" onClick={() => navigateBusiness('pos')}>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('new_sale')}</span>
            </Button>
          </div>
        </div>

        {/* Period & Currency Filters */}
        <div
          className="flex items-center justify-between gap-3 flex-wrap pt-3 border-t"
          style={{ borderColor: 'var(--yambi-border)' }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {PERIODS.map((p) => {
                const isCustomRange = Boolean(dateRange.from || dateRange.to);
                return (
                  <Button
                    key={p.id}
                    type="button"
                    size="sm"
                    variant={!isCustomRange && period === p.id ? 'default' : 'secondary'}
                    onClick={() => {
                      setDateRange({ from: '', to: '' });
                      setPeriod(p.id);
                    }}
                  >
                    {t(p.labelKey)}
                  </Button>
                );
              })}
            </div>

            {/* Custom Date Range Picker */}
            <DateRangePicker
              value={dateRange}
              onChange={setDateRange}
              placeholder={t('filter_by_date')}
            />

            {/* Currency Filter DropdownMenu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="outline">
                  <Coins className="w-3.5 h-3.5" />
                  <span>
                    {selectedCurrency === '__all__'
                      ? `${t('currency')}: ${t('all')}`
                      : selectedCurrency}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-52">
                <DropdownMenuItem
                  onSelect={() => setSelectedCurrency('__all__')}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium">{t('all')}</span>
                  {selectedCurrency === '__all__' && (
                    <Check
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-btn-bg)' }}
                    />
                  )}
                </DropdownMenuItem>
                {summary.availableCurrencies.map((cur) => {
                  const fullLabel = t(`${cur.toLowerCase()}_full`, {
                    defaultValue: '',
                  });
                  return (
                    <DropdownMenuItem
                      key={cur}
                      onSelect={() => setSelectedCurrency(cur)}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs truncate">
                        <strong className="font-mono">{cur}</strong>
                        {fullLabel ? ` — ${fullLabel}` : ''}
                      </span>
                      {selectedCurrency === cur && (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--yambi-btn-bg)' }}
                        />
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigateBusiness('reports')}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{t('stats')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </YambiCard>

      {/* Per-Currency Financial Overview (strictly separated by currency, matching Yambi Mobile) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('business_overview')} />
        </div>

        {visibleCurrencyStats.length === 0 ? (
          <YambiCard padding="md" className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <YambiText
                size="normal"
                bold
                className="font-mono"
                text={`0 ${selectedCurrency === '__all__' ? summary.currency : selectedCurrency}`}
              />
              <TextSmallYambi text={t('sales')} />
            </div>
            <Button size="sm" onClick={() => navigateBusiness('pos')}>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('new_sale')}</span>
            </Button>
          </YambiCard>
        ) : (
          <div
            className={`grid grid-cols-1 ${
              visibleCurrencyStats.length > 1 ? 'xl:grid-cols-2' : ''
            } gap-4`}
          >
            {visibleCurrencyStats.map((stat, idx) => {
              const profitPositive = stat.profit >= 0;
              return (
                <motion.div
                  key={stat.currency}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05, duration: 0.22 }}
                >
                  <YambiCard className="flex flex-col gap-4 h-full">
                    {/* Currency Card Header */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center font-mono font-bold text-xs"
                          style={{
                            backgroundColor: 'var(--yambi-like-border)',
                            color: 'var(--yambi-btn-bg)',
                          }}
                        >
                          {stat.currency}
                        </div>
                        <div className="flex flex-col">
                          <YambiText
                            size="big"
                            bold
                            className="font-mono"
                            text={stat.currency}
                          />
                          <TextSmallYambi
                            text={`${stat.salesCount} ${t('sales')} · ${stat.itemsSold} ${t('articles')}`}
                          />
                        </div>
                      </div>

                      <YambiBadge tone={profitPositive ? 'success' : 'error'}>
                        {profitPositive ? '+' : ''}
                        {stat.profitPct}%
                      </YambiBadge>
                    </div>

                    {/* Revenue / Cost / Profit Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div
                        className="rounded-xl p-3 border flex flex-col gap-0.5"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                        }}
                      >
                        <TextSmallYambi text={t('revenue')} />
                        <YambiText
                          size="big"
                          bold
                          className="font-mono"
                          text={`${stat.revenue.toLocaleString()} ${stat.currency}`}
                        />
                      </div>

                      <div
                        className="rounded-xl p-3 border flex flex-col gap-0.5"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                        }}
                      >
                        <TextSmallYambi text={t('total_cost_price')} />
                        <YambiText
                          size="big"
                          bold
                          color="gray"
                          className="font-mono"
                          text={`${stat.cost.toLocaleString()} ${stat.currency}`}
                        />
                      </div>

                      <div
                        className="rounded-xl p-3 border flex flex-col gap-0.5"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: profitPositive
                            ? 'var(--yambi-success)'
                            : 'var(--yambi-error)',
                        }}
                      >
                        <div className="flex items-center gap-1">
                          {profitPositive ? (
                            <TrendingUp
                              className="w-3.5 h-3.5"
                              style={{ color: 'var(--yambi-success)' }}
                            />
                          ) : (
                            <TrendingDown
                              className="w-3.5 h-3.5"
                              style={{ color: 'var(--yambi-error)' }}
                            />
                          )}
                          <TextSmallYambi text={t('total_profit')} />
                        </div>
                        <YambiText
                          size="big"
                          bold
                          color={profitPositive ? 'success' : 'error'}
                          className="font-mono"
                          text={`${stat.profit.toLocaleString()} ${stat.currency}`}
                        />
                      </div>
                    </div>

                    {/* Expenses & Outstanding Debts Strip */}
                    <div
                      className="flex items-center justify-between gap-4 flex-wrap pt-2.5 border-t"
                      style={{ borderColor: 'var(--yambi-border)' }}
                    >
                      <div className="flex items-center gap-2">
                        <TextSmallYambi text={`${t('expenses')}:`} />
                        <YambiText
                          size="small"
                          bold
                          color={stat.expenses > 0 ? 'error' : 'gray'}
                          className="font-mono"
                          text={`${stat.expenses.toLocaleString()} ${stat.currency}`}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <TextSmallYambi text={`${t('outstanding_debts')}:`} />
                        <YambiText
                          size="small"
                          bold
                          color={stat.outstandingDebts > 0 ? 'error' : 'success'}
                          className="font-mono"
                          text={`${stat.outstandingDebts.toLocaleString()} ${stat.currency}`}
                        />
                      </div>
                    </div>
                  </YambiCard>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Recharts Analytics (strictly for the active currency) */}
      {activeChartSeries.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <YambiCard className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="w-4 h-4"
                  style={{ color: 'var(--yambi-btn-bg)' }}
                />
                <TextBigYambi
                  bold
                  text={`${t('revenue')} & ${t('total_profit')}`}
                />
              </div>
              <YambiBadge tone="primary">{activeChartCurrency}</YambiBadge>
            </div>
            <RevenueProfitAreaChart
              data={activeChartSeries}
              currency={activeChartCurrency}
              height={220}
              showProfit
            />
          </YambiCard>

          <YambiCard className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3
                  className="w-4 h-4"
                  style={{ color: 'var(--yambi-accent)' }}
                />
                <TextBigYambi bold text={`${t('revenue')} vs ${t('expenses')}`} />
              </div>
              <YambiBadge tone="primary">{activeChartCurrency}</YambiBadge>
            </div>
            <RevenueVsExpensesBarChart
              data={activeChartSeries}
              currency={activeChartCurrency}
              height={220}
            />
          </YambiCard>
        </div>
      )}

      {/* Operational Count KPIs (Currency-Agnostic) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {countCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04, duration: 0.22 }}
            >
              <YambiCard
                interactive
                onClick={card.onClick}
                className="flex flex-col gap-3 h-full"
              >
                <div className="flex items-center justify-between">
                  <TextSmallYambi text={card.label} numberLines={1} />
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--yambi-like-border)',
                      color: card.accent,
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <TextTitleYambi text={card.value} />
              </YambiCard>
            </motion.div>
          );
        })}
      </div>

      {/* Main Bento Grid: Recent Transactions + Low Stock & Quick Links */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Recent Sales (2 cols on desktop) */}
        <YambiCard className="lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
              <TextBigYambi text={t('sales')} />
              {selectedCurrency !== '__all__' && (
                <YambiBadge tone="primary">{selectedCurrency}</YambiBadge>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateBusiness('sales')}
            >
              <span>{t('overview')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {visibleRecentSales.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-8 flex flex-col items-center justify-center text-center gap-3"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <ShoppingCart
                className="w-8 h-8 opacity-40"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <TextSmallYambi text={t('business_overview')} />
              <Button size="sm" onClick={() => navigateBusiness('pos')}>
                <span>{t('new_sale')}</span>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--yambi-border)]">
              {visibleRecentSales.map((sale) => (
                <SaleRowItem
                  key={sale._id}
                  sale={sale}
                  onSelect={handleSelectSale}
                />
              ))}
            </div>
          )}
        </YambiCard>

        {/* Right Column: Low Stock + Quick Actions */}
        <div className="flex flex-col gap-5">
          <YambiCard className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className="w-4 h-4"
                  style={{ color: 'var(--yambi-accent-2)' }}
                />
                <TextBigYambi text={t('low_stock_index')} />
              </div>
              <YambiBadge
                tone={summary.lowStockCount > 0 ? 'warning' : 'success'}
              >
                {summary.lowStockCount}
              </YambiBadge>
            </div>

            {summary.lowStockItems.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-5 text-center"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <TextSmallYambi text={t('articles')} />
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {summary.lowStockItems.map((item) => (
                  <LowStockRowItem key={item._id} item={item} />
                ))}
              </div>
            )}
          </YambiCard>

          <YambiCard className="flex flex-col gap-3">
            <TextBigYambi text={t('business_services')} />
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => navigateBusiness('reservations')}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span className="truncate">{t('reservations')}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => navigateBusiness('reports')}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="truncate">{t('report')}</span>
              </Button>
            </div>
          </YambiCard>
        </div>
      </div>

      <SaleDetailModal
        sale={selectedSale}
        onClose={() => setSelectedSale(null)}
        onDeleted={() => void loadDashboard()}
      />
    </div>
  );
};

export default HomeDashboardPage;
