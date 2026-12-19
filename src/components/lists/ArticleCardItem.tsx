import { memo, useState } from 'react';
import { Images, Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { renderCurrency, resolveItemImageUrls } from '../../config/Constants';
import { translateItemCategory } from '../../lang/categories';
import type { PosArticleWithPrice } from '../../db/repositories/posRepo';
import { YambiBadge, YambiCard } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface ArticleCardItemProps {
  article: PosArticleWithPrice;
  onSelect?: (article: PosArticleWithPrice) => void;
}

export const ArticleCardItem = memo(function ArticleCardItem({
  article,
  onSelect,
}: ArticleCardItemProps) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);

  const imageUrls = resolveItemImageUrls(article.item_image);
  const imgUrl = imageUrls[0] || '';
  const currencyLabel = renderCurrency(article.currency);
  const outOfStock = article.items_number_stock <= 0;
  const lowStock =
    !outOfStock && article.items_number_stock <= article.alert_low_stock;

  return (
    <YambiCard
      padding="sm"
      interactive={Boolean(onSelect)}
      onClick={onSelect ? () => onSelect(article) : undefined}
      className="flex flex-col gap-3"
    >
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
            className="w-8 h-8 opacity-40"
            style={{ color: 'var(--yambi-gray)' }}
          />
        )}
        <div className="absolute top-2 right-2">
          <YambiBadge
            tone={outOfStock ? 'error' : lowStock ? 'warning' : 'success'}
          >
            {outOfStock ? t('out_of_stock') : `${article.items_number_stock}`}
          </YambiBadge>
        </div>
        {imageUrls.length > 1 && (
          <div className="absolute bottom-2 right-2">
            <YambiBadge tone="default" className="bg-black/65 text-white backdrop-blur-xs">
              <Images className="w-3 h-3" />
              <span>{imageUrls.length}</span>
            </YambiBadge>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <YambiText
          size="normal"
          bold
          text={article.item_name}
          numberLines={2}
        />
        {article.item_category && (
          <TextSmallYambi
            text={translateItemCategory(t, article.item_category)}
            numberLines={1}
          />
        )}
      </div>

      <div
        className="flex items-center justify-between pt-2 border-t"
        style={{ borderColor: 'var(--yambi-border)' }}
      >
        <div className="flex flex-col">
          <TextSmallYambi text={t('retail_quantity')} />
          <YambiText
            size="normal"
            bold
            color="high"
            text={`${article.selling_price.toLocaleString()} ${currencyLabel}`}
          />
        </div>
        {article.wholesale_price > 0 && (
          <div className="flex flex-col text-right">
            <TextSmallYambi text={t('wholesale_quantity')} />
            <YambiText
              size="small"
              weight="semibold"
              text={`${article.wholesale_price.toLocaleString()} ${currencyLabel}`}
            />
          </div>
        )}
      </div>
    </YambiCard>
  );
});

export default ArticleCardItem;
