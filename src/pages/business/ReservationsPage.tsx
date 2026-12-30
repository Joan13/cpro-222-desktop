import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Plus, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ReservationDetailModal from '../../components/business/ReservationDetailModal';
import { ReservationRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import { DatePicker } from '../../components/ui/DatePicker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../../components/ui/YambiText';
import {
  createReservationOfflineFirst,
  getReservationsFromSqlite,
  type ReservationWithItem,
} from '../../db/repositories/businessManagementRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';

export const ReservationsPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [reservations, setReservations] = useState<ReservationWithItem[]>([]);
  const [selectedReservation, setSelectedReservation] =
    useState<ReservationWithItem | null>(null);
  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [deposit, setDeposit] = useState('0');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resList, artList] = await Promise.all([
        getReservationsFromSqlite(activeBusinessId),
        getPosArticlesFromSqlite(activeBusinessId),
      ]);
      setReservations(resList);
      setArticles(artList);
      if (!selectedItemId && artList.length > 0) {
        setSelectedItemId(artList[0]._id);
      }
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, selectedItemId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onSyncUpdated = () => {
      void loadData();
    };
    window.addEventListener('yambi:sync-data-updated', onSyncUpdated);
    return () => {
      window.removeEventListener('yambi:sync-data-updated', onSyncUpdated);
    };
  }, [loadData]);

  const selectedArticle = articles.find((a) => a._id === selectedItemId);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !selectedArticle) return;
    const qty = parseFloat(quantity) || 1;
    const total = Number((selectedArticle.selling_price * qty).toFixed(2));
    const dep = parseFloat(deposit) || 0;

    setSaving(true);
    try {
      await createReservationOfflineFirst({
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        itemId: selectedArticle._id,
        quantity: qty,
        totalAmount: total,
        depositAmount: dep,
        currency: selectedArticle.currency,
        buyerName,
        buyerPhone,
        dueDate,
        operatorPhone: user.phone_number,
      });
      setBuyerName('');
      setBuyerPhone('');
      setDueDate('');
      setQuantity('1');
      setDeposit('0');
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSelectReservation = useCallback((r: ReservationWithItem) => {
    setSelectedReservation(r);
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('reservations')} />
          <YambiBadge tone="default">{reservations.length}</YambiBadge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadData()}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={articles.length === 0}
            onClick={() => setModalOpen(true)}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </YambiCard>

      <YambiCard>
        {reservations.length === 0 ? (
          <div className="py-12 text-center">
            <TextSmallYambi text={t('reservations')} />
          </div>
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {reservations.map((r) => (
              <ReservationRowItem
                key={r._id}
                reservation={r}
                lang={lang}
                onSelect={handleSelectReservation}
              />
            ))}
          </div>
        )}
      </YambiCard>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleCreate(e)}
              className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={t('reservations')} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-col gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="w-full justify-between">
                      <span className="truncate">
                        {selectedArticle?.item_name || t('articles')}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-80 max-h-64 overflow-y-auto">
                    {articles.map((a) => (
                      <DropdownMenuItem
                        key={a._id}
                        onSelect={() => setSelectedItemId(a._id)}
                      >
                        {a.item_name} — {a.selling_price.toLocaleString()} {a.currency}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi uppercase weight="semibold" text={t('quantity')} />
                    <input
                      type="number"
                      min="1"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi uppercase weight="semibold" text={t('payed_cash')} />
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={deposit}
                      onChange={(e) => setDeposit(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>
                </div>

                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder={t('buyer_name')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <input
                  type="tel"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder={t('buyer_phone')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('expiry_date')} />
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    placeholder={t('expiry_date')}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  {t('save')}
                </Button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <ReservationDetailModal
        reservation={selectedReservation}
        onClose={() => setSelectedReservation(null)}
        onUpdated={() => void loadData()}
      />
    </div>
  );
};

export default ReservationsPage;
