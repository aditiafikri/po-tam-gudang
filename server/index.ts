import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { clearSessionCookie, getSessionUser, setSessionCookie } from "./auth";
import { logActivity } from "../src/lib/activity";
import { UserRole } from "../src/lib/rbac";
import { inventoryRouter } from "./routes/inventory";
import { adminRouter } from "./routes/admin";

const app = express();
const PORT = parseInt(process.env.API_PORT || "3002", 10);

app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());

// Serve uploaded files
const uploadsRoot = path.join(process.cwd(), "public", "uploads");
fs.mkdirSync(uploadsRoot, { recursive: true });
app.use("/uploads", express.static(uploadsRoot));

// File upload (multer)
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf", ".svg"]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.post("/api/upload", upload.single("file"), async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) return res.status(401).json({ error: "Tidak terautentikasi." });
  const file = req.file;
  if (!file) return res.status(400).json({ error: "File tidak ditemukan." });

  const ext = path.extname(file.originalname).toLowerCase() || ".bin";
  if (!ALLOWED_EXT.has(ext)) {
    return res.status(400).json({ error: "Format file harus JPG, PNG, WEBP, SVG, atau PDF." });
  }

  const folder = String(req.body.folder || "documents").replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = path.join(uploadsRoot, folder);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(dir, filename), file.buffer);
  res.status(201).json({ url: `/uploads/${folder}/${filename}` });
});

// ==================== AUTH ROUTES ====================
app.post("/api/auth/login", async (req, res) => {
  try {
    const identifier = String(req.body.username || "").trim();
    const password = String(req.body.password || "");
    if (!identifier || !password) {
      return res.status(400).json({ error: "Username/email dan kata sandi wajib diisi." });
    }

    const user = await prisma.user.findFirst({
      where: { OR: [{ username: identifier }, { email: identifier }] },
    });
    if (!user) return res.status(401).json({ error: "Username atau kata sandi salah." });
    if (!user.isActive) return res.status(403).json({ error: "Akun Anda dinonaktifkan. Hubungi Super Admin." });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: "Username atau kata sandi salah." });

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "LOGIN", module: "Autentikasi", entityType: "User", entityId: user.id,
      description: `${user.fullName} (${user.username}) berhasil masuk ke sistem.`,
    });

    setSessionCookie(res, {
      userId: user.id, username: user.username, fullName: user.fullName, role: user.role as UserRole,
    });
    res.json({
      user: { id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role },
    });
  } catch (err) {
    console.error("Login error:", err);
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("Authentication failed") || msg.includes("Access denied") || msg.includes("Can't reach") || msg.includes("Unknown database")) {
      return res.status(500).json({ error: "Gagal terhubung ke database MySQL. Periksa DATABASE_URL di file .env." });
    }
    res.status(500).json({ error: "Terjadi kesalahan saat memproses login." });
  }
});

app.post("/api/auth/logout", async (req, res) => {
  const user = await getSessionUser(req);
  if (user) {
    await logActivity({
      userId: user.id, userName: user.fullName, userRole: user.role,
      action: "LOGOUT", module: "Autentikasi", entityType: "User", entityId: user.id,
      description: `${user.fullName} keluar dari sistem.`,
    });
  }
  clearSessionCookie(res);
  res.json({ message: "Berhasil keluar." });
});

app.get("/api/auth/me", async (req, res) => {
  const user = await getSessionUser(req);
  if (!user) return res.status(401).json({ user: null });
  const company = await prisma.companyProfile.findFirst();
  res.json({ user, company });
});

// Mount domain routers
app.use("/api", inventoryRouter);
app.use("/api", adminRouter);

// Production static frontend serving (when `dist` exists)
const distDir = path.join(process.cwd(), "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`  TAM WMS API  ready on http://localhost:${PORT} (MySQL tam_warehouse)`);
});
