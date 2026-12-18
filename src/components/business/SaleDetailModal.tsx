import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Printer,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  copyToClipboard,
  getDateFormat,
  getHourFormat,
  renderCurrency,
  resolveItemImageUrl,
} from '../../config/Constants';
import { deleteSaleOfflineFirst } from '../../db/repositories/businessManagementRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TSale } from '../../types/types';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../ui/YambiText';

interface SaleDetailModalProps {
  sale: TSale | null;
  onClose: () => void;
  onDeleted?: () => void;
}

const PAYMENT_LABEL_KEY: Record<string, string> = {
  cash: 'cash',
  mobile_money: 'mobile_money',
  card: 'card',
  credit: 'reservations',
};

export const SaleDetailModal = ({
  sale,
  onClose,
  onDeleted,
}: SaleDetailModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [imgFailed, setImgFailed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setConfirmingDelete(false);
    setDeleting(false);
    setCopied(false);
  }, [sale?._id]);

  const handleCopyId = async () => {
    if (!sale) return;
    const ok = await copyToClipboard(sale._id);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrintReceipt = () => {
    if (!sale) return;
    const currency = renderCurrency(sale.currency);
    const dateStr = sale.createdAt
      ? `${getDateFormat(sale.createdAt, lang, 1)} ${getHourFormat(sale.createdAt, lang)}`
      : '';
    const payLabel = t(PAYMENT_LABEL_KEY[(sale.payment_method || 'cash').toLowerCase()] || 'cash');

    const receiptHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Yambi - ${sale._id}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #111; max-width: 340px; margin: 0 auto; }
  h1 { font-size: 18px; margin: 0 0 4px; text-align: center; }
  .sub { font-size: 12px; color: #666; text-align: center; margin-bottom: 16px; }
  .row { display: flex; justify-content: space-between; font-size: 13px; padding: 6px 0; border-bottom: 1px dashed #ddd; }
  .total { font-size: 16px; font-weight: 700; border-bottom: none; padding-top: 10px; }
  .mono { font-family: monospace; }
</style>
</head>
<body>
  <h1>Yambi</h1>
  <div class="sub">${dateStr}</div>
  <div class="row"><span>${t('item_name')}</span><strong>${sale.item_name || sale.item_id}</strong></div>
  <div class="row"><span>${t('quantity')}</span><span class="mono">x${sale.quantity}</span></div>
  <div class="row"><span>${t('selling_price')}</span><span class="mono">${sale.unit_price.toLocaleString()} ${currency}</span></div>
  ${sale.discount ? `<div class="row"><span>${t('discount')}</span><span class="mono">-${sale.discount.toLocaleString()} ${currency}</span></div>` : ''}
  <div class="row"><span>${t('payment_type')}</span><span>${payLabel}</span></div>
  ${sale.buyer_name ? `<div class="row"><span>${t('buyer_name')}</span><span>${sale.buyer_name}</span></div>` : ''}
  ${sale.buyer_phone ? `<div class="row"><span>${t('buyer_phone')}</span><span class="mono">${sale.buyer_phone}</span></div>` : ''}
  <div class="row total"><span>${t('total_amount')}</span><span class="mono">${sale.total_price.toLocaleString()} ${currency}</span></div>
  <div class="sub mono" style="margin-top:16px;">${sale._id}</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=420,height=600');
    if (win) {
      win.document.open();
      win.document.write(receiptHtml);
      win.document.close();
    } else {
      window.print();
    }
  };

  const handleDelete = async () => {
    if (!sale) return;
    setDeleting(true);
    try {
      await deleteSaleOfflineFirst(sale, user.phone_number);
      onDeleted?.();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const currency = sale ? renderCurrency(sale.currency) : 'USD';
  const itemImgUrl = sale ? resolveItemImageUrl(sale.item_image) : '';
  const payKey =
    PAYMENT_LABEL_KEY[(sale?.payment_method || 'cash').toLowerCase()] || 'cash';
  const dateLabel = sale?.createdAt
    ? `${getDateFormat(sale.createdAt, lang)} · ${getHourFormat(sale.createdAt, lang)}`
    : '';

  return (
    <AnimatePresence>
      {sale && (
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
            className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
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
                  {itemImgUrl && !imgFailed ? (
                    <img
                      src={itemImgUrl}
                      alt={sale.item_name || ''}
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Receipt className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex flex-col">
                  <TextBigYambi
                    bold
                    text={sale.item_name || sale.item_id}
                    numberLines={1}
                  />
                  {dateLabel && <TextSmallYambi text={dateLabel} numberLines={1} />}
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

            {/* Total Highlight */}
            <div
              className="rounded-2xl p-4 border flex items-center justify-between gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex flex-col">
                <TextSmallYambi text={t('total_amount')} />
                <TextTitleYambi
                  color="success"
                  className="font-mono"
                  text={`${sale.total_price.toLocaleString()} ${currency}`}
                />
              </div>
              <YambiBadge tone={sale.uploaded ? 'success' : 'warning'}>
                {sale.uploaded ? t('online') : t('waiting_for_network')}
              </YambiBadge>
            </div>

            {/* Details rows */}
            <div className="divide-y divide-[var(--yambi-border)] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('quantity')} />
                <YambiText
                  size="small"
                  bold
                  className="font-mono"
                  text={`x${sale.quantity} (${sale.type_sale === 1 ? t('wholesale_quantity') : t('retail')})`}
                />
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('selling_price')} />
                <YambiText
                  size="small"
                  weight="semibold"
                  className="font-mono"
                  text={`${sale.unit_price.toLocaleString()} ${currency}`}
                />
              </div>
              {Boolean(sale.discount) && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('discount')} />
                  <YambiText
                    size="small"
                    color="error"
                    weight="semibold"
                    className="font-mono"
                    text={`-${(sale.discount || 0).toLocaleString()} ${currency}`}
                  />
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('payment_type')} />
                <YambiText size="small" weight="semibold" text={t(payKey)} />
              </div>
              {sale.buyer_name && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_name')} />
                  <YambiText size="small" weight="semibold" text={sale.buyer_name} />
                </div>
              )}
              {sale.buyer_phone && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_phone')} />
                  <YambiText size="small" className="font-mono" text={sale.buyer_phone} />
                </div>
              )}
              {sale.sale_operator && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('seller')} />
                  <YambiText size="small" text={sale.sale_operator} />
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
                  <span className="max-w-[180px] truncate">{sale._id}</span>
                  {copied ? (
                    <Check className="w-3.5 h-3.5" style={{ color: 'var(--yambi-success)' }} />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Action Buttons: Print (primary) & Delete (outline with 2-step confirm) */}
            <div
              className="flex items-center justify-between gap-2 pt-3 border-t"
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
                    {t('confirm')}
                  </Button>
                </div>
              ) : (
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
              )}

              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={handlePrintReceipt}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('print')}</span>
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SaleDetailModal;
