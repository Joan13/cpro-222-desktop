import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { DateTime } from 'luxon';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Package,
  Receipt,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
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

export const HomeDashboardPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);

  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_DASHBOARD_SUMMARY);
  const [businessName, setBusinessName] = useState<string>('');
  const [loading, setLoading] = useState(false);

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
        activeBiz?.business_currency || 'USD'
      );
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeSalesPointId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const navigateBusiness = (section: BusinessSectionId) => {
    dispatch(setActiveModule('business'));
    dispatch(setActiveBusinessSection(section));
  };

  const kpiCards = [
    {
      id: 'revenue',
      label: `${t('today')} · ${t('revenue')}`,
      value: `${summary.todayRevenue.toLocaleString()} ${summary.currency}`,
      icon: TrendingUp,
      accent: 'var(--yambi-success)',
      onClick: () => navigateBusiness('reports'),
    },
    {
      id: 'sales',
      label: `${t('today')} · ${t('sales')}`,
      value: String(summary.todaySalesCount),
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
      <YambiCard padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
      </YambiCard>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05, duration: 0.22 }}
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

          {summary.recentSales.length === 0 ? (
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
            <div className="divide-y" style={{ borderColor: 'var(--yambi-border)' }}>
              {summary.recentSales.map((sale) => (
                <div
                  key={sale._id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex flex-col">
                    <YambiText
                      size="normal"
                      weight="semibold"
                      text={sale.item_name || sale.item_id}
                      numberLines={1}
                    />
                    <TextSmallYambi
                      text={`${sale.buyer_name || sale.payment_method || ''} · x${sale.quantity}`}
                      numberLines={1}
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <YambiText
                      size="normal"
                      bold
                      color="success"
                      text={`${sale.total_price.toLocaleString()} ${sale.currency}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </YambiCard>

        {/* Right Column: Low Stock + Quick Actions (future home for Chat/Events widgets) */}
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
                    <YambiBadge tone="error">
                      {item.items_number_stock}
                    </YambiBadge>
                  </div>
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
    </div>
  );
};

export default HomeDashboardPage;
