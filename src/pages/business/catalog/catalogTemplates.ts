import {
  renderCurrency,
  resolveItemImageUrl,
} from '../../../config/Constants';
import type { PosArticleWithPrice } from '../../../db/repositories/posRepo';

export type TCatalogStyleId =
  | 'modern_bento'
  | 'luxury_editorial'
  | 'hero_spotlight'
  | 'magazine_lookbook'
  | 'promo_flash'
  | 'pro_pricelist'
  | 'polaroid_studio'
  | 'social_gradient'
  | 'compact_showcase'
  | 'business_card_showcase'
  | 'split_zigzag'
  | 'full_bleed_overlay'
  | 'neo_brutalist'
  | 'minimal_swiss'
  | 'boutique_arch';

export interface TCatalogStyleOption {
  id: TCatalogStyleId;
  number: number;
  name: string;
  subtitle: string;
  icon:
    | 'grid'
    | 'award'
    | 'star'
    | 'book-open'
    | 'zap'
    | 'list'
    | 'camera'
    | 'smartphone'
    | 'layers'
    | 'briefcase'
    | 'repeat'
    | 'film'
    | 'square'
    | 'align-left'
    | 'feather';
}

export const CATALOG_STYLES: TCatalogStyleOption[] = [
  {
    id: 'modern_bento',
    number: 1,
    name: 'Bento Moderne',
    subtitle: 'Blocs asymétriques avec étiquette prix flottante',
    icon: 'grid',
  },
  {
    id: 'luxury_editorial',
    number: 2,
    name: 'Éditorial Luxe',
    subtitle: 'Double filet fin, angles droits et numérotation chic',
    icon: 'award',
  },
  {
    id: 'hero_spotlight',
    number: 3,
    name: 'Focus Produit Star',
    subtitle: 'Grand visuel Hero plein cadre + grille secondaire',
    icon: 'star',
  },
  {
    id: 'magazine_lookbook',
    number: 4,
    name: 'Lookbook Magazine',
    subtitle: 'Entête presse, bannières scindées et duos éditoriaux',
    icon: 'book-open',
  },
  {
    id: 'promo_flash',
    number: 5,
    name: 'Promo & Flash Sales',
    subtitle: 'Flyer percutant avec pastilles promo et prix géants',
    icon: 'zap',
  },
  {
    id: 'pro_pricelist',
    number: 6,
    name: 'Tarifaire & Menu Pro',
    subtitle: 'Lignes horizontales avec colonne prix alignée à droite',
    icon: 'list',
  },
  {
    id: 'polaroid_studio',
    number: 7,
    name: 'Galerie Polaroid',
    subtitle: 'Tirages photo blancs inclinés avec légende centrée',
    icon: 'camera',
  },
  {
    id: 'social_gradient',
    number: 8,
    name: 'Story & Réseaux',
    subtitle: 'Dégradé vibrant et cartes photo effet verre dépoli',
    icon: 'smartphone',
  },
  {
    id: 'compact_showcase',
    number: 9,
    name: 'Vitrine Dense 3×',
    subtitle: 'Grille compacte 3 colonnes idéale pour gros stocks',
    icon: 'layers',
  },
  {
    id: 'business_card_showcase',
    number: 10,
    name: 'Carte & Vitrine POS',
    subtitle: 'Grande carte boutique + QR Code en tête de catalogue',
    icon: 'briefcase',
  },
  {
    id: 'split_zigzag',
    number: 11,
    name: 'Alternance Zig-Zag',
    subtitle: 'Cartes horizontales alternant photo à gauche et à droite',
    icon: 'repeat',
  },
  {
    id: 'full_bleed_overlay',
    number: 12,
    name: 'Cinéma Plein Cadre',
    subtitle: 'Grandes photos immersives avec texte et prix en surimpression',
    icon: 'film',
  },
  {
    id: 'neo_brutalist',
    number: 13,
    name: 'Pop & Néo-Brutaliste',
    subtitle: 'Bordures épaisses, ombres franches et étiquettes pop',
    icon: 'square',
  },
  {
    id: 'minimal_swiss',
    number: 14,
    name: 'Suisse & Minimaliste',
    subtitle: 'Grille typographique épurée, filets nets et grands numéros',
    icon: 'align-left',
  },
  {
    id: 'boutique_arch',
    number: 15,
    name: 'Arche Boutique Chic',
    subtitle: 'Photos en arche arrondie façon mode, beauté et déco',
    icon: 'feather',
  },
];

export interface TCatalogColorTheme {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  background: string;
  card: string;
  text: string;
  subtext: string;
  border: string;
  badgeText: string;
  isDark: boolean;
}

export const CATALOG_COLOR_THEMES: TCatalogColorTheme[] = [
  {
    id: 'yambi_blue',
    name: 'Bleu Yambi',
    primary: '#1E68FF',
    secondary: '#0A3D91',
    background: '#F4F7FC',
    card: '#FFFFFF',
    text: '#0F172A',
    subtext: '#64748B',
    border: '#E2E8F0',
    badgeText: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'luxury_gold',
    name: 'Noir & Or Luxe',
    primary: '#D4AF37',
    secondary: '#8A6D1B',
    background: '#0D0F12',
    card: '#181B20',
    text: '#F8FAFC',
    subtext: '#94A3B8',
    border: '#2D323B',
    badgeText: '#0D0F12',
    isDark: true,
  },
  {
    id: 'emerald_fresh',
    name: 'Émeraude Pro',
    primary: '#10B981',
    secondary: '#047857',
    background: '#F2FBF7',
    card: '#FFFFFF',
    text: '#064E3B',
    subtext: '#64748B',
    border: '#D1FAE5',
    badgeText: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'coral_promo',
    name: 'Corail Promo',
    primary: '#F43F5E',
    secondary: '#BE123C',
    background: '#FFF5F7',
    card: '#FFFFFF',
    text: '#1E293B',
    subtext: '#64748B',
    border: '#FFE4E6',
    badgeText: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'royal_purple',
    name: 'Violet Créatif',
    primary: '#8B5CF6',
    secondary: '#5B21B6',
    background: '#F7F5FF',
    card: '#FFFFFF',
    text: '#1E1B4B',
    subtext: '#64748B',
    border: '#EDE9FE',
    badgeText: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'midnight_ocean',
    name: 'Nuit Océan',
    primary: '#38BDF8',
    secondary: '#0284C7',
    background: '#0B132B',
    card: '#1C2541',
    text: '#F1F5F9',
    subtext: '#94A3B8',
    border: '#2E3A59',
    badgeText: '#0B132B',
    isDark: true,
  },
  {
    id: 'terracotta_warm',
    name: 'Terracotta & Crème',
    primary: '#EA580C',
    secondary: '#9A3412',
    background: '#FFFBF5',
    card: '#FFFFFF',
    text: '#292524',
    subtext: '#78716C',
    border: '#FED7AA',
    badgeText: '#FFFFFF',
    isDark: false,
  },
  {
    id: 'slate_minimal',
    name: 'Ardoise Minimal',
    primary: '#334155',
    secondary: '#0F172A',
    background: '#F8FAFC',
    card: '#FFFFFF',
    text: '#0F172A',
    subtext: '#64748B',
    border: '#E2E8F0',
    badgeText: '#FFFFFF',
    isDark: false,
  },
];

export const getCatalogStyleById = (id?: string): TCatalogStyleOption => {
  return CATALOG_STYLES.find((s) => s.id === id) || CATALOG_STYLES[0];
};

export const getCatalogColorThemeById = (id?: string): TCatalogColorTheme => {
  return CATALOG_COLOR_THEMES.find((c) => c.id === id) || CATALOG_COLOR_THEMES[0];
};

export const parseStringArray = (raw?: unknown): string[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map(String).filter(Boolean);
  }
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed === '[]') return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.map(String).filter(Boolean);
    }
  } catch {
    // fallback CSV split
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

export interface TCatalogResolvedArticle {
  article: PosArticleWithPrice;
  imageUrl: string | null;
  currencySymbol: string;
  originalPrice: number;
  finalPrice: number;
  discountPercent: number;
  hasDiscount: boolean;
  description: string;
  colors: string[];
  sizes: string[];
}

export const resolveCatalogArticle = (
  article: PosArticleWithPrice
): TCatalogResolvedArticle => {
  let rawObj: Record<string, unknown> = {};
  let variantsObj: Record<string, unknown> = {};
  if (article.raw_json) {
    try {
      rawObj = JSON.parse(article.raw_json) || {};
    } catch {
      rawObj = {};
    }
  }
  if (article.variants_json) {
    try {
      const parsed = JSON.parse(article.variants_json);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        variantsObj = parsed as Record<string, unknown>;
      }
    } catch {
      variantsObj = {};
    }
  }

  const rawRetail = Number(article.selling_price) || 0;
  const pct = Number(article.discount_percentage || rawObj.discount_percentage || 0);
  const hasDiscount = pct > 0 && pct < 100 && rawRetail > 0;
  const finalPrice = hasDiscount ? rawRetail - (rawRetail * pct) / 100 : rawRetail;
  const currencySymbol = renderCurrency(article.currency);
  const description = String(
    article.item_description || rawObj.description_item || rawObj.slogan || ''
  ).trim();

  const colors = parseStringArray(variantsObj.colors ?? rawObj.colors);
  const sizes = parseStringArray(variantsObj.sizes ?? rawObj.sizes);
  const img = resolveItemImageUrl(article.item_image);

  return {
    article,
    imageUrl: img || null,
    currencySymbol,
    originalPrice: rawRetail,
    finalPrice,
    discountPercent: pct,
    hasDiscount,
    description,
    colors,
    sizes,
  };
};

export const formatCatalogPrice = (amount: number): string => {
  if (!Number.isFinite(amount)) return '0';
  const fixed = amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2);
  return fixed.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};
