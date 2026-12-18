import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ArticleDetailModal from '../../components/business/ArticleDetailModal';
import { ArticleCardItem } from '../../components/lists';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi } from '../../components/ui/YambiText';
import { renderCurrency } from '../../config/Constants';
import { saveArticleWithPriceOfflineFirst } from '../../db/repositories/businessManagementRepo';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { syncBusinessCatalogFromServer } from '../../services/businessSyncService';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  addToPosCart,
  selectApp,
  setActiveBusinessSection,
  setActiveModule,
} from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';

const CURRENCY_OPTIONS = [1, 2, 3, 4, 5, 6];

export const ArticlesPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { connected, text_business_search } = useAppSelector(selectApp);
  const { activeBusinessId, activeSalesPointId } =
    useAppSelector(selectPersistedApp);

  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [selectedArticle, setSelectedArticle] =
    useState<PosArticleWithPrice | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('__all__');
  const [loading, setLoading] = useState(false);

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingArticle, setEditingArticle] =
    useState<PosArticleWithPrice | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [currencyCode, setCurrencyCode] = useState<number>(2);
  const [storeStock, setStoreStock] = useState('0');
  const [warehouseStock, setWarehouseStock] = useState('0');
  const [lowStockAlert, setLowStockAlert] = useState('5');
  const [discountPct, setDiscountPct] = useState('0');
  const [saving, setSaving] = useState(false);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    try {
      const businesses = await getBusinessesFromSqlite();
      const biz =
        businesses.find((b) => b._id === activeBusinessId) || businesses[0];
      const targetBizId = biz?._id || activeBusinessId;
      const currency = renderCurrency(biz?.business_currency || 'USD');

      const localList = await getPosArticlesFromSqlite(targetBizId, currency);
      setArticles(localList);

      if (connected && targetBizId) {
        const synced = await syncBusinessCatalogFromServer(targetBizId);
        if (synced) {
          const updated = await getPosArticlesFromSqlite(targetBizId, currency);
          setArticles(updated);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, connected]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  const openCreateModal = () => {
    setEditingArticle(null);
    setItemName('');
    setItemCategory('');
    setSellingPrice('');
    setWholesalePrice('');
    setCostPrice('');
    setCurrencyCode(2);
    setStoreStock('0');
    setWarehouseStock('0');
    setLowStockAlert('5');
    setDiscountPct('0');
    setModalOpen(true);
  };

  const handleSelectArticle = useCallback((article: PosArticleWithPrice) => {
    setSelectedArticle(article);
  }, []);

  const handleQuickSellFromDetail = useCallback(
    (article: PosArticleWithPrice) => {
      dispatch(
        addToPosCart({
          item_id: article._id,
          item_name: article.item_name,
          item_image: article.item_image,
          quantity: 1,
          unit_price: article.selling_price,
          cost_price: article.cost_price,
          currency: article.currency,
          sale_mode: 'retail',
          discount: article.discount_percentage || 0,
          max_stock: article.items_number_stock,
        })
      );
      dispatch(setActiveModule('business'));
      dispatch(setActiveBusinessSection('pos'));
    },
    [dispatch]
  );

  const openEditModal = useCallback((article: PosArticleWithPrice) => {
    setEditingArticle(article);
    setItemName(article.item_name);
    setItemCategory(article.item_category || '');
    setSellingPrice(String(article.selling_price || 0));
    setWholesalePrice(String(article.wholesale_price || 0));
    setCostPrice(String(article.cost_price || 0));
    const matchedCode =
      CURRENCY_OPTIONS.find((c) => renderCurrency(c) === article.currency) || 2;
    setCurrencyCode(matchedCode);
    setStoreStock(String(article.items_number_stock || 0));
    setWarehouseStock(String(article.items_number_warehouse || 0));
    setLowStockAlert(String(article.alert_low_stock || 5));
    setDiscountPct(String(article.discount_percentage || 0));
    setModalOpen(true);
  }, []);

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !activeBusinessId) return;
    setSaving(true);
    try {
      await saveArticleWithPriceOfflineFirst({
        _id: editingArticle?._id,
        business_id: activeBusinessId,
        sales_point_id: activeSalesPointId,
        operatorPhone: user.phone_number,
        item_name: itemName,
        item_category: itemCategory,
        selling_price: parseFloat(sellingPrice) || 0,
        wholesale_price: parseFloat(wholesalePrice) || parseFloat(sellingPrice) || 0,
        cost_price: parseFloat(costPrice) || 0,
        currencyCode,
        items_number_stock: parseFloat(storeStock) || 0,
        items_number_warehouse: parseFloat(warehouseStock) || 0,
        alert_low_stock: parseFloat(lowStockAlert) || 5,
        discount_percentage: parseFloat(discountPct) || 0,
      });
      setModalOpen(false);
      await loadArticles();
    } finally {
      setSaving(false);
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      if (a.item_category?.trim()) set.add(a.item_category.trim());
    }
    return Array.from(set).sort();
  }, [articles]);

  const query = (localSearch || text_business_search).trim().toLowerCase();

  const filtered = useMemo(() => {
    return articles.filter((a) => {
      if (
        selectedCategory !== '__all__' &&
        a.item_category.trim() !== selectedCategory
      ) {
        return false;
      }
      if (!query) return true;
      return (
        a.item_name.toLowerCase().includes(query) ||
        a.item_barcode.toLowerCase().includes(query) ||
        a.item_category.toLowerCase().includes(query)
      );
    });
  }, [articles, query, selectedCategory]);

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <YambiCard padding="sm" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div
            className="flex-1 min-w-[240px] flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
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
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={t('search')}
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: 'var(--yambi-text)' }}
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <YambiBadge tone="default">
              {filtered.length} {t('articles')}
            </YambiBadge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadArticles()}
            >
              {!loading && <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t('refresh')}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={openCreateModal}
              disabled={!activeBusinessId}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('add')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                dispatch(setActiveModule('business'));
                dispatch(setActiveBusinessSection('pos'));
              }}
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('new_sale')}</span>
            </Button>
          </div>
        </div>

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

      {/* Memoized Catalog Grid */}
      {filtered.length === 0 ? (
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
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadArticles()}
            >
              {!loading && <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t('refresh')}</span>
            </Button>
            <Button type="button" size="sm" onClick={openCreateModal}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t('add')}</span>
            </Button>
          </div>
        </YambiCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((article) => (
            <ArticleCardItem
              key={article._id}
              article={article}
              onSelect={handleSelectArticle}
            />
          ))}
        </div>
      )}

      <ArticleDetailModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onEdit={openEditModal}
        onSell={handleQuickSellFromDetail}
        onDeleted={() => void loadArticles()}
      />

      {/* Add / Edit Article Modal */}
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
              onSubmit={(e) => void handleSaveArticle(e)}
              className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between">
                <TextBigYambi
                  bold
                  text={editingArticle ? t('edit') : t('add')}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setModalOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('item_name')} />
                  <input
                    type="text"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder={t('item_name')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('category')} />
                  <input
                    type="text"
                    value={itemCategory}
                    onChange={(e) => setItemCategory(e.target.value)}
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
                        <span>{renderCurrency(currencyCode)}</span>
                        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {CURRENCY_OPTIONS.map((code) => (
                        <DropdownMenuItem
                          key={code}
                          onSelect={() => setCurrencyCode(code)}
                        >
                          {renderCurrency(code)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('selling_price')} />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('wholesale_quantity')} />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('total_cost_price')} />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('discount_percentage')} />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('store')} />
                  <input
                    type="number"
                    min="0"
                    value={storeStock}
                    onChange={(e) => setStoreStock(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('warehouse')} />
                  <input
                    type="number"
                    min="0"
                    value={warehouseStock}
                    onChange={(e) => setWarehouseStock(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="sm:col-span-2 flex flex-col gap-1">
                  <TextSmallYambi uppercase weight="semibold" text={t('low_stock_index')} />
                  <input
                    type="number"
                    min="0"
                    value={lowStockAlert}
                    onChange={(e) => setLowStockAlert(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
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

export default ArticlesPage;
