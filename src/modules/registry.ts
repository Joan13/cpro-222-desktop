import {
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardList,
  Crown,
  Home,
  LayoutDashboard,
  MessageCircle,
  Package,
  Phone,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingDown,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { TDesktopModuleId } from '../types/types';

export interface YambiModuleDefinition {
  id: TDesktopModuleId;
  labelKey: string;
  icon: LucideIcon;
  /** Active in the current release (v1: home, business, settings). */
  enabled: boolean;
  /** Shown in the primary top group of the Navigation Rail vs bottom utility group. */
  placement: 'primary' | 'utility';
}

/**
 * Declarative Yambi Desktop module registry.
 * Future modules (Chat, Events, Marketplace, Calls) are already registered
 * so they plug straight into the Navigation Rail & Left Context Panel without refactoring.
 */
export const YAMBI_MODULES: YambiModuleDefinition[] = [
  {
    id: 'home',
    labelKey: 'home',
    icon: Home,
    enabled: true,
    placement: 'primary',
  },
  {
    id: 'business',
    labelKey: 'business',
    icon: Briefcase,
    enabled: true,
    placement: 'primary',
  },
  {
    id: 'chat',
    labelKey: 'chats',
    icon: MessageCircle,
    enabled: false,
    placement: 'primary',
  },
  {
    id: 'events',
    labelKey: 'events',
    icon: CalendarDays,
    enabled: false,
    placement: 'primary',
  },
  {
    id: 'calls',
    labelKey: 'calls',
    icon: Phone,
    enabled: false,
    placement: 'primary',
  },
  {
    id: 'marketplace',
    labelKey: 'marketplace',
    icon: Store,
    enabled: false,
    placement: 'primary',
  },
  {
    id: 'settings',
    labelKey: 'settings',
    icon: Settings,
    enabled: true,
    placement: 'utility',
  },
];

export type BusinessSectionId =
  | 'overview'
  | 'pos'
  | 'articles'
  | 'sales'
  | 'reservations'
  | 'inventory'
  | 'expenses'
  | 'catalogs'
  | 'staff'
  | 'reports'
  | 'subscriptions'
  | 'businesses';

export interface BusinessSectionDefinition {
  id: BusinessSectionId;
  labelKey: string;
  icon: LucideIcon;
  shortcut?: string;
}

export const BUSINESS_SECTIONS: BusinessSectionDefinition[] = [
  { id: 'overview', labelKey: 'overview', icon: LayoutDashboard },
  { id: 'pos', labelKey: 'new_sale', icon: ShoppingCart, shortcut: 'F1' },
  { id: 'articles', labelKey: 'articles', icon: Package, shortcut: 'F2' },
  { id: 'sales', labelKey: 'sales', icon: Receipt },
  { id: 'reservations', labelKey: 'reservations', icon: ShoppingBag },
  { id: 'inventory', labelKey: 'inventory_movement', icon: ClipboardList },
  { id: 'expenses', labelKey: 'expenses', icon: TrendingDown },
  { id: 'catalogs', labelKey: 'catalogs', icon: BookOpen },
  { id: 'staff', labelKey: 'users', icon: Users },
  { id: 'reports', labelKey: 'stats', icon: BarChart3 },
  { id: 'subscriptions', labelKey: 'subscription_plans', icon: Crown },
  { id: 'businesses', labelKey: 'businesses', icon: Building2 },
];
