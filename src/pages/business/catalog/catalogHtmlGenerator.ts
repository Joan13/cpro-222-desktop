import { resolveMediaUrl } from '../../../config/Constants';
import type { TBusiness, TSellsPoint } from '../../../types/types';
import {
  formatCatalogPrice,
  getCatalogStyleById,
  type TCatalogColorTheme,
  type TCatalogResolvedArticle,
  type TCatalogStyleId,
} from './catalogTemplates';

export interface BuildCatalogPrintHtmlParams {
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
  qrSvgHtml?: string;
  madeWithYambiLabel: string;
  articlesLabel: string;
  addressLabel: string;
  phoneLabel: string;
  emailLabel: string;
}

const escapeHtml = (raw?: string | null): string => {
  if (!raw) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Ports Yambi Mobile's `catalogPdfGenerator.ts` (all 15 distinct layouts + 8 color themes)
 * for crisp native Desktop printing / Save-as-PDF via `printHtmlDocument`.
 */
export const buildCatalogPrintHtml = ({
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
  qrSvgHtml = '',
  madeWithYambiLabel,
  articlesLabel,
  addressLabel,
  phoneLabel,
  emailLabel,
}: BuildCatalogPrintHtmlParams): string => {
  const isSingle = articles.length === 1;
  const styleMeta = getCatalogStyleById(styleId);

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
  const brutalBorder = colorTheme.isDark ? '#F8FAFC' : '#0F172A';

  const gridColsCss =
    isList || isZigZag || isCinema
      ? 'grid-template-columns: 1fr;'
      : isCompact3
      ? 'grid-template-columns: repeat(3, 1fr);'
      : 'grid-template-columns: repeat(2, 1fr);';

  const padIdx = (idx: number) => String(idx + 1).padStart(2, '0');

  const renderArticleHtml = (art: TCatalogResolvedArticle, index: number) => {
    const isHeroItem =
      (isHeroFirst && index === 0) ||
      (styleId === 'magazine_lookbook' && index % 3 === 0);
    const spanCss =
      isHeroItem && !isList && !isCompact3 && !isZigZag && !isCinema
        ? 'grid-column: 1 / -1;'
        : '';
    const imgHeight = isHeroItem ? '240px' : isCompact3 ? '125px' : '175px';

    const discountBadgeHtml =
      showDiscounts && art.hasDiscount
        ? `<div class="discount-badge">-${art.discountPercent}%</div>`
        : '';

    const imgHtml = art.imageUrl
      ? `<img src="${escapeHtml(art.imageUrl)}" class="item-img" style="height:${imgHeight};" />`
      : `<div class="item-img-placeholder" style="height:${imgHeight};"><span>${escapeHtml(art.article.item_name.slice(0, 2).toUpperCase())}</span></div>`;

    const variantsHtml =
      showVariants && (art.colors.length > 0 || art.sizes.length > 0)
        ? `<div class="variants-row">
            ${art.colors
              .slice(0, 5)
              .map(
                (c) =>
                  `<span class="color-dot" style="background:${escapeHtml(c)};"></span>`
              )
              .join('')}
            ${art.sizes
              .slice(0, 5)
              .map((s) => `<span class="size-chip">${escapeHtml(s)}</span>`)
              .join('')}
           </div>`
        : '';

    const priceHtml = showPrices
      ? `<div class="price-row">
          <span class="final-price">${escapeHtml(formatCatalogPrice(art.finalPrice))} ${escapeHtml(art.currencySymbol)}</span>
          ${
            showDiscounts && art.hasDiscount
              ? `<span class="old-price">${escapeHtml(formatCatalogPrice(art.originalPrice))} ${escapeHtml(art.currencySymbol)}</span>`
              : ''
          }
         </div>`
      : '';

    const descHtml =
      showDescriptions && art.description
        ? `<div class="item-desc">${escapeHtml(art.description)}</div>`
        : '';

    if (isList && !isSingle) {
      return `
        <div class="list-card">
          <div class="list-img-wrap">
            ${
              art.imageUrl
                ? `<img src="${escapeHtml(art.imageUrl)}" class="list-img" />`
                : `<div class="list-img-placeholder">${escapeHtml(art.article.item_name.slice(0, 2).toUpperCase())}</div>`
            }
            ${discountBadgeHtml}
          </div>
          <div class="list-body">
            <div class="item-title">${escapeHtml(art.article.item_name)}</div>
            ${descHtml}
            ${variantsHtml}
          </div>
          <div class="list-price-col">${priceHtml}</div>
        </div>
      `;
    }

    if (isZigZag || (styleId === 'magazine_lookbook' && index % 3 === 0)) {
      const reverse = isZigZag && index % 2 === 1;
      return `
        <div class="zigzag-card ${reverse ? 'zigzag-reverse' : ''}" style="grid-column: 1 / -1;">
          <div class="zigzag-media">
            ${
              art.imageUrl
                ? `<img src="${escapeHtml(art.imageUrl)}" class="zigzag-img" />`
                : `<div class="item-img-placeholder" style="height:190px;"><span>${escapeHtml(art.article.item_name.slice(0, 2).toUpperCase())}</span></div>`
            }
            ${discountBadgeHtml}
          </div>
          <div class="zigzag-body">
            <div class="index-tag">#${padIdx(index)}</div>
            <div class="item-title" style="font-size:18px;">${escapeHtml(art.article.item_name)}</div>
            ${descHtml}
            ${priceHtml}
            ${variantsHtml}
          </div>
        </div>
      `;
    }

    if (isCinema || styleId === 'social_gradient') {
      return `
        <div class="overlay-card" style="${isCinema ? 'height:230px;' : 'height:210px;'}">
          ${
            art.imageUrl
              ? `<img src="${escapeHtml(art.imageUrl)}" class="overlay-img" />`
              : `<div class="item-img-placeholder" style="height:100%;"><span>${escapeHtml(art.article.item_name.slice(0, 2).toUpperCase())}</span></div>`
          }
          ${discountBadgeHtml}
          <div class="overlay-scrim">
            <div class="overlay-title">${escapeHtml(art.article.item_name)}</div>
            ${
              showDescriptions && art.description
                ? `<div class="overlay-desc">${escapeHtml(art.description)}</div>`
                : ''
            }
            <div class="overlay-bottom">
              ${
                showPrices
                  ? `<span class="overlay-price-pill">${escapeHtml(formatCatalogPrice(art.finalPrice))} ${escapeHtml(art.currencySymbol)}</span>`
                  : ''
              }
              ${variantsHtml}
            </div>
          </div>
        </div>
      `;
    }

    if (styleId === 'promo_flash') {
      return `
        <div class="grid-card promo-card" style="${spanCss}">
          <div class="img-container">
            ${imgHtml}
            ${discountBadgeHtml}
          </div>
          <div class="card-body" style="padding:10px 12px 6px;">
            <div class="item-title" style="color:#0F172A;">${escapeHtml(art.article.item_name)}</div>
            ${variantsHtml}
          </div>
          ${
            showPrices
              ? `<div class="promo-price-bar">
                  <span>${escapeHtml(formatCatalogPrice(art.finalPrice))} ${escapeHtml(art.currencySymbol)}</span>
                  ${
                    showDiscounts && art.hasDiscount
                      ? `<span class="promo-old-price">${escapeHtml(formatCatalogPrice(art.originalPrice))}</span>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      `;
    }

    const extraClass = isLuxury
      ? 'luxury-card'
      : isBrutalist
      ? 'brutal-card'
      : isSwiss
      ? 'swiss-card'
      : isArch
      ? 'arch-card'
      : isPolaroid
      ? `polaroid-card ${index % 2 === 0 ? 'tilt-left' : 'tilt-right'}`
      : '';

    const headerBadgeHtml = isSwiss
      ? `<div class="swiss-index">${padIdx(index)}</div>`
      : isLuxury
      ? `<div class="luxury-index">N° ${padIdx(index)}</div>`
      : '';

    return `
      <div class="grid-card ${extraClass}" style="${spanCss}">
        ${isSwiss ? headerBadgeHtml : ''}
        <div class="img-container">
          ${imgHtml}
          ${discountBadgeHtml}
        </div>
        <div class="card-body">
          ${isLuxury ? headerBadgeHtml : ''}
          <div class="item-title">${escapeHtml(art.article.item_name)}</div>
          ${!isPolaroid ? descHtml : ''}
          ${priceHtml}
          ${!isPolaroid ? variantsHtml : ''}
        </div>
      </div>
    `;
  };

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <style>
    @page { margin: 8mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: ${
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
          : colorTheme.background
      };
      color: ${isCinema ? '#FFFFFF' : colorTheme.text};
      padding: 20px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page-wrap { max-width: 540px; margin: 0 auto; }
    .header-card {
      background: ${colorTheme.card};
      border: 1.5px solid ${colorTheme.primary}45;
      border-radius: 20px;
      padding: 18px 22px;
      margin-bottom: 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .header-left { display: flex; align-items: center; gap: 14px; }
    .biz-logo {
      width: 60px; height: 60px; border-radius: 30px;
      object-fit: cover; border: 2px solid ${colorTheme.primary};
    }
    .biz-logo-placeholder {
      width: 60px; height: 60px; border-radius: 30px;
      background: ${colorTheme.primary}18; border: 2px solid ${colorTheme.primary};
      display: flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 18px; color: ${colorTheme.primary};
    }
    .biz-label {
      font-size: 11px; font-weight: 800; letter-spacing: 1px;
      text-transform: uppercase; color: ${colorTheme.primary}; margin-bottom: 2px;
    }
    .catalog-title { font-size: 22px; font-weight: 800; color: ${colorTheme.text}; }
    .catalog-subtitle { font-size: 12.5px; color: ${colorTheme.subtext}; margin-top: 2px; }
    .count-badge {
      background: ${colorTheme.primary}; color: ${colorTheme.badgeText};
      font-size: 11px; font-weight: 800; padding: 6px 13px; border-radius: 999px; white-space: nowrap;
    }
    .items-grid { display: grid; ${gridColsCss} gap: 14px; }
    .grid-card {
      background: ${colorTheme.card}; border: 1px solid ${colorTheme.border};
      border-radius: 18px; padding: 11px; break-inside: avoid; page-break-inside: avoid;
    }
    .img-container {
      position: relative; width: 100%; border-radius: 12px;
      overflow: hidden; background: ${colorTheme.primary}12;
    }
    .item-img { width: 100%; object-fit: cover; display: block; border-radius: 12px; }
    .item-img-placeholder {
      width: 100%; display: flex; align-items: center; justify-content: center;
      font-size: 24px; font-weight: 800; color: ${colorTheme.primary}; background: ${colorTheme.primary}15;
    }
    .discount-badge {
      position: absolute; top: 8px; left: 8px; background: #EF4444; color: #FFFFFF;
      font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 8px;
    }
    .card-body { padding-top: 9px; }
    .item-title { font-size: 14.5px; font-weight: 700; color: ${colorTheme.text}; margin-bottom: 3px; }
    .item-desc { font-size: 11.5px; color: ${colorTheme.subtext}; line-height: 1.38; margin-bottom: 5px; }
    .price-row { display: flex; align-items: baseline; gap: 7px; margin-top: 4px; }
    .final-price { font-size: 16px; font-weight: 800; color: ${styleId === 'promo_flash' ? '#F43F5E' : colorTheme.primary}; }
    .old-price { font-size: 11.5px; color: ${colorTheme.subtext}; text-decoration: line-through; }
    .variants-row { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
    .color-dot { width: 13px; height: 13px; border-radius: 7px; border: 1px solid ${colorTheme.border}; display: inline-block; }
    .size-chip {
      font-size: 10px; font-weight: 700; color: ${colorTheme.primary};
      background: ${colorTheme.primary}15; border: 1px solid ${colorTheme.primary}35;
      padding: 2px 6px; border-radius: 6px;
    }
    .list-card {
      display: flex; align-items: center; background: ${colorTheme.card};
      border: 1px solid ${colorTheme.border}; border-radius: 16px; padding: 11px; gap: 14px;
      break-inside: avoid;
    }
    .list-img-wrap {
      position: relative; width: 84px; height: 84px; border-radius: 12px;
      overflow: hidden; flex-shrink: 0; background: ${colorTheme.primary}15;
    }
    .list-img { width: 84px; height: 84px; object-fit: cover; }
    .list-img-placeholder {
      width: 84px; height: 84px; display: flex; align-items: center; justify-content: center;
      font-weight: 800; color: ${colorTheme.primary};
    }
    .list-body { flex: 1; }
    .list-price-col { text-align: right; }
    .zigzag-card {
      display: flex; background: ${colorTheme.card}; border: 1px solid ${colorTheme.border};
      border-radius: 18px; overflow: hidden; break-inside: avoid;
    }
    .zigzag-reverse { flex-direction: row-reverse; }
    .zigzag-media { position: relative; width: 48%; flex-shrink: 0; }
    .zigzag-img { width: 100%; height: 100%; min-height: 180px; object-fit: cover; display: block; }
    .zigzag-body { flex: 1; padding: 18px; display: flex; flex-direction: column; justify-content: center; }
    .index-tag {
      display: inline-block; align-self: flex-start;
      background: ${colorTheme.primary}18; color: ${colorTheme.primary};
      font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 6px; margin-bottom: 8px;
    }
    .overlay-card {
      position: relative; border-radius: 18px; overflow: hidden;
      border: 1px solid rgba(255,255,255,0.22); break-inside: avoid;
    }
    .overlay-img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .overlay-scrim {
      position: absolute; left: 0; right: 0; bottom: 0; padding: 28px 16px 14px;
      background: linear-gradient(transparent, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.88)); color: #FFFFFF;
    }
    .overlay-title { font-size: 16.5px; font-weight: 800; color: #FFFFFF; }
    .overlay-desc { font-size: 11.5px; color: rgba(255,255,255,0.82); margin-top: 3px; }
    .overlay-bottom { display: flex; align-items: center; justify-content: space-between; margin-top: 8px; }
    .overlay-price-pill {
      background: ${styleId === 'social_gradient' ? '#FFFFFF' : colorTheme.primary};
      color: ${styleId === 'social_gradient' ? colorTheme.primary : colorTheme.badgeText};
      font-size: 13px; font-weight: 800; padding: 4px 12px; border-radius: 999px;
    }
    .promo-card { padding: 0; overflow: hidden; background: #FFFFFF; border: 2.5px solid #FACC15; border-radius: 14px; }
    .promo-card .img-container, .promo-card .item-img { border-radius: 0; }
    .promo-price-bar {
      background: #EF4444; color: #FFFFFF; padding: 8px 12px;
      display: flex; align-items: baseline; justify-content: space-between;
      font-size: 15.5px; font-weight: 900;
    }
    .promo-old-price { font-size: 11px; text-decoration: line-through; color: #FEE2E2; font-weight: 600; }
    .luxury-card { border-radius: 2px; border: 1.5px solid ${colorTheme.primary}85; text-align: center; }
    .luxury-card .img-container, .luxury-card .item-img { border-radius: 0; }
    .luxury-card .price-row, .luxury-card .variants-row { justify-content: center; }
    .luxury-index { font-size: 10px; font-weight: 800; letter-spacing: 2px; color: ${colorTheme.primary}; margin-bottom: 4px; }
    .brutal-card { border-radius: 6px; border: 2.5px solid ${brutalBorder}; box-shadow: 5px 5px 0 ${brutalBorder}; }
    .brutal-card .item-img { border-radius: 3px; }
    .brutal-card .final-price {
      background: #FDE047; color: #0F172A; padding: 3px 9px; border-radius: 4px;
      border: 1.5px solid #0F172A; display: inline-block;
    }
    .swiss-card {
      background: transparent; border: none; border-top: 2px solid ${colorTheme.text};
      border-radius: 0; padding: 10px 0 12px;
    }
    .swiss-card .img-container, .swiss-card .item-img { border-radius: 0; }
    .swiss-index { font-size: 16px; font-weight: 900; color: ${colorTheme.primary}; margin-bottom: 6px; }
    .arch-card {
      border-radius: 90px 90px 18px 18px; border: 1px solid ${colorTheme.primary}45;
      text-align: center; padding: 10px 10px 16px;
    }
    .arch-card .img-container, .arch-card .item-img { border-radius: 82px 82px 10px 10px; }
    .arch-card .price-row, .arch-card .variants-row { justify-content: center; }
    .polaroid-card {
      background: #FFFFFF; border-radius: 4px; padding: 10px 10px 18px;
      box-shadow: 0 6px 16px rgba(0,0,0,0.14); text-align: center;
    }
    .polaroid-card .img-container, .polaroid-card .item-img { border-radius: 2px; }
    .polaroid-card .item-title { color: #1E293B; }
    .polaroid-card .price-row { justify-content: center; }
    .tilt-left { transform: rotate(-1.2deg); }
    .tilt-right { transform: rotate(1.2deg); }
    .footer-card {
      margin-top: 20px; background: ${colorTheme.card}; border: 1px solid ${colorTheme.border};
      border-radius: 20px; padding: 16px 20px; break-inside: avoid;
    }
    .footer-top {
      display: flex; align-items: center; justify-content: space-between;
      padding-bottom: 12px; margin-bottom: 10px; border-bottom: 1px solid ${colorTheme.border};
      gap: 14px;
    }
    .contact-line { font-size: 12px; color: ${colorTheme.subtext}; margin-top: 3px; }
    .contact-line strong { color: ${colorTheme.text}; }
    .yambi-signature { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: ${colorTheme.subtext}; }
    .yambi-brand { display: flex; align-items: center; gap: 8px; font-weight: 800; color: ${colorTheme.text}; }
    .yambi-pill {
      background: ${colorTheme.primary}; color: ${colorTheme.badgeText};
      font-weight: 900; font-size: 11px; width: 22px; height: 22px; border-radius: 6px;
      display: inline-flex; align-items: center; justify-content: center;
    }
  </style>
</head>
<body>
  <div class="page-wrap">
    <div class="header-card">
      <div class="header-left">
        ${
          businessLogoUrl
            ? `<img src="${escapeHtml(businessLogoUrl)}" class="biz-logo" />`
            : `<div class="biz-logo-placeholder">${escapeHtml((business.business_name || 'Y').slice(0, 2).toUpperCase())}</div>`
        }
        <div>
          <div class="biz-label">${escapeHtml(business.business_name)} • ${escapeHtml(styleMeta.name)}</div>
          <div class="catalog-title">${escapeHtml(title || business.business_name)}</div>
          ${
            subtitle
              ? `<div class="catalog-subtitle">${escapeHtml(subtitle)}</div>`
              : ''
          }
        </div>
      </div>
      <div class="count-badge">${articles.length} ${escapeHtml(articlesLabel)}</div>
    </div>

    <div class="items-grid">
      ${articles.map((a, idx) => renderArticleHtml(a, idx)).join('')}
    </div>

    <div class="footer-card">
      <div class="footer-top">
        <div>
          <div style="font-size:14.5px;font-weight:800;color:${colorTheme.text};">${escapeHtml(posName || business.business_name)}</div>
          ${
            showPosInfo && posAddress
              ? `<div class="contact-line">${escapeHtml(addressLabel)} : <strong>${escapeHtml(posAddress)}</strong></div>`
              : ''
          }
          ${
            showPosInfo && primaryPhone
              ? `<div class="contact-line">${escapeHtml(phoneLabel)} : <strong>${escapeHtml(primaryPhone)}</strong></div>`
              : ''
          }
          ${
            showPosInfo && primaryEmail
              ? `<div class="contact-line">${escapeHtml(emailLabel)} : <strong>${escapeHtml(primaryEmail)}</strong></div>`
              : ''
          }
        </div>
        ${
          showQrCode && qrSvgHtml
            ? `<div style="background:#fff;padding:6px;border-radius:10px;border:1px solid ${colorTheme.border};line-height:0;">${qrSvgHtml}</div>`
            : ''
        }
      </div>
      <div class="yambi-signature">
        <div class="yambi-brand">
          <span class="yambi-pill">Y</span>
          <span>${escapeHtml(madeWithYambiLabel)}</span>
        </div>
        ${
          showQrCode
            ? `<span style="color:${colorTheme.primary};font-weight:700;">yambi.net</span>`
            : ''
        }
      </div>
    </div>
  </div>
</body>
</html>`;
};
