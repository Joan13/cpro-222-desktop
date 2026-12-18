import { memo } from 'react';
import { Layers } from 'lucide-react';
import { getDateFormat, getHourFormat } from '../../config/Constants';
import type { GroupedReceiptWithItems } from '../../db/repositories/groupedTransactionsRepo';
import { YambiBadge } from '../ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../ui/YambiText';

interface GroupedReceiptRowItemProps {
  receipt: GroupedReceiptWithItems;
  lang: string;
  onSelect: (receipt: GroupedReceiptWithItems) => void;
}

export const GroupedReceiptRowItem = memo(function GroupedReceiptRowItem({
  receipt,
  lang,
  onSelect,
}: GroupedReceiptRowItemProps) {
  const itemCount = receipt.sales.length || receipt.transactionIds.length;
  const itemsPreview = receipt.sales
    .slice(0, 3)
    .map((s) => `${s.item_name || s.item_id} (x${s.quantity})`)
    .join(', ');
  const moreSuffix = receipt.sales.length > 3 ? ` +${receipt.sales.length - 3}` : '';
  const dateLabel = receipt.createdAt
    ? `${getDateFormat(receipt.createdAt, lang, 1)} ${getHourFormat(receipt.createdAt, lang)}`
    : '';
  const totalsEntries = Object.entries(receipt.totalsMap);

  return (
    <div
      onClick={() => onSelect(receipt)}
      className="py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:opacity-85 transition-opacity"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-like-border)',
            color: 'var(--yambi-btn-bg)',
          }}
        >
          <Layers className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            {receipt.buyer_name && (
              <TextBigYambi
                bold
                text={receipt.buyer_name}
                numberLines={1}
              />
            )}
            {receipt.buyer_name && (
              <span
                className="text-sm font-bold opacity-40"
                style={{ color: 'var(--yambi-gray)' }}
              >
                ·
              </span>
            )}
            <TextBigYambi
              bold
              className="font-mono"
              text={receipt.receipt_number || receipt._id.slice(-8)}
            />
            <YambiBadge tone="primary">{itemCount}</YambiBadge>
          </div>
          <TextSmallYambi
            text={`${itemsPreview}${moreSuffix}${dateLabel ? ` · ${dateLabel}` : ''}`}
            numberLines={1}
          />
        </div>
      </div>

      <div className="flex flex-col items-end shrink-0">
        {totalsEntries.map(([cur, amt]) => (
          <YambiText
            key={cur}
            size="normal"
            bold
            color="success"
            className="font-mono"
            text={`${amt.toLocaleString()} ${cur}`}
          />
        ))}
      </div>
    </div>
  );
});

export default GroupedReceiptRowItem;
