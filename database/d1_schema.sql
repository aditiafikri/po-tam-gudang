-- ============================================================================
-- TAM WAREHOUSE MANAGEMENT SYSTEM — CLOUDFLARE D1 SCHEMA & INITIAL SEED
-- PT Tunas Antarnusa Muda (PO TAM)
-- Jalankan: npx wrangler d1 execute tam-warehouse-db --remote --file=database/d1_schema.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ADMIN_GUDANG',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS armada (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  fleet_name TEXT NOT NULL,
  plate_no TEXT,
  bus_type TEXT,
  division TEXT,
  pic_name TEXT,
  phone TEXT,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  nik TEXT,
  position TEXT NOT NULL,
  division TEXT NOT NULL,
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  code_prefix TEXT NOT NULL,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  brand TEXT,
  specification TEXT,
  unit TEXT NOT NULL DEFAULT 'pcs',
  min_stock INTEGER NOT NULL DEFAULT 5,
  rack_location TEXT,
  last_source_name TEXT,
  unit_price REAL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_items_category ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_items_name ON items(name);

CREATE TABLE IF NOT EXISTS stock_balances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL UNIQUE REFERENCES items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL,
  supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  supplier_name TEXT,
  address TEXT,
  contact_number TEXT,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_in (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  item_id INTEGER NOT NULL REFERENCES items(id),
  quantity INTEGER NOT NULL,
  unit TEXT NOT NULL,
  source_id INTEGER REFERENCES stock_sources(id) ON DELETE SET NULL,
  source_name TEXT,
  supplier_name TEXT,
  invoice_no TEXT,
  unit_price REAL,
  receiver_name TEXT NOT NULL,
  notes TEXT,
  attachment_path TEXT,
  idempotency_key TEXT UNIQUE,
  created_by_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stock_in_date ON stock_in(date);
CREATE INDEX IF NOT EXISTS idx_stock_in_item ON stock_in(item_id);

CREATE TABLE IF NOT EXISTS stock_out (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_no TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  item_id INTEGER NOT NULL REFERENCES items(id),
  quantity INTEGER NOT NULL,
  unit TEXT NOT NULL,
  armada_id INTEGER REFERENCES armada(id) ON DELETE SET NULL,
  employee_id INTEGER REFERENCES employees(id) ON DELETE SET NULL,
  taker_name TEXT NOT NULL,
  taker_position TEXT,
  division TEXT,
  bus_unit_no TEXT,
  purpose TEXT NOT NULL,
  handover_officer TEXT NOT NULL,
  notes TEXT,
  attachment_path TEXT,
  idempotency_key TEXT UNIQUE,
  created_by_id INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stock_out_date ON stock_out(date);
CREATE INDEX IF NOT EXISTS idx_stock_out_item ON stock_out(item_id);
CREATE INDEX IF NOT EXISTS idx_stock_out_armada ON stock_out(armada_id);

CREATE TABLE IF NOT EXISTS stock_opname (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opname_no TEXT NOT NULL UNIQUE,
  period_name TEXT NOT NULL,
  opname_date TEXT NOT NULL,
  inspector_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'MENUNGGU_PERSETUJUAN',
  notes TEXT,
  created_by_id INTEGER NOT NULL REFERENCES users(id),
  approved_by_id INTEGER REFERENCES users(id),
  approved_at TEXT,
  approval_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_opname_details (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opname_id INTEGER NOT NULL REFERENCES stock_opname(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  system_stock INTEGER NOT NULL,
  physical_stock INTEGER NOT NULL,
  difference INTEGER NOT NULL,
  status TEXT NOT NULL,
  notes TEXT,
  UNIQUE(opname_id, item_id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  description TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);

CREATE TABLE IF NOT EXISTS company_profile (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT NOT NULL,
  operational_name TEXT NOT NULL,
  logo_path TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  additional_info TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS uploaded_files (
  id TEXT PRIMARY KEY,
  folder TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- DATA AWAL PRODUKSI (Tanpa Dummy Barang/Transaksi)
-- ============================================================================

INSERT OR IGNORE INTO company_profile (id, company_name, operational_name, logo_path, address, phone, email, website, additional_info) VALUES
(1, 'PT Tunas Antarnusa Muda', 'PO TAM', '/logo-tam.png', 'Jl. Raya Lintas Sumatera, Pool & Workshop Pusat PO TAM', '(0761) 000-000', 'gudang@potam.co.id', 'https://potam.co.id', 'Divisi Logistik & Gudang Sparepart Armada Bus — PT Tunas Antarnusa Muda (PO TAM).');

INSERT OR IGNORE INTO categories (name, code_prefix, description, is_active) VALUES
('Volvo', 'VLV', 'Sparepart dan komponen armada bus Volvo', 1),
('Scania', 'SCN', 'Sparepart dan komponen armada bus Scania', 1),
('Hino', 'HNO', 'Sparepart dan komponen armada bus Hino', 1),
('Mercy', 'MRC', 'Sparepart dan komponen armada bus Mercedes-Benz', 1),
('Balting', 'BLT', 'Baut, mur, ring, dan perlengkapan pengikat (bolting)', 1),
('Ban', 'BAN', 'Ban luar, ban dalam, velg, dan perlengkapan roda', 1),
('Balon Suspensi', 'BLS', 'Air suspension / balon suspensi dan komponen angin', 1),
('Lahar', 'LHR', 'Bearing / lahar roda, mesin, dan transmisi', 1);

-- 4 Akun Awal (Kata sandi seluruh akun awal: Password123!)
INSERT OR IGNORE INTO users (username, email, password_hash, full_name, role, is_active) VALUES
('superadmin', 'superadmin@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Super Admin PO TAM', 'SUPER_ADMIN', 1),
('admingudang', 'gudang@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Admin Gudang PO TAM', 'ADMIN_GUDANG', 1),
('foreman', 'foreman@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Foreman Workshop PO TAM', 'FOREMAN', 1),
('management', 'management@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Management PT Tunas Antarnusa Muda', 'MANAGEMENT', 1);

INSERT OR IGNORE INTO system_settings (key, value) VALUES
('item_code_prefix', 'TAM'),
('default_min_stock', '5'),
('low_stock_alert_enabled', 'true'),
('require_opname_approval', 'true');
