import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  blocksToPlainText,
  parseBlocksJson,
  sanitizeRichHtml,
} from "@/lib/article-blocks";
import { getCurrentSession } from "@/lib/auth";
import { estimateReadMinutes, slugify } from "@/lib/format";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import {
  NEWS_CATEGORIES,
  type ArticleBlock,
  type ArticleFormat,
  type ArticleStatus,
  type NewsCategory,
} from "@/lib/news-types";
import {
  canEditArticle,
  canUseCategory,
  getPermissions,
} from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeArticle } from "@/lib/serializers";

const blockSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "image", "quote", "callout", "video", "pdf", "link", "contact"]),
  content: z.string().default(""),
  url: z.string().optional(),
  title: z.string().optional(),
  caption: z.string().optional(),
  credit: z.string().optional(),
  tone: z.enum(["neutral", "accent", "info"]).optional(),
});

const saveArticleSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(8, "Judul berita minimal 8 karakter.").max(220),
  summary: z.string().trim().min(12, "Ringkasan berita minimal 12 karakter.").max(500),
  blocks: z.array(blockSchema).default([]),
  content: z.string().optional().default(""),
  category: z.enum(NEWS_CATEGORIES as [NewsCategory, ...NewsCategory[]]),
  format: z.enum(["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION"]).default("STANDARD"),
  status: z.enum(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
  isLead: z.boolean().optional().default(false),
  isBreaking: z.boolean().optional().default(false),
  coverImage: z.string().optional().default(""),
  coverCaption: z.string().optional().default(""),
  coverCredit: z.string().optional().default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).optional().default([]),
  location: z.string().trim().max(80).optional().default("Jakarta"),
  authorId: z.string().optional(),
  publishedAt: z.string().optional().nullable(),
});

const AUTHOR_SELECT = {
  id: true,
  name: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
} as const;

function sanitizeBlocks(blocks: ArticleBlock[]): ArticleBlock[] {
  return blocks.map((block) => ({
    ...block,
    content:
      block.type === "text" || block.type === "callout"
        ? sanitizeRichHtml(block.content)
        : block.content.trim(),
    url: block.url?.trim() || undefined,
    title: block.title?.trim() || undefined,
    caption: block.caption?.trim() || undefined,
    credit: block.credit?.trim() || undefined,
  }));
}

function collectMediaUrls(coverImage: string | null | undefined, blocks: ArticleBlock[]): string[] {
  const urls: string[] = [];
  if (coverImage) urls.push(coverImage);
  for (const b of blocks) {
    if (b.url) urls.push(b.url);
  }
  return urls;
}

export async function GET(request: NextRequest) {
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, articles: [] });
  }

  const scope = request.nextUrl.searchParams.get("scope") ?? "public";
  const category = request.nextUrl.searchParams.get("category");
  const status = request.nextUrl.searchParams.get("status");
  const q = request.nextUrl.searchParams.get("q")?.trim().toLowerCase();

  const prisma = getPrisma();

  if (scope === "studio") {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
    }

    const where: Record<string, unknown> = {};
    if (status && ["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"].includes(status)) {
      where.status = status;
    }
    if (category && NEWS_CATEGORIES.includes(category as NewsCategory)) {
      where.category = category;
    }

    const rows = await prisma.article.findMany({
      where,
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
      orderBy: { updatedAt: "desc" },
    });

    let articles = rows.map(serializeArticle);
    if (q) {
      articles = articles.filter(
        (art) =>
          art.title.toLowerCase().includes(q) ||
          art.summary.toLowerCase().includes(q) ||
          art.category.toLowerCase().includes(q) ||
          art.location.toLowerCase().includes(q) ||
          (art.author?.name.toLowerCase().includes(q) ?? false),
      );
    }

    return NextResponse.json({ ok: true, articles });
  }

  // Public scope: PUBLISHED only
  const where: Record<string, unknown> = { status: "PUBLISHED" };
  if (category && NEWS_CATEGORIES.includes(category as NewsCategory)) {
    where.category = category;
  }

  const rows = await prisma.article.findMany({
    where,
    include: {
      author: { select: AUTHOR_SELECT },
      reviewedBy: { select: AUTHOR_SELECT },
    },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });

  let articles = rows.map(serializeArticle);
  if (q) {
    articles = articles.filter(
      (art) =>
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.location.toLowerCase().includes(q) ||
        art.tags.some((t) => t.toLowerCase().includes(q)) ||
        (art.author?.name.toLowerCase().includes(q) ?? false),
    );
  }

  return NextResponse.json({ ok: true, articles });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = saveArticleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data artikel tidak valid." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const account = session.account;
  const perms = getPermissions(account);

  // Enforce desk/category access restriction
  if (!canUseCategory(account, data.category)) {
    return NextResponse.json(
      { ok: false, error: `Akun Anda tidak memiliki akses menulis pada rubrik ${data.category}.` },
      { status: 403 },
    );
  }

  const cleanBlocks = sanitizeBlocks(data.blocks);
  const derivedPlain = blocksToPlainText(cleanBlocks) || data.content.trim();

  if (data.status !== "DRAFT" && derivedPlain.length < 24 && cleanBlocks.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Tambahkan minimal satu balok isi berita sebelum mengirim atau menerbitkan." },
      { status: 400 },
    );
  }

  const prisma = getPrisma();
  const existing = data.id
    ? await prisma.article.findUnique({ where: { id: data.id } })
    : null;

  if (data.id && !existing) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (
    existing &&
    !canEditArticle(account, {
      authorId: existing.authorId,
      status: existing.status as ArticleStatus,
    })
  ) {
    return NextResponse.json(
      { ok: false, error: "Akun Anda tidak memiliki izin menyunting naskah ini." },
      { status: 403 },
    );
  }

  let nextStatus: ArticleStatus = data.status;
  if (nextStatus === "PUBLISHED" && !perms.canPublish) {
    nextStatus = "IN_REVIEW";
  }
  if (nextStatus === "ARCHIVED" && !perms.canArchive) {
    nextStatus = existing ? (existing.status as ArticleStatus) : "DRAFT";
  }

  const resolvedAuthorId = perms.canAssignAuthor
    ? data.authorId || existing?.authorId || account.id
    : existing?.authorId || account.id;

  const resolvedIsLead = perms.canSetPlacement
    ? data.isLead && nextStatus === "PUBLISHED"
    : existing?.isLead ?? false;

  const resolvedIsBreaking = perms.canSetPlacement
    ? data.isBreaking && nextStatus === "PUBLISHED"
    : existing?.isBreaking ?? false;

  // Automatic cover fallback: explicit cover -> first image block -> editorial placeholder
  const firstImageBlockUrl = cleanBlocks.find((b) => b.type === "image" && b.url)?.url;
  const resolvedCoverImage =
    data.coverImage.trim() ||
    firstImageBlockUrl ||
    "/api/media/placeholders/jakarta-transit.jpg";

  const resolvedCoverCaption = data.coverCaption.trim() || data.title;
  const resolvedCoverCredit = data.coverCredit.trim() || "BRH Indonesia";

  let parsedPublishedAt: Date | null = existing?.publishedAt ?? null;
  if (data.publishedAt) {
    const candidate = new Date(data.publishedAt);
    if (!Number.isNaN(candidate.getTime())) {
      parsedPublishedAt = candidate;
    }
  }
  if (nextStatus === "PUBLISHED" && !parsedPublishedAt) {
    parsedPublishedAt = new Date();
  }

  const readMinutes = estimateReadMinutes(derivedPlain || data.summary);
  const cleanTags = Array.from(new Set(data.tags.map((t) => t.trim()).filter(Boolean))).slice(0, 6);

  // Unique slug generation for new articles
  let slug = existing?.slug ?? (slugify(data.title) || `berita-${Date.now()}`);
  if (!existing) {
    const baseSlug = slug;
    let suffix = 2;
    while (
      await prisma.article.findUnique({
        where: { slug },
        select: { id: true },
      })
    ) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
  }

  // Clear previous lead/breaking flags if this article takes over
  if (resolvedIsLead) {
    await prisma.article.updateMany({
      where: existing ? { id: { not: existing.id }, isLead: true } : { isLead: true },
      data: { isLead: false },
    });
  }
  if (resolvedIsBreaking) {
    await prisma.article.updateMany({
      where: existing ? { id: { not: existing.id }, isBreaking: true } : { isBreaking: true },
      data: { isBreaking: false },
    });
  }

  const savePayload = {
    title: data.title,
    summary: data.summary,
    content: derivedPlain,
    blocksJson: JSON.stringify(cleanBlocks),
    category: data.category,
    format: data.format as ArticleFormat,
    status: nextStatus,
    isLead: resolvedIsLead,
    isBreaking: resolvedIsBreaking,
    coverImage: resolvedCoverImage,
    coverCaption: resolvedCoverCaption,
    coverCredit: resolvedCoverCredit,
    tagsJson: JSON.stringify(cleanTags),
    location: data.location || "Jakarta",
    readMinutes,
    authorId: resolvedAuthorId,
    reviewedById:
      nextStatus === "PUBLISHED" ? account.id : existing?.reviewedById ?? null,
    publishedAt: parsedPublishedAt,
  };

  let saved;
  if (existing) {
    const oldBlocks = parseBlocksJson(existing.blocksJson, existing.content);
    const oldUrls = collectMediaUrls(existing.coverImage, oldBlocks);
    const newUrls = new Set(collectMediaUrls(resolvedCoverImage, cleanBlocks));
    const orphanedUrls = oldUrls.filter((u) => !newUrls.has(u));

    saved = await prisma.article.update({
      where: { id: existing.id },
      data: savePayload,
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
    });

    if (orphanedUrls.length > 0) {
      void deleteUploadedMediaUrls(orphanedUrls);
    }
  } else {
    saved = await prisma.article.create({
      data: {
        ...savePayload,
        slug,
      },
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
    });
  }

  return NextResponse.json(
    {
      ok: true,
      article: serializeArticle(saved),
    },
    { status: existing ? 200 : 201 },
  );
}
