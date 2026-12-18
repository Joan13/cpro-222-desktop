import type Database from '@tauri-apps/plugin-sql';

export const CURRENT_SCHEMA_VERSION = 2;

const MIGRATION_STATEMENTS: string[] = [
  // 1. Metadata & schema version
  `CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT,
    updated_at TEXT NOT NULL
  );`,

  // 2. Authenticated user profile (enables 100% offline boot)
  `CREATE TABLE IF NOT EXISTS user_data (
    user_id TEXT PRIMARY KEY NOT NULL,
    user_names TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    phone_number TEXT NOT NULL DEFAULT '',
    gender INTEGER NOT NULL DEFAULT 0,
    birth_date TEXT DEFAULT '',
    country TEXT DEFAULT '',
    user_profile TEXT DEFAULT '',
    profession TEXT DEFAULT '',
    notification_token TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    user_email TEXT DEFAULT '',
    google_sub TEXT DEFAULT '',
    apple_sub TEXT DEFAULT '',
    auth_providers_json TEXT DEFAULT '["phone"]',
    user_address TEXT DEFAULT '',
    status_information TEXT DEFAULT '',
    user_password TEXT DEFAULT '',
    account_privacy INTEGER NOT NULL DEFAULT 0,
    user_level INTEGER NOT NULL DEFAULT 0,
    user_active INTEGER NOT NULL DEFAULT 1,
    user_verified INTEGER NOT NULL DEFAULT 0,
    user_verified_at TEXT DEFAULT '',
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 3. Businesses
  `CREATE TABLE IF NOT EXISTS businesses (
    _id TEXT PRIMARY KEY NOT NULL,
    business_name TEXT NOT NULL DEFAULT '',
    business_description TEXT DEFAULT '',
    business_logo TEXT DEFAULT '',
    business_phone TEXT DEFAULT '',
    business_email TEXT DEFAULT '',
    business_address TEXT DEFAULT '',
    business_country TEXT DEFAULT '',
    business_currency TEXT DEFAULT 'USD',
    business_type TEXT DEFAULT '',
    business_owner TEXT DEFAULT '',
    tax_rate REAL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 4. Sells points (branches / POS terminals)
  `CREATE TABLE IF NOT EXISTS sells_points (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sells_point_name TEXT NOT NULL DEFAULT '',
    sells_point_address TEXT DEFAULT '',
    sells_point_phone TEXT DEFAULT '',
    tax_rate REAL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 5. Business staff / operators
  `CREATE TABLE IF NOT EXISTS business_users (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    user_id TEXT NOT NULL,
    user_names TEXT DEFAULT '',
    phone_number TEXT DEFAULT '',
    level INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 6. Business articles / inventory items
  `CREATE TABLE IF NOT EXISTS business_articles (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    item_name TEXT NOT NULL DEFAULT '',
    item_description TEXT DEFAULT '',
    item_category TEXT DEFAULT '',
    item_barcode TEXT DEFAULT '',
    item_image TEXT DEFAULT '',
    items_number_stock REAL NOT NULL DEFAULT 0,
    items_number_warehouse REAL NOT NULL DEFAULT 0,
    alert_low_stock REAL NOT NULL DEFAULT 5,
    discount_percentage REAL DEFAULT 0,
    discount_start_date TEXT DEFAULT '',
    discount_end_date TEXT DEFAULT '',
    expiry_date TEXT DEFAULT '',
    variants_json TEXT DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 7. Item prices (cost, retail, wholesale)
  `CREATE TABLE IF NOT EXISTS item_prices (
    _id TEXT PRIMARY KEY NOT NULL,
    item_id TEXT NOT NULL,
    business_id TEXT NOT NULL,
    cost_price REAL NOT NULL DEFAULT 0,
    selling_price REAL NOT NULL DEFAULT 0,
    wholesale_price REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    active INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 8. Sales
  `CREATE TABLE IF NOT EXISTS business_items_sale (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    item_id TEXT NOT NULL,
    item_name TEXT DEFAULT '',
    quantity REAL NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0,
    total_price REAL NOT NULL DEFAULT 0,
    discount REAL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    type_sale INTEGER NOT NULL DEFAULT 0,
    sale_operator TEXT DEFAULT '',
    buyer_name TEXT DEFAULT '',
    buyer_phone TEXT DEFAULT '',
    payment_method TEXT DEFAULT 'cash',
    status INTEGER NOT NULL DEFAULT 1,
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 9. Payments
  `CREATE TABLE IF NOT EXISTS payments (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    sale_id TEXT DEFAULT '',
    reservation_id TEXT DEFAULT '',
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    payment_method TEXT NOT NULL DEFAULT 'cash',
    payment_status INTEGER NOT NULL DEFAULT 1,
    operator_id TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 10. Reservations
  `CREATE TABLE IF NOT EXISTS reservations (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    item_id TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 1,
    total_amount REAL NOT NULL DEFAULT 0,
    deposit_amount REAL NOT NULL DEFAULT 0,
    remaining_amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    buyer_name TEXT DEFAULT '',
    buyer_phone TEXT DEFAULT '',
    status INTEGER NOT NULL DEFAULT 1,
    due_date TEXT DEFAULT '',
    operator_id TEXT DEFAULT '',
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 11. Inventory movement tracking
  `CREATE TABLE IF NOT EXISTS inventory_movements (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    item_id TEXT NOT NULL,
    movement_type TEXT NOT NULL DEFAULT 'sale',
    quantity REAL NOT NULL DEFAULT 0,
    stock_before REAL NOT NULL DEFAULT 0,
    stock_after REAL NOT NULL DEFAULT 0,
    warehouse_before REAL DEFAULT 0,
    warehouse_after REAL DEFAULT 0,
    reason TEXT DEFAULT '',
    operator_id TEXT DEFAULT '',
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT ''
  );`,

  // 12. Business expenses
  `CREATE TABLE IF NOT EXISTS expenses (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    title TEXT NOT NULL DEFAULT '',
    category TEXT DEFAULT '',
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'USD',
    notes TEXT DEFAULT '',
    operator_id TEXT DEFAULT '',
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 13. Business catalogs
  `CREATE TABLE IF NOT EXISTS business_catalogs (
    _id TEXT PRIMARY KEY NOT NULL,
    business_id TEXT NOT NULL,
    catalog_name TEXT NOT NULL DEFAULT '',
    catalog_description TEXT DEFAULT '',
    items_json TEXT DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // 14. Persistent Offline Sync Outbox
  `CREATE TABLE IF NOT EXISTS sync_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    event_name TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    last_error TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,

  // 15. Grouped Transactions / Multi-Article Receipts
  `CREATE TABLE IF NOT EXISTS grouped_transactions (
    _id TEXT PRIMARY KEY NOT NULL,
    receipt_number TEXT NOT NULL DEFAULT '',
    business_id TEXT NOT NULL,
    sales_point_id TEXT DEFAULT '',
    transactions TEXT NOT NULL DEFAULT '[]',
    payments TEXT DEFAULT '[]',
    totals_by_currency TEXT NOT NULL DEFAULT '{}',
    discount_percentage REAL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    buyer_name TEXT DEFAULT '',
    buyer_phone TEXT DEFAULT '',
    sale_operator TEXT DEFAULT '',
    status INTEGER NOT NULL DEFAULT 1,
    uploaded INTEGER NOT NULL DEFAULT 1,
    raw_json TEXT,
    createdAt TEXT NOT NULL DEFAULT '',
    updatedAt TEXT DEFAULT ''
  );`,

  // Indexes for fast offline queries & sync
  `CREATE INDEX IF NOT EXISTS idx_sells_points_business ON sells_points (business_id);`,
  `CREATE INDEX IF NOT EXISTS idx_business_users_business ON business_users (business_id, user_id);`,
  `CREATE INDEX IF NOT EXISTS idx_articles_business ON business_articles (business_id, sales_point_id);`,
  `CREATE INDEX IF NOT EXISTS idx_articles_barcode ON business_articles (item_barcode);`,
  `CREATE INDEX IF NOT EXISTS idx_articles_uploaded ON business_articles (uploaded);`,
  `CREATE INDEX IF NOT EXISTS idx_item_prices_item ON item_prices (item_id, business_id);`,
  `CREATE INDEX IF NOT EXISTS idx_sales_business_date ON business_items_sale (business_id, sales_point_id, createdAt);`,
  `CREATE INDEX IF NOT EXISTS idx_sales_uploaded ON business_items_sale (uploaded);`,
  `CREATE INDEX IF NOT EXISTS idx_payments_business_date ON payments (business_id, createdAt);`,
  `CREATE INDEX IF NOT EXISTS idx_payments_sale ON payments (sale_id);`,
  `CREATE INDEX IF NOT EXISTS idx_payments_uploaded ON payments (uploaded);`,
  `CREATE INDEX IF NOT EXISTS idx_reservations_business ON reservations (business_id, status);`,
  `CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON inventory_movements (business_id, item_id, createdAt);`,
  `CREATE INDEX IF NOT EXISTS idx_expenses_business_date ON expenses (business_id, sales_point_id, createdAt);`,
  `CREATE INDEX IF NOT EXISTS idx_sync_outbox_status ON sync_outbox (status, created_at);`,
  `CREATE INDEX IF NOT EXISTS idx_grouped_tx_business_date ON grouped_transactions (business_id, createdAt);`,
  `CREATE INDEX IF NOT EXISTS idx_grouped_tx_uploaded ON grouped_transactions (uploaded);`,
];

export const runMigrations = async (db: Database): Promise<void> => {
  for (const statement of MIGRATION_STATEMENTS) {
    await db.execute(statement);
  }

  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO app_meta (key, value, updated_at)
     VALUES ($1, $2, $3)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ['schema_version', String(CURRENT_SCHEMA_VERSION), now]
  );
};
