import { Router } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../../src/lib/prisma";
import { requirePerm } from "../auth";
import { logActivity } from "../../src/lib/activity";
import { isValidRole } from "../../src/lib/rbac";

export const adminRouter = Router();

// ==================== REPORTS ====================
adminRouter.get("/reports", async (req, res) => {
  if (!(await requirePerm(req, res, "reports:view"))) return;
  try {
    const type = String(req.query.type || "stock");
    const startDate = req.query.startDate ? String(req.query.startDate) : null;
    const endDate = req.query.endDate ? String(req.query.endDate) : null;
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
    const search = String(req.query.search || "").trim().toLowerCase();
    const stockStatus = String(req.query.stockStatus || "all");
    const sourceId = req.query.sourceId ? String(req.query.sourceId) : null;
    const armadaId = req.query.armadaId ? String(req.query.armadaId) : null;
    const employeeId = req.query.employeeId ? String(req.query.employeeId) : null;
    const busUnitNo = String(req.query.busUnitNo || "").trim().toLowerCase();

    const dateFilter: Record<string, Date> = {};
    if (startDate) dateFilter.gte = new Date(`${startDate}T00:00:00`);
    if (endDate) dateFilter.lte = new Date(`${endDate}T23:59:59`);
    const hasDateFilter = Boolean(startDate || endDate);

    if (type === "stock") {
      const where: Record<string, unknown> = { isActive: true };
      if (categoryId && categoryId !== "all") { const cid = parseInt(categoryId, 10); if (!isNaN(cid)) where.categoryId = cid; }
      const items = await prisma.item.findMany({
        where,
        include: { category: { select: { name: true } }, stockBalance: { select: { quantity: true, updatedAt: true } } },
        orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
      });
      let rows = items.map((i) => {
        const qty = i.stockBalance?.quantity ?? 0;
        const status = qty <= 0 ? "Habis" : qty <= i.minStock ? "Menipis" : "Tersedia";
        return {
          id: i.id, code: i.code, name: i.name, category: i.category.name, brand: i.brand || "-",
          unit: i.unit, quantity: qty, minStock: i.minStock, status,
          lastSourceName: i.lastSourceName || "-", unitPrice: i.unitPrice ?? 0,
          totalValue: (i.unitPrice ?? 0) * qty, updatedAt: i.stockBalance?.updatedAt ?? i.updatedAt,
        };
      });
      if (hasDateFilter) {
        rows = rows.filter((r) => {
          const dt = new Date(r.updatedAt);
          if (dateFilter.gte && dt < dateFilter.gte) return false;
          if (dateFilter.lte && dt > dateFilter.lte) return false;
          return true;
        });
      }
      if (stockStatus !== "all") rows = rows.filter((r) => r.status.toLowerCase() === stockStatus.toLowerCase());
      if (search) rows = rows.filter((r) => r.name.toLowerCase().includes(search) || r.code.toLowerCase().includes(search));
      return res.json({
        type, rows,
        totals: { totalItems: rows.length, totalQuantity: rows.reduce((s, r) => s + r.quantity, 0), totalValue: rows.reduce((s, r) => s + r.totalValue, 0) },
      });
    }

    if (type === "stock_in") {
      const where: Record<string, unknown> = {};
      if (hasDateFilter) where.date = dateFilter;
      if (sourceId && sourceId !== "all") { const sid = parseInt(sourceId, 10); if (!isNaN(sid)) where.sourceId = sid; }
      if (categoryId && categoryId !== "all") { const cid = parseInt(categoryId, 10); if (!isNaN(cid)) where.item = { categoryId: cid }; }
      const records = await prisma.stockIn.findMany({
        where, orderBy: [{ date: "desc" }, { id: "desc" }],
        include: { item: { select: { code: true, name: true, unit: true, category: { select: { name: true } } } }, source: { select: { name: true } } },
      });
      let rows = records.map((r) => ({
        id: r.id, transactionNo: r.transactionNo, date: r.date, itemCode: r.item.code, itemName: r.item.name,
        category: r.item.category.name, quantity: r.quantity, unit: r.unit,
        sourceName: r.source?.name || r.sourceName || "-", supplierName: r.supplierName || "-",
        invoiceNo: r.invoiceNo || "-", unitPrice: r.unitPrice ?? 0, totalPrice: (r.unitPrice ?? 0) * r.quantity,
        receiverName: r.receiverName, notes: r.notes || "-",
      }));
      if (search) rows = rows.filter((r) => r.itemName.toLowerCase().includes(search) || r.itemCode.toLowerCase().includes(search) || r.transactionNo.toLowerCase().includes(search));
      return res.json({ type, rows, totals: { totalTransactions: rows.length, totalQuantity: rows.reduce((s, r) => s + r.quantity, 0) } });
    }

    if (type === "stock_out") {
      const where: Record<string, unknown> = {};
      if (hasDateFilter) where.date = dateFilter;
      if (armadaId && armadaId !== "all") { const aid = parseInt(armadaId, 10); if (!isNaN(aid)) where.armadaId = aid; }
      if (employeeId && employeeId !== "all") { const eid = parseInt(employeeId, 10); if (!isNaN(eid)) where.employeeId = eid; }
      if (categoryId && categoryId !== "all") { const cid = parseInt(categoryId, 10); if (!isNaN(cid)) where.item = { categoryId: cid }; }
      const records = await prisma.stockOut.findMany({
        where, orderBy: [{ date: "desc" }, { id: "desc" }],
        include: {
          item: { select: { code: true, name: true, unit: true, category: { select: { name: true } } } },
          armada: { select: { fleetName: true, plateNo: true, busType: true } },
        },
      });
      let rows = records.map((r) => ({
        id: r.id, transactionNo: r.transactionNo, date: r.date, itemCode: r.item.code, itemName: r.item.name,
        category: r.item.category.name, quantity: r.quantity, unit: r.unit, takerName: r.takerName,
        takerPosition: r.takerPosition || "-", division: r.division || "-",
        busUnitNo: r.armada ? (r.armada.plateNo ? `${r.armada.fleetName} (${r.armada.plateNo})` : r.armada.fleetName) : (r.busUnitNo || "-"),
        purpose: r.purpose, handoverOfficer: r.handoverOfficer, notes: r.notes || "-",
      }));
      if (busUnitNo) rows = rows.filter((r) => r.busUnitNo.toLowerCase().includes(busUnitNo));
      if (search) rows = rows.filter((r) => r.itemName.toLowerCase().includes(search) || r.itemCode.toLowerCase().includes(search) || r.takerName.toLowerCase().includes(search) || r.busUnitNo.toLowerCase().includes(search));
      return res.json({ type, rows, totals: { totalTransactions: rows.length, totalQuantity: rows.reduce((s, r) => s + r.quantity, 0) } });
    }

    const opWhere: Record<string, unknown> = {};
    if (hasDateFilter) opWhere.opnameDate = dateFilter;
    const opnames = await prisma.stockOpname.findMany({
      where: opWhere, orderBy: [{ opnameDate: "desc" }, { id: "desc" }],
      include: {
        approvedBy: { select: { fullName: true } },
        details: { include: { item: { select: { code: true, name: true, unit: true, category: { select: { id: true, name: true } } } } } },
      },
    });
    let rows: Array<Record<string, unknown>> = [];
    for (const op of opnames) {
      for (const d of op.details) {
        if (categoryId && categoryId !== "all" && d.item.category.id !== parseInt(categoryId, 10)) continue;
        rows.push({
          opnameNo: op.opnameNo, periodName: op.periodName, opnameDate: op.opnameDate,
          inspectorName: op.inspectorName, approvalStatus: op.status, approvedBy: op.approvedBy?.fullName || "-",
          itemCode: d.item.code, itemName: d.item.name, category: d.item.category.name, unit: d.item.unit,
          systemStock: d.systemStock, physicalStock: d.physicalStock, difference: d.difference,
          resultStatus: d.status, notes: d.notes || "-",
        });
      }
    }
    if (search) {
      rows = rows.filter((r) =>
        String(r.itemName).toLowerCase().includes(search) ||
        String(r.itemCode).toLowerCase().includes(search) ||
        String(r.opnameNo).toLowerCase().includes(search)
      );
    }
    res.json({ type: "opname", rows, totals: { totalRecords: rows.length } });
  } catch (err) {
    console.error("Reports error:", err);
    res.status(500).json({ error: "Gagal memuat data laporan." });
  }
});

// ==================== ACTIVITY LOGS (READ-ONLY) ====================
adminRouter.get("/activity-logs", async (req, res) => {
  if (!(await requirePerm(req, res, "activity_logs:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const moduleFilter = String(req.query.module || "all");
  const startDate = req.query.startDate ? String(req.query.startDate) : null;
  const endDate = req.query.endDate ? String(req.query.endDate) : null;
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(String(req.query.pageSize || "20"), 10) || 20));

  const where: Record<string, unknown> = {};
  if (moduleFilter !== "all") where.module = moduleFilter;
  if (startDate || endDate) {
    const df: Record<string, Date> = {};
    if (startDate) df.gte = new Date(`${startDate}T00:00:00`);
    if (endDate) df.lte = new Date(`${endDate}T23:59:59`);
    where.createdAt = df;
  }

  const allLogs = await prisma.activityLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 1000 });
  const filtered = search
    ? allLogs.filter((l) =>
        l.userName.toLowerCase().includes(search) ||
        l.action.toLowerCase().includes(search) ||
        l.module.toLowerCase().includes(search) ||
        l.description.toLowerCase().includes(search)
      )
    : allLogs;
  const total = filtered.length;
  res.json({
    logs: filtered.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

// ==================== COMPANY PROFILE ====================
adminRouter.get("/company-profile", async (_req, res) => {
  const profile = await prisma.companyProfile.findFirst();
  res.json({ profile });
});

adminRouter.put("/company-profile", async (req, res) => {
  const user = await requirePerm(req, res, "company_profile:manage");
  if (!user) return;
  const companyName = String(req.body.companyName || "").trim();
  const operationalName = String(req.body.operationalName || "").trim();
  if (!companyName || !operationalName) return res.status(400).json({ error: "Nama perusahaan & operasional wajib diisi." });

  const existing = await prisma.companyProfile.findFirst();
  const data = {
    companyName, operationalName,
    logoPath: req.body.logoPath ? String(req.body.logoPath).trim() : existing?.logoPath ?? "/logo-tam.svg",
    address: req.body.address ? String(req.body.address).trim() : null,
    phone: req.body.phone ? String(req.body.phone).trim() : null,
    email: req.body.email ? String(req.body.email).trim() : null,
    website: req.body.website ? String(req.body.website).trim() : null,
    additionalInfo: req.body.additionalInfo ? String(req.body.additionalInfo).trim() : null,
  };
  const profile = existing
    ? await prisma.companyProfile.update({ where: { id: existing.id }, data })
    : await prisma.companyProfile.create({ data });

  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "EDIT_PROFIL_PERUSAHAAN", module: "Profil Perusahaan", entityType: "CompanyProfile", entityId: profile.id,
    description: `Memperbarui profil perusahaan ${profile.companyName}.`,
  });
  res.json({ profile });
});

// ==================== USERS ====================
adminRouter.get("/users", async (req, res) => {
  if (!(await requirePerm(req, res, "users:manage"))) return;
  const users = await prisma.user.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    select: { id: true, username: true, email: true, fullName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  res.json({ users });
});

adminRouter.post("/users", async (req, res) => {
  const currentUser = await requirePerm(req, res, "users:manage");
  if (!currentUser) return;
  const username = String(req.body.username || "").trim().toLowerCase();
  const email = String(req.body.email || "").trim().toLowerCase();
  const fullName = String(req.body.fullName || "").trim();
  const password = String(req.body.password || "");
  const role = String(req.body.role || "ADMIN_GUDANG");

  if (!username || !email || !fullName || password.length < 6 || !isValidRole(role)) {
    return res.status(400).json({ error: "Data pengguna tidak valid (password min 6 karakter)." });
  }
  const exists = await prisma.user.findFirst({ where: { OR: [{ username }, { email }] } });
  if (exists) return res.status(409).json({ error: "Username atau email sudah terdaftar." });

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await prisma.user.create({
    data: { username, email, fullName, passwordHash, role, isActive: true },
    select: { id: true, username: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
  });
  await logActivity({
    userId: currentUser.id, userName: currentUser.fullName, userRole: currentUser.role,
    action: "TAMBAH_PENGGUNA", module: "Manajemen Pengguna", entityType: "User", entityId: created.id,
    description: `Menambahkan pengguna: ${created.fullName} (${created.role}).`,
  });
  res.status(201).json({ user: created });
});

adminRouter.put("/users/:id", async (req, res) => {
  const currentUser = await requirePerm(req, res, "users:manage");
  if (!currentUser) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const data: Record<string, unknown> = {};
  if (req.body.fullName !== undefined) data.fullName = String(req.body.fullName).trim();
  if (req.body.email !== undefined) data.email = String(req.body.email).trim().toLowerCase();
  if (req.body.role !== undefined) {
    if (!isValidRole(String(req.body.role))) return res.status(400).json({ error: "Role tidak valid." });
    data.role = String(req.body.role);
  }
  if (req.body.isActive !== undefined) {
    if (id === currentUser.id && req.body.isActive === false) {
      return res.status(400).json({ error: "Tidak dapat menonaktifkan akun sendiri." });
    }
    data.isActive = Boolean(req.body.isActive);
  }
  if (req.body.password && String(req.body.password).trim().length > 0) {
    if (String(req.body.password).length < 6) return res.status(400).json({ error: "Password min 6 karakter." });
    data.passwordHash = await bcrypt.hash(String(req.body.password), 10);
  }

  const updated = await prisma.user.update({
    where: { id }, data,
    select: { id: true, username: true, email: true, fullName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
  });
  await logActivity({
    userId: currentUser.id, userName: currentUser.fullName, userRole: currentUser.role,
    action: "EDIT_PENGGUNA", module: "Manajemen Pengguna", entityType: "User", entityId: updated.id,
    description: `Memperbarui pengguna ${updated.fullName} (${updated.role}).`,
  });
  res.json({ user: updated });
});

// ==================== SETTINGS & BACKUP ====================
adminRouter.get("/settings", async (req, res) => {
  if (!(await requirePerm(req, res, "settings:manage"))) return;
  const rows = await prisma.systemSetting.findMany();
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  const stats = {
    users: await prisma.user.count(),
    categories: await prisma.category.count({ where: { isActive: true } }),
    items: await prisma.item.count({ where: { isActive: true } }),
    stockIn: await prisma.stockIn.count(),
    stockOut: await prisma.stockOut.count(),
    opnames: await prisma.stockOpname.count(),
    logs: await prisma.activityLog.count(),
  };
  res.json({ settings, stats });
});

adminRouter.put("/settings", async (req, res) => {
  const user = await requirePerm(req, res, "settings:manage");
  if (!user) return;
  const entries = Object.entries(req.body.settings || {}) as Array<[string, unknown]>;
  for (const [key, val] of entries) {
    await prisma.systemSetting.upsert({ where: { key }, update: { value: String(val ?? "") }, create: { key, value: String(val ?? "") } });
  }
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "UBAH_PENGATURAN", module: "Pengaturan", description: "Memperbarui pengaturan sistem.",
  });
  res.json({ message: "Pengaturan berhasil disimpan." });
});

adminRouter.get("/settings/backup", async (req, res) => {
  const user = await requirePerm(req, res, "settings:manage");
  if (!user) return;
  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: user.fullName,
    application: "TAM WAREHOUSE MANAGEMENT SYSTEM - PT Tunas Antarnusa Muda (PO TAM)",
    data: {
      companyProfile: await prisma.companyProfile.findMany(),
      categories: await prisma.category.findMany(),
      items: await prisma.item.findMany(),
      stockBalances: await prisma.stockBalance.findMany(),
      armada: await prisma.armada.findMany(),
      employees: await prisma.employee.findMany(),
      suppliers: await prisma.supplier.findMany(),
      stockSources: await prisma.stockSource.findMany(),
      stockIn: await prisma.stockIn.findMany(),
      stockOut: await prisma.stockOut.findMany(),
      stockOpname: await prisma.stockOpname.findMany({ include: { details: true } }),
      activityLogs: await prisma.activityLog.findMany(),
      systemSettings: await prisma.systemSetting.findMany(),
    },
  };
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "BACKUP_DATABASE", module: "Pengaturan", description: "Mengunduh arsip backup database lengkap.",
  });
  const dateTag = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", `attachment; filename="backup-tam-wms-${dateTag}.json"`);
  res.send(JSON.stringify(backup, null, 2));
});
