import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, RefreshCw, Search, ShoppingCart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../components/ui/button';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import {
  TextBigYambi,
  TextSmallYambi,
  YambiText,
} from '../../components/ui/YambiText';
import { resolveItemImageUrl } from '../../config/Constants';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { syncBusinessCatalogFromServer } from '../../services/businessSyncService';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  selectApp,
  setActiveBusinessSection,
  setActiveModule,
} from '../../store/reducers/appSlice';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';

export const ArticlesPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { connected, text_business_search } = useAppSelector(selectApp);
  const { activeBusinessId } = useAppSelector(selectPersistedApp);

  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [localSearch, setLocalSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('__all__');
  const [loading, setLoading] = useState(false);

  const loadArticles = useCallback(
    async (forceServerSync = false) => {
      setLoading(true);
      try {
        const businesses = await getBusinessesFromSqlite();
        const biz =
          businesses.find((b) => b._id === activeBusinessId) || businesses[0];
        const targetBizId = biz?._id || activeBusinessId;
        const currency = biz?.business_currency || 'USD';

        const localList = await getPosArticlesFromSqlite(targetBizId, currency);
        setArticles(localList);

        if (connected && targetBizId && (forceServerSync || localList.length === 0)) {
          const synced = await syncBusinessCatalogFromServer(targetBizId);
          if (synced) {
            const updated = await getPosArticlesFromSqlite(targetBizId, currency);
            setArticles(updated);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [activeBusinessId, connected]
  );

  useEffect(() => {
    void loadArticles(false);
  }, [loadArticles]);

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

          <div className="flex items-center gap-2">
            <YambiBadge tone="default">
              {filtered.length} {t('articles')}
            </YambiBadge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={loading}
              onClick={() => void loadArticles(true)}
            >
              {!loading && <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t('refresh')}</span>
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

      {/* Catalog Grid */}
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loading}
            onClick={() => void loadArticles(true)}
          >
            {!loading && <RefreshCw className="w-3.5 h-3.5" />}
            <span>{t('refresh')}</span>
          </Button>
        </YambiCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((article) => {
            const imgUrl = resolveItemImageUrl(article.item_image);
            const outOfStock = article.items_number_stock <= 0;
            const lowStock =
              !outOfStock &&
              article.items_number_stock <= article.alert_low_stock;

            return (
              <YambiCard key={article._id} padding="sm" className="flex flex-col gap-3">
                <div
                  className="w-full h-32 rounded-xl overflow-hidden flex items-center justify-center relative"
                  style={{ backgroundColor: 'var(--yambi-bg)' }}
                >
                  {imgUrl ? (
                    <img
                      src={imgUrl}
                      alt={article.item_name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <Package
                      className="w-8 h-8 opacity-40"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                  )}
                  <div className="absolute top-2 right-2">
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
                        : `${article.items_number_stock}`}
                    </YambiBadge>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <YambiText
                    size="normal"
                    bold
                    text={article.item_name}
                    numberLines={2}
                  />
                  {article.item_category && (
                    <TextSmallYambi text={article.item_category} numberLines={1} />
                  )}
                </div>

                <div
                  className="flex items-center justify-between pt-2 border-t"
                  style={{ borderColor: 'var(--yambi-border)' }}
                >
                  <div className="flex flex-col">
                    <TextSmallYambi text={t('retail')} />
                    <YambiText
                      size="normal"
                      bold
                      color="high"
                      text={`${article.selling_price.toLocaleString()} ${article.currency}`}
                    />
                  </div>
                  {article.wholesale_price > 0 && (
                    <div className="flex flex-col text-right">
                      <TextSmallYambi text={t('wholesale_quantity')} />
                      <YambiText
                        size="small"
                        weight="semibold"
                        text={`${article.wholesale_price.toLocaleString()} ${article.currency}`}
                      />
                    </div>
                  )}
                </div>
              </YambiCard>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ArticlesPage;
