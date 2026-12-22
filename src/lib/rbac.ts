export type UserRole = "SUPER_ADMIN" | "ADMIN_GUDANG" | "FOREMAN" | "MANAGEMENT";

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN_GUDANG: "Admin Gudang",
  FOREMAN: "Foreman",
  MANAGEMENT: "Management",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  SUPER_ADMIN:
    "Akses penuh seluruh menu, manajemen pengguna, kategori, koreksi stok, persetujuan opname, profil perusahaan, dan pengaturan.",
  ADMIN_GUDANG:
    "Mengelola stok barang, transaksi masuk & keluar, data pengambil, sumber barang, melakukan opname, serta melihat & mencetak laporan.",
  FOREMAN:
    "Melihat stok barang, transaksi masuk & keluar, riwayat penggunaan sparepart, laporan gudang, dan hasil opname.",
  MANAGEMENT:
    "Memantau seluruh dashboard, laporan, stok gudang, aktivitas transaksi, menyetujui hasil opname, dan melihat riwayat aktivitas.",
};

export type Permission =
  | "dashboard:view"
  | "items:view"
  | "items:manage"
  | "categories:manage"
  | "stock_in:view"
  | "stock_in:create"
  | "stock_out:view"
  | "stock_out:create"
  | "employees:view"
  | "employees:manage"
  | "sources:view"
  | "sources:manage"
  | "opname:view"
  | "opname:create"
  | "opname:approve"
  | "reports:view"
  | "activity_logs:view"
  | "company_profile:view"
  | "company_profile:manage"
  | "users:manage"
  | "settings:manage";

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  SUPER_ADMIN: [
    "dashboard:view",
    "items:view",
    "items:manage",
    "categories:manage",
    "stock_in:view",
    "stock_in:create",
    "stock_out:view",
    "stock_out:create",
    "employees:view",
    "employees:manage",
    "sources:view",
    "sources:manage",
    "opname:view",
    "opname:create",
    "opname:approve",
    "reports:view",
    "activity_logs:view",
    "company_profile:view",
    "company_profile:manage",
    "users:manage",
    "settings:manage",
  ],
  ADMIN_GUDANG: [
    "dashboard:view",
    "items:view",
    "items:manage",
    "stock_in:view",
    "stock_in:create",
    "stock_out:view",
    "stock_out:create",
    "employees:view",
    "employees:manage",
    "sources:view",
    "sources:manage",
    "opname:view",
    "opname:create",
    "reports:view",
    "activity_logs:view",
    "company_profile:view",
  ],
  FOREMAN: [
    "dashboard:view",
    "items:view",
    "stock_in:view",
    "stock_out:view",
    "employees:view",
    "sources:view",
    "opname:view",
    "reports:view",
    "company_profile:view",
  ],
  MANAGEMENT: [
    "dashboard:view",
    "items:view",
    "stock_in:view",
    "stock_out:view",
    "employees:view",
    "sources:view",
    "opname:view",
    "opname:approve",
    "reports:view",
    "activity_logs:view",
    "company_profile:view",
  ],
};

export function hasPermission(role: string | undefined, permission: Permission): boolean {
  if (!role) return false;
  const perms = ROLE_PERMISSIONS[role as UserRole];
  if (!perms) return false;
  return perms.includes(permission);
}

export function isValidRole(role: string): role is UserRole {
  return ["SUPER_ADMIN", "ADMIN_GUDANG", "FOREMAN", "MANAGEMENT"].includes(role);
}
