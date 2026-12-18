import { memo } from 'react';
import type { TItem } from '../../types/types';
import { YambiBadge } from '../ui/YambiCard';
import { YambiText } from '../ui/YambiText';

interface LowStockRowItemProps {
  item: TItem;
  onSelect?: (item: TItem) => void;
}

export const LowStockRowItem = memo(function LowStockRowItem({
  item,
  onSelect,
}: LowStockRowItemProps) {
  return (
    <div
      onClick={onSelect ? () => onSelect(item) : undefined}
      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
      style={{ backgroundColor: 'var(--yambi-bg)' }}
    >
      <YambiText
        size="small"
        weight="medium"
        text={item.item_name}
        numberLines={1}
      />
      <YambiBadge tone="error">{item.items_number_stock}</YambiBadge>
    </div>
  );
});

export default LowStockRowItem;
