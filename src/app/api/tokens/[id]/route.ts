import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import type { EditorRole } from "@/lib/news-types";
import { canManageTargetAccount, getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeApiToken } from "@/lib/serializers";
import { ALL_TOKEN_SCOPES, TOKEN_PRESETS, isValidTokenPreset, type TokenScope } from "@/lib/token-scopes";
import { ensureApiTokenTableOnce } from "@/lib/usage-indexes";

const patchTokenSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  agentName: z.string().trim().max(80).optional().nullable(),
  preset: z.enum(["reporter", "editor", "moderator", "analyst", "admin", "custom"]).optional(),
  scopes: z
    .array(z.enum(ALL_TOKEN_SCOPES as unknown as [TokenScope, ...TokenScope[]]))
    .min(1)
    .max(ALL_TOKEN_SCOPES.length)
    .optional(),
  expiresAt: z.string().datetime().optional().nullable(),
  revoke: z.boolean().optional(),
});

function canManageTokens(account: { role: EditorRole; active: boolean; customPermissions: Partial<Record<string, boolean>> | null; tokenScopes?: string[] }): boolean {
  if (!account.active) return false;
  if (!hasTokenScope(account, "tokens:manage")) return false;
  if (getPermissions(account).canManageAccounts) return true;
  if (account.tokenScopes?.includes("tokens:manage")) {
    return getPermissions({ ...account, tokenScopes: undefined }).canManageAccounts;
  }
  return false;
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/tokens/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  if (!canManageTokens(session.account)) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengubah kunci akses." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: false, error: "Database belum terkonfigurasi." }, { status: 503 });
  }

  const { id } = await ctx.params;
  await ensureApiTokenTableOnce();
  const prisma = getPrisma();
  const existing = await prisma.apiToken.findUnique({
    where: { id },
    include: { account: { select: { id: true, name: true, username: true, role: true } } },
  });

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Kunci akses tidak ditemukan." }, { status: 404 });
  }

  const actorBase = { ...session.account, tokenScopes: undefined };
  if (
    existing.accountId !== session.account.id &&
    !canManageTargetAccount(actorBase, {
      id: existing.account.id,
      role: existing.account.role as EditorRole,
    })
  ) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan mengubah kunci akun ini." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = patchTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.agentName !== undefined) updateData.agentName = data.agentName || null;
  if (data.expiresAt !== undefined) updateData.expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
  if (data.revoke === true && !existing.revokedAt) updateData.revokedAt = new Date();

  if (data.scopes || data.preset) {
    let nextScopes: TokenScope[] | undefined;
    if (data.scopes && data.scopes.length > 0) {
      nextScopes = Array.from(new Set(data.scopes));
    } else if (data.preset && isValidTokenPreset(data.preset)) {
      nextScopes = [...TOKEN_PRESETS[data.preset].scopes];
    }
    if (nextScopes) {
      if (session.authType === "api_token" && session.tokenScopes) {
        const allowed = new Set(session.tokenScopes);
        const forbidden = nextScopes.filter((s) => !allowed.has(s));
        if (forbidden.length > 0) {
          return NextResponse.json(
            { ok: false, error: `Scope melebihi izin token aktif: ${forbidden.join(", ")}.` },
            { status: 403 },
          );
        }
      }
      updateData.scopesJson = JSON.stringify(nextScopes);
      updateData.preset = data.preset ?? "custom";
    }
  }

  const updated = await prisma.apiToken.update({
    where: { id: existing.id },
    data: updateData,
    include: { account: { select: { id: true, name: true, username: true, role: true } } },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: data.revoke ? "REVOKE_API_TOKEN" : "UPDATE_API_TOKEN",
    entityType: "ApiToken",
    entityId: updated.id,
    summary: `${data.revoke ? "Mencabut" : "Memperbarui"} kunci akses "${updated.name}" (${updated.prefix}...)`,
    ipAddress,
  });

  return NextResponse.json({ ok: true, token: serializeApiToken(updated) });
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/tokens/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  if (!canManageTokens(session.account)) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mencabut kunci akses." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: false, error: "Database belum terkonfigurasi." }, { status: 503 });
  }

  const { id } = await ctx.params;
  const permanent = request.nextUrl.searchParams.get("permanent") === "1";
  await ensureApiTokenTableOnce();
  const prisma = getPrisma();
  const existing = await prisma.apiToken.findUnique({
    where: { id },
    include: { account: { select: { id: true, name: true, username: true, role: true } } },
  });

  if (!existing) {
    return NextResponse.json({ ok: false, error: "Kunci akses tidak ditemukan." }, { status: 404 });
  }

  const actorBase = { ...session.account, tokenScopes: undefined };
  if (
    existing.accountId !== session.account.id &&
    !canManageTargetAccount(actorBase, {
      id: existing.account.id,
      role: existing.account.role as EditorRole,
    })
  ) {
    return NextResponse.json({ ok: false, error: "Tidak diizinkan mencabut kunci akun ini." }, { status: 403 });
  }

  const { ipAddress } = await getClientMetadata();
  if (permanent) {
    await prisma.apiToken.delete({ where: { id: existing.id } });
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "DELETE_API_TOKEN",
      entityType: "ApiToken",
      entityId: existing.id,
      summary: `Menghapus permanen kunci akses "${existing.name}" (${existing.prefix}...)`,
      ipAddress,
    });
    return NextResponse.json({ ok: true, deleted: true });
  }

  if (!existing.revokedAt) {
    await prisma.apiToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "REVOKE_API_TOKEN",
      entityType: "ApiToken",
      entityId: existing.id,
      summary: `Mencabut kunci akses "${existing.name}" (${existing.prefix}...)`,
      ipAddress,
    });
  }

  return NextResponse.json({ ok: true, revoked: true });
}
