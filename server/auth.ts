import crypto from "crypto";
import type { Request, Response } from "express";
import { prisma } from "../src/lib/prisma";
import { hasPermission, Permission, UserRole } from "../src/lib/rbac";

const COOKIE_NAME = "tam_wms_session";
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 12; // 12 jam

function getSecret(): string {
  return process.env.AUTH_SECRET || "tam-wms-fallback-secret-key-2026";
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

export function signToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + Math.floor(SESSION_MAX_AGE_MS / 1000),
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getSecret())
      .update(encoded)
      .digest("base64url");
    if (sig.length !== expectedSig.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) return null;
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      username: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) return null;
  return { ...user, role: user.role as UserRole };
}

export function setSessionCookie(res: Response, payload: Omit<SessionPayload, "exp">) {
  const token = signToken(payload);
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.FORCE_HTTPS === "true",
    path: "/",
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

export async function requirePerm(
  req: Request,
  res: Response,
  permission: Permission
): Promise<SessionUser | null> {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Sesi login tidak valid atau telah berakhir. Silakan login kembali." });
    return null;
  }
  if (!hasPermission(user.role, permission)) {
    res.status(403).json({ error: "Anda tidak memiliki hak akses untuk melakukan tindakan ini." });
    return null;
  }
  return user;
}
