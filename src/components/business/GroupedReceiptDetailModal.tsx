import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  Check,
  Clock,
  Copy,
  CreditCard,
  Layers,
  Package,
  Printer,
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
import { getBusinessUsersFromSqlite } from '../../db/repositories/businessManagementRepo';
import {
  deleteGroupedTransactionOfflineFirst,
  type GroupedReceiptWithItems,
} from '../../db/repositories/groupedTransactionsRepo';
import {
  addSalePaymentOfflineFirst,
  computeSalePaymentSummary,
  getPaymentsBySaleIdsFromSqlite,
  normalizePaymentMethodCode,
  type SalePaymentRow,
} from '../../db/repositories/paymentsRepo';
import { resolveLanguageCode } from '../../lang/languages';
import {
  printReceiptSmart,
  RESPONSIVE_RECEIPT_CSS,
} from '../../services/printService';
import { useAppSelector } from '../../store/app/hooks';
import {
  defaultThermalPrinterConfig,
  selectPersistedApp,
} from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser } from '../../types/types';
import { resolveUserDisplayLabel } from '../../utils/userDisplay';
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
  const { langApp, printerConfig: rawPrinterConfig } =
    useAppSelector(selectPersistedApp);
  const printerConfig = {
    ...defaultThermalPrinterConfig,
    ...(rawPrinterConfig || {}),
  };
  const lang = resolveLanguageCode(langApp || undefined);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [paymentsBySale, setPaymentsBySale] = useState<
    Map<string, SalePaymentRow[]>
  >(new Map());
  const [staffList, setStaffList] = useState<TBusinessUser[]>([]);
  const [settlingAll, setSettlingAll] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<'cash' | 'mobile_money' | 'card'>(
    'cash'
  );
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [payError, setPayError] = useState('');

  const loadReceiptPayments = useCallback(async (r: GroupedReceiptWithItems) => {
    const ids = r.sales.map((s) => s._id);
    const map = await getPaymentsBySaleIdsFromSqlite(ids);
    setPaymentsBySale(map);
  }, []);

  useEffect(() => {
    setConfirmingDelete(false);
    setDeleting(false);
    setCopied(false);
    setPayModalOpen(false);
    setPayError('');
    if (receipt) {
      void loadReceiptPayments(receipt);
      if (receipt.business_id) {
        void getBusinessUsersFromSqlite(receipt.business_id).then(setStaffList);
      }
    } else {
      setPaymentsBySale(new Map());
      setStaffList([]);
    }
  }, [loadReceiptPayments, receipt]);

  const groupedPaymentStats = useMemo(() => {
    if (!receipt || receipt.sales.length === 0) {
      return {
        isFullyPaid: true,
        hasAnyPaid: false,
        paidByCurrency: {} as Record<string, number>,
        remainingByCurrency: {} as Record<string, number>,
        unpaidSales: [] as Array<{
          sale: GroupedReceiptWithItems['sales'][number];
          remaining: number;
        }>,
      };
    }

    const paidByCurrency: Record<string, number> = {};
    const remainingByCurrency: Record<string, number> = {};
    const unpaidSales: Array<{
      sale: GroupedReceiptWithItems['sales'][number];
      remaining: number;
    }> = [];
    let hasAnyPaid = false;

    for (const s of receipt.sales) {
      const cur = renderCurrency(s.currency);
      const summary = computeSalePaymentSummary(
        s,
        paymentsBySale.get(s._id) || []
      );
      paidByCurrency[cur] = Number(
        ((paidByCurrency[cur] || 0) + summary.paidAmount).toFixed(2)
      );
      remainingByCurrency[cur] = Number(
        ((remainingByCurrency[cur] || 0) + summary.remainingAmount).toFixed(2)
      );
      if (summary.paidAmount > 0) hasAnyPaid = true;
      if (summary.remainingAmount > 0.009) {
        unpaidSales.push({ sale: s, remaining: summary.remainingAmount });
      }
    }

    return {
      isFullyPaid: unpaidSales.length === 0,
      hasAnyPaid,
      paidByCurrency,
      remainingByCurrency,
      unpaidSales,
    };
  }, [paymentsBySale, receipt]);

  const allReceiptPayments = useMemo(() => {
    if (!receipt) return [];
    const saleNameById = new Map<string, string>();
    for (const s of receipt.sales) {
      saleNameById.set(s._id, s.item_name || s.item_id);
    }
    const list: Array<SalePaymentRow & { itemName: string }> = [];
    for (const s of receipt.sales) {
      const pmts = paymentsBySale.get(s._id) || [];
      for (const p of pmts) {
        list.push({ ...p, itemName: saleNameById.get(s._id) || '' });
      }
    }
    return list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }, [paymentsBySale, receipt]);

  const openConfirmPaymentModal = () => {
    if (!receipt || groupedPaymentStats.unpaidSales.length === 0) return;
    const initialAmounts: Record<string, string> = {};
    for (const [cur, rem] of Object.entries(
      groupedPaymentStats.remainingByCurrency
    )) {
      if (rem > 0.009) {
        initialAmounts[cur] = String(rem);
      }
    }
    setPayAmounts(initialAmounts);
    setPayMethod(
      receipt.payment_method === 'mobile_money' ||
        receipt.payment_method === 'card'
        ? receipt.payment_method
        : 'cash'
    );
    setPayError('');
    setPayModalOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (!receipt || groupedPaymentStats.unpaidSales.length === 0 || settlingAll)
      return;

    // Validate editable amounts per currency
    const remainingPoolByCurrency: Record<string, number> = {};
    let totalToPay = 0;

    for (const [cur, maxRem] of Object.entries(
      groupedPaymentStats.remainingByCurrency
    )) {
      if (maxRem <= 0.009) continue;
      const rawStr = (payAmounts[cur] ?? '').trim();
      const val = rawStr === '' ? 0 : parseFloat(rawStr);
      if (isNaN(val) || val < 0) {
        setPayError(t('enter_payment_amount'));
        return;
      }
      if (Math.round(val * 100) > Math.round(maxRem * 100)) {
        setPayError(t('amount_exceeds_balance'));
        return;
      }
      if (val > 0) {
        remainingPoolByCurrency[cur] = Number(val.toFixed(2));
        totalToPay += val;
      }
    }

    if (totalToPay <= 0) {
      setPayError(t('enter_payment_amount'));
      return;
    }

    setPayError('');
    setSettlingAll(true);
    try {
      for (const entry of groupedPaymentStats.unpaidSales) {
        const cur = renderCurrency(entry.sale.currency);
        const available = remainingPoolByCurrency[cur] || 0;
        if (available <= 0.009) continue;
        const allocated = Number(Math.min(entry.remaining, available).toFixed(2));
        remainingPoolByCurrency[cur] = Number(
          Math.max(0, available - allocated).toFixed(2)
        );
        if (allocated > 0) {
          await addSalePaymentOfflineFirst({
            sale: entry.sale,
            amount: allocated,
            paymentMethod: payMethod,
            operatorPhone: user.phone_number,
          });
        }
      }
      await loadReceiptPayments(receipt);
      setPayModalOpen(false);
      onDeleted?.();
    } finally {
      setSettlingAll(false);
    }
  };

  const handleCopyNumber = async () => {
    if (!receipt) return;
    const ok = await copyToClipboard(receipt.receipt_number || receipt._id);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrintGroupedReceipt = async () => {
    if (!receipt) return;
    const dateStr = receipt.createdAt
      ? `${getDateFormat(receipt.createdAt, lang, 1)} ${getHourFormat(receipt.createdAt, lang)}`
      : '';
    const payLabel = t(
      PAYMENT_LABEL_KEY[(receipt.payment_method || 'cash').toLowerCase()] || 'cash'
    );

    const totals: Array<{ label: string; value: string }> = Object.entries(
      receipt.totalsMap
    ).map(([cur, amt]) => ({
      label: `${t('total_amount')} (${cur})`,
      value: `${amt.toLocaleString()} ${cur}`,
    }));
    if (!groupedPaymentStats.isFullyPaid) {
      for (const [cur, rem] of Object.entries(
        groupedPaymentStats.remainingByCurrency
      )) {
        if (rem > 0.009) {
          totals.push({
            label: `${t('remaining_balance')} (${cur})`,
            value: `${rem.toLocaleString()} ${cur}`,
          });
        }
      }
    }

    const itemRowsHtml = receipt.sales
      .map((s) => {
        const cur = renderCurrency(s.currency);
        return `<tr>
          <td>
            <strong>${s.item_name || s.item_id}</strong><br/>
            <span style="font-size:11px;color:#666;">${s.quantity} x ${s.unit_price.toLocaleString()} ${cur}</span>
          </td>
          <td style="text-align:right;" class="mono">
            <strong>${s.total_price.toLocaleString()} ${cur}</strong>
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

    const unpaidHtml = !groupedPaymentStats.isFullyPaid
      ? Object.entries(groupedPaymentStats.remainingByCurrency)
          .filter(([, rem]) => rem > 0.009)
          .map(
            ([cur, rem]) =>
              `<div class="row"><span>${t('remaining_balance')} (${cur})</span><strong class="mono">${rem.toLocaleString()} ${cur}</strong></div>`
          )
          .join('')
      : '';

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Yambi - ${receipt.receipt_number || receipt._id}</title>
<style>${RESPONSIVE_RECEIPT_CSS}</style>
</head>
<body>
  <div class="receipt">
    <h1>Yambi</h1>
    <div class="sub mono"><strong>${receipt.receipt_number || receipt._id}</strong></div>
    <div class="sub">${dateStr}</div>
    ${receipt.buyer_name ? `<div class="row"><span>${t('buyer_name')}</span><strong>${receipt.buyer_name}</strong></div>` : ''}
    ${receipt.buyer_phone ? `<div class="row"><span>${t('buyer_phone')}</span><span class="mono">${receipt.buyer_phone}</span></div>` : ''}
    <table>${itemRowsHtml}</table>
    <div class="row"><span>${t('payment_type')}</span><span>${payLabel}</span></div>
    ${totalsHtml}
    ${unpaidHtml}
  </div>
</body>
</html>`;

    await printReceiptSmart(
      printerConfig,
      {
        title: 'Yambi',
        receipt_number: receipt.receipt_number || receipt._id.slice(-8),
        date_str: dateStr,
        buyer_name: receipt.buyer_name || undefined,
        buyer_phone: receipt.buyer_phone || undefined,
        payment_method: `${t('payment_type')}: ${payLabel}`,
        lines: receipt.sales.map((s) => {
          const cur = renderCurrency(s.currency);
          return {
            name: s.item_name || s.item_id,
            qty_price: `${s.quantity} x ${s.unit_price.toLocaleString()} ${cur}`,
            total: `${s.total_price.toLocaleString()} ${cur}`,
          };
        }),
        totals,
        footer: 'Yambi',
      },
      html
    );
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

            {/* Totals by currency & Payment Status */}
            <div
              className="rounded-2xl p-4 border flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex flex-col gap-0.5">
                  <TextSmallYambi text={t('total_amount')} />
                  {totalsEntries.map(([cur, amt]) => (
                    <TextTitleYambi
                      key={cur}
                      color={groupedPaymentStats.isFullyPaid ? 'success' : 'high'}
                      className="font-mono"
                      text={`${amt.toLocaleString()} ${cur}`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <YambiBadge
                    tone={
                      groupedPaymentStats.isFullyPaid
                        ? 'success'
                        : groupedPaymentStats.hasAnyPaid
                          ? 'warning'
                          : 'error'
                    }
                  >
                    {groupedPaymentStats.isFullyPaid
                      ? t('paid')
                      : groupedPaymentStats.hasAnyPaid
                        ? t('partially_paid')
                        : t('debt')}
                  </YambiBadge>
                  <YambiBadge tone={receipt.uploaded ? 'success' : 'warning'}>
                    {receipt.uploaded ? t('online') : t('waiting_for_network')}
                  </YambiBadge>
                </div>
              </div>

              {!groupedPaymentStats.isFullyPaid && (
                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-3 flex-wrap"
                  style={{ borderColor: 'var(--yambi-border)' }}
                >
                  <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex flex-col">
                      <TextSmallYambi text={t('amount_paid')} />
                      {Object.entries(groupedPaymentStats.paidByCurrency).map(
                        ([cur, amt]) => (
                          <YambiText
                            key={`gp-${cur}`}
                            size="small"
                            bold
                            color="success"
                            className="font-mono"
                            text={`${amt.toLocaleString()} ${cur}`}
                          />
                        )
                      )}
                    </div>
                    <div className="flex flex-col">
                      <TextSmallYambi text={t('remaining_balance')} />
                      {Object.entries(groupedPaymentStats.remainingByCurrency)
                        .filter(([, amt]) => amt > 0)
                        .map(([cur, amt]) => (
                          <YambiText
                            key={`gr-${cur}`}
                            size="small"
                            bold
                            color="error"
                            className="font-mono"
                            text={`${amt.toLocaleString()} ${cur}`}
                          />
                        ))}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={settlingAll}
                    onClick={openConfirmPaymentModal}
                  >
                    {t('mark_invoice_as_paid')}
                  </Button>
                </div>
              )}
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

            {/* Full Payment / Installment History across all items in this receipt */}
            {allReceiptPayments.length > 0 && (
              <div className="flex flex-col gap-1">
                <TextSmallYambi
                  uppercase
                  weight="semibold"
                  text={`${t('payment_history')} (${allReceiptPayments.length})`}
                />
                <div className="divide-y divide-[var(--yambi-border)]">
                  {allReceiptPayments.map((pmt) => {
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
                              text={`${methodLabel}${pmt.itemName ? ` · ${pmt.itemName}` : ''}`}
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
                  <YambiText
                    size="small"
                    text={resolveUserDisplayLabel(receipt.sale_operator, {
                      currentUser: user,
                      staffList,
                    })}
                  />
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
                onClick={() => void handlePrintGroupedReceipt()}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t('print')}</span>
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Confirmation modal with editable payment amount */}
      {receipt && payModalOpen && (
        <motion.div
          key="confirm-grouped-payment"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !settlingAll && setPayModalOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <TextBigYambi bold text={t('confirm_payment')} />
                <YambiText
                  size="small"
                  color="gray"
                  text={t('confirm_mark_paid')}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={settlingAll}
                onClick={() => setPayModalOpen(false)}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Payment Method */}
            <div className="flex flex-col gap-1.5">
              <TextSmallYambi
                uppercase
                weight="semibold"
                text={t('payment_method')}
              />
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'cash', label: t('cash'), icon: Banknote },
                    {
                      id: 'mobile_money',
                      label: t('mobile_money'),
                      icon: Smartphone,
                    },
                    { id: 'card', label: t('card'), icon: CreditCard },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <Button
                      key={opt.id}
                      type="button"
                      size="sm"
                      variant={payMethod === opt.id ? 'default' : 'outline'}
                      onClick={() => setPayMethod(opt.id)}
                      className="h-8 px-2 text-xs"
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Editable Amount per Currency */}
            <div className="flex flex-col gap-2">
              <TextSmallYambi
                uppercase
                weight="semibold"
                text={t('payment_amount')}
              />
              {Object.entries(groupedPaymentStats.remainingByCurrency)
                .filter(([, rem]) => rem > 0.009)
                .map(([cur, rem]) => (
                  <div key={`pay-in-${cur}`} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={rem}
                        step="any"
                        value={payAmounts[cur] ?? ''}
                        onChange={(e) => {
                          setPayAmounts((prev) => ({
                            ...prev,
                            [cur]: e.target.value,
                          }));
                          setPayError('');
                        }}
                        placeholder={`${rem}`}
                        className="flex-1 px-3 py-2.5 rounded-xl border text-sm font-mono outline-none"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                          color: 'var(--yambi-text)',
                        }}
                      />
                      <span
                        className="text-xs font-mono font-semibold shrink-0"
                        style={{ color: 'var(--yambi-gray)' }}
                      >
                        / {rem.toLocaleString()} {cur}
                      </span>
                    </div>
                  </div>
                ))}
              {payError && (
                <YambiText size="small" color="error" text={payError} />
              )}
            </div>

            <div
              className="flex items-center justify-end gap-2 pt-3 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={settlingAll}
                onClick={() => setPayModalOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant="default"
                size="sm"
                loading={settlingAll}
                onClick={() => void handleConfirmPayment()}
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

export default GroupedReceiptDetailModal;
