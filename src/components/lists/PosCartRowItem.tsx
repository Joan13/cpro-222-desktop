import { memo } from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { renderCurrency } from '../../config/Constants';
import type { TCartItem } from '../../types/types';
import { Button } from '../ui/button';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface PosCartRowItemProps {
  item: TCartItem;
  onUpdateQty: (
    itemId: string,
    saleMode: 'retail' | 'wholesale',
    quantity: number
  ) => void;
  onRemove: (itemId: string, saleMode: 'retail' | 'wholesale') => void;
}

export const PosCartRowItem = memo(function PosCartRowItem({
  item,
  onUpdateQty,
  onRemove,
}: PosCartRowItemProps) {
  const { t } = useTranslation();
  const currencyLabel = renderCurrency(item.currency);
  const lineTotal =
    item.unit_price *
    item.quantity *
    (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.16 }}
      className="rounded-xl p-2.5 border flex items-center justify-between gap-2.5"
      style={{
        backgroundColor: 'var(--yambi-bg)',
        borderColor: 'var(--yambi-border)',
      }}
    >
      <div className="min-w-0 flex-1 flex flex-col">
        <YambiText
          size="small"
          weight="semibold"
          text={item.item_name}
          numberLines={1}
        />
        <TextSmallYambi
          text={`${item.unit_price.toLocaleString()} ${currencyLabel} · ${
            item.sale_mode === 'wholesale'
              ? t('wholesale_quantity')
              : t('retail_quantity')
          }`}
          numberLines={1}
        />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          onClick={() =>
            onUpdateQty(item.item_id, item.sale_mode, item.quantity - 1)
          }
        >
          <Minus className="w-3 h-3" />
        </Button>
        <YambiText
          size="small"
          bold
          text={item.quantity}
          className="w-7 text-center font-mono"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 rounded-lg"
          disabled={item.quantity >= item.max_stock}
          onClick={() =>
            onUpdateQty(item.item_id, item.sale_mode, item.quantity + 1)
          }
        >
          <Plus className="w-3 h-3" />
        </Button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <YambiText
          size="small"
          bold
          text={`${lineTotal.toLocaleString()} ${currencyLabel}`}
          className="font-mono"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 rounded-lg"
          onClick={() => onRemove(item.item_id, item.sale_mode)}
        >
          <Trash2
            className="w-3.5 h-3.5"
            style={{ color: 'var(--yambi-error)' }}
          />
        </Button>
      </div>
    </motion.div>
  );
});

export default PosCartRowItem;
