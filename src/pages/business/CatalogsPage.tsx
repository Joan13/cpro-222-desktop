import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Check,
  ChevronDown,
  Layers,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CatalogEditorModal from '../../components/business/catalog/CatalogEditorModal';
import CatalogStudioModal from '../../components/business/catalog/CatalogStudioModal';
import { getCatalogStyleIcon } from '../../components/business/catalog/CatalogStyleIcon';
import CatalogRowItem from '../../components/lists/CatalogRowItem';
import { Button } from '../../components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, YambiText } from '../../components/ui/YambiText';
import { resolveItemImageUrl } from '../../config/Constants';
import {
  getBusinessesFromSqlite,
  getSellsPointsFromSqlite,
} from '../../db/repositories/businessRepo';
import {
  deleteCatalogLocal,
  getCatalogsFromSqlite,
  type TBusinessCatalog,
} from '../../db/repositories/catalogsRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import type { TBusiness, TSellsPoint } from '../../types/types';
import { CATALOG_STYLES, getCatalogStyleById } from './catalog/catalogTemplates';

export const CatalogsPage = () => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [catalogs, setCatalogs] = useState<TBusinessCatalog[]>([]);
  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [salesPoints, setSalesPoints] = useState<TSellsPoint[]>([]);
  const [business, setBusiness] = useState<TBusiness | null>(null);
  const [search, setSearch] = useState('');
  const [styleFilter, setStyleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);

  // Studio & Editor Modals
  const [studioCatalog, setStudioCatalog] = useState<TBusinessCatalog | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCatalog, setEditingCatalog] = useState<TBusinessCatalog | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TBusinessCatalog | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, arts, bizList, spList] = await Promise.all([
        getCatalogsFromSqlite(activeBusinessId),
        getPosArticlesFromSqlite(activeBusinessId),
        getBusinessesFromSqlite(),
        activeBusinessId
          ? getSellsPointsFromSqlite(activeBusinessId)
          : Promise.resolve([]),
      ]);
      setCatalogs(cats);
      setArticles(arts);
      setSalesPoints(spList);
      setBusiness(bizList.find((b) => b._id === activeBusinessId) || null);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const articleImageMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of articles) {
      const url = resolveItemImageUrl(a.item_image);
      if (url) map.set(a._id, url);
    }
    return map;
  }, [articles]);

  const salesPointNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sp of salesPoints) map.set(sp._id, sp.sells_point_name);
    return map;
  }, [salesPoints]);

  const filteredCatalogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogs.filter((c) => {
      if (styleFilter !== 'all' && c.style_id !== styleFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q)
      );
    });
  }, [catalogs, search, styleFilter]);

  const openCreateModal = () => {
    setEditingCatalog(null);
    setEditorOpen(true);
  };

  const openEditFromStudio = useCallback((cat: TBusinessCatalog) => {
    setStudioCatalog(null);
    setEditingCatalog(cat);
    setEditorOpen(true);
  }, []);

  const handleOpenStudio = useCallback((cat: TBusinessCatalog) => {
    setStudioCatalog(cat);
  }, []);

  const handleSaved = useCallback(
    async (saved: TBusinessCatalog) => {
      setEditorOpen(false);
      setEditingCatalog(null);
      await loadAll();
      // Immediately open the live Catalog Studio preview (matches mobile NewCatalog -> Catalog)
      setStudioCatalog(saved);
    },
    [loadAll]
  );

  const handleStudioUpdated = useCallback(
    (updated: TBusinessCatalog) => {
      setStudioCatalog(updated);
      setCatalogs((prev) =>
        prev.map((c) => (c._id === updated._id ? updated : c))
      );
    },
    []
  );

  const handleStudioDuplicated = useCallback(
    async (created: TBusinessCatalog) => {
      await loadAll();
      setStudioCatalog(created);
    },
    [loadAll]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const deletedId = pendingDelete._id;
    await deleteCatalogLocal(deletedId);
    setPendingDelete(null);
    setStudioCatalog((prev) => (prev?._id === deletedId ? null : prev));
    await loadAll();
  };

  const activeFilterStyle =
    styleFilter !== 'all' ? getCatalogStyleById(styleFilter) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar: Search + Style DropdownMenu + Count + Refresh + Create */}
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-1 min-w-[240px] flex-wrap">
          <div
            className="flex-1 min-w-[200px] flex items-center gap-2 px-3.5 py-2 rounded-xl border"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('search')}
              className="w-full bg-transparent text-sm outline-none"
              style={{ color: 'var(--yambi-text)' }}
            />
          </div>

          {/* Style Filter DropdownMenu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="max-w-[160px] truncate">
                  {activeFilterStyle
                    ? `${activeFilterStyle.number}. ${activeFilterStyle.name}`
                    : `${t('catalog_style_label')}: ${t('all')}`}
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64 max-h-72 overflow-y-auto">
              <DropdownMenuItem
                onSelect={() => setStyleFilter('all')}
                className="flex items-center justify-between"
              >
                <span>{t('all')} ({catalogs.length})</span>
                {styleFilter === 'all' && (
                  <Check className="w-3.5 h-3.5" style={{ color: 'var(--yambi-accent)' }} />
                )}
              </DropdownMenuItem>
              {CATALOG_STYLES.map((st) => {
                const Icon = getCatalogStyleIcon(st.icon);
                return (
                  <DropdownMenuItem
                    key={st.id}
                    onSelect={() => setStyleFilter(st.id)}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      <span className="truncate">
                        {st.number}. {st.name}
                      </span>
                    </span>
                    {styleFilter === st.id && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <YambiBadge tone="default">{filteredCatalogs.length}</YambiBadge>
        </div>

        <div className="flex items-center gap-2">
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
          <Button
            type="button"
            size="sm"
            disabled={!activeBusinessId}
            onClick={openCreateModal}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </div>
      </YambiCard>

      {/* Memoized Catalogs Grid */}
      {filteredCatalogs.length === 0 ? (
        <YambiCard
          padding="lg"
          className="py-16 flex flex-col items-center justify-center text-center gap-3"
        >
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{
              backgroundColor: 'var(--yambi-like-border)',
              color: 'var(--yambi-accent)',
            }}
          >
            <BookOpen className="w-7 h-7" />
          </div>
          <TextBigYambi bold text={t('catalogs')} />
          <div className="flex items-center gap-2 mt-1">
            {(search || styleFilter !== 'all') && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStyleFilter('all');
                }}
              >
                {t('reset')}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              disabled={!activeBusinessId}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('catalog_create_preview')}</span>
            </Button>
          </div>
        </YambiCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredCatalogs.map((cat) => {
            const firstImg =
              cat.item_ids
                .map((id) => articleImageMap.get(id))
                .find((u): u is string => Boolean(u)) || null;
            const posName = cat.sales_point_id
              ? salesPointNameMap.get(cat.sales_point_id)
              : undefined;
            return (
              <CatalogRowItem
                key={cat._id}
                catalog={cat}
                previewImageUrl={firstImg}
                salesPointName={posName}
                lang={lang}
                onOpen={handleOpenStudio}
              />
            );
          })}
        </div>
      )}

      {/* Full Catalog Editor Modal (Create / Edit) */}
      {activeBusinessId && (
        <CatalogEditorModal
          open={editorOpen}
          businessId={activeBusinessId}
          businessName={business?.business_name || ''}
          businessSlogan={business?.business_description || ''}
          salesPoints={salesPoints}
          articles={articles}
          operatorPhone={user.phone_number}
          editingCatalog={editingCatalog}
          onClose={() => {
            setEditorOpen(false);
            setEditingCatalog(null);
          }}
          onSaved={(saved) => void handleSaved(saved)}
        />
      )}

      {/* Live Catalog Studio Viewer Modal (15 styles + 8 palettes + Print/PDF + Duplicate) */}
      <CatalogStudioModal
        catalog={studioCatalog}
        business={business}
        salesPoints={salesPoints}
        articles={articles}
        onClose={() => setStudioCatalog(null)}
        onUpdated={handleStudioUpdated}
        onDuplicated={(created) => void handleStudioDuplicated(created)}
        onEdit={openEditFromStudio}
        onRequestDelete={setPendingDelete}
      />

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {pendingDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPendingDelete(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border shadow-2xl p-6 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <TextBigYambi bold text={t('delete')} />
              <YambiText
                size="normal"
                color="gray"
                text={t('catalog_delete_confirm')}
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPendingDelete(null)}
                >
                  {t('cancel')}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleConfirmDelete()}
                >
                  {t('confirm_action')}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CatalogsPage;
