import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSession, revokeAllUserSessions } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import {
  EDITOR_ROLES,
  type EditorRole,
} from "@/lib/news-types";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { canManageTargetAccount, getPermissions, ROLE_RANK } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9._-]+$/, "Username hanya boleh huruf kecil, angka, titik, strip, atau garis bawah.")
    .optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v ? v.replace(/[^\d+]/g, "") : null)),
  desk: z.string().trim().min(2).max(60).optional(),
  jobTitle: z.string().trim().min(2).max(80).optional(),
  bio: z
    .string()
    .trim()
    .max(320)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v || null)),
  role: z.enum(EDITOR_ROLES as [EditorRole, ...EditorRole[]]).optional(),
  active: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  showInMasthead: z.boolean().optional(),
  mastheadOrder: z.number().int().min(1).max(999).optional(),
  ukwLevel: z.string().trim().max(40).optional().nullable(),
  ukwNumber: z.string().trim().max(60).optional().nullable(),
  newPassword: z.string().max(128).optional(),
  customPermissions: z
    .object({
      canManageAccounts: z.boolean().optional(),
      canEditAnyArticle: z.boolean().optional(),
      canPublish: z.boolean().optional(),
      canArchive: z.boolean().optional(),
      canSetPlacement: z.boolean().optional(),
      canDeleteArticle: z.boolean().optional(),
      canAssignAuthor: z.boolean().optional(),
      canWriteExpertColumn: z.boolean().optional(),
      canManageExperts: z.boolean().optional(),
      canUploadMedia: z.boolean().optional(),
      canManageRubrics: z.boolean().optional(),
      canManageHomepage: z.boolean().optional(),
      canManagePages: z.boolean().optional(),
      canManageAds: z.boolean().optional(),
      canDistribute: z.boolean().optional(),
      canModerateCommunity: z.boolean().optional(),
      canViewAnalytics: z.boolean().optional(),
      canManageSettings: z.boolean().optional(),
      canViewAuditLog: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  allowedCategories: z.array(z.string().trim().min(1).max(80)).optional(),
  clearedExpertIds: z.array(z.string().trim().min(1)).optional(),
  revokeSessions: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/users/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;
  const prisma = getPrisma();
  const target = await prisma.editorAccount.findUnique({ where: { id } });

  if (!target) {
    return NextResponse.json({ ok: false, error: "Pengguna tidak ditemukan." }, { status: 404 });
  }

  if (!canManageTargetAccount(session.account, { id: target.id, role: target.role as EditorRole })) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin mengelola akun ini." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const isSelf = target.id === session.account.id;

  // Prevent deactivating self
  if (isSelf && data.active === false) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
      { status: 400 },
    );
  }

  // Prevent non-SUPER_ADMIN from promoting anyone to SUPER_ADMIN or above own rank
  if (data.role && session.account.role !== "SUPER_ADMIN") {
    if (data.role === "SUPER_ADMIN" || ROLE_RANK[data.role] > ROLE_RANK[session.account.role]) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak dapat menaikkan peran melebihi kewenangan Anda." },
        { status: 403 },
      );
    }
  }

  // Ensure at least one active SUPER_ADMIN always remains
  if (target.role === "SUPER_ADMIN" && (data.active === false || (data.role && data.role !== "SUPER_ADMIN"))) {
    const otherMasterCount = await prisma.editorAccount.count({
      where: {
        id: { not: target.id },
        role: "SUPER_ADMIN",
        active: true,
      },
    });
    if (otherMasterCount === 0) {
      return NextResponse.json(
        { ok: false, error: "Harus ada minimal satu Master Admin yang aktif." },
        { status: 400 },
      );
    }
  }

  // Check email/username conflicts
  if (data.username || data.email) {
    const orClauses: Array<{ username?: string; email?: string }> = [];
    if (data.username) orClauses.push({ username: data.username });
    if (data.email) orClauses.push({ email: data.email });

    const conflict = await prisma.editorAccount.findFirst({
      where: {
        id: { not: target.id },
        OR: orClauses,
      },
      select: { username: true, email: true },
    });

    if (conflict) {
      return NextResponse.json(
        {
          ok: false,
          error:
            data.username && conflict.username === data.username
              ? "Username sudah dipakai akun lain."
              : "Email sudah dipakai akun lain.",
        },
        { status: 409 },
      );
    }
  }

  const updatePayload: Record<string, unknown> = {};
  if (data.name !== undefined) updatePayload.name = data.name;
  if (data.username !== undefined) updatePayload.username = data.username;
  if (data.email !== undefined) updatePayload.email = data.email;
  if (data.phone !== undefined) updatePayload.phone = data.phone;
  if (data.desk !== undefined) updatePayload.desk = data.desk;
  if (data.jobTitle !== undefined) updatePayload.jobTitle = data.jobTitle;
  if (data.bio !== undefined) updatePayload.bio = data.bio;
  if (data.role !== undefined) updatePayload.role = data.role;
  if (data.active !== undefined) updatePayload.active = data.active;
  if (data.mustChangePassword !== undefined) {
    updatePayload.mustChangePassword = data.mustChangePassword;
  }
  if (data.showInMasthead !== undefined) updatePayload.showInMasthead = data.showInMasthead;
  if (data.mastheadOrder !== undefined) updatePayload.mastheadOrder = data.mastheadOrder;
  if (data.ukwLevel !== undefined) updatePayload.ukwLevel = data.ukwLevel || null;
  if (data.ukwNumber !== undefined) updatePayload.ukwNumber = data.ukwNumber || null;

  const nextRole = (data.role ?? target.role) as EditorRole;
  if (data.customPermissions !== undefined) {
    updatePayload.permissionsJson =
      nextRole !== "SUPER_ADMIN" &&
      data.customPermissions &&
      Object.keys(data.customPermissions).length > 0
        ? JSON.stringify(data.customPermissions)
        : null;
  } else if (nextRole === "SUPER_ADMIN") {
    updatePayload.permissionsJson = null;
  }

  if (data.allowedCategories !== undefined) {
    updatePayload.allowedCategoriesJson =
      nextRole !== "SUPER_ADMIN" && data.allowedCategories.length > 0
        ? JSON.stringify(data.allowedCategories)
        : null;
  } else if (nextRole === "SUPER_ADMIN") {
    updatePayload.allowedCategoriesJson = null;
  }

  let shouldRevokeSessions = Boolean(data.revokeSessions);
  if (data.active === false) {
    shouldRevokeSessions = true;
  }

  if (data.newPassword && data.newPassword.trim().length > 0) {
    const check = validatePasswordStrength(data.newPassword);
    if (!check.ok) {
      return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
    }
    updatePayload.passwordHash = await hashPassword(data.newPassword);
    shouldRevokeSessions = true;
  }

  const now = new Date();
  const actorPerms = getPermissions(session.account);
  let validExpertIds: string[] | undefined;
  if (data.clearedExpertIds !== undefined && actorPerms.canManageExperts) {
    if (nextRole === "SUPER_ADMIN") {
      validExpertIds = [];
    } else {
      const uniq = Array.from(new Set(data.clearedExpertIds));
      validExpertIds =
        uniq.length > 0
          ? (
              await prisma.expertColumnist.findMany({
                where: { id: { in: uniq } },
                select: { id: true },
              })
            ).map((e) => e.id)
          : [];
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (validExpertIds !== undefined) {
      await tx.expertEditorClearance.deleteMany({ where: { editorId: target.id } });
      for (const expertId of validExpertIds) {
        await tx.expertEditorClearance
          .create({
            data: {
              expertId,
              editorId: target.id,
              grantedBy: session.account.id,
            },
          })
          .catch(() => {});
      }
    }
    return tx.editorAccount.update({
      where: { id: target.id },
      data: updatePayload,
      include: {
        expertClearances: { select: { expertId: true } },
        _count: {
          select: {
            authoredArticles: true,
            sessions: { where: { expiresAt: { gt: now } } },
          },
        },
      },
    });
  });

  if (shouldRevokeSessions && !isSelf) {
    await revokeAllUserSessions(target.id);
    updated._count.sessions = 0;
  }

  invalidateCacheTags(
    [CACHE_TAGS.SETTINGS],
    [
      "/redaksi-kami",
      `/penulis/${updated.username}`,
      ...(target.username !== updated.username ? [`/penulis/${target.username}`] : []),
      "/sitemap.xml",
    ],
  );

  return NextResponse.json({
    ok: true,
    user: serializeAccount(updated),
  });
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/users/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (id === session.account.id) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak dapat menghapus akun Anda sendiri." },
      { status: 400 },
    );
  }

  const prisma = getPrisma();
  const target = await prisma.editorAccount.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ ok: false, error: "Pengguna tidak ditemukan." }, { status: 404 });
  }

  if (!canManageTargetAccount(session.account, { id: target.id, role: target.role as EditorRole })) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin menghapus akun ini." },
      { status: 403 },
    );
  }

  if (target.role === "SUPER_ADMIN") {
    const otherMasters = await prisma.editorAccount.count({
      where: {
        id: { not: target.id },
        role: "SUPER_ADMIN",
        active: true,
      },
    });
    if (otherMasters === 0) {
      return NextResponse.json(
        { ok: false, error: "Master Admin terakhir yang aktif tidak dapat dihapus." },
        { status: 400 },
      );
    }
  }

  const reassignToId = request.nextUrl.searchParams.get("reassignTo") || session.account.id;
  const fallbackOwner = await prisma.editorAccount.findUnique({
    where: { id: reassignToId },
    select: { id: true },
  });
  const finalOwnerId =
    fallbackOwner && fallbackOwner.id !== target.id ? fallbackOwner.id : session.account.id;

  // Transfer authored articles cleanly so no published journalism breaks foreign key constraints
  await prisma.$transaction([
    prisma.article.updateMany({
      where: { authorId: target.id },
      data: { authorId: finalOwnerId },
    }),
    prisma.editorAccount.delete({
      where: { id: target.id },
    }),
  ]);

  if (target.avatarUrl) {
    void deleteUploadedMediaUrls([target.avatarUrl]);
  }

  invalidateCacheTags(
    [CACHE_TAGS.SETTINGS],
    ["/redaksi-kami", `/penulis/${target.username}`, "/sitemap.xml"],
  );

  return NextResponse.json({ ok: true });
}
