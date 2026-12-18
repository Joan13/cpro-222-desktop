import { memo } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react';
import { getDateFormat, getHourFormat } from '../../config/Constants';
import type { InventoryMovementWithItem } from '../../db/repositories/businessManagementRepo';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface InventoryMovementRowItemProps {
  movement: InventoryMovementWithItem;
  lang: string;
}

export const InventoryMovementRowItem = memo(function InventoryMovementRowItem({
  movement,
  lang,
}: InventoryMovementRowItemProps) {
  const isSale = movement.movement_type === 'sale';
  const isTransfer = movement.movement_type.startsWith('transfer');
  const Icon = isSale ? ArrowUpRight : isTransfer ? ArrowLeftRight : ArrowDownLeft;
  const tone = isSale ? 'warning' : isTransfer ? 'default' : 'success';

  const dateLabel = movement.createdAt
    ? `${getDateFormat(movement.createdAt, lang, 1)} ${getHourFormat(movement.createdAt, lang)}`
    : '';

  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-like-border)',
            color: isSale
              ? 'var(--yambi-accent-2)'
              : isTransfer
              ? 'var(--yambi-accent)'
              : 'var(--yambi-success)',
          }}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex flex-col">
          <YambiText
            size="normal"
            weight="semibold"
            text={movement.item_name || movement.item_id}
            numberLines={1}
          />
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
