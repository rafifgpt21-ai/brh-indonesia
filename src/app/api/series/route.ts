import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeSpecialSeries } from "@/lib/serializers";

const seriesSaveSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3, "Judul liputan khusus minimal 3 karakter.").max(120),
  slug: z.string().trim().max(100).optional(),
  summary: z.string().trim().max(400).optional().default(""),
  coverImage: z.string().trim().optional().nullable(),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default("#bf091c"),
  showOnHome: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  articles: z
    .array(
      z.object({
        articleId: z.string().min(1),
        chapterLabel: z.string().trim().max(80).optional().nullable(),
      }),
    )
    .optional(),
});

export async function GET() {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, series: [] });
  const prisma = getPrisma();
  const rows = await prisma.specialSeries.findMany({
    orderBy: [{ showOnHome: "desc" }, { updatedAt: "desc" }],
    include: {
      _count: { select: { articles: true } },
      articles: {
        orderBy: { sortOrder: "asc" },
        include: { article: true },
      },
    },
  });
  return NextResponse.json({ ok: true, series: rows.map(serializeSpecialSeries) });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola liputan khusus." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = seriesSaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data liputan khusus tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrisma();
  let savedId: string;

  if (data.id) {
    const existing = await prisma.specialSeries.findUnique({ where: { id: data.id } });
    if (!existing) return NextResponse.json({ ok: false, error: "Liputan khusus tidak ditemukan." }, { status: 404 });
    const nextSlug = data.slug ? slugify(data.slug) || existing.slug : existing.slug;
    const updated = await prisma.specialSeries.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        slug: nextSlug,
        summary: data.summary,
        coverImage: data.coverImage || null,
        accentColor: data.accentColor,
        showOnHome: data.showOnHome,
        active: data.active,
      },
    });
    savedId = updated.id;
  } else {
    let slug = slugify(data.slug || data.title) || `liputan-${Date.now()}`;
    const base = slug;
    let i = 2;
    while (await prisma.specialSeries.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${base}-${i++}`;
    }
    const created = await prisma.specialSeries.create({
      data: {
        slug,
        title: data.title,
        summary: data.summary,
        coverImage: data.coverImage || null,
        accentColor: data.accentColor,
        showOnHome: data.showOnHome,
        active: data.active,
      },
    });
    savedId = created.id;
  }

  if (data.articles) {
    await prisma.specialSeriesArticle.deleteMany({ where: { seriesId: savedId } });
    for (let idx = 0; idx < data.articles.length; idx += 1) {
      const item = data.articles[idx];
      await prisma.specialSeriesArticle.create({
        data: {
          seriesId: savedId,
          articleId: item.articleId,
          sortOrder: idx + 1,
          chapterLabel: item.chapterLabel || null,
        },
      }).catch(() => {});
    }
  }

  const full = await prisma.specialSeries.findUnique({
    where: { id: savedId },
    include: {
      _count: { select: { articles: true } },
      articles: { orderBy: { sortOrder: "asc" }, include: { article: true } },
    },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: data.id ? "UPDATE_SERIES" : "CREATE_SERIES",
    entityType: "SpecialSeries",
    entityId: savedId,
    summary: `${data.id ? "Memperbarui" : "Membuat"} liputan khusus "${data.title}"`,
    ipAddress,
  });

  invalidateCacheTags([CACHE_TAGS.SERIES, CACHE_TAGS.HOMEPAGE], ["/", `/liputan-khusus/${full?.slug ?? ""}`]);
  return NextResponse.json({ ok: true, series: full ? serializeSpecialSeries(full) : null });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.specialSeries.delete({ where: { id } }).catch(() => {});
  invalidateCacheTags([CACHE_TAGS.SERIES, CACHE_TAGS.HOMEPAGE], ["/"]);
  return NextResponse.json({ ok: true });
}
