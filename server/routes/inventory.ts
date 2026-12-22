import { Router } from "express";
import { prisma } from "../../src/lib/prisma";
import { requirePerm } from "../auth";
import { logActivity } from "../../src/lib/activity";
import {
  generateItemCode,
  generateStockInNo,
  generateStockOutNo,
  generateOpnameNo,
  generateArmadaCode,
  generateEmployeeCode,
  generateSourceCode,
} from "../../src/lib/codes";

export const inventoryRouter = Router();

// ==================== DASHBOARD ====================
inventoryRouter.get("/dashboard", async (req, res) => {
  const user = await requirePerm(req, res, "dashboard:view");
  if (!user) return;
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [
      items,
      categories,
      monthStockInAgg,
      monthStockOutAgg,
      recentStockIn,
      recentStockOut,
      recentActivities,
      stockIns6m,
      stockOuts6m,
      pendingOpnames,
    ] = await Promise.all([
      prisma.item.findMany({
        where: { isActive: true },
        include: {
          category: { select: { id: true, name: true } },
          stockBalance: { select: { quantity: true } },
        },
      }),
      prisma.category.findMany({ where: { isActive: true } }),
      prisma.stockIn.aggregate({
        where: { date: { gte: startOfMonth } },
        _sum: { quantity: true },
        _count: { id: true },
      }),
      prisma.stockOut.aggregate({
        where: { date: { gte: startOfMonth } },
        _sum: { quantity: true },
        _count: { id: true },
      }),
      prisma.stockIn.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      }),
      prisma.stockOut.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      }),
      prisma.activityLog.findMany({ take: 10, orderBy: { createdAt: "desc" } }),
      prisma.stockIn.findMany({
        where: { date: { gte: sixMonthsAgo } },
        select: { date: true, quantity: true },
      }),
      prisma.stockOut.findMany({
        where: { date: { gte: sixMonthsAgo } },
        include: { item: { select: { id: true, name: true, code: true, unit: true } } },
      }),
      prisma.stockOpname.count({ where: { status: "MENUNGGU_PERSETUJUAN" } }),
    ]);

    let totalStock = 0;
    const lowStockItems: Array<{
      id: number; code: string; name: string; category: string; stock: number; minStock: number; unit: string;
    }> = [];
    const outOfStockItems: typeof lowStockItems = [];
    const stockByCategoryMap = new Map<string, number>();
    for (const cat of categories) stockByCategoryMap.set(cat.name, 0);

    for (const item of items) {
      const qty = item.stockBalance?.quantity ?? 0;
      totalStock += qty;
      const catName = item.category.name;
      stockByCategoryMap.set(catName, (stockByCategoryMap.get(catName) ?? 0) + qty);

      const entry = {
        id: item.id, code: item.code, name: item.name, category: catName,
        stock: qty, minStock: item.minStock, unit: item.unit,
      };
      if (qty <= 0) outOfStockItems.push(entry);
      else if (qty <= item.minStock) lowStockItems.push(entry);
    }

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    const monthlySeries: Array<{ month: string; key: string; masuk: number; keluar: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthlySeries.push({ month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`, key, masuk: 0, keluar: 0 });
    }
    const monthlyMap = new Map(monthlySeries.map((m) => [m.key, m]));
    for (const si of stockIns6m) {
      const d = new Date(si.date);
      const b = monthlyMap.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
      if (b) b.masuk += si.quantity;
    }
    for (const so of stockOuts6m) {
      const d = new Date(so.date);
      const b = monthlyMap.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
      if (b) b.keluar += so.quantity;
    }

    const usageMap = new Map<number, { name: string; code: string; unit: string; totalUsed: number }>();
    for (const so of stockOuts6m) {
      const ex = usageMap.get(so.itemId);
      if (ex) ex.totalUsed += so.quantity;
      else usageMap.set(so.itemId, { name: so.item.name, code: so.item.code, unit: so.item.unit, totalUsed: so.quantity });
    }

    res.json({
      summary: {
        totalItemTypes: items.length,
        totalStock,
        monthStockIn: monthStockInAgg._sum.quantity ?? 0,
        monthStockInCount: monthStockInAgg._count.id ?? 0,
        monthStockOut: monthStockOutAgg._sum.quantity ?? 0,
        monthStockOutCount: monthStockOutAgg._count.id ?? 0,
        lowStockCount: lowStockItems.length,
        outOfStockCount: outOfStockItems.length,
        totalCategories: categories.length,
        pendingOpnames,
      },
      charts: {
        monthlyFlow: monthlySeries,
        topSpareparts: Array.from(usageMap.values()).sort((a, b) => b.totalUsed - a.totalUsed).slice(0, 8),
        stockByCategory: Array.from(stockByCategoryMap.entries()).map(([category, total]) => ({ category, total })),
      },
      notifications: {
        lowStockItems: lowStockItems.slice(0, 10),
        outOfStockItems: outOfStockItems.slice(0, 10),
        recentStockIn,
        recentStockOut,
      },
      recentActivities,
    });
  } catch (err) {
    console.error("Dashboard error:", err);
    res.status(500).json({ error: "Gagal memuat data dashboard." });
  }
});

// ==================== CATEGORIES ====================
inventoryRouter.get("/categories", async (req, res) => {
  if (!(await requirePerm(req, res, "items:view"))) return;
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    include: { _count: { select: { items: { where: { isActive: true } } } } },
  });
  res.json({ categories });
});

inventoryRouter.post("/categories", async (req, res) => {
  const user = await requirePerm(req, res, "categories:manage");
  if (!user) return;
  try {
    const name = String(req.body.name || "").trim();
    const codePrefix = String(req.body.codePrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    const description = req.body.description ? String(req.body.description).trim() : null;
    if (!name) return res.status(400).json({ error: "Nama kategori wajib diisi." });
    const finalPrefix = codePrefix || name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 3) || "KAT";

    const existing = await prisma.category.findUnique({ where: { name } });
    if (existing) {
      if (!existing.isActive) {
        const reactivated = await prisma.category.update({
          where: { id: existing.id },
          data: { isActive: true, codePrefix: finalPrefix, description },
        });
        return res.status(201).json({ category: reactivated });
      }
      return res.status(409).json({ error: "Kategori dengan nama tersebut sudah ada." });
    }

    const category = await prisma.category.create({ data: { name, codePrefix: finalPrefix, description } });
    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "TAMBAH_KATEGORI", module: "Kategori Barang", entityType: "Category", entityId: category.id,
      description: `Menambahkan kategori barang baru: ${category.name} (${category.codePrefix}).`,
    });
    res.status(201).json({ category });
  } catch (err) {
    console.error("Create category error:", err);
    res.status(500).json({ error: "Gagal menambahkan kategori." });
  }
});

inventoryRouter.put("/categories/:id", async (req, res) => {
  const user = await requirePerm(req, res, "categories:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });
  try {
    const name = String(req.body.name || "").trim();
    const codePrefix = String(req.body.codePrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    const description = req.body.description ? String(req.body.description).trim() : null;
    if (!name) return res.status(400).json({ error: "Nama kategori wajib diisi." });

    const updated = await prisma.category.update({
      where: { id },
      data: { name, ...(codePrefix ? { codePrefix } : {}), description },
    });
    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "EDIT_KATEGORI", module: "Kategori Barang", entityType: "Category", entityId: updated.id,
      description: `Memperbarui kategori barang: ${updated.name}.`,
    });
    res.json({ category: updated });
  } catch {
    res.status(500).json({ error: "Gagal memperbarui kategori." });
  }
});

inventoryRouter.delete("/categories/:id", async (req, res) => {
  const user = await requirePerm(req, res, "categories:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const itemCount = await prisma.item.count({ where: { categoryId: id, isActive: true } });
  if (itemCount > 0) {
    return res.status(400).json({ error: `Kategori masih digunakan oleh ${itemCount} barang.` });
  }
  const deleted = await prisma.category.update({ where: { id }, data: { isActive: false } });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "HAPUS_KATEGORI", module: "Kategori Barang", entityType: "Category", entityId: deleted.id,
    description: `Menonaktifkan kategori barang: ${deleted.name}.`,
  });
  res.json({ message: "Kategori berhasil dihapus." });
});

// ==================== ITEMS (REKAP BULANAN) ====================
inventoryRouter.get("/items", async (req, res) => {
  if (!(await requirePerm(req, res, "items:view"))) return;
  try {
    const search = String(req.query.search || "").trim().toLowerCase();
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
    const status = String(req.query.status || "all");
    const sortBy = String(req.query.sortBy || "name");
    const sortDir = req.query.sortDir === "desc" ? "desc" : "asc";
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.pageSize || "15"), 10) || 15));
    const all = req.query.all === "true";

    const now = new Date();
    const monthParam = req.query.month ? String(req.query.month) : null;
    let year = now.getFullYear();
    let monthIndex = now.getMonth();
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [yStr, mStr] = monthParam.split("-");
      year = parseInt(yStr, 10);
      monthIndex = parseInt(mStr, 10) - 1;
    }
    const monthStart = new Date(year, monthIndex, 1, 0, 0, 0, 0);
    const monthEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);

    const where: Record<string, unknown> = { isActive: true };
    if (categoryId && categoryId !== "all") {
      const cid = parseInt(categoryId, 10);
      if (!isNaN(cid)) where.categoryId = cid;
    }

    const [rawItems, stockInsFromStart, stockOutsFromStart] = await Promise.all([
      prisma.item.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, codePrefix: true } },
          stockBalance: { select: { quantity: true, updatedAt: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.stockIn.findMany({
        where: { date: { gte: monthStart } },
        select: { itemId: true, quantity: true, date: true },
      }),
      prisma.stockOut.findMany({
        where: { date: { gte: monthStart } },
        select: { itemId: true, quantity: true, date: true },
      }),
    ]);

    const monthInMap = new Map<number, number>();
    const afterInMap = new Map<number, number>();
    for (const si of stockInsFromStart) {
      if (si.date <= monthEnd) monthInMap.set(si.itemId, (monthInMap.get(si.itemId) ?? 0) + si.quantity);
      else afterInMap.set(si.itemId, (afterInMap.get(si.itemId) ?? 0) + si.quantity);
    }

    const monthOutMap = new Map<number, number>();
    const afterOutMap = new Map<number, number>();
    for (const so of stockOutsFromStart) {
      if (so.date <= monthEnd) monthOutMap.set(so.itemId, (monthOutMap.get(so.itemId) ?? 0) + so.quantity);
      else afterOutMap.set(so.itemId, (afterOutMap.get(so.itemId) ?? 0) + so.quantity);
    }

    let mapped = rawItems.map((item) => {
      const quantity = item.stockBalance?.quantity ?? 0;
      const monthIn = monthInMap.get(item.id) ?? 0;
      const monthOut = monthOutMap.get(item.id) ?? 0;
      const afterIn = afterInMap.get(item.id) ?? 0;
      const afterOut = afterOutMap.get(item.id) ?? 0;
      const closingStock = Math.max(0, quantity - afterIn + afterOut);
      const openingStock = Math.max(0, closingStock - monthIn + monthOut);
      const stockStatus = quantity <= 0 ? "habis" : quantity <= item.minStock ? "menipis" : "tersedia";
      return {
        ...item,
        quantity, openingStock, monthIn, monthOut, closingStock, stockStatus,
        lastUpdatedAt: item.stockBalance?.updatedAt ?? item.updatedAt,
      };
    });

    if (search) {
      mapped = mapped.filter(
        (i) =>
          i.name.toLowerCase().includes(search) ||
          i.code.toLowerCase().includes(search) ||
          (i.brand && i.brand.toLowerCase().includes(search))
      );
    }
    if (status !== "all") mapped = mapped.filter((i) => i.stockStatus === status);

    mapped.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "stock") cmp = a.quantity - b.quantity;
      else if (sortBy === "updatedAt") cmp = new Date(a.lastUpdatedAt).getTime() - new Date(b.lastUpdatedAt).getTime();
      else if (sortBy === "code") cmp = a.code.localeCompare(b.code);
      else cmp = a.name.localeCompare(b.name);
      return sortDir === "desc" ? -cmp : cmp;
    });

    const total = mapped.length;
    const paginated = all ? mapped : mapped.slice((page - 1) * pageSize, page * pageSize);
    res.json({
      items: paginated,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
  } catch (err) {
    console.error("GET items error:", err);
    res.status(500).json({ error: "Gagal mengambil data barang." });
  }
});

inventoryRouter.post("/items", async (req, res) => {
  const user = await requirePerm(req, res, "items:manage");
  if (!user) return;
  try {
    const body = req.body;
    const name = String(body.name || "").trim();
    const categoryId = parseInt(String(body.categoryId || ""), 10);
    const brand = body.brand ? String(body.brand).trim() : null;
    const specification = body.specification ? String(body.specification).trim() : null;
    const unit = String(body.unit || "pcs").trim();
    const initialStock = Math.max(0, parseInt(String(body.initialStock ?? 0), 10) || 0);
    const minStock = Math.max(0, parseInt(String(body.minStock ?? 5), 10) || 0);
    const lastSourceName = body.lastSourceName ? String(body.lastSourceName).trim() : null;
    const unitPrice = body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null;

    if (!name) return res.status(400).json({ error: "Nama barang wajib diisi." });
    if (isNaN(categoryId)) return res.status(400).json({ error: "Kategori barang wajib dipilih." });

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category || !category.isActive) return res.status(404).json({ error: "Kategori tidak ditemukan." });

    const code = await generateItemCode(categoryId);
    const item = await prisma.$transaction(async (tx) => {
      const created = await tx.item.create({
        data: { code, name, categoryId, brand, specification, unit, minStock, lastSourceName, unitPrice },
        include: { category: true },
      });
      await tx.stockBalance.create({ data: { itemId: created.id, quantity: initialStock } });
      return created;
    });

    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "TAMBAH_BARANG", module: "Stok Barang", entityType: "Item", entityId: item.id,
      description: `Menambahkan barang baru ${item.code} - ${item.name} (Stok Awal: ${initialStock} ${item.unit}).`,
    });
    res.status(201).json({ item: { ...item, quantity: initialStock } });
  } catch (err) {
    console.error("POST item error:", err);
    res.status(500).json({ error: "Gagal menambahkan barang baru." });
  }
});

inventoryRouter.get("/items/:id", async (req, res) => {
  if (!(await requirePerm(req, res, "items:view"))) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID barang tidak valid." });

  const item = await prisma.item.findUnique({
    where: { id },
    include: {
      category: true,
      stockBalance: true,
      stockIns: { orderBy: { date: "desc" }, take: 50, include: { source: { select: { name: true, sourceType: true } } } },
      stockOuts: { orderBy: { date: "desc" }, take: 50, include: { employee: { select: { fullName: true, position: true, division: true } } } },
    },
  });
  if (!item) return res.status(404).json({ error: "Barang tidak ditemukan." });
  res.json({ item: { ...item, quantity: item.stockBalance?.quantity ?? 0 } });
});

inventoryRouter.put("/items/:id", async (req, res) => {
  const user = await requirePerm(req, res, "items:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  try {
    const body = req.body;
    const name = String(body.name || "").trim();
    const categoryId = parseInt(String(body.categoryId || ""), 10);
    if (!name || isNaN(categoryId)) return res.status(400).json({ error: "Nama barang dan kategori wajib diisi." });

    const updated = await prisma.$transaction(async (tx) => {
      const item = await tx.item.update({
        where: { id },
        data: {
          name,
          categoryId,
          brand: body.brand ? String(body.brand).trim() : null,
          specification: body.specification ? String(body.specification).trim() : null,
          unit: String(body.unit || "pcs").trim(),
          minStock: Math.max(0, parseInt(String(body.minStock ?? 5), 10) || 0),
          lastSourceName: body.lastSourceName ? String(body.lastSourceName).trim() : null,
          unitPrice: body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null,
        },
        include: { category: true, stockBalance: true },
      });

      if (user.role === "SUPER_ADMIN" && body.directStockAdjustment !== undefined && body.directStockAdjustment !== null && body.directStockAdjustment !== "") {
        const newQty = Math.max(0, parseInt(String(body.directStockAdjustment), 10));
        if (!isNaN(newQty)) {
          await tx.stockBalance.upsert({
            where: { itemId: id },
            update: { quantity: newQty },
            create: { itemId: id, quantity: newQty },
          });
        }
      }
      return item;
    });

    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "EDIT_BARANG", module: "Stok Barang", entityType: "Item", entityId: updated.id,
      description: `Memperbarui data barang ${updated.code} - ${updated.name}.`,
    });
    res.json({ item: updated });
  } catch {
    res.status(500).json({ error: "Gagal memperbarui data barang." });
  }
});

inventoryRouter.delete("/items/:id", async (req, res) => {
  const user = await requirePerm(req, res, "items:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const item = await prisma.item.findUnique({ where: { id } });
  if (!item) return res.status(404).json({ error: "Barang tidak ditemukan." });

  await prisma.item.update({ where: { id }, data: { isActive: false } });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "HAPUS_BARANG", module: "Stok Barang", entityType: "Item", entityId: item.id,
    description: `Menghapus barang ${item.code} - ${item.name}.`,
  });
  res.json({ message: "Barang berhasil dihapus." });
});

// ==================== STOCK IN ====================
inventoryRouter.get("/stock-in", async (req, res) => {
  if (!(await requirePerm(req, res, "stock_in:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
  const sourceId = req.query.sourceId ? String(req.query.sourceId) : null;
  const startDate = req.query.startDate ? String(req.query.startDate) : null;
  const endDate = req.query.endDate ? String(req.query.endDate) : null;
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.pageSize || "15"), 10) || 15));

  const where: Record<string, unknown> = {};
  if (sourceId && sourceId !== "all") { const sid = parseInt(sourceId, 10); if (!isNaN(sid)) where.sourceId = sid; }
  if (startDate || endDate) {
    const df: Record<string, Date> = {};
    if (startDate) df.gte = new Date(`${startDate}T00:00:00`);
    if (endDate) df.lte = new Date(`${endDate}T23:59:59`);
    where.date = df;
  }
  if (categoryId && categoryId !== "all") { const cid = parseInt(categoryId, 10); if (!isNaN(cid)) where.item = { categoryId: cid }; }

  const records = await prisma.stockIn.findMany({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      item: { select: { id: true, code: true, name: true, unit: true, category: { select: { id: true, name: true } } } },
      source: { select: { id: true, code: true, name: true, sourceType: true } },
      createdBy: { select: { id: true, fullName: true } },
    },
  });

  const filtered = search
    ? records.filter((r) =>
        r.transactionNo.toLowerCase().includes(search) ||
        r.item.name.toLowerCase().includes(search) ||
        r.item.code.toLowerCase().includes(search) ||
        (r.supplierName && r.supplierName.toLowerCase().includes(search)) ||
        (r.invoiceNo && r.invoiceNo.toLowerCase().includes(search)) ||
        r.receiverName.toLowerCase().includes(search)
      )
    : records;

  const total = filtered.length;
  res.json({
    records: filtered.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

inventoryRouter.post("/stock-in", async (req, res) => {
  const user = await requirePerm(req, res, "stock_in:create");
  if (!user) return;
  try {
    const body = req.body;
    const itemId = parseInt(String(body.itemId || ""), 10);
    const quantity = parseInt(String(body.quantity || ""), 10);
    const dateStr = String(body.date || "");
    const sourceId = body.sourceId ? parseInt(String(body.sourceId), 10) : null;
    const invoiceNo = body.invoiceNo ? String(body.invoiceNo).trim() : null;
    const unitPrice = body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null;
    const receiverName = String(body.receiverName || user.fullName).trim();
    const notes = body.notes ? String(body.notes).trim() : null;
    const attachmentPath = body.attachmentPath ? String(body.attachmentPath).trim() : null;
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;

    if (isNaN(itemId)) return res.status(400).json({ error: "Barang wajib dipilih." });
    if (isNaN(quantity) || quantity <= 0) return res.status(400).json({ error: "Jumlah barang masuk harus lebih dari 0." });
    if (!dateStr) return res.status(400).json({ error: "Tanggal barang masuk wajib diisi." });

    if (idempotencyKey) {
      const existingTx = await prisma.stockIn.findUnique({ where: { idempotencyKey } });
      if (existingTx) return res.json({ record: existingTx, deduplicated: true });
    }

    const item = await prisma.item.findUnique({ where: { id: itemId }, include: { category: true } });
    if (!item || !item.isActive) return res.status(404).json({ error: "Barang tidak ditemukan." });

    let sourceName: string | null = body.sourceName ? String(body.sourceName).trim() : null;
    let supplierName: string | null = body.supplierName ? String(body.supplierName).trim() : null;
    if (sourceId && !isNaN(sourceId)) {
      const src = await prisma.stockSource.findUnique({ where: { id: sourceId } });
      if (src) {
        sourceName = src.name;
        supplierName = src.supplierName || src.name;
      }
    }

    const transactionNo = await generateStockInNo();
    const txDate = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`);

    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.stockIn.create({
        data: {
          transactionNo, date: txDate, itemId: item.id, quantity, unit: item.unit,
          sourceId: sourceId && !isNaN(sourceId) ? sourceId : null,
          sourceName, supplierName, invoiceNo, unitPrice, receiverName, notes, attachmentPath, idempotencyKey,
          createdById: user.id,
        },
        include: { item: { include: { category: true } }, source: true },
      });

      const balance = await tx.stockBalance.upsert({
        where: { itemId: item.id },
        update: { quantity: { increment: quantity } },
        create: { itemId: item.id, quantity },
      });

      await tx.item.update({
        where: { id: item.id },
        data: {
          ...(sourceName || supplierName ? { lastSourceName: sourceName || supplierName } : {}),
          ...(unitPrice !== null ? { unitPrice } : {}),
        },
      });
      return { record, newBalance: balance.quantity };
    });

    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "BARANG_MASUK", module: "Barang Masuk", entityType: "StockIn", entityId: result.record.id,
      description: `Transaksi masuk ${result.record.transactionNo}: +${quantity} ${item.unit} ${item.code} (${item.name}). Stok baru: ${result.newBalance}.`,
    });
    res.status(201).json(result);
  } catch (err) {
    console.error("POST stock-in error:", err);
    res.status(500).json({ error: "Gagal menyimpan transaksi barang masuk." });
  }
});

// ==================== STOCK OUT ====================
inventoryRouter.get("/stock-out", async (req, res) => {
  if (!(await requirePerm(req, res, "stock_out:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
  const armadaId = req.query.armadaId ? String(req.query.armadaId) : null;
  const employeeId = req.query.employeeId ? String(req.query.employeeId) : null;
  const startDate = req.query.startDate ? String(req.query.startDate) : null;
  const endDate = req.query.endDate ? String(req.query.endDate) : null;
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(String(req.query.pageSize || "15"), 10) || 15));

  const where: Record<string, unknown> = {};
  if (armadaId && armadaId !== "all") { const aid = parseInt(armadaId, 10); if (!isNaN(aid)) where.armadaId = aid; }
  if (employeeId && employeeId !== "all") { const eid = parseInt(employeeId, 10); if (!isNaN(eid)) where.employeeId = eid; }
  if (startDate || endDate) {
    const df: Record<string, Date> = {};
    if (startDate) df.gte = new Date(`${startDate}T00:00:00`);
    if (endDate) df.lte = new Date(`${endDate}T23:59:59`);
    where.date = df;
  }
  if (categoryId && categoryId !== "all") { const cid = parseInt(categoryId, 10); if (!isNaN(cid)) where.item = { categoryId: cid }; }

  const records = await prisma.stockOut.findMany({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      item: { select: { id: true, code: true, name: true, unit: true, category: { select: { id: true, name: true } } } },
      armada: { select: { id: true, code: true, fleetName: true, plateNo: true, busType: true, division: true } },
      employee: { select: { id: true, code: true, fullName: true, position: true, division: true } },
      createdBy: { select: { id: true, fullName: true } },
    },
  });

  const filtered = search
    ? records.filter((r) =>
        r.transactionNo.toLowerCase().includes(search) ||
        r.item.name.toLowerCase().includes(search) ||
        r.item.code.toLowerCase().includes(search) ||
        r.takerName.toLowerCase().includes(search) ||
        (r.busUnitNo && r.busUnitNo.toLowerCase().includes(search)) ||
        (r.armada && r.armada.fleetName.toLowerCase().includes(search)) ||
        (r.armada?.plateNo && r.armada.plateNo.toLowerCase().includes(search)) ||
        r.purpose.toLowerCase().includes(search)
      )
    : records;

  const total = filtered.length;
  res.json({
    records: filtered.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

inventoryRouter.post("/stock-out", async (req, res) => {
  const user = await requirePerm(req, res, "stock_out:create");
  if (!user) return;
  try {
    const body = req.body;
    const itemId = parseInt(String(body.itemId || ""), 10);
    const quantity = parseInt(String(body.quantity || ""), 10);
    const dateStr = String(body.date || "");
    const armadaId = body.armadaId ? parseInt(String(body.armadaId), 10) : null;
    const employeeId = body.employeeId ? parseInt(String(body.employeeId), 10) : null;
    let takerName = String(body.takerName || "").trim();
    let takerPosition = body.takerPosition ? String(body.takerPosition).trim() : null;
    let division = body.division ? String(body.division).trim() : null;
    let busUnitNo = body.busUnitNo ? String(body.busUnitNo).trim() : null;
    const purpose = String(body.purpose || "").trim();
    const handoverOfficer = String(body.handoverOfficer || user.fullName).trim();
    const notes = body.notes ? String(body.notes).trim() : null;
    const attachmentPath = body.attachmentPath ? String(body.attachmentPath).trim() : null;
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;

    if (isNaN(itemId)) return res.status(400).json({ error: "Barang wajib dipilih." });
    if (isNaN(quantity) || quantity <= 0) return res.status(400).json({ error: "Jumlah barang keluar harus lebih dari 0." });
    if (!dateStr || !purpose) return res.status(400).json({ error: "Tanggal dan keperluan wajib diisi." });

    // Deteksi otomatis nama armada, plat nomor, tipe bus, dan PIC dari Data Armada
    if (armadaId && !isNaN(armadaId)) {
      const arm = await prisma.armada.findUnique({ where: { id: armadaId } });
      if (arm) {
        busUnitNo = arm.plateNo ? `${arm.fleetName} (${arm.plateNo})` : arm.fleetName;
        if (!division && arm.division) division = arm.division;
        if (!takerPosition && arm.busType) takerPosition = arm.busType;
        if (!takerName) takerName = arm.picName || arm.fleetName;
      }
    }

    if (employeeId && !isNaN(employeeId)) {
      const emp = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (emp) { takerName = emp.fullName; takerPosition = emp.position; division = emp.division; }
    }
    if (!busUnitNo && !takerName) return res.status(400).json({ error: "Armada wajib dipilih." });
    if (!takerName) takerName = busUnitNo || "Workshop";

    if (idempotencyKey) {
      const existingTx = await prisma.stockOut.findUnique({ where: { idempotencyKey } });
      if (existingTx) return res.json({ record: existingTx, deduplicated: true });
    }

    const item = await prisma.item.findUnique({ where: { id: itemId }, include: { stockBalance: true, category: true } });
    if (!item || !item.isActive) return res.status(404).json({ error: "Barang tidak ditemukan." });

    const transactionNo = await generateStockOutNo();
    const txDate = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`);

    const result = await prisma.$transaction(async (tx) => {
      const currentBalance = await tx.stockBalance.findUnique({ where: { itemId: item.id } });
      const available = currentBalance?.quantity ?? 0;
      if (quantity > available) {
        throw new Error(`STOK_TIDAK_CUKUP:Stok tidak mencukupi. Tersedia: ${available} ${item.unit}, diminta: ${quantity} ${item.unit}.`);
      }

      const updatedBalance = await tx.stockBalance.update({
        where: { itemId: item.id },
        data: { quantity: { decrement: quantity } },
      });

      const record = await tx.stockOut.create({
        data: {
          transactionNo, date: txDate, itemId: item.id, quantity, unit: item.unit,
          armadaId: armadaId && !isNaN(armadaId) ? armadaId : null,
          employeeId: employeeId && !isNaN(employeeId) ? employeeId : null,
          takerName, takerPosition, division, busUnitNo, purpose, handoverOfficer, notes, attachmentPath, idempotencyKey,
          createdById: user.id,
        },
        include: { item: { include: { category: true } }, armada: true, employee: true },
      });
      return { record, newBalance: updatedBalance.quantity };
    });

    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "BARANG_KELUAR", module: "Barang Keluar", entityType: "StockOut", entityId: result.record.id,
      description: `Transaksi keluar ${result.record.transactionNo}: -${quantity} ${item.unit} ${item.code} (${item.name}) untuk armada ${busUnitNo || takerName}. Sisa: ${result.newBalance}.`,
    });
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("STOK_TIDAK_CUKUP:")) {
      return res.status(400).json({ error: err.message.replace("STOK_TIDAK_CUKUP:", "") });
    }
    console.error("POST stock-out error:", err);
    res.status(500).json({ error: "Gagal menyimpan transaksi barang keluar." });
  }
});

// ==================== ARMADA (DATA ARMADA BUS) ====================
inventoryRouter.get("/armada", async (req, res) => {
  if (!(await requirePerm(req, res, "employees:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const status = String(req.query.status || "all");
  const where: Record<string, unknown> = {};
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;

  const armadas = await prisma.armada.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { fleetName: "asc" }],
    include: { _count: { select: { stockOuts: true } } },
  });
  const filtered = search
    ? armadas.filter((a) =>
        a.fleetName.toLowerCase().includes(search) ||
        a.code.toLowerCase().includes(search) ||
        (a.plateNo && a.plateNo.toLowerCase().includes(search)) ||
        (a.busType && a.busType.toLowerCase().includes(search)) ||
        (a.division && a.division.toLowerCase().includes(search)) ||
        (a.picName && a.picName.toLowerCase().includes(search))
      )
    : armadas;
  res.json({ armadas: filtered });
});

inventoryRouter.post("/armada", async (req, res) => {
  const user = await requirePerm(req, res, "employees:manage");
  if (!user) return;
  const fleetName = String(req.body.fleetName || "").trim();
  if (!fleetName) return res.status(400).json({ error: "Nama armada / nomor lambung wajib diisi." });

  const code = await generateArmadaCode();
  const armada = await prisma.armada.create({
    data: {
      code,
      fleetName,
      plateNo: req.body.plateNo ? String(req.body.plateNo).trim().toUpperCase() : null,
      busType: req.body.busType ? String(req.body.busType).trim() : null,
      division: req.body.division ? String(req.body.division).trim() : null,
      picName: req.body.picName ? String(req.body.picName).trim() : null,
      phone: req.body.phone ? String(req.body.phone).trim() : null,
      notes: req.body.notes ? String(req.body.notes).trim() : null,
      isActive: true,
    },
  });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_ARMADA", module: "Data Armada", entityType: "Armada", entityId: armada.id,
    description: `Menambahkan data armada baru: ${armada.code} - ${armada.fleetName}${armada.plateNo ? ` (${armada.plateNo})` : ""}.`,
  });
  res.status(201).json({ armada });
});

inventoryRouter.get("/armada/:id", async (req, res) => {
  if (!(await requirePerm(req, res, "employees:view"))) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });
  const armada = await prisma.armada.findUnique({
    where: { id },
    include: {
      stockOuts: {
        orderBy: { date: "desc" },
        take: 100,
        include: { item: { select: { code: true, name: true, unit: true, category: { select: { name: true } } } } },
      },
    },
  });
  if (!armada) return res.status(404).json({ error: "Data armada tidak ditemukan." });
  res.json({ armada });
});

inventoryRouter.put("/armada/:id", async (req, res) => {
  const user = await requirePerm(req, res, "employees:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const data: Record<string, unknown> = {};
  if (req.body.fleetName !== undefined) data.fleetName = String(req.body.fleetName).trim();
  if (req.body.plateNo !== undefined) data.plateNo = req.body.plateNo ? String(req.body.plateNo).trim().toUpperCase() : null;
  if (req.body.busType !== undefined) data.busType = req.body.busType ? String(req.body.busType).trim() : null;
  if (req.body.division !== undefined) data.division = req.body.division ? String(req.body.division).trim() : null;
  if (req.body.picName !== undefined) data.picName = req.body.picName ? String(req.body.picName).trim() : null;
  if (req.body.phone !== undefined) data.phone = req.body.phone ? String(req.body.phone).trim() : null;
  if (req.body.notes !== undefined) data.notes = req.body.notes ? String(req.body.notes).trim() : null;
  if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

  const armada = await prisma.armada.update({ where: { id }, data });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "EDIT_ARMADA", module: "Data Armada", entityType: "Armada", entityId: armada.id,
    description: `Memperbarui data armada ${armada.code} - ${armada.fleetName} (Status: ${armada.isActive ? "Aktif" : "Nonaktif"}).`,
  });
  res.json({ armada });
});

// ==================== EMPLOYEES (DATA PENGAMBIL) ====================
inventoryRouter.get("/employees", async (req, res) => {
  if (!(await requirePerm(req, res, "employees:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const status = String(req.query.status || "all");
  const where: Record<string, unknown> = {};
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;

  const employees = await prisma.employee.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    include: { _count: { select: { stockOuts: true } } },
  });
  const filtered = search
    ? employees.filter((e) =>
        e.fullName.toLowerCase().includes(search) ||
        e.code.toLowerCase().includes(search) ||
        (e.nik && e.nik.toLowerCase().includes(search)) ||
        e.position.toLowerCase().includes(search) ||
        e.division.toLowerCase().includes(search)
      )
    : employees;
  res.json({ employees: filtered });
});

inventoryRouter.post("/employees", async (req, res) => {
  const user = await requirePerm(req, res, "employees:manage");
  if (!user) return;
  const fullName = String(req.body.fullName || "").trim();
  const position = String(req.body.position || "").trim();
  const division = String(req.body.division || "").trim();
  if (!fullName || !position || !division) return res.status(400).json({ error: "Nama lengkap, jabatan, dan divisi wajib diisi." });

  const code = await generateEmployeeCode();
  const employee = await prisma.employee.create({
    data: {
      code, fullName, position, division,
      nik: req.body.nik ? String(req.body.nik).trim() : null,
      phone: req.body.phone ? String(req.body.phone).trim() : null,
      isActive: true,
    },
  });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_PENGAMBIL", module: "Data Pengambil", entityType: "Employee", entityId: employee.id,
    description: `Menambahkan data pengambil: ${employee.code} - ${employee.fullName}.`,
  });
  res.status(201).json({ employee });
});

inventoryRouter.get("/employees/:id", async (req, res) => {
  if (!(await requirePerm(req, res, "employees:view"))) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });
  const employee = await prisma.employee.findUnique({
    where: { id },
    include: {
      stockOuts: {
        orderBy: { date: "desc" },
        take: 100,
        include: { item: { select: { code: true, name: true, unit: true, category: { select: { name: true } } } } },
      },
    },
  });
  if (!employee) return res.status(404).json({ error: "Data pengambil tidak ditemukan." });
  res.json({ employee });
});

inventoryRouter.put("/employees/:id", async (req, res) => {
  const user = await requirePerm(req, res, "employees:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const data: Record<string, unknown> = {};
  if (req.body.fullName !== undefined) data.fullName = String(req.body.fullName).trim();
  if (req.body.nik !== undefined) data.nik = req.body.nik ? String(req.body.nik).trim() : null;
  if (req.body.position !== undefined) data.position = String(req.body.position).trim();
  if (req.body.division !== undefined) data.division = String(req.body.division).trim();
  if (req.body.phone !== undefined) data.phone = req.body.phone ? String(req.body.phone).trim() : null;
  if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

  const employee = await prisma.employee.update({ where: { id }, data });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "EDIT_PENGAMBIL", module: "Data Pengambil", entityType: "Employee", entityId: employee.id,
    description: `Memperbarui data pengambil ${employee.code} - ${employee.fullName}.`,
  });
  res.json({ employee });
});

// ==================== SOURCES (DATA SUMBER BARANG / SUPPLIER) ====================
inventoryRouter.get("/sources", async (req, res) => {
  if (!(await requirePerm(req, res, "sources:view"))) return;
  const search = String(req.query.search || "").trim().toLowerCase();
  const status = String(req.query.status || "all");
  const where: Record<string, unknown> = {};
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;

  const sources = await prisma.stockSource.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: { supplier: true, _count: { select: { stockIns: true } } },
  });
  const filtered = search
    ? sources.filter((s) =>
        s.name.toLowerCase().includes(search) ||
        s.code.toLowerCase().includes(search) ||
        s.sourceType.toLowerCase().includes(search) ||
        (s.supplierName && s.supplierName.toLowerCase().includes(search))
      )
    : sources;
  res.json({ sources: filtered });
});

inventoryRouter.post("/sources", async (req, res) => {
  const user = await requirePerm(req, res, "sources:manage");
  if (!user) return;
  const name = String(req.body.name || "").trim();
  const sourceType = String(req.body.sourceType || "").trim();
  if (!name || !sourceType) return res.status(400).json({ error: "Nama sumber dan jenis sumber wajib diisi." });

  const supplierName = req.body.supplierName ? String(req.body.supplierName).trim() : null;
  const address = req.body.address ? String(req.body.address).trim() : null;
  const contactNumber = req.body.contactNumber ? String(req.body.contactNumber).trim() : null;
  const notes = req.body.notes ? String(req.body.notes).trim() : null;
  const code = await generateSourceCode();

  const source = await prisma.$transaction(async (tx) => {
    let supplierId: number | null = null;
    if (supplierName) {
      const ex = await tx.supplier.findFirst({ where: { name: supplierName } });
      supplierId = ex ? ex.id : (await tx.supplier.create({ data: { name: supplierName, phone: contactNumber, address, notes } })).id;
    }
    return tx.stockSource.create({
      data: { code, name, sourceType, supplierId, supplierName, address, contactNumber, notes, isActive: true },
      include: { supplier: true },
    });
  });

  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_SUMBER", module: "Data Sumber Barang", entityType: "StockSource", entityId: source.id,
    description: `Menambahkan sumber barang: ${source.code} - ${source.name}.`,
  });
  res.status(201).json({ source });
});

inventoryRouter.get("/sources/:id", async (req, res) => {
  if (!(await requirePerm(req, res, "sources:view"))) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });
  const source = await prisma.stockSource.findUnique({
    where: { id },
    include: {
      supplier: true,
      stockIns: {
        orderBy: { date: "desc" },
        take: 100,
        include: { item: { select: { code: true, name: true, unit: true, category: { select: { name: true } } } } },
      },
    },
  });
  if (!source) return res.status(404).json({ error: "Sumber barang tidak ditemukan." });
  res.json({ source });
});

inventoryRouter.put("/sources/:id", async (req, res) => {
  const user = await requirePerm(req, res, "sources:manage");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const data: Record<string, unknown> = {};
  if (req.body.name !== undefined) data.name = String(req.body.name).trim();
  if (req.body.sourceType !== undefined) data.sourceType = String(req.body.sourceType).trim();
  if (req.body.supplierName !== undefined) data.supplierName = req.body.supplierName ? String(req.body.supplierName).trim() : null;
  if (req.body.address !== undefined) data.address = req.body.address ? String(req.body.address).trim() : null;
  if (req.body.contactNumber !== undefined) data.contactNumber = req.body.contactNumber ? String(req.body.contactNumber).trim() : null;
  if (req.body.notes !== undefined) data.notes = req.body.notes ? String(req.body.notes).trim() : null;
  if (req.body.isActive !== undefined) data.isActive = Boolean(req.body.isActive);

  const source = await prisma.stockSource.update({ where: { id }, data });
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "EDIT_SUMBER", module: "Data Sumber Barang", entityType: "StockSource", entityId: source.id,
    description: `Memperbarui sumber barang ${source.code} - ${source.name}.`,
  });
  res.json({ source });
});

// ==================== OPNAME STOK ====================
inventoryRouter.get("/opname", async (req, res) => {
  if (!(await requirePerm(req, res, "opname:view"))) return;
  const status = String(req.query.status || "all");
  const where: Record<string, unknown> = {};
  if (status !== "all") where.status = status;

  const opnames = await prisma.stockOpname.findMany({
    where,
    orderBy: [{ opnameDate: "desc" }, { id: "desc" }],
    include: {
      createdBy: { select: { id: true, fullName: true } },
      approvedBy: { select: { id: true, fullName: true } },
      details: { select: { status: true, difference: true } },
    },
  });

  res.json({
    opnames: opnames.map((op) => ({
      ...op,
      summary: {
        totalItems: op.details.length,
        sesuai: op.details.filter((d) => d.status === "SESUAI").length,
        kurang: op.details.filter((d) => d.status === "KURANG").length,
        lebih: op.details.filter((d) => d.status === "LEBIH").length,
      },
    })),
  });
});

inventoryRouter.post("/opname", async (req, res) => {
  const user = await requirePerm(req, res, "opname:create");
  if (!user) return;
  const periodName = String(req.body.periodName || "").trim();
  const opnameDateStr = String(req.body.opnameDate || "");
  const inspectorName = String(req.body.inspectorName || user.fullName).trim();
  const notes = req.body.notes ? String(req.body.notes).trim() : null;
  const detailsInput = Array.isArray(req.body.details) ? req.body.details : [];

  if (!periodName || !opnameDateStr || !inspectorName) {
    return res.status(400).json({ error: "Periode, tanggal, dan pemeriksa wajib diisi." });
  }
  if (detailsInput.length === 0) return res.status(400).json({ error: "Daftar barang opname kosong." });

  const itemIds = detailsInput.map((d: { itemId: number }) => Number(d.itemId)).filter((n: number) => !isNaN(n));
  const items = await prisma.item.findMany({ where: { id: { in: itemIds }, isActive: true }, include: { stockBalance: true } });
  const itemMap = new Map(items.map((i) => [i.id, i]));

  const preparedDetails = detailsInput
    .map((d: { itemId: number; physicalStock: number; notes?: string }) => {
      const item = itemMap.get(Number(d.itemId));
      if (!item) return null;
      const systemStock = item.stockBalance?.quantity ?? 0;
      const physicalStock = Math.max(0, parseInt(String(d.physicalStock ?? 0), 10) || 0);
      const difference = physicalStock - systemStock;
      const status = difference === 0 ? "SESUAI" : difference < 0 ? "KURANG" : "LEBIH";
      return { itemId: item.id, systemStock, physicalStock, difference, status, notes: d.notes ? String(d.notes).trim() : null };
    })
    .filter((x: unknown): x is NonNullable<typeof x> => x !== null);

  const opnameNo = await generateOpnameNo();
  const opnameDate = new Date(opnameDateStr.includes("T") ? opnameDateStr : `${opnameDateStr}T12:00:00`);
  const opname = await prisma.stockOpname.create({
    data: {
      opnameNo, periodName, opnameDate, inspectorName,
      status: req.body.submitForApproval !== false ? "MENUNGGU_PERSETUJUAN" : "DRAFT",
      notes, createdById: user.id,
      details: { create: preparedDetails },
    },
    include: { details: { include: { item: { include: { category: true } } } } },
  });

  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "BUAT_OPNAME", module: "Opname Stok", entityType: "StockOpname", entityId: opname.id,
    description: `Membuat laporan opname ${opname.opnameNo} (${periodName}) sebanyak ${preparedDetails.length} barang.`,
  });
  res.status(201).json({ opname });
});

inventoryRouter.get("/opname/:id", async (req, res) => {
  if (!(await requirePerm(req, res, "opname:view"))) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const opname = await prisma.stockOpname.findUnique({
    where: { id },
    include: {
      createdBy: { select: { id: true, fullName: true, role: true } },
      approvedBy: { select: { id: true, fullName: true, role: true } },
      details: {
        include: { item: { select: { id: true, code: true, name: true, unit: true, category: { select: { id: true, name: true } } } } },
        orderBy: { item: { name: "asc" } },
      },
    },
  });
  if (!opname) return res.status(404).json({ error: "Data opname tidak ditemukan." });
  res.json({ opname });
});

inventoryRouter.post("/opname/:id/approve", async (req, res) => {
  const user = await requirePerm(req, res, "opname:approve");
  if (!user) return;
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "ID tidak valid." });

  const decision = String(req.body.decision || "").toUpperCase();
  const approvalNotes = req.body.approvalNotes ? String(req.body.approvalNotes).trim() : null;
  if (!["APPROVE", "REJECT"].includes(decision)) return res.status(400).json({ error: "Keputusan tidak valid." });

  const opname = await prisma.stockOpname.findUnique({ where: { id }, include: { details: true } });
  if (!opname) return res.status(404).json({ error: "Data opname tidak ditemukan." });
  if (opname.status === "DISETUJUI" || opname.status === "DITOLAK") {
    return res.status(400).json({ error: `Opname sudah berstatus ${opname.status}.` });
  }

  if (decision === "REJECT") {
    const rejected = await prisma.stockOpname.update({
      where: { id },
      data: { status: "DITOLAK", approvedById: user.id, approvedAt: new Date(), approvalNotes },
    });
    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "TOLAK_OPNAME", module: "Opname Stok", entityType: "StockOpname", entityId: rejected.id,
      description: `Menolak hasil opname ${rejected.opnameNo}.`,
    });
    return res.json({ opname: rejected, message: "Hasil opname ditolak. Stok sistem tidak berubah." });
  }

  const approved = await prisma.$transaction(async (tx) => {
    for (const d of opname.details) {
      if (d.difference !== 0) {
        await tx.stockBalance.upsert({
          where: { itemId: d.itemId },
          update: { quantity: Math.max(0, d.physicalStock) },
          create: { itemId: d.itemId, quantity: Math.max(0, d.physicalStock) },
        });
      }
    }
    return tx.stockOpname.update({
      where: { id },
      data: { status: "DISETUJUI", approvedById: user.id, approvedAt: new Date(), approvalNotes },
    });
  });

  const adjustedCount = opname.details.filter((d) => d.difference !== 0).length;
  await logActivity({
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "SETUJUI_OPNAME", module: "Opname Stok", entityType: "StockOpname", entityId: approved.id,
    description: `Menyetujui opname ${approved.opnameNo}. ${adjustedCount} barang disesuaikan stoknya.`,
  });
  res.json({ opname: approved, adjustedCount, message: `Opname disetujui! ${adjustedCount} stok barang telah disesuaikan.` });
});
