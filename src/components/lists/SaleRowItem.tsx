import { memo, useState } from 'react';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { renderCurrency, resolveItemImageUrl } from '../../config/Constants';
import type { TSale } from '../../types/types';
import { YambiBadge } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface SaleRowItemProps {
  sale: TSale;
  onSelect?: (sale: TSale) => void;
}

export const SaleRowItem = memo(function SaleRowItem({
  sale,
  onSelect,
}: SaleRowItemProps) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);
  const currencyLabel = renderCurrency(sale.currency);
  const imgUrl = resolveItemImageUrl(sale.item_image);
  const isDebt =
    Number(sale.type_sale) === 1 ||
    String(sale.payment_method || '').toLowerCase() === 'credit';

  return (
    <div
      onClick={onSelect ? () => onSelect(sale) : undefined}
      className={`py-3 flex items-center justify-between gap-3 ${
        onSelect ? 'cursor-pointer hover:opacity-85 transition-opacity' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-10 h-10 rounded-xl overflow-hidden border flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          {imgUrl && !imgFailed ? (
            <img
              src={imgUrl}
              alt={sale.item_name || ''}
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
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isDebt && <YambiBadge tone="warning">{t('debt')}</YambiBadge>}
        <YambiText
          size="normal"
          bold
          color={isDebt ? 'high' : 'success'}
          className="font-mono"
          text={`${sale.total_price.toLocaleString()} ${currencyLabel}`}
        />
      </div>
    </div>
  );
});

export default SaleRowItem;
