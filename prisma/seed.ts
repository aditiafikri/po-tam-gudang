import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Memulai inisialisasi data awal TAM Warehouse Management System...");

  // 1. Profil Perusahaan (PT Tunas Antarnusa Muda / PO TAM)
  const existingProfile = await prisma.companyProfile.findFirst();
  if (!existingProfile) {
    await prisma.companyProfile.create({
      data: {
        companyName: "PT Tunas Antarnusa Muda",
        operationalName: "PO TAM",
        logoPath: "/logo-tam.png",
        address: "Jl. Raya Lintas Sumatera, Pool & Workshop Pusat PO TAM",
        phone: "(0761) 000-000",
        email: "gudang@potam.co.id",
        website: "https://potam.co.id",
        additionalInfo:
          "Divisi Logistik & Gudang Sparepart Armada Bus — PT Tunas Antarnusa Muda (PO TAM).",
      },
    });
  }

  // 2. Kategori Barang Bawaan (8 Kategori Wajib)
  const defaultCategories = [
    { name: "Volvo", codePrefix: "VLV", description: "Sparepart dan komponen armada bus Volvo" },
    { name: "Scania", codePrefix: "SCN", description: "Sparepart dan komponen armada bus Scania" },
    { name: "Hino", codePrefix: "HNO", description: "Sparepart dan komponen armada bus Hino" },
    { name: "Mercy", codePrefix: "MRC", description: "Sparepart dan komponen armada bus Mercedes-Benz" },
    { name: "Balting", codePrefix: "BLT", description: "Baut, mur, ring, dan perlengkapan pengikat (bolting)" },
    { name: "Ban", codePrefix: "BAN", description: "Ban luar, ban dalam, velg, dan perlengkapan roda" },
    { name: "Balon Suspensi", codePrefix: "BLS", description: "Air suspension / balon suspensi dan komponen angin" },
    { name: "Lahar", codePrefix: "LHR", description: "Bearing / lahar roda, mesin, dan transmisi" },
  ];

  for (const cat of defaultCategories) {
    await prisma.category.upsert({
      where: { name: cat.name },
      update: {},
      create: cat,
    });
  }

  // 3. Akun Pengguna Awal (4 Level Akses)
  const defaultUsers = [
    {
      username: "superadmin",
      email: "superadmin@potam.co.id",
      password: "Password123!",
      fullName: "Super Admin PO TAM",
      role: "SUPER_ADMIN",
    },
    {
      username: "admingudang",
      email: "gudang@potam.co.id",
      password: "Password123!",
      fullName: "Admin Gudang PO TAM",
      role: "ADMIN_GUDANG",
    },
    {
      username: "foreman",
      email: "foreman@potam.co.id",
      password: "Password123!",
      fullName: "Foreman Workshop PO TAM",
      role: "FOREMAN",
    },
    {
      username: "management",
      email: "management@potam.co.id",
      password: "Password123!",
      fullName: "Management PT Tunas Antarnusa Muda",
      role: "MANAGEMENT",
    },
  ];

  for (const u of defaultUsers) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    await prisma.user.upsert({
      where: { username: u.username },
      update: {},
      create: {
        username: u.username,
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        role: u.role,
        isActive: true,
      },
    });
  }

  // 4. Pengaturan Sistem Bawaan
  const defaultSettings = [
    { key: "item_code_prefix", value: "TAM" },
    { key: "default_min_stock", value: "5" },
    { key: "low_stock_alert_enabled", value: "true" },
    { key: "require_opname_approval", value: "true" },
  ];

  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  console.log("Inisialisasi selesai! Database bersih dari data dummy dan siap produksi.");
}

main()
  .catch((e) => {
    console.error("Gagal menjalankan seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
