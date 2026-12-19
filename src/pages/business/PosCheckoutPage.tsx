import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  Barcode,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PosArticleCardItem, PosCartRowItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import { DatePicker } from '../../components/ui/DatePicker';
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
  TextTitleYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { renderCurrency } from '../../config/Constants';
import { translateItemCategory } from '../../lang/categories';
import {
  getBusinessPlanLimits,
  getUnlockedItemIds,
} from '../../utils/subscriptionRules';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  getPosArticlesFromSqlite,
  recordPosCheckoutOffline,
  recordPosReservationOffline,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { syncBusinessCatalogFromServer } from '../../services/businessSyncService';
import { flushSyncOutbox, refreshPendingOutboxBadge } from '../../services/syncEngine';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  addToPosCart,
  clearPosCart,
  removeFromPosCart,
  selectApp,
  updatePosCartQuantity,
} from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';

const PAYMENT_OPTIONS: Array<{
  id: 'cash' | 'mobile_money' | 'card';
  labelKey: string;
  icon: typeof Banknote;
}> = [
  { id: 'cash', labelKey: 'cash', icon: Banknote },
  { id: 'mobile_money', labelKey: 'mobile_money', icon: Smartphone },
  { id: 'card', labelKey: 'card', icon: CreditCard },
];

export const PosCheckoutPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { posCart, text_business_search, connected } = useAppSelector(selectApp);
  const { activeBusinessId, activeSalesPointId, business_subscriptions } =
    useAppSelector(selectPersistedApp);
  const planInfo = useMemo(
    () => getBusinessPlanLimits(activeBusinessId, business_subscriptions || []),
    [activeBusinessId, business_subscriptions]
  );

  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [businessCurrency, setBusinessCurrency] = useState('USD');
  const [loadingArticles, setLoadingArticles] = useState(false);

  // Catalog filters & barcode input
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('__all__');
  const [defaultSaleMode, setDefaultSaleMode] = useState<'retail' | 'wholesale'>(
    'retail'
  );
  const searchRef = useRef<HTMLInputElement | null>(null);
  const buyerInputRef = useRef<HTMLInputElement | null>(null);

  // Checkout controls
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'mobile_money' | 'card'>('cash');
  const [checkoutMode, setCheckoutMode] = useState<'full' | 'debt' | 'reservation'>('full');
  const [depositInputs, setDepositInputs] = useState<Record<string, string>>({});
  const [reservationDueDate, setReservationDueDate] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [confirmNoBuyerOpen, setConfirmNoBuyerOpen] = useState(false);
  const [checkoutToast, setCheckoutToast] = useState<{
    totalsByCurrency: Record<string, number>;
    receiptNumber: string;
    count: number;
  } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoadingArticles(true);
    try {
      const businesses = await getBusinessesFromSqlite();
      const biz =
        businesses.find((b) => b._id === activeBusinessId) || businesses[0];
      const targetBizId = biz?._id || activeBusinessId;
      const currency = renderCurrency(biz?.business_currency || 'USD');
      setBusinessCurrency(currency);

      const list = await getPosArticlesFromSqlite(targetBizId, currency);
      setArticles(list);

      if (connected && targetBizId) {
        const synced = await syncBusinessCatalogFromServer(targetBizId);
        if (synced) {
          const refreshed = await getPosArticlesFromSqlite(targetBizId, currency);
          setArticles(refreshed);
        }
      }
    } finally {
      setLoadingArticles(false);
    }
  }, [activeBusinessId, connected]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      if (a.item_category?.trim()) set.add(a.item_category.trim());
    }
    return Array.from(set).sort();
  }, [articles]);

  const effectiveQuery = (localSearch || text_business_search).trim().toLowerCase();

  const unlockedIds = useMemo(
    () => getUnlockedItemIds(articles, planInfo.plan.maxArticles),
    [articles, planInfo.plan.maxArticles]
  );

  const filteredArticles = useMemo(() => {
    return articles.filter((a) => {
      if (!unlockedIds.has(a._id)) return false;
      if (
        selectedCategory !== '__all__' &&
        a.item_category.trim() !== selectedCategory
      ) {
        return false;
      }
      if (!effectiveQuery) return true;
      const translatedCat = translateItemCategory(t, a.item_category).toLowerCase();
      return (
        a._id.toLowerCase().includes(effectiveQuery) ||
        a.item_name.toLowerCase().includes(effectiveQuery) ||
        a.item_barcode.toLowerCase().includes(effectiveQuery) ||
        a.item_category.toLowerCase().includes(effectiveQuery) ||
        translatedCat.includes(effectiveQuery)
      );
    });
  }, [articles, effectiveQuery, selectedCategory, t, unlockedIds]);

  const handleAddArticle = useCallback(
    (article: PosArticleWithPrice, mode: 'retail' | 'wholesale' = defaultSaleMode) => {
      if (article.items_number_stock <= 0) return;
      const unitPrice =
        mode === 'wholesale' && article.wholesale_price > 0
          ? article.wholesale_price
          : article.selling_price;

      dispatch(
        addToPosCart({
          item_id: article._id,
          item_name: article.item_name,
          item_image: article.item_image,
          quantity: 1,
          unit_price: unitPrice,
          cost_price: article.cost_price,
          currency: article.currency || businessCurrency,
          sale_mode: mode,
          discount: article.discount_percentage || 0,
          max_stock: article.items_number_stock,
        })
      );
    },
    [businessCurrency, defaultSaleMode, dispatch]
  );

  // USB Barcode Scanner support: pressing Enter in search matches exact barcode or single result
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const raw = localSearch.trim();
    if (!raw) return;

    const exactBarcode = articles.find(
      (a) =>
        a._id.toLowerCase() === raw.toLowerCase() ||
        (a.item_barcode && a.item_barcode.toLowerCase() === raw.toLowerCase())
    );
    if (exactBarcode) {
      e.preventDefault();
      handleAddArticle(exactBarcode);
      setLocalSearch('');
      return;
    }

    if (filteredArticles.length === 1) {
      e.preventDefault();
      handleAddArticle(filteredArticles[0]);
      setLocalSearch('');
    }
  };

  const handleUpdateCartQty = useCallback(
    (itemId: string, saleMode: 'retail' | 'wholesale', quantity: number) => {
      dispatch(
        updatePosCartQuantity({ item_id: itemId, sale_mode: saleMode, quantity })
      );
    },
    [dispatch]
  );

  const handleRemoveCartItem = useCallback(
    (itemId: string, saleMode: 'retail' | 'wholesale') => {
      dispatch(removeFromPosCart({ item_id: itemId, sale_mode: saleMode }));
    },
    [dispatch]
  );

  // Multi-currency cart totals (grouped by each item's real currency)
  const currencyTotals = useMemo(() => {
    const map = new Map<string, { subtotal: number; total: number }>();
    for (const item of posCart) {
      const cur = renderCurrency(item.currency || businessCurrency);
      const lineSub =
        item.unit_price *
        item.quantity *
        (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);
      const prev = map.get(cur) || { subtotal: 0, total: 0 };
      map.set(cur, {
        subtotal: Number((prev.subtotal + lineSub).toFixed(2)),
        total: Number((prev.total + lineSub).toFixed(2)),
      });
    }
    return Array.from(map.entries()).map(([currency, vals]) => ({
      currency,
      subtotal: vals.subtotal,
      total: vals.total,
    }));
  }, [businessCurrency, posCart]);

  const isDebt = checkoutMode === 'debt';
  const isReservation = checkoutMode === 'reservation';
  const needsDepositPanel = isDebt || isReservation;

  // Debt / reservation partial payment breakdown per currency
  const debtBreakdown = useMemo(() => {
    if (!needsDepositPanel) return [];
    return currencyTotals.map((ct) => {
      const raw = parseFloat(depositInputs[ct.currency] || '') || 0;
      const paid = Number(Math.max(0, Math.min(ct.total, raw)).toFixed(2));
      const remaining = Number(Math.max(0, ct.total - paid).toFixed(2));
      return { currency: ct.currency, total: ct.total, paid, remaining };
    });
  }, [currencyTotals, depositInputs, needsDepositPanel]);

  const executeCheckout = useCallback(async () => {
    if (posCart.length === 0 || !activeBusinessId || isValidating) return;

    const depositByCurrency: Record<string, number> = {};
    if (needsDepositPanel) {
      for (const row of debtBreakdown) {
        if (row.paid > 0) depositByCurrency[row.currency] = row.paid;
      }
    }

    setConfirmNoBuyerOpen(false);
    setIsValidating(true);
    try {
      if (isReservation) {
        const res = await recordPosReservationOffline({
          businessId: activeBusinessId,
          salesPointId: activeSalesPointId,
          operatorPhone: user.phone_number,
          operatorId: user.user_id,
          items: posCart,
          paymentMethod,
          depositByCurrency,
          buyerName,
          buyerPhone,
          dueDate: reservationDueDate,
          currency: businessCurrency,
        });

        dispatch(clearPosCart());
        setCheckoutMode('full');
        setDepositInputs({});
        setReservationDueDate('');
        setBuyerName('');
        setBuyerPhone('');

        setCheckoutToast({
          totalsByCurrency: res.totalsByCurrency,
          receiptNumber: res.receiptNumber,
          count: res.reservationIds.length,
        });
        setTimeout(() => setCheckoutToast(null), 4000);
      } else {
        const result = await recordPosCheckoutOffline({
          businessId: activeBusinessId,
          salesPointId: activeSalesPointId,
          operatorPhone: user.phone_number,
          operatorId: user.user_id,
          items: posCart,
          paymentMethod,
          isDebt,
          depositByCurrency,
          globalDiscountPercent: 0,
          buyerName,
          buyerPhone,
          currency: businessCurrency,
        });

        dispatch(clearPosCart());
        setCheckoutMode('full');
        setDepositInputs({});
        setBuyerName('');
        setBuyerPhone('');

        setCheckoutToast({
          totalsByCurrency: result.totalsByCurrency,
          receiptNumber: result.receiptNumber,
          count: result.saleIds.length,
        });
        setTimeout(() => setCheckoutToast(null), 4000);
      }

      // Refresh local stock & trigger immediate outbox sync if online
      await Promise.all([
        loadCatalog(),
        refreshPendingOutboxBadge(),
        flushSyncOutbox(),
      ]);
    } finally {
      setIsValidating(false);
    }
  }, [
    activeBusinessId,
    activeSalesPointId,
    businessCurrency,
    buyerName,
    buyerPhone,
    debtBreakdown,
    dispatch,
    isDebt,
    isReservation,
    isValidating,
    loadCatalog,
    needsDepositPanel,
    paymentMethod,
    posCart,
    reservationDueDate,
    user.phone_number,
    user.user_id,
  ]);

  const handleValidateCheckout = useCallback(() => {
    if (posCart.length === 0 || !activeBusinessId || isValidating) return;
    if (!buyerName.trim()) {
      setConfirmNoBuyerOpen(true);
      return;
    }
    void executeCheckout();
  }, [activeBusinessId, buyerName, executeCheckout, isValidating, posCart.length]);

  const handleCancelNoBuyer = useCallback(() => {
    setConfirmNoBuyerOpen(false);
    setTimeout(() => {
      buyerInputRef.current?.focus();
    }, 60);
  }, []);

  // POS shortcut: F4 validates active cart
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F4' && posCart.length > 0 && !isValidating && !confirmNoBuyerOpen) {
        e.preventDefault();
        handleValidateCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmNoBuyerOpen, handleValidateCheckout, isValidating, posCart.length]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* ==================== LEFT: CATALOG & BARCODE SCANNER ==================== */}
      <div className="xl:col-span-7 2xl:col-span-8 flex flex-col gap-4">
        {/* Search, Barcode, Retail/Wholesale toggle & Refresh */}
        <YambiCard padding="sm" className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div
              className="flex-1 min-w-[220px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <Search
                className="w-4 h-4 shrink-0"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <input
                ref={searchRef}
                type="text"
                autoFocus
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('search')}
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--yambi-text)' }}
              />
              <Barcode
                className="w-4 h-4 shrink-0 opacity-65"
                style={{ color: 'var(--yambi-gray)' }}
              />
            </div>

            {/* Retail / Wholesale mode */}
            <div
              className="inline-flex rounded-xl p-1 border"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <Button
                type="button"
                size="sm"
                variant={defaultSaleMode === 'retail' ? 'default' : 'ghost'}
                onClick={() => setDefaultSaleMode('retail')}
              >
                {t('retail_quantity')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={defaultSaleMode === 'wholesale' ? 'default' : 'ghost'}
                onClick={() => setDefaultSaleMode('wholesale')}
              >
                {t('wholesale_quantity')}
              </Button>
            </div>

            {/* Category filter DropdownMenu */}
            {categories.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[140px] truncate">
                      {selectedCategory === '__all__'
                        ? `${t('category')}: ${t('all')}`
                        : translateItemCategory(t, selectedCategory)}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-64 max-h-72 overflow-y-auto"
                >
                  <DropdownMenuItem
                    onSelect={() => setSelectedCategory('__all__')}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-medium">{t('all')}</span>
                    {selectedCategory === '__all__' && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--yambi-btn-bg)' }}
                      />
                    )}
                  </DropdownMenuItem>
                  {categories.map((cat) => (
                    <DropdownMenuItem
                      key={cat}
                      onSelect={() => setSelectedCategory(cat)}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="text-xs truncate">
                        {translateItemCategory(t, cat)}
                      </span>
                      {selectedCategory === cat && (
                        <Check
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--yambi-btn-bg)' }}
                        />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void loadCatalog()}
              loading={loadingArticles}
              title={t('refresh')}
            >
              {!loadingArticles && <RefreshCw className="w-4 h-4" />}
            </Button>
          </div>
        </YambiCard>

        {/* Product Grid */}
        {filteredArticles.length === 0 ? (
          <YambiCard
            padding="lg"
            className="flex flex-col items-center justify-center text-center gap-3 min-h-[340px]"
          >
            <Package
              className="w-10 h-10 opacity-40"
              style={{ color: 'var(--yambi-gray)' }}
            />
            <TextBigYambi text={t('articles')} />
            <TextSmallYambi text={t('business_overview')} />
          </YambiCard>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {filteredArticles.map((article) => (
              <PosArticleCardItem
                key={article._id}
                article={article}
                saleMode={defaultSaleMode}
                fallbackCurrency={businessCurrency}
                onAdd={handleAddArticle}
              />
            ))}
          </div>
        )}
      </div>

      {/* ==================== RIGHT: ACTIVE CART & CHECKOUT ==================== */}
      <div className="xl:col-span-5 2xl:col-span-4 flex flex-col gap-4 sticky top-0">
        {/* Success confirmation toast */}
        <AnimatePresence>
          {checkoutToast && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
            >
              <YambiCard
                padding="sm"
                className="flex items-center gap-3 border-2"
                style={{ borderColor: 'var(--yambi-success)' }}
              >
                <CheckCircle2
                  className="w-5 h-5 shrink-0"
                  style={{ color: 'var(--yambi-success)' }}
                />
                <div className="flex flex-col min-w-0">
                  <YambiText
                    size="small"
                    bold
                    color="success"
                    text={t('completed_sales')}
                  />
                  <TextSmallYambi
                    text={`${checkoutToast.receiptNumber} · ${Object.entries(
                      checkoutToast.totalsByCurrency
                    )
                      .map(([c, v]) => `${v.toLocaleString()} ${c}`)
                      .join(' + ')}`}
                  />
                </div>
              </YambiCard>
            </motion.div>
          )}
        </AnimatePresence>

        <YambiCard padding="md" className="flex flex-col gap-4">
          {/* Cart Header */}
          <div
            className="flex items-center justify-between pb-3 border-b"
            style={{ borderColor: 'var(--yambi-border)' }}
          >
            <div className="flex items-center gap-2">
              <ShoppingCart
                className="w-4 h-4"
                style={{ color: 'var(--yambi-btn-bg)' }}
              />
              <TextBigYambi bold text={t('cart')} />
              <YambiBadge tone="primary">{posCart.length}</YambiBadge>
            </div>
            {posCart.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => dispatch(clearPosCart())}
              >
                <Trash2
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--yambi-error)' }}
                />
                <YambiText
                  size="small"
                  color="error"
                  text={t('clear_selection')}
                />
              </Button>
            )}
          </div>

          {/* Cart Items */}
          {posCart.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center text-center gap-2">
              <ShoppingCart
                className="w-9 h-9 opacity-30"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <TextSmallYambi text={t('cart_empty')} />
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 max-h-[280px] overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {posCart.map((item) => (
                  <PosCartRowItem
                    key={`${item.item_id}-${item.sale_mode}`}
                    item={item}
                    onUpdateQty={handleUpdateCartQty}
                    onRemove={handleRemoveCartItem}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}

          {/* Customer Info (optional) */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: 'var(--yambi-border)' }}>
            <div
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <User
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: 'var(--yambi-gray)' }}
              />
              <input
                ref={buyerInputRef}
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder={t('buyer_name')}
                className="w-full bg-transparent text-xs outline-none"
                style={{ color: 'var(--yambi-text)' }}
              />
            </div>
            <input
              type="tel"
              value={buyerPhone}
              onChange={(e) => setBuyerPhone(e.target.value)}
              placeholder={t('buyer_phone')}
              className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
                color: 'var(--yambi-text)',
              }}
            />
          </div>

          {/* Payment Status: Full Payment vs Debt vs Reservation */}
          <div className="flex flex-col gap-1.5">
            <TextSmallYambi uppercase weight="semibold" text={t('payment_status')} />
            <div className="grid grid-cols-3 gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={checkoutMode === 'full' ? 'default' : 'outline'}
                onClick={() => setCheckoutMode('full')}
                className="justify-center px-2"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('full_payment')}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={checkoutMode === 'debt' ? 'destructive' : 'outline'}
                onClick={() => setCheckoutMode('debt')}
                className="justify-center px-2"
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('debt')}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={checkoutMode === 'reservation' ? 'default' : 'outline'}
                onClick={() => setCheckoutMode('reservation')}
                className="justify-center px-2"
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t('reservations')}</span>
              </Button>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="flex flex-col gap-1.5">
            <TextSmallYambi uppercase weight="semibold" text={t('payment_type')} />
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = paymentMethod === opt.id;
                return (
                  <Button
                    key={opt.id}
                    type="button"
                    size="sm"
                    variant={selected ? 'default' : 'outline'}
                    onClick={() => setPaymentMethod(opt.id)}
                    className="justify-start px-2.5"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t(opt.labelKey)}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Deposit / Partial Payment Inputs when Debt or Reservation is selected */}
          {needsDepositPanel && currencyTotals.length > 0 && (
            <div
              className="rounded-xl p-3 border flex flex-col gap-2"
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
              {currencyTotals.map((ct) => (
                <div key={`dep-${ct.currency}`} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={ct.total}
                    step="any"
                    value={depositInputs[ct.currency] ?? ''}
                    onChange={(e) =>
                      setDepositInputs((prev) => ({
                        ...prev,
                        [ct.currency]: e.target.value,
                      }))
                    }
                    placeholder={`0 / ${ct.total.toLocaleString()} ${ct.currency}`}
                    className="flex-1 px-3 py-2 rounded-xl border text-xs font-mono outline-none"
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
                    {ct.currency}
                  </span>
                </div>
              ))}

              {isReservation && (
                <div className="flex flex-col gap-1 pt-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('expiry_date')}
                  />
                  <DatePicker
                    value={reservationDueDate}
                    onChange={setReservationDueDate}
                    placeholder={t('expiry_date')}
                  />
                </div>
              )}
            </div>
          )}

          {/* Multi-Currency Totals Summary */}
          <div
            className="rounded-2xl p-3.5 flex flex-col gap-1.5 border"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <TextSmallYambi text={t('subtotal')} />
              <div className="flex flex-col items-end">
                {currencyTotals.length === 0 ? (
                  <YambiText
                    size="small"
                    weight="semibold"
                    className="font-mono"
                    text={`0 ${businessCurrency}`}
                  />
                ) : (
                  currencyTotals.map((ct) => (
                    <YambiText
                      key={`sub-${ct.currency}`}
                      size="small"
                      weight="semibold"
                      className="font-mono"
                      text={`${ct.subtotal.toLocaleString()} ${ct.currency}`}
                    />
                  ))
                )}
              </div>
            </div>
            <div
              className="flex items-start justify-between gap-2 pt-2 mt-1 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <TextBigYambi bold text={t('total_amount')} />
              <div className="flex flex-col items-end">
                {currencyTotals.length === 0 ? (
                  <TextTitleYambi
                    color="high"
                    className="font-mono"
                    text={`0 ${businessCurrency}`}
                  />
                ) : (
                  currencyTotals.map((ct) => (
                    <TextTitleYambi
                      key={`tot-${ct.currency}`}
                      color="high"
                      className="font-mono"
                      text={`${ct.total.toLocaleString()} ${ct.currency}`}
                    />
                  ))
                )}
              </div>
            </div>
            {needsDepositPanel && debtBreakdown.length > 0 && (
              <div
                className="flex flex-col gap-1 pt-2 mt-1 border-t"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <TextSmallYambi text={t('amount_paid')} />
                  <div className="flex flex-col items-end">
                    {debtBreakdown.map((row) => (
                      <YambiText
                        key={`paid-${row.currency}`}
                        size="small"
                        color="success"
                        weight="semibold"
                        className="font-mono"
                        text={`${row.paid.toLocaleString()} ${row.currency}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <TextSmallYambi text={t('remaining_balance')} />
                  <div className="flex flex-col items-end">
                    {debtBreakdown.map((row) => (
                      <YambiText
                        key={`rem-${row.currency}`}
                        size="small"
                        color="error"
                        bold
                        className="font-mono"
                        text={`${row.remaining.toLocaleString()} ${row.currency}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Primary Validate CTA */}
          <Button
            type="button"
            size="lg"
            disabled={posCart.length === 0 || !activeBusinessId}
            loading={isValidating}
            onClick={handleValidateCheckout}
            className="w-full"
          >
            <span>{t('validate')}</span>
            <span className="text-[11px] font-mono opacity-75 ml-1">(F4)</span>
          </Button>
        </YambiCard>
      </div>

      {/* Confirmation prompt when recording a sale without buyer name */}
      <AnimatePresence>
        {confirmNoBuyerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCancelNoBuyer}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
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
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                    color: '#f59e0b',
                  }}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <TextBigYambi
                    bold
                    text={t('confirm_sale_without_buyer_title')}
                  />
                  <YambiText
                    as="p"
                    size="small"
                    color="gray"
                    text={t('confirm_sale_without_buyer_message')}
                    className="leading-relaxed"
                  />
                </div>
              </div>

              <div
                className="flex items-center justify-end gap-2 pt-3 border-t"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelNoBuyer}
                >
                  {t('cancel')}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  loading={isValidating}
                  onClick={() => void executeCheckout()}
                >
                  {t('continue')}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PosCheckoutPage;
