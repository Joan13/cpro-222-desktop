import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  LayoutGrid,
  MapPin,
  Package,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  saveCatalogOfflineFirst,
  type TBusinessCatalog,
} from '../../../db/repositories/catalogsRepo';
import type { PosArticleWithPrice } from '../../../db/repositories/posRepo';
import {
  CATALOG_COLOR_THEMES,
  CATALOG_STYLES,
  formatCatalogPrice,
  getCatalogColorThemeById,
  getCatalogStyleById,
  resolveCatalogArticle,
  type TCatalogStyleId,
} from '../../../pages/business/catalog/catalogTemplates';
import type { TSellsPoint } from '../../../types/types';
import { Button } from '../../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../ui/dropdown-menu';
import { Switch } from '../../ui/switch';
import { YambiBadge } from '../../ui/YambiCard';
import { TextBigYambi, TextSmallYambi, YambiText } from '../../ui/YambiText';
import { getCatalogStyleIcon } from './CatalogStyleIcon';

interface CatalogEditorModalProps {
  open: boolean;
  businessId: string;
  businessName: string;
  businessSlogan?: string;
  salesPoints: TSellsPoint[];
  articles: PosArticleWithPrice[];
  operatorPhone: string;
  editingCatalog?: TBusinessCatalog | null;
  onClose: () => void;
  onSaved: (saved: TBusinessCatalog) => void;
}

export const CatalogEditorModal = ({
  open,
  businessId,
  businessName,
  businessSlogan,
  salesPoints,
  articles,
  operatorPhone,
  editingCatalog,
  onClose,
  onSaved,
}: CatalogEditorModalProps) => {
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [salesPointId, setSalesPointId] = useState('');
  const [styleId, setStyleId] = useState<TCatalogStyleId>('modern_bento');
  const [colorThemeId, setColorThemeId] = useState('yambi_blue');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  const [showPrices, setShowPrices] = useState(true);
  const [showDiscounts, setShowDiscounts] = useState(true);
  const [showDescriptions, setShowDescriptions] = useState(true);
  const [showVariants, setShowVariants] = useState(true);
  const [showPosInfo, setShowPosInfo] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);

  const [itemSearch, setItemSearch] = useState('');
  const [onlyDiscounted, setOnlyDiscounted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const resolvedArticles = useMemo(
    () => articles.map(resolveCatalogArticle),
    [articles]
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setItemSearch('');
    setOnlyDiscounted(false);

    if (editingCatalog) {
      setTitle(editingCatalog.title);
      setSubtitle(editingCatalog.subtitle);
      setSalesPointId(editingCatalog.sales_point_id);
      setStyleId(editingCatalog.style_id);
      setColorThemeId(editingCatalog.color_theme_id);
      setSelectedItemIds(editingCatalog.item_ids);
      setShowPrices(editingCatalog.show_prices);
      setShowDiscounts(editingCatalog.show_discounts);
      setShowDescriptions(editingCatalog.show_descriptions);
      setShowVariants(editingCatalog.show_variants);
      setShowPosInfo(editingCatalog.show_pos_info);
      setShowQrCode(editingCatalog.show_qr_code);
    } else {
      setTitle(businessName ? `Catalogue ${businessName}` : 'Catalogue Officiel');
      setSubtitle(businessSlogan || '');
      setSalesPointId('');
      setStyleId('modern_bento');
      setColorThemeId('yambi_blue');
      setSelectedItemIds(articles.slice(0, 6).map((a) => a._id));
      setShowPrices(true);
      setShowDiscounts(true);
      setShowDescriptions(true);
      setShowVariants(true);
      setShowPosInfo(true);
      setShowQrCode(true);
    }
  }, [open, editingCatalog, businessName, businessSlogan, articles]);

  const pickerList = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return resolvedArticles.filter((r) => {
      if (onlyDiscounted && !r.hasDiscount) return false;
      if (!q) return true;
      return (
        r.article.item_name.toLowerCase().includes(q) ||
        r.article.item_category.toLowerCase().includes(q)
      );
    });
  }, [resolvedArticles, itemSearch, onlyDiscounted]);

  const toggleItem = (id: string) => {
    setSelectedItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    if (errorMsg) setErrorMsg('');
  };

  const handleSelectAll = () => {
    setSelectedItemIds(pickerList.map((r) => r.article._id));
    if (errorMsg) setErrorMsg('');
  };

  const handleDeselectAll = () => {
    setSelectedItemIds([]);
  };

  const activeStyle = getCatalogStyleById(styleId);
  const activeTheme = getCatalogColorThemeById(colorThemeId);
  const ActiveStyleIcon = getCatalogStyleIcon(activeStyle.icon);

  const selectedPosName = salesPointId
    ? salesPoints.find((sp) => sp._id === salesPointId)?.sells_point_name ||
      t('sales_point')
    : t('catalog_all_pos');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg(t('catalog_error_title'));
      return;
    }
    if (selectedItemIds.length === 0) {
      setErrorMsg(t('catalog_error_items'));
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const saved = await saveCatalogOfflineFirst({
        _id: editingCatalog?._id,
        createdAt: editingCatalog?.createdAt,
        business_id: businessId,
        sales_point_id: salesPointId,
        title: title.trim(),
        subtitle: subtitle.trim(),
        style_id: styleId,
        color_theme_id: colorThemeId,
        item_ids: selectedItemIds,
        show_prices: showPrices,
        show_discounts: showDiscounts,
        show_descriptions: showDescriptions,
        show_variants: showVariants,
        show_pos_info: showPosInfo,
        show_qr_code: showQrCode,
        created_by: editingCatalog?.created_by || operatorPhone,
      });
      onSaved(saved);
    } catch (err) {
      console.error('[CatalogEditorModal] save failed:', err);
      setErrorMsg(
        editingCatalog ? t('catalog_error_save') : t('catalog_error_create')
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-4xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-6 py-4 border-b shrink-0"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <BookOpen
                  className="w-5 h-5"
                  style={{ color: 'var(--yambi-accent)' }}
                />
                <TextBigYambi
                  bold
                  text={
                    editingCatalog
                      ? t('catalog_edit_title')
                      : t('catalog_info')
                  }
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={saving}
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Body: 2-Column Desktop Studio Form */}
            <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-5">
              {errorMsg && (
                <div
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs"
                  style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    borderColor: 'var(--yambi-error)',
                    color: 'var(--yambi-error)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left Column: Info + Styles + Colors + Display Toggles */}
                <div className="flex flex-col gap-4">
                  {/* Section 1: Info & POS */}
                  <div
                    className="rounded-2xl border p-4 flex flex-col gap-3"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen
                        className="w-4 h-4"
                        style={{ color: 'var(--yambi-accent)' }}
                      />
                      <YambiText
                        size="normal"
                        bold
                        text={t('catalog_info')}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <TextSmallYambi text={t('catalog_title_label')} />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={title}
                        onChange={(e) => {
                          setTitle(e.target.value);
                          if (errorMsg) setErrorMsg('');
                        }}
                        placeholder={t('catalog_title_placeholder')}
                        className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold outline-none"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                          color: 'var(--yambi-text)',
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-1">
                      <TextSmallYambi text={t('catalog_subtitle_label')} />
                      <input
                        type="text"
                        maxLength={140}
                        value={subtitle}
                        onChange={(e) => setSubtitle(e.target.value)}
                        placeholder={t('catalog_subtitle_placeholder')}
                        className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--yambi-bg)',
                          borderColor: 'var(--yambi-border)',
                          color: 'var(--yambi-text)',
                        }}
                      />
                    </div>

                    {salesPoints.length > 0 && (
                      <div className="flex flex-col gap-1">
                        <TextSmallYambi text={t('sales_point')} />
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              className="w-full justify-between h-10 rounded-xl"
                            >
                              <span className="flex items-center gap-2 truncate">
                                <MapPin
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                                <span className="truncate">{selectedPosName}</span>
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-72 max-h-60 overflow-y-auto"
                          >
                            <DropdownMenuItem
                              onSelect={() => setSalesPointId('')}
                              className="flex items-center justify-between"
                            >
                              <span>{t('catalog_all_pos')}</span>
                              {!salesPointId && (
                                <Check
                                  className="w-4 h-4"
                                  style={{ color: 'var(--yambi-accent)' }}
                                />
                              )}
                            </DropdownMenuItem>
                            {salesPoints.map((sp) => (
                              <DropdownMenuItem
                                key={sp._id}
                                onSelect={() => setSalesPointId(sp._id)}
                                className="flex items-center justify-between"
                              >
                                <span className="truncate">
                                  {sp.sells_point_name}
                                </span>
                                {salesPointId === sp._id && (
                                  <Check
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: 'var(--yambi-accent)' }}
                                  />
                                )}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>

                  {/* Section 2: 15 Styles & 8 Color Palettes */}
                  <div
                    className="rounded-2xl border p-4 flex flex-col gap-3"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <LayoutGrid
                          className="w-4 h-4"
                          style={{ color: '#8B5CF6' }}
                        />
                        <YambiText
                          size="normal"
                          bold
                          text={t('catalog_styles_title')}
                        />
                      </div>
                      <YambiBadge tone="primary">
                        {activeStyle.number}/15
                      </YambiBadge>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="w-full flex items-center gap-3 p-3 rounded-xl border text-left cursor-pointer transition-opacity hover:opacity-90"
                          style={{
                            backgroundColor: `${activeTheme.primary}14`,
                            borderColor: activeTheme.primary,
                          }}
                        >
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: activeTheme.primary,
                              color: activeTheme.badgeText,
                            }}
                          >
                            <ActiveStyleIcon className="w-5 h-5" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div
                              className="text-sm font-bold truncate"
                              style={{ color: activeTheme.primary }}
                            >
                              #{activeStyle.number} · {activeStyle.name}
                            </div>
                            <div
                              className="text-xs truncate"
                              style={{ color: 'var(--yambi-gray)' }}
                            >
                              {activeStyle.subtitle}
                            </div>
                          </div>
                          <ChevronDown
                            className="w-4 h-4 shrink-0"
                            style={{ color: activeTheme.primary }}
                          />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="start"
                        className="w-[380px] max-h-80 overflow-y-auto"
                      >
                        {CATALOG_STYLES.map((st) => {
                          const Icon = getCatalogStyleIcon(st.icon);
                          const isSelected = st.id === styleId;
                          return (
                            <DropdownMenuItem
                              key={st.id}
                              onSelect={() => setStyleId(st.id)}
                              className="flex items-center gap-3 py-2"
                            >
                              <span
                                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: isSelected
                                    ? activeTheme.primary
                                    : `${activeTheme.primary}16`,
                                  color: isSelected
                                    ? activeTheme.badgeText
                                    : activeTheme.primary,
                                }}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-bold truncate">
                                  #{st.number} · {st.name}
                                </div>
                                <div
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--yambi-gray)' }}
                                >
                                  {st.subtitle}
                                </div>
                              </div>
                              {isSelected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: activeTheme.primary }}
                                />
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {/* 8 Color Themes */}
                    <div className="flex flex-col gap-2 pt-1">
                      <TextSmallYambi text={t('catalog_color_theme')} />
                      <div className="grid grid-cols-2 gap-2">
                        {CATALOG_COLOR_THEMES.map((ct) => {
                          const active = ct.id === colorThemeId;
                          return (
                            <button
                              key={ct.id}
                              type="button"
                              onClick={() => setColorThemeId(ct.id)}
                              className="flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left cursor-pointer transition-all"
                              style={{
                                backgroundColor: active
                                  ? `${ct.primary}1C`
                                  : 'var(--yambi-bg)',
                                borderColor: active
                                  ? ct.primary
                                  : 'var(--yambi-border)',
                              }}
                            >
                              <span
                                className="w-4 h-4 rounded-full shrink-0 border border-black/15"
                                style={{ backgroundColor: ct.primary }}
                              />
                              <span
                                className="text-xs font-semibold truncate"
                                style={{
                                  color: active
                                    ? ct.primary
                                    : 'var(--yambi-text)',
                                }}
                              >
                                {ct.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Display Options */}
                  <div
                    className="rounded-2xl border p-4 flex flex-col gap-2"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <SlidersHorizontal
                        className="w-4 h-4"
                        style={{ color: '#10B981' }}
                      />
                      <YambiText
                        size="normal"
                        bold
                        text={t('catalog_displayed_info')}
                      />
                    </div>
                    {[
                      {
                        label: t('catalog_show_prices'),
                        value: showPrices,
                        set: setShowPrices,
                      },
                      {
                        label: t('catalog_show_discounts'),
                        value: showDiscounts,
                        set: setShowDiscounts,
                      },
                      {
                        label: t('catalog_show_descriptions'),
                        value: showDescriptions,
                        set: setShowDescriptions,
                      },
                      {
                        label: t('catalog_show_variants'),
                        value: showVariants,
                        set: setShowVariants,
                      },
                      {
                        label: t('catalog_show_pos_info'),
                        value: showPosInfo,
                        set: setShowPosInfo,
                      },
                      {
                        label: t('catalog_show_qr_code'),
                        value: showQrCode,
                        set: setShowQrCode,
                      },
                    ].map((opt, idx) => (
                      <div
                        key={opt.label}
                        className={`flex items-center justify-between py-2 ${
                          idx > 0 ? 'border-t border-[var(--yambi-border)]' : ''
                        }`}
                      >
                        <YambiText size="small" text={opt.label} />
                        <Switch checked={opt.value} onCheckedChange={opt.set} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Column: Rich Article Selector */}
                <div
                  className="rounded-2xl border p-4 flex flex-col gap-3 min-h-[420px]"
                  style={{
                    backgroundColor: 'var(--yambi-card)',
                    borderColor: 'var(--yambi-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Package
                        className="w-4 h-4"
                        style={{ color: '#F59E0B' }}
                      />
                      <YambiText
                        size="normal"
                        bold
                        text={t('catalog_items_title')}
                      />
                    </div>
                    <YambiBadge tone="primary">
                      {selectedItemIds.length} {t('catalog_selected_count')}
                    </YambiBadge>
                  </div>

                  {/* Search & Promo filter */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <div
                      className="flex-1 min-w-[160px] flex items-center gap-2 px-3 py-2 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--yambi-bg)',
                        borderColor: 'var(--yambi-border)',
                      }}
                    >
                      <Search
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--yambi-gray)' }}
                      />
                      <input
                        type="text"
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                        placeholder={t('catalog_search_item')}
                        className="w-full bg-transparent text-xs outline-none"
                        style={{ color: 'var(--yambi-text)' }}
                      />
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={onlyDiscounted ? 'default' : 'outline'}
                      onClick={() => setOnlyDiscounted((v) => !v)}
                    >
                      {t('catalog_only_discounted')}
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--yambi-accent)' }}
                    >
                      {t('catalog_select_all')} ({pickerList.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleDeselectAll}
                      className="font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--yambi-gray)' }}
                    >
                      {t('catalog_deselect_all')}
                    </button>
                  </div>

                  <div
                    className="flex-1 overflow-y-auto rounded-xl border divide-y divide-[var(--yambi-border)] max-h-[460px]"
                    style={{
                      borderColor: 'var(--yambi-border)',
                      backgroundColor: 'var(--yambi-bg)',
                    }}
                  >
                    {pickerList.length === 0 ? (
                      <div className="py-12 text-center">
                        <TextSmallYambi text={t('catalog_no_item_found')} />
                      </div>
                    ) : (
                      pickerList.map((r) => {
                        const checked = selectedItemIds.includes(r.article._id);
                        return (
                          <button
                            key={r.article._id}
                            type="button"
                            onClick={() => toggleItem(r.article._id)}
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--yambi-like-border)]/60 cursor-pointer"
                            style={{
                              backgroundColor: checked
                                ? `${activeTheme.primary}10`
                                : 'transparent',
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: checked
                                    ? activeTheme.primary
                                    : 'transparent',
                                  borderColor: checked
                                    ? activeTheme.primary
                                    : 'var(--yambi-border)',
                                  color: activeTheme.badgeText,
                                }}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <div
                                className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border flex items-center justify-center"
                                style={{
                                  borderColor: 'var(--yambi-border)',
                                  backgroundColor: 'var(--yambi-card)',
                                }}
                              >
                                {r.imageUrl ? (
                                  <img
                                    src={r.imageUrl}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package
                                    className="w-4 h-4"
                                    style={{ color: 'var(--yambi-gray)' }}
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex flex-col">
                                <YambiText
                                  size="small"
                                  weight="semibold"
                                  text={r.article.item_name}
                                  numberLines={1}
                                />
                                <div className="flex items-center gap-1.5">
                                  <TextSmallYambi
                                    className="font-mono"
                                    text={`${formatCatalogPrice(r.finalPrice)} ${r.currencySymbol}`}
                                  />
                                  {r.hasDiscount && (
                                    <YambiBadge tone="error">
                                      -{r.discountPercent}%
                                    </YambiBadge>
                                  )}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div
              className="flex items-center justify-end gap-2 px-6 py-4 border-t shrink-0"
              style={{ borderColor: 'var(--yambi-border)' }}
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={onClose}
              >
                {t('cancel')}
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                <Check className="w-3.5 h-3.5" />
                <span>
                  {editingCatalog
                    ? t('save_changes')
                    : t('catalog_create_preview')}
                </span>
              </Button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CatalogEditorModal;
