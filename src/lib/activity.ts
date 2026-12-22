import { prisma } from "@/lib/prisma";

interface LogParams {
  userId?: number | null;
  userName: string;
  userRole: string;
  action: string;
  module: string;
  entityType?: string;
  entityId?: string | number;
  description: string;
  metadata?: Record<string, unknown>;
}

export async function logActivity(params: LogParams) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: params.userId ?? null,
        userName: params.userName,
        userRole: params.userRole,
        action: params.action,
        module: params.module,
        entityType: params.entityType ?? null,
        entityId: params.entityId !== undefined ? String(params.entityId) : null,
        description: params.description,
        metadata: params.metadata ? JSON.stringify(params.metadata) : null,
      },
    });
  } catch (err) {
    console.error("Gagal mencatat activity log:", err);
  }
}
