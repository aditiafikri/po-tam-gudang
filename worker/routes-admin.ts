import { Hono } from "hono";
import bcrypt from "bcryptjs";
import { Env, logActivityD1, requirePerm } from "./helpers";
import { isValidRole } from "../src/lib/rbac";

export const adminApp = new Hono<{ Bindings: Env }>();

// ==================== REPORTS ====================
adminApp.get("/reports", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "reports:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const type = c.req.query("type") || "stock";
  const startDate = c.req.query("startDate") || "";
  const endDate = c.req.query("endDate") || "";
  const categoryId = c.req.query("categoryId") || "all";
  const search = (c.req.query("search") || "").trim().toLowerCase();
  const stockStatus = c.req.query("stockStatus") || "all";
  const sourceId = c.req.query("sourceId") || "all";
  const armadaId = c.req.query("armadaId") || "all";
  const busUnitNo = (c.req.query("busUnitNo") || "").trim().toLowerCase();

  const startDt = startDate ? new Date(`${startDate}T00:00:00`) : null;
  const endDt = endDate ? new Date(`${endDate}T23:59:59`) : null;

  if (type === "stock") {
    const res = await db
      .prepare(
        `SELECT i.*, c.name AS category_name, COALESCE(sb.quantity, 0) AS qty, COALESCE(sb.updated_at, i.updated_at) AS bal_updated
         FROM items i
         JOIN categories c ON c.id = i.category_id
         LEFT JOIN stock_balances sb ON sb.item_id = i.id
         WHERE i.is_active = 1
         ORDER BY c.name ASC, i.name ASC`
      )
      .all<Record<string, unknown>>();

    let rows = (res.results || []).map((i) => {
      const qty = Number(i.qty ?? 0);
      const minStock = Number(i.min_stock ?? 5);
      const status = qty <= 0 ? "Habis" : qty <= minStock ? "Menipis" : "Tersedia";
      return {
        id: i.id,
        code: i.code,
        name: i.name,
        categoryId: i.category_id,
        category: i.category_name,
        brand: i.brand || "-",
        unit: i.unit,
        quantity: qty,
        minStock,
        status,
        lastSourceName: i.last_source_name || "-",
        unitPrice: Number(i.unit_price ?? 0),
        totalValue: Number(i.unit_price ?? 0) * qty,
        updatedAt: i.bal_updated,
      };
    });

    if (categoryId !== "all") rows = rows.filter((r) => String(r.categoryId) === categoryId);
    if (startDt || endDt) {
      rows = rows.filter((r) => {
        const dt = new Date(String(r.updatedAt));
        if (startDt && dt < startDt) return false;
        if (endDt && dt > endDt) return false;
        return true;
      });
    }
    if (stockStatus !== "all") rows = rows.filter((r) => r.status.toLowerCase() === stockStatus.toLowerCase());
    if (search) rows = rows.filter((r) => String(r.name).toLowerCase().includes(search) || String(r.code).toLowerCase().includes(search));

    return c.json({
      type,
      rows,
      totals: {
        totalItems: rows.length,
        totalQuantity: rows.reduce((s, r) => s + r.quantity, 0),
        totalValue: rows.reduce((s, r) => s + r.totalValue, 0),
      },
    });
  }

  if (type === "stock_in") {
    const res = await db
      .prepare(
        `SELECT si.*, i.code AS item_code, i.name AS item_name, i.category_id, c.name AS category_name, s.name AS src_name
         FROM stock_in si
         JOIN items i ON i.id = si.item_id
         JOIN categories c ON c.id = i.category_id
         LEFT JOIN stock_sources s ON s.id = si.source_id
         ORDER BY si.date DESC, si.id DESC`
      )
      .all<Record<string, unknown>>();

    let rows = (res.results || []).map((r) => ({
      id: r.id,
      transactionNo: r.transaction_no,
      date: r.date,
      itemCode: r.item_code,
      itemName: r.item_name,
      categoryId: r.category_id,
      category: r.category_name,
      quantity: Number(r.quantity),
      unit: r.unit,
      sourceId: r.source_id,
      sourceName: r.src_name || r.source_name || "-",
      supplierName: r.supplier_name || "-",
      invoiceNo: r.invoice_no || "-",
      unitPrice: Number(r.unit_price ?? 0),
      totalPrice: Number(r.unit_price ?? 0) * Number(r.quantity),
      receiverName: r.receiver_name,
      notes: r.notes || "-",
    }));

    if (startDt || endDt) {
      rows = rows.filter((r) => {
        const dt = new Date(String(r.date));
        if (startDt && dt < startDt) return false;
        if (endDt && dt > endDt) return false;
        return true;
      });
    }
    if (categoryId !== "all") rows = rows.filter((r) => String(r.categoryId) === categoryId);
    if (sourceId !== "all") rows = rows.filter((r) => String(r.sourceId) === sourceId);
    if (search) rows = rows.filter((r) => String(r.itemName).toLowerCase().includes(search) || String(r.itemCode).toLowerCase().includes(search) || String(r.transactionNo).toLowerCase().includes(search));

    return c.json({ type, rows, totals: { totalTransactions: rows.length, totalQuantity: rows.reduce((s, r) => s + r.quantity, 0) } });
  }

  if (type === "stock_out") {
    const res = await db
      .prepare(
        `SELECT so.*, i.code AS item_code, i.name AS item_name, i.category_id, c.name AS category_name,
                a.fleet_name, a.plate_no
         FROM stock_out so
         JOIN items i ON i.id = so.item_id
         JOIN categories c ON c.id = i.category_id
         LEFT JOIN armada a ON a.id = so.armada_id
         ORDER BY so.date DESC, so.id DESC`
      )
      .all<Record<string, unknown>>();

    let rows = (res.results || []).map((r) => ({
      id: r.id,
      transactionNo: r.transaction_no,
      date: r.date,
      itemCode: r.item_code,
      itemName: r.item_name,
      categoryId: r.category_id,
      category: r.category_name,
      quantity: Number(r.quantity),
      unit: r.unit,
      armadaId: r.armada_id,
      takerName: r.taker_name,
      takerPosition: r.taker_position || "-",
      division: r.division || "-",
      busUnitNo: r.fleet_name
        ? r.plate_no
          ? `${r.fleet_name} (${r.plate_no})`
          : String(r.fleet_name)
        : String(r.bus_unit_no || "-"),
      purpose: r.purpose,
      handoverOfficer: r.handover_officer,
      notes: r.notes || "-",
    }));

    if (startDt || endDt) {
      rows = rows.filter((r) => {
        const dt = new Date(String(r.date));
        if (startDt && dt < startDt) return false;
        if (endDt && dt > endDt) return false;
        return true;
      });
    }
    if (categoryId !== "all") rows = rows.filter((r) => String(r.categoryId) === categoryId);
    if (armadaId !== "all") rows = rows.filter((r) => String(r.armadaId) === armadaId);
    if (busUnitNo) rows = rows.filter((r) => r.busUnitNo.toLowerCase().includes(busUnitNo));
    if (search) rows = rows.filter((r) => String(r.itemName).toLowerCase().includes(search) || String(r.itemCode).toLowerCase().includes(search) || r.busUnitNo.toLowerCase().includes(search));

    return c.json({ type, rows, totals: { totalTransactions: rows.length, totalQuantity: rows.reduce((s, r) => s + r.quantity, 0) } });
  }

  // Opname report
  const res = await db
    .prepare(
      `SELECT op.opname_no, op.period_name, op.opname_date, op.inspector_name, op.status AS approval_status,
              u.full_name AS approved_by, d.system_stock, d.physical_stock, d.difference, d.status AS result_status, d.notes,
              i.code AS item_code, i.name AS item_name, i.unit, i.category_id, c.name AS category_name
       FROM stock_opname_details d
       JOIN stock_opname op ON op.id = d.opname_id
       JOIN items i ON i.id = d.item_id
       JOIN categories c ON c.id = i.category_id
       LEFT JOIN users u ON u.id = op.approved_by_id
       ORDER BY op.opname_date DESC, op.id DESC`
    )
    .all<Record<string, unknown>>();

  let rows = (res.results || []).map((r) => ({
    opnameNo: r.opname_no,
    periodName: r.period_name,
    opnameDate: r.opname_date,
    inspectorName: r.inspector_name,
    approvalStatus: r.approval_status,
    approvedBy: r.approved_by || "-",
    itemCode: r.item_code,
    itemName: r.item_name,
    categoryId: r.category_id,
    category: r.category_name,
    unit: r.unit,
    systemStock: Number(r.system_stock),
    physicalStock: Number(r.physical_stock),
    difference: Number(r.difference),
    resultStatus: r.result_status,
    notes: r.notes || "-",
  }));

  if (startDt || endDt) {
    rows = rows.filter((r) => {
      const dt = new Date(String(r.opnameDate));
      if (startDt && dt < startDt) return false;
      if (endDt && dt > endDt) return false;
      return true;
    });
  }
  if (categoryId !== "all") rows = rows.filter((r) => String(r.categoryId) === categoryId);
  if (search) rows = rows.filter((r) => String(r.itemName).toLowerCase().includes(search) || String(r.opnameNo).toLowerCase().includes(search));

  return c.json({ type: "opname", rows, totals: { totalRecords: rows.length } });
});

// ==================== ACTIVITY LOGS ====================
adminApp.get("/activity-logs", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "activity_logs:view");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const search = (c.req.query("search") || "").trim().toLowerCase();
  const moduleFilter = c.req.query("module") || "all";
  const startDate = c.req.query("startDate") || "";
  const endDate = c.req.query("endDate") || "";
  const page = Math.max(1, parseInt(c.req.query("page") || "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(c.req.query("pageSize") || "20", 10) || 20));

  const res = await c.env.DB.prepare("SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 1000").all<Record<string, unknown>>();
  let logs = (res.results || []).map((l) => ({
    id: l.id,
    userName: l.user_name,
    userRole: l.user_role,
    action: l.action,
    module: l.module,
    description: l.description,
    createdAt: l.created_at,
  }));

  if (moduleFilter !== "all") logs = logs.filter((l) => l.module === moduleFilter);
  if (startDate) logs = logs.filter((l) => new Date(String(l.createdAt)) >= new Date(`${startDate}T00:00:00`));
  if (endDate) logs = logs.filter((l) => new Date(String(l.createdAt)) <= new Date(`${endDate}T23:59:59`));
  if (search) {
    logs = logs.filter(
      (l) =>
        String(l.userName).toLowerCase().includes(search) ||
        String(l.action).toLowerCase().includes(search) ||
        String(l.module).toLowerCase().includes(search) ||
        String(l.description).toLowerCase().includes(search)
    );
  }

  const total = logs.length;
  return c.json({
    logs: logs.slice((page - 1) * pageSize, page * pageSize),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

// ==================== COMPANY PROFILE ====================
adminApp.get("/company-profile", async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM company_profile LIMIT 1").first<Record<string, unknown>>();
  if (!row) return c.json({ profile: null });
  return c.json({
    profile: {
      id: row.id,
      companyName: row.company_name,
      operationalName: row.operational_name,
      logoPath: row.logo_path,
      address: row.address,
      phone: row.phone,
      email: row.email,
      website: row.website,
      additionalInfo: row.additional_info,
    },
  });
});

adminApp.put("/company-profile", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "company_profile:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const body = await c.req.json<Record<string, unknown>>();
  const companyName = String(body.companyName || "").trim();
  const operationalName = String(body.operationalName || "").trim();
  if (!companyName || !operationalName) {
    return c.json({ error: "Nama perusahaan dan operasional wajib diisi." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT id, logo_path FROM company_profile LIMIT 1").first<{ id: number; logo_path: string | null }>();
  const logoPath = body.logoPath ? String(body.logoPath).trim() : existing?.logo_path || "/logo-tam.png";
  const now = new Date().toISOString();

  if (existing) {
    await c.env.DB.prepare(
      `UPDATE company_profile SET company_name=?, operational_name=?, logo_path=?, address=?, phone=?, email=?, website=?, additional_info=?, updated_at=? WHERE id=?`
    )
      .bind(companyName, operationalName, logoPath, body.address || null, body.phone || null, body.email || null, body.website || null, body.additionalInfo || null, now, existing.id)
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO company_profile (company_name, operational_name, logo_path, address, phone, email, website, additional_info, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`
    )
      .bind(companyName, operationalName, logoPath, body.address || null, body.phone || null, body.email || null, body.website || null, body.additionalInfo || null, now)
      .run();
  }

  await logActivityD1(c.env.DB, {
    userId: user.id,
    userName: user.fullName,
    userRole: user.role,
    action: "EDIT_PROFIL_PERUSAHAAN",
    module: "Profil Perusahaan",
    description: `Memperbarui profil perusahaan ${companyName}.`,
  });

  return c.json({ profile: { companyName, operationalName, logoPath, ...body } });
});

// ==================== USERS ====================
adminApp.get("/users", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "users:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);
  const res = await c.env.DB.prepare(
    "SELECT id, username, email, full_name, role, is_active, last_login_at, created_at FROM users ORDER BY is_active DESC, created_at ASC"
  ).all<Record<string, unknown>>();
  return c.json({
    users: (res.results || []).map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      fullName: u.full_name,
      role: u.role,
      isActive: Boolean(u.is_active),
      lastLoginAt: u.last_login_at,
      createdAt: u.created_at,
    })),
  });
});

adminApp.post("/users", async (c) => {
  const { user: currentUser, status: authStatus } = await requirePerm(c, "users:manage");
  if (!currentUser) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const body = await c.req.json<Record<string, unknown>>();
  const username = String(body.username || "").trim().toLowerCase();
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.fullName || "").trim();
  const password = String(body.password || "");
  const role = String(body.role || "ADMIN_GUDANG");

  if (!username || !email || !fullName || password.length < 6 || !isValidRole(role)) {
    return c.json({ error: "Data pengguna tidak valid (password minimal 6 karakter)." }, 400);
  }
  const exists = await c.env.DB.prepare("SELECT id FROM users WHERE username = ? OR email = ?").bind(username, email).first();
  if (exists) return c.json({ error: "Username atau email sudah terdaftar." }, 409);

  const hash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();
  const ins = await c.env.DB.prepare(
    "INSERT INTO users (username, email, password_hash, full_name, role, is_active, created_at, updated_at) VALUES (?,?,?,?,?,1,?,?)"
  )
    .bind(username, email, hash, fullName, role, now, now)
    .run();

  await logActivityD1(c.env.DB, {
    userId: currentUser.id,
    userName: currentUser.fullName,
    userRole: currentUser.role,
    action: "TAMBAH_PENGGUNA",
    module: "Manajemen Pengguna",
    entityId: ins.meta.last_row_id,
    description: `Menambahkan pengguna baru: ${fullName} (${role}).`,
  });
  return c.json({ user: { id: ins.meta.last_row_id, username, email, fullName, role, isActive: true } }, 201);
});

adminApp.put("/users/:id", async (c) => {
  const { user: currentUser, status: authStatus } = await requirePerm(c, "users:manage");
  if (!currentUser) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const id = parseInt(c.req.param("id"), 10);
  if (isNaN(id)) return c.json({ error: "ID tidak valid." }, 400);
  const body = await c.req.json<Record<string, unknown>>();

  if (body.isActive === false && id === currentUser.id) {
    return c.json({ error: "Tidak dapat menonaktifkan akun sendiri." }, 400);
  }

  const existing = await c.env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!existing) return c.json({ error: "Pengguna tidak ditemukan." }, 404);

  const fullName = body.fullName !== undefined ? String(body.fullName).trim() : String(existing.full_name);
  const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : String(existing.email);
  const role = body.role !== undefined ? String(body.role) : String(existing.role);
  if (!isValidRole(role)) return c.json({ error: "Role tidak valid." }, 400);
  const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : Number(existing.is_active);
  let passwordHash = String(existing.password_hash);
  if (body.password && String(body.password).trim().length > 0) {
    if (String(body.password).length < 6) return c.json({ error: "Password min 6 karakter." }, 400);
    passwordHash = await bcrypt.hash(String(body.password), 10);
  }

  await c.env.DB.prepare(
    "UPDATE users SET full_name=?, email=?, role=?, is_active=?, password_hash=?, updated_at=? WHERE id=?"
  )
    .bind(fullName, email, role, isActive, passwordHash, new Date().toISOString(), id)
    .run();

  await logActivityD1(c.env.DB, {
    userId: currentUser.id,
    userName: currentUser.fullName,
    userRole: currentUser.role,
    action: "EDIT_PENGGUNA",
    module: "Manajemen Pengguna",
    entityId: id,
    description: `Memperbarui pengguna ${fullName} (${role}).`,
  });

  return c.json({ user: { id, username: existing.username, email, fullName, role, isActive: Boolean(isActive) } });
});

// ==================== SETTINGS & BACKUP ====================
adminApp.get("/settings", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "settings:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const rows = await db.prepare("SELECT key, value FROM system_settings").all<{ key: string; value: string }>();
  const settings: Record<string, string> = {};
  for (const r of rows.results || []) settings[r.key] = r.value;

  const count = async (sql: string) => (await db.prepare(sql).first<{ c: number }>())?.c ?? 0;
  const stats = {
    users: await count("SELECT COUNT(*) AS c FROM users"),
    categories: await count("SELECT COUNT(*) AS c FROM categories WHERE is_active = 1"),
    items: await count("SELECT COUNT(*) AS c FROM items WHERE is_active = 1"),
    stockIn: await count("SELECT COUNT(*) AS c FROM stock_in"),
    stockOut: await count("SELECT COUNT(*) AS c FROM stock_out"),
    opnames: await count("SELECT COUNT(*) AS c FROM stock_opname"),
    logs: await count("SELECT COUNT(*) AS c FROM activity_logs"),
  };

  return c.json({ settings, stats });
});

adminApp.put("/settings", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "settings:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const body = await c.req.json<Record<string, unknown>>();
  const entries = Object.entries(body.settings || {}) as Array<[string, unknown]>;
  const now = new Date().toISOString();
  for (const [key, val] of entries) {
    await c.env.DB.prepare(
      "INSERT INTO system_settings (key, value, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at"
    )
      .bind(key, String(val ?? ""), now)
      .run();
  }

  await logActivityD1(c.env.DB, {
    userId: user.id,
    userName: user.fullName,
    userRole: user.role,
    action: "UBAH_PENGATURAN",
    module: "Pengaturan",
    description: "Memperbarui pengaturan sistem.",
  });
  return c.json({ message: "Pengaturan berhasil disimpan." });
});

adminApp.get("/settings/backup", async (c) => {
  const { user: user, status: authStatus } = await requirePerm(c, "settings:manage");
  if (!user) return c.json({ error: authStatus === 401 ? "Sesi berakhir. Silakan login kembali." : "Akses ditolak." }, authStatus);

  const db = c.env.DB;
  const all = async (t: string) => (await db.prepare(`SELECT * FROM ${t}`).all()).results || [];
  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: user.fullName,
    application: "TAM WAREHOUSE MANAGEMENT SYSTEM (Cloudflare D1)",
    data: {
      companyProfile: await all("company_profile"),
      categories: await all("categories"),
      items: await all("items"),
      stockBalances: await all("stock_balances"),
      armada: await all("armada"),
      employees: await all("employees"),
      suppliers: await all("suppliers"),
      stockSources: await all("stock_sources"),
      stockIn: await all("stock_in"),
      stockOut: await all("stock_out"),
      stockOpname: await all("stock_opname"),
      stockOpnameDetails: await all("stock_opname_details"),
      activityLogs: await all("activity_logs"),
      systemSettings: await all("system_settings"),
    },
  };

  await logActivityD1(db, {
    userId: user.id,
    userName: user.fullName,
    userRole: user.role,
    action: "BACKUP_DATABASE",
    module: "Pengaturan",
    description: "Mengunduh arsip backup database Cloudflare D1.",
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="backup-tam-wms-d1-${dateTag}.json"`,
    },
  });
});
