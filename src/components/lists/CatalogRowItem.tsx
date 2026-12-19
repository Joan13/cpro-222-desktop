import { memo } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { getDateFormat } from '../../config/Constants';
import type { TBusinessCatalog } from '../../db/repositories/catalogsRepo';
import {
  getCatalogColorThemeById,
  getCatalogStyleById,
} from '../../pages/business/catalog/catalogTemplates';
import { getCatalogStyleIcon } from '../business/catalog/CatalogStyleIcon';
import { YambiCard } from '../ui/YambiCard';
import { TextSmallYambi, YambiText } from '../ui/YambiText';

interface CatalogRowItemProps {
  catalog: TBusinessCatalog;
  previewImageUrl?: string | null;
  salesPointName?: string;
  lang: string;
  onOpen: (catalog: TBusinessCatalog) => void;
}

export const CatalogRowItem = memo(function CatalogRowItem({
  catalog,
  previewImageUrl,
  salesPointName,
  lang,
  onOpen,
}: CatalogRowItemProps) {
  const styleMeta = getCatalogStyleById(catalog.style_id);
  const colorTheme = getCatalogColorThemeById(catalog.color_theme_id);
  const StyleIcon = getCatalogStyleIcon(styleMeta.icon);

  return (
    <YambiCard
      interactive
      padding="sm"
      onClick={() => onOpen(catalog)}
      className="flex items-center gap-3.5"
    >
      {/* Thumbnail + Tinted Style Icon Badge */}
      <div
        className="relative w-14 h-14 rounded-2xl overflow-hidden flex items-center justify-center shrink-0"
        style={{
          backgroundColor: `${colorTheme.primary}18`,
          border: `1.5px solid ${colorTheme.primary}45`,
        }}
      >
        {previewImageUrl ? (
          <img
            src={previewImageUrl}
            alt={catalog.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <StyleIcon
            className="w-6 h-6"
            style={{ color: colorTheme.primary }}
          />
        )}
        <span
          className="absolute bottom-1 right-1 w-5 h-5 rounded-md flex items-center justify-center shadow"
          style={{
            backgroundColor: colorTheme.primary,
            color: colorTheme.badgeText,
          }}
        >
          <StyleIcon className="w-3 h-3" />
        </span>
      </div>

      {/* Main Info */}
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <YambiText
            size="normal"
            bold
            text={catalog.title}
            numberLines={1}
          />
          <span
            className="text-[11px] font-bold px-2 py-0.5 rounded-lg border shrink-0 font-mono"
            style={{
              backgroundColor: `${colorTheme.primary}1A`,
              borderColor: `${colorTheme.primary}40`,
              color: colorTheme.primary,
            }}
          >
            {catalog.item_ids.length} art.
          </span>
        </div>

        {catalog.subtitle && (
          <TextSmallYambi text={catalog.subtitle} numberLines={1} />
        )}

        <div className="flex items-center gap-2 flex-wrap mt-0.5">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] px-2 py-0.5 rounded-md border"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              borderColor: 'var(--yambi-border)',
              color: 'var(--yambi-gray)',
            }}
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: colorTheme.primary }}
            />
            {styleMeta.name}
          </span>

          {salesPointName && (
            <span
              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md border max-w-[140px] truncate"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
                color: 'var(--yambi-gray)',
              }}
            >
              <MapPin className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{salesPointName}</span>
            </span>
          )}

          {(catalog.updatedAt || catalog.createdAt) && (
            <TextSmallYambi
              className="text-[11px]"
              text={getDateFormat(catalog.updatedAt || catalog.createdAt, lang, 1)}
            />
          )}
        </div>
      </div>

      <ChevronRight
        className="w-4 h-4 shrink-0"
        style={{ color: 'var(--yambi-gray)' }}
      />
    </YambiCard>
  );
});

export default CatalogRowItem;
