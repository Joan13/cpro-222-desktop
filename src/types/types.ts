// ============================================================================
// Yambi Desktop — Shared Domain & Store Types (aligned with Yambi Mobile)
// ============================================================================

export type TDesktopModuleId = 'home' | 'business' | 'chat' | 'events' | 'marketplace' | 'calls' | 'settings';

export interface TCountry {
  name: string;
  code: string;
  capital?: string;
  region?: string;
  currency?: {
    code: string;
    name: string;
    symbol?: string | null;
  };
  language?: {
    code?: string | null;
    name?: string;
  };
  flag?: string;
  dialling_code: string;
  isoCode?: string;
}

export interface TUser {
  user_id: string;
  user_names: string;
  username: string;
  phone_number: string;
  gender: number;
  birth_date: string;
  country: string;
  user_profile: string;
  profession: string;
  notification_token: string;
  bio: string;
  user_email: string;
  google_sub: string;
  apple_sub: string;
  auth_providers: string[];
  user_address: string;
  status_information: string;
  user_password: string;
  account_privacy: number;
  user_level: number;
  user_active: number;
  user_verified: number;
  user_verified_at: string;
  createdAt: string;
  updatedAt: string;
}

export interface TThemeColors {
  primary: string;
  like_border: string;
  background: string;
  success: string;
  text: string;
  border: string;
  gray: string;
  error: string;
  notification: string;
  card: string;
  other: string;
  high_color: string;
  primary_high_color: string;
  primary_high_color_foreground: string;
  high_color2: string;
  high_color3: string;
  chat_sent: string;
  chat_received: string;
  chat_sent_foreground: string;
  chat_received_foreground: string;
  header_background_color: string;
  button_background_color: string;
  header_foreground_color: string;
  button_foreground_color: string;
  home_badge_background_color: string;
  home_badge_color: string;
  badge_color: string;
  badge_background_color: string;
  bottom_navigation_background: string;
  bottom_navigation_text: string;
  bottom_navigation_active: string;
  bottom_navigation_inactive: string;
  modal_background: string;
  certified_badge: string;
}

export interface TTheme {
  name: string;
  dark: boolean;
  statusbar: 'light' | 'dark';
  colors: TThemeColors;
}

export interface TBusinessBadge {
  business_id: string;
  count: number;
}

export interface TBusinessSubscription {
  _id?: string;
  business_id: string;
  phone_number?: string;
  amount?: number;
  currency?: string;
  subscription_plan: number; // 0=Free, 1=Basic, 2=Premium X, 3=Ultimate, 4=Ultimate Plus (Desktop)
  subscription_type?: number;
  payment_type?: number;
  payment_status: number; // 1=success, 0=pending, 2=failed
  subscription_start_date?: string;
  subscription_end_date?: string;
  plan_name?: string;
  is_active?: boolean;
  is_expired?: boolean;
  createdAt?: string;
  updatedAt?: string;
  /** Legacy fields kept optional for backward compatibility */
  status?: string;
  expires_at?: string;
}

export interface TCartItem {
  item_id: string;
  item_name: string;
  item_image?: string;
  quantity: number;
  unit_price: number;
  cost_price?: number;
  currency: string;
  sale_mode: 'retail' | 'wholesale';
  discount: number;
  max_stock: number;
}

export interface TChatWallpaper {
  type: 'default' | 'color' | 'image';
  value?: string;
  showDoodle: boolean;
  doodleOpacity: number;
}

export interface TChatSettings {
  wallpaper: TChatWallpaper;
  showTimestamps: boolean;
  showReadReceipts: boolean;
  showBubbleShadow: boolean;
  messageSpacing: number;
  footerStyle: 'compact' | 'large';
  appearanceStyle: number;
}

export interface TAppDescription {
  type_sale_board: number;
  after_sale: number;
  close_sale_board_after_operation: number;
  require_password_business: boolean;
  require_password_chat: boolean;
  require_password_app: boolean;
  require_password_expenses: boolean;
  tab_visible_chats: boolean;
  tab_visible_calls: boolean;
  tab_visible_marketplace: boolean;
  tab_visible_business: boolean;
  tab_visible_events: boolean;
  tab_visible_expenses: boolean;
  enable_expense_reminder_notifications: boolean;
  enable_low_stock_reminder_notifications: boolean;
  enable_sales_reminder_notifications: boolean;
}

export interface TThermalPrinterConfig {
  enabled: boolean;
  mode: 'network' | 'system';
  host: string;
  port: number;
  printerName: string;
  paperWidthMm: 58 | 80;
  openDrawer: boolean;
}

export interface TPersistedStore {
  langApp: string;
  theme_set: boolean;
  activeBusinessId: string | null;
  activeSalesPointId: string | null;
  sidebarCollapsed: boolean;
  business_badge: TBusinessBadge[];
  business_subscriptions: TBusinessSubscription[];
  chatDrafts: Record<string, string>;
  status_badge: number;
  calls_badge: number;
  app_description: TAppDescription;
  global_chat_settings: TChatSettings;
  global_group_chat_settings: TChatSettings;
  chat_settings: Record<string, TChatSettings>;
  printerConfig?: TThermalPrinterConfig;
}

export interface TAppStore {
  activeModule: TDesktopModuleId;
  activeBusinessSection: string;
  loading: boolean;
  loading_button: boolean;
  loading_header: boolean;
  modal_app: boolean;
  connected: boolean;
  socketConnected: boolean;
  isSyncing: boolean;
  syncPendingCount: number;
  lastSyncedAt: string | null;
  text_business_search: string;
  business_items_filter: string;
  search_yambi_text: string;
  search_yambi: boolean;
  posCart: TCartItem[];
  business_opened: boolean;
  chat_opened: boolean;
  app_opened: boolean;
  expenses_opened: boolean;
}

// ============================================================================
// Business & SQLite Entity Types
// ============================================================================

export interface TBusiness {
  _id: string;
  business_name: string;
  business_description?: string;
  business_logo?: string;
  business_phone?: string;
  business_email?: string;
  business_address?: string;
  business_country?: string;
  business_currency?: string;
  business_type?: string;
  business_owner?: string;
  tax_rate?: number;
  active?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TSellsPoint {
  _id: string;
  business_id: string;
  sells_point_name: string;
  sells_point_address?: string;
  sells_point_phone?: string;
  tax_rate?: number;
  active?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TBusinessUser {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  user_id: string;
  user_names?: string;
  phone_number?: string;
  username?: string;
  level: number;
  active?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TItem {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  item_name: string;
  item_description?: string;
  item_category?: string;
  item_barcode?: string;
  item_image?: string;
  items_number_stock: number;
  items_number_warehouse: number;
  alert_low_stock: number;
  discount_percentage?: number;
  discount_start_date?: string;
  discount_end_date?: string;
  expiry_date?: string;
  variants_json?: string;
  active?: number;
  uploaded?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TItemPrices {
  _id: string;
  item_id: string;
  business_id: string;
  cost_price: number;
  selling_price: number;
  wholesale_price: number;
  currency: string;
  active?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TSale {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  item_id: string;
  item_name?: string;
  item_image?: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  discount?: number;
  currency: string;
  type_sale: number;
  sale_operator: string;
  buyer_name?: string;
  buyer_phone?: string;
  payment_method?: string;
  status?: number;
  uploaded: number;
  createdAt: string;
  updatedAt?: string;
}

export interface TPayment {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  sale_id?: string;
  reservation_id?: string;
  amount: number;
  currency: string;
  payment_method: string;
  payment_status: number;
  operator_id?: string;
  notes?: string;
  uploaded: number;
  createdAt: string;
  updatedAt?: string;
}

export interface TReservation {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  item_id: string;
  quantity: number;
  total_amount: number;
  deposit_amount: number;
  remaining_amount: number;
  currency: string;
  buyer_name?: string;
  buyer_phone?: string;
  status: number;
  due_date?: string;
  operator_id?: string;
  uploaded: number;
  createdAt: string;
  updatedAt?: string;
}

export interface TInventoryMovement {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  item_id: string;
  movement_type: string;
  quantity: number;
  stock_before: number;
  stock_after: number;
  warehouse_before?: number;
  warehouse_after?: number;
  reason?: string;
  operator_id?: string;
  uploaded: number;
  createdAt: string;
}

export interface TExpense {
  _id: string;
  business_id: string;
  sales_point_id?: string;
  title: string;
  category?: string;
  category_id?: number;
  amount: number;
  quantity?: number;
  currency: string;
  currency_code?: number;
  payment_type?: number;
  debt?: number;
  wallet?: number;
  notes?: string;
  operator_id?: string;
  expense_active?: number;
  uploaded: number;
  createdAt: string;
  updatedAt?: string;
}

export interface TSyncOutboxItem {
  id?: number;
  entity_type: string;
  entity_id: string;
  event_name: string;
  payload_json: string;
  attempts: number;
  status: 'pending' | 'processing' | 'failed' | 'done';
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TGroupedTransaction {
  _id: string;
  receipt_number: string;
  business_id: string;
  sales_point_id?: string;
  /** JSON-stringified array of sale `_id`s (e.g. '["sale1","sale2"]') */
  transactions: string;
  /** JSON-stringified array of payment `_id`s */
  payments?: string;
  /** JSON-stringified map of totals per currency (e.g. '{"USD":50,"CDF":15000}') */
  totals_by_currency: string;
  discount_percentage?: number;
  payment_method: string;
  buyer_name?: string;
  buyer_phone?: string;
  sale_operator?: string;
  status: number;
  uploaded: number;
  createdAt: string;
  updatedAt?: string;
}
