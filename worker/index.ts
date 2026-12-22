import { Hono } from "hono";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Env, clearSessionCookie, getSessionUser, logActivityD1, setSessionCookie } from "./helpers";
import { inventoryApp } from "./routes-inventory";
import { adminApp } from "./routes-admin";
import { UserRole } from "../src/lib/rbac";

const app = new Hono<{ Bindings: Env }>();

// ==================== AUTH ====================
app.post("/api/auth/login", async (c) => {
  try {
    const body = await c.req.json<Record<string, unknown>>();
    const identifier = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!identifier || !password) {
      return c.json({ error: "Username/email dan kata sandi wajib diisi." }, 400);
    }

    const user = await c.env.DB.prepare(
      "SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1"
    )
      .bind(identifier, identifier)
      .first<{
        id: number;
        username: string;
        email: string;
        password_hash: string;
        full_name: string;
        role: string;
        is_active: number;
      }>();

    if (!user) return c.json({ error: "Username atau kata sandi salah." }, 401);
    if (!user.is_active) return c.json({ error: "Akun Anda dinonaktifkan. Hubungi Super Admin." }, 403);

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return c.json({ error: "Username atau kata sandi salah." }, 401);

    const now = new Date().toISOString();
    await c.env.DB.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").bind(now, user.id).run();

    await logActivityD1(c.env.DB, {
      userId: user.id,
      userName: user.full_name,
      userRole: user.role,
      action: "LOGIN",
      module: "Autentikasi",
      entityType: "User",
      entityId: user.id,
      description: `${user.full_name} (${user.username}) berhasil masuk ke sistem.`,
    });

    setSessionCookie(c, {
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role as UserRole,
    });

    return c.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Worker login error:", err);
    return c.json({ error: "Terjadi kesalahan saat memproses login di Cloudflare D1." }, 500);
  }
});

app.post("/api/auth/logout", async (c) => {
  const user = await getSessionUser(c);
  if (user) {
    await logActivityD1(c.env.DB, {
      userId: user.id,
      userName: user.fullName,
      userRole: user.role,
      action: "LOGOUT",
      module: "Autentikasi",
      description: `${user.fullName} keluar dari sistem.`,
    });
  }
  clearSessionCookie(c);
  return c.json({ message: "Berhasil keluar." });
});

app.get("/api/auth/me", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ user: null }, 401);
  const row = await c.env.DB.prepare("SELECT * FROM company_profile LIMIT 1").first<Record<string, unknown>>();
  const company = row
    ? {
        id: row.id,
        companyName: row.company_name,
        operationalName: row.operational_name,
        logoPath: row.logo_path,
        address: row.address,
        phone: row.phone,
        email: row.email,
        website: row.website,
        additionalInfo: row.additional_info,
      }
    : null;
  return c.json({ user, company });
});

// ==================== FILE UPLOADS IN D1 ====================
app.post("/api/upload", async (c) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: "Tidak terautentikasi." }, 401);

  const formData = await c.req.formData();
  const file = formData.get("file");
  const folder = String(formData.get("folder") || "documents").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!file || !(file instanceof File)) return c.json({ error: "File tidak ditemukan." }, 400);
  if (file.size > 1.5 * 1024 * 1024) {
    return c.json({ error: "Ukuran file maksimal 1.5 MB untuk penyimpanan D1." }, 400);
  }

  const arr = await file.arrayBuffer();
  const base64 = Buffer.from(arr).toString("base64");
  const id = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const mime = file.type || "application/octet-stream";

  await c.env.DB.prepare(
    "INSERT INTO uploaded_files (id, folder, mime_type, data_base64, created_at) VALUES (?,?,?,?,?)"
  )
    .bind(id, folder, mime, base64, new Date().toISOString())
    .run();

  return c.json({ url: `/uploads/${id}` }, 201);
});

app.get("/uploads/:id", async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT mime_type, data_base64 FROM uploaded_files WHERE id = ?")
    .bind(id)
    .first<{ mime_type: string; data_base64: string }>();
  if (!row) return c.text("File tidak ditemukan", 404);
  const bytes = Buffer.from(row.data_base64, "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": row.mime_type,
      "Cache-Control": "public, max-age=31536000",
    },
  });
});

// Mount inventory & admin routers
app.route("/api", inventoryApp);
app.route("/api", adminApp);

// Serve static Vite SPA assets for all other routes
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
