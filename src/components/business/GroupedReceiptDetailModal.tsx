import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Layers, Package, Printer, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  copyToClipboard,
  getDateFormat,
  getHourFormat,
  renderCurrency,
  resolveItemImageUrl,
} from '../../config/Constants';
import {
  deleteGroupedTransactionOfflineFirst,
  type GroupedReceiptWithItems,
} from '../../db/repositories/groupedTransactionsRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../ui/YambiText';

interface GroupedReceiptDetailModalProps {
  receipt: GroupedReceiptWithItems | null;
  onClose: () => void;
  onDeleted?: () => void;
}

const PAYMENT_LABEL_KEY: Record<string, string> = {
  cash: 'cash',
  mobile_money: 'mobile_money',
  card: 'card',
  credit: 'reservations',
};

export const GroupedReceiptDetailModal = ({
  receipt,
  onClose,
  onDeleted,
}: GroupedReceiptDetailModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
    setDeleting(false);
    setCopied(false);
  }, [receipt?._id]);

  const handleCopyNumber = async () => {
    if (!receipt) return;
    const ok = await copyToClipboard(receipt.receipt_number || receipt._id);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrintGroupedReceipt = () => {
    if (!receipt) return;
    const dateStr = receipt.createdAt
      ? `${getDateFormat(receipt.createdAt, lang, 1)} ${getHourFormat(receipt.createdAt, lang)}`
      : '';
    const payLabel = t(
      PAYMENT_LABEL_KEY[(receipt.payment_method || 'cash').toLowerCase()] || 'cash'
    );

    const itemRowsHtml = receipt.sales
      .map((s) => {
        const cur = renderCurrency(s.currency);
        return `<tr>
          <td style="padding:6px 0;border-bottom:1px dashed #ddd;">
            <strong>${s.item_name || s.item_id}</strong><br/>
            <span style="font-size:11px;color:#666;">${s.quantity} x ${s.unit_price.toLocaleString()} ${cur}</span>
          </td>
          <td style="padding:6px 0;border-bottom:1px dashed #ddd;text-align:right;font-family:monospace;font-weight:600;">
            ${s.total_price.toLocaleString()} ${cur}
          </td>
        </tr>`;
      })
      .join('');

    const totalsHtml = Object.entries(receipt.totalsMap)
      .map(
        ([cur, amt]) =>
          `<div class="row total"><span>${t('total_amount')} (${cur})</span><span class="mono">${amt.toLocaleString()} ${cur}</span></div>`
      )
      .join('');

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Yambi - ${receipt.receipt_number || receipt._id}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 20px; color: #111; max-width: 340px; margin: 0 auto; }
  h1 { font-size: 18px; margin: 0 0 2px; text-align: center; }
  .sub { font-size: 12px; color: #666; text-align: center; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 10px; }
  .row { display: flex; justify-content: space-between; font-size: 13px; padding: 5px 0; }
  .total { font-size: 15px; font-weight: 700; border-top: 1px solid #222; padding-top: 8px; margin-top: 4px; }
  .mono { font-family: monospace; }
</style>
</head>
<body>
  <h1>Yambi</h1>
  <div class="sub mono">${receipt.receipt_number || receipt._id}</div>
  <div class="sub">${dateStr}</div>
  <table>${itemRowsHtml}</table>
  ${receipt.discount_percentage ? `<div class="row"><span>${t('discount')}</span><span class="mono">-${receipt.discount_percentage}%</span></div>` : ''}
  <div class="row"><span>${t('payment_type')}</span><span>${payLabel}</span></div>
  ${receipt.buyer_name ? `<div class="row"><span>${t('buyer_name')}</span><span>${receipt.buyer_name}</span></div>` : ''}
  ${receipt.buyer_phone ? `<div class="row"><span>${t('buyer_phone')}</span><span class="mono">${receipt.buyer_phone}</span></div>` : ''}
  ${totalsHtml}
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=420,height=640');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      window.print();
    }
  };

  const handleDelete = async () => {
    if (!receipt) return;
    setDeleting(true);
    try {
      await deleteGroupedTransactionOfflineFirst(receipt, user.phone_number);
      onDeleted?.();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const payKey =
    PAYMENT_LABEL_KEY[(receipt?.payment_method || 'cash').toLowerCase()] || 'cash';
  const dateLabel = receipt?.createdAt
    ? `${getDateFormat(receipt.createdAt, lang)} · ${getHourFormat(receipt.createdAt, lang)}`
    : '';
  const totalsEntries = receipt ? Object.entries(receipt.totalsMap) : [];

  return (
    <AnimatePresence>
      {receipt && (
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
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--yambi-like-border)',
                    color: 'var(--yambi-btn-bg)',
                  }}
                >
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    {receipt.buyer_name && (
                      <>
                        <TextBigYambi
                          bold
                          text={receipt.buyer_name}
                          numberLines={1}
                        />
                        <span
                          className="text-sm font-bold opacity-40"
                          style={{ color: 'var(--yambi-gray)' }}
                        >
                          ·
                        </span>
                      </>
                    )}
                    <TextBigYambi
                      bold
                      className="font-mono"
                      text={receipt.receipt_number || receipt._id.slice(-8)}
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyNumber()}
                      className="p-1 rounded hover:opacity-75 cursor-pointer"
                      style={{ color: 'var(--yambi-gray)' }}
                    >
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

            {/* Totals by currency */}
            <div
              className="rounded-2xl p-4 border flex items-center justify-between gap-3 flex-wrap"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex flex-col gap-0.5">
                <TextSmallYambi text={t('total_amount')} />
                {totalsEntries.map(([cur, amt]) => (
                  <TextTitleYambi
                    key={cur}
                    color="success"
                    className="font-mono"
                    text={`${amt.toLocaleString()} ${cur}`}
                  />
                ))}
              </div>
              <YambiBadge tone={receipt.uploaded ? 'success' : 'warning'}>
                {receipt.uploaded ? t('online') : t('waiting_for_network')}
              </YambiBadge>
            </div>

            {/* Itemized Articles List */}
            <div className="flex flex-col gap-1">
              <TextSmallYambi
                uppercase
                weight="semibold"
                text={`${t('articles')} (${receipt.sales.length})`}
              />
              <div className="divide-y divide-[var(--yambi-border)]">
                {receipt.sales.map((s) => {
                  const thumbUrl = resolveItemImageUrl(s.item_image);
                  return (
                    <div
                      key={s._id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-lg overflow-hidden border flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--yambi-bg)',
                            borderColor: 'var(--yambi-border)',
                          }}
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={s.item_name || ''}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.display = 'none';
                              }}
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
                            size="small"
                            weight="semibold"
                            text={s.item_name || s.item_id}
                            numberLines={1}
                          />
                          <TextSmallYambi
                            className="font-mono"
                            text={`${s.quantity} x ${s.unit_price.toLocaleString()} ${renderCurrency(s.currency)}`}
                          />
                        </div>
                      </div>
                      <YambiText
                        size="small"
                        bold
                        className="font-mono shrink-0"
                        text={`${s.total_price.toLocaleString()} ${renderCurrency(s.currency)}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Metadata */}
            <div className="divide-y divide-[var(--yambi-border)]">
              <div className="py-2 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('payment_type')} />
                <YambiText size="small" weight="semibold" text={t(payKey)} />
              </div>
              {Boolean(receipt.discount_percentage) && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('discount')} />
                  <YambiText
                    size="small"
                    color="error"
                    bold
                    text={`-${receipt.discount_percentage}%`}
                  />
                </div>
              )}
              {receipt.buyer_name && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_name')} />
                  <YambiText size="small" weight="semibold" text={receipt.buyer_name} />
                </div>
              )}
              {receipt.buyer_phone && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_phone')} />
                  <YambiText size="small" className="font-mono" text={receipt.buyer_phone} />
                </div>
              )}
              {receipt.sale_operator && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('seller')} />
                  <YambiText size="small" text={receipt.sale_operator} />
                </div>
              )}
            </div>

            {/* Actions: Delete (outline) & Print (primary) */}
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
                onClick={handlePrintGroupedReceipt}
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

export default GroupedReceiptDetailModal;
