import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { generateApiToken, getClientMetadata, getCurrentSession } from "@/lib/auth";
import type { EditorRole } from "@/lib/news-types";
import {
  canManageTargetAccount,
  getPermissions,
  hasTokenScope,
  intersectPermissionsWithScopes,
  parseCustomPermissions,
} from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeApiToken } from "@/lib/serializers";
import {
  ALL_TOKEN_SCOPES,
  TOKEN_PRESETS,
  isValidTokenPreset,
  resolveDefaultSafetyMode,
  type TokenScope,
} from "@/lib/token-scopes";
import { ensureApiTokenTableOnce } from "@/lib/usage-indexes";

const createTokenSchema = z.object({
  name: z.string().trim().min(2, "Nama kunci minimal 2 karakter.").max(100),
  accountId: z.string().trim().optional(),
  preset: z.enum(["reporter", "editor", "moderator", "analyst", "admin", "custom"]).optional(),
  scopes: z
    .array(z.enum(ALL_TOKEN_SCOPES as unknown as [TokenScope, ...TokenScope[]]))
    .min(1, "Pilih minimal satu izin.")
    .max(ALL_TOKEN_SCOPES.length)
    .optional(),
  isAgent: z.boolean().optional().default(true),
  agentName: z.string().trim().max(80).optional().nullable(),
  expiresInDays: z.number().int().min(1).max(3650).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

function canManageTokens(account: { role: EditorRole; active: boolean; customPermissions: Partial<Record<string, boolean>> | null; tokenScopes?: string[] }): boolean {
  if (!account.active) return false;
  if (!hasTokenScope(account, "tokens:manage")) return false;
  const perms = getPermissions(account);
  if (perms.canManageAccounts) return true;
  // For API tokens explicitly holding `tokens:manage` on a SUPER_ADMIN/CHIEF_EDITOR account
  if (account.tokenScopes?.includes("tokens:manage")) {
    const basePerms = getPermissions({ ...account, tokenScopes: undefined });
    return basePerms.canManageAccounts;
  }
  return false;
}

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  if (!canManageTokens(session.account)) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin mengelola kunci akses API & agen." },
      { status: 403 },
    );
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, tokens: [] });
  }

  await ensureApiTokenTableOnce();
  const prisma = getPrisma();
  const rows = await prisma.apiToken.findMany({
    include: {
      account: { select: { id: true, name: true, username: true, role: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const actorBase = { ...session.account, tokenScopes: undefined };
  const visible =
    session.account.role === "SUPER_ADMIN"
      ? rows
      : rows.filter(
          (row) =>
            row.accountId === session.account.id ||
            canManageTargetAccount(actorBase, {
              id: row.account.id,
              role: row.account.role as EditorRole,
            }),
        );

  return NextResponse.json(
    { ok: true, tokens: visible.map(serializeApiToken) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  if (!canManageTokens(session.account)) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin membuat kunci akses API & agen." },
      { status: 403 },
    );
  }
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: false, error: "Database belum terkonfigurasi." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = createTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data kunci tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const targetAccountId = data.accountId || session.account.id;
  await ensureApiTokenTableOnce();
  const prisma = getPrisma();

  const targetAccount = await prisma.editorAccount.findUnique({
    where: { id: targetAccountId },
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
      active: true,
      permissionsJson: true,
    },
  });

  if (!targetAccount) {
    return NextResponse.json({ ok: false, error: "Akun pemilik kunci tidak ditemukan." }, { status: 404 });
  }
  if (!targetAccount.active) {
    return NextResponse.json({ ok: false, error: "Akun pemilik kunci sedang nonaktif." }, { status: 400 });
  }

  const actorBase = { ...session.account, tokenScopes: undefined };
  if (
    targetAccount.id !== session.account.id &&
    !canManageTargetAccount(actorBase, {
      id: targetAccount.id,
      role: targetAccount.role as EditorRole,
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak dapat membuat kunci untuk akun dengan peran lebih tinggi." },
      { status: 403 },
    );
  }

  // Resolve preset & scopes (default safest: reporter)
  const requestedPreset = data.preset ?? (data.scopes ? "custom" : "reporter");
  let resolvedScopes: TokenScope[];
  let storedPreset: string | null = null;

  if (data.scopes && data.scopes.length > 0 && requestedPreset === "custom") {
    resolvedScopes = Array.from(new Set(data.scopes));
    storedPreset = "custom";
  } else if (isValidTokenPreset(requestedPreset)) {
    resolvedScopes =
      data.scopes && data.scopes.length > 0
        ? Array.from(new Set(data.scopes))
        : [...TOKEN_PRESETS[requestedPreset].scopes];
    storedPreset = requestedPreset;
  } else {
    resolvedScopes = [...TOKEN_PRESETS.reporter.scopes];
    storedPreset = "reporter";
  }

  // Prevent privilege escalation when minted via an existing API token
  if (session.authType === "api_token" && session.tokenScopes) {
    const allowedSet = new Set(session.tokenScopes);
    const forbidden = resolvedScopes.filter((s) => !allowedSet.has(s));
    if (forbidden.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `Token saat ini tidak memiliki scope berikut untuk diteruskan: ${forbidden.join(", ")}.`,
        },
        { status: 403 },
      );
    }
  }

  let expiresAt: Date | null = null;
  if (data.expiresAt) {
    expiresAt = new Date(data.expiresAt);
  } else if (typeof data.expiresInDays === "number" && data.expiresInDays > 0) {
    expiresAt = new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000);
  }

  const { rawToken, prefix, tokenHash } = generateApiToken();

  const created = await prisma.apiToken.create({
    data: {
      name: data.name,
      prefix,
      tokenHash,
      accountId: targetAccount.id,
      preset: storedPreset,
      scopesJson: JSON.stringify(resolvedScopes),
      isAgent: data.isAgent,
      agentName: data.agentName?.trim() || null,
      expiresAt,
    },
    include: {
      account: { select: { id: true, name: true, username: true, role: true } },
    },
  });

  const targetBasePerms = getPermissions({
    role: targetAccount.role as EditorRole,
    active: targetAccount.active,
    customPermissions: parseCustomPermissions(targetAccount.permissionsJson),
  });
  const effectivePermissions = intersectPermissionsWithScopes(targetBasePerms, resolvedScopes);
  const safetyMode = resolveDefaultSafetyMode(storedPreset, resolvedScopes);

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "CREATE_API_TOKEN",
    entityType: "ApiToken",
    entityId: created.id,
    summary: `Membuat kunci akses "${created.name}" (${storedPreset ?? "custom"}) untuk ${targetAccount.name}`,
    detail: {
      tokenPrefix: prefix,
      targetAccountId: targetAccount.id,
      preset: storedPreset,
      scopeCount: resolvedScopes.length,
    },
    ipAddress,
  });

  return NextResponse.json(
    {
      ok: true,
      token: serializeApiToken(created),
      rawToken,
      effectivePermissions,
      safetyMode,
    },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
