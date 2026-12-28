import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Check,
  ChevronDown,
  Coins,
  ImagePlus,
  Lock,
  Package,
  Palette,
  Percent,
  Ruler,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getCurrencyCodeFromLabel,
  GLOBAL_CURRENCIES,
  renderCurrency,
  resolveItemImageUrls,
} from '../../config/Constants';
import {
  hasArticleSales,
  saveArticleWithPriceOfflineFirst,
} from '../../db/repositories/businessManagementRepo';
import type { PosArticleWithPrice } from '../../db/repositories/posRepo';
import {
  getLocalizedItemCategories,
  translateItemCategory,
  translateItemSubcategory,
} from '../../lang/categories';
import { uploadArticleImages } from '../../services/mediaUploadService';
import { useAppSelector } from '../../store/app/hooks';
import { selectPersistedApp } from '../../store/reducers/persistedAppSlice';
import { selectUser } from '../../store/reducers/userSlice';
import { getBusinessPlanLimits } from '../../utils/subscriptionRules';
import { Button } from '../ui/button';
import { DatePicker } from '../ui/DatePicker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Switch } from '../ui/switch';
import { TextBigYambi, TextSmallYambi, YambiText } from '../ui/YambiText';

const COLORS_LIST = [
  '#F08080', '#CD5C5C', '#DC143C', '#8B0000', '#FF0000',
  '#E0F7FA', '#87CEEB', '#4682B4', '#1E88E5', '#0D47A1', '#0000FF',
  '#90EE90', '#32CD32', '#2E7D32', '#004D40', '#556B2F', '#008000',
  '#FFF59D', '#FFD700', '#DAA520', '#B8860B',
  '#FFA07A', '#FF7F50', '#D2B48C', '#8B4513',
  '#FFB6C1', '#E1BEE7', '#9370DB', '#4A148C',
  '#FFFFFF', '#E0E0E0', '#757575', '#212121', '#808080', '#000000',
];

const GENERAL_SIZES = [
  'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL',
  '28', '30', '32', '34', '36', '38', '40', '42', '43', '44', '45', '46',
  'One Size',
];

const isLightHex = (hex: string): boolean => {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 160;
};

const parseStringArray = (raw: unknown): string[] => {
  if (raw === null || raw === undefined) return [];
  if (Array.isArray(raw)) {
    const out: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string') {
        const t = item.trim();
        if (!t) continue;
        if (t.startsWith('[') && t.endsWith(']')) {
          out.push(...parseStringArray(t));
        } else {
          out.push(t);
        }
      }
    }
    return out;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '[]') return [];
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parseStringArray(parsed);
      if (typeof parsed === 'string') return parseStringArray(parsed);
    } catch {
      if (trimmed.includes(',')) {
        return trimmed
          .split(',')
          .map((s) => s.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
      return [trimmed.replace(/^["']|["']$/g, '')].filter(Boolean);
    }
  }
  return [];
};

const parseRawImagesArray = (raw?: string | null): string[] => {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '[]') return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
      }
    } catch {
      return [];
    }
  }
  return [trimmed];
};

interface EditArticleModalProps {
  open: boolean;
  article: PosArticleWithPrice | null;
  onClose: () => void;
  onSaved: () => void;
}

export const EditArticleModal = ({
  open,
  article,
  onClose,
  onSaved,
}: EditArticleModalProps) => {
  const { t } = useTranslation();
  const user = useAppSelector(selectUser);
  const { activeBusinessId, activeSalesPointId, business_subscriptions } =
    useAppSelector(selectPersistedApp);
  const planInfo = useMemo(
    () => getBusinessPlanLimits(activeBusinessId, business_subscriptions || []),
    [activeBusinessId, business_subscriptions]
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [hasItemSales, setHasItemSales] = useState(false);

  // General
  const [itemName, setItemName] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [itemCategory, setItemCategory] = useState('');
  const [itemSubcategory, setItemSubcategory] = useState('');
  const [supplier, setSupplier] = useState('');

  // Pricing & Currency (all 50 currencies)
  const [currencyCode, setCurrencyCode] = useState<number>(2);
  const [wholesaleAndRetail, setWholesaleAndRetail] = useState(true);
  const [wholesaleContentNumber, setWholesaleContentNumber] = useState('1');
  const [sellingPrice, setSellingPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [costPrice, setCostPrice] = useState('');

  // Stock & Quantity mode (wholesale packs vs retail units, matching mobile NewBusinessItem.tsx)
  const [quantityMode, setQuantityMode] = useState<'wholesale' | 'retail'>('wholesale');
  const [storeStock, setStoreStock] = useState('0');
  const [warehouseStock, setWarehouseStock] = useState('0');
  const [lowStockAlert, setLowStockAlert] = useState('5');

  // Discount
  const [discountPct, setDiscountPct] = useState('0');
  const [discountStartDate, setDiscountStartDate] = useState('');
  const [discountEndDate, setDiscountEndDate] = useState('');

  // Dates & Marketplace visibility
  const [manufactureDate, setManufactureDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [marketplaceVisible, setMarketplaceVisible] = useState(false);

  // Variants
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);

  const localizedCategories = useMemo(() => getLocalizedItemCategories(t), [t]);
  const activeCategoryObj = useMemo(() => {
    const target = itemCategory.trim().toLowerCase();
    if (!target) return null;
    return (
      localizedCategories.find(
        (c) =>
          c.id.toLowerCase() === target || c.name.toLowerCase() === target
      ) || null
    );
  }, [itemCategory, localizedCategories]);

  useEffect(() => {
    if (!open) {
      setExistingImages([]);
      setPendingFiles([]);
      setPendingPreviews([]);
      setHasItemSales(false);
      return;
    }

    setPendingFiles([]);
    setPendingPreviews([]);

    if (!article) {
      setExistingImages([]);
      setHasItemSales(false);
      setItemName('');
      setItemDescription('');
      setItemCategory('');
      setItemSubcategory('');
      setSupplier('');
      setCurrencyCode(2);
      setWholesaleAndRetail(true);
      setWholesaleContentNumber('1');
      setQuantityMode('wholesale');
      setSellingPrice('');
      setWholesalePrice('');
      setCostPrice('');
      setStoreStock('0');
      setWarehouseStock('0');
      setLowStockAlert('5');
      setDiscountPct('0');
      setDiscountStartDate('');
      setDiscountEndDate('');
      setManufactureDate('');
      setExpiryDate('');
      setMarketplaceVisible(false);
      setSelectedColors([]);
      setSelectedSizes([]);
      return;
    }

    let rawObj: Record<string, unknown> = {};
    let variantsObj: Record<string, unknown> = {};
    try {
      rawObj = JSON.parse(article.raw_json || '{}') || {};
    } catch {
      rawObj = {};
    }
    try {
      variantsObj = JSON.parse(article.variants_json || '{}') || {};
    } catch {
      variantsObj = {};
    }

    setExistingImages(parseRawImagesArray(article.item_image));
    setHasItemSales(false);
    let cancelled = false;
    void hasArticleSales(article._id).then((sold) => {
      if (!cancelled) setHasItemSales(sold);
    });

    setItemName(article.item_name || '');
    setItemDescription(article.item_description || String(rawObj.description_item || ''));
    setItemCategory(article.item_category || '');
    setItemSubcategory(String(variantsObj.subcategory || rawObj.subcategory || ''));
    setSupplier(String(variantsObj.supplier || rawObj.supplier || ''));
    setCurrencyCode(getCurrencyCodeFromLabel(article.currency));
    const isWholesaleAndRetail = Number(rawObj.item_type ?? 1) !== 0;
    const contentNum = Math.max(
      1,
      Number(variantsObj.wholesale_content_number || rawObj.wholesale_content_number || 1)
    );
    setWholesaleAndRetail(isWholesaleAndRetail);
    setWholesaleContentNumber(String(contentNum));
    setSellingPrice(String(article.selling_price || 0));
    setWholesalePrice(String(article.wholesale_price || 0));
    setCostPrice(String(article.cost_price || 0));
    setQuantityMode(isWholesaleAndRetail ? 'wholesale' : 'retail');
    const rawStoreStock = Number(article.items_number_stock || 0);
    const rawWarehouseStock = Number(article.items_number_warehouse || 0);
    setStoreStock(
      String(
        isWholesaleAndRetail
          ? Number((rawStoreStock / contentNum).toFixed(4))
          : rawStoreStock
      )
    );
    setWarehouseStock(
      String(
        isWholesaleAndRetail
          ? Number((rawWarehouseStock / contentNum).toFixed(4))
          : rawWarehouseStock
      )
    );
    setLowStockAlert(String(article.alert_low_stock || 5));
    setDiscountPct(String(article.discount_percentage || 0));
    setDiscountStartDate((article.discount_start_date || '').slice(0, 10));
    setDiscountEndDate((article.discount_end_date || '').slice(0, 10));
    setManufactureDate(
      String(variantsObj.manufacture_date || rawObj.manufacture_date || '').slice(0, 10)
    );
    setExpiryDate((article.expiry_date || '').slice(0, 10));
    setMarketplaceVisible(
      Number(variantsObj.marketplace_visibility ?? rawObj.marketplace_visibility ?? 0) === 1
    );
    const parsedColorsFromVariants = parseStringArray(variantsObj.colors);
    const parsedColorsFromRaw = parseStringArray(rawObj.colors);
    const resolvedColors =
      parsedColorsFromVariants.length > 0
        ? parsedColorsFromVariants
        : parsedColorsFromRaw;
    setSelectedColors(
      Array.from(new Set(resolvedColors.map((c) => c.trim().toUpperCase())))
    );

    const parsedSizesFromVariants = parseStringArray(variantsObj.sizes);
    const parsedSizesFromRaw = parseStringArray(rawObj.sizes);
    setSelectedSizes(
      parsedSizesFromVariants.length > 0
        ? parsedSizesFromVariants
        : parsedSizesFromRaw
    );

    return () => {
      cancelled = true;
    };
  }, [article, open]);

  const toggleColor = (hex: string) => {
    const norm = hex.trim().toUpperCase();
    setSelectedColors((prev) =>
      prev.some((c) => c.toUpperCase() === norm)
        ? prev.filter((c) => c.toUpperCase() !== norm)
        : [...prev, norm]
    );
  };

  const toggleSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const serializedExistingImages = useMemo(
    () => (existingImages.length > 0 ? JSON.stringify(existingImages) : ''),
    [existingImages]
  );

  const existingImageUrls = useMemo(
    () => resolveItemImageUrls(serializedExistingImages),
    [serializedExistingImages]
  );

  const removeExistingPhoto = (idx: number) => {
    setExistingImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const canPublishToMarketplace = useMemo(() => {
    const hasImage = existingImageUrls.length + pendingFiles.length > 0;
    const hasName = itemName.trim().length > 0;
    const hasSellingPrice =
      (parseFloat(sellingPrice) || 0) > 0 ||
      (wholesaleAndRetail && (parseFloat(wholesalePrice) || 0) > 0);
    const hasItemsInStore = (parseFloat(storeStock) || 0) > 0;
    const hasCategories =
      itemCategory.trim() !== '' && itemSubcategory.trim() !== '';
    return (
      planInfo.plan.imagesAllowed &&
      hasImage &&
      hasName &&
      hasSellingPrice &&
      hasItemsInStore &&
      hasCategories
    );
  }, [
    planInfo.plan.imagesAllowed,
    existingImageUrls.length,
    pendingFiles.length,
    itemName,
    sellingPrice,
    wholesaleAndRetail,
    wholesalePrice,
    storeStock,
    itemCategory,
    itemSubcategory,
  ]);

  const handleSelectPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !planInfo.plan.imagesAllowed) return;
    const remainingSlots = Math.max(
      0,
      planInfo.plan.maxImagesPerArticle -
        existingImageUrls.length -
        pendingFiles.length
    );
    const accepted = files.slice(0, remainingSlots);
    if (accepted.length === 0) return;
    setPendingFiles((prev) => [...prev, ...accepted]);
    setPendingPreviews((prev) => [
      ...prev,
      ...accepted.map((f) => URL.createObjectURL(f)),
    ]);
  };

  const removePendingPhoto = (idx: number) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
    setPendingPreviews((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim() || !activeBusinessId) return;
    setSaving(true);
    try {
      const contentNum = wholesaleAndRetail
        ? Math.max(1, parseInt(wholesaleContentNumber, 10) || 1)
        : 1;
      const qtyMultiplier =
        wholesaleAndRetail && quantityMode === 'wholesale' ? contentNum : 1;
      const computedStoreStock = hasItemSales && article
        ? Number(article.items_number_stock || 0)
        : (parseFloat(storeStock) || 0) * qtyMultiplier;
      const computedWarehouseStock = hasItemSales && article
        ? Number(article.items_number_warehouse || 0)
        : (parseFloat(warehouseStock) || 0) * qtyMultiplier;

      const savedItemId = await saveArticleWithPriceOfflineFirst({
        _id: article?._id,
        business_id: activeBusinessId,
        sales_point_id: activeSalesPointId,
        operatorPhone: user.phone_number,
        item_name: itemName,
        item_description: itemDescription,
        item_category: itemCategory,
        item_subcategory: itemSubcategory,
        item_image: serializedExistingImages,
        supplier,
        wholesale_and_retail: wholesaleAndRetail,
        wholesale_content_number: contentNum,
        selling_price: parseFloat(sellingPrice) || 0,
        wholesale_price: parseFloat(wholesalePrice) || parseFloat(sellingPrice) || 0,
        cost_price: parseFloat(costPrice) || 0,
        currencyCode,
        items_number_stock: computedStoreStock,
        items_number_warehouse: computedWarehouseStock,
        alert_low_stock: parseFloat(lowStockAlert) || 5,
        discount_percentage: parseFloat(discountPct) || 0,
        discount_start_date: discountStartDate,
        discount_end_date: discountEndDate,
        manufacture_date: manufactureDate,
        expiry_date: expiryDate,
        marketplace_visibility: canPublishToMarketplace && marketplaceVisible ? 1 : 0,
        colors: selectedColors,
        sizes: selectedSizes,
      });

      if (pendingFiles.length > 0 && planInfo.plan.imagesAllowed) {
        await uploadArticleImages({
          itemId: savedItemId,
          existingImages: serializedExistingImages,
          files: pendingFiles,
        });
      }

      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputStyle = {
    backgroundColor: 'var(--yambi-card)',
    borderColor: 'var(--yambi-border)',
    color: 'var(--yambi-text)',
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSubmit(e)}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl p-6 flex flex-col gap-5"
            style={{
              backgroundColor: 'var(--yambi-modal-bg)',
              borderColor: 'var(--yambi-border)',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <TextBigYambi bold text={article ? t('edit') : t('add')} />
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

            {/* 0. Photos Section (strictly limited by subscription plan) */}
            <div
              className="rounded-2xl border p-3.5 flex flex-col gap-2.5"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <TextSmallYambi
                  uppercase
                  weight="semibold"
                  text={`${t('upload_photo')} (${existingImageUrls.length + pendingFiles.length}/${planInfo.plan.maxImagesPerArticle})`}
                />
                {planInfo.plan.imagesAllowed ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="hidden"
                      onChange={handleSelectPhotos}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={
                        existingImageUrls.length + pendingFiles.length >=
                        planInfo.plan.maxImagesPerArticle
                      }
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{t('upload_photo')}</span>
                    </Button>
                  </>
                ) : (
                  <span
                    className="inline-flex items-center gap-1 text-xs"
                    style={{ color: 'var(--yambi-error)' }}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t('no_images_allowed')}</span>
                  </span>
                )}
              </div>

              {(existingImageUrls.length > 0 || pendingPreviews.length > 0) && (
                <div className="flex items-center gap-2 flex-wrap">
                  {existingImageUrls.map((url, idx) => (
                    <div key={`existing-${idx}`} className="relative group">
                      <img
                        src={url}
                        alt=""
                        className="w-16 h-16 rounded-xl object-cover border"
                        style={{ borderColor: 'var(--yambi-border)' }}
                      />
                      <button
                        type="button"
                        onClick={() => removeExistingPhoto(idx)}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: 'var(--yambi-error)',
                          color: '#fff',
                        }}
                        title={t('delete')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {pendingPreviews.map((url, idx) => (
                    <div key={`pending-${idx}`} className="relative">
                      <img
                        src={url}
                        alt=""
                        className="w-16 h-16 rounded-xl object-cover border"
                        style={{ borderColor: 'var(--yambi-accent)' }}
                      />
                      <button
                        type="button"
                        onClick={() => removePendingPhoto(idx)}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center bg-red-600 text-white shadow cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 1. General Info Box */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center gap-2">
                <Tag
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--yambi-accent)' }}
                />
                <YambiText size="normal" bold text={t('item_name')} />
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
                  style={inputStyle}
                />
              </div>

              <div className="sm:col-span-2 flex flex-col gap-1">
                <TextSmallYambi uppercase weight="semibold" text={t('description')} />
                <textarea
                  rows={2}
                  value={itemDescription}
                  onChange={(e) => setItemDescription(e.target.value)}
                  placeholder={t('enter_description')}
                  className="w-full px-3.5 py-2 rounded-xl border text-sm outline-none resize-none"
                  style={inputStyle}
                />
              </div>

              <div className="flex flex-col gap-1">
                <TextSmallYambi uppercase weight="semibold" text={t('category')} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-between"
                    >
                      <span className="truncate">
                        {itemCategory
                          ? translateItemCategory(t, itemCategory)
                          : t('category')}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-64 max-h-72 overflow-y-auto"
                  >
                    {localizedCategories.map((cat) => {
                      const selected = cat.id === itemCategory;
                      return (
                        <DropdownMenuItem
                          key={cat.id}
                          onSelect={() => {
                            setItemCategory(cat.id);
                            if (
                              !cat.subcategories.some((s) => s.id === itemSubcategory)
                            ) {
                              setItemSubcategory('');
                            }
                          }}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-xs">{cat.name}</span>
                          {selected && (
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

              <div className="flex flex-col gap-1">
                <TextSmallYambi uppercase weight="semibold" text={t('subcategory')} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        !activeCategoryObj ||
                        activeCategoryObj.subcategories.length === 0
                      }
                      className="w-full justify-between"
                    >
                      <span className="truncate">
                        {itemSubcategory
                          ? translateItemSubcategory(
                              t,
                              activeCategoryObj?.id || itemCategory,
                              itemSubcategory
                            )
                          : t('subcategory')}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="start"
                    className="w-64 max-h-72 overflow-y-auto"
                  >
                    {(activeCategoryObj?.subcategories || []).map((sub) => {
                      const selected = sub.id === itemSubcategory;
                      return (
                        <DropdownMenuItem
                          key={sub.id}
                          onSelect={() => setItemSubcategory(sub.id)}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-xs">{sub.name}</span>
                          {selected && (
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
                  <DropdownMenuContent
                    align="start"
                    className="w-60 max-h-72 overflow-y-auto"
                  >
                    {GLOBAL_CURRENCIES.map((code) => {
                      const iso = renderCurrency(code);
                      const fullKey = `${iso.toLowerCase()}_full`;
                      const fullLabel = t(fullKey, { defaultValue: '' });
                      const selected = code === currencyCode;
                      return (
                        <DropdownMenuItem
                          key={code}
                          onSelect={() => setCurrencyCode(code)}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-xs">
                            <strong>{iso}</strong>
                            {fullLabel ? ` — ${fullLabel}` : ''}
                          </span>
                          {selected && (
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
              </div>
            </div>

            {/* 2. Pricing Box (matching NewBusinessItem.tsx / EditBusinessItem.tsx) */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Coins
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('price')} />
                </div>
                <div className="flex items-center gap-2.5">
                  <YambiText
                    size="small"
                    weight="semibold"
                    text={`${t('gros')} ${t('and')} ${t('detail')}`}
                  />
                  <Switch
                    checked={wholesaleAndRetail}
                    onCheckedChange={(checked) => {
                      setWholesaleAndRetail(checked);
                      if (!checked) {
                        setWholesaleContentNumber('1');
                        setQuantityMode('retail');
                      } else {
                        setQuantityMode('wholesale');
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={
                      wholesaleAndRetail
                        ? `${t('cost_price')} (${t('gros')})`
                        : t('cost_price')
                    }
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={inputStyle}
                  />
                </div>

                {wholesaleAndRetail ? (
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi
                      uppercase
                      weight="semibold"
                      text={`${t('selling_price')} (${t('gros')})`}
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={wholesalePrice}
                      onChange={(e) => setWholesalePrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                      style={inputStyle}
                    />
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <TextSmallYambi
                      uppercase
                      weight="semibold"
                      text={t('selling_price')}
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                      style={inputStyle}
                    />
                  </div>
                )}

                {wholesaleAndRetail && (
                  <>
                    <div className="flex flex-col gap-1">
                      <TextSmallYambi
                        uppercase
                        weight="semibold"
                        text={`${t('selling_price')} (${t('detail')})`}
                      />
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                        style={inputStyle}
                      />
                    </div>

                    {parseFloat(costPrice) > 0 &&
                      parseInt(wholesaleContentNumber, 10) > 0 && (
                        <div className="flex flex-col gap-1">
                          <TextSmallYambi
                            uppercase
                            weight="semibold"
                            text={`${t('cost_price')} (${t('detail')})`}
                          />
                          <input
                            type="text"
                            readOnly
                            value={(
                              parseFloat(costPrice) /
                              Math.max(1, parseInt(wholesaleContentNumber, 10))
                            ).toFixed(2)}
                            className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none opacity-75"
                            style={inputStyle}
                          />
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>

            {/* 3. Single Unified Quantity & Inventory Box (matching NewBusinessItem.tsx Card 6) */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Package
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('quantity')} />
                </div>

                {wholesaleAndRetail && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={
                        quantityMode === 'wholesale' ? 'default' : 'outline'
                      }
                      className="h-7 text-xs px-2.5"
                      onClick={() => setQuantityMode('wholesale')}
                    >
                      {t('wholesale_quantity')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={quantityMode === 'retail' ? 'default' : 'outline'}
                      className="h-7 text-xs px-2.5"
                      onClick={() => setQuantityMode('retail')}
                    >
                      {t('retail_quantity')}
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('wholesale_content_number')}
                    numberLines={1}
                  />
                  <input
                    type="number"
                    min="1"
                    disabled={!wholesaleAndRetail}
                    value={wholesaleContentNumber}
                    onChange={(e) => setWholesaleContentNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={`${t('items_number')} (${t('in_store')})`}
                    numberLines={1}
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={hasItemSales}
                    value={storeStock}
                    onChange={(e) => setStoreStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={`${t('items_number')} (${t('in_warehouse')})`}
                    numberLines={1}
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={hasItemSales}
                    value={warehouseStock}
                    onChange={(e) => setWarehouseStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('low_stock_index')}
                    numberLines={1}
                  />
                  <input
                    type="number"
                    min="0"
                    value={lowStockAlert}
                    onChange={(e) => setLowStockAlert(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>
              </div>

              {hasItemSales && (
                <TextSmallYambi
                  color="muted"
                  text={t('stock_quantities_locked_after_sales')}
                />
              )}
            </div>

            {/* 4. Discount Box */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center gap-2">
                <Percent
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--yambi-accent)' }}
                />
                <YambiText size="normal" bold text={t('discount')} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('discount_percentage')}
                    numberLines={1}
                  />
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('discount_start_date')}
                    numberLines={1}
                  />
                  <DatePicker
                    value={discountStartDate}
                    onChange={setDiscountStartDate}
                    placeholder={t('discount_start_date')}
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('discount_end_date')}
                    numberLines={1}
                  />
                  <DatePicker
                    value={discountEndDate}
                    onChange={setDiscountEndDate}
                    placeholder={t('discount_end_date')}
                  />
                </div>
              </div>
            </div>

            {/* 5. Manufacture & Expiry Dates Box */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center gap-2">
                <CalendarDays
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--yambi-accent)' }}
                />
                <YambiText
                  size="normal"
                  bold
                  text={`${t('manufacture_date')} & ${t('expiry_date')}`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('manufacture_date')}
                  />
                  <DatePicker
                    value={manufactureDate}
                    onChange={setManufactureDate}
                    placeholder={t('manufacture_date')}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <TextSmallYambi
                    uppercase
                    weight="semibold"
                    text={t('expiry_date')}
                  />
                  <DatePicker
                    value={expiryDate}
                    onChange={setExpiryDate}
                    placeholder={t('expiry_date')}
                  />
                </div>
              </div>
            </div>

            {/* 6. Colors Box */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Palette
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('colors')} />
                </div>
                {selectedColors.length > 0 && (
                  <span
                    className="text-xs font-mono px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      color: 'var(--yambi-text-muted)',
                    }}
                  >
                    {selectedColors.length}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {Array.from(
                  new Set([
                    ...COLORS_LIST.map((c) => c.toUpperCase()),
                    ...selectedColors.map((c) => c.toUpperCase()),
                  ])
                ).map((hex) => {
                  const active = selectedColors.some(
                    (c) => c.toUpperCase() === hex
                  );
                  const checkColor = isLightHex(hex) ? '#111827' : '#FFFFFF';
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => toggleColor(hex)}
                      title={hex}
                      aria-pressed={active}
                      className={`w-7 h-7 p-0 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                        active ? 'ring-2 ring-offset-1 scale-105' : ''
                      }`}
                      style={{
                        backgroundColor: hex,
                        borderColor: active
                          ? 'var(--yambi-btn-bg)'
                          : 'var(--yambi-border)',
                        color: checkColor,
                        // @ts-expect-error CSS custom ring color
                        '--tw-ring-color': 'var(--yambi-btn-bg)',
                      }}
                    >
                      {active ? (
                        <svg
                          viewBox="0 0 24 24"
                          width="16"
                          height="16"
                          fill="none"
                          stroke={checkColor}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={{ display: 'block', pointerEvents: 'none' }}
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 7. Sizes Box */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-3"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ruler
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText size="normal" bold text={t('sizes')} />
                </div>
                {selectedSizes.length > 0 && (
                  <span
                    className="text-xs font-mono px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'var(--yambi-card)',
                      color: 'var(--yambi-text-muted)',
                    }}
                  >
                    {selectedSizes.length}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {GENERAL_SIZES.map((sz) => {
                  const active = selectedSizes.includes(sz);
                  return (
                    <Button
                      key={sz}
                      type="button"
                      size="sm"
                      variant={active ? 'default' : 'outline'}
                      onClick={() => toggleSize(sz)}
                      className="h-7 px-2.5 text-xs"
                    >
                      {sz}
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* 8. Marketplace Box (at the end, enabled only when all requirements + photo + paid plan are met) */}
            <div
              className="rounded-2xl border p-4 flex flex-col gap-2.5"
              style={{
                backgroundColor: 'var(--yambi-bg)',
                borderColor: 'var(--yambi-border)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div
                  className={`flex items-center gap-2 ${
                    canPublishToMarketplace ? '' : 'opacity-50'
                  }`}
                >
                  <Store
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-accent)' }}
                  />
                  <YambiText
                    size="normal"
                    bold
                    text={t('publish_to_marketplace')}
                  />
                </div>
                <Switch
                  checked={canPublishToMarketplace && marketplaceVisible}
                  disabled={!canPublishToMarketplace}
                  onCheckedChange={(checked) => {
                    if (canPublishToMarketplace) {
                      setMarketplaceVisible(checked);
                    }
                  }}
                />
              </div>

              {!canPublishToMarketplace && (
                <TextSmallYambi
                  color="muted"
                  text={t('publish_to_marketplace_description')}
                />
              )}
            </div>

            {/* Footer */}
            <div
              className="flex justify-end gap-2 pt-3 border-t"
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
                {t('save')}
              </Button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default EditArticleModal;
