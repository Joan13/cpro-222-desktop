import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Package,
  Palette,
  Pencil,
  Percent,
  Share2,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ShareBusinessModal from './ShareBusinessModal';
import {
  copyToClipboard,
  renderCurrency,
  resolveItemImageUrls,
} from '../../config/Constants';
import {
  translateItemCategory,
  translateItemSubcategory,
} from '../../lang/categories';
import { deleteArticleOfflineFirst } from '../../db/repositories/businessManagementRepo';
import type { PosArticleWithPrice } from '../../db/repositories/posRepo';
import { useAppSelector } from '../../store/app/hooks';
import { selectUser } from '../../store/reducers/userSlice';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../ui/YambiText';

const parseStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (v): v is string => typeof v === 'string' && v.trim().length > 0
        );
      }
    } catch {
      return [];
    }
  }
  return [];
};

const formatDateShort = (raw?: string | null): string => {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  return trimmed.slice(0, 10);
};

interface ArticleDetailModalProps {
  article: PosArticleWithPrice | null;
  onClose: () => void;
  onEdit?: (article: PosArticleWithPrice) => void;
  onSell?: (article: PosArticleWithPrice) => void;
  onDeleted?: () => void;
}

export const ArticleDetailModal = ({
  article,
  onClose,
  onEdit,
  onSell,
  onDeleted,
}: ArticleDetailModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);

  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const imageUrls = useMemo(
    () => (article ? resolveItemImageUrls(article.item_image) : []),
    [article]
  );
  const validImages = useMemo(
    () => imageUrls.filter((u) => !failedUrls[u]),
    [failedUrls, imageUrls]
  );

  useEffect(() => {
    setActivePhotoIndex(0);
    setFailedUrls({});
    setConfirmingDelete(false);
    setDeleting(false);
    setCopied(false);
  }, [article?._id]);

  // Arrow key navigation for multi-photo gallery
  useEffect(() => {
    if (!article || validImages.length <= 1) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setActivePhotoIndex((prev) => (prev + 1) % validImages.length);
      } else if (e.key === 'ArrowLeft') {
        setActivePhotoIndex(
          (prev) => (prev - 1 + validImages.length) % validImages.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [article, validImages.length]);

  const handleCopyId = async () => {
    if (!article) return;
    const ok = await copyToClipboard(article._id);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDelete = async () => {
    if (!article) return;
    setDeleting(true);
    try {
      await deleteArticleOfflineFirst(
        article._id,
        article.business_id,
        user.phone_number
      );
      onDeleted?.();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const activeImgUrl =
    validImages[Math.min(activePhotoIndex, Math.max(0, validImages.length - 1))] ||
    '';
  const currency = article ? renderCurrency(article.currency) : 'USD';
  const storeQty = Number(article?.items_number_stock || 0);
  const warehouseQty = Number(article?.items_number_warehouse || 0);
  const totalQty = storeQty + warehouseQty;
  const outOfStock = storeQty <= 0;
  const lowStock = !outOfStock && storeQty <= (article?.alert_low_stock || 5);

  const meta = useMemo(() => {
    if (!article) {
      return {
        isWholesaleAndRetail: true,
        wholesaleContentNumber: 1,
        subcategory: '',
        supplier: '',
        manufactureDate: '',
        expiryDate: '',
        marketplaceVisible: false,
        colors: [] as string[],
        sizes: [] as string[],
      };
    }
    let rawObj: Record<string, unknown> = {};
    let variantsObj: Record<string, unknown> = {};
    try {
      rawObj = JSON.parse(article.raw_json || '{}') || {};
    } catch {
      rawObj = {};
    }
    try {
      variantsObj = JSON.parse(article.variants_json || '{}') || {};
    } catch {
      variantsObj = {};
    }
    return {
      isWholesaleAndRetail: Number(rawObj.item_type ?? 1) !== 0,
      wholesaleContentNumber: Math.max(
        1,
        Number(
          variantsObj.wholesale_content_number ||
            rawObj.wholesale_content_number ||
            1
        )
      ),
      subcategory: String(variantsObj.subcategory || rawObj.subcategory || '').trim(),
      supplier: String(variantsObj.supplier || rawObj.supplier || '').trim(),
      manufactureDate: formatDateShort(
        String(variantsObj.manufacture_date || rawObj.manufacture_date || '')
      ),
      expiryDate: formatDateShort(article.expiry_date || String(rawObj.expiry_date || '')),
      marketplaceVisible:
        Number(variantsObj.marketplace_visibility ?? rawObj.marketplace_visibility ?? 0) === 1,
      colors: parseStringArray(variantsObj.colors ?? rawObj.colors),
      sizes: parseStringArray(variantsObj.sizes ?? rawObj.sizes),
    };
  }, [article]);

  const retailCostPrice =
    meta.isWholesaleAndRetail &&
    meta.wholesaleContentNumber > 1 &&
    (article?.cost_price || 0) > 0
      ? Number(((article?.cost_price || 0) / meta.wholesaleContentNumber).toFixed(2))
      : null;

  return (
    <AnimatePresence>
      {article && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !deleting && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-12 h-12 rounded-xl overflow-hidden border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--yambi-like-border)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-accent)',
                  }}
                >
                  {activeImgUrl ? (
                    <img
                      src={activeImgUrl}
                      alt={article.item_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex flex-col gap-1">
                  <TextTitleYambi text={article.item_name} numberLines={2} />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {article.item_category && (
                      <YambiBadge tone="default">
                        {translateItemCategory(t, article.item_category)}
                      </YambiBadge>
                    )}
                    {meta.subcategory && (
                      <YambiBadge tone="default">
                        {translateItemSubcategory(
                          t,
                          article.item_category,
                          meta.subcategory
                        )}
                      </YambiBadge>
                    )}
                    <YambiBadge
                      tone={
                        outOfStock ? 'error' : lowStock ? 'warning' : 'success'
                      }
                    >
                      {outOfStock
                        ? t('out_of_stock')
                        : `${t('in_store')}: ${storeQty.toLocaleString()}`}
                    </YambiBadge>
                    {article.discount_percentage > 0 && (
                      <YambiBadge tone="warning">
                        -{article.discount_percentage}%
                      </YambiBadge>
                    )}
                    {meta.marketplaceVisible && (
                      <YambiBadge tone="success">
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3 h-3" />
                          {t('marketplace')}
                        </span>
                      </YambiBadge>
                    )}
                  </div>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={deleting}
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Interactive Multi-Photo Gallery */}
            {validImages.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <div
                  className="w-full h-64 rounded-2xl overflow-hidden border flex items-center justify-center relative"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={activeImgUrl}
                      src={activeImgUrl}
                      alt={article.item_name}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.18 }}
                      onError={() =>
                        setFailedUrls((prev) => ({ ...prev, [activeImgUrl]: true }))
                      }
                      className="w-full h-full object-contain"
                    />
                  </AnimatePresence>

                  {validImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex(
                            (prev) =>
                              (prev - 1 + validImages.length) %
                              validImages.length
                          )
                        }
                        aria-label="Previous photo"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setActivePhotoIndex(
                            (prev) => (prev + 1) % validImages.length
                          )
                        }
                        aria-label="Next photo"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-black/75 transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-black/65 text-white">
                        {activePhotoIndex + 1} / {validImages.length}
                      </span>
                    </>
                  )}
                </div>

                {/* Clickable Square Thumbnail Strip */}
                {validImages.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {validImages.map((url, idx) => {
                      const isActive = idx === activePhotoIndex;
                      return (
                        <button
                          key={url}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          className="w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer"
                          style={{
                            borderColor: isActive
                              ? 'var(--yambi-btn-bg)'
                              : 'var(--yambi-border)',
                            opacity: isActive ? 1 : 0.65,
                          }}
                        >
                          <img
                            src={url}
                            alt={`${article.item_name} ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            {article.item_description && (
              <YambiText
                as="p"
                size="normal"
                color="gray"
                text={article.item_description}
                className="leading-relaxed"
              />
            )}

            {/* Pricing Card */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Coins
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('price')} />
                </div>
                <YambiBadge tone="default">{currency}</YambiBadge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  className="rounded-xl p-3 border flex flex-col gap-0.5"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi
                    text={
                      meta.isWholesaleAndRetail
                        ? `${t('selling_price')} (${t('detail')})`
                        : t('selling_price')
                    }
                    numberLines={1}
                  />
                  <TextBigYambi
                    bold
                    color="high"
                    className="font-mono"
                    text={`${article.selling_price.toLocaleString()} ${currency}`}
                  />
                </div>

                {meta.isWholesaleAndRetail && (
                  <div
                    className="rounded-xl p-3 border flex flex-col gap-0.5"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <TextSmallYambi
                      text={`${t('selling_price')} (${t('gros')})`}
                      numberLines={1}
                    />
                    <TextBigYambi
                      bold
                      className="font-mono"
                      text={`${article.wholesale_price.toLocaleString()} ${currency}`}
                    />
                  </div>
                )}

                <div
                  className="rounded-xl p-3 border flex flex-col gap-0.5"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi
                    text={
                      meta.isWholesaleAndRetail
                        ? `${t('cost_price')} (${t('gros')})`
                        : t('cost_price')
                    }
                    numberLines={1}
                  />
                  <TextBigYambi
                    bold
                    color="gray"
                    className="font-mono"
                    text={`${article.cost_price.toLocaleString()} ${currency}`}
                  />
                </div>

                {retailCostPrice !== null && (
                  <div
                    className="rounded-xl p-3 border flex flex-col gap-0.5"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <TextSmallYambi
                      text={`${t('cost_price')} (${t('detail')})`}
                      numberLines={1}
                    />
                    <TextBigYambi
                      bold
                      color="gray"
                      className="font-mono"
                      text={`${retailCostPrice.toLocaleString()} ${currency}`}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Quantity & Inventory Card (pure item counts, never currency) */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Package
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('quantity')} />
                </div>
                <span
                  className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    color: 'var(--yambi-text)',
                  }}
                >
                  {t('total')}: {totalQty.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div
                  className="rounded-xl p-3 border flex flex-col gap-0.5"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi text={t('in_store')} numberLines={1} />
                  <TextBigYambi
                    bold
                    color={outOfStock ? 'error' : 'default'}
                    className="font-mono"
                    text={storeQty.toLocaleString()}
                  />
                  {meta.isWholesaleAndRetail && meta.wholesaleContentNumber > 1 && (
                    <TextSmallYambi
                      color="muted"
                      className="font-mono"
                      text={`${Number((storeQty / meta.wholesaleContentNumber).toFixed(2))} ${t('gros')}`}
                      numberLines={1}
                    />
                  )}
                </div>

                <div
                  className="rounded-xl p-3 border flex flex-col gap-0.5"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi text={t('in_warehouse')} numberLines={1} />
                  <TextBigYambi
                    bold
                    className="font-mono"
                    text={warehouseQty.toLocaleString()}
                  />
                  {meta.isWholesaleAndRetail && meta.wholesaleContentNumber > 1 && (
                    <TextSmallYambi
                      color="muted"
                      className="font-mono"
                      text={`${Number((warehouseQty / meta.wholesaleContentNumber).toFixed(2))} ${t('gros')}`}
                      numberLines={1}
                    />
                  )}
                </div>

                {meta.isWholesaleAndRetail && (
                  <div
                    className="rounded-xl p-3 border flex flex-col gap-0.5"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <TextSmallYambi
                      text={t('wholesale_content_number')}
                      numberLines={1}
                    />
                    <TextBigYambi
                      bold
                      className="font-mono"
                      text={meta.wholesaleContentNumber.toLocaleString()}
                    />
                  </div>
                )}

                <div
                  className="rounded-xl p-3 border flex flex-col gap-0.5"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <TextSmallYambi text={t('low_stock_index')} numberLines={1} />
                  <TextBigYambi
                    bold
                    color="gray"
                    className="font-mono"
                    text={Number(article.alert_low_stock || 0).toLocaleString()}
                  />
                </div>
              </div>
            </div>

            {/* Discount Card */}
            {article.discount_percentage > 0 && (
              <div
                className="rounded-2xl border p-4 flex flex-col gap-2.5"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Percent
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--yambi-accent)' }}
                    />
                    <YambiText size="normal" bold text={t('discount')} />
                  </div>
                  <YambiBadge tone="warning">
                    -{article.discount_percentage}%
                  </YambiBadge>
                </div>
                {(article.discount_start_date || article.discount_end_date) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {article.discount_start_date && (
                      <div className="flex items-center justify-between gap-2">
                        <TextSmallYambi text={t('discount_start_date')} />
                        <YambiText
                          size="small"
                          className="font-mono"
                          text={formatDateShort(article.discount_start_date)}
                        />
                      </div>
                    )}
                    {article.discount_end_date && (
                      <div className="flex items-center justify-between gap-2">
                        <TextSmallYambi text={t('discount_end_date')} />
                        <YambiText
                          size="small"
                          className="font-mono"
                          text={formatDateShort(article.discount_end_date)}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Variants Card (Colors & Sizes) */}
            {(meta.colors.length > 0 || meta.sizes.length > 0) && (
              <div
                className="rounded-2xl border p-4 flex flex-col gap-3"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Palette
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText
                    size="normal"
                    bold
                    text={`${t('colors')} & ${t('sizes')}`}
                  />
                </div>
                {meta.colors.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <TextSmallYambi text={`${t('colors')}:`} />
                    {meta.colors.map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="w-5 h-5 rounded-full border"
                        style={{
                          backgroundColor: hex,
                          borderColor: 'var(--yambi-border)',
                        }}
                      />
                    ))}
                  </div>
                )}
                {meta.sizes.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <TextSmallYambi text={`${t('sizes')}:`} />
                    {meta.sizes.map((sz) => (
                      <YambiBadge key={sz} tone="default">
                        {sz}
                      </YambiBadge>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Additional Details & Dates */}
            <div
              className="rounded-2xl border px-4 py-1 divide-y divide-[var(--yambi-border)]"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              {meta.supplier && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('suppliers')} />
                  <YambiText size="small" bold text={meta.supplier} />
                </div>
              )}
              {meta.manufactureDate && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                    <TextSmallYambi text={t('manufacture_date')} />
                  </span>
                  <YambiText
                    size="small"
                    className="font-mono"
                    text={meta.manufactureDate}
                  />
                </div>
              )}
              {meta.expiryDate && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                    <TextSmallYambi text={t('expiry_date')} />
                  </span>
                  <YambiText
                    size="small"
                    className="font-mono"
                    text={meta.expiryDate}
                  />
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text="ID" />
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1.5 text-xs font-mono hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--yambi-gray)' }}
                >
                  <span className="max-w-[220px] truncate">{article._id}</span>
                  {copied ? (
                    <Check
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-success)' }}
                    />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Footer Actions: Delete (outline), Sell (outline), Edit (primary) */}
            <div
              className="flex items-center justify-between gap-2 flex-wrap pt-3 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              {confirmingDelete ? (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deleting}
                    onClick={() => setConfirmingDelete(false)}
                  >
                    {t('cancel')}
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    loading={deleting}
                    onClick={() => void handleDelete()}
                  >
                    {t('confirm_action')}
                  </Button>
                </div>
              ) : onEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  className="border-[var(--yambi-error)]/40 text-[var(--yambi-error)] hover:bg-[var(--yambi-error)]/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('delete')}</span>
                </Button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShareOpen(true)}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{t('share')}</span>
                </Button>
                {onSell && !outOfStock && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onSell(article);
                      onClose();
                    }}
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>{t('new_sale')}</span>
                  </Button>
                )}
                {onEdit && (
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={() => {
                      onClose();
                      onEdit(article);
                    }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t('edit')}</span>
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      {article && (
        <ShareBusinessModal
          open={shareOpen}
          shareKind="item"
          targetId={article._id}
          title={article.item_name}
          subtitle={`${article.selling_price.toLocaleString()} ${currency}`}
          onClose={() => setShareOpen(false)}
        />
      )}
    </AnimatePresence>
  );
};

export default ArticleDetailModal;
