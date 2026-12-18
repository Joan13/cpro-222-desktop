import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Banknote,
  Barcode,
  CheckCircle2,
  CreditCard,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { resolveItemImageUrl } from '../../config/Constants';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  getPosArticlesFromSqlite,
  recordPosCheckoutOffline,
  type PosArticleWithPrice,
  type PosPaymentMethod,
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
  id: PosPaymentMethod;
  labelKey: string;
  icon: typeof Banknote;
}> = [
  { id: 'cash', labelKey: 'cash', icon: Banknote },
  { id: 'mobile_money', labelKey: 'mobile_money', icon: Smartphone },
  { id: 'card', labelKey: 'card', icon: CreditCard },
  { id: 'credit', labelKey: 'reservations', icon: ShoppingBag },
];

export const PosCheckoutPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { posCart, text_business_search, connected } = useAppSelector(selectApp);
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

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

  // Checkout controls
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('cash');
  const [globalDiscount, setGlobalDiscount] = useState<string>('0');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [checkoutToast, setCheckoutToast] = useState<{
    total: number;
    currency: string;
    count: number;
  } | null>(null);

  const loadCatalog = useCallback(
    async (forceServerSync = false) => {
      setLoadingArticles(true);
      try {
        const businesses = await getBusinessesFromSqlite();
        const biz =
          businesses.find((b) => b._id === activeBusinessId) || businesses[0];
        const targetBizId = biz?._id || activeBusinessId;
        const currency = biz?.business_currency || 'USD';
        setBusinessCurrency(currency);

        const list = await getPosArticlesFromSqlite(targetBizId, currency);
        setArticles(list);

        if (connected && targetBizId && (forceServerSync || list.length === 0)) {
          const synced = await syncBusinessCatalogFromServer(targetBizId);
          if (synced) {
            const refreshed = await getPosArticlesFromSqlite(targetBizId, currency);
            setArticles(refreshed);
          }
        }
      } finally {
        setLoadingArticles(false);
      }
    },
    [activeBusinessId, connected]
  );

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      if (a.item_category?.trim()) set.add(a.item_category.trim());
    }
    return Array.from(set).sort();
  }, [articles]);

  const effectiveQuery = (localSearch || text_business_search).trim().toLowerCase();

  const filteredArticles = useMemo(() => {
    return articles.filter((a) => {
      if (
        selectedCategory !== '__all__' &&
        a.item_category.trim() !== selectedCategory
      ) {
        return false;
      }
      if (!effectiveQuery) return true;
      return (
        a.item_name.toLowerCase().includes(effectiveQuery) ||
        a.item_barcode.toLowerCase().includes(effectiveQuery) ||
        a.item_category.toLowerCase().includes(effectiveQuery)
      );
    });
  }, [articles, effectiveQuery, selectedCategory]);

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
      (a) => a.item_barcode && a.item_barcode.toLowerCase() === raw.toLowerCase()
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

  // Cart totals
  const subtotal = useMemo(() => {
    return posCart.reduce((acc, item) => {
      const line =
        item.unit_price *
        item.quantity *
        (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);
      return acc + line;
    }, 0);
  }, [posCart]);

  const discountPct = Math.max(0, Math.min(100, parseFloat(globalDiscount) || 0));
  const grandTotal = Number((subtotal * (1 - discountPct / 100)).toFixed(2));
  const receivedNum = parseFloat(cashReceived) || 0;
  const changeDue =
    paymentMethod === 'cash' && receivedNum > grandTotal
      ? Number((receivedNum - grandTotal).toFixed(2))
      : 0;

  const handleValidateCheckout = useCallback(async () => {
    if (posCart.length === 0 || !activeBusinessId || isValidating) return;

    setIsValidating(true);
    try {
      const result = await recordPosCheckoutOffline({
        businessId: activeBusinessId,
        salesPointId: activeSalesPointId,
        operatorPhone: user.phone_number,
        operatorId: user.user_id,
        items: posCart,
        paymentMethod,
        globalDiscountPercent: discountPct,
        buyerName,
        buyerPhone,
        currency: businessCurrency,
      });

      dispatch(clearPosCart());
      setGlobalDiscount('0');
      setCashReceived('');
      setBuyerName('');
      setBuyerPhone('');

      setCheckoutToast({
        total: result.totalAmount,
        currency: businessCurrency,
        count: result.saleIds.length,
      });
      setTimeout(() => setCheckoutToast(null), 4000);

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
    discountPct,
    dispatch,
    isValidating,
    loadCatalog,
    paymentMethod,
    posCart,
    user.phone_number,
    user.user_id,
  ]);

  // POS shortcut: F4 validates active cart
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F4' && posCart.length > 0 && !isValidating) {
        e.preventDefault();
        void handleValidateCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleValidateCheckout, isValidating, posCart.length]);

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
                {t('retail')}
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

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => void loadCatalog(true)}
              loading={loadingArticles}
              title={t('refresh')}
            >
              {!loadingArticles && <RefreshCw className="w-4 h-4" />}
            </Button>
          </div>

          {/* Category filter pills */}
          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <Button
                type="button"
                size="sm"
                variant={selectedCategory === '__all__' ? 'default' : 'secondary'}
                onClick={() => setSelectedCategory('__all__')}
              >
                {t('articles')}
              </Button>
              {categories.map((cat) => (
                <Button
                  key={cat}
                  type="button"
                  size="sm"
                  variant={selectedCategory === cat ? 'default' : 'secondary'}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </Button>
              ))}
            </div>
          )}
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
            {filteredArticles.map((article) => {
              const outOfStock = article.items_number_stock <= 0;
              const lowStock =
                !outOfStock &&
                article.items_number_stock <= article.alert_low_stock;
              const displayPrice =
                defaultSaleMode === 'wholesale' && article.wholesale_price > 0
                  ? article.wholesale_price
                  : article.selling_price;

              return (
                <motion.div
                  key={article._id}
                  whileTap={outOfStock ? undefined : { scale: 0.97 }}
                >
                  <YambiCard
                    padding="sm"
                    interactive={!outOfStock}
                    onClick={() => !outOfStock && handleAddArticle(article)}
                    className={`flex flex-col justify-between gap-3 h-full ${
                      outOfStock ? 'opacity-55 cursor-not-allowed' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      {/* Image or fallback icon */}
                      <div
                        className="w-full h-24 rounded-xl overflow-hidden flex items-center justify-center relative"
                        style={{ backgroundColor: 'var(--yambi-bg)' }}
                      >
                        {resolveItemImageUrl(article.item_image) ? (
                          <img
                            src={resolveItemImageUrl(article.item_image)}
                            alt={article.item_name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          <Package
                            className="w-7 h-7 opacity-40"
                            style={{ color: 'var(--yambi-gray)' }}
                          />
                        )}
                        <div className="absolute top-1.5 right-1.5">
                          <YambiBadge
                            tone={
                              outOfStock
                                ? 'error'
                                : lowStock
                                ? 'warning'
                                : 'success'
                            }
                          >
                            {outOfStock
                              ? t('out_of_stock')
                              : article.items_number_stock}
                          </YambiBadge>
                        </div>
                      </div>

                      <YambiText
                        size="normal"
                        weight="semibold"
                        text={article.item_name}
                        numberLines={2}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1 border-t" style={{ borderColor: 'var(--yambi-border)' }}>
                      <YambiText
                        size="normal"
                        bold
                        color="high"
                        text={`${displayPrice.toLocaleString()} ${article.currency || businessCurrency}`}
                      />
                      {!outOfStock && (
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--yambi-btn-bg)',
                            color: 'var(--yambi-btn-fg)',
                          }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </YambiCard>
                </motion.div>
              );
            })}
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
                    text={`${checkoutToast.count} · ${checkoutToast.total.toLocaleString()} ${checkoutToast.currency}`}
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
                {posCart.map((item) => {
                  const lineTotal =
                    item.unit_price *
                    item.quantity *
                    (1 - Math.max(0, Math.min(100, item.discount || 0)) / 100);
                  return (
                    <motion.div
                      key={`${item.item_id}-${item.sale_mode}`}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="rounded-xl p-2.5 border flex items-center justify-between gap-2.5"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                      }}
                    >
                      <div className="min-w-0 flex-1 flex flex-col">
                        <YambiText
                          size="small"
                          weight="semibold"
                          text={item.item_name}
                          numberLines={1}
                        />
                        <TextSmallYambi
                          text={`${item.unit_price.toLocaleString()} ${item.currency} · ${
                            item.sale_mode === 'wholesale'
                              ? t('wholesale_quantity')
                              : t('retail')
                          }`}
                          numberLines={1}
                        />
                      </div>

                      {/* Quantity stepper */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 rounded-lg"
                          onClick={() =>
                            dispatch(
                              updatePosCartQuantity({
                                item_id: item.item_id,
                                sale_mode: item.sale_mode,
                                quantity: item.quantity - 1,
                              })
                            )
                          }
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <YambiText
                          size="small"
                          bold
                          text={item.quantity}
                          className="w-7 text-center font-mono"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-7 w-7 rounded-lg"
                          disabled={item.quantity >= item.max_stock}
                          onClick={() =>
                            dispatch(
                              updatePosCartQuantity({
                                item_id: item.item_id,
                                sale_mode: item.sale_mode,
                                quantity: item.quantity + 1,
                              })
                            )
                          }
                        >
                          <Plus className="w-3 h-3" />
                        </Button>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <YambiText
                          size="small"
                          bold
                          text={`${lineTotal.toLocaleString()}`}
                          className="font-mono"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 rounded-lg"
                          onClick={() =>
                            dispatch(
                              removeFromPosCart({
                                item_id: item.item_id,
                                sale_mode: item.sale_mode,
                              })
                            )
                          }
                        >
                          <Trash2
                            className="w-3.5 h-3.5"
                            style={{ color: 'var(--yambi-error)' }}
                          />
                        </Button>
                      </div>
                    </motion.div>
                  );
                })}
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

          {/* Payment Method Selector */}
          <div className="flex flex-col gap-1.5">
            <TextSmallYambi uppercase weight="semibold" text={t('payment_type')} />
            <div className="grid grid-cols-2 gap-2">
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
                    className="justify-start"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t(opt.labelKey)}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Discount & Cash Received */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <TextSmallYambi text={`${t('discount')} (%)`} />
              <input
                type="number"
                min={0}
                max={100}
                value={globalDiscount}
                onChange={(e) => setGlobalDiscount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                style={{
                  backgroundColor: 'var(--yambi-bg)',
                  borderColor: 'var(--yambi-border)',
                  color: 'var(--yambi-text)',
                }}
              />
            </div>
            {paymentMethod === 'cash' && (
              <div className="flex flex-col gap-1">
                <TextSmallYambi text={t('payed_cash')} />
                <input
                  type="number"
                  min={0}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={String(grandTotal)}
                  className="w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none"
                  style={{
                    backgroundColor: 'var(--yambi-bg)',
                    borderColor: 'var(--yambi-border)',
                    color: 'var(--yambi-text)',
                  }}
                />
              </div>
            )}
          </div>

          {/* Totals Summary */}
          <div
            className="rounded-2xl p-3.5 flex flex-col gap-1.5 border"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <TextSmallYambi text={t('subtotal')} />
              <YambiText
                size="small"
                weight="semibold"
                className="font-mono"
                text={`${subtotal.toLocaleString()} ${businessCurrency}`}
              />
            </div>
            {changeDue > 0 && (
              <div className="flex items-center justify-between">
                <TextSmallYambi text={t('payed_cash')} />
                <YambiText
                  size="small"
                  color="success"
                  bold
                  className="font-mono"
                  text={`+${changeDue.toLocaleString()} ${businessCurrency}`}
                />
              </div>
            )}
            <div
              className="flex items-center justify-between pt-2 mt-1 border-t"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <TextBigYambi bold text={t('total_amount')} />
              <TextTitleYambi
                color="high"
                className="font-mono"
                text={`${grandTotal.toLocaleString()} ${businessCurrency}`}
              />
            </div>
          </div>

          {/* Primary Validate CTA */}
          <Button
            type="button"
            size="lg"
            disabled={posCart.length === 0 || !activeBusinessId}
            loading={isValidating}
            onClick={() => void handleValidateCheckout()}
            className="w-full"
          >
            <span>{t('validate')}</span>
            <span className="text-[11px] font-mono opacity-75 ml-1">(F4)</span>
          </Button>
        </YambiCard>
      </div>
    </div>
  );
};

export default PosCheckoutPage;
