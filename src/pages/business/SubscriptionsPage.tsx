import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Image as ImageIcon,
  Monitor,
  Package,
  RefreshCw,
  Store,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import SubscriptionRowItem from '../../components/lists/SubscriptionRowItem';
import { Button } from '../../components/ui/button';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { getDateFormat } from '../../config/Constants';
import { getPosArticlesFromSqlite } from '../../db/repositories/posRepo';
import { getSellsPointsFromSqlite } from '../../db/repositories/businessRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import {
  fetchBusinessSubscriptionHistory,
  getBusinessPlanLimits,
  SUBSCRIPTION_PLANS,
} from '../../utils/subscriptionRules';

export const SubscriptionsPage = () => {
  const { t } = useTranslation();
  const { activeBusinessId, business_subscriptions, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [articlesCount, setArticlesCount] = useState(0);
  const [salesPointsCount, setSalesPointsCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    try {
      const [arts, sps] = await Promise.all([
        getPosArticlesFromSqlite(activeBusinessId),
        getSellsPointsFromSqlite(activeBusinessId),
        fetchBusinessSubscriptionHistory(activeBusinessId),
      ]);
      setArticlesCount(arts.length);
      setSalesPointsCount(sps.length);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resolved = useMemo(
    () => getBusinessPlanLimits(activeBusinessId, business_subscriptions || []),
    [activeBusinessId, business_subscriptions]
  );

  const history = useMemo(
    () =>
      (business_subscriptions || [])
        .filter((s) => s.business_id === activeBusinessId)
        .sort(
          (a, b) =>
            (Date.parse(b.createdAt || '') || 0) -
            (Date.parse(a.createdAt || '') || 0)
        ),
    [activeBusinessId, business_subscriptions]
  );

  const articlePct = Math.min(
    100,
    Math.round((articlesCount / Math.max(1, resolved.plan.maxArticles)) * 100)
  );
  const posPct = Math.min(
    100,
    Math.round(
      (salesPointsCount / Math.max(1, resolved.plan.maxPointsOfSale)) * 100
    )
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Header Bar */}
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Crown className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('subscription_plans')} />
          <YambiBadge tone={resolved.isPaidActive ? 'success' : resolved.isExpired ? 'error' : 'default'}>
            {resolved.plan.name}
          </YambiBadge>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={loading}
          onClick={() => void loadData()}
        >
          {!loading && <RefreshCw className="w-3.5 h-3.5" />}
          <span>{t('refresh')}</span>
        </Button>
      </YambiCard>

      {/* Active Plan Status & Usage Quotas */}
      <YambiCard padding="lg" className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 flex-wrap">
              <TextTitleYambi text={resolved.plan.name} />
              {resolved.isPaidActive ? (
                <YambiBadge tone="success">
                  {`${t('active')} · ${resolved.daysRemaining} ${t('days_remaining')}`}
                </YambiBadge>
              ) : resolved.isExpired ? (
                <YambiBadge tone="error">{t('expired')}</YambiBadge>
              ) : (
                <YambiBadge tone="default">{t('current_default')}</YambiBadge>
              )}
            </div>
            <TextSmallYambi
              text={
                resolved.endDateIso
                  ? `${t('expiry_date')}: ${getDateFormat(resolved.endDateIso, lang, 1)}`
                  : t('choose_subscription_plan')
              }
            />
          </div>
          {resolved.isExpired && (
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                borderColor: 'var(--yambi-error)',
                color: 'var(--yambi-error)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{t('plan_limit_reached')}</span>
            </div>
          )}
        </div>

        {/* Quota Progress Bars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div
            className="rounded-2xl border p-3.5 flex flex-col gap-2"
            style={{ backgroundColor: 'var(--yambi-bg)', borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--yambi-gray)' }}>
                <Package className="w-3.5 h-3.5" />
                {t('articles')}
              </span>
              <span
                className="font-mono font-bold"
                style={{
                  color:
                    !resolved.plan.hideArticleLimitVisually &&
                    articlesCount >= resolved.plan.maxArticles
                      ? 'var(--yambi-error)'
                      : 'var(--yambi-text)',
                }}
              >
                {resolved.plan.hideArticleLimitVisually
                  ? `${articlesCount}`
                  : `${articlesCount} / ${resolved.plan.maxArticles}`}
              </span>
            </div>
            {!resolved.plan.hideArticleLimitVisually && (
              <div className="h-2 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${articlePct}%`,
                    backgroundColor:
                      articlesCount >= resolved.plan.maxArticles
                        ? 'var(--yambi-error)'
                        : 'var(--yambi-accent)',
                  }}
                />
              </div>
            )}
          </div>

          <div
            className="rounded-2xl border p-3.5 flex flex-col gap-2"
            style={{ backgroundColor: 'var(--yambi-bg)', borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--yambi-gray)' }}>
                <Store className="w-3.5 h-3.5" />
                {t('sales_point')}
              </span>
              <span
                className="font-mono font-bold"
                style={{
                  color:
                    salesPointsCount >= resolved.plan.maxPointsOfSale
                      ? 'var(--yambi-error)'
                      : 'var(--yambi-text)',
                }}
              >
                {salesPointsCount} / {resolved.plan.maxPointsOfSale}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${posPct}%`,
                  backgroundColor:
                    salesPointsCount >= resolved.plan.maxPointsOfSale
                      ? 'var(--yambi-error)'
                      : 'var(--yambi-accent-2)',
                }}
              />
            </div>
          </div>

          <div
            className="rounded-2xl border p-3.5 flex flex-col gap-2"
            style={{ backgroundColor: 'var(--yambi-bg)', borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5" style={{ color: 'var(--yambi-gray)' }}>
                <ImageIcon className="w-3.5 h-3.5" />
                {t('upload_photo')}
              </span>
              <span className="font-mono font-bold">
                {resolved.plan.imagesAllowed
                  ? `${resolved.plan.maxImagesPerArticle}`
                  : '0'}
              </span>
            </div>
            <TextSmallYambi
              text={
                resolved.plan.imagesAllowed
                  ? t('images_per_article')
                      .replace('{count}', String(resolved.plan.maxImagesPerArticle))
                      .replace('{plural}', resolved.plan.maxImagesPerArticle > 1 ? 's' : '')
                  : t('no_images_allowed')
              }
            />
          </div>
        </div>
      </YambiCard>

      {/* 5 Plans Comparison Grid (Free, Basic, Premium X, Ultimate, Ultimate Plus Desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {SUBSCRIPTION_PLANS.map((plan) => {
          const isCurrent = resolved.plan.id === plan.id;
          return (
            <YambiCard
              key={plan.id}
              className="flex flex-col justify-between gap-4 relative"
              style={{
                borderColor: isCurrent
                  ? 'var(--yambi-success)'
                  : plan.desktopAllowed || plan.mostValuable
                  ? 'var(--yambi-accent)'
                  : 'var(--yambi-border)',
                borderWidth: plan.desktopAllowed || plan.mostValuable || isCurrent ? 2 : 1,
                opacity: plan.id === 0 && !isCurrent ? 0.72 : 1,
              }}
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <TextBigYambi bold text={plan.name} />
                  {isCurrent ? (
                    <YambiBadge tone="success">{t('active')}</YambiBadge>
                  ) : plan.desktopAllowed ? (
                    <YambiBadge tone="primary">
                      <span className="inline-flex items-center gap-1">
                        <Monitor className="w-3 h-3" />
                        {t('desktop_badge')}
                      </span>
                    </YambiBadge>
                  ) : plan.mostValuable ? (
                    <YambiBadge tone="primary">{t('most_valuable_badge')}</YambiBadge>
                  ) : null}
                </div>

                <div className="flex items-baseline gap-1">
                  {plan.priceMonthly > 0 ? (
                    <>
                      <TextTitleYambi
                        text={`$${plan.priceMonthly.toFixed(2)}`}
                        className="font-mono"
                        color="high"
                      />
                      <TextSmallYambi text={t('per_month')} />
                    </>
                  ) : (
                    <YambiText size="big" bold color="gray" text={t('free')} />
                  )}
                </div>

                {plan.includesUltimate && (
                  <TextSmallYambi
                    text={t('includes_ultimate_plus_desktop')}
                    color="high"
                  />
                )}

                <div
                  className="pt-3 border-t flex flex-col gap-2.5 text-sm"
                  style={{ borderColor: 'var(--yambi-border)' }}
                >
                  {plan.desktopAllowed && (
                    <div className="flex items-center gap-2">
                      <Monitor
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                      <YambiText
                        size="small"
                        weight="semibold"
                        text={t('desktop_multi_post_support')}
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    {plan.id === 0 ? (
                      <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
                    )}
                    <YambiText
                      size="small"
                      color={plan.id === 0 ? 'gray' : 'default'}
                      text={t('max_points_of_sale')
                        .replace('{count}', String(plan.maxPointsOfSale))
                        .replace('{plural}', plan.maxPointsOfSale > 1 ? 's' : '')}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {plan.imagesAllowed ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
                    )}
                    <YambiText
                      size="small"
                      color={plan.imagesAllowed ? 'default' : 'gray'}
                      text={
                        plan.imagesAllowed
                          ? t('images_per_article')
                              .replace('{count}', String(plan.maxImagesPerArticle))
                              .replace('{plural}', plan.maxImagesPerArticle > 1 ? 's' : '')
                          : t('no_images_allowed')
                      }
                    />
                  </div>
                  {!plan.hideArticleLimitVisually && (
                    <div className="flex items-center gap-2">
                      {plan.id === 0 ? (
                        <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
                      )}
                      <YambiText
                        size="small"
                        color={plan.id === 0 ? 'gray' : 'default'}
                        text={t('max_articles')
                          .replace('{count}', String(plan.maxArticles))
                          .replace('{plural}', plan.maxArticles > 1 ? 's' : '')}
                      />
                    </div>
                  )}
                </div>
              </div>
            </YambiCard>
          );
        })}
      </div>

      {/* Subscription Payment History */}
      <YambiCard className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <TextBigYambi bold text={t('subscription_history')} />
          <YambiBadge tone="default">{history.length}</YambiBadge>
        </div>

        {history.length === 0 ? (
          <div className="py-10 text-center">
            <TextSmallYambi text={t('subscription_history')} />
          </div>
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {history.map((sub, idx) => (
              <SubscriptionRowItem
                key={sub._id || `${sub.business_id}-${idx}`}
                subscription={sub}
                isCurrentActive={
                  Boolean(resolved.activeSubscription?._id) &&
                  resolved.activeSubscription?._id === sub._id
                }
                lang={lang}
              />
            ))}
          </div>
        )}
      </YambiCard>
    </div>
  );
};

export default SubscriptionsPage;
