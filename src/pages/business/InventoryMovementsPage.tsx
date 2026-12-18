import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ClipboardList, Plus, RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { InventoryMovementRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../../components/ui/YambiText';
import {
  getInventoryMovementsFromSqlite,
  recordInventoryMovementOfflineFirst,
  type InventoryMovementWithItem,
  type StockMovementAction,
} from '../../db/repositories/businessManagementRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';

export const InventoryMovementsPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [movements, setMovements] = useState<InventoryMovementWithItem[]>([]);
  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [action, setAction] = useState<StockMovementAction>('restock_store');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [movList, artList] = await Promise.all([
        getInventoryMovementsFromSqlite(activeBusinessId),
        getPosArticlesFromSqlite(activeBusinessId),
      ]);
      setMovements(movList);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(quantity) || 0;
    if (!activeBusinessId || !selectedItemId || qty <= 0) return;
    setSaving(true);
    try {
      await recordInventoryMovementOfflineFirst({
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        itemId: selectedItemId,
        action,
        quantity: qty,
        reason,
        operatorPhone: user.phone_number,
      });
      setQuantity('1');
      setReason('');
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const selectedArticle = articles.find((a) => a._id === selectedItemId);

  const actionLabels: Record<StockMovementAction, string> = {
    restock_store: `+ ${t('store')}`,
    restock_warehouse: `+ ${t('warehouse')}`,
    transfer_warehouse_to_store: `${t('warehouse')} → ${t('store')}`,
    transfer_store_to_warehouse: `${t('store')} → ${t('warehouse')}`,
  };

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('inventory_movement_history')} />
          <YambiBadge tone="default">{movements.length}</YambiBadge>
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
        {movements.length === 0 ? (
          <div className="py-10 text-center">
            <TextSmallYambi text={t('inventory_movement_history')} />
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--yambi-border)' }}>
            {movements.map((m) => (
              <InventoryMovementRowItem key={m._id} movement={m} lang={lang} />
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
              onSubmit={(e) => void handleSubmit(e)}
              className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={t('inventory_movement')} />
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
                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('articles')} />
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
                          {a.item_name} ({a.items_number_stock})
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('inventory_movement')} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" className="w-full justify-between">
                        <span>{actionLabels[action]}</span>
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-72">
                      {(Object.keys(actionLabels) as StockMovementAction[]).map((k) => (
                        <DropdownMenuItem key={k} onSelect={() => setAction(k)}>
                          {actionLabels[k]}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('quantity')} />
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder={t('enter_quantity')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('enter_description')} />
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('enter_description')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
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
    </div>
  );
};

export default InventoryMovementsPage;
