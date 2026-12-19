import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Briefcase,
  Coffee,
  CreditCard,
  DollarSign,
  Gift,
  Heart,
  Home,
  PawPrint,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Truck,
  User,
} from 'lucide-react';

export interface TExpenseCategoryOption {
  id: number;
  name: string;
  items: string;
}

const CATEGORY_COLORS: Record<number, string> = {
  1: '#4A90E2', // Housing
  2: '#10B981', // Food
  3: '#EF4444', // Transportation
  4: '#F97316', // Health
  5: '#8B5CF6', // Education
  6: '#EC4899', // Personal
  7: '#06B6D4', // Leisure
  8: '#F59E0B', // Shopping
  9: '#64748B', // Work
  10: '#78716C', // Finance
  11: '#6366F1', // Insurance
  12: '#FB923C', // Pets
  13: '#22C55E', // Donations
};

const CATEGORY_ICONS: Record<number, LucideIcon> = {
  1: Home,
  2: ShoppingBag,
  3: Truck,
  4: Heart,
  5: BookOpen,
  6: User,
  7: Coffee,
  8: ShoppingCart,
  9: Briefcase,
  10: CreditCard,
  11: Shield,
  12: PawPrint,
  13: Gift,
};

export const getExpenseCategoryColor = (
  categoryId: number | undefined,
  fallbackColor = 'var(--yambi-accent)'
): string => {
  if (!categoryId) return fallbackColor;
  return CATEGORY_COLORS[categoryId] || fallbackColor;
};

export const getExpenseCategoryIcon = (
  categoryId: number | undefined
): LucideIcon => {
  if (!categoryId) return DollarSign;
  return CATEGORY_ICONS[categoryId] || DollarSign;
};
