import {
  AlignLeft,
  Award,
  BookOpen,
  Briefcase,
  Camera,
  Feather,
  Film,
  Grid2x2,
  Layers,
  List,
  Repeat,
  Smartphone,
  Square,
  Star,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { TCatalogStyleOption } from '../../../pages/business/catalog/catalogTemplates';

const ICON_MAP: Record<TCatalogStyleOption['icon'], LucideIcon> = {
  grid: Grid2x2,
  award: Award,
  star: Star,
  'book-open': BookOpen,
  zap: Zap,
  list: List,
  camera: Camera,
  smartphone: Smartphone,
  layers: Layers,
  briefcase: Briefcase,
  repeat: Repeat,
  film: Film,
  square: Square,
  'align-left': AlignLeft,
  feather: Feather,
};

export const getCatalogStyleIcon = (
  iconName: TCatalogStyleOption['icon']
): LucideIcon => {
  return ICON_MAP[iconName] || Grid2x2;
};
