import apiClient from '../services/api';
import store from '../store/app/store';
import { setBusinessSubscriptions } from '../store/reducers/persistedAppSlice';
import type { TBusinessSubscription } from '../types/types';

export interface SubscriptionPlanDefinition {
  id: number;
  name: string;
  priceMonthly: number;
  maxPointsOfSale: number;
  maxArticles: number;
  imagesAllowed: boolean;
  maxImagesPerArticle: number;
  mostValuable?: boolean;
  /** Plan unlocks Yambi Desktop usage & multi-station support for a business. */
  desktopAllowed?: boolean;
  /** Includes Ultimate features plus desktop multi-station support. */
  includesUltimate?: boolean;
  /** Hide article limit visually in UI while keeping `maxArticles` enforced in the background. */
  hideArticleLimitVisually?: boolean;
}

/**
 * Exact plan definitions matching Yambi Mobile (`BusinessSubscriptionPlans.tsx`) and Backend.
 */
export const SUBSCRIPTION_PLANS: SubscriptionPlanDefinition[] = [
  {
    id: 0,
    name: 'Free',
    priceMonthly: 0,
    maxPointsOfSale: 1,
    maxArticles: 15,
    imagesAllowed: false,
    maxImagesPerArticle: 0,
  },
  {
    id: 1,
    name: 'Basic',
    priceMonthly: 3.99,
    maxPointsOfSale: 2,
    maxArticles: 150,
    imagesAllowed: true,
    maxImagesPerArticle: 1,
  },
  {
    id: 2,
    name: 'Premium X',
    priceMonthly: 9.99,
    maxPointsOfSale: 5,
    maxArticles: 400,
    imagesAllowed: true,
    maxImagesPerArticle: 3,
    mostValuable: true,
  },
  {
    id: 3,
    name: 'Ultimate',
    priceMonthly: 19.99,
    maxPointsOfSale: 10,
    maxArticles: 3000,
    imagesAllowed: true,
    maxImagesPerArticle: 5,
  },
  {
    id: 4,
    name: 'Ultimate Plus',
    priceMonthly: 50,
    maxPointsOfSale: 10,
    maxArticles: 3000,
    imagesAllowed: true,
    maxImagesPerArticle: 5,
    desktopAllowed: true,
    includesUltimate: true,
    hideArticleLimitVisually: true,
  },
];

export const getPlanDefinition = (planId: number): SubscriptionPlanDefinition => {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[0];
};

export interface ResolvedBusinessPlan {
  plan: SubscriptionPlanDefinition;
  activeSubscription: TBusinessSubscription | null;
  latestSubscription: TBusinessSubscription | null;
  isPaidActive: boolean;
  /** True only when the business has an active paid plan with Desktop support (Ultimate Plus). */
  hasDesktopAccess: boolean;
  isExpired: boolean;
  daysRemaining: number;
  endDateIso: string;
}

/**
 * Resolves the active subscription and exact plan limits for a business.
 * Mirrors Yambi Mobile (`BusinessItems.tsx`, `NewSalesPoint.tsx`, `EditBusinessItem.tsx`):
 * - Only subscriptions with `payment_status === 1` and `subscription_end_date >= now` are active.
 * - If no active paid subscription exists, strictly falls back to Plan 0 (Free):
 *   1 POS max, 15 articles max, 0 images allowed.
 */
export const getBusinessPlanLimits = (
  businessId: string | null | undefined,
  subscriptions: TBusinessSubscription[] = []
): ResolvedBusinessPlan => {
  if (!businessId) {
    return {
      plan: SUBSCRIPTION_PLANS[0],
      activeSubscription: null,
      latestSubscription: null,
      isPaidActive: false,
      hasDesktopAccess: false,
      isExpired: false,
      daysRemaining: 0,
      endDateIso: '',
    };
  }

  const now = Date.now();
  const bizSubs = subscriptions
    .filter((sub) => sub.business_id === businessId)
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
    );

  const activeSub =
    bizSubs.find((sub) => {
      if (Number(sub.payment_status ?? 0) !== 1) return false;
      const endStr = sub.subscription_end_date || sub.expires_at || '';
      if (!endStr) return false;
      const endMs = Date.parse(endStr);
      if (Number.isNaN(endMs)) return false;
      return endMs >= now;
    }) || null;

  const latestPaidSub =
    bizSubs.find((sub) => Number(sub.payment_status ?? 0) === 1) || bizSubs[0] || null;

  if (activeSub) {
    const planId = Number(activeSub.subscription_plan ?? 0);
    const plan = getPlanDefinition(planId);
    const endStr = activeSub.subscription_end_date || activeSub.expires_at || '';
    const endMs = Date.parse(endStr);
    const daysRemaining = Number.isNaN(endMs)
      ? 0
      : Math.max(0, Math.ceil((endMs - now) / (1000 * 60 * 60 * 24)));

    const isPaidActive = plan.id > 0;
    return {
      plan,
      activeSubscription: activeSub,
      latestSubscription: activeSub,
      isPaidActive,
      hasDesktopAccess: isPaidActive && Boolean(plan.desktopAllowed),
      isExpired: false,
      daysRemaining,
      endDateIso: endStr,
    };
  }

  // Check if user previously had a paid subscription that has now expired
  const hadExpiredPaid = Boolean(
    latestPaidSub &&
      Number(latestPaidSub.subscription_plan ?? 0) > 0 &&
      Number(latestPaidSub.payment_status ?? 0) === 1
  );

  return {
    plan: SUBSCRIPTION_PLANS[0],
    activeSubscription: null,
    latestSubscription: latestPaidSub,
    isPaidActive: false,
    hasDesktopAccess: false,
    isExpired: hadExpiredPaid,
    daysRemaining: 0,
    endDateIso: latestPaidSub?.subscription_end_date || '',
  };
};

/**
 * Returns the Set of unlocked item `_id`s allowed under the active plan.
 * Items beyond `maxArticles` are locked until the plan is upgraded/renewed.
 */
export const getUnlockedItemIds = <T extends { _id: string }>(
  items: T[],
  maxArticles: number
): Set<string> => {
  return new Set(items.slice(0, Math.max(0, maxArticles)).map((i) => i._id));
};

/**
 * Returns the Set of unlocked sales point `_id`s allowed under the active plan.
 */
export const getUnlockedSalesPointIds = <T extends { _id: string }>(
  salesPoints: T[],
  maxPointsOfSale: number
): Set<string> => {
  return new Set(salesPoints.slice(0, Math.max(0, maxPointsOfSale)).map((s) => s._id));
};

/**
 * Normalizes a raw backend subscription document into `TBusinessSubscription`.
 */
export const normalizeSubscriptionRecord = (
  raw: Record<string, unknown>,
  fallbackBusinessId = ''
): TBusinessSubscription => ({
  _id: String(raw._id || ''),
  business_id: String(raw.business_id || fallbackBusinessId),
  phone_number: String(raw.phone_number || ''),
  amount: Number(raw.amount ?? 0),
  currency: String(raw.currency || 'usd'),
  subscription_plan: Number(raw.subscription_plan ?? 0),
  subscription_type: Number(raw.subscription_type ?? 1),
  payment_type: Number(raw.payment_type ?? 0),
  payment_status: Number(raw.payment_status ?? 0),
  subscription_start_date: String(raw.subscription_start_date || ''),
  subscription_end_date: String(raw.subscription_end_date || ''),
  plan_name: raw.plan_name ? String(raw.plan_name) : undefined,
  is_active: Boolean(raw.is_active),
  is_expired: Boolean(raw.is_expired),
  createdAt: String(raw.createdAt || ''),
  updatedAt: String(raw.updatedAt || ''),
});

/**
 * Fetches live subscription history for a business from `/yambi/API/get_business_subscription_history`
 * and merges it cleanly into Redux `persisted_app.business_subscriptions`.
 */
export const fetchBusinessSubscriptionHistory = async (
  businessId: string
): Promise<TBusinessSubscription[]> => {
  if (!businessId) return [];
  try {
    const res = await apiClient.post(
      '/yambi/API/get_business_subscription_history',
      { business_id: businessId },
      { timeout: 12000 }
    );
    if (res.data?.success !== '1' || !Array.isArray(res.data?.subscriptions)) {
      return [];
    }
    const fetched = (res.data.subscriptions as Record<string, unknown>[]).map((s) =>
      normalizeSubscriptionRecord(s, businessId)
    );

    const existing = store.getState().persisted_app.business_subscriptions || [];
    const otherBusinesses = existing.filter((s) => s.business_id !== businessId);
    store.dispatch(setBusinessSubscriptions([...otherBusinesses, ...fetched]));
    return fetched;
  } catch (err) {
    console.warn('[subscriptionRules] fetchBusinessSubscriptionHistory failed:', err);
    return [];
  }
};
