import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Check, Plus, RefreshCw, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import CatalogRowItem from '../../components/lists/CatalogRowItem';
import { Button } from '../../components/ui/button';
import { YambiBadge, YambiCard } from '../../components/ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../../components/ui/YambiText';
import { renderCurrency, resolveItemImageUrl } from '../../config/Constants';
import { getBusinessesFromSqlite } from '../../db/repositories/businessRepo';
import {
  deleteCatalogLocal,
  getCatalogsFromSqlite,
  saveCatalogOfflineFirst,
  type TBusinessCatalog,
} from '../../db/repositories/catalogsRepo';
import {
  getPosArticlesFromSqlite,
  type PosArticleWithPrice,
} from '../../db/repositories/posRepo';
import { resolveLanguageCode } from '../../lang/languages';
import { printHtmlDocument } from '../../services/printService';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';

const escapeHtml = (val: string): string =>
  val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const CatalogsPage = () => {
  const { t } = useTranslation();
  const { activeBusinessId, langApp } = useAppSelector(selectPersistedApp);
  const lang = resolveLanguageCode(langApp || undefined);

  const [catalogs, setCatalogs] = useState<TBusinessCatalog[]>([]);
  const [articles, setArticles] = useState<PosArticleWithPrice[]>([]);
  const [businessName, setBusinessName] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TBusinessCatalog | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [articleSearch, setArticleSearch] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [pendingDelete, setPendingDelete] = useState<TBusinessCatalog | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, arts, bizList] = await Promise.all([
        getCatalogsFromSqlite(activeBusinessId),
        getPosArticlesFromSqlite(activeBusinessId),
        getBusinessesFromSqlite(),
      ]);
      setCatalogs(cats);
      setArticles(arts);
      const biz = bizList.find((b) => b._id === activeBusinessId);
      setBusinessName(biz?.business_name || '');
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredCatalogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalogs;
    return catalogs.filter(
      (c) =>
        c.catalog_name.toLowerCase().includes(q) ||
        c.catalog_description.toLowerCase().includes(q)
    );
  }, [catalogs, search]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setSelectedIds([]);
    setArticleSearch('');
    setModalOpen(true);
  };

  const openEditModal = useCallback((cat: TBusinessCatalog) => {
    setEditing(cat);
    setName(cat.catalog_name);
    setDescription(cat.catalog_description);
    setSelectedIds(cat.item_ids);
    setArticleSearch('');
    setModalOpen(true);
  }, []);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !name.trim()) return;
    setSaving(true);
    try {
      await saveCatalogOfflineFirst({
        _id: editing?._id,
        createdAt: editing?.createdAt,
        business_id: activeBusinessId,
        catalog_name: name,
        catalog_description: description,
        item_ids: selectedIds,
      });
      setModalOpen(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handlePrintCatalog = useCallback(
    (cat: TBusinessCatalog) => {
      const itemSet = new Set(cat.item_ids);
      const catArticles = articles.filter((a) => itemSet.has(a._id));

      const cardsHtml = catArticles
        .map((a) => {
          const img = resolveItemImageUrl(a.item_image);
          const cur = renderCurrency(a.currency);
          return `<div class="card">
            ${img ? `<img src="${escapeHtml(img)}" alt="" />` : '<div class="placeholder"></div>'}
            <div class="title">${escapeHtml(a.item_name)}</div>
            <div class="price">${a.selling_price.toLocaleString()} ${escapeHtml(cur)}</div>
          </div>`;
        })
        .join('');

      const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #111; }
    .header { text-align: center; margin-bottom: 18px; border-bottom: 2px solid #eee; padding-bottom: 12px; }
    .header h1 { margin: 0 0 4px; font-size: 22px; }
    .header p { margin: 0; font-size: 13px; color: #555; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
    .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px; break-inside: avoid; }
    .card img, .card .placeholder { width: 100%; height: 120px; object-fit: cover; border-radius: 8px; background: #f1f5f9; margin-bottom: 8px; }
    .card .title { font-size: 13px; font-weight: 600; margin-bottom: 4px; }
    .card .price { font-size: 14px; font-weight: 700; color: #0050b4; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(cat.catalog_name)}</h1>
    <p>${escapeHtml(businessName)}${cat.catalog_description ? ` — ${escapeHtml(cat.catalog_description)}` : ''}</p>
  </div>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;

      void printHtmlDocument(html);
    },
    [articles, businessName]
  );

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    await deleteCatalogLocal(pendingDelete._id);
    setPendingDelete(null);
    await loadAll();
  };

  const pickerArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter((a) => a.item_name.toLowerCase().includes(q));
  }, [articleSearch, articles]);

  return (
    <div className="flex flex-col gap-4">
      <YambiCard padding="sm" className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px]">
          <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--yambi-accent)' }} />
          <TextBigYambi bold text={t('catalogs')} />
          <YambiBadge tone="default">{catalogs.length}</YambiBadge>
          <div
            className="flex-1 max-w-xs flex items-center gap-2 px-3 py-2 rounded-xl border ml-2"
            style={{
              backgroundColor: 'var(--yambi-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--yambi-gray)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('search')}
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: 'var(--yambi-text)' }}
            />
          </div>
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

      {filteredCatalogs.length === 0 ? (
        <YambiCard padding="lg" className="py-14 flex flex-col items-center justify-center text-center gap-3">
          <BookOpen className="w-10 h-10 opacity-35" style={{ color: 'var(--yambi-gray)' }} />
          <TextBigYambi text={t('catalogs')} />
          <Button type="button" size="sm" onClick={openCreateModal} disabled={!activeBusinessId}>
            <Plus className="w-3.5 h-3.5" />
            <span>{t('add')}</span>
          </Button>
        </YambiCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCatalogs.map((cat) => (
            <CatalogRowItem
              key={cat._id}
              catalog={cat}
              lang={lang}
              onEdit={openEditModal}
              onPrint={handlePrintCatalog}
              onDelete={setPendingDelete}
            />
          ))}
        </div>
      )}

      {/* Create / Edit Catalog Modal */}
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
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleSave(e)}
              className="w-full max-w-xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div
                className="flex items-center justify-between px-6 py-4 border-b shrink-0"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <TextBigYambi bold text={editing ? t('edit') : t('catalogs')} />
                <Button type="button" variant="ghost" size="icon" onClick={() => setModalOpen(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="overflow-y-auto px-6 py-4 flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <TextSmallYambi text={`${t('title')} *`} />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('enter_title')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <TextSmallYambi text={t('description')} />
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('enter_description')}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <TextSmallYambi text={`${t('articles')} (${selectedIds.length})`} />
                    <input
                      type="text"
                      value={articleSearch}
                      onChange={(e) => setArticleSearch(e.target.value)}
                      placeholder={t('search')}
                      className="px-2.5 py-1 rounded-lg border text-xs outline-none w-44"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                        color: 'var(--yambi-text)',
                      }}
                    />
                  </div>
                  <div
                    className="max-h-56 overflow-y-auto rounded-xl border divide-y divide-[var(--yambi-border)]"
                    style={{ borderColor: 'var(--yambi-border)' }}
                  >
                    {pickerArticles.map((art) => {
                      const checked = selectedIds.includes(art._id);
                      return (
                        <button
                          key={art._id}
                          type="button"
                          onClick={() => toggleItem(art._id)}
                          className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[var(--yambi-like-border)]/50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: checked ? 'var(--yambi-accent)' : 'transparent',
                                borderColor: checked ? 'var(--yambi-accent)' : 'var(--yambi-border)',
                                color: '#fff',
                              }}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <YambiText size="small" weight="medium" text={art.item_name} numberLines={1} />
                          </div>
                          <YambiText
                            size="small"
                            className="font-mono shrink-0"
                            color="gray"
                            text={`${art.selling_price.toLocaleString()} ${renderCurrency(art.currency)}`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div
                className="flex justify-end gap-2 px-6 py-4 border-t shrink-0"
                style={{ borderColor: 'var(--yambi-border)' }}
              >
                <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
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

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {pendingDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPendingDelete(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border shadow-2xl p-5 flex flex-col gap-4"
              style={{
                backgroundColor: 'var(--yambi-modal-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <TextBigYambi bold text={t('delete')} />
              <YambiText size="normal" color="gray" text={pendingDelete.catalog_name} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setPendingDelete(null)}>
                  {t('cancel')}
                </Button>
                <Button type="button" variant="destructive" size="sm" onClick={() => void handleConfirmDelete()}>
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
