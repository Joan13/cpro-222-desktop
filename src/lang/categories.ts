import type { TFunction } from 'i18next';

export interface LocalizedSubcategory {
  id: string;
  name: string;
}

export interface LocalizedCategory {
  id: string;
  name: string;
  subcategories: LocalizedSubcategory[];
}

interface RawCategoryEntry {
  id?: string;
  name?: string;
  subcategories?: Record<string, string>;
}

/**
 * Translates an article category key (e.g. "clothing_shoes", "medical", "food_agro")
 * using the `items_categories` dictionary present in all 23 locale files.
 * Falls back to the raw value if the article uses a custom/unmapped category string.
 */
export const translateItemCategory = (
  t: TFunction,
  rawCategory?: string | null
): string => {
  const key = (rawCategory || '').trim();
  if (!key) return '';
  const translated = t(`items_categories.${key}.name`, { defaultValue: '' });
  return translated || key;
};

/**
 * Translates an article subcategory key within a category using `items_categories`.
 */
export const translateItemSubcategory = (
  t: TFunction,
  rawCategory?: string | null,
  rawSubcategory?: string | null
): string => {
  const subKey = (rawSubcategory || '').trim();
  if (!subKey) return '';
  const catKey = (rawCategory || '').trim();
  if (catKey) {
    const translated = t(`items_categories.${catKey}.subcategories.${subKey}`, {
      defaultValue: '',
    });
    if (translated) return translated;
  }
  return subKey;
};

/**
 * Returns all localized article categories and their subcategories for dropdown pickers.
 */
export const getLocalizedItemCategories = (t: TFunction): LocalizedCategory[] => {
  const raw = t('items_categories', { returnObjects: true }) as unknown;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];

  const entries = raw as Record<string, RawCategoryEntry>;
  return Object.entries(entries)
    .map(([key, val]) => {
      const id = val?.id || key;
      const name = val?.name || key;
      const subsObj = val?.subcategories || {};
      const subcategories: LocalizedSubcategory[] = Object.entries(subsObj).map(
        ([subId, subName]) => ({
          id: subId,
          name: typeof subName === 'string' ? subName : subId,
        })
      );
      return { id, name, subcategories };
    })
    .filter((c) => Boolean(c.id));
};
