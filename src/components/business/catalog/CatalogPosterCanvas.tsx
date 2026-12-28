import { type CSSProperties, type RefObject } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import yambiLogo from '../../../assets/logo_icon.png';
import { resolveMediaUrl } from '../../../config/Constants';
import {
  formatCatalogPrice,
  getCatalogStyleById,
  type TCatalogColorTheme,
  type TCatalogResolvedArticle,
  type TCatalogStyleId,
} from '../../../pages/business/catalog/catalogTemplates';
import type { TBusiness, TSellsPoint } from '../../../types/types';

interface CatalogPosterCanvasProps {
  business: TBusiness;
  salesPoint?: TSellsPoint | null;
  title: string;
  subtitle?: string;
  styleId: TCatalogStyleId;
  colorTheme: TCatalogColorTheme;
  articles: TCatalogResolvedArticle[];
  showPrices: boolean;
  showDiscounts: boolean;
  showDescriptions: boolean;
  showVariants: boolean;
  showPosInfo: boolean;
  showQrCode: boolean;
  qrRef?: RefObject<HTMLDivElement | null>;
}

export const CatalogPosterCanvas = ({
  business,
  salesPoint,
  title,
  subtitle,
  styleId,
  colorTheme,
  articles,
  showPrices,
  showDiscounts,
  showDescriptions,
  showVariants,
  showPosInfo,
  showQrCode,
  qrRef,
}: CatalogPosterCanvasProps) => {
  const { t } = useTranslation();
  const styleMeta = getCatalogStyleById(styleId);
  const isSingle = articles.length === 1;
  const publicUrl =
    isSingle && articles[0]?.article?._id
      ? `https://app.yambi.net/item/${articles[0].article._id}`
      : `https://app.yambi.net/business/${business._id}`;

  const posName = salesPoint?.sells_point_name || '';
  const posAddress =
    salesPoint?.sells_point_address || business.business_address || '';
  const primaryPhone =
    salesPoint?.sells_point_phone || business.business_phone || '';
  const primaryEmail = business.business_email || '';
  const businessLogoUrl = business.business_logo
    ? resolveMediaUrl(business.business_logo)
    : '';

  const isGradient = styleId === 'social_gradient' || styleId === 'promo_flash';
  const isList = styleId === 'pro_pricelist';
  const isCompact3 = styleId === 'compact_showcase';
  const isHeroFirst =
    styleId === 'hero_spotlight' || styleId === 'modern_bento' || isSingle;
  const isZigZag = styleId === 'split_zigzag';
  const isCinema = styleId === 'full_bleed_overlay';
  const isBrutalist = styleId === 'neo_brutalist';
  const isLuxury = styleId === 'luxury_editorial';
  const isSwiss = styleId === 'minimal_swiss';
  const isArch = styleId === 'boutique_arch';
  const isPolaroid = styleId === 'polaroid_studio';
  const isBusinessCard = styleId === 'business_card_showcase';
  const brutalBorder = colorTheme.isDark ? '#F8FAFC' : '#0F172A';

  const bgStyle: CSSProperties = {
    background:
      styleId === 'promo_flash'
        ? 'linear-gradient(135deg, #DC2626, #7C2D12)'
        : isGradient
        ? `linear-gradient(135deg, ${colorTheme.primary}, ${colorTheme.secondary})`
        : isCinema
        ? '#090B10'
        : isPolaroid
        ? colorTheme.isDark
          ? '#1E2430'
          : '#F3EFE6'
        : colorTheme.background,
    color: isCinema ? '#FFFFFF' : colorTheme.text,
  };

  const renderVariants = (art: TCatalogResolvedArticle, centered = false, onDark = false) => {
    if (!showVariants || (art.colors.length === 0 && art.sizes.length === 0)) return null;
    return (
      <div
        className={`flex items-center flex-wrap gap-1.5 mt-2 ${
          centered ? 'justify-center' : ''
        }`}
      >
        {art.colors.slice(0, 5).map((c, i) => (
          <span
            key={`${c}-${i}`}
            className="w-3.5 h-3.5 rounded-full inline-block border"
            style={{
              backgroundColor: c,
              borderColor: onDark ? 'rgba(255,255,255,0.5)' : colorTheme.border,
            }}
          />
        ))}
        {art.sizes.slice(0, 5).map((s, i) => (
          <span
            key={`${s}-${i}`}
            className="text-[10px] font-bold px-1.5 py-0.5 rounded-md border"
            style={{
              color: onDark ? '#fff' : colorTheme.primary,
              backgroundColor: onDark
                ? 'rgba(255,255,255,0.18)'
                : `${colorTheme.primary}15`,
              borderColor: onDark
                ? 'rgba(255,255,255,0.35)'
                : `${colorTheme.primary}35`,
            }}
          >
            {s}
          </span>
        ))}
      </div>
    );
  };

  const renderPrice = (art: TCatalogResolvedArticle, centered = false) => {
    if (!showPrices) return null;
    return (
      <div
        className={`flex items-baseline gap-2 mt-1.5 flex-wrap ${
          centered ? 'justify-center' : ''
        }`}
      >
        <span
          className="text-base font-extrabold font-mono"
          style={
            isBrutalist
              ? {
                  backgroundColor: '#FDE047',
                  color: '#0F172A',
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1.5px solid #0F172A',
                }
              : {
                  color:
                    styleId === 'promo_flash' ? '#F43F5E' : colorTheme.primary,
                }
          }
        >
          {formatCatalogPrice(art.finalPrice)} {art.currencySymbol}
        </span>
        {showDiscounts && art.hasDiscount && (
          <span
            className="text-xs line-through font-mono"
            style={{ color: colorTheme.subtext }}
          >
            {formatCatalogPrice(art.originalPrice)} {art.currencySymbol}
          </span>
        )}
      </div>
    );
  };

  const renderDiscountBadge = (art: TCatalogResolvedArticle) => {
    if (!showDiscounts || !art.hasDiscount) return null;
    return (
      <span className="absolute top-2 left-2 bg-red-500 text-white text-[11px] font-extrabold px-2 py-0.5 rounded-lg shadow">
        -{art.discountPercent}%
      </span>
    );
  };

  const renderPhoto = (
    art: TCatalogResolvedArticle,
    heightPx: number,
    radiusCss: string
  ) => (
    <div
      className="relative w-full overflow-hidden"
      style={{
        height: heightPx,
        borderRadius: radiusCss,
        backgroundColor: `${colorTheme.primary}14`,
      }}
    >
      {art.imageUrl ? (
        <img
          src={art.imageUrl}
          alt={art.article.item_name}
          crossOrigin="anonymous"
          className="w-full h-full object-cover"
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center font-extrabold text-2xl"
          style={{ color: colorTheme.primary }}
        >
          {art.article.item_name.slice(0, 2).toUpperCase()}
        </div>
      )}
      {renderDiscountBadge(art)}
    </div>
  );

  const renderQrBlock = (size = 76) => {
    if (!showQrCode) return null;
    return (
      <div
        ref={qrRef}
        className="p-1.5 rounded-xl bg-white border shrink-0 leading-none"
        style={{ borderColor: colorTheme.border }}
      >
        <QRCodeSVG
          value={publicUrl}
          size={size}
          level="M"
          bgColor="#ffffff"
          fgColor="#111111"
          imageSettings={{
            src: yambiLogo,
            height: 18,
            width: 18,
            excavate: true,
          }}
        />
      </div>
    );
  };

  const gridClass =
    isList || isZigZag || isCinema
      ? 'grid-cols-1'
      : isCompact3
      ? 'grid-cols-3'
      : 'grid-cols-2';

  const padIdx = (idx: number) => String(idx + 1).padStart(2, '0');

  return (
    <div className="rounded-2xl p-4 shadow-md" style={bgStyle}>
      {/* Header Card */}
      <div
        className="rounded-2xl px-4 py-3 mb-4 flex items-center justify-between gap-3 flex-wrap"
        style={{
          backgroundColor: colorTheme.card,
          border: `1.5px solid ${colorTheme.primary}45`,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {businessLogoUrl ? (
            <img
              src={businessLogoUrl}
              alt={business.business_name}
              crossOrigin="anonymous"
              className="w-11 h-11 rounded-full object-cover shrink-0"
              style={{ border: `2px solid ${colorTheme.primary}` }}
            />
          ) : (
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center font-extrabold text-sm shrink-0"
              style={{
                backgroundColor: `${colorTheme.primary}1A`,
                border: `2px solid ${colorTheme.primary}`,
                color: colorTheme.primary,
              }}
            >
              {(business.business_name || 'Y').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div
              className="text-[10px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: colorTheme.primary }}
            >
              {business.business_name} • {styleMeta.name}
            </div>
            <div
              className="text-base font-extrabold leading-tight truncate"
              style={{ color: colorTheme.text }}
            >
              {title || business.business_name}
            </div>
            {subtitle && (
              <div
                className="text-[11px] mt-0.5 truncate"
                style={{ color: colorTheme.subtext }}
              >
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isBusinessCard && renderQrBlock(52)}
          <span
            className="text-[10px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap"
            style={{
              backgroundColor: colorTheme.primary,
              color: colorTheme.badgeText,
            }}
          >
            {articles.length} {t('articles').toUpperCase()}
          </span>
        </div>
      </div>

      {/* Articles Body */}
      <div className={`grid ${gridClass} gap-2.5`}>
        {articles.map((art, index) => {
          const isHero =
            (isHeroFirst && index === 0) ||
            (styleId === 'magazine_lookbook' && index % 3 === 0);
          const spanClass =
            isHero && !isList && !isCompact3 && !isZigZag && !isCinema
              ? 'col-span-full'
              : '';
          const imgHeight = isHero ? 185 : isCompact3 ? 92 : 128;

          if (isList && !isSingle) {
            return (
              <div
                key={art.article._id}
                className="flex items-center gap-3.5 p-3 rounded-2xl border"
                style={{
                  backgroundColor: colorTheme.card,
                  borderColor: colorTheme.border,
                }}
              >
                <div className="relative w-20 h-20 rounded-xl overflow-hidden shrink-0">
                  {art.imageUrl ? (
                    <img
                      src={art.imageUrl}
                      alt={art.article.item_name}
                      crossOrigin="anonymous"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-extrabold"
                      style={{
                        backgroundColor: `${colorTheme.primary}15`,
                        color: colorTheme.primary,
                      }}
                    >
                      {art.article.item_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  {renderDiscountBadge(art)}
                </div>
                <div className="flex-1 min-w-0">
                  <div
                    className="text-sm font-bold truncate"
                    style={{ color: colorTheme.text }}
                  >
                    {art.article.item_name}
                  </div>
                  {showDescriptions && art.description && (
                    <div
                      className="text-xs line-clamp-2 mt-0.5"
                      style={{ color: colorTheme.subtext }}
                    >
                      {art.description}
                    </div>
                  )}
                  {renderVariants(art)}
                </div>
                <div className="text-right shrink-0">{renderPrice(art)}</div>
              </div>
            );
          }

          if (isZigZag || (styleId === 'magazine_lookbook' && index % 3 === 0)) {
            const reverse = isZigZag && index % 2 === 1;
            return (
              <div
                key={art.article._id}
                className={`flex flex-row ${
                  reverse ? 'flex-row-reverse' : ''
                } rounded-2xl overflow-hidden border col-span-full`}
                style={{
                  backgroundColor: colorTheme.card,
                  borderColor: colorTheme.border,
                }}
              >
                <div className="relative w-[44%] min-h-[138px] shrink-0">
                  {art.imageUrl ? (
                    <img
                      src={art.imageUrl}
                      alt={art.article.item_name}
                      crossOrigin="anonymous"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center font-extrabold text-2xl"
                      style={{
                        backgroundColor: `${colorTheme.primary}15`,
                        color: colorTheme.primary,
                      }}
                    >
                      {art.article.item_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  {renderDiscountBadge(art)}
                </div>
                <div className="flex-1 p-5 flex flex-col justify-center">
                  <span
                    className="self-start text-[11px] font-extrabold px-2 py-0.5 rounded-md mb-2"
                    style={{
                      backgroundColor: `${colorTheme.primary}18`,
                      color: colorTheme.primary,
                    }}
                  >
                    #{padIdx(index)}
                  </span>
                  <div
                    className="text-lg font-extrabold"
                    style={{ color: colorTheme.text }}
                  >
                    {art.article.item_name}
                  </div>
                  {showDescriptions && art.description && (
                    <div
                      className="text-xs mt-1 line-clamp-3"
                      style={{ color: colorTheme.subtext }}
                    >
                      {art.description}
                    </div>
                  )}
                  {renderPrice(art)}
                  {renderVariants(art)}
                </div>
              </div>
            );
          }

          if (isCinema || styleId === 'social_gradient') {
            return (
              <div
                key={art.article._id}
                className="relative rounded-2xl overflow-hidden border"
                style={{
                  height: isCinema ? 190 : 170,
                  borderColor: 'rgba(255,255,255,0.22)',
                }}
              >
                {art.imageUrl ? (
                  <img
                    src={art.imageUrl}
                    alt={art.article.item_name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center font-extrabold text-3xl"
                    style={{
                      backgroundColor: `${colorTheme.primary}30`,
                      color: '#fff',
                    }}
                  >
                    {art.article.item_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                {renderDiscountBadge(art)}
                <div
                  className="absolute inset-x-0 bottom-0 pt-10 pb-3.5 px-4 text-white"
                  style={{
                    background:
                      'linear-gradient(transparent, rgba(0,0,0,0.45) 35%, rgba(0,0,0,0.88))',
                  }}
                >
                  <div className="text-base font-extrabold truncate">
                    {art.article.item_name}
                  </div>
                  {showDescriptions && art.description && (
                    <div className="text-xs text-white/80 line-clamp-1 mt-0.5">
                      {art.description}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 mt-2">
                    {showPrices && (
                      <span
                        className="text-xs font-extrabold font-mono px-3 py-1 rounded-full"
                        style={{
                          backgroundColor:
                            styleId === 'social_gradient'
                              ? '#FFFFFF'
                              : colorTheme.primary,
                          color:
                            styleId === 'social_gradient'
                              ? colorTheme.primary
                              : colorTheme.badgeText,
                        }}
                      >
                        {formatCatalogPrice(art.finalPrice)} {art.currencySymbol}
                      </span>
                    )}
                    {renderVariants(art, false, true)}
                  </div>
                </div>
              </div>
            );
          }

          if (styleId === 'promo_flash') {
            return (
              <div
                key={art.article._id}
                className={`overflow-hidden rounded-xl bg-white ${spanClass}`}
                style={{ border: '2.5px solid #FACC15' }}
              >
                {renderPhoto(art, imgHeight, '0px')}
                <div className="px-3 pt-2.5 pb-1.5">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {art.article.item_name}
                  </div>
                  {renderVariants(art)}
                </div>
                {showPrices && (
                  <div className="bg-red-500 text-white px-3 py-2 flex items-baseline justify-between font-black font-mono">
                    <span className="text-base">
                      {formatCatalogPrice(art.finalPrice)} {art.currencySymbol}
                    </span>
                    {showDiscounts && art.hasDiscount && (
                      <span className="text-[11px] line-through text-red-100 font-semibold">
                        {formatCatalogPrice(art.originalPrice)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          }

          const cardStyle: CSSProperties = isLuxury
            ? {
                backgroundColor: colorTheme.card,
                border: `1.5px solid ${colorTheme.primary}85`,
                borderRadius: 2,
                textAlign: 'center',
              }
            : isBrutalist
            ? {
                backgroundColor: colorTheme.card,
                border: `2.5px solid ${brutalBorder}`,
                borderRadius: 6,
                boxShadow: `5px 5px 0 ${brutalBorder}`,
              }
            : isSwiss
            ? {
                backgroundColor: 'transparent',
                borderTop: `2px solid ${colorTheme.text}`,
                borderRadius: 0,
                padding: '10px 0 12px',
              }
            : isArch
            ? {
                backgroundColor: colorTheme.card,
                border: `1px solid ${colorTheme.primary}45`,
                borderRadius: '84px 84px 18px 18px',
                textAlign: 'center',
              }
            : isPolaroid
            ? {
                backgroundColor: '#FFFFFF',
                borderRadius: 4,
                boxShadow: '0 6px 16px rgba(0,0,0,0.14)',
                textAlign: 'center',
                transform: index % 2 === 0 ? 'rotate(-1deg)' : 'rotate(1deg)',
              }
            : {
                backgroundColor: colorTheme.card,
                border: `1px solid ${colorTheme.border}`,
                borderRadius: 18,
              };

          const photoRadius =
            isLuxury || isSwiss
              ? '0px'
              : isArch
              ? '76px 76px 10px 10px'
              : isPolaroid
              ? '2px'
              : '12px';

          const centered = isLuxury || isArch || isPolaroid;

          return (
            <div
              key={art.article._id}
              className={`p-2.5 flex flex-col ${spanClass}`}
              style={cardStyle}
            >
              {isSwiss && (
                <div
                  className="text-base font-black mb-1.5"
                  style={{ color: colorTheme.primary }}
                >
                  {padIdx(index)}
                </div>
              )}
              {renderPhoto(art, imgHeight, photoRadius)}
              <div className="pt-2.5 px-1">
                {isLuxury && (
                  <div
                    className="text-[10px] font-extrabold tracking-widest mb-1"
                    style={{ color: colorTheme.primary }}
                  >
                    N° {padIdx(index)}
                  </div>
                )}
                <div
                  className="text-sm font-bold truncate"
                  style={{
                    color: isPolaroid ? '#1E293B' : colorTheme.text,
                  }}
                >
                  {art.article.item_name}
                </div>
                {!isPolaroid && showDescriptions && art.description && (
                  <div
                    className="text-xs line-clamp-2 mt-0.5"
                    style={{ color: colorTheme.subtext }}
                  >
                    {art.description}
                  </div>
                )}
                {renderPrice(art, centered)}
                {!isPolaroid && renderVariants(art, centered)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer Card with POS Contact & QR Code */}
      <div
        className="mt-5 rounded-2xl px-5 py-4 border"
        style={{
          backgroundColor: colorTheme.card,
          borderColor: colorTheme.border,
        }}
      >
        <div
          className="flex items-center justify-between gap-4 pb-3 mb-2.5 border-b flex-wrap"
          style={{ borderColor: colorTheme.border }}
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <div
              className="text-sm font-extrabold"
              style={{ color: colorTheme.text }}
            >
              {posName || business.business_name}
            </div>
            {showPosInfo && posAddress && (
              <div className="text-xs" style={{ color: colorTheme.subtext }}>
                {t('address')} :{' '}
                <strong style={{ color: colorTheme.text }}>{posAddress}</strong>
              </div>
            )}
            {showPosInfo && primaryPhone && (
              <div className="text-xs" style={{ color: colorTheme.subtext }}>
                {t('phone')} :{' '}
                <strong style={{ color: colorTheme.text }}>
                  {primaryPhone}
                </strong>
              </div>
            )}
            {showPosInfo && primaryEmail && (
              <div className="text-xs" style={{ color: colorTheme.subtext }}>
                Email :{' '}
                <strong style={{ color: colorTheme.text }}>
                  {primaryEmail}
                </strong>
              </div>
            )}
          </div>
          {!isBusinessCard && renderQrBlock(74)}
        </div>

        <div
          className="flex items-center justify-between text-xs"
          style={{ color: colorTheme.subtext }}
        >
          <div
            className="flex items-center gap-2 font-extrabold"
            style={{ color: colorTheme.text }}
          >
            <span
              className="w-5 h-5 rounded-md inline-flex items-center justify-center text-[11px] font-black"
              style={{
                backgroundColor: colorTheme.primary,
                color: colorTheme.badgeText,
              }}
            >
              Y
            </span>
            <span>{t('made_with_yambi')}</span>
          </div>
          {showQrCode && (
            <span
              className="font-bold font-mono"
              style={{ color: colorTheme.primary }}
            >
              yambi.net
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default CatalogPosterCanvas;
