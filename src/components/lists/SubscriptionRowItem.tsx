import { memo } from 'react';
import { CheckCircle2, Clock, Crown, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDateFormat } from '../../config/Constants';
import type { TBusinessSubscription } from '../../types/types';
import { getPlanDefinition } from '../../utils/subscriptionRules';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface SubscriptionRowItemProps {
  subscription: TBusinessSubscription;
  isCurrentActive: boolean;
  lang: string;
}

export const SubscriptionRowItem = memo(function SubscriptionRowItem({
  subscription,
  isCurrentActive,
  lang,
}: SubscriptionRowItemProps) {
  const { t } = useTranslation();
  const plan = getPlanDefinition(Number(subscription.subscription_plan ?? 0));
  const status = Number(subscription.payment_status ?? 0);
  const endDate = subscription.subscription_end_date || subscription.expires_at || '';
  const startDate = subscription.subscription_start_date || subscription.createdAt || '';
  const isExpired = endDate ? Date.parse(endDate) < Date.now() : false;

  const statusTone =
    status === 1
      ? isCurrentActive
        ? 'success'
        : isExpired
        ? 'default'
        : 'primary'
      : status === 0
      ? 'warning'
      : 'error';

  const statusLabel =
    status === 1
      ? isCurrentActive
        ? t('active')
        : isExpired
        ? t('expired')
        : t('paid')
      : status === 0
      ? '...'
      : t('error');

  const StatusIcon =
    status === 1 ? CheckCircle2 : status === 0 ? Clock : XCircle;

  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: isCurrentActive
              ? 'rgba(16, 185, 129, 0.14)'
              : 'var(--yambi-like-border)',
            color: isCurrentActive ? 'var(--yambi-success)' : 'var(--yambi-accent)',
          }}
        >
          <Crown className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <YambiText
              size="normal"
              weight="semibold"
              text={subscription.plan_name || plan.name}
            />
            <YambiBadge tone={statusTone}>
              <span className="inline-flex items-center gap-1">
                <StatusIcon className="w-3 h-3" />
                {statusLabel}
              </span>
            </YambiBadge>
          </div>
          <TextSmallYambi
            text={`${startDate ? getDateFormat(startDate, lang, 1) : ''}${
              endDate ? ` → ${getDateFormat(endDate, lang, 1)}` : ''
            }`}
            numberLines={1}
          />
        </div>
      </div>

      <div className="text-right shrink-0">
        <YambiText
          size="normal"
          bold
          className="font-mono"
          text={`$${Number(subscription.amount || 0).toFixed(2)} ${(
            subscription.currency || 'USD'
          ).toUpperCase()}`}
        />
      </div>
    </div>
  );
});

export default SubscriptionRowItem;
