import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeExpertColumnist } from "@/lib/serializers";

const createExpertSchema = z.object({
  name: z.string().trim().min(2, "Nama pakar minimal 2 karakter.").max(100),
  slug: z.string().trim().max(120).optional(),
  title: z.string().trim().max(120).optional().default(""),
  organization: z.string().trim().max(120).optional().default(""),
  expertise: z.string().trim().max(120).optional().default(""),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => v || null),
  bio: z.string().trim().max(1200).optional().default(""),
  clearanceMode: z.enum(["RESTRICTED", "ALL_CLEARED"]).optional().default("RESTRICTED"),
  active: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(100),
  clearedEditorIds: z.array(z.string().trim().min(1)).optional().default([]),
});

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, experts: [] });
  }

  const scope = request.nextUrl.searchParams.get("scope") ?? "public";
  const prisma = getPrisma();

  if (scope === "studio") {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
    }

    const perms = getPermissions(session.account);
    const rows = await prisma.expertColumnist.findMany({
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: {
        clearances: {
          include: {
            editor: {
              select: { id: true, name: true, username: true, role: true, avatarUrl: true },
            },
          },
        },
        _count: {
          select: {
            articles: { where: { deletedAt: null } },
          },
        },
      },
    });

    const experts = rows.map((row) => {
      const serialized = serializeExpertColumnist(row);
      if (!perms.canManageExperts) {
        const selfCleared = serialized.clearedEditorIds.includes(session.account.id);
        return {
          ...serialized,
          clearedEditorIds: selfCleared ? [session.account.id] : [],
          clearedEditors: undefined,
        };
      }
      return serialized;
    });

    return NextResponse.json({ ok: true, experts });
  }

  // Public scope: active experts with published article count only (never leaks clearance metadata)
  const rows = await prisma.expertColumnist.findMany({
    where: { active: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          articles: { where: { status: "PUBLISHED", deletedAt: null } },
        },
      },
    },
  });

  const experts = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    title: row.title,
    organization: row.organization,
    expertise: row.expertise,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    articleCount: row._count.articles,
  }));

  return NextResponse.json({ ok: true, experts });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const perms = getPermissions(session.account);
  if (!perms.canManageExperts) {
    return NextResponse.json(
      { ok: false, error: "Anda tidak memiliki izin mengelola profil dan clearance pakar." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = createExpertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data pakar tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const prisma = getPrisma();

  let slug = slugify(data.slug || data.name) || `pakar-${Date.now()}`;
  const baseSlug = slug;
  let suffix = 2;
  while (await prisma.expertColumnist.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${baseSlug}-${suffix++}`;
  }

  // Verify editor IDs exist before inserting clearances
  const uniqueEditorIds = Array.from(new Set(data.clearedEditorIds));
  const validEditors =
    uniqueEditorIds.length > 0
      ? await prisma.editorAccount.findMany({
          where: { id: { in: uniqueEditorIds } },
          select: { id: true },
        })
      : [];
  const validEditorIds = validEditors.map((e) => e.id);

  const created = await prisma.expertColumnist.create({
    data: {
      slug,
      name: data.name,
      title: data.title,
      organization: data.organization,
      expertise: data.expertise,
      avatarUrl: data.avatarUrl,
      bio: data.bio,
      clearanceMode: data.clearanceMode,
      active: data.active,
      sortOrder: data.sortOrder,
      createdById: session.account.id,
      clearances:
        validEditorIds.length > 0
          ? {
              create: validEditorIds.map((editorId) => ({
                editorId,
                grantedBy: session.account.id,
              })),
            }
          : undefined,
    },
    include: {
      clearances: {
        include: {
          editor: {
            select: { id: true, name: true, username: true, role: true, avatarUrl: true },
          },
        },
      },
      _count: {
        select: { articles: { where: { deletedAt: null } } },
      },
    },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "CREATE_EXPERT",
    entityType: "ExpertColumnist",
    entityId: created.id,
    summary: `Menambahkan pakar "${created.name}" (clearance: ${created.clearanceMode === "RESTRICTED" ? `${validEditorIds.length} editor terpilih` : "semua editor berizin kolom"})`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.EXPERTS, CACHE_TAGS.ARTICLES, CACHE_TAGS.HOMEPAGE],
    ["/", "/kolom", `/kolom/${created.slug}`],
  );

  return NextResponse.json(
    { ok: true, expert: serializeExpertColumnist(created) },
    { status: 201 },
  );
}
