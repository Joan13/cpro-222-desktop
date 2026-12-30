import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Crown,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Tag,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ArticleDetailModal from '../../components/business/ArticleDetailModal';
import EditArticleModal from '../../components/business/EditArticleModal';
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
import { translateItemCategory } from '../../lang/categories';
import { getBusinessUsersFromSqlite } from '../../db/repositories/businessManagementRepo';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import { selectUser } from '../../store/reducers/userSlice';
import { resolveBusinessPermissions } from '../../utils/businessPermissions';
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
import {
  getBusinessPlanLimits,
  getUnlockedItemIds,
} from '../../utils/subscriptionRules';

export const ArticlesPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const user = useAppSelector(selectUser);
  const { connected, text_business_search } = useAppSelector(selectApp);
  const { activeBusinessId, business_subscriptions } = useAppSelector(selectPersistedApp);
  const [canEditArticles, setCanEditArticles] = useState(true);
  const planInfo = useMemo(
    () => getBusinessPlanLimits(activeBusinessId, business_subscriptions || []),
    [activeBusinessId, business_subscriptions]
  );

  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [selectedArticle, setSelectedArticle] =
    useState<PosArticleWithPrice | null>(null);
  const [editingArticle, setEditingArticle] =
    useState<PosArticleWithPrice | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('__all__');
  const [loading, setLoading] = useState(false);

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

  const openCreateModal = useCallback(() => {
    setEditingArticle(null);
    setEditModalOpen(true);
  }, []);

  const handleSelectArticle = useCallback((article: PosArticleWithPrice) => {
    setSelectedArticle(article);
  }, []);

  const openEditModal = useCallback((article: PosArticleWithPrice) => {
    setEditingArticle(article);
    setEditModalOpen(true);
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

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of articles) {
      if (a.item_category?.trim()) set.add(a.item_category.trim());
    }
    return Array.from(set).sort();
  }, [articles]);

  const query = (localSearch || text_business_search).trim().toLowerCase();

  useEffect(() => {
    let active = true;
    if (!activeBusinessId) return;
    void Promise.all([
      getBusinessesFromSqlite(),
      getBusinessUsersFromSqlite(activeBusinessId),
    ]).then(([bizList, staff]) => {
      if (!active) return;
      const biz = bizList.find((b) => b._id === activeBusinessId);
      const perms = resolveBusinessPermissions(user, biz, staff);
      setCanEditArticles(perms.canEditArticles);
    });
    return () => {
      active = false;
    };
  }, [activeBusinessId, user]);

  const unlockedIds = useMemo(
    () => getUnlockedItemIds(articles, planInfo.plan.maxArticles),
    [articles, planInfo.plan.maxArticles]
  );
  const atArticleLimit = articles.length >= planInfo.plan.maxArticles;

  const filtered = useMemo(() => {
    return articles.filter((a) => {
      if (
        selectedCategory !== '__all__' &&
        a.item_category.trim() !== selectedCategory
      ) {
        return false;
      }
      if (!query) return true;
      const translatedCat = translateItemCategory(t, a.item_category).toLowerCase();
      return (
        a.item_name.toLowerCase().includes(query) ||
        a.item_barcode.toLowerCase().includes(query) ||
        a.item_category.toLowerCase().includes(query) ||
        translatedCat.includes(query)
      );
    });
  }, [articles, query, selectedCategory, t]);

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
            {categories.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm">
                    <Tag className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[160px] truncate">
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
            <YambiBadge tone={atArticleLimit ? 'error' : 'default'}>
              {planInfo.plan.hideArticleLimitVisually
                ? `${articles.length} ${t('articles')}`
                : `${articles.length}/${planInfo.plan.maxArticles} ${t('articles')}`}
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
            {canEditArticles && (atArticleLimit ? (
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
                variant="secondary"
                size="sm"
                onClick={openCreateModal}
                disabled={!activeBusinessId}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('add')}</span>
              </Button>
            ))}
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
      </YambiCard>

      {atArticleLimit && (
        <div
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs flex-wrap"
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            borderColor: 'var(--yambi-error)',
            color: 'var(--yambi-error)',
          }}
        >
          <span className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {planInfo.plan.hideArticleLimitVisually
                ? `${t('plan_limit_reached')} (${planInfo.plan.name})`
                : `${t('plan_limit_reached')} (${planInfo.plan.name}: ${articles.length}/${planInfo.plan.maxArticles})`}
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs border-[var(--yambi-error)] text-[var(--yambi-error)]"
            onClick={() => {
              dispatch(setActiveModule('business'));
              dispatch(setActiveBusinessSection('subscriptions'));
            }}
          >
            <Crown className="w-3 h-3" />
            <span>{t('upgrade')}</span>
          </Button>
        </div>
      )}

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
          {filtered.map((article) => {
            const isLocked = !unlockedIds.has(article._id);
            return (
              <div
                key={article._id}
                className={`relative ${isLocked ? 'opacity-50 pointer-events-none' : ''}`}
              >
                <ArticleCardItem
                  article={article}
                  onSelect={handleSelectArticle}
                />
                {isLocked && (
                  <div className="absolute top-2 right-2">
                    <YambiBadge tone="error">
                      <Lock className="w-3 h-3" />
                    </YambiBadge>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ArticleDetailModal
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
        onEdit={canEditArticles ? openEditModal : undefined}
        onSell={handleQuickSellFromDetail}
        onDeleted={() => void loadArticles()}
      />

      <EditArticleModal
        open={editModalOpen}
        article={editingArticle}
        onClose={() => setEditModalOpen(false)}
        onSaved={() => void loadArticles()}
      />
    </div>
  );
};

export default ArticlesPage;
