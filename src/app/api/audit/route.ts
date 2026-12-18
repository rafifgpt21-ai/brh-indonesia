import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeAuditLog } from "@/lib/serializers";

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canViewAuditLog) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin melihat Jejak Audit." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, logs: [] });

  const entityType = request.nextUrl.searchParams.get("entityType");
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "150");
  const take = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(250, Math.floor(rawLimit)) : 150;
  const prisma = getPrisma();
  const rows = await prisma.auditLog.findMany({
    where: entityType && entityType !== "ALL" ? { entityType } : {},
    orderBy: { createdAt: "desc" },
    take,
  });

  return NextResponse.json({ ok: true, logs: rows.map(serializeAuditLog) });
}
