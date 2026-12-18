import "server-only";

import { headers } from "next/headers";
import { sha256Hex } from "./password";
import { getPrisma, hasDatabaseConfig } from "./prisma";

interface AuditActorOrigin {
  via: "cli" | "web";
  tokenId?: string;
  tokenLabel?: string;
  agentName?: string;
}

async function resolveActorOrigin(): Promise<AuditActorOrigin | null> {
  let hdrs: Headers;
  try {
    hdrs = await headers();
  } catch {
    return null;
  }

  const authHeader = hdrs.get("authorization") ?? "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const rawBearer = authHeader.slice(7).trim();
    if (rawBearer.startsWith("brhid_sk_") && rawBearer.length >= 24) {
      const headerAgent = hdrs.get("x-brhid-agent")?.trim().slice(0, 80) || undefined;
      try {
        const prisma = getPrisma();
        const token = await prisma.apiToken.findUnique({
          where: { tokenHash: sha256Hex(rawBearer) },
          select: { id: true, name: true, agentName: true },
        });
        if (token) {
          return {
            via: "cli",
            tokenId: token.id,
            tokenLabel: token.name,
            agentName: headerAgent || token.agentName || token.name,
          };
        }
      } catch {
        // Ignore lookup error and still tag as CLI
      }
      return { via: "cli", ...(headerAgent ? { agentName: headerAgent } : {}) };
    }
  }

  return { via: "web" };
}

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
    const origin = await resolveActorOrigin();
    const mergedDetail: Record<string, unknown> = {
      ...(origin ?? {}),
      ...(params.detail ?? {}),
    };
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        actorName: params.actorName,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        summary: params.summary,
        detailJson: Object.keys(mergedDetail).length > 0 ? JSON.stringify(mergedDetail) : "{}",
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("Failed to record audit log:", err);
  }
}
