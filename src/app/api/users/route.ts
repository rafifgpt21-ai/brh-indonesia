import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import {
  EDITOR_ROLES,
  type EditorRole,
} from "@/lib/news-types";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { getPermissions, ROLE_RANK } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";

const permissionsOverrideSchema = z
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
  .optional();

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username minimal 3 karakter.")
    .max(32, "Username maksimal 32 karakter.")
    .regex(/^[a-z0-9._-]+$/, "Username hanya boleh huruf kecil, angka, titik, strip, atau garis bawah."),
  email: z.string().trim().toLowerCase().email("Masukkan alamat email yang valid."),
  phone: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable()
    .transform((v) => (v ? v.replace(/[^\d+]/g, "") : null)),
  role: z.enum(EDITOR_ROLES as [EditorRole, ...EditorRole[]]),
  desk: z.string().trim().min(2, "Desk wajib diisi.").max(60).default("Nasional"),
  jobTitle: z.string().trim().min(2, "Jabatan wajib diisi.").max(80).default("Reporter"),
  bio: z
    .string()
    .trim()
    .max(320)
    .optional()
    .nullable()
    .transform((v) => v || null),
  showInMasthead: z.boolean().optional().default(true),
  mastheadOrder: z.number().int().min(1).max(999).optional().default(100),
  ukwLevel: z.string().trim().max(40).optional().nullable(),
  ukwNumber: z.string().trim().max(60).optional().nullable(),
  password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(128),
  mustChangePassword: z.boolean().optional().default(true),
  active: z.boolean().optional().default(true),
  customPermissions: permissionsOverrideSchema,
  allowedCategories: z.array(z.string().trim().min(1).max(80)).optional().default([]),
  clearedExpertIds: z.array(z.string().trim().min(1)).optional(),
});

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const scope = request.nextUrl.searchParams.get("scope");
  const prisma = getPrisma();

  // Lightweight contact list for WhatsApp block dropdown (available to any active editor)
  if (scope === "contacts") {
    const rows = await prisma.editorAccount.findMany({
      where: { active: true, phone: { not: null } },
      select: { id: true, name: true, phone: true, jobTitle: true },
      orderBy: { name: "asc" },
    });
    const contacts = rows
      .filter((r) => Boolean(r.phone?.trim()))
      .map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone!.trim(),
        jobTitle: r.jobTitle,
      }));
    return NextResponse.json({ ok: true, contacts });
  }

  // Lightweight author roster for article attribution dropdown
  if (scope === "authors") {
    const rows = await prisma.editorAccount.findMany({
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        role: true,
        desk: true,
        jobTitle: true,
        avatarUrl: true,
        active: true,
      },
    });
    return NextResponse.json({ ok: true, authors: rows });
  }

  // Full directory (canManageAccounts sees full details including session counts; others get team directory)
  const now = new Date();
  const rows = await prisma.editorAccount.findMany({
    orderBy: [{ createdAt: "asc" }],
    include: {
      expertClearances: { select: { expertId: true } },
      _count: {
        select: {
          authoredArticles: true,
          sessions: {
            where: { expiresAt: { gt: now } },
          },
        },
      },
    },
  });

  const perms = getPermissions(session.account);
  const users = rows.map((row) => {
    const serialized = serializeAccount(row);
    if (!perms.canManageAccounts && row.id !== session.account.id) {
      return {
        ...serialized,
        activeSessionCount: undefined,
        mustChangePassword: false,
      };
    }
    return serialized;
  });

  return NextResponse.json({ ok: true, users });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const perms = getPermissions(session.account);
  if (!perms.canManageAccounts) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin menambahkan pengguna baru." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data pengguna tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Enforce role hierarchy: non-SUPER_ADMIN cannot create SUPER_ADMIN or roles above self
  if (session.account.role !== "SUPER_ADMIN") {
    if (data.role === "SUPER_ADMIN" || ROLE_RANK[data.role] > ROLE_RANK[session.account.role]) {
      return NextResponse.json(
        { ok: false, error: "Anda hanya dapat membuat akun dengan peran setara atau di bawah peran Anda." },
        { status: 403 },
      );
    }
  }

  const pwCheck = validatePasswordStrength(data.password);
  if (!pwCheck.ok) {
    return NextResponse.json({ ok: false, error: pwCheck.error }, { status: 400 });
  }

  const prisma = getPrisma();
  const conflict = await prisma.editorAccount.findFirst({
    where: {
      OR: [{ username: data.username }, { email: data.email }],
    },
    select: { username: true, email: true },
  });

  if (conflict) {
    return NextResponse.json(
      {
        ok: false,
        error:
          conflict.username === data.username
            ? "Username tersebut sudah digunakan."
            : "Email tersebut sudah terdaftar pada akun lain.",
      },
      { status: 409 },
    );
  }

  const passwordHash = await hashPassword(data.password);
  const permissionsJson =
    data.role !== "SUPER_ADMIN" &&
    data.customPermissions &&
    Object.keys(data.customPermissions).length > 0
      ? JSON.stringify(data.customPermissions)
      : null;
  const allowedCategoriesJson =
    data.role !== "SUPER_ADMIN" && data.allowedCategories.length > 0
      ? JSON.stringify(data.allowedCategories)
      : null;

  const validExpertIds =
    perms.canManageExperts &&
    data.role !== "SUPER_ADMIN" &&
    Array.isArray(data.clearedExpertIds) &&
    data.clearedExpertIds.length > 0
      ? (
          await prisma.expertColumnist.findMany({
            where: { id: { in: Array.from(new Set(data.clearedExpertIds)) } },
            select: { id: true },
          })
        ).map((e) => e.id)
      : [];

  const created = await prisma.editorAccount.create({
    data: {
      name: data.name,
      username: data.username,
      email: data.email,
      passwordHash,
      phone: data.phone,
      bio: data.bio,
      role: data.role,
      desk: data.desk,
      jobTitle: data.jobTitle,
      active: data.active,
      mustChangePassword: data.mustChangePassword,
      permissionsJson,
      allowedCategoriesJson,
      showInMasthead: data.showInMasthead,
      mastheadOrder: data.mastheadOrder,
      ukwLevel: data.ukwLevel || null,
      ukwNumber: data.ukwNumber || null,
      expertClearances:
        validExpertIds.length > 0
          ? {
              create: validExpertIds.map((expertId) => ({
                expertId,
                grantedBy: session.account.id,
              })),
            }
          : undefined,
    },
    include: {
      expertClearances: { select: { expertId: true } },
      _count: {
        select: {
          authoredArticles: true,
          sessions: true,
        },
      },
    },
  });

  invalidateCacheTags([CACHE_TAGS.SETTINGS], ["/redaksi-kami", `/penulis/${created.username}`, "/sitemap.xml"]);

  return NextResponse.json(
    {
      ok: true,
      user: serializeAccount(created),
    },
    { status: 201 },
  );
}
