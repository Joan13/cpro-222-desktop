import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Package, Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDateFormat,
  getHourFormat,
  resolveItemImageUrl,
} from '../../config/Constants';
import {
  getBusinessUsersFromSqlite,
  updateInventoryMovementReasonOfflineFirst,
  type InventoryMovementWithItem,
} from '../../db/repositories/businessManagementRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser } from '../../types/types';
import { resolveUserDisplayLabel } from '../../utils/userDisplay';
import { Button } from '../ui/button';
import { YambiBadge } from '../ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../ui/YambiText';

interface InventoryMovementDetailModalProps {
  movement: InventoryMovementWithItem | null;
  canEdit: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export const InventoryMovementDetailModal = ({
  movement,
  canEdit,
  onClose,
  onUpdated,
}: InventoryMovementDetailModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [imgFailed, setImgFailed] = useState(false);
  const [staffList, setStaffList] = useState<TBusinessUser[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [reasonDraft, setReasonDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setIsEditing(false);
    setReasonDraft(movement?.reason || '');
    if (movement?.business_id) {
      void getBusinessUsersFromSqlite(movement.business_id).then(setStaffList);
    } else {
      setStaffList([]);
    }
  }, [movement]);

  const handleSaveEdit = async () => {
    if (!movement || saving) return;
    setSaving(true);
    try {
      await updateInventoryMovementReasonOfflineFirst(movement._id, reasonDraft);
      setIsEditing(false);
      onUpdated?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const imgUrl = movement ? resolveItemImageUrl(movement.item_image) : '';
  const isSale = movement?.movement_type === 'sale';
  const dateLabel = movement?.createdAt
    ? `${getDateFormat(movement.createdAt, lang)} · ${getHourFormat(movement.createdAt, lang)}`
    : '';

  return (
    <AnimatePresence>
      {movement && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !saving && onClose()}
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
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  {imgUrl && !imgFailed ? (
                    <img
                      src={imgUrl}
                      alt={movement.item_name || ''}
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
                    text={movement.item_name || movement.item_id}
                    numberLines={1}
                  />
                  {dateLabel && <TextSmallYambi text={dateLabel} numberLines={1} />}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={saving}
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Stock Before / After Summary */}
            <div
              className="rounded-2xl p-4 border grid grid-cols-2 gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex flex-col gap-0.5">
                <TextSmallYambi text={t('store')} />
                <YambiText
                  size="big"
                  bold
                  className="font-mono"
                  text={`${movement.stock_before} → ${movement.stock_after}`}
                />
              </div>
              <div className="flex flex-col gap-0.5 text-right">
                <TextSmallYambi text={t('warehouse')} />
                <YambiText
                  size="big"
                  bold
                  className="font-mono"
                  text={`${movement.warehouse_before ?? 0} → ${movement.warehouse_after ?? 0}`}
                />
              </div>
            </div>

            {/* Metadata */}
            <div className="divide-y divide-[var(--yambi-border)]">
              <div className="py-2 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('quantity')} />
                <YambiBadge tone={isSale ? 'warning' : 'success'}>
                  {isSale ? `-${movement.quantity}` : `+${movement.quantity}`}
                </YambiBadge>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <TextSmallYambi text={t('inventory_movement')} />
                <YambiText
                  size="small"
                  weight="semibold"
                  text={movement.movement_type}
                />
              </div>
              {movement.operator_id && (
                <div className="py-2 flex items-center justify-between gap-2">
                  <TextSmallYambi text={t('user')} />
                  <YambiText
                    size="small"
                    text={resolveUserDisplayLabel(movement.operator_id, {
                      currentUser: user,
                      staffList,
                    })}
                  />
                </div>
              )}
              <div className="py-2.5 flex flex-col gap-1.5">
                <TextSmallYambi text={t('description')} />
                {isEditing ? (
                  <input
                    type="text"
                    value={reasonDraft}
                    onChange={(e) => setReasonDraft(e.target.value)}
                    placeholder={t('enter_description')}
                    className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                ) : (
                  <YambiText
                    size="small"
                    color={movement.reason ? 'default' : 'gray'}
                    text={movement.reason || '—'}
                  />
                )}
              </div>
            </div>

            {/* Footer Actions */}
            {canEdit && (
              <div
                className="flex items-center justify-end gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                {isEditing ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => {
                        setIsEditing(false);
                        setReasonDraft(movement.reason || '');
                      }}
                    >
                      {t('cancel')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      loading={saving}
                      onClick={() => void handleSaveEdit()}
                    >
                      {t('save')}
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsEditing(true)}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{t('edit')}</span>
                  </Button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default InventoryMovementDetailModal;
