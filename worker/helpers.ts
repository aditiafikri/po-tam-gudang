import crypto from "crypto";
import type { Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { hasPermission, Permission, UserRole } from "../src/lib/rbac";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  AUTH_SECRET?: string;
}

export interface SessionPayload {
  userId: number;
  username: string;
  fullName: string;
  role: UserRole;
  exp: number;
}

export interface SessionUser {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

const COOKIE_NAME = "tam_wms_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 12;

function getSecret(env: Env): string {
  return env.AUTH_SECRET || "tam-wms-fallback-secret-key-2026";
}

export function signToken(env: Env, payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret(env)).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyToken(env: Env, token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", getSecret(env)).update(encoded).digest("base64url");
    if (sig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
    const decoded = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function getSessionUser(c: Context<{ Bindings: Env }>): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE_NAME);
  if (!token) return null;
  const payload = verifyToken(c.env, token);
  if (!payload) return null;

  const row = await c.env.DB.prepare(
    "SELECT id, username, email, full_name, role, is_active FROM users WHERE id = ?"
  )
    .bind(payload.userId)
    .first<{
      id: number;
      username: string;
      email: string;
      full_name: string;
      role: string;
      is_active: number;
    }>();

  if (!row || !row.is_active) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    role: row.role as UserRole,
    isActive: Boolean(row.is_active),
  };
}

export function setSessionCookie(c: Context<{ Bindings: Env }>, payload: Omit<SessionPayload, "exp">) {
  const token = signToken(c.env, payload);
  const isHttps = c.req.url.startsWith("https://");
  setCookie(c, COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export function clearSessionCookie(c: Context<{ Bindings: Env }>) {
  deleteCookie(c, COOKIE_NAME, { path: "/" });
}

export async function requirePerm(
  c: Context<{ Bindings: Env }>,
  permission: Permission
): Promise<{ user: SessionUser; status: 200 } | { user: null; status: 401 | 403 }> {
  const user = await getSessionUser(c);
  if (!user) {
    return { user: null, status: 401 };
  }
  if (!hasPermission(user.role, permission)) {
    return { user: null, status: 403 };
  }
  return { user, status: 200 };
}

export async function logActivityD1(
  db: D1Database,
  params: {
    userId?: number | null;
    userName: string;
    userRole: string;
    action: string;
    module: string;
    entityType?: string;
    entityId?: string | number;
    description: string;
  }
) {
  try {
    await db
      .prepare(
        `INSERT INTO activity_logs (user_id, user_name, user_role, action, module, entity_type, entity_id, description, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        params.userId ?? null,
        params.userName,
        params.userRole,
        params.action,
        params.module,
        params.entityType ?? null,
        params.entityId !== undefined ? String(params.entityId) : null,
        params.description,
        new Date().toISOString()
      )
      .run();
  } catch (err) {
    console.error("D1 logActivity error:", err);
  }
}

function getYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export async function generateItemCodeD1(db: D1Database, categoryId: number): Promise<string> {
  const cat = await db.prepare("SELECT code_prefix FROM categories WHERE id = ?").bind(categoryId).first<{ code_prefix: string }>();
  const pref = await db.prepare("SELECT value FROM system_settings WHERE key = 'item_code_prefix'").first<{ value: string }>();
  const basePrefix = (pref?.value || "TAM").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const catPrefix = (cat?.code_prefix || "BRG").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const fullPrefix = `${basePrefix}-${catPrefix}-`;
  const last = await db
    .prepare("SELECT code FROM items WHERE code LIKE ? ORDER BY code DESC LIMIT 1")
    .bind(`${fullPrefix}%`)
    .first<{ code: string }>();
  let nextNum = 1;
  if (last) {
    const parts = last.code.split("-");
    const n = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(n)) nextNum = n + 1;
  }
  return `${fullPrefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateSeqCodeD1(
  db: D1Database,
  table: string,
  column: string,
  prefix: string,
  withYM = true
): Promise<string> {
  const fullPrefix = withYM ? `${prefix}-${getYearMonth()}-` : `${prefix}-`;
  const last = await db
    .prepare(`SELECT ${column} AS val FROM ${table} WHERE ${column} LIKE ? ORDER BY ${column} DESC LIMIT 1`)
    .bind(`${fullPrefix}%`)
    .first<{ val: string }>();
  let nextNum = 1;
  if (last) {
    const n = parseInt(last.val.slice(fullPrefix.length), 10);
    if (!isNaN(n)) nextNum = n + 1;
  }
  return `${fullPrefix}${String(nextNum).padStart(4, "0")}`;
}
