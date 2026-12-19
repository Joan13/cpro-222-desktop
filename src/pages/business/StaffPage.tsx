import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StaffRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { Spinner } from '../../components/ui/spinner';
import { Switch } from '../../components/ui/switch';
import { YambiAvatar, YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import {
  getBusinessUsersFromSqlite,
  saveBusinessUserOfflineFirst,
} from '../../db/repositories/businessManagementRepo';
import {
  getBusinessesFromSqlite,
  getSellsPointsFromSqlite,
} from '../../db/repositories/businessRepo';
import apiClient from '../../services/api';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusinessUser, TSellsPoint } from '../../types/types';
import { resolveUserDisplayLabel } from '../../utils/userDisplay';

export const StaffPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

  const [staff, setStaff] = useState<TBusinessUser[]>([]);
  const [salesPoints, setSalesPoints] = useState<TSellsPoint[]>([]);
  const [businessName, setBusinessName] = useState('');
  const [loading, setLoading] = useState(false);

  // Create / Edit modal state (full parity with mobile EditBusinessUser.tsx)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TBusinessUser | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [identifierMode, setIdentifierMode] = useState<'phone' | 'email'>('phone');
  const [memberLevel, setMemberLevel] = useState<number>(3);
  const [memberSalesPointId, setMemberSalesPointId] = useState<string>('');
  const [memberActive, setMemberActive] = useState<boolean>(true);
  const [formError, setFormError] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Live backend verification that the user exists before allowing Save (when adding)
  const [lookupStatus, setLookupStatus] = useState<
    'idle' | 'checking' | 'found' | 'not_found' | 'unavailable'
  >('idle');
  const [foundAccount, setFoundAccount] = useState<{
    _id: string;
    phone_number: string;
    user_names: string;
    username: string;
    user_email: string;
    user_profile: string;
  } | null>(null);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    try {
      const [list, sps, businesses] = await Promise.all([
        getBusinessUsersFromSqlite(activeBusinessId),
        activeBusinessId ? getSellsPointsFromSqlite(activeBusinessId) : Promise.resolve([]),
        getBusinessesFromSqlite(),
      ]);
      setStaff(list);
      setSalesPoints(sps);
      const biz = businesses.find((b) => b._id === activeBusinessId);
      setBusinessName(biz?.business_name || '');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const salesPointNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const sp of salesPoints) map.set(sp._id, sp.sells_point_name);
    return map;
  }, [salesPoints]);

  // Active owners (level === 1 && active === 1) for sole-owner protection
  const activeOwners = useMemo(
    () => staff.filter((m) => Number(m.level) === 1 && Number(m.active) === 1),
    [staff]
  );

  // Current logged-in user's role in this business (Owner can assign Owner role)
  const currentUserIsOwner = useMemo(() => {
    const me = staff.find(
      (m) =>
        (m.user_id && m.user_id === user.phone_number) ||
        (m.phone_number && m.phone_number === user.phone_number)
    );
    if (!me) return true; // fallback if owner list not synced yet
    return Number(me.active) === 1 && Number(me.level) === 1;
  }, [staff, user.phone_number]);

  const isSoleActiveOwner = (member: TBusinessUser | null): boolean => {
    if (!member) return false;
    return (
      Number(member.level) === 1 &&
      Number(member.active) === 1 &&
      activeOwners.length < 2
    );
  };

  const openCreate = () => {
    setEditingMember(null);
    setMemberName('');
    setMemberPhone('');
    setIdentifierMode('phone');
    setMemberLevel(3);
    setMemberSalesPointId(activeSalesPointId || salesPoints[0]?._id || '');
    setMemberActive(true);
    setLookupStatus('idle');
    setFoundAccount(null);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (m: TBusinessUser) => {
      const ident = m.user_id || m.phone_number || '';
      const displayIdent = resolveUserDisplayLabel(ident, {
        currentUser: user,
        staffList: [m],
        fallbackName: m.user_names,
      });
      setEditingMember(m);
      setMemberName(m.user_names || '');
      setMemberPhone(displayIdent || ident);
      setIdentifierMode(displayIdent.includes('@') ? 'email' : 'phone');
      setMemberLevel(Number(m.level) || 3);
      setMemberSalesPointId(m.sales_point_id || '');
      setMemberActive(Number(m.active) !== 0);
      setLookupStatus('checking');
      setFoundAccount(null);
      setFormError('');
      setModalOpen(true);
    },
    [user]
  );

  // Fetch full live user profile (username, email, phone, avatar) when opening Edit modal
  useEffect(() => {
    if (!modalOpen || !editingMember) return;
    const rawIdent = (
      editingMember.user_id ||
      editingMember.phone_number ||
      ''
    ).trim();
    if (!rawIdent) {
      setLookupStatus('found');
      return;
    }

    let cancelled = false;
    setLookupStatus('checking');
    setFoundAccount(null);

    void (async () => {
      try {
        const res = await apiClient.post('/yambi/API/check_user_exists', {
          identifier: rawIdent,
        });
        if (cancelled) return;
        if (res?.data?.exists && res.data.user) {
          const u = res.data.user;
          setFoundAccount(u);
          setLookupStatus('found');
          const prettyIdent =
            (u.username ? (u.username.startsWith('@') ? u.username : `@${u.username}`) : '') ||
            u.user_email ||
            u.phone_number ||
            rawIdent;
          setMemberPhone(prettyIdent);
          setIdentifierMode(u.user_email && !u.phone_number ? 'email' : 'phone');
          if (!editingMember.user_names && u.user_names) {
            setMemberName(u.user_names);
          }
        } else {
          setFoundAccount(null);
          setLookupStatus('found'); // Existing member in business_users: still editable
        }
      } catch {
        if (!cancelled) {
          setFoundAccount(null);
          setLookupStatus('found'); // Offline fallback: still allow editing existing member
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [editingMember, modalOpen]);

  // Debounced backend check for new user existence (`/yambi/API/check_user_exists`)
  useEffect(() => {
    if (!modalOpen || editingMember) return;
    const trimmed = memberPhone.trim();
    if (trimmed.length < 4) {
      setLookupStatus('idle');
      setFoundAccount(null);
      return;
    }

    let cancelled = false;
    setLookupStatus('checking');
    setFoundAccount(null);

    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.post('/yambi/API/check_user_exists', {
          identifier: trimmed,
        });
        if (cancelled) return;
        if (res?.data?.exists && res.data.user) {
          const u = res.data.user;
          setFoundAccount(u);
          setLookupStatus('found');
          setMemberName((prev) => (prev.trim() ? prev : u.user_names || ''));
        } else {
          setFoundAccount(null);
          setLookupStatus('not_found');
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const status = (err as { response?: { status?: number } })?.response?.status;
        // Fallback to already-deployed `/yambi/API/check_phone_number` for phone numbers if 404
        if (status === 404 && !trimmed.includes('@')) {
          try {
            const fb = await apiClient.post('/yambi/API/check_phone_number', {
              phone_number: trimmed,
            });
            if (cancelled) return;
            if (fb?.data?.success === '1') {
              setFoundAccount({
                _id: trimmed,
                phone_number: trimmed,
                user_names: '',
                username: '',
                user_email: '',
                user_profile: '',
              });
              setLookupStatus('found');
              return;
            }
            setFoundAccount(null);
            setLookupStatus('not_found');
            return;
          } catch {
            // Fall through to unavailable
          }
        }
        setFoundAccount(null);
        setLookupStatus('unavailable');
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [editingMember, memberPhone, modalOpen]);

  const handleToggleActive = (checked: boolean) => {
    if (!checked && isSoleActiveOwner(editingMember)) {
      setFormError(t('unable_delete_sole_owner'));
      return;
    }
    setFormError('');
    setMemberActive(checked);
  };

  const handleSelectRole = (nextLevel: number) => {
    if (nextLevel !== 1 && isSoleActiveOwner(editingMember)) {
      setFormError(t('unable_delete_sole_owner'));
      return;
    }
    setFormError('');
    setMemberLevel(nextLevel);
    if (nextLevel !== 1 && !memberSalesPointId && salesPoints.length > 0) {
      setMemberSalesPointId(salesPoints[0]._id);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !memberName.trim() || !memberPhone.trim()) {
      setFormError(t('fields_error_validation'));
      return;
    }
    if (!editingMember && lookupStatus !== 'found') {
      setFormError(t('user_not_found_yambi'));
      return;
    }
    if (memberLevel !== 1 && salesPoints.length > 0 && !memberSalesPointId) {
      setFormError(t('select_sales_point'));
      return;
    }

    const canonicalIdentifier = editingMember
      ? foundAccount?._id ||
        editingMember.user_id ||
        editingMember.phone_number ||
        memberPhone.trim()
      : foundAccount
        ? foundAccount._id || foundAccount.phone_number || memberPhone.trim()
        : memberPhone.trim();

    setFormError('');
    setSaving(true);
    try {
      await saveBusinessUserOfflineFirst({
        _id: editingMember?._id,
        businessId: activeBusinessId,
        salesPointId: memberLevel === 1 ? '' : memberSalesPointId,
        userNames: memberName,
        phoneNumber: canonicalIdentifier,
        username: foundAccount?.username || editingMember?.username || '',
        level: memberLevel,
        active: memberActive ? 1 : 0,
        ownerPhone: user.phone_number,
        createdAt: editingMember?.createdAt,
      });
      setModalOpen(false);
      await loadStaff();
    } finally {
      setSaving(false);
    }
  };

  const roleOptions = [
    ...(currentUserIsOwner
      ? [
          {
            level: 1,
            title: t('owner'),
            desc: t('admin_text'),
          },
        ]
      : []),
    {
      level: 2,
      title: t('salesforce_manager'),
      desc: t('salesforce_manager_text'),
    },
    {
      level: 3,
      title: t('sale_operator'),
      desc: t('sale_operator_text'),
    },
  ];

  const selectedSpName =
    salesPointNameById.get(memberSalesPointId) || t('select_sales_point');

  return (
    <div className="flex flex-col gap-4">
      <YambiCard
        padding="sm"
        className="flex items-center justify-between gap-3 flex-wrap"
      >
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
          <div className="divide-y divide-[var(--yambi-border)]">
            {staff.map((m) => (
              <StaffRowItem
                key={m._id}
                member={m}
                salesPointName={salesPointNameById.get(m.sales_point_id || '')}
                onSelect={openEdit}
              />
            ))}
          </div>
        )}
      </YambiCard>

      {/* Full Edit / Add Business User Modal (matching mobile EditBusinessUser.tsx) */}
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
              onSubmit={(e) => void handleSave(e)}
              className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              {/* Header + Active/Blocked Switch */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <TextBigYambi
                    bold
                    text={editingMember ? t('edit') : t('users')}
                  />
                  {businessName && (
                    <div className="flex items-center gap-1.5">
                      <Briefcase
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                      <TextSmallYambi text={businessName} />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {editingMember && (
                    <div
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full border"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                      }}
                    >
                      <Switch
                        checked={memberActive}
                        onCheckedChange={handleToggleActive}
                      />
                      <YambiText
                        size="small"
                        bold
                        color={memberActive ? 'high' : 'error'}
                        text={memberActive ? t('active') : t('blocked')}
                      />
                    </div>
                  )}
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
              </div>

              {/* Validation / Sole-Owner Error Banner */}
              {formError && (
                <div
                  className="rounded-xl p-3 border flex items-center gap-2"
                  style={{
                    backgroundColor: 'rgba(220, 38, 38, 0.08)',
                    borderColor: 'rgba(220, 38, 38, 0.35)',
                  }}
                >
                  <AlertTriangle
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-error)' }}
                  />
                  <YambiText size="small" color="error" text={formError} />
                </div>
              )}

              {/* Rich User Profile Card when Editing (shows avatar, @username, email, phone) */}
              {editingMember && (
                <div
                  className="rounded-2xl p-3.5 border flex items-center gap-3"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <YambiAvatar
                    src={foundAccount?.user_profile}
                    name={foundAccount?.user_names || memberName || memberPhone}
                    size="md"
                  />
                  <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <YambiText
                        size="normal"
                        bold
                        text={foundAccount?.user_names || memberName || memberPhone}
                        numberLines={1}
                      />
                      {lookupStatus === 'checking' && (
                        <Spinner
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--yambi-accent)' }}
                        />
                      )}
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      {(foundAccount?.username || editingMember.username) && (
                        <YambiText
                          size="small"
                          color="high"
                          weight="semibold"
                          className="font-mono"
                          text={
                            (foundAccount?.username || editingMember.username || '').startsWith('@')
                              ? foundAccount?.username || editingMember.username || ''
                              : `@${foundAccount?.username || editingMember.username}`
                          }
                        />
                      )}
                      {foundAccount?.user_email && (
                        <span
                          className="inline-flex items-center gap-1 text-xs truncate"
                          style={{ color: 'var(--yambi-gray)' }}
                        >
                          <Mail className="w-3 h-3 shrink-0" />
                          <span className="truncate">{foundAccount.user_email}</span>
                        </span>
                      )}
                      {foundAccount?.phone_number &&
                        !foundAccount.phone_number.startsWith('u_') && (
                          <span
                            className="inline-flex items-center gap-1 text-xs font-mono"
                            style={{ color: 'var(--yambi-gray)' }}
                          >
                            <Phone className="w-3 h-3 shrink-0" />
                            <span>{foundAccount.phone_number}</span>
                          </span>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {/* Identifier Mode Selector (Phone vs Email / Google / Apple ID) when adding */}
              {!editingMember && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={identifierMode === 'phone' ? 'default' : 'outline'}
                    onClick={() => {
                      setIdentifierMode('phone');
                      setMemberPhone('');
                    }}
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('phone_number')}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={identifierMode === 'email' ? 'default' : 'outline'}
                    onClick={() => {
                      setIdentifierMode('email');
                      setMemberPhone('');
                    }}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t('email_or_apple_id')}</span>
                  </Button>
                </div>
              )}

              {/* Name & Phone / Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('names')}
                  />
                  <input
                    type="text"
                    required
                    maxLength={50}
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
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={
                      identifierMode === 'email'
                        ? t('email_or_apple_id')
                        : t('phone_number')
                    }
                  />
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingMember)}
                      value={memberPhone}
                      onChange={(e) => setMemberPhone(e.target.value)}
                      placeholder={
                        identifierMode === 'email'
                          ? `${t('placeholder_email')} / @username`
                          : t('phone_number')
                      }
                      className="w-full px-3.5 py-2.5 pr-9 rounded-xl border text-sm font-mono outline-none disabled:opacity-65"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor:
                          !editingMember && lookupStatus === 'found'
                            ? 'var(--yambi-success)'
                            : !editingMember && lookupStatus === 'not_found'
                              ? 'var(--yambi-error)'
                              : 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                    {!editingMember && lookupStatus === 'checking' && (
                      <Spinner
                        className="absolute right-3 w-4 h-4"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                    )}
                    {!editingMember && lookupStatus === 'found' && (
                      <CheckCircle2
                        className="absolute right-3 w-4 h-4"
                        style={{ color: 'var(--yambi-success)' }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Live User Verification Status Banner */}
              {!editingMember && lookupStatus !== 'idle' && (
                <div
                  className="rounded-xl px-3.5 py-2.5 border flex items-center gap-2.5"
                  style={{
                    backgroundColor:
                      lookupStatus === 'found'
                        ? 'rgba(34, 197, 94, 0.08)'
                        : lookupStatus === 'not_found'
                          ? 'rgba(220, 38, 38, 0.08)'
                          : 'var(--yambi-bg)',
                    borderColor:
                      lookupStatus === 'found'
                        ? 'rgba(34, 197, 94, 0.35)'
                        : lookupStatus === 'not_found'
                          ? 'rgba(220, 38, 38, 0.35)'
                          : 'var(--yambi-border)',
                  }}
                >
                  {lookupStatus === 'checking' && (
                    <>
                      <Spinner
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                      <TextSmallYambi text={t('checking_user')} />
                    </>
                  )}
                  {lookupStatus === 'found' && foundAccount && (
                    <>
                      <YambiAvatar
                        src={foundAccount.user_profile}
                        name={foundAccount.user_names}
                        size="sm"
                      />
                      <div className="flex flex-col min-w-0">
                        <YambiText
                          size="small"
                          bold
                          color="success"
                          text={t('user_found')}
                        />
                        <TextSmallYambi
                          text={`${foundAccount.user_names || ''}${
                            foundAccount.username ? ` · @${foundAccount.username}` : ''
                          }`}
                          numberLines={1}
                        />
                      </div>
                    </>
                  )}
                  {lookupStatus === 'not_found' && (
                    <>
                      <AlertTriangle
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--yambi-error)' }}
                      />
                      <YambiText
                        size="small"
                        color="error"
                        text={t('user_not_found_yambi')}
                      />
                    </>
                  )}
                  {lookupStatus === 'unavailable' && (
                    <>
                      <AlertTriangle
                        className="w-4 h-4 shrink-0"
                        style={{ color: '#f59e0b' }}
                      />
                      <YambiText
                        size="small"
                        color="gray"
                        text={t('connection_failed')}
                      />
                    </>
                  )}
                </div>
              )}

              {/* Access Level Role Cards (Owner / Sales Force Manager / Sale Operator) */}
              <div className="flex flex-col gap-2">
                <TextSmallYambi
                  uppercase
                  weight="semibold"
                  text={t('access_level')}
                />
                <div className="flex flex-col gap-2">
                  {roleOptions.map((role) => {
                    const selected = memberLevel === role.level;
                    return (
                      <button
                        key={role.level}
                        type="button"
                        onClick={() => handleSelectRole(role.level)}
                        className="w-full text-left rounded-xl p-3.5 border-2 flex items-start gap-3 transition-all cursor-pointer"
                        style={{
                          backgroundColor: selected
                            ? 'var(--yambi-like-border)'
                            : 'var(--yambi-bg)',
                          borderColor: selected
                            ? 'var(--yambi-accent)'
                            : 'var(--yambi-border)',
                        }}
                      >
                        {selected ? (
                          <CheckCircle2
                            className="w-4 h-4 mt-0.5 shrink-0"
                            style={{ color: 'var(--yambi-accent)' }}
                          />
                        ) : (
                          <Circle
                            className="w-4 h-4 mt-0.5 shrink-0 opacity-45"
                            style={{ color: 'var(--yambi-gray)' }}
                          />
                        )}
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <YambiText
                            size="normal"
                            bold={selected}
                            color={selected ? 'high' : 'default'}
                            text={role.title}
                          />
                          <YambiText
                            size="small"
                            color="gray"
                            text={role.desc}
                            className="leading-snug"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assigned Sales Point (for Level 2 & Level 3) */}
              {memberLevel !== 1 && salesPoints.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('sales_point_name')}
                  />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full justify-between"
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <MapPin
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--yambi-accent)' }}
                          />
                          <span className="truncate">{selectedSpName}</span>
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-72">
                      {salesPoints.map((sp) => {
                        const isSel = sp._id === memberSalesPointId;
                        return (
                          <DropdownMenuItem
                            key={sp._id}
                            onSelect={() => setMemberSalesPointId(sp._id)}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="text-xs truncate">
                              {sp.sells_point_name}
                            </span>
                            {isSel && (
                              <Check
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: 'var(--yambi-btn-bg)' }}
                              />
                            )}
                          </DropdownMenuItem>
                        );
                      })}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}

              {/* Footer Actions */}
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
                <Button
                  type="submit"
                  size="sm"
                  loading={saving}
                  disabled={
                    lookupStatus === 'checking' ||
                    (!editingMember && lookupStatus !== 'found')
                  }
                >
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
