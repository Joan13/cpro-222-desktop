import { memo } from 'react';
import { motion } from 'framer-motion';
import { Banknote, CreditCard, ShoppingBag, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PaymentBreakdownRow } from '../../db/repositories/reportsRepo';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface PaymentBreakdownRowItemProps {
  row: PaymentBreakdownRow;
}

const METHOD_META: Record<
  string,
  { labelKey: string; icon: typeof Banknote }
> = {
  cash: { labelKey: 'cash', icon: Banknote },
  mobile_money: { labelKey: 'mobile_money', icon: Smartphone },
  card: { labelKey: 'card', icon: CreditCard },
  credit: { labelKey: 'reservations', icon: ShoppingBag },
};

export const PaymentBreakdownRowItem = memo(function PaymentBreakdownRowItem({
  row,
}: PaymentBreakdownRowItemProps) {
  const { t } = useTranslation();
  const meta = METHOD_META[row.method] || METHOD_META.cash;
  const Icon = meta.icon;

  return (
    <div className="flex flex-col gap-1.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            className="w-4 h-4 shrink-0"
            style={{ color: 'var(--yambi-accent)' }}
          />
          <YambiText
            size="small"
            weight="semibold"
            text={t(meta.labelKey)}
            numberLines={1}
          />
          <TextSmallYambi text={`(${row.count})`} />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <YambiText
            size="small"
            bold
            className="font-mono"
            text={`${row.amount.toLocaleString()} ${row.currency}`}
          />
          <TextSmallYambi text={`${row.percentage}%`} className="font-mono w-9 text-right" />
        </div>
      </div>

      <div
        className="w-full h-2 rounded-full overflow-hidden"
        style={{ backgroundColor: 'var(--yambi-like-border)' }}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(2, row.percentage)}%` }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
        />
      </div>
    </div>
  );
});

export default PaymentBreakdownRowItem;
