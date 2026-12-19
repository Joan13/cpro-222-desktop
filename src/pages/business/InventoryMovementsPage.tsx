import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronDown,
  ClipboardList,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import InventoryMovementDetailModal from '../../components/business/InventoryMovementDetailModal';
import { InventoryMovementRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../../components/ui/YambiText';
import {
  getBusinessUsersFromSqlite,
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
import type { TBusinessUser } from '../../types/types';

export const InventoryMovementsPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, langApp } =
    useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [movements, setMovements] = useState<InventoryMovementWithItem[]>([]);
  const [selectedMovement, setSelectedMovement] =
    useState<InventoryMovementWithItem | null>(null);
  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [staffList, setStaffList] = useState<TBusinessUser[]>([]);
  const [loading, setLoading] = useState(false);

  // Add Movement Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [action, setAction] = useState<StockMovementAction>('restock_store');
  const [unitMode, setUnitMode] = useState<'retail' | 'wholesale'>('retail');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [movList, artList, users] = await Promise.all([
        getInventoryMovementsFromSqlite(activeBusinessId),
        getPosArticlesFromSqlite(activeBusinessId),
        getBusinessUsersFromSqlite(activeBusinessId),
      ]);
      setMovements(movList);
      setArticles(artList);
      setStaffList(users);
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

  // All Owners (level 1) and Sales Force Managers (level 2) can manage stock movements
  const canManageStock = useMemo(() => {
    if (staffList.length === 0) return true;
    const me = staffList.find(
      (m) =>
        (m.user_id &&
          (m.user_id === user.user_id || m.user_id === user.phone_number)) ||
        (m.phone_number &&
          (m.phone_number === user.phone_number || m.phone_number === user.user_id))
    );
    if (!me) return true;
    return Number(me.active) === 1 && (Number(me.level) === 1 || Number(me.level) === 2);
  }, [staffList, user.phone_number, user.user_id]);

  const handleSelectMovement = useCallback((m: InventoryMovementWithItem) => {
    setSelectedMovement(m);
  }, []);

  const selectedArticle = articles.find((a) => a._id === selectedItemId);

  const wholesaleContentNumber = useMemo(() => {
    if (!selectedArticle) return 1;
    try {
      const v = JSON.parse(selectedArticle.variants_json || '{}') as {
        wholesale_content_number?: number | string;
      };
      const raw = JSON.parse(selectedArticle.raw_json || '{}') as {
        wholesale_content_number?: number | string;
      };
      const n = Number(v?.wholesale_content_number || raw?.wholesale_content_number || 1);
      return n > 1 ? n : 1;
    } catch {
      return 1;
    }
  }, [selectedArticle]);

  const rawQty = parseFloat(quantity) || 0;
  const effectiveUnits =
    unitMode === 'wholesale' ? rawQty * wholesaleContentNumber : rawQty;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageStock || !activeBusinessId || !selectedItemId || effectiveUnits <= 0) {
      return;
    }
    setFormError('');
    setSaving(true);
    try {
      const modeTag =
        unitMode === 'wholesale'
          ? `${t('wholesale_quantity')} (${rawQty} x ${wholesaleContentNumber})`
          : t('retail_quantity');
      const fullReason = reason.trim()
        ? `${modeTag} · ${reason.trim()}`
        : modeTag;

      await recordInventoryMovementOfflineFirst({
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        itemId: selectedItemId,
        action,
        quantity: effectiveUnits,
        reason: fullReason,
        operatorPhone: user.phone_number || user.user_id,
      });
      setQuantity('1');
      setReason('');
      setUnitMode('retail');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const actionOptions: Array<{
    id: StockMovementAction;
    label: string;
    icon: typeof ArrowDownLeft;
  }> = [
    { id: 'restock_store', label: `+ ${t('store')}`, icon: ArrowDownLeft },
    { id: 'restock_warehouse', label: `+ ${t('warehouse')}`, icon: ArrowDownLeft },
    {
      id: 'transfer_warehouse_to_store',
      label: `${t('warehouse')} → ${t('store')}`,
      icon: ArrowLeftRight,
    },
    {
      id: 'transfer_store_to_warehouse',
      label: `${t('store')} → ${t('warehouse')}`,
      icon: ArrowLeftRight,
    },
  ];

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
          {canManageStock && (
            <Button
              type="button"
              size="sm"
              disabled={articles.length === 0}
              onClick={() => setModalOpen(true)}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('add')}</span>
            </Button>
          )}
        </div>
      </YambiCard>

      <YambiCard>
        {movements.length === 0 ? (
          <div className="py-10 text-center">
            <TextSmallYambi text={t('inventory_movement_history')} />
          </div>
        ) : (
          <div className="divide-y divide-[var(--yambi-border)]">
            {movements.map((m) => (
              <InventoryMovementRowItem
                key={m._id}
                movement={m}
                lang={lang}
                onSelect={handleSelectMovement}
              />
            ))}
          </div>
        )}
      </YambiCard>

      {/* Add Inventory Movement Modal (all options directly visible + Retail/Wholesale) */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !saving && setModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSubmit(e)}
              className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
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
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-col gap-4">
                {/* Article Picker */}
                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('articles')} />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline" className="w-full justify-between">
                        <span className="truncate">
                          {selectedArticle
                            ? `${selectedArticle.item_name} (${t('store')}: ${selectedArticle.items_number_stock} · ${t('warehouse')}: ${selectedArticle.items_number_warehouse})`
                            : t('articles')}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-96 max-h-64 overflow-y-auto">
                      {articles.map((a) => (
                        <DropdownMenuItem
                          key={a._id}
                          onSelect={() => setSelectedItemId(a._id)}
                        >
                          <span className="truncate text-xs">
                            {a.item_name} — {t('store')}: {a.items_number_stock} ·{' '}
                            {t('warehouse')}: {a.items_number_warehouse}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                {/* All Movement Type Options Directly Visible */}
                <div className="flex flex-col gap-1.5">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('inventory_movement')}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {actionOptions.map((opt) => {
                      const Icon = opt.icon;
                      const selected = action === opt.id;
                      return (
                        <Button
                          key={opt.id}
                          type="button"
                          size="sm"
                          variant={selected ? 'default' : 'outline'}
                          onClick={() => setAction(opt.id)}
                          className="justify-start"
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{opt.label}</span>
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Retail vs Wholesale Unit Mode */}
                <div className="flex flex-col gap-1.5">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={`${t('retail_quantity')} / ${t('wholesale_quantity')}`}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={unitMode === 'retail' ? 'default' : 'outline'}
                      onClick={() => setUnitMode('retail')}
                    >
                      {t('retail_quantity')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={unitMode === 'wholesale' ? 'default' : 'outline'}
                      onClick={() => setUnitMode('wholesale')}
                    >
                      {t('wholesale_quantity')}
                      {wholesaleContentNumber > 1
                        ? ` (x${wholesaleContentNumber})`
                        : ''}
                    </Button>
                  </div>
                </div>

                {/* Quantity + Total Units Preview */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <TextSmallYambi uppercase weight="semibold" text={t('quantity')} />
                    {unitMode === 'wholesale' && rawQty > 0 && (
                      <YambiText
                        size="small"
                        color="high"
                        bold
                        className="font-mono"
                        text={`= ${effectiveUnits}`}
                      />
                    )}
                  </div>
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

                {/* Description / Reason */}
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('enter_description')}
                  />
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

                {formError && (
                  <YambiText size="small" color="error" text={formError} />
                )}
              </div>

              <div
                className="flex justify-end gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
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

      <InventoryMovementDetailModal
        movement={selectedMovement}
        canEdit={canManageStock}
        onClose={() => setSelectedMovement(null)}
        onUpdated={() => void loadData()}
      />
    </div>
  );
};

export default InventoryMovementsPage;
