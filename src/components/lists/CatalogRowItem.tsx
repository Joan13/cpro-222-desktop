import { memo } from 'react';
import { BookOpen, Pencil, Printer, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDateFormat } from '../../config/Constants';
import type { TBusinessCatalog } from '../../db/repositories/catalogsRepo';
import { Button } from '../ui/button';
import { YambiBadge, YambiCard } from '../ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../ui/YambiText';

interface CatalogRowItemProps {
  catalog: TBusinessCatalog;
  lang: string;
  onEdit: (catalog: TBusinessCatalog) => void;
  onPrint: (catalog: TBusinessCatalog) => void;
  onDelete: (catalog: TBusinessCatalog) => void;
}

export const CatalogRowItem = memo(function CatalogRowItem({
  catalog,
  lang,
  onEdit,
  onPrint,
  onDelete,
}: CatalogRowItemProps) {
  const { t } = useTranslation();

  return (
    <YambiCard className="flex flex-col justify-between gap-4">
      <div className="flex items-start gap-3">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--yambi-like-border)',
            color: 'var(--yambi-accent)',
          }}
        >
          <BookOpen className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="flex items-center gap-2 flex-wrap">
            <TextBigYambi bold text={catalog.catalog_name} numberLines={1} />
            <YambiBadge tone="primary">
              {catalog.item_ids.length} {t('articles')}
            </YambiBadge>
          </div>
          {catalog.catalog_description && (
            <TextSmallYambi text={catalog.catalog_description} numberLines={2} />
          )}
          {catalog.updatedAt && (
            <TextSmallYambi text={getDateFormat(catalog.updatedAt, lang, 1)} />
          )}
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-2 pt-3 border-t"
        style={{ borderColor: 'var(--yambi-border)' }}
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="border-[var(--yambi-error)]/40 text-[var(--yambi-error)] hover:bg-[var(--yambi-error)]/10"
          onClick={() => onDelete(catalog)}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit(catalog)}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{t('edit')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onPrint(catalog)}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t('print')}</span>
          </Button>
        </div>
      </div>
    </YambiCard>
  );
});

export default CatalogRowItem;
