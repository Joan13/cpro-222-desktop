import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  Check,
  Clock,
  Copy,
  CreditCard,
  Plus,
  Printer,
  Receipt,
  Slash,
  Smartphone,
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
import {
  addSalePaymentOfflineFirst,
  computeSalePaymentSummary,
  getPaymentsForSaleFromSqlite,
  normalizePaymentMethodCode,
  type SalePaymentRow,
} from '../../db/repositories/paymentsRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { printEscPosReceipt } from '../../services/nativeDesktopService';
import { useAppSelector } from '../../store/app/hooks';
import {
  defaultThermalPrinterConfig,
  selectPersistedApp,
} from '../../store/reducers/persistedAppSlice';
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
  const { langApp, printerConfig: rawPrinterConfig } =
    useAppSelector(selectPersistedApp);
  const printerConfig = {
    ...defaultThermalPrinterConfig,
    ...(rawPrinterConfig || {}),
  };
  const lang = resolveLanguageCode(langApp || undefined);

  const [imgFailed, setImgFailed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  // Payments & installment state
  const [payments, setPayments] = useState<SalePaymentRow[]>([]);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [installmentMethod, setInstallmentMethod] = useState<
    'cash' | 'mobile_money' | 'card'
  >('cash');
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [pendingConfirmPayment, setPendingConfirmPayment] = useState<{
    amount: number;
    isFull: boolean;
  } | null>(null);

  const loadPayments = useCallback(async (saleId: string) => {
    const rows = await getPaymentsForSaleFromSqlite(saleId);
    setPayments(rows);
  }, []);

  useEffect(() => {
    setImgFailed(false);
    setConfirmingDelete(false);
    setDeleting(false);
    setCopied(false);
    setPaymentError('');
    setPendingConfirmPayment(null);
    setInstallmentMethod('cash');
    if (sale?._id) {
      void loadPayments(sale._id);
    } else {
      setPayments([]);
    }
  }, [loadPayments, sale?._id]);

  const paymentSummary = useMemo(
    () => (sale ? computeSalePaymentSummary(sale, payments) : null),
    [payments, sale]
  );

  useEffect(() => {
    if (paymentSummary && paymentSummary.remainingAmount > 0) {
      setPaymentAmountInput(String(paymentSummary.remainingAmount));
    } else {
      setPaymentAmountInput('');
    }
  }, [paymentSummary]);

  const requestConfirmInstallment = (payFull: boolean) => {
    if (!sale || !paymentSummary || savingPayment) return;
    const amt = payFull
      ? paymentSummary.remainingAmount
      : parseFloat(paymentAmountInput);

    if (isNaN(amt) || amt <= 0) {
      setPaymentError(t('enter_payment_amount'));
      return;
    }
    if (Math.round(amt * 100) > Math.round(paymentSummary.remainingAmount * 100)) {
      setPaymentError(t('amount_exceeds_balance'));
      return;
    }

    setPaymentError('');
    setPendingConfirmPayment({
      amount: Number(amt.toFixed(2)),
      isFull: payFull || Math.round(amt * 100) >= Math.round(paymentSummary.remainingAmount * 100),
    });
  };

  const executeConfirmedInstallment = async () => {
    if (!sale || !pendingConfirmPayment || savingPayment) return;

    setSavingPayment(true);
    try {
      await addSalePaymentOfflineFirst({
        sale,
        amount: pendingConfirmPayment.amount,
        paymentMethod: installmentMethod,
        operatorPhone: user.phone_number,
      });
      setPendingConfirmPayment(null);
      await loadPayments(sale._id);
      onDeleted?.();
    } finally {
      setSavingPayment(false);
    }
  };

  const handleCopyId = async () => {
    if (!sale) return;
    const ok = await copyToClipboard(sale._id);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrintReceipt = async () => {
    if (!sale) return;
    const currency = renderCurrency(sale.currency);
    const dateStr = sale.createdAt
      ? `${getDateFormat(sale.createdAt, lang, 1)} ${getHourFormat(sale.createdAt, lang)}`
      : '';
    const payLabel = t(PAYMENT_LABEL_KEY[(sale.payment_method || 'cash').toLowerCase()] || 'cash');

    // If ESC/POS thermal printer is enabled in Settings, print directly via Rust
    if (printerConfig.enabled) {
      const totals: Array<{ label: string; value: string }> = [
        {
          label: t('total_amount'),
          value: `${sale.total_price.toLocaleString()} ${currency}`,
        },
      ];
      if (paymentSummary && !paymentSummary.isPaid) {
        totals.push({
          label: t('amount_paid'),
          value: `${paymentSummary.paidAmount.toLocaleString()} ${currency}`,
        });
        totals.push({
          label: t('remaining_balance'),
          value: `${paymentSummary.remainingAmount.toLocaleString()} ${currency}`,
        });
      }
      const res = await printEscPosReceipt(printerConfig, {
        title: 'Yambi',
        receipt_number: sale._id.slice(-8).toUpperCase(),
        date_str: dateStr,
        buyer_name: sale.buyer_name || undefined,
        buyer_phone: sale.buyer_phone || undefined,
        payment_method: `${t('payment_type')}: ${payLabel}`,
        lines: [
          {
            name: sale.item_name || sale.item_id,
            qty_price: `${sale.quantity} x ${sale.unit_price.toLocaleString()} ${currency}`,
            total: `${sale.total_price.toLocaleString()} ${currency}`,
          },
        ],
        totals,
        footer: 'Yambi',
      });
      if (res.ok) return;
    }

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
  ${
    paymentSummary && !paymentSummary.isPaid
      ? `<div class="row"><span>${t('amount_paid')}</span><span class="mono">${paymentSummary.paidAmount.toLocaleString()} ${currency}</span></div>
         <div class="row"><span>${t('remaining_balance')}</span><strong class="mono">${paymentSummary.remainingAmount.toLocaleString()} ${currency}</strong></div>`
      : ''
  }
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
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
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

            {/* Total & Payment Status Highlight */}
            <div
              className="rounded-2xl p-4 border flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-col">
                  <TextSmallYambi text={t('total_amount')} />
                  <TextTitleYambi
                    color={paymentSummary?.isPaid ? 'success' : 'high'}
                    className="font-mono"
                    text={`${sale.total_price.toLocaleString()} ${currency}`}
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {paymentSummary && (
                    <YambiBadge
                      tone={
                        paymentSummary.isPaid
                          ? 'success'
                          : paymentSummary.isPartial
                            ? 'warning'
                            : 'error'
                      }
                    >
                      {paymentSummary.isPaid
                        ? t('paid')
                        : paymentSummary.isPartial
                          ? t('partially_paid')
                          : t('debt')}
                    </YambiBadge>
                  )}
                  <YambiBadge tone={sale.uploaded ? 'success' : 'warning'}>
                    {sale.uploaded ? t('online') : t('waiting_for_network')}
                  </YambiBadge>
                </div>
              </div>

              {paymentSummary && !paymentSummary.isPaid && (
                <div
                  className="grid grid-cols-2 gap-2 pt-2.5 border-t"
                  style={{ borderColor: 'var(--yambi-border)' }}
                >
                  <div className="flex flex-col">
                    <TextSmallYambi text={t('amount_paid')} />
                    <YambiText
                      size="normal"
                      bold
                      color="success"
                      className="font-mono"
                      text={`${paymentSummary.paidAmount.toLocaleString()} ${currency}`}
                    />
                  </div>
                  <div className="flex flex-col text-right">
                    <TextSmallYambi text={t('remaining_balance')} />
                    <YambiText
                      size="normal"
                      bold
                      color="error"
                      className="font-mono"
                      text={`${paymentSummary.remainingAmount.toLocaleString()} ${currency}`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Record Partial / Full Payment when Debt Remains */}
            {paymentSummary && !paymentSummary.isPaid && (
              <div
                className="rounded-2xl p-3.5 border flex flex-col gap-2.5"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.06)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('partial_payment')}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingPayment}
                    onClick={() => requestConfirmInstallment(true)}
                    className="h-7 text-xs"
                  >
                    {t('full_payment')}
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'cash', label: t('cash'), icon: Banknote },
                      { id: 'mobile_money', label: t('mobile_money'), icon: Smartphone },
                      { id: 'card', label: t('card'), icon: CreditCard },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <Button
                        key={opt.id}
                        type="button"
                        size="sm"
                        variant={installmentMethod === opt.id ? 'default' : 'outline'}
                        onClick={() => setInstallmentMethod(opt.id)}
                        className="h-8 px-2 text-xs"
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </Button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={paymentSummary.remainingAmount}
                    step="any"
                    value={paymentAmountInput}
                    onChange={(e) => {
                      setPaymentAmountInput(e.target.value);
                      setPaymentError('');
                    }}
                    placeholder={t('enter_payment_amount')}
                    className="flex-1 px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingPayment}
                    onClick={() => requestConfirmInstallment(false)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('add')}</span>
                  </Button>
                </div>

                {paymentError && (
                  <YambiText size="small" color="error" text={paymentError} />
                )}
              </div>
            )}

            {/* Payment History */}
            {payments.length > 0 && (
              <div className="flex flex-col gap-1">
                <TextSmallYambi
                  uppercase
                  weight="semibold"
                  text={`${t('payment_history')} (${payments.length})`}
                />
                <div className="divide-y divide-[var(--yambi-border)]">
                  {payments.map((pmt) => {
                    const statusNum = Number(pmt.payment_status);
                    const isSuccess = statusNum === 2;
                    const isCancelled = statusNum === 4;
                    const mCode = normalizePaymentMethodCode(pmt.payment_method);
                    const methodLabel = isCancelled
                      ? t('payment_cancelled')
                      : isSuccess
                        ? mCode === 2
                          ? t('paid_mobile_money')
                          : mCode === 3
                            ? t('paid_card')
                            : t('paid_cash')
                        : t('payment_pending');
                    const pmtDate = pmt.createdAt
                      ? `${getDateFormat(pmt.createdAt, lang, 1)} ${getHourFormat(pmt.createdAt, lang)}`
                      : '';
                    return (
                      <div
                        key={pmt._id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: isCancelled
                                ? 'var(--yambi-bg)'
                                : isSuccess
                                  ? 'rgba(34, 197, 94, 0.14)'
                                  : 'rgba(245, 158, 11, 0.14)',
                              color: isCancelled
                                ? 'var(--yambi-gray)'
                                : isSuccess
                                  ? 'var(--yambi-success)'
                                  : '#f59e0b',
                            }}
                          >
                            {isCancelled ? (
                              <Slash className="w-3 h-3" />
                            ) : isSuccess ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                          </span>
                          <div className="min-w-0 flex flex-col">
                            <YambiText
                              size="small"
                              weight="semibold"
                              text={methodLabel}
                              numberLines={1}
                            />
                            {pmtDate && <TextSmallYambi text={pmtDate} numberLines={1} />}
                          </div>
                        </div>
                        <YambiText
                          size="small"
                          bold
                          color={isCancelled ? 'gray' : isSuccess ? 'success' : 'high'}
                          className="font-mono shrink-0"
                          text={`${Number(pmt.amount || 0).toLocaleString()} ${renderCurrency(pmt.currency)}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Details rows */}
            <div className="divide-y divide-[var(--yambi-border)] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('quantity')} />
                <YambiText
                  size="small"
                  bold
                  className="font-mono"
                  text={`x${sale.quantity}`}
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
                onClick={() => void handlePrintReceipt()}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('print')}</span>
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Confirmation modal for full or partial payment */}
      {sale && pendingConfirmPayment && (
        <motion.div
          key="confirm-sale-payment"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !savingPayment && setPendingConfirmPayment(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="flex flex-col gap-1">
              <TextBigYambi bold text={t('confirm_payment')} />
              <YambiText
                size="small"
                color="gray"
                text={
                  pendingConfirmPayment.isFull
                    ? t('confirm_mark_paid')
                    : t('partial_payment')
                }
              />
            </div>

            <div
              className="rounded-xl p-3.5 border flex flex-col gap-1.5"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <TextSmallYambi text={t('payment_amount')} />
                <YambiText
                  size="normal"
                  bold
                  color="success"
                  className="font-mono"
                  text={`${pendingConfirmPayment.amount.toLocaleString()} ${currency}`}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <TextSmallYambi text={t('payment_method')} />
                <YambiText
                  size="small"
                  weight="semibold"
                  text={t(
                    installmentMethod === 'mobile_money'
                      ? 'mobile_money'
                      : installmentMethod === 'card'
                        ? 'card'
                        : 'cash'
                  )}
                />
              </div>
            </div>

            <div
              className="flex items-center justify-end gap-2 pt-2 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingPayment}
                onClick={() => setPendingConfirmPayment(null)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                loading={savingPayment}
                onClick={() => void executeConfirmedInstallment()}
              >
                {t('confirm_payment')}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SaleDetailModal;
