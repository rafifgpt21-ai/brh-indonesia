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
  const prisma = getPrisma();
  const rows = await prisma.auditLog.findMany({
    where: entityType && entityType !== "ALL" ? { entityType } : {},
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return NextResponse.json({ ok: true, logs: rows.map(serializeAuditLog) });
}
