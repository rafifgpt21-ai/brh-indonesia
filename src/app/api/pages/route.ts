import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { sanitizeRichHtml } from "@/lib/article-blocks";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { slugify } from "@/lib/format";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeStaticPage } from "@/lib/serializers";

const savePageSchema = z.object({
  id: z.string().optional(),
  slug: z.string().trim().min(2, "Alamat halaman minimal 2 karakter.").max(80).optional(),
  title: z.string().trim().min(3, "Judul halaman minimal 3 karakter.").max(140),
  summary: z.string().trim().max(500).optional().default(""),
  contentHtml: z.string().default(""),
  seoTitle: z.string().trim().max(120).optional().nullable(),
  seoDescription: z.string().trim().max(240).optional().nullable(),
  showInFooter: z.boolean().optional().default(true),
  published: z.boolean().optional().default(true),
});

export async function GET() {
  if (!hasDatabaseConfig()) {
    return NextResponse.json(
      { ok: true, pages: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const prisma = getPrisma();
  const rows = await prisma.staticPage.findMany({
    orderBy: [{ isSystem: "desc" }, { title: "asc" }],
  });
  return NextResponse.json(
    { ok: true, pages: rows.map(serializeStaticPage) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManagePages || !hasTokenScope(session.account, "pages:write")) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengelola halaman statis." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const parsed = savePageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data halaman tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const prisma = getPrisma();
  const cleanHtml = sanitizeRichHtml(data.contentHtml);

  let saved;
  if (data.id) {
    const existing = await prisma.staticPage.findUnique({ where: { id: data.id } });
    if (!existing) return NextResponse.json({ ok: false, error: "Halaman tidak ditemukan." }, { status: 404 });
    const nextSlug = existing.isSystem ? existing.slug : (slugify(data.slug || existing.slug) || existing.slug);
    saved = await prisma.staticPage.update({
      where: { id: existing.id },
      data: {
        slug: nextSlug,
        title: data.title,
        summary: data.summary,
        contentHtml: cleanHtml,
        seoTitle: data.seoTitle === undefined ? existing.seoTitle : data.seoTitle || null,
        seoDescription:
          data.seoDescription === undefined ? existing.seoDescription : data.seoDescription || null,
        showInFooter: data.showInFooter,
        published: data.published,
        updatedById: session.account.id,
      },
    });
  } else {
    let slug = slugify(data.slug || data.title) || `halaman-${Date.now()}`;
    const base = slug;
    let i = 2;
    while (await prisma.staticPage.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${base}-${i++}`;
    }
    saved = await prisma.staticPage.create({
      data: {
        slug,
        title: data.title,
        summary: data.summary,
        contentHtml: cleanHtml,
        seoTitle: data.seoTitle || null,
        seoDescription: data.seoDescription || null,
        showInFooter: data.showInFooter,
        published: data.published,
        isSystem: false,
        updatedById: session.account.id,
      },
    });
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: data.id ? "UPDATE_PAGE" : "CREATE_PAGE",
    entityType: "StaticPage",
    entityId: saved.id,
    summary: `${data.id ? "Memperbarui" : "Membuat"} halaman "${saved.title}" (/${saved.slug})`,
    ipAddress,
  });

  const revalidatePaths = [`/${saved.slug}`, "/"];
  if (saved.slug === "tentang") {
    revalidatePaths.push("/about-us", "/about", "/tentang-kami");
  }
  invalidateCacheTags([CACHE_TAGS.PAGES, CACHE_TAGS.NAVIGATION], revalidatePaths);
  return NextResponse.json({ ok: true, page: serializeStaticPage(saved) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManagePages || !hasTokenScope(session.account, "pages:write")) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID halaman wajib diisi." }, { status: 400 });

  const prisma = getPrisma();
  const target = await prisma.staticPage.findUnique({ where: { id } });
  if (!target) return NextResponse.json({ ok: false, error: "Halaman tidak ditemukan." }, { status: 404 });
  if (target.isSystem) {
    return NextResponse.json(
      { ok: false, error: "Halaman bawaan kepatuhan Dewan Pers tidak dapat dihapus; Anda dapat menyunting isinya." },
      { status: 400 },
    );
  }

  await prisma.staticPage.delete({ where: { id: target.id } });
  invalidateCacheTags([CACHE_TAGS.PAGES], [`/${target.slug}`]);
  return NextResponse.json({ ok: true });
}
