-- ============================================================================
-- TAM WAREHOUSE MANAGEMENT SYSTEM
-- PT Tunas Antarnusa Muda (PO TAM)
-- File Import Database MySQL (Siap Import di phpMyAdmin)
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS `tam_warehouse`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `tam_warehouse`;

-- ----------------------------------------------------------------------------
-- 1. Tabel users
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS `activity_logs`;
DROP TABLE IF EXISTS `stock_opname_details`;
DROP TABLE IF EXISTS `stock_opname`;
DROP TABLE IF EXISTS `stock_out`;
DROP TABLE IF EXISTS `stock_in`;
DROP TABLE IF EXISTS `stock_sources`;
DROP TABLE IF EXISTS `suppliers`;
DROP TABLE IF EXISTS `stock_balances`;
DROP TABLE IF EXISTS `items`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `employees`;
DROP TABLE IF EXISTS `armada`;
DROP TABLE IF EXISTS `company_profile`;
DROP TABLE IF EXISTS `system_settings`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `username` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `role` VARCHAR(191) NOT NULL DEFAULT 'ADMIN_GUDANG',
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `last_login_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `users_username_key`(`username`),
    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2a. Tabel armada (Data Armada Bus PO TAM)
-- ----------------------------------------------------------------------------
CREATE TABLE `armada` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `fleet_name` VARCHAR(191) NOT NULL,
    `plate_no` VARCHAR(191) NULL,
    `bus_type` VARCHAR(191) NULL,
    `division` VARCHAR(191) NULL,
    `pic_name` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `armada_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Tabel employees (Data Pengambil)
-- ----------------------------------------------------------------------------
CREATE TABLE `employees` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `nik` VARCHAR(191) NULL,
    `position` VARCHAR(191) NOT NULL,
    `division` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `employees_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Tabel categories (Kategori Barang)
-- ----------------------------------------------------------------------------
CREATE TABLE `categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `code_prefix` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `categories_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Tabel items (Master Barang)
-- ----------------------------------------------------------------------------
CREATE TABLE `items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `category_id` INTEGER NOT NULL,
    `brand` VARCHAR(191) NULL,
    `specification` TEXT NULL,
    `unit` VARCHAR(191) NOT NULL DEFAULT 'pcs',
    `min_stock` INTEGER NOT NULL DEFAULT 5,
    `rack_location` VARCHAR(191) NULL,
    `last_source_name` VARCHAR(191) NULL,
    `unit_price` DOUBLE NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `items_code_key`(`code`),
    INDEX `items_category_id_idx`(`category_id`),
    INDEX `items_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Tabel stock_balances (Saldo Stok Real-Time)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_balances` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `item_id` INTEGER NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_balances_item_id_key`(`item_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Tabel suppliers
-- ----------------------------------------------------------------------------
CREATE TABLE `suppliers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `contact_person` VARCHAR(191) NULL,
    `phone` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `address` TEXT NULL,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. Tabel stock_sources (Data Sumber Barang / Supplier)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_sources` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `source_type` VARCHAR(191) NOT NULL,
    `supplier_id` INTEGER NULL,
    `supplier_name` VARCHAR(191) NULL,
    `address` TEXT NULL,
    `contact_number` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_sources_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. Tabel stock_in (Transaksi Barang Masuk)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_in` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaction_no` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `item_id` INTEGER NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit` VARCHAR(191) NOT NULL,
    `source_id` INTEGER NULL,
    `source_name` VARCHAR(191) NULL,
    `supplier_name` VARCHAR(191) NULL,
    `invoice_no` VARCHAR(191) NULL,
    `unit_price` DOUBLE NULL,
    `receiver_name` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `attachment_path` VARCHAR(191) NULL,
    `idempotency_key` VARCHAR(191) NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_in_transaction_no_key`(`transaction_no`),
    UNIQUE INDEX `stock_in_idempotency_key_key`(`idempotency_key`),
    INDEX `stock_in_date_idx`(`date`),
    INDEX `stock_in_item_id_idx`(`item_id`),
    INDEX `stock_in_source_id_idx`(`source_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. Tabel stock_out (Transaksi Barang Keluar)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_out` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `transaction_no` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `item_id` INTEGER NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unit` VARCHAR(191) NOT NULL,
    `armada_id` INTEGER NULL,
    `employee_id` INTEGER NULL,
    `taker_name` VARCHAR(191) NOT NULL,
    `taker_position` VARCHAR(191) NULL,
    `division` VARCHAR(191) NULL,
    `bus_unit_no` VARCHAR(191) NULL,
    `purpose` VARCHAR(191) NOT NULL,
    `handover_officer` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,
    `attachment_path` VARCHAR(191) NULL,
    `idempotency_key` VARCHAR(191) NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_out_transaction_no_key`(`transaction_no`),
    UNIQUE INDEX `stock_out_idempotency_key_key`(`idempotency_key`),
    INDEX `stock_out_date_idx`(`date`),
    INDEX `stock_out_item_id_idx`(`item_id`),
    INDEX `stock_out_armada_id_idx`(`armada_id`),
    INDEX `stock_out_employee_id_idx`(`employee_id`),
    INDEX `stock_out_bus_unit_no_idx`(`bus_unit_no`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. Tabel stock_opname (Header Opname Stok)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_opname` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `opname_no` VARCHAR(191) NOT NULL,
    `period_name` VARCHAR(191) NOT NULL,
    `opname_date` DATETIME(3) NOT NULL,
    `inspector_name` VARCHAR(191) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'MENUNGGU_PERSETUJUAN',
    `notes` TEXT NULL,
    `created_by_id` INTEGER NOT NULL,
    `approved_by_id` INTEGER NULL,
    `approved_at` DATETIME(3) NULL,
    `approval_notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_opname_opname_no_key`(`opname_no`),
    INDEX `stock_opname_opname_date_idx`(`opname_date`),
    INDEX `stock_opname_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. Tabel stock_opname_details (Detail Opname Stok)
-- ----------------------------------------------------------------------------
CREATE TABLE `stock_opname_details` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `opname_id` INTEGER NOT NULL,
    `item_id` INTEGER NOT NULL,
    `system_stock` INTEGER NOT NULL,
    `physical_stock` INTEGER NOT NULL,
    `difference` INTEGER NOT NULL,
    `status` VARCHAR(191) NOT NULL,
    `notes` TEXT NULL,

    UNIQUE INDEX `stock_opname_details_opname_id_item_id_key`(`opname_id`, `item_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. Tabel activity_logs (Audit Trail Permanen)
-- ----------------------------------------------------------------------------
CREATE TABLE `activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER NULL,
    `user_name` VARCHAR(191) NOT NULL,
    `user_role` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `module` VARCHAR(191) NOT NULL,
    `entity_type` VARCHAR(191) NULL,
    `entity_id` VARCHAR(191) NULL,
    `description` TEXT NOT NULL,
    `metadata` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_created_at_idx`(`created_at`),
    INDEX `activity_logs_module_idx`(`module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. Tabel company_profile (Profil Perusahaan)
-- ----------------------------------------------------------------------------
CREATE TABLE `company_profile` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `company_name` VARCHAR(191) NOT NULL,
    `operational_name` VARCHAR(191) NOT NULL,
    `logo_path` VARCHAR(191) NULL,
    `address` TEXT NULL,
    `phone` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `website` VARCHAR(191) NULL,
    `additional_info` TEXT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. Tabel system_settings (Pengaturan Sistem)
-- ----------------------------------------------------------------------------
CREATE TABLE `system_settings` (
    `key` VARCHAR(191) NOT NULL,
    `value` TEXT NOT NULL,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Relasi Foreign Key
-- ----------------------------------------------------------------------------
ALTER TABLE `items` ADD CONSTRAINT `items_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_balances` ADD CONSTRAINT `stock_balances_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `stock_sources` ADD CONSTRAINT `stock_sources_supplier_id_fkey` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `stock_in` ADD CONSTRAINT `stock_in_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_in` ADD CONSTRAINT `stock_in_source_id_fkey` FOREIGN KEY (`source_id`) REFERENCES `stock_sources`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `stock_in` ADD CONSTRAINT `stock_in_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_out` ADD CONSTRAINT `stock_out_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_out` ADD CONSTRAINT `stock_out_armada_id_fkey` FOREIGN KEY (`armada_id`) REFERENCES `armada`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `stock_out` ADD CONSTRAINT `stock_out_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `stock_out` ADD CONSTRAINT `stock_out_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_opname` ADD CONSTRAINT `stock_opname_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_opname` ADD CONSTRAINT `stock_opname_approved_by_id_fkey` FOREIGN KEY (`approved_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `stock_opname_details` ADD CONSTRAINT `stock_opname_details_opname_id_fkey` FOREIGN KEY (`opname_id`) REFERENCES `stock_opname`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `stock_opname_details` ADD CONSTRAINT `stock_opname_details_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- DATA AWAL PRODUKSI (Tanpa Data Dummy Barang / Transaksi)
-- ============================================================================

-- Profil Perusahaan PT Tunas Antarnusa Muda (PO TAM)
INSERT INTO `company_profile` (`company_name`, `operational_name`, `logo_path`, `address`, `phone`, `email`, `website`, `additional_info`) VALUES
('PT Tunas Antarnusa Muda', 'PO TAM', '/logo-tam.png', 'Jl. Raya Lintas Sumatera, Pool & Workshop Pusat PO TAM', '(0761) 000-000', 'gudang@potam.co.id', 'https://potam.co.id', 'Divisi Logistik & Gudang Sparepart Armada Bus — PT Tunas Antarnusa Muda (PO TAM).');

-- 8 Kategori Barang Bawaan
INSERT INTO `categories` (`name`, `code_prefix`, `description`, `is_active`) VALUES
('Volvo', 'VLV', 'Sparepart dan komponen armada bus Volvo', 1),
('Scania', 'SCN', 'Sparepart dan komponen armada bus Scania', 1),
('Hino', 'HNO', 'Sparepart dan komponen armada bus Hino', 1),
('Mercy', 'MRC', 'Sparepart dan komponen armada bus Mercedes-Benz', 1),
('Balting', 'BLT', 'Baut, mur, ring, dan perlengkapan pengikat (bolting)', 1),
('Ban', 'BAN', 'Ban luar, ban dalam, velg, dan perlengkapan roda', 1),
('Balon Suspensi', 'BLS', 'Air suspension / balon suspensi dan komponen angin', 1),
('Lahar', 'LHR', 'Bearing / lahar roda, mesin, dan transmisi', 1);

-- 4 Akun Awal (Kata sandi seluruh akun awal: Password123!)
INSERT INTO `users` (`username`, `email`, `password_hash`, `full_name`, `role`, `is_active`) VALUES
('superadmin', 'superadmin@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Super Admin PO TAM', 'SUPER_ADMIN', 1),
('admingudang', 'gudang@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Admin Gudang PO TAM', 'ADMIN_GUDANG', 1),
('foreman', 'foreman@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Foreman Workshop PO TAM', 'FOREMAN', 1),
('management', 'management@potam.co.id', '$2a$10$Blaq1LB0q/Fborh5I2c9S.AzdoNq5tlCBvFrSeXBlyEHi4zmLT.ba', 'Management PT Tunas Antarnusa Muda', 'MANAGEMENT', 1);

-- Pengaturan Sistem Bawaan
INSERT INTO `system_settings` (`key`, `value`) VALUES
('item_code_prefix', 'TAM'),
('default_min_stock', '5'),
('low_stock_alert_enabled', 'true'),
('require_opname_approval', 'true');

SET FOREIGN_KEY_CHECKS = 1;
