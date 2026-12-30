import { useState } from 'react';
import { Building2, Crown, Lock, Monitor, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/button';
import { YambiBadge, YambiCard } from '../ui/YambiCard';
import { TextSmallYambi, TextTitleYambi, YambiText } from '../ui/YambiText';
import {
  fetchBusinessSubscriptionHistory,
  type ResolvedBusinessPlan,
} from '../../utils/subscriptionRules';

interface DesktopAccessGateProps {
  businessId: string;
  businessName?: string;
  planInfo: ResolvedBusinessPlan;
  onViewSubscriptions: () => void;
  onSwitchBusiness: () => void;
}

export const DesktopAccessGate = ({
  businessId,
  businessName,
  planInfo,
  onViewSubscriptions,
  onSwitchBusiness,
}: DesktopAccessGateProps) => {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);

  const handleVerify = async () => {
    if (!businessId || checking) return;
    setChecking(true);
    try {
      await fetchBusinessSubscriptionHistory(businessId);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex items-center justify-center py-10 px-4">
      <YambiCard
        padding="lg"
        className="w-full max-w-lg flex flex-col items-center text-center gap-5"
        style={{ borderColor: 'var(--yambi-accent)', borderWidth: 1.5 }}
      >
        <div className="relative">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--yambi-like-border)',
              color: 'var(--yambi-accent)',
            }}
          >
            <Monitor className="w-8 h-8" />
          </div>
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center absolute -bottom-1 -right-1 border-2"
            style={{
              backgroundColor: 'var(--yambi-card)',
              borderColor: 'var(--yambi-card)',
              color: 'var(--yambi-error)',
            }}
          >
            <Lock className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {businessName && (
              <YambiBadge tone="default">{businessName}</YambiBadge>
            )}
            <YambiBadge tone={planInfo.isExpired ? 'error' : 'warning'}>
              {planInfo.isExpired
                ? `${planInfo.plan.name} · ${t('expired')}`
                : planInfo.plan.name}
            </YambiBadge>
          </div>

          <TextTitleYambi text={t('desktop_ultimate_plus_required_title')} />
          <TextSmallYambi
            text={t('desktop_ultimate_plus_required_desc')}
            className="max-w-md leading-relaxed"
          />
        </div>

        <div
          className="w-full rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-left"
          style={{
            backgroundColor: 'var(--yambi-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown
              className="w-5 h-5 shrink-0"
              style={{ color: 'var(--yambi-accent)' }}
            />
            <div className="min-w-0 flex flex-col">
              <YambiText size="normal" bold text="Ultimate Plus" />
              <TextSmallYambi text={t('includes_ultimate_plus_desktop')} />
            </div>
          </div>
          <div className="shrink-0 text-right">
            <YambiText
              size="big"
              bold
              color="high"
              className="font-mono"
              text="$50.00"
            />
            <TextSmallYambi text={t('per_month')} />
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 flex-wrap w-full pt-1">
          <Button type="button" onClick={onViewSubscriptions}>
            <Crown className="w-4 h-4" />
            <span>{t('subscription_plans')}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            loading={checking}
            onClick={() => void handleVerify()}
          >
            {!checking && <RefreshCw className="w-4 h-4" />}
            <span>{t('verify_subscription')}</span>
          </Button>
          <Button type="button" variant="ghost" onClick={onSwitchBusiness}>
            <Building2 className="w-4 h-4" />
            <span>{t('businesses')}</span>
          </Button>
        </div>
      </YambiCard>
    </div>
  );
};

export default DesktopAccessGate;
