import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toJpeg, toPng } from 'html-to-image';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CopyPlus,
  ImageDown,
  Pencil,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  duplicateCatalogLocal,
  updateCatalogAppearanceLocal,
  type TBusinessCatalog,
} from '../../../db/repositories/catalogsRepo';
import type { PosArticleWithPrice } from '../../../db/repositories/posRepo';
import { buildCatalogPrintHtml } from '../../../pages/business/catalog/catalogHtmlGenerator';
import {
  CATALOG_COLOR_THEMES,
  CATALOG_STYLES,
  getCatalogColorThemeById,
  getCatalogStyleById,
  resolveCatalogArticle,
  type TCatalogStyleId,
} from '../../../pages/business/catalog/catalogTemplates';
import {
  exportImageDataUrl,
  fetchImageAsDataUrl,
} from '../../../services/nativeDesktopService';
import { printHtmlDocument } from '../../../services/printService';
import type { TBusiness, TSellsPoint } from '../../../types/types';
import { Button } from '../../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu';
import { YambiBadge } from '../../ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../../ui/YambiText';
import CatalogPosterCanvas from './CatalogPosterCanvas';
import { getCatalogStyleIcon } from './CatalogStyleIcon';

interface CatalogStudioModalProps {
  catalog: TBusinessCatalog | null;
  business: TBusiness | null;
  salesPoints: TSellsPoint[];
  articles: PosArticleWithPrice[];
  onClose: () => void;
  onUpdated: (updated: TBusinessCatalog) => void;
  onDuplicated: (created: TBusinessCatalog) => void;
  onEdit: (catalog: TBusinessCatalog) => void;
  onRequestDelete: (catalog: TBusinessCatalog) => void;
}

export const CatalogStudioModal = ({
  catalog,
  business,
  salesPoints,
  articles,
  onClose,
  onUpdated,
  onDuplicated,
  onEdit,
  onRequestDelete,
}: CatalogStudioModalProps) => {
  const { t } = useTranslation();
  const qrRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [exportingPhoto, setExportingPhoto] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const resolvedArticles = useMemo(() => {
    if (!catalog) return [];
    const byId = new Map<string, PosArticleWithPrice>();
    for (const a of articles) byId.set(a._id, a);
    return catalog.item_ids
      .map((id) => byId.get(id))
      .filter((a): a is PosArticleWithPrice => Boolean(a))
      .map(resolveCatalogArticle);
  }, [catalog, articles]);

  if (!catalog || !business) return null;

  const currentStyle = getCatalogStyleById(catalog.style_id);
  const currentTheme = getCatalogColorThemeById(catalog.color_theme_id);
  const salesPoint = catalog.sales_point_id
    ? salesPoints.find((sp) => sp._id === catalog.sales_point_id) || null
    : null;

  const publicUrl =
    resolvedArticles.length === 1
      ? `https://app.yambi.net/item/${resolvedArticles[0].article._id}`
      : `https://app.yambi.net/business/${business._id}`;

  const handleStyleChange = async (styleId: TCatalogStyleId) => {
    const updated = await updateCatalogAppearanceLocal(catalog, {
      style_id: styleId,
    });
    onUpdated(updated);
  };

  const handleColorChange = async (colorThemeId: string) => {
    const updated = await updateCatalogAppearanceLocal(catalog, {
      color_theme_id: colorThemeId,
    });
    onUpdated(updated);
  };

  const handleDuplicate = async () => {
    setDuplicating(true);
    try {
      const created = await duplicateCatalogLocal(catalog);
      onDuplicated(created);
    } finally {
      setDuplicating(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleExportPhoto = async (format: 'png' | 'jpeg') => {
    if (!posterRef.current || exportingPhoto) return;
    setExportingPhoto(true);
    setExportFeedback(null);

    const node = posterRef.current;
    const imgs = Array.from(node.querySelectorAll('img'));
    const originalSrcs: Array<{ img: HTMLImageElement; src: string }> = [];

    try {
      // Inline all remote http(s) images via native Rust fetch so WebView CORS never blocks export
      const urlCache = new Map<string, string | null>();
      for (const img of imgs) {
        const src = img.getAttribute('src') || '';
        if (!src || src.startsWith('data:') || src.startsWith('blob:')) continue;
        if (!urlCache.has(src)) {
          urlCache.set(src, await fetchImageAsDataUrl(src));
        }
        const dataUrl = urlCache.get(src);
        if (dataUrl) {
          originalSrcs.push({ img, src });
          img.setAttribute('src', dataUrl);
        }
      }

      // Let the DOM settle after swapping inlined data URLs
      await new Promise((r) => setTimeout(r, 60));

      // Transparent 1x1 pixel fallback so any unreachable image never aborts the whole export
      const emptyPixel =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

      const dataUrl =
        format === 'png'
          ? await toPng(node, {
              pixelRatio: 2,
              backgroundColor: currentTheme.background,
              imagePlaceholder: emptyPixel,
            })
          : await toJpeg(node, {
              pixelRatio: 2,
              quality: 0.94,
              backgroundColor: currentTheme.background,
              imagePlaceholder: emptyPixel,
            });

      const slug =
        (catalog.title || 'yambi-catalog')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32) || 'yambi-catalog';
      const ext = format === 'png' ? 'png' : 'jpg';
      const filename = `${slug}-${Date.now()}.${ext}`;
      const res = await exportImageDataUrl(filename, dataUrl);
      if (res.ok) {
        setExportFeedback({
          ok: true,
          text: `${t('exported_to')}: ${res.path || filename}`,
        });
      } else {
        setExportFeedback({
          ok: false,
          text: t('catalog_export_photo_error'),
        });
      }
    } catch (err) {
      console.error('[CatalogStudioModal] photo export failed:', err);
      setExportFeedback({
        ok: false,
        text: t('catalog_export_photo_error'),
      });
    } finally {
      for (const { img, src } of originalSrcs) {
        img.setAttribute('src', src);
      }
      setExportingPhoto(false);
    }
  };

  const handlePrintPdf = async () => {
    setPrinting(true);
    try {
      const qrSvgHtml = qrRef.current?.innerHTML || '';
      const html = buildCatalogPrintHtml({
        business,
        salesPoint,
        title: catalog.title,
        subtitle: catalog.subtitle,
        styleId: currentStyle.id,
        colorTheme: currentTheme,
        articles: resolvedArticles,
        showPrices: catalog.show_prices,
        showDiscounts: catalog.show_discounts,
        showDescriptions: catalog.show_descriptions,
        showVariants: catalog.show_variants,
        showPosInfo: catalog.show_pos_info,
        showQrCode: catalog.show_qr_code,
        qrSvgHtml,
        madeWithYambiLabel: t('made_with_yambi'),
        articlesLabel: t('articles').toUpperCase(),
        addressLabel: t('address'),
        phoneLabel: t('phone'),
        emailLabel: 'Email',
      });
      await printHtmlDocument(html);
    } finally {
      setPrinting(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-5xl max-h-[92vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--yambi-modal-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          {/* Top Studio Header */}
          <div
            className="flex items-center justify-between gap-3 px-6 py-3.5 border-b shrink-0 flex-wrap"
            style={{ borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <TextBigYambi bold text={catalog.title} numberLines={1} />
              <YambiBadge tone="primary">
                {resolvedArticles.length} {t('articles')}
              </YambiBadge>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-[var(--yambi-error)]/40 text-[var(--yambi-error)] hover:bg-[var(--yambi-error)]/10"
                onClick={() => onRequestDelete(catalog)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('delete')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={duplicating}
                onClick={() => void handleDuplicate()}
              >
                {!duplicating && <CopyPlus className="w-3.5 h-3.5" />}
                <span>{t('duplicate')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyLink()}
              >
                {copied ? (
                  <Check
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--yambi-success)' }}
                  />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? t('copied') : t('copy_link')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onEdit(catalog)}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t('edit')}</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={exportingPhoto}
                  >
                    {!exportingPhoto && <ImageDown className="w-3.5 h-3.5" />}
                    <span>PNG / JPEG</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onSelect={() => void handleExportPhoto('png')}>
                    PNG (HD)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleExportPhoto('jpeg')}>
                    JPEG
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                size="sm"
                loading={printing}
                onClick={() => void handlePrintPdf()}
              >
                {!printing && <Printer className="w-3.5 h-3.5" />}
                <span>{t('export_pdf')}</span>
              </Button>
              <Button type="button" variant="ghost" size="icon" onClick={onClose}>
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Live Quick Switcher: 15 Styles & 8 Color Palettes */}
          <div
            className="px-6 py-3 border-b flex flex-col gap-2.5 shrink-0"
            style={{
              backgroundColor: 'var(--yambi-card)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <TextSmallYambi
                weight="semibold"
                text={`${t('catalog_style_label')} (${currentStyle.number}/${CATALOG_STYLES.length}) : ${currentStyle.name}`}
              />
            </div>

            {/* 15 Styles Scroll Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {CATALOG_STYLES.map((st) => {
                const Icon = getCatalogStyleIcon(st.icon);
                const active = st.id === currentStyle.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => void handleStyleChange(st.id)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all"
                    style={{
                      backgroundColor: active
                        ? `${currentTheme.primary}1E`
                        : 'var(--yambi-bg)',
                      borderColor: active
                        ? currentTheme.primary
                        : 'var(--yambi-border)',
                      color: active ? currentTheme.primary : 'var(--yambi-gray)',
                    }}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>
                      {st.number}. {st.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 8 Color Themes Scroll Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {CATALOG_COLOR_THEMES.map((ct) => {
                const active = ct.id === currentTheme.id;
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => void handleColorChange(ct.id)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all"
                    style={{
                      backgroundColor: active
                        ? `${ct.primary}1E`
                        : 'var(--yambi-bg)',
                      borderColor: active ? ct.primary : 'var(--yambi-border)',
                      color: active ? ct.primary : 'var(--yambi-gray)',
                    }}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: ct.primary }}
                    />
                    <span>{ct.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Photo Export Feedback Banner */}
          {exportFeedback && (
            <div
              className="mx-6 mt-3 flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl border text-xs shrink-0"
              style={{
                backgroundColor: exportFeedback.ok
                  ? 'rgba(16, 185, 129, 0.1)'
                  : 'rgba(239, 68, 68, 0.1)',
                borderColor: exportFeedback.ok
                  ? 'var(--yambi-success)'
                  : 'var(--yambi-error)',
                color: exportFeedback.ok
                  ? 'var(--yambi-success)'
                  : 'var(--yambi-error)',
              }}
            >
              <span className="flex items-center gap-2 truncate">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate font-mono">{exportFeedback.text}</span>
              </span>
              <button
                type="button"
                className="font-semibold opacity-75 hover:opacity-100 shrink-0 cursor-pointer"
                onClick={() => setExportFeedback(null)}
              >
                ×
              </button>
            </div>
          )}

          {/* Live Poster Preview Canvas (Compact Poster Format ~460px) */}
          <div
            className="flex-1 overflow-y-auto p-6"
            style={{ backgroundColor: 'var(--yambi-bg)' }}
          >
            <div ref={posterRef} className="w-full max-w-[460px] mx-auto">
              <CatalogPosterCanvas
                business={business}
                salesPoint={salesPoint}
                title={catalog.title}
                subtitle={catalog.subtitle}
                styleId={currentStyle.id}
                colorTheme={currentTheme}
                articles={resolvedArticles}
                showPrices={catalog.show_prices}
                showDiscounts={catalog.show_discounts}
                showDescriptions={catalog.show_descriptions}
                showVariants={catalog.show_variants}
                showPosInfo={catalog.show_pos_info}
                showQrCode={catalog.show_qr_code}
                qrRef={qrRef}
              />
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default CatalogStudioModal;
