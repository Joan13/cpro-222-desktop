import { memo, useState } from 'react';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDateFormat,
  renderCurrency,
  resolveItemImageUrl,
} from '../../config/Constants';
import type { ReservationWithItem } from '../../db/repositories/businessManagementRepo';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface ReservationRowItemProps {
  reservation: ReservationWithItem;
  lang: string;
  onSelect?: (reservation: ReservationWithItem) => void;
}

const STATUS_TONE: Record<
  number,
  'warning' | 'primary' | 'success' | 'error' | 'default'
> = {
  1: 'warning',
  2: 'primary',
  3: 'success',
  4: 'error',
  5: 'default',
};

export const ReservationRowItem = memo(function ReservationRowItem({
  reservation,
  lang,
  onSelect,
}: ReservationRowItemProps) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);
  const currency = renderCurrency(reservation.currency);
  const imgUrl = resolveItemImageUrl(reservation.item_image);
  const statusKey = `reservation_status_${reservation.status}`;

  return (
    <div
      onClick={onSelect ? () => onSelect(reservation) : undefined}
      className={`py-3.5 flex items-center justify-between gap-4 flex-wrap ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {/* Article Thumbnail */}
        <div
          className="w-10 h-10 rounded-xl overflow-hidden border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          {imgUrl && !imgFailed ? (
            <img
              src={imgUrl}
              alt={reservation.item_name || ''}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Package
              className="w-4 h-4 opacity-45"
              style={{ color: 'var(--yambi-gray)' }}
            />
          )}
        </div>

        <div className="min-w-0 flex-1 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <YambiText
              size="normal"
              bold
              text={reservation.item_name || reservation.item_id}
              numberLines={1}
            />
            <YambiBadge tone={STATUS_TONE[reservation.status] || 'default'}>
              {t(statusKey)}
            </YambiBadge>
            <YambiBadge tone="default">x{reservation.quantity}</YambiBadge>
          </div>
          <TextSmallYambi
            text={`${reservation.buyer_name || '-'}${
              reservation.buyer_phone ? ` (${reservation.buyer_phone})` : ''
            }${reservation.createdAt ? ` · ${getDateFormat(reservation.createdAt, lang, 1)}` : ''}`}
            numberLines={1}
          />
        </div>
      </div>

      <div className="flex flex-col text-right shrink-0">
        <YambiText
          size="normal"
          bold
          color="high"
          className="font-mono"
          text={`${reservation.total_amount.toLocaleString()} ${currency}`}
        />
        <TextSmallYambi
          className="font-mono"
          text={`${t('deposit_paid')}: ${reservation.deposit_amount.toLocaleString()} · ${t('remaining_balance')}: ${reservation.remaining_amount.toLocaleString()} ${currency}`}
        />
      </div>
    </div>
  );
});

export default ReservationRowItem;
