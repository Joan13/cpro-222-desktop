import { memo } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDateFormat, renderCurrency } from '../../config/Constants';
import type { ReservationWithItem } from '../../db/repositories/businessManagementRepo';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface ReservationRowItemProps {
  reservation: ReservationWithItem;
  lang: string;
  onComplete?: (id: string) => void;
  onCancel?: (id: string) => void;
}

const STATUS_TONE: Record<number, 'warning' | 'primary' | 'success' | 'error' | 'default'> = {
  1: 'warning',
  2: 'primary',
  3: 'success',
  4: 'error',
  5: 'default',
};

export const ReservationRowItem = memo(function ReservationRowItem({
  reservation,
  lang,
  onComplete,
  onCancel,
}: ReservationRowItemProps) {
  const { t } = useTranslation();
  const currency = renderCurrency(reservation.currency);
  const canAct = reservation.status === 1 || reservation.status === 2;

  return (
    <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <YambiText
            size="normal"
            bold
            text={reservation.item_name || reservation.item_id}
            numberLines={1}
          />
          <YambiBadge tone={STATUS_TONE[reservation.status] || 'default'}>
            x{reservation.quantity}
          </YambiBadge>
        </div>
        <TextSmallYambi
          text={`${reservation.buyer_name || '-'} ${
            reservation.buyer_phone ? `(${reservation.buyer_phone})` : ''
          }${reservation.createdAt ? ` · ${getDateFormat(reservation.createdAt, lang, 1)}` : ''}`}
          numberLines={1}
        />
      </div>

      <div className="flex items-center gap-4 shrink-0">
        <div className="flex flex-col text-right">
          <YambiText
            size="normal"
            bold
            color="high"
            className="font-mono"
            text={`${reservation.total_amount.toLocaleString()} ${currency}`}
          />
          <TextSmallYambi
            className="font-mono"
            text={`${reservation.deposit_amount.toLocaleString()} / ${reservation.remaining_amount.toLocaleString()} ${currency}`}
          />
        </div>

        {canAct && (
          <div className="flex items-center gap-1.5">
            {onComplete && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title={t('complete_as_sale')}
                onClick={() => onComplete(reservation._id)}
              >
                <CheckCircle2
                  className="w-4 h-4"
                  style={{ color: 'var(--yambi-success)' }}
                />
              </Button>
            )}
            {onCancel && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title={t('cancel')}
                onClick={() => onCancel(reservation._id)}
              >
                <XCircle
                  className="w-4 h-4"
                  style={{ color: 'var(--yambi-error)' }}
                />
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export default ReservationRowItem;
