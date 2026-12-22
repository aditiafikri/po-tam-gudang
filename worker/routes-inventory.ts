import { Hono } from "hono";
import { Env, generateItemCodeD1, generateSeqCodeD1, logActivityD1, requirePerm } from "./helpers";

export const inventoryApp = new Hono<{ Bindings: Env }>();

// ==================== DASHBOARD ====================
inventoryApp.get("/dashboard", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "dashboard:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1).toISOString();

  const [itemsRes, catsRes, inMonth, outMonth, recentIn, recentOut, recentAct, in6m, out6m, pendingOp] =
    await Promise.all([
      db
        .prepare(
          `SELECT i.id, i.code, i.name, i.unit, i.min_stock, c.name AS cat_name, COALESCE(sb.quantity, 0) AS qty
           FROM items i JOIN categories c ON c.id = i.category_id
           LEFT JOIN stock_balances sb ON sb.item_id = i.id WHERE i.is_active = 1`
        )
        .all<Record<string, unknown>>(),
      db.prepare("SELECT id, name FROM categories WHERE is_active = 1").all<{ id: number; name: string }>(),
      db.prepare("SELECT COALESCE(SUM(quantity),0) AS s, COUNT(*) AS cnt FROM stock_in WHERE date >= ?").bind(startOfMonth).first<{ s: number; cnt: number }>(),
      db.prepare("SELECT COALESCE(SUM(quantity),0) AS s, COUNT(*) AS cnt FROM stock_out WHERE date >= ?").bind(startOfMonth).first<{ s: number; cnt: number }>(),
      db
        .prepare(
          `SELECT si.id, si.transaction_no, si.date, si.quantity, si.unit, si.receiver_name, i.code AS item_code, i.name AS item_name
           FROM stock_in si JOIN items i ON i.id = si.item_id ORDER BY si.created_at DESC LIMIT 6`
        )
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT so.id, so.transaction_no, so.date, so.quantity, so.unit, so.taker_name, so.bus_unit_no, i.code AS item_code, i.name AS item_name
           FROM stock_out so JOIN items i ON i.id = so.item_id ORDER BY so.created_at DESC LIMIT 6`
        )
        .all<Record<string, unknown>>(),
      db.prepare("SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 10").all<Record<string, unknown>>(),
      db.prepare("SELECT date, quantity FROM stock_in WHERE date >= ?").bind(sixMonthsAgo).all<{ date: string; quantity: number }>(),
      db
        .prepare(
          `SELECT so.date, so.quantity, so.item_id, i.name, i.code, i.unit
           FROM stock_out so JOIN items i ON i.id = so.item_id WHERE so.date >= ?`
        )
        .bind(sixMonthsAgo)
        .all<{ date: string; quantity: number; item_id: number; name: string; code: string; unit: string }>(),
      db.prepare("SELECT COUNT(*) AS cnt FROM stock_opname WHERE status = 'MENUNGGU_PERSETUJUAN'").first<{ cnt: number }>(),
    ]);

  const items = itemsRes.results || [];
  const categories = catsRes.results || [];
  let totalStock = 0;
  const lowStockItems: Array<Record<string, unknown>> = [];
  const outOfStockItems: Array<Record<string, unknown>> = [];
  const catMap = new Map<string, number>();
  for (const cat of categories) catMap.set(cat.name, 0);

  for (const it of items) {
    const qty = Number(it.qty ?? 0);
    const minStock = Number(it.min_stock ?? 5);
    const catName = String(it.cat_name);
    totalStock += qty;
    catMap.set(catName, (catMap.get(catName) ?? 0) + qty);
    const entry = { id: it.id, code: it.code, name: it.name, category: catName, stock: qty, minStock, unit: it.unit };
    if (qty <= 0) outOfStockItems.push(entry);
    else if (qty <= minStock) lowStockItems.push(entry);
  }

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const monthlySeries: Array<{ month: string; key: string; masuk: number; keluar: number }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlySeries.push({ month: `${monthNames[d.getMonth()]} ${d.getFullYear()}`, key, masuk: 0, keluar: 0 });
  }
  const mMap = new Map(monthlySeries.map((m) => [m.key, m]));
  for (const si of in6m.results || []) {
    const d = new Date(si.date);
    const b = mMap.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    if (b) b.masuk += Number(si.quantity);
  }
  const usageMap = new Map<number, { name: string; code: string; unit: string; totalUsed: number }>();
  for (const so of out6m.results || []) {
    const d = new Date(so.date);
    const b = mMap.get(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    if (b) b.keluar += Number(so.quantity);
    const ex = usageMap.get(so.item_id);
    if (ex) ex.totalUsed += Number(so.quantity);
    else usageMap.set(so.item_id, { name: so.name, code: so.code, unit: so.unit, totalUsed: Number(so.quantity) });
  }

  return c.json({
    summary: {
      totalItemTypes: items.length,
      totalStock,
      monthStockIn: Number(inMonth?.s ?? 0),
      monthStockInCount: Number(inMonth?.cnt ?? 0),
      monthStockOut: Number(outMonth?.s ?? 0),
      monthStockOutCount: Number(outMonth?.cnt ?? 0),
      lowStockCount: lowStockItems.length,
      outOfStockCount: outOfStockItems.length,
      totalCategories: categories.length,
      pendingOpnames: Number(pendingOp?.cnt ?? 0),
    },
    charts: {
      monthlyFlow: monthlySeries,
      topSpareparts: Array.from(usageMap.values()).sort((a, b) => b.totalUsed - a.totalUsed).slice(0, 8),
      stockByCategory: Array.from(catMap.entries()).map(([category, total]) => ({ category, total })),
    },
    notifications: {
      lowStockItems: lowStockItems.slice(0, 10),
      outOfStockItems: outOfStockItems.slice(0, 10),
      recentStockIn: (recentIn.results || []).map((r) => ({
        id: r.id,
        transactionNo: r.transaction_no,
        date: r.date,
        quantity: r.quantity,
        unit: r.unit,
        receiverName: r.receiver_name,
        item: { code: r.item_code, name: r.item_name, unit: r.unit },
      })),
      recentStockOut: (recentOut.results || []).map((r) => ({
        id: r.id,
        transactionNo: r.transaction_no,
        date: r.date,
        quantity: r.quantity,
        unit: r.unit,
        takerName: r.taker_name,
        busUnitNo: r.bus_unit_no,
        item: { code: r.item_code, name: r.item_name, unit: r.unit },
      })),
    },
    recentActivities: (recentAct.results || []).map((a) => ({
      id: a.id,
      userName: a.user_name,
      userRole: a.user_role,
      action: a.action,
      module: a.module,
      description: a.description,
      createdAt: a.created_at,
    })),
  });
});

// ==================== CATEGORIES ====================
inventoryApp.get("/categories", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const res = await c.env.DB.prepare(
    `SELECT c.*, (SELECT COUNT(*) FROM items i WHERE i.category_id = c.id AND i.is_active = 1) AS item_cnt
     FROM categories c WHERE c.is_active = 1 ORDER BY c.name ASC`
  ).all<Record<string, unknown>>();
  return c.json({
    categories: (res.results || []).map((r) => ({
      id: r.id,
      name: r.name,
      codePrefix: r.code_prefix,
      description: r.description,
      _count: { items: Number(r.item_cnt ?? 0) },
    })),
  });
});

inventoryApp.post("/categories", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "categories:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const body = await c.req.json<Record<string, unknown>>();
  const name = String(body.name || "").trim();
  if (!name) return c.json({ error: "Nama kategori wajib diisi." }, 400);
  const prefix =
    String(body.codePrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5) ||
    name.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 3) ||
    "KAT";
  const desc = body.description ? String(body.description).trim() : null;
  const now = new Date().toISOString();

  const existing = await c.env.DB.prepare("SELECT id, is_active FROM categories WHERE name = ?").bind(name).first<{ id: number; is_active: number }>();
  if (existing) {
    if (!existing.is_active) {
      await c.env.DB.prepare("UPDATE categories SET is_active=1, code_prefix=?, description=?, updated_at=? WHERE id=?").bind(prefix, desc, now, existing.id).run();
      return c.json({ category: { id: existing.id, name, codePrefix: prefix, description: desc } }, 201);
    }
    return c.json({ error: "Kategori dengan nama tersebut sudah ada." }, 409);
  }
  const ins = await c.env.DB.prepare("INSERT INTO categories (name, code_prefix, description, is_active, created_at, updated_at) VALUES (?,?,?,1,?,?)")
    .bind(name, prefix, desc, now, now)
    .run();
  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_KATEGORI", module: "Kategori Barang", entityId: ins.meta.last_row_id,
    description: `Menambahkan kategori baru: ${name} (${prefix}).`,
  });
  return c.json({ category: { id: ins.meta.last_row_id, name, codePrefix: prefix, description: desc } }, 201);
});

inventoryApp.put("/categories/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "categories:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const body = await c.req.json<Record<string, unknown>>();
  const name = String(body.name || "").trim();
  if (!name) return c.json({ error: "Nama kategori wajib diisi." }, 400);
  const prefix = String(body.codePrefix || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
  await c.env.DB.prepare(
    "UPDATE categories SET name=?, code_prefix=COALESCE(NULLIF(?,''), code_prefix), description=?, updated_at=? WHERE id=?"
  )
    .bind(name, prefix, body.description || null, new Date().toISOString(), id)
    .run();
  return c.json({ category: { id, name, codePrefix: prefix } });
});

inventoryApp.delete("/categories/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "categories:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const cnt = await c.env.DB.prepare("SELECT COUNT(*) AS c FROM items WHERE category_id=? AND is_active=1").bind(id).first<{ c: number }>();
  if ((cnt?.c ?? 0) > 0) return c.json({ error: `Kategori masih digunakan oleh ${cnt?.c} barang.` }, 400);
  await c.env.DB.prepare("UPDATE categories SET is_active=0 WHERE id=?").bind(id).run();
  return c.json({ message: "Kategori berhasil dihapus." });
});

// ==================== ITEMS (REKAP BULANAN) ====================
inventoryApp.get("/items", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const categoryId = c.req.query("categoryId") || "all";
  const status = c.req.query("status") || "all";
  const sortBy = c.req.query("sortBy") || "name";
  const sortDir = c.req.query("sortDir") === "desc" ? "desc" : "asc";
  const page = Math.max(1, parseInt(c.req.query("page") || "1", 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(c.req.query("pageSize") || "15", 10) || 15));
  const all = c.req.query("all") === "true";

  const now = new Date();
  const monthParam = c.req.query("month");
  let year = now.getFullYear();
  let monthIndex = now.getMonth();
  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [yStr, mStr] = monthParam.split("-");
    year = parseInt(yStr, 10);
    monthIndex = parseInt(mStr, 10) - 1;
  }
  const monthStart = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const monthEnd = new Date(year, monthIndex + 1, 0, 23, 59, 59, 999);

  const [rawItems, stockIns, stockOuts] = await Promise.all([
    db
      .prepare(
        `SELECT i.*, c.name AS cat_name, c.code_prefix AS cat_prefix, COALESCE(sb.quantity, 0) AS qty, COALESCE(sb.updated_at, i.updated_at) AS bal_updated
         FROM items i JOIN categories c ON c.id = i.category_id
         LEFT JOIN stock_balances sb ON sb.item_id = i.id
         WHERE i.is_active = 1 ORDER BY i.name ASC`
      )
      .all<Record<string, unknown>>(),
    db.prepare("SELECT item_id, quantity, date FROM stock_in WHERE date >= ?").bind(monthStart.toISOString()).all<{ item_id: number; quantity: number; date: string }>(),
    db.prepare("SELECT item_id, quantity, date FROM stock_out WHERE date >= ?").bind(monthStart.toISOString()).all<{ item_id: number; quantity: number; date: string }>(),
  ]);

  const monthInMap = new Map<number, number>();
  const afterInMap = new Map<number, number>();
  for (const si of stockIns.results || []) {
    if (new Date(si.date) <= monthEnd) monthInMap.set(si.item_id, (monthInMap.get(si.item_id) ?? 0) + Number(si.quantity));
    else afterInMap.set(si.item_id, (afterInMap.get(si.item_id) ?? 0) + Number(si.quantity));
  }
  const monthOutMap = new Map<number, number>();
  const afterOutMap = new Map<number, number>();
  for (const so of stockOuts.results || []) {
    if (new Date(so.date) <= monthEnd) monthOutMap.set(so.item_id, (monthOutMap.get(so.item_id) ?? 0) + Number(so.quantity));
    else afterOutMap.set(so.item_id, (afterOutMap.get(so.item_id) ?? 0) + Number(so.quantity));
  }

  let mapped = (rawItems.results || []).map((i) => {
    const id = Number(i.id);
    const quantity = Number(i.qty ?? 0);
    const minStock = Number(i.min_stock ?? 5);
    const monthIn = monthInMap.get(id) ?? 0;
    const monthOut = monthOutMap.get(id) ?? 0;
    const afterIn = afterInMap.get(id) ?? 0;
    const afterOut = afterOutMap.get(id) ?? 0;
    const closingStock = Math.max(0, quantity - afterIn + afterOut);
    const openingStock = Math.max(0, closingStock - monthIn + monthOut);
    const stockStatus = quantity <= 0 ? "habis" : quantity <= minStock ? "menipis" : "tersedia";
    return {
      id,
      code: String(i.code),
      name: String(i.name),
      categoryId: Number(i.category_id),
      category: { id: Number(i.category_id), name: String(i.cat_name), codePrefix: String(i.cat_prefix) },
      brand: i.brand,
      specification: i.specification,
      unit: String(i.unit),
      minStock,
      lastSourceName: i.last_source_name,
      unitPrice: i.unit_price,
      quantity,
      openingStock,
      monthIn,
      monthOut,
      closingStock,
      stockStatus,
      lastUpdatedAt: String(i.bal_updated),
    };
  });

  if (categoryId !== "all") mapped = mapped.filter((i) => String(i.categoryId) === categoryId);
  if (search) mapped = mapped.filter((i) => i.name.toLowerCase().includes(search) || i.code.toLowerCase().includes(search) || (i.brand && String(i.brand).toLowerCase().includes(search)));
  if (status !== "all") mapped = mapped.filter((i) => i.stockStatus === status);

  mapped.sort((a, b) => {
    const cmp = sortBy === "stock" ? a.quantity - b.quantity : a.name.localeCompare(b.name);
    return sortDir === "desc" ? -cmp : cmp;
  });

  const total = mapped.length;
  return c.json({
    items: all ? mapped : mapped.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

inventoryApp.post("/items", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const body = await c.req.json<Record<string, unknown>>();
  const name = String(body.name || "").trim();
  const categoryId = parseInt(String(body.categoryId || ""), 10);
  if (!name || isNaN(categoryId)) return c.json({ error: "Nama barang dan kategori wajib diisi." }, 400);

  const initialStock = Math.max(0, parseInt(String(body.initialStock ?? 0), 10) || 0);
  const minStock = Math.max(0, parseInt(String(body.minStock ?? 5), 10) || 0);
  const unit = String(body.unit || "pcs").trim();
  const unitPrice = body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null;
  const code = await generateItemCodeD1(c.env.DB, categoryId);
  const now = new Date().toISOString();

  const ins = await c.env.DB.prepare(
    `INSERT INTO items (code, name, category_id, brand, specification, unit, min_stock, last_source_name, unit_price, is_active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,1,?,?)`
  )
    .bind(code, name, categoryId, body.brand || null, body.specification || null, unit, minStock, body.lastSourceName || null, unitPrice, now, now)
    .run();

  const itemId = Number(ins.meta.last_row_id);
  await c.env.DB.prepare("INSERT INTO stock_balances (item_id, quantity, updated_at) VALUES (?,?,?)").bind(itemId, initialStock, now).run();

  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_BARANG", module: "Stok Barang", entityId: itemId,
    description: `Menambahkan barang baru ${code} - ${name} (Stok Awal: ${initialStock} ${unit}).`,
  });
  return c.json({ item: { id: itemId, code, name, categoryId, unit, minStock, quantity: initialStock } }, 201);
});

inventoryApp.get("/items/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const it = await c.env.DB.prepare(
    `SELECT i.*, c.name AS cat_name, COALESCE(sb.quantity,0) AS qty
     FROM items i JOIN categories c ON c.id = i.category_id
     LEFT JOIN stock_balances sb ON sb.item_id = i.id WHERE i.id = ?`
  ).bind(id).first<Record<string, unknown>>();
  if (!it) return c.json({ error: "Barang tidak ditemukan." }, 404);

  const [ins, outs] = await Promise.all([
    c.env.DB.prepare("SELECT * FROM stock_in WHERE item_id=? ORDER BY date DESC LIMIT 50").bind(id).all<Record<string, unknown>>(),
    c.env.DB.prepare("SELECT * FROM stock_out WHERE item_id=? ORDER BY date DESC LIMIT 50").bind(id).all<Record<string, unknown>>(),
  ]);

  return c.json({
    item: {
      id: it.id, code: it.code, name: it.name, categoryId: it.category_id,
      category: { id: it.category_id, name: it.cat_name },
      brand: it.brand, specification: it.specification, unit: it.unit,
      minStock: it.min_stock, lastSourceName: it.last_source_name, unitPrice: it.unit_price,
      quantity: Number(it.qty ?? 0),
      stockIns: (ins.results || []).map((r) => ({ id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit, supplierName: r.supplier_name, receiverName: r.receiver_name })),
      stockOuts: (outs.results || []).map((r) => ({ id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit, takerName: r.taker_name, busUnitNo: r.bus_unit_no, purpose: r.purpose })),
    },
  });
});

inventoryApp.put("/items/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const body = await c.req.json<Record<string, unknown>>();
  const now = new Date().toISOString();
  const unitPrice = body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null;

  await c.env.DB.prepare(
    `UPDATE items SET name=?, category_id=?, brand=?, specification=?, unit=?, min_stock=?, last_source_name=?, unit_price=?, updated_at=? WHERE id=?`
  )
    .bind(String(body.name).trim(), Number(body.categoryId), body.brand || null, body.specification || null, String(body.unit || "pcs"), Math.max(0, Number(body.minStock ?? 5)), body.lastSourceName || null, unitPrice, now, id)
    .run();

  if (user.role === "SUPER_ADMIN" && body.directStockAdjustment !== undefined && body.directStockAdjustment !== null && body.directStockAdjustment !== "") {
    const newQty = Math.max(0, parseInt(String(body.directStockAdjustment), 10));
    if (!isNaN(newQty)) {
      await c.env.DB.prepare("INSERT INTO stock_balances (item_id, quantity, updated_at) VALUES (?,?,?) ON CONFLICT(item_id) DO UPDATE SET quantity=excluded.quantity, updated_at=excluded.updated_at")
        .bind(id, newQty, now)
        .run();
    }
  }
  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "EDIT_BARANG", module: "Stok Barang", entityId: id,
    description: `Memperbarui data barang: ${body.name}.`,
  });
  return c.json({ message: "Barang diperbarui." });
});

inventoryApp.delete("/items/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "items:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  await c.env.DB.prepare("UPDATE items SET is_active=0 WHERE id=?").bind(id).run();
  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "HAPUS_BARANG", module: "Stok Barang", entityId: id,
    description: `Menghapus barang ID ${id}.`,
  });
  return c.json({ message: "Barang berhasil dihapus." });
});

// ==================== STOCK IN ====================
inventoryApp.get("/stock-in", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "stock_in:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const categoryId = c.req.query("categoryId") || "all";
  const startDate = c.req.query("startDate") || "";
  const endDate = c.req.query("endDate") || "";
  const page = Math.max(1, parseInt(c.req.query("page") || "1", 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(c.req.query("pageSize") || "15", 10) || 15));

  const res = await c.env.DB.prepare(
    `SELECT si.*, i.code AS item_code, i.name AS item_name, i.category_id, c.name AS cat_name
     FROM stock_in si JOIN items i ON i.id = si.item_id JOIN categories c ON c.id = i.category_id
     ORDER BY si.date DESC, si.id DESC`
  ).all<Record<string, unknown>>();

  let list = (res.results || []).map((r) => ({
    id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit,
    sourceName: r.source_name, supplierName: r.supplier_name, invoiceNo: r.invoice_no,
    unitPrice: r.unit_price, receiverName: r.receiver_name, notes: r.notes, attachmentPath: r.attachment_path,
    item: { id: r.item_id, code: r.item_code, name: r.item_name, unit: r.unit, category: { id: r.category_id, name: r.cat_name } },
  }));

  if (categoryId !== "all") list = list.filter((r) => String(r.item.category.id) === categoryId);
  if (startDate) list = list.filter((r) => new Date(String(r.date)) >= new Date(`${startDate}T00:00:00`));
  if (endDate) list = list.filter((r) => new Date(String(r.date)) <= new Date(`${endDate}T23:59:59`));
  if (search) list = list.filter((r) => String(r.transactionNo).toLowerCase().includes(search) || String(r.item.name).toLowerCase().includes(search) || String(r.item.code).toLowerCase().includes(search));

  const total = list.length;
  return c.json({
    records: list.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

inventoryApp.post("/stock-in", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "stock_in:create");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const body = await c.req.json<Record<string, unknown>>();
  const itemId = parseInt(String(body.itemId || ""), 10);
  const quantity = parseInt(String(body.quantity || ""), 10);
  const dateStr = String(body.date || "");
  if (isNaN(itemId) || isNaN(quantity) || quantity <= 0 || !dateStr) {
    return c.json({ error: "Barang, tanggal, dan jumlah (> 0) wajib diisi." }, 400);
  }

  const idemKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
  if (idemKey) {
    const dup = await db.prepare("SELECT * FROM stock_in WHERE idempotency_key=?").bind(idemKey).first();
    if (dup) return c.json({ record: dup, deduplicated: true });
  }

  const item = await db.prepare("SELECT id, code, name, unit FROM items WHERE id=? AND is_active=1").bind(itemId).first<{ id: number; code: string; name: string; unit: string }>();
  if (!item) return c.json({ error: "Barang tidak ditemukan." }, 404);

  const sourceId = body.sourceId ? parseInt(String(body.sourceId), 10) : null;
  let sourceName: string | null = body.sourceName ? String(body.sourceName) : null;
  let supplierName: string | null = body.supplierName ? String(body.supplierName) : null;
  if (sourceId && !isNaN(sourceId)) {
    const src = await db.prepare("SELECT name, supplier_name FROM stock_sources WHERE id=?").bind(sourceId).first<{ name: string; supplier_name: string | null }>();
    if (src) { sourceName = src.name; supplierName = src.supplier_name || src.name; }
  }

  const txNo = await generateSeqCodeD1(db, "stock_in", "transaction_no", "MSK", true);
  const txDate = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`).toISOString();
  const unitPrice = body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== "" ? Number(body.unitPrice) : null;
  const receiverName = String(body.receiverName || user.fullName).trim();
  const now = new Date().toISOString();

  await db.batch([
    db.prepare(
      `INSERT INTO stock_in (transaction_no, date, item_id, quantity, unit, source_id, source_name, supplier_name, invoice_no, unit_price, receiver_name, notes, attachment_path, idempotency_key, created_by_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(txNo, txDate, item.id, quantity, item.unit, sourceId && !isNaN(sourceId) ? sourceId : null, sourceName, supplierName, body.invoiceNo || null, unitPrice, receiverName, body.notes || null, body.attachmentPath || null, idemKey, user.id, now),
    db.prepare(
      `INSERT INTO stock_balances (item_id, quantity, updated_at) VALUES (?,?,?)
       ON CONFLICT(item_id) DO UPDATE SET quantity = quantity + excluded.quantity, updated_at = excluded.updated_at`
    ).bind(item.id, quantity, now),
    db.prepare(
      `UPDATE items SET last_source_name = COALESCE(?, last_source_name), unit_price = COALESCE(?, unit_price), updated_at = ? WHERE id = ?`
    ).bind(sourceName || supplierName, unitPrice, now, item.id),
  ]);

  const bal = await db.prepare("SELECT quantity FROM stock_balances WHERE item_id=?").bind(item.id).first<{ quantity: number }>();
  await logActivityD1(db, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "BARANG_MASUK", module: "Barang Masuk",
    description: `Transaksi masuk ${txNo}: +${quantity} ${item.unit} ${item.code} (${item.name}). Stok baru: ${bal?.quantity ?? quantity}.`,
  });
  return c.json({ record: { transactionNo: txNo, unit: item.unit }, newBalance: bal?.quantity ?? quantity }, 201);
});

// ==================== STOCK OUT ====================
inventoryApp.get("/stock-out", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "stock_out:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const categoryId = c.req.query("categoryId") || "all";
  const armadaId = c.req.query("armadaId") || "all";
  const startDate = c.req.query("startDate") || "";
  const endDate = c.req.query("endDate") || "";
  const page = Math.max(1, parseInt(c.req.query("page") || "1", 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(c.req.query("pageSize") || "15", 10) || 15));

  const res = await c.env.DB.prepare(
    `SELECT so.*, i.code AS item_code, i.name AS item_name, i.category_id, c.name AS cat_name,
            a.code AS arm_code, a.fleet_name, a.plate_no, a.bus_type
     FROM stock_out so
     JOIN items i ON i.id = so.item_id
     JOIN categories c ON c.id = i.category_id
     LEFT JOIN armada a ON a.id = so.armada_id
     ORDER BY so.date DESC, so.id DESC`
  ).all<Record<string, unknown>>();

  let list = (res.results || []).map((r) => ({
    id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit,
    takerName: r.taker_name, takerPosition: r.taker_position, division: r.division,
    busUnitNo: r.bus_unit_no, purpose: r.purpose, handoverOfficer: r.handover_officer,
    notes: r.notes, attachmentPath: r.attachment_path, armadaId: r.armada_id,
    armada: r.armada_id ? { id: r.armada_id, code: r.arm_code, fleetName: r.fleet_name, plateNo: r.plate_no, busType: r.bus_type } : null,
    item: { id: r.item_id, code: r.item_code, name: r.item_name, unit: r.unit, category: { id: r.category_id, name: r.cat_name } },
  }));

  if (categoryId !== "all") list = list.filter((r) => String(r.item.category.id) === categoryId);
  if (armadaId !== "all") list = list.filter((r) => String(r.armadaId) === armadaId);
  if (startDate) list = list.filter((r) => new Date(String(r.date)) >= new Date(`${startDate}T00:00:00`));
  if (endDate) list = list.filter((r) => new Date(String(r.date)) <= new Date(`${endDate}T23:59:59`));
  if (search) {
    list = list.filter(
      (r) =>
        String(r.transactionNo).toLowerCase().includes(search) ||
        String(r.item.name).toLowerCase().includes(search) ||
        String(r.busUnitNo || "").toLowerCase().includes(search) ||
        String(r.takerName).toLowerCase().includes(search)
    );
  }

  const total = list.length;
  return c.json({
    records: list.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

inventoryApp.post("/stock-out", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "stock_out:create");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const body = await c.req.json<Record<string, unknown>>();
  const itemId = parseInt(String(body.itemId || ""), 10);
  const quantity = parseInt(String(body.quantity || ""), 10);
  const dateStr = String(body.date || "");
  const purpose = String(body.purpose || "").trim();
  if (isNaN(itemId) || isNaN(quantity) || quantity <= 0 || !dateStr || !purpose) {
    return c.json({ error: "Barang, tanggal, jumlah (> 0), dan keperluan wajib diisi." }, 400);
  }

  const idemKey = body.idempotencyKey ? String(body.idempotencyKey).trim() : null;
  if (idemKey) {
    const dup = await db.prepare("SELECT * FROM stock_out WHERE idempotency_key=?").bind(idemKey).first();
    if (dup) return c.json({ record: dup, deduplicated: true });
  }

  const item = await db
    .prepare("SELECT i.id, i.code, i.name, i.unit, COALESCE(sb.quantity,0) AS qty FROM items i LEFT JOIN stock_balances sb ON sb.item_id=i.id WHERE i.id=? AND i.is_active=1")
    .bind(itemId)
    .first<{ id: number; code: string; name: string; unit: string; qty: number }>();
  if (!item) return c.json({ error: "Barang tidak ditemukan." }, 404);
  if (quantity > Number(item.qty)) {
    return c.json({ error: `Stok tidak mencukupi. Tersedia: ${item.qty} ${item.unit}, diminta: ${quantity} ${item.unit}.` }, 400);
  }

  const armadaId = body.armadaId ? parseInt(String(body.armadaId), 10) : null;
  let busUnitNo: string | null = body.busUnitNo ? String(body.busUnitNo) : null;
  let takerName = String(body.takerName || "").trim();
  let takerPosition: string | null = body.takerPosition ? String(body.takerPosition) : null;
  let division: string | null = body.division ? String(body.division) : null;

  if (armadaId && !isNaN(armadaId)) {
    const arm = await db.prepare("SELECT * FROM armada WHERE id=?").bind(armadaId).first<Record<string, unknown>>();
    if (arm) {
      busUnitNo = arm.plate_no ? `${arm.fleet_name} (${arm.plate_no})` : String(arm.fleet_name);
      if (!division && arm.division) division = String(arm.division);
      if (!takerPosition && arm.bus_type) takerPosition = String(arm.bus_type);
      if (!takerName) takerName = String(arm.pic_name || arm.fleet_name);
    }
  }
  if (!takerName) takerName = busUnitNo || "Workshop";

  const txNo = await generateSeqCodeD1(db, "stock_out", "transaction_no", "KLR", true);
  const txDate = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`).toISOString();
  const now = new Date().toISOString();

  await db.batch([
    db.prepare("UPDATE stock_balances SET quantity = quantity - ?, updated_at = ? WHERE item_id = ?").bind(quantity, now, item.id),
    db.prepare(
      `INSERT INTO stock_out (transaction_no, date, item_id, quantity, unit, armada_id, taker_name, taker_position, division, bus_unit_no, purpose, handover_officer, notes, attachment_path, idempotency_key, created_by_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(txNo, txDate, item.id, quantity, item.unit, armadaId && !isNaN(armadaId) ? armadaId : null, takerName, takerPosition, division, busUnitNo, purpose, String(body.handoverOfficer || user.fullName), body.notes || null, body.attachmentPath || null, idemKey, user.id, now),
  ]);

  const bal = await db.prepare("SELECT quantity FROM stock_balances WHERE item_id=?").bind(item.id).first<{ quantity: number }>();
  await logActivityD1(db, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "BARANG_KELUAR", module: "Barang Keluar",
    description: `Transaksi keluar ${txNo}: -${quantity} ${item.unit} ${item.code} (${item.name}) untuk armada ${busUnitNo || takerName}. Sisa: ${bal?.quantity ?? 0}.`,
  });
  return c.json({ record: { transactionNo: txNo, unit: item.unit }, newBalance: bal?.quantity ?? 0 }, 201);
});

// ==================== ARMADA ====================
inventoryApp.get("/armada", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "employees:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const status = c.req.query("status") || "all";
  const res = await c.env.DB.prepare(
    `SELECT a.*, (SELECT COUNT(*) FROM stock_out so WHERE so.armada_id = a.id) AS out_cnt
     FROM armada a ORDER BY a.is_active DESC, a.fleet_name ASC`
  ).all<Record<string, unknown>>();

  let list = (res.results || []).map((a) => ({
    id: a.id, code: a.code, fleetName: a.fleet_name, plateNo: a.plate_no,
    busType: a.bus_type, division: a.division, picName: a.pic_name, phone: a.phone,
    notes: a.notes, isActive: Boolean(a.is_active), _count: { stockOuts: Number(a.out_cnt ?? 0) },
  }));
  if (status === "active") list = list.filter((a) => a.isActive);
  if (status === "inactive") list = list.filter((a) => !a.isActive);
  if (search) list = list.filter((a) => String(a.fleetName).toLowerCase().includes(search) || String(a.code).toLowerCase().includes(search) || String(a.plateNo || "").toLowerCase().includes(search));
  return c.json({ armadas: list });
});

inventoryApp.post("/armada", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "employees:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const body = await c.req.json<Record<string, unknown>>();
  const fleetName = String(body.fleetName || "").trim();
  if (!fleetName) return c.json({ error: "Nama armada wajib diisi." }, 400);
  const code = await generateSeqCodeD1(c.env.DB, "armada", "code", "ARM", false);
  const now = new Date().toISOString();
  const plateNo = body.plateNo ? String(body.plateNo).trim().toUpperCase() : null;
  const ins = await c.env.DB.prepare(
    `INSERT INTO armada (code, fleet_name, plate_no, bus_type, division, pic_name, phone, notes, is_active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,1,?,?)`
  )
    .bind(code, fleetName, plateNo, body.busType || null, body.division || null, body.picName || null, body.phone || null, body.notes || null, now, now)
    .run();
  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_ARMADA", module: "Data Armada", entityId: ins.meta.last_row_id,
    description: `Menambahkan armada baru: ${code} - ${fleetName}.`,
  });
  return c.json({ armada: { id: ins.meta.last_row_id, code, fleetName, plateNo, busType: body.busType || null, picName: body.picName || null } }, 201);
});

inventoryApp.get("/armada/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "employees:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const a = await c.env.DB.prepare("SELECT * FROM armada WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!a) return c.json({ error: "Armada tidak ditemukan." }, 404);
  const outs = await c.env.DB.prepare(
    `SELECT so.*, i.code AS item_code, i.name AS item_name, c.name AS cat_name
     FROM stock_out so JOIN items i ON i.id = so.item_id JOIN categories c ON c.id = i.category_id
     WHERE so.armada_id = ? ORDER BY so.date DESC LIMIT 100`
  ).bind(id).all<Record<string, unknown>>();
  return c.json({
    armada: {
      id: a.id, code: a.code, fleetName: a.fleet_name, plateNo: a.plate_no, busType: a.bus_type,
      division: a.division, picName: a.pic_name, phone: a.phone, notes: a.notes, isActive: Boolean(a.is_active),
      stockOuts: (outs.results || []).map((r) => ({
        id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit,
        takerName: r.taker_name, purpose: r.purpose,
        item: { code: r.item_code, name: r.item_name, unit: r.unit, category: { name: r.cat_name } },
      })),
    },
  });
});

inventoryApp.put("/armada/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "employees:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const body = await c.req.json<Record<string, unknown>>();
  const ex = await c.env.DB.prepare("SELECT * FROM armada WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!ex) return c.json({ error: "Armada tidak ditemukan." }, 404);
  const fleetName = body.fleetName !== undefined ? String(body.fleetName).trim() : String(ex.fleet_name);
  const plateNo = body.plateNo !== undefined ? (body.plateNo ? String(body.plateNo).trim().toUpperCase() : null) : ex.plate_no;
  const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(ex.is_active);
  await c.env.DB.prepare(
    "UPDATE armada SET fleet_name=?, plate_no=?, bus_type=?, division=?, pic_name=?, phone=?, notes=?, is_active=?, updated_at=? WHERE id=?"
  )
    .bind(fleetName, plateNo, body.busType ?? ex.bus_type, body.division ?? ex.division, body.picName ?? ex.pic_name, body.phone ?? ex.phone, body.notes ?? ex.notes, isActive, new Date().toISOString(), id)
    .run();
  return c.json({ armada: { id, fleetName, isActive: Boolean(isActive) } });
});

// ==================== SOURCES (SUMBER BARANG / SUPPLIER) ====================
inventoryApp.get("/sources", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "sources:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const status = c.req.query("status") || "all";
  const res = await c.env.DB.prepare(
    `SELECT s.*, (SELECT COUNT(*) FROM stock_in si WHERE si.source_id = s.id) AS in_cnt
     FROM stock_sources s ORDER BY s.is_active DESC, s.name ASC`
  ).all<Record<string, unknown>>();
  let list = (res.results || []).map((s) => ({
    id: s.id, code: s.code, name: s.name, sourceType: s.source_type, supplierName: s.supplier_name,
    address: s.address, contactNumber: s.contact_number, notes: s.notes, isActive: Boolean(s.is_active),
    _count: { stockIns: Number(s.in_cnt ?? 0) },
  }));
  if (status === "active") list = list.filter((s) => s.isActive);
  if (status === "inactive") list = list.filter((s) => !s.isActive);
  if (search) list = list.filter((s) => String(s.name).toLowerCase().includes(search) || String(s.code).toLowerCase().includes(search) || String(s.supplierName || "").toLowerCase().includes(search));
  return c.json({ sources: list });
});

inventoryApp.post("/sources", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "sources:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const body = await c.req.json<Record<string, unknown>>();
  const name = String(body.name || "").trim();
  const sourceType = String(body.sourceType || "").trim();
  if (!name || !sourceType) return c.json({ error: "Nama sumber dan jenis sumber wajib diisi." }, 400);
  const code = await generateSeqCodeD1(c.env.DB, "stock_sources", "code", "SMB", false);
  const now = new Date().toISOString();
  const supplierName = body.supplierName ? String(body.supplierName).trim() : name;
  const ins = await c.env.DB.prepare(
    `INSERT INTO stock_sources (code, name, source_type, supplier_name, address, contact_number, notes, is_active, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,1,?,?)`
  )
    .bind(code, name, sourceType, supplierName, body.address || null, body.contactNumber || null, body.notes || null, now, now)
    .run();
  await logActivityD1(c.env.DB, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "TAMBAH_SUMBER", module: "Data Sumber Barang", entityId: ins.meta.last_row_id,
    description: `Menambahkan sumber barang: ${code} - ${name}.`,
  });
  return c.json({ source: { id: ins.meta.last_row_id, code, name, sourceType, supplierName } }, 201);
});

inventoryApp.get("/sources/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "sources:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const s = await c.env.DB.prepare("SELECT * FROM stock_sources WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!s) return c.json({ error: "Sumber barang tidak ditemukan." }, 404);
  const ins = await c.env.DB.prepare(
    `SELECT si.*, i.code AS item_code, i.name AS item_name, c.name AS cat_name
     FROM stock_in si JOIN items i ON i.id = si.item_id JOIN categories c ON c.id = i.category_id
     WHERE si.source_id = ? ORDER BY si.date DESC LIMIT 100`
  ).bind(id).all<Record<string, unknown>>();
  return c.json({
    source: {
      id: s.id, code: s.code, name: s.name, sourceType: s.source_type, supplierName: s.supplier_name,
      address: s.address, contactNumber: s.contact_number, notes: s.notes, isActive: Boolean(s.is_active),
      stockIns: (ins.results || []).map((r) => ({
        id: r.id, transactionNo: r.transaction_no, date: r.date, quantity: r.quantity, unit: r.unit, invoiceNo: r.invoice_no,
        item: { code: r.item_code, name: r.item_name, unit: r.unit, category: { name: r.cat_name } },
      })),
    },
  });
});

inventoryApp.put("/sources/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "sources:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const body = await c.req.json<Record<string, unknown>>();
  const ex = await c.env.DB.prepare("SELECT * FROM stock_sources WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!ex) return c.json({ error: "Sumber barang tidak ditemukan." }, 404);
  const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(ex.is_active);
  await c.env.DB.prepare(
    "UPDATE stock_sources SET name=?, source_type=?, supplier_name=?, address=?, contact_number=?, notes=?, is_active=?, updated_at=? WHERE id=?"
  )
    .bind(body.name ?? ex.name, body.sourceType ?? ex.source_type, body.supplierName ?? ex.supplier_name, body.address ?? ex.address, body.contactNumber ?? ex.contact_number, body.notes ?? ex.notes, isActive, new Date().toISOString(), id)
    .run();
  return c.json({ source: { id, isActive: Boolean(isActive) } });
});

// ==================== OPNAME STOK ====================
inventoryApp.get("/opname", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "opname:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const status = c.req.query("status") || "all";
  const res = await c.env.DB.prepare(
    `SELECT op.*, u1.full_name AS creator_name, u2.full_name AS approver_name
     FROM stock_opname op
     JOIN users u1 ON u1.id = op.created_by_id
     LEFT JOIN users u2 ON u2.id = op.approved_by_id
     ORDER BY op.opname_date DESC, op.id DESC`
  ).all<Record<string, unknown>>();

  const detRes = await c.env.DB.prepare("SELECT opname_id, status FROM stock_opname_details").all<{ opname_id: number; status: string }>();
  const detMap = new Map<number, { totalItems: number; sesuai: number; kurang: number; lebih: number }>();
  for (const d of detRes.results || []) {
    const s = detMap.get(d.opname_id) || { totalItems: 0, sesuai: 0, kurang: 0, lebih: 0 };
    s.totalItems++;
    if (d.status === "SESUAI") s.sesuai++;
    else if (d.status === "KURANG") s.kurang++;
    else s.lebih++;
    detMap.set(d.opname_id, s);
  }

  let list = (res.results || []).map((op) => ({
    id: op.id, opnameNo: op.opname_no, periodName: op.period_name, opnameDate: op.opname_date,
    inspectorName: op.inspector_name, status: op.status, notes: op.notes, approvedAt: op.approved_at,
    createdBy: { fullName: op.creator_name },
    approvedBy: op.approver_name ? { fullName: op.approver_name } : null,
    summary: detMap.get(Number(op.id)) || { totalItems: 0, sesuai: 0, kurang: 0, lebih: 0 },
  }));
  if (status !== "all") list = list.filter((o) => o.status === status);
  return c.json({ opnames: list });
});

inventoryApp.post("/opname", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "opname:create");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const db = c.env.DB;
  const body = await c.req.json<Record<string, unknown>>();
  const periodName = String(body.periodName || "").trim();
  const opnameDateStr = String(body.opnameDate || "");
  const inspectorName = String(body.inspectorName || user.fullName).trim();
  const detailsInput = Array.isArray(body.details) ? body.details : [];
  if (!periodName || !opnameDateStr || detailsInput.length === 0) {
    return c.json({ error: "Periode, tanggal, dan daftar barang opname wajib diisi." }, 400);
  }

  const bals = await db.prepare("SELECT item_id, quantity FROM stock_balances").all<{ item_id: number; quantity: number }>();
  const balMap = new Map((bals.results || []).map((b) => [b.item_id, Number(b.quantity)]));

  const opnameNo = await generateSeqCodeD1(db, "stock_opname", "opname_no", "OPN", true);
  const opDate = new Date(opnameDateStr.includes("T") ? opnameDateStr : `${opnameDateStr}T12:00:00`).toISOString();
  const now = new Date().toISOString();

  const ins = await db.prepare(
    `INSERT INTO stock_opname (opname_no, period_name, opname_date, inspector_name, status, notes, created_by_id, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  )
    .bind(opnameNo, periodName, opDate, inspectorName, "MENUNGGU_PERSETUJUAN", body.notes || null, user.id, now, now)
    .run();
  const opnameId = Number(ins.meta.last_row_id);

  const stmts = detailsInput.map((d: { itemId: number; physicalStock: number; notes?: string }) => {
    const itemId = Number(d.itemId);
    const sys = balMap.get(itemId) ?? 0;
    const phys = Math.max(0, parseInt(String(d.physicalStock ?? 0), 10) || 0);
    const diff = phys - sys;
    const st = diff === 0 ? "SESUAI" : diff < 0 ? "KURANG" : "LEBIH";
    return db
      .prepare("INSERT INTO stock_opname_details (opname_id, item_id, system_stock, physical_stock, difference, status, notes) VALUES (?,?,?,?,?,?,?)")
      .bind(opnameId, itemId, sys, phys, diff, st, d.notes || null);
  });
  if (stmts.length > 0) await db.batch(stmts);

  await logActivityD1(db, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "BUAT_OPNAME", module: "Opname Stok", entityId: opnameId,
    description: `Membuat laporan opname ${opnameNo} (${periodName}) sebanyak ${stmts.length} barang.`,
  });
  return c.json({ opname: { id: opnameId, opnameNo } }, 201);
});

inventoryApp.get("/opname/:id", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "opname:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const id = parseInt(c.req.param("id"), 10);
  const op = await c.env.DB.prepare(
    `SELECT op.*, u1.full_name AS creator_name, u2.full_name AS approver_name
     FROM stock_opname op JOIN users u1 ON u1.id = op.created_by_id LEFT JOIN users u2 ON u2.id = op.approved_by_id WHERE op.id=?`
  ).bind(id).first<Record<string, unknown>>();
  if (!op) return c.json({ error: "Data opname tidak ditemukan." }, 404);

  const dets = await c.env.DB.prepare(
    `SELECT d.*, i.code AS item_code, i.name AS item_name, i.unit, c.name AS cat_name
     FROM stock_opname_details d JOIN items i ON i.id = d.item_id JOIN categories c ON c.id = i.category_id
     WHERE d.opname_id = ? ORDER BY i.name ASC`
  ).bind(id).all<Record<string, unknown>>();

  return c.json({
    opname: {
      id: op.id, opnameNo: op.opname_no, periodName: op.period_name, opnameDate: op.opname_date,
      inspectorName: op.inspector_name, status: op.status, notes: op.notes,
      approvedAt: op.approved_at, approvalNotes: op.approval_notes,
      createdBy: { fullName: op.creator_name },
      approvedBy: op.approver_name ? { fullName: op.approver_name } : null,
      details: (dets.results || []).map((d) => ({
        id: d.id, itemId: d.item_id, systemStock: d.system_stock, physicalStock: d.physical_stock,
        difference: d.difference, status: d.status, notes: d.notes,
        item: { id: d.item_id, code: d.item_code, name: d.item_name, unit: d.unit, category: { name: d.cat_name } },
      })),
    },
  });
});

inventoryApp.post("/opname/:id/approve", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "opname:approve");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const db = c.env.DB;
  const id = parseInt(c.req.param("id"), 10);
  const body = await c.req.json<Record<string, unknown>>();
  const decision = String(body.decision || "").toUpperCase();
  if (!["APPROVE", "REJECT"].includes(decision)) return c.json({ error: "Keputusan tidak valid." }, 400);

  const op = await db.prepare("SELECT * FROM stock_opname WHERE id=?").bind(id).first<Record<string, unknown>>();
  if (!op) return c.json({ error: "Opname tidak ditemukan." }, 404);
  if (op.status === "DISETUJUI" || op.status === "DITOLAK") {
    return c.json({ error: `Opname sudah berstatus ${op.status}.` }, 400);
  }
  const now = new Date().toISOString();

  if (decision === "REJECT") {
    await db.prepare("UPDATE stock_opname SET status='DITOLAK', approved_by_id=?, approved_at=?, approval_notes=?, updated_at=? WHERE id=?")
      .bind(user.id, now, body.approvalNotes || null, now, id)
      .run();
    await logActivityD1(db, {
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "TOLAK_OPNAME", module: "Opname Stok", entityId: id,
      description: `Menolak opname ${op.opname_no}.`,
    });
    return c.json({ message: "Hasil opname ditolak. Stok sistem tidak berubah." });
  }

  const dets = await db.prepare("SELECT item_id, physical_stock, difference FROM stock_opname_details WHERE opname_id=?").bind(id).all<{ item_id: number; physical_stock: number; difference: number }>();
  const adj = (dets.results || []).filter((d) => d.difference !== 0);
  const stmts = [
    ...adj.map((d) =>
      db.prepare("INSERT INTO stock_balances (item_id, quantity, updated_at) VALUES (?,?,?) ON CONFLICT(item_id) DO UPDATE SET quantity=excluded.quantity, updated_at=excluded.updated_at")
        .bind(d.item_id, Math.max(0, d.physical_stock), now)
    ),
    db.prepare("UPDATE stock_opname SET status='DISETUJUI', approved_by_id=?, approved_at=?, approval_notes=?, updated_at=? WHERE id=?")
      .bind(user.id, now, body.approvalNotes || null, now, id),
  ];
  await db.batch(stmts);

  await logActivityD1(db, {
    userId: user.id, userName: user.fullName, userRole: user.role,
    action: "SETUJUI_OPNAME", module: "Opname Stok", entityId: id,
    description: `Menyetujui opname ${op.opname_no}. ${adj.length} stok barang disesuaikan.`,
  });
  return c.json({ message: `Opname disetujui! ${adj.length} stok barang telah disesuaikan.` });
});
