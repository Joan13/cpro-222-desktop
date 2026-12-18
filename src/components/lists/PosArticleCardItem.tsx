import { memo, useState } from 'react';
import { motion } from 'framer-motion';
import { Package, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { renderCurrency, resolveItemImageUrl } from '../../config/Constants';
import type { PosArticleWithPrice } from '../../db/repositories/posRepo';
import { YambiBadge, YambiCard } from '../ui/YambiCard';
import { YambiText } from '../ui/YambiText';

interface PosArticleCardItemProps {
  article: PosArticleWithPrice;
  saleMode: 'retail' | 'wholesale';
  fallbackCurrency: string;
  onAdd: (article: PosArticleWithPrice) => void;
}

export const PosArticleCardItem = memo(function PosArticleCardItem({
  article,
  saleMode,
  fallbackCurrency,
  onAdd,
}: PosArticleCardItemProps) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);

  const imgUrl = resolveItemImageUrl(article.item_image);
  const outOfStock = article.items_number_stock <= 0;
  const lowStock =
    !outOfStock && article.items_number_stock <= article.alert_low_stock;

  const displayPrice =
    saleMode === 'wholesale' && article.wholesale_price > 0
      ? article.wholesale_price
      : article.selling_price;
  const currencyLabel = renderCurrency(article.currency || fallbackCurrency);

  return (
    <motion.div whileTap={outOfStock ? undefined : { scale: 0.97 }}>
      <YambiCard
        padding="sm"
        interactive={!outOfStock}
        onClick={() => !outOfStock && onAdd(article)}
        className={`flex flex-col justify-between gap-3 h-full ${
          outOfStock ? 'opacity-55 cursor-not-allowed' : ''
        }`}
      >
        <div className="flex flex-col gap-2">
          <div
            className="w-full aspect-square rounded-xl overflow-hidden flex items-center justify-center relative"
            style={{ backgroundColor: 'var(--yambi-bg)' }}
          >
            {imgUrl && !imgFailed ? (
              <img
                src={imgUrl}
                alt={article.item_name}
                loading="lazy"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Package
                className="w-7 h-7 opacity-40"
                style={{ color: 'var(--yambi-gray)' }}
              />
            )}
            <div className="absolute top-1.5 right-1.5">
              <YambiBadge
                tone={outOfStock ? 'error' : lowStock ? 'warning' : 'success'}
              >
                {outOfStock ? t('out_of_stock') : article.items_number_stock}
              </YambiBadge>
            </div>
          </div>

          <YambiText
            size="normal"
            weight="semibold"
            text={article.item_name}
            numberLines={2}
          />
        </div>

        <div
          className="flex items-center justify-between gap-1 pt-1 border-t"
          style={{ borderColor: 'var(--yambi-border)' }}
        >
          <YambiText
            size="normal"
            bold
            color="high"
            text={`${displayPrice.toLocaleString()} ${currencyLabel}`}
          />
          {!outOfStock && (
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--yambi-btn-bg)',
                color: 'var(--yambi-btn-fg)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      </YambiCard>
    </motion.div>
  );
});

export default PosArticleCardItem;
