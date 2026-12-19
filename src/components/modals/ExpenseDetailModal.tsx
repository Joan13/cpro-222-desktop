import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Calendar,
  CloudOff,
  CreditCard,
  DollarSign,
  Edit3,
  Landmark,
  MapPin,
  Printer,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getDateFormat, renderCurrency } from '../../config/Constants';
import {
  printReceiptSmart,
  RESPONSIVE_RECEIPT_CSS,
} from '../../services/printService';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { useAppSelector } from '../../store/app/hooks';
import type { TExpense, TThermalPrinterConfig } from '../../types/types';
import {
  getExpenseCategoryColor,
  getExpenseCategoryIcon,
  type TExpenseCategoryOption,
} from '../../utils/expenseCategories';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../ui/YambiText';

interface ExpenseDetailModalProps {
  expense: TExpense | null;
  lang: string;
  businessName?: string;
  salesPointName?: string;
  categories?: TExpenseCategoryOption[];
  onClose: () => void;
  onEdit: (expense: TExpense) => void;
  onDelete: (expense: TExpense) => void;
}

const FALLBACK_PRINTER_CONFIG: TThermalPrinterConfig = {
  enabled: false,
  mode: 'system',
  host: '',
  port: 9100,
  printerName: '',
  paperWidthMm: 80,
  openDrawer: false,
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const ExpenseDetailModal = ({
  expense,
  lang,
  businessName,
  salesPointName,
  categories,
  onClose,
  onEdit,
  onDelete,
}: ExpenseDetailModalProps) => {
  const { t } = useTranslation();
  const { printerConfig } = useAppSelector(selectPersistedApp);
  const [printing, setPrinting] = useState(false);

  if (!expense) return null;

  const currency = renderCurrency(expense.currency_code || expense.currency);
  const qty = Math.max(1, Number(expense.quantity) || 1);
  const unitAmount = Number(expense.amount) || 0;
  const totalAmount = unitAmount * qty;
  const isDebt = expense.debt === 1;
  const isDeleted = expense.expense_active === 2;
  const paymentType = expense.payment_type ?? (isDebt ? 0 : 1);
  const walletNum = Math.max(1, Number(expense.wallet) || 1);

  const catOption =
    expense.category_id && categories
      ? categories.find((c) => c.id === expense.category_id)
      : undefined;
  const categoryLabel =
    catOption?.name ||
    (expense.category && !/^\d+$/.test(expense.category) ? expense.category : '');
  const catColor = getExpenseCategoryColor(expense.category_id, 'var(--yambi-error)');
  const CatIcon = getExpenseCategoryIcon(expense.category_id);

  const paymentLabel = isDebt
    ? t('debt')
    : paymentType === 2
    ? t('card')
    : paymentType === 3
    ? t('bank')
    : t('cash');

  const PaymentIcon =
    paymentType === 2 ? CreditCard : paymentType === 3 ? Landmark : DollarSign;

  const formattedDate = expense.createdAt
    ? getDateFormat(expense.createdAt, lang, 1)
    : '';

  const handlePrint = async () => {
    setPrinting(true);
    try {
      const activePrinter = printerConfig || FALLBACK_PRINTER_CONFIG;
      const receiptId = expense._id.slice(-8).toUpperCase();

      const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>${RESPONSIVE_RECEIPT_CSS}</style>
</head>
<body>
  <div class="receipt">
    <h1>${escapeHtml(businessName || 'Yambi')}</h1>
    <div class="sub">${escapeHtml(t('expenses'))} #${escapeHtml(receiptId)}</div>
    ${salesPointName ? `<div class="sub">${escapeHtml(salesPointName)}</div>` : ''}
    ${formattedDate ? `<div class="sub">${escapeHtml(formattedDate)}</div>` : ''}
    <div class="row"><span>${escapeHtml(t('title'))}</span><strong>${escapeHtml(expense.title)}</strong></div>
    ${categoryLabel ? `<div class="row"><span>${escapeHtml(t('category'))}</span><span>${escapeHtml(categoryLabel)}</span></div>` : ''}
    <div class="row"><span>${escapeHtml(t('payment_type'))}</span><span>${escapeHtml(paymentLabel)}</span></div>
    <div class="row"><span>${escapeHtml(t('wallet'))}</span><span>${escapeHtml(t('wallet'))} ${walletNum}${walletNum === 1 ? ` (${escapeHtml(t('primary'))})` : ''}</span></div>
    <div class="row"><span>${escapeHtml(t('amount'))}</span><span class="mono">${unitAmount.toLocaleString()} ${escapeHtml(currency)}</span></div>
    <div class="row"><span>${escapeHtml(t('quantity'))}</span><span class="mono">×${qty}</span></div>
    <div class="row total"><span>${escapeHtml(t('total'))}</span><span class="mono">${totalAmount.toLocaleString()} ${escapeHtml(currency)}</span></div>
    ${expense.notes ? `<div class="row"><span>${escapeHtml(t('description'))}</span><span>${escapeHtml(expense.notes)}</span></div>` : ''}
  </div>
</body>
</html>`;

      await printReceiptSmart(
        activePrinter,
        {
          title: businessName || 'Yambi',
          subtitle: salesPointName || t('expenses'),
          receipt_number: `EXP-${receiptId}`,
          date_str: formattedDate,
          payment_method: paymentLabel,
          lines: [
            {
              name: expense.title,
              qty_price: `${qty} × ${unitAmount.toLocaleString()} ${currency}`,
              total: `${totalAmount.toLocaleString()} ${currency}`,
            },
          ],
          totals: [
            {
              label: t('total'),
              value: `${totalAmount.toLocaleString()} ${currency}`,
            },
          ],
          footer: expense.notes || undefined,
        },
        html
      );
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
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--yambi-modal-bg)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-6 py-4 border-b shrink-0"
            style={{ borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                style={{
                  backgroundColor: `${catColor}18`,
                  borderColor: `${catColor}35`,
                  color: catColor,
                }}
              >
                <CatIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <TextBigYambi bold text={expense.title} numberLines={1} />
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  {isDeleted && (
                    <YambiBadge tone="error">{t('deleted')}</YambiBadge>
                  )}
                  {categoryLabel && (
                    <YambiBadge tone="default">{categoryLabel}</YambiBadge>
                  )}
                  {isDebt ? (
                    <YambiBadge tone="error">{t('debt')}</YambiBadge>
                  ) : (
                    <YambiBadge tone="default">{paymentLabel}</YambiBadge>
                  )}
                  {expense.uploaded === 0 && (
                    <span
                      className="inline-flex items-center gap-1 text-xs"
                      style={{ color: 'var(--yambi-gray)' }}
                    >
                      <CloudOff className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </div>
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={onClose}>
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Body */}
          <div className="overflow-y-auto px-6 py-5 flex flex-col gap-4">
            {/* Highlighted Amount Card */}
            <div
              className="rounded-2xl border p-4 flex items-center justify-between"
              style={{
                backgroundColor: 'var(--yambi-card)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex flex-col gap-0.5">
                <TextSmallYambi text={t('total')} />
                {qty > 1 && (
                  <TextSmallYambi
                    className="font-mono"
                    text={`${unitAmount.toLocaleString()} ${currency} × ${qty}`}
                  />
                )}
              </div>
              <YambiText
                size="title"
                bold
                color={isDeleted ? 'gray' : 'error'}
                className={`font-mono ${isDeleted ? 'line-through' : ''}`}
                text={`${totalAmount.toLocaleString()} ${currency}`}
              />
            </div>

            {/* Metadata Grid */}
            <div
              className="rounded-2xl border divide-y divide-[var(--yambi-border)]"
              style={{
                backgroundColor: 'var(--yambi-card)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="flex items-center gap-2" style={{ color: 'var(--yambi-gray)' }}>
                  <PaymentIcon className="w-4 h-4" />
                  <span>{t('payment_type')}</span>
                </span>
                <YambiText
                  size="normal"
                  weight="semibold"
                  color={isDebt ? 'error' : 'default'}
                  text={paymentLabel}
                />
              </div>

              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="flex items-center gap-2" style={{ color: 'var(--yambi-gray)' }}>
                  <Wallet className="w-4 h-4" />
                  <span>{t('wallet')}</span>
                </span>
                <YambiText
                  size="normal"
                  weight="semibold"
                  text={`${t('wallet')} ${walletNum}${walletNum === 1 ? ` (${t('primary')})` : ''}`}
                />
              </div>

              {businessName && (
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="flex items-center gap-2" style={{ color: 'var(--yambi-gray)' }}>
                    <Building2 className="w-4 h-4" />
                    <span>{t('business')}</span>
                  </span>
                  <YambiText size="normal" weight="semibold" text={businessName} />
                </div>
              )}

              {salesPointName && (
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="flex items-center gap-2" style={{ color: 'var(--yambi-gray)' }}>
                    <MapPin className="w-4 h-4" />
                    <span>{t('sales_point')}</span>
                  </span>
                  <YambiText size="normal" weight="semibold" text={salesPointName} />
                </div>
              )}

              {formattedDate && (
                <div className="flex items-center justify-between px-4 py-3 text-sm">
                  <span className="flex items-center gap-2" style={{ color: 'var(--yambi-gray)' }}>
                    <Calendar className="w-4 h-4" />
                    <span>{t('date')}</span>
                  </span>
                  <YambiText size="normal" weight="semibold" text={formattedDate} />
                </div>
              )}
            </div>

            {/* Description / Notes */}
            {expense.notes && (
              <div
                className="rounded-2xl border p-4 flex flex-col gap-1.5"
                style={{
                  backgroundColor: 'var(--yambi-card)',
                  borderColor: 'var(--yambi-border)',
                }}
              >
                <TextSmallYambi text={t('description')} />
                <YambiText size="normal" text={expense.notes} />
              </div>
            )}
          </div>

          {/* Footer Actions: Delete (outline), Edit (outline), Print (primary) */}
          <div
            className="flex items-center justify-between gap-2 px-6 py-4 border-t shrink-0 flex-wrap"
            style={{ borderColor: 'var(--yambi-border)' }}
          >
            {!isDeleted ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-[var(--yambi-error)] text-[var(--yambi-error)] hover:bg-[var(--yambi-error)]/10"
                onClick={() => onDelete(expense)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('delete')}</span>
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {!isDeleted && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(expense)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t('edit')}</span>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                loading={printing}
                onClick={() => void handlePrint()}
              >
                {!printing && <Printer className="w-3.5 h-3.5" />}
                <span>{t('print')}</span>
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default ExpenseDetailModal;
