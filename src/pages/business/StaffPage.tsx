import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Plus, RefreshCw, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StaffRowItem } from '../../components/lists';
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
  getBusinessUsersFromSqlite,
  saveBusinessUserOfflineFirst,
} from '../../db/repositories/businessManagementRepo';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser } from '../../types/types';

const LEVELS = [1, 2, 3, 4];

export const StaffPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

  const [staff, setStaff] = useState<TBusinessUser[]>([]);
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TBusinessUser | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberLevel, setMemberLevel] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getBusinessUsersFromSqlite(activeBusinessId);
      setStaff(list);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const openCreate = () => {
    setEditingMember(null);
    setMemberName('');
    setMemberPhone('');
    setMemberLevel(1);
    setModalOpen(true);
  };

  const openEdit = useCallback((m: TBusinessUser) => {
    setEditingMember(m);
    setMemberName(m.user_names || '');
    setMemberPhone(m.phone_number || m.user_id || '');
    setMemberLevel(m.level || 1);
    setModalOpen(true);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !memberName.trim() || !memberPhone.trim()) return;
    setSaving(true);
    try {
      await saveBusinessUserOfflineFirst({
        _id: editingMember?._id,
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        userNames: memberName,
        phoneNumber: memberPhone,
        level: memberLevel,
        ownerPhone: user.phone_number,
      });
      setModalOpen(false);
      await loadStaff();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Users className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('users')} />
          <YambiBadge tone="default">{staff.length}</YambiBadge>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadStaff()}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!activeBusinessId}
            onClick={openCreate}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </YambiCard>

      <YambiCard>
        {staff.length === 0 ? (
          <div className="py-12 text-center">
            <TextSmallYambi text={t('users')} />
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--yambi-border)' }}>
            {staff.map((m) => (
              <StaffRowItem key={m._id} member={m} onSelect={openEdit} />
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
              onSubmit={(e) => void handleSave(e)}
              className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={editingMember ? t('edit') : t('users')} />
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
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder={t('names')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <input
                  type="tel"
                  required
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  placeholder={t('phone_number')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="w-full justify-between">
                      <span>Level {memberLevel}</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {LEVELS.map((lvl) => (
                      <DropdownMenuItem
                        key={lvl}
                        onSelect={() => setMemberLevel(lvl)}
                      >
                        Level {lvl}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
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

export default StaffPage;
