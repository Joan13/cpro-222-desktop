import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Package,
  Pencil,
  Share2,
  ShoppingCart,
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
import { translateItemCategory } from '../../lang/categories';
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
  const outOfStock = (article?.items_number_stock || 0) <= 0;
  const lowStock =
    !outOfStock &&
    (article?.items_number_stock || 0) <= (article?.alert_low_stock || 5);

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
                <div className="min-w-0 flex flex-col gap-0.5">
                  <TextTitleYambi text={article.item_name} numberLines={2} />
                  <div className="flex items-center gap-2 flex-wrap">
                    {article.item_category && (
                      <YambiBadge tone="default">
                        {translateItemCategory(t, article.item_category)}
                      </YambiBadge>
                    )}
                    <YambiBadge
                      tone={
                        outOfStock ? 'error' : lowStock ? 'warning' : 'success'
                      }
                    >
                      {outOfStock
                        ? t('out_of_stock')
                        : `${t('store')}: ${article.items_number_stock}`}
                    </YambiBadge>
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

            {/* Price Highlight Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div
                className="rounded-2xl p-3.5 border flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <TextSmallYambi text={t('retail_quantity')} />
                <TextBigYambi
                  bold
                  color="high"
                  className="font-mono"
                  text={`${article.selling_price.toLocaleString()} ${currency}`}
                />
              </div>

              <div
                className="rounded-2xl p-3.5 border flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <TextSmallYambi text={t('wholesale_quantity')} />
                <TextBigYambi
                  bold
                  className="font-mono"
                  text={`${article.wholesale_price.toLocaleString()} ${currency}`}
                />
              </div>

              <div
                className="rounded-2xl p-3.5 border flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <TextSmallYambi text={t('total_cost_price')} />
                <TextBigYambi
                  bold
                  color="gray"
                  className="font-mono"
                  text={`${article.cost_price.toLocaleString()} ${currency}`}
                />
              </div>
            </div>

            {/* Stock & Metadata Rows */}
            <div className="divide-y divide-[var(--yambi-border)]">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('store')} />
                <YambiText
                  size="small"
                  bold
                  className="font-mono"
                  text={article.items_number_stock}
                />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('warehouse')} />
                <YambiText
                  size="small"
                  bold
                  className="font-mono"
                  text={article.items_number_warehouse}
                />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('low_stock_index')} />
                <YambiText
                  size="small"
                  className="font-mono"
                  text={article.alert_low_stock}
                />
              </div>
              {article.discount_percentage > 0 && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('discount_percentage')} />
                  <YambiBadge tone="warning">
                    -{article.discount_percentage}%
                  </YambiBadge>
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
