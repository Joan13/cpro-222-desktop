import { memo } from 'react';
import type { TopArticleRow } from '../../db/repositories/reportsRepo';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface TopArticleRowItemProps {
  article: TopArticleRow;
  rank: number;
}

export const TopArticleRowItem = memo(function TopArticleRowItem({
  article,
  rank,
}: TopArticleRowItemProps) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span
          className="w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0"
          style={{
            backgroundColor:
              rank <= 3 ? 'var(--yambi-btn-bg)' : 'var(--yambi-like-border)',
            color: rank <= 3 ? 'var(--yambi-btn-fg)' : 'var(--yambi-gray)',
          }}
        >
          {rank}
        </span>
        <div className="min-w-0 flex flex-col">
          <YambiText
            size="small"
            weight="semibold"
            text={article.item_name}
            numberLines={1}
          />
          <TextSmallYambi text={`x${article.quantity}`} />
        </div>
      </div>

      <YambiBadge tone="success" className="font-mono">
        {article.revenue.toLocaleString()} {article.currency}
      </YambiBadge>
    </div>
  );
});

export default TopArticleRowItem;
