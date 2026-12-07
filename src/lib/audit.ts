import "server-only";

import { getPrisma, hasDatabaseConfig } from "./prisma";

export async function recordAuditLog(params: {
  actorId?: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  detail?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  if (!hasDatabaseConfig()) return;
  try {
    const prisma = getPrisma();
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        actorName: params.actorName,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        summary: params.summary,
        detailJson: params.detail ? JSON.stringify(params.detail) : "{}",
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}
