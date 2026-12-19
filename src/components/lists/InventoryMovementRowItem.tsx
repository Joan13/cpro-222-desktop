import { memo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Package,
} from 'lucide-react';
import {
  getDateFormat,
  getHourFormat,
  resolveItemImageUrl,
} from '../../config/Constants';
import type { InventoryMovementWithItem } from '../../db/repositories/businessManagementRepo';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface InventoryMovementRowItemProps {
  movement: InventoryMovementWithItem;
  lang: string;
  onSelect?: (movement: InventoryMovementWithItem) => void;
}

export const InventoryMovementRowItem = memo(function InventoryMovementRowItem({
  movement,
  lang,
  onSelect,
}: InventoryMovementRowItemProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const imgUrl = resolveItemImageUrl(movement.item_image);
  const isSale = movement.movement_type === 'sale';
  const isTransfer = movement.movement_type.startsWith('transfer');
  const Icon = isSale
    ? ArrowUpRight
    : isTransfer
      ? ArrowLeftRight
      : ArrowDownLeft;
  const tone = isSale ? 'warning' : isTransfer ? 'default' : 'success';

  const dateLabel = movement.createdAt
    ? `${getDateFormat(movement.createdAt, lang, 1)} ${getHourFormat(movement.createdAt, lang)}`
    : '';

  return (
    <div
      onClick={onSelect ? () => onSelect(movement) : undefined}
      className={`py-3 flex items-center justify-between gap-4 ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Article Thumbnail */}
        <div
          className="w-10 h-10 rounded-xl overflow-hidden border flex items-center justify-center shrink-0 relative"
          style={{
            backgroundColor: 'var(--yambi-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          {imgUrl && !imgFailed ? (
            <img
              src={imgUrl}
              alt={movement.item_name || ''}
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

        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <Icon
              className="w-3.5 h-3.5 shrink-0"
              style={{
                color: isSale
                  ? 'var(--yambi-accent-2)'
                  : isTransfer
                    ? 'var(--yambi-accent)'
                    : 'var(--yambi-success)',
              }}
            />
            <YambiText
              size="normal"
              weight="semibold"
              text={movement.item_name || movement.item_id}
              numberLines={1}
            />
          </div>
          <TextSmallYambi
            text={`${movement.stock_before} → ${movement.stock_after}${
              movement.reason ? ` · ${movement.reason}` : ''
            }`}
            numberLines={1}
          />
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <YambiBadge tone={tone}>
          {isSale ? `-${movement.quantity}` : `+${movement.quantity}`}
        </YambiBadge>
        <TextSmallYambi text={dateLabel} className="font-mono hidden sm:inline" />
      </div>
    </div>
  );
});

export default InventoryMovementRowItem;
