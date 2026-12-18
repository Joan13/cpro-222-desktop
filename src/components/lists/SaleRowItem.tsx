import { memo } from 'react';
import { renderCurrency } from '../../config/Constants';
import type { TSale } from '../../types/types';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface SaleRowItemProps {
  sale: TSale;
  onSelect?: (sale: TSale) => void;
}

export const SaleRowItem = memo(function SaleRowItem({
  sale,
  onSelect,
}: SaleRowItemProps) {
  const currencyLabel = renderCurrency(sale.currency);

  return (
    <div
      onClick={onSelect ? () => onSelect(sale) : undefined}
      className={`py-3 flex items-center justify-between gap-3 ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
    >
      <div className="min-w-0 flex flex-col">
        <YambiText
          size="normal"
          weight="semibold"
          text={sale.item_name || sale.item_id}
          numberLines={1}
        />
        <TextSmallYambi
          text={`${sale.buyer_name || sale.payment_method || ''} · x${sale.quantity}`}
          numberLines={1}
        />
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <YambiText
          size="normal"
          bold
          color="success"
          className="font-mono"
          text={`${sale.total_price.toLocaleString()} ${currencyLabel}`}
        />
      </div>
    </div>
  );
});

export default SaleRowItem;
