import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Package,
  Plus,
  ShoppingCart,
  Slash,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDateFormat,
  getHourFormat,
  renderCurrency,
  resolveItemImageUrl,
} from '../../config/Constants';
import {
  addReservationDepositOfflineFirst,
  convertReservationToSaleOfflineFirst,
  updateReservationStatusLocal,
  type ReservationWithItem,
} from '../../db/repositories/businessManagementRepo';
import {
  getPaymentsForReservationFromSqlite,
  normalizePaymentMethodCode,
  type SalePaymentRow,
} from '../../db/repositories/paymentsRepo';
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

interface ReservationDetailModalProps {
  reservation: ReservationWithItem | null;
  onClose: () => void;
  onUpdated?: () => void;
}

const STATUS_TONE: Record<
  number,
  'warning' | 'primary' | 'success' | 'error' | 'default'
> = {
  1: 'warning',
  2: 'primary',
  3: 'success',
  4: 'error',
  5: 'default',
};

export const ReservationDetailModal = ({
  reservation,
  onClose,
  onUpdated,
}: ReservationDetailModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [imgFailed, setImgFailed] = useState(false);
  const [liveReservation, setLiveReservation] =
    useState<ReservationWithItem | null>(reservation);
  const [payments, setPayments] = useState<SalePaymentRow[]>([]);
  const [depositInput, setDepositInput] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'mobile_money' | 'card'>(
    'cash'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    null | { type: 'deposit'; amount: number } | { type: 'convert' } | { type: 'cancel' }
  >(null);

  useEffect(() => {
    setLiveReservation(reservation);
    setImgFailed(false);
    setErrorMsg('');
    setConfirmAction(null);
    setPayMethod('cash');
    setDepositInput(
      reservation && reservation.remaining_amount > 0
        ? String(reservation.remaining_amount)
        : ''
    );
    if (reservation?._id) {
      void getPaymentsForReservationFromSqlite(reservation._id).then(setPayments);
    } else {
      setPayments([]);
    }
  }, [reservation]);

  const activeRes = liveReservation || reservation;
  const currency = activeRes ? renderCurrency(activeRes.currency) : 'USD';
  const imgUrl = activeRes ? resolveItemImageUrl(activeRes.item_image) : '';
  const isActive =
    activeRes !== null && (activeRes.status === 1 || activeRes.status === 2);
  const isFullyPaid =
    activeRes !== null && Number(activeRes.remaining_amount) <= 0.009;
  const statusKey = activeRes
    ? `reservation_status_${activeRes.status}`
    : 'reservation_status_1';
  const createdLabel = activeRes?.createdAt
    ? `${getDateFormat(activeRes.createdAt, lang, 1)} · ${getHourFormat(activeRes.createdAt, lang)}`
    : '';

  const requestDepositConfirm = () => {
    if (!activeRes) return;
    const amt = parseFloat(depositInput);
    if (isNaN(amt) || amt <= 0) {
      setErrorMsg(t('enter_payment_amount'));
      return;
    }
    if (Math.round(amt * 100) > Math.round(activeRes.remaining_amount * 100)) {
      setErrorMsg(t('amount_exceeds_balance'));
      return;
    }
    setErrorMsg('');
    setConfirmAction({ type: 'deposit', amount: Number(amt.toFixed(2)) });
  };

  const executeConfirmedAction = async () => {
    if (!activeRes || !confirmAction || busy) return;
    setBusy(true);
    try {
      if (confirmAction.type === 'deposit') {
        const updated = await addReservationDepositOfflineFirst({
          reservation: activeRes,
          amount: confirmAction.amount,
          paymentMethod: payMethod,
          operatorPhone: user.phone_number,
        });
        setConfirmAction(null);
        if (updated) {
          setLiveReservation(updated);
          setDepositInput(
            updated.remaining_amount > 0 ? String(updated.remaining_amount) : ''
          );
        }
        const refreshedPayments = await getPaymentsForReservationFromSqlite(
          activeRes._id
        );
        setPayments(refreshedPayments);
        onUpdated?.();
      } else if (confirmAction.type === 'convert') {
        if (!isFullyPaid) return;
        await convertReservationToSaleOfflineFirst({
          reservation: activeRes,
          paymentMethod: payMethod,
          operatorPhone: user.phone_number,
          operatorId: user.user_id,
        });
        setConfirmAction(null);
        onUpdated?.();
        onClose();
      } else if (confirmAction.type === 'cancel') {
        await updateReservationStatusLocal(activeRes._id, 4);
        setConfirmAction(null);
        onUpdated?.();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {reservation && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && onClose()}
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
            {/* Header with Article Thumbnail */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-12 h-12 rounded-xl overflow-hidden border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  {imgUrl && !imgFailed ? (
                    <img
                      src={imgUrl}
                      alt={reservation.item_name || ''}
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package
                      className="w-5 h-5 opacity-45"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                  )}
                </div>
                <div className="min-w-0 flex flex-col gap-0.5">
                  <TextBigYambi
                    bold
                    text={reservation.item_name || reservation.item_id}
                    numberLines={1}
                  />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <YambiBadge tone={STATUS_TONE[reservation.status] || 'default'}>
                      {t(statusKey)}
                    </YambiBadge>
                    <YambiBadge tone="default">x{reservation.quantity}</YambiBadge>
                  </div>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={busy}
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Financial Summary */}
            <div
              className="rounded-2xl p-4 border flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-col">
                  <TextSmallYambi text={t('total_amount')} />
                  <TextTitleYambi
                    color="high"
                    className="font-mono"
                    text={`${reservation.total_amount.toLocaleString()} ${currency}`}
                  />
                </div>
                {reservation.due_date && (
                  <YambiBadge tone="warning">
                    <CalendarClock className="w-3 h-3" />
                    <span>{reservation.due_date.slice(0, 10)}</span>
                  </YambiBadge>
                )}
              </div>

              <div
                className="grid grid-cols-2 gap-2 pt-2.5 border-t"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <div className="flex flex-col">
                  <TextSmallYambi text={t('deposit_paid')} />
                  <YambiText
                    size="normal"
                    bold
                    color="success"
                    className="font-mono"
                    text={`${(activeRes?.deposit_amount ?? 0).toLocaleString()} ${currency}`}
                  />
                </div>
                <div className="flex flex-col text-right">
                  <TextSmallYambi text={t('remaining_reserved')} />
                  <YambiText
                    size="normal"
                    bold
                    color={(activeRes?.remaining_amount ?? 0) > 0 ? 'error' : 'success'}
                    className="font-mono"
                    text={`${(activeRes?.remaining_amount ?? 0).toLocaleString()} ${currency}`}
                  />
                </div>
              </div>
            </div>

            {/* Add Deposit / Installment Form when Active and Remaining > 0 */}
            {isActive && !isFullyPaid && (
              <div
                className="rounded-2xl p-3.5 border flex flex-col gap-2.5"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.06)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                }}
              >
                <TextSmallYambi
                  uppercase
                  weight="semibold"
                  text={t('deposit_amount')}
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
                    max={reservation.remaining_amount}
                    step="any"
                    value={depositInput}
                    onChange={(e) => {
                      setDepositInput(e.target.value);
                      setErrorMsg('');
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
                    disabled={busy}
                    onClick={requestDepositConfirm}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('add')}</span>
                  </Button>
                </div>

                {errorMsg && (
                  <YambiText size="small" color="error" text={errorMsg} />
                )}
              </div>
            )}

            {/* Deposit / Installment Payment History */}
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

            {/* Buyer & Date Details */}
            <div className="divide-y divide-[var(--yambi-border)]">
              {reservation.buyer_name && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_name')} />
                  <YambiText
                    size="small"
                    weight="semibold"
                    text={reservation.buyer_name}
                  />
                </div>
              )}
              {reservation.buyer_phone && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('buyer_phone')} />
                  <YambiText
                    size="small"
                    className="font-mono"
                    text={reservation.buyer_phone}
                  />
                </div>
              )}
              {createdLabel && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('date')} />
                  <TextSmallYambi text={createdLabel} />
                </div>
              )}
            </div>

            {/* Footer Actions: Cancel (outline) & Convert to Sale (primary) */}
            {isActive && (
              <div
                className="flex items-center justify-between gap-2 pt-3 border-t flex-wrap"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => setConfirmAction({ type: 'cancel' })}
                  className="border-[var(--yambi-error)]/40 text-[var(--yambi-error)] hover:bg-[var(--yambi-error)]/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('cancel')}</span>
                </Button>

                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={busy || !isFullyPaid}
                  title={!isFullyPaid ? t('remaining_balance') : t('complete_as_sale')}
                  onClick={() => setConfirmAction({ type: 'convert' })}
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>{t('complete_as_sale')}</span>
                </Button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}

      {/* Confirmation Box for Deposit / Convert to Sale / Cancel */}
      {reservation && confirmAction && (
        <motion.div
          key="confirm-reservation-action"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && setConfirmAction(null)}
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
            <div className="flex items-center gap-2.5">
              <CheckCircle2
                className="w-5 h-5 shrink-0"
                style={{
                  color:
                    confirmAction.type === 'cancel'
                      ? 'var(--yambi-error)'
                      : 'var(--yambi-success)',
                }}
              />
              <TextBigYambi
                bold
                text={
                  confirmAction.type === 'deposit'
                    ? t('confirm_payment')
                    : confirmAction.type === 'convert'
                      ? t('complete_as_sale')
                      : t('cancel')
                }
              />
            </div>

            <YambiText
              size="small"
              color="gray"
              text={
                confirmAction.type === 'deposit'
                  ? `${confirmAction.amount.toLocaleString()} ${currency}`
                  : `${reservation.item_name || reservation.item_id} · ${reservation.total_amount.toLocaleString()} ${currency}`
              }
            />

            <div
              className="flex items-center justify-end gap-2 pt-2 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant={
                  confirmAction.type === 'cancel' ? 'destructive' : 'default'
                }
                size="sm"
                loading={busy}
                onClick={() => void executeConfirmedAction()}
              >
                {t('continue')}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ReservationDetailModal;
