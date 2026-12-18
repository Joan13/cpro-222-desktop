import { memo } from 'react';
import { Building2, Check, MapPin, Pencil } from 'lucide-react';
import { renderCurrency } from '../../config/Constants';
import type { TBusiness } from '../../types/types';
import { Button } from '../ui/button';
import { YambiBadge, YambiCard } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface BusinessRowCardProps {
  business: TBusiness;
  isActive: boolean;
  sellsPointsCount: number;
  onActivate: (id: string) => void;
  onEdit: (business: TBusiness) => void;
}

export const BusinessRowCard = memo(function BusinessRowCard({
  business,
  isActive,
  sellsPointsCount,
  onActivate,
  onEdit,
}: BusinessRowCardProps) {
  return (
    <YambiCard
      interactive
      onClick={() => onActivate(business._id)}
      className="flex flex-col justify-between gap-4"
      style={{
        borderColor: isActive ? 'var(--yambi-btn-bg)' : 'var(--yambi-border)',
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: isActive
                ? 'var(--yambi-btn-bg)'
                : 'var(--yambi-like-border)',
              color: isActive ? 'var(--yambi-btn-fg)' : 'var(--yambi-text)',
            }}
          >
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex flex-col">
            <YambiText
              size="big"
              bold
              text={business.business_name}
              numberLines={1}
            />
            {business.business_address && (
              <TextSmallYambi text={business.business_address} numberLines={1} />
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(business);
          }}
        >
          <Pencil className="w-4 h-4" />
        </Button>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t" style={{ borderColor: 'var(--yambi-border)' }}>
        <div className="flex items-center gap-2">
          <YambiBadge tone="default">
            {renderCurrency(business.business_currency || 'USD')}
          </YambiBadge>
          <YambiBadge tone="default">
            <MapPin className="w-3 h-3" />
            <span>{sellsPointsCount}</span>
          </YambiBadge>
        </div>

        {isActive && (
          <YambiBadge tone="primary">
            <Check className="w-3 h-3" />
          </YambiBadge>
        )}
      </div>
    </YambiCard>
  );
});

export default BusinessRowCard;
