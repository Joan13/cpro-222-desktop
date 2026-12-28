import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, ChevronDown, Crown, ImagePlus, Lock, MapPin, Plus, RefreshCw, Share2, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import BusinessSubscribersModal from '../../components/business/BusinessSubscribersModal';
import ShareBusinessModal from '../../components/business/ShareBusinessModal';
import { BusinessRowCard } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { GLOBAL_CURRENCIES, renderCurrency, resolveBusinessLogoUrl } from '../../config/Constants';
import { uploadBusinessLogo } from '../../services/mediaUploadService';
import {
  saveBusinessOfflineFirst,
  saveSellsPointOfflineFirst,
} from '../../db/repositories/businessManagementRepo';
import {
  getBusinessesFromSqlite,
  getSellsPointsFromSqlite,
} from '../../db/repositories/businessRepo';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  setActiveBusinessSection,
  setActiveModule,
} from '../../store/reducers/appSlice';
import {
  selectPersistedApp,
  setActiveBusinessId,
  setActiveSalesPointId,
} from '../../store/reducers/persistedAppSlice';
import {
  getBusinessPlanLimits,
  getUnlockedSalesPointIds,
} from '../../utils/subscriptionRules';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusiness, TSellsPoint } from '../../types/types';

export const BusinessesPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, business_subscriptions } =
    useAppSelector(selectPersistedApp);
  const planInfo = getBusinessPlanLimits(
    activeBusinessId,
    business_subscriptions || []
  );

  const [businesses, setBusinesses] = useState<TBusiness[]>([]);
  const [spCounts, setSpCounts] = useState<Record<string, number>>({});
  const [activeSellsPoints, setActiveSellsPoints] = useState<TSellsPoint[]>([]);
  const [loading, setLoading] = useState(false);

  // Business modal state
  const [bizModalOpen, setBizModalOpen] = useState(false);
  const [editingBiz, setEditingBiz] = useState<TBusiness | null>(null);
  const [bizName, setBizName] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizType, setBizType] = useState('');
  const [bizCurrency, setBizCurrency] = useState<number>(2);
  const [bizLogoFile, setBizLogoFile] = useState<File | null>(null);
  const [bizLogoPreview, setBizLogoPreview] = useState<string>('');
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [savingBiz, setSavingBiz] = useState(false);

  // Sells point modal state
  const [spModalOpen, setSpModalOpen] = useState(false);
  const [spName, setSpName] = useState('');
  const [spAddress, setSpAddress] = useState('');
  const [savingSp, setSavingSp] = useState(false);

  // Share QR & Subscribers modals
  const [shareOpen, setShareOpen] = useState(false);
  const [subscribersOpen, setSubscribersOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getBusinessesFromSqlite();
      setBusinesses(list);

      const counts: Record<string, number> = {};
      for (const b of list) {
        const sps = await getSellsPointsFromSqlite(b._id);
        counts[b._id] = sps.length;
        if (b._id === (activeBusinessId || list[0]?._id)) {
          setActiveSellsPoints(sps);
        }
      }
      setSpCounts(counts);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openNewBusinessModal = () => {
    setEditingBiz(null);
    setBizName('');
    setBizAddress('');
    setBizType('');
    setBizCurrency(2);
    setBizLogoFile(null);
    setBizLogoPreview('');
    setBizModalOpen(true);
  };

  const handleActivateBusiness = useCallback(
    (id: string) => {
      dispatch(setActiveBusinessId(id));
    },
    [dispatch]
  );

  const openEditBusinessModal = useCallback((b: TBusiness) => {
    setEditingBiz(b);
    setBizName(b.business_name || '');
    setBizAddress(b.business_address || '');
    setBizType(b.business_type || '');
    setBizCurrency(Number(b.business_currency) || 2);
    setBizLogoFile(null);
    setBizLogoPreview(resolveBusinessLogoUrl(b.business_logo || ''));
    setBizModalOpen(true);
  }, []);

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bizName.trim()) return;
    setSavingBiz(true);
    try {
      const saved = await saveBusinessOfflineFirst({
        _id: editingBiz?._id,
        business_name: bizName,
        business_address: bizAddress,
        business_type: bizType,
        business_currency: String(bizCurrency),
        ownerPhone: user.phone_number,
      });
      if (bizLogoFile) {
        await uploadBusinessLogo({
          businessId: saved._id,
          existingLogo: editingBiz?.business_logo || '',
          file: bizLogoFile,
        });
      }
      dispatch(setActiveBusinessId(saved._id));
      setBizModalOpen(false);
      await loadAll();
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveSellsPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!spName.trim() || !activeBusinessId) return;
    setSavingSp(true);
    try {
      const saved = await saveSellsPointOfflineFirst({
        business_id: activeBusinessId,
        sells_point_name: spName,
        sells_point_address: spAddress,
        ownerPhone: user.phone_number,
      });
      dispatch(setActiveSalesPointId(saved._id));
      setSpName('');
      setSpAddress('');
      setSpModalOpen(false);
      await loadAll();
    } finally {
      setSavingSp(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Bar */}
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <Building2 className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('businesses')} />
          <YambiBadge tone="default">{businesses.length}</YambiBadge>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeBusinessId && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSubscribersOpen(true)}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{t('subscribers')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShareOpen(true)}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{t('share')}</span>
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadAll()}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
          <Button type="button" size="sm" onClick={openNewBusinessModal}>
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </YambiCard>

      {/* Businesses Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {businesses.map((biz) => (
          <BusinessRowCard
            key={biz._id}
            business={biz}
            isActive={biz._id === activeBusinessId}
            sellsPointsCount={spCounts[biz._id] || 0}
            onActivate={handleActivateBusiness}
            onEdit={openEditBusinessModal}
          />
        ))}
      </div>

      {/* Active Business Sells Points */}
      {activeBusinessId && (
        <YambiCard className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4" style={{ color: 'var(--yambi-accent)' }} />
              <TextBigYambi bold text={t('sells_points')} />
              <YambiBadge
                tone={
                  activeSellsPoints.length >= planInfo.plan.maxPointsOfSale
                    ? 'error'
                    : 'default'
                }
              >
                {activeSellsPoints.length}/{planInfo.plan.maxPointsOfSale}
              </YambiBadge>
            </div>
            {activeSellsPoints.length >= planInfo.plan.maxPointsOfSale ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-[var(--yambi-error)] text-[var(--yambi-error)]"
                onClick={() => {
                  dispatch(setActiveModule('business'));
                  dispatch(setActiveBusinessSection('subscriptions'));
                }}
              >
                <Crown className="w-3.5 h-3.5" />
                <span>{t('upgrade')}</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSpModalOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('add')}</span>
              </Button>
            )}
          </div>

          {activeSellsPoints.length === 0 ? (
            <TextSmallYambi text={t('sells_points')} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(() => {
                const unlockedSpIds = getUnlockedSalesPointIds(
                  activeSellsPoints,
                  planInfo.plan.maxPointsOfSale
                );
                return activeSellsPoints.map((sp) => {
                  const selected = sp._id === activeSalesPointId;
                  const isLocked = !unlockedSpIds.has(sp._id);
                  return (
                    <YambiCard
                      key={sp._id}
                      padding="sm"
                      interactive={!isLocked}
                      onClick={() => {
                        if (!isLocked) dispatch(setActiveSalesPointId(sp._id));
                      }}
                      className={isLocked ? 'opacity-55 cursor-not-allowed' : ''}
                      style={{
                        borderColor: selected
                          ? 'var(--yambi-btn-bg)'
                          : 'var(--yambi-border)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <YambiText
                          size="normal"
                          bold
                          text={sp.sells_point_name}
                          numberLines={1}
                        />
                        {isLocked && (
                          <Lock
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--yambi-error)' }}
                          />
                        )}
                      </div>
                      {sp.sells_point_address && (
                        <TextSmallYambi
                          text={sp.sells_point_address}
                          numberLines={1}
                        />
                      )}
                    </YambiCard>
                  );
                });
              })()}
            </div>
          )}
        </YambiCard>
      )}

      {/* Business Create/Edit Modal */}
      <AnimatePresence>
        {bizModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setBizModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSaveBusiness(e)}
              className="w-full max-w-md rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi
                  bold
                  text={editingBiz ? t('edit') : t('business')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setBizModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-col gap-3">
                {/* Business Logo Upload */}
                <div className="flex items-center gap-3">
                  <div
                    className="w-14 h-14 rounded-2xl border overflow-hidden flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    {bizLogoPreview ? (
                      <img
                        src={bizLogoPreview}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Building2
                        className="w-6 h-6"
                        style={{ color: 'var(--yambi-gray)' }}
                      />
                    )}
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      e.target.value = '';
                      if (!file) return;
                      setBizLogoFile(file);
                      setBizLogoPreview(URL.createObjectURL(file));
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{t('upload_photo')}</span>
                  </Button>
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('business_name')} />
                  <input
                    type="text"
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    placeholder={t('enter_business_name')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('address')} />
                  <input
                    type="text"
                    value={bizAddress}
                    onChange={(e) => setBizAddress(e.target.value)}
                    placeholder={t('address')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi uppercase weight="semibold" text={t('business_type')} />
                    <input
                      type="text"
                      value={bizType}
                      onChange={(e) => setBizType(e.target.value)}
                      placeholder={t('category')}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi uppercase weight="semibold" text={t('currency')} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-between"
                        >
                          <span>{renderCurrency(bizCurrency)}</span>
                          <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="max-h-64 overflow-y-auto">
                        {GLOBAL_CURRENCIES.map((code) => (
                          <DropdownMenuItem
                            key={code}
                            onSelect={() => setBizCurrency(code)}
                          >
                            {renderCurrency(code)}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBizModalOpen(false)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" size="sm" loading={savingBiz}>
                  {t('save')}
                </Button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sells Point Create Modal */}
      <AnimatePresence>
        {spModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSpModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSaveSellsPoint(e)}
              className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi bold text={t('sales_point')} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSpModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex flex-col gap-3">
                <input
                  type="text"
                  required
                  value={spName}
                  onChange={(e) => setSpName(e.target.value)}
                  placeholder={t('sales_point_name')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
                <input
                  type="text"
                  value={spAddress}
                  onChange={(e) => setSpAddress(e.target.value)}
                  placeholder={t('address')}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSpModalOpen(false)}
                >
                  {t('cancel')}
                </Button>
                <Button type="submit" size="sm" loading={savingSp}>
                  {t('save')}
                </Button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Business Share QR Modal */}
      {activeBusinessId && (
        <ShareBusinessModal
          open={shareOpen}
          shareKind="business"
          targetId={activeBusinessId}
          title={
            businesses.find((b) => b._id === activeBusinessId)?.business_name ||
            t('business')
          }
          subtitle={
            businesses.find((b) => b._id === activeBusinessId)?.business_address
          }
          onClose={() => setShareOpen(false)}
        />
      )}

      {/* Business Subscribers Modal */}
      <BusinessSubscribersModal
        open={subscribersOpen}
        businessId={activeBusinessId}
        businessName={
          businesses.find((b) => b._id === activeBusinessId)?.business_name
        }
        onClose={() => setSubscribersOpen(false)}
      />
    </div>
  );
};

export default BusinessesPage;
