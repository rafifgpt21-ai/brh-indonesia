import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseBlocksJson } from "@/lib/article-blocks";
import { recordAuditLog } from "@/lib/audit";
import { extractRequestAuthCredential, getClientMetadata, getCurrentSession } from "@/lib/auth";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import type { ArticleStatus } from "@/lib/news-types";
import {
  canDeleteSpecificArticle,
  canEditArticle,
  getPermissions,
  hasAnyTokenScope,
  hasExpertClearance,
  hasTokenScope,
} from "@/lib/permissions";
import { getLibsqlClient, getPrisma } from "@/lib/prisma";
import { ARTICLE_PUBLIC_INCLUDE, AUTHOR_SELECT, syncArticleSearchIndex } from "@/lib/public-data";
import { serializeArticle, serializeNote } from "@/lib/serializers";
import { getIntegrationSettingsServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";
import { handleArticleLockFast, loadArticleBundleFast } from "@/lib/studio-fast-queries";

const patchSchema = z.object({
  status: z
    .enum(["DRAFT", "IN_REVIEW", "SCHEDULED", "PUBLISHED", "ARCHIVED", "RETRACTED"])
    .optional(),
  retractionReason: z.string().trim().max(500).optional().nullable(),
  scheduledAt: z.string().trim().optional().nullable(),
  isLead: z.boolean().optional(),
  isBreaking: z.boolean().optional(),
  liveBlogStatus: z.enum(["LIVE", "ENDED"]).optional(),
  restoreFromTrash: z.boolean().optional(),
  lockAction: z.enum(["lock", "unlock", "force_lock"]).optional(),
  expectedUpdatedAt: z.string().trim().optional().nullable(),
});

export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const { id } = await ctx.params;
  const includeRevisions = request.nextUrl.searchParams.get("includeRevisions") === "1";
  const trackView = request.nextUrl.searchParams.get("trackView") === "1";

  // Fast path: 1 single HTTP round-trip (auth + article + joins + coAuthors + corrections + notes + optional lite revisions)
  const credential = await extractRequestAuthCredential();
  try {
    const fast = await loadArticleBundleFast({
      idOrSlug: id,
      credential,
      includeRevisions,
    });
    if (fast) {
      const { session, article, notes, revisions } = fast;
      const canReadStudio = Boolean(session && hasTokenScope(session.account, "studio:read"));

      if (!article || (article.deletedAt && !canReadStudio)) {
        return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
      }

      if (article.status !== "PUBLISHED" && article.status !== "RETRACTED" && !canReadStudio) {
        return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
      }

      if (article.status === "PUBLISHED" && trackView) {
        const libsql = getLibsqlClient();
        if (libsql) {
          void libsql
            .execute({
              sql: `UPDATE "Article" SET "views" = "views" + 1 WHERE "id" = ?`,
              args: [article.id],
            })
            .catch(() => {});
        }
      }

      const serialized = !session && article.status === "RETRACTED"
        ? { ...article, content: "", blocks: [] }
        : article;

      return NextResponse.json(
        {
          ok: true,
          article: serialized,
          notes,
          ...(revisions !== undefined ? { revisions } : {}),
        },
        session || includeRevisions
          ? { headers: { "Cache-Control": "private, no-store" } }
          : undefined,
      );
    }
  } catch {
    // Fall back to Prisma path below
  }

  const prisma = getPrisma();
  const session = await getCurrentSession();

  const row = await prisma.article.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: {
      ...ARTICLE_PUBLIC_INCLUDE,
      lockedBy: { select: { name: true } },
      notes:
        session && hasTokenScope(session.account, "studio:read")
          ? {
              include: { author: { select: AUTHOR_SELECT } },
              orderBy: { createdAt: "desc" },
            }
          : false,
    },
  });

  const canReadStudio = Boolean(session && hasTokenScope(session.account, "studio:read"));

  if (!row || (row.deletedAt && !canReadStudio)) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (row.status !== "PUBLISHED" && row.status !== "RETRACTED" && !canReadStudio) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (row.status === "PUBLISHED" && trackView) {
    void prisma.article
      .update({
        where: { id: row.id },
        data: { views: { increment: 1 } },
      })
      .catch(() => {});
  }

  const serialized = serializeArticle(row);
  if (!session && row.status === "RETRACTED") {
    serialized.content = "";
    serialized.blocks = [];
  }

  return NextResponse.json(
    {
      ok: true,
      article: serialized,
      notes: Array.isArray(row.notes) ? row.notes.map(serializeNote) : [],
    },
    session ? { headers: { "Cache-Control": "private, no-store" } } : undefined,
  );
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Data status tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  const account = session.account;
  const perms = getPermissions(account);

  // Fast Mutex-free path for pure lock/unlock/force_lock requests from ArticleComposer
  if (
    data.lockAction &&
    !data.expectedUpdatedAt &&
    data.status === undefined &&
    data.isLead === undefined &&
    data.isBreaking === undefined &&
    data.scheduledAt === undefined &&
    data.liveBlogStatus === undefined &&
    data.restoreFromTrash === undefined &&
    data.retractionReason === undefined
  ) {
    try {
      const lockOutcome = await handleArticleLockFast({
        id,
        lockAction: data.lockAction,
        session,
        perms,
      });
      if (lockOutcome) {
        return NextResponse.json(lockOutcome.body, {
          status: lockOutcome.status,
          headers: { "Cache-Control": "private, no-store" },
        });
      }
    } catch {
      // Fall back to Prisma path below
    }
  }

  const prisma = getPrisma();
  const target = await prisma.article.findUnique({
    where: { id },
    include: {
      lockedBy: { select: { name: true } },
      expert: { select: { id: true, slug: true, name: true, clearanceMode: true } },
    },
  });

  if (!target) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  // Optimistic concurrency guard
  if (data.expectedUpdatedAt) {
    const expectedMs = new Date(data.expectedUpdatedAt).getTime();
    if (!Number.isNaN(expectedMs) && Math.abs(target.updatedAt.getTime() - expectedMs) > 5) {
      return NextResponse.json(
        {
          ok: false,
          code: "CONFLICT",
          currentUpdatedAt: target.updatedAt.toISOString(),
          error:
            "Naskah telah diubah oleh pihak lain. Tarik versi terbaru terlebih dahulu sebelum menerapkan perubahan.",
        },
        { status: 409 },
      );
    }
  }

  const targetExpertInfo = target.expert
    ? {
        id: target.expert.id,
        clearanceMode:
          target.expert.clearanceMode === "ALL_CLEARED"
            ? ("ALL_CLEARED" as const)
            : ("RESTRICTED" as const),
      }
    : target.expertId
      ? { id: target.expertId, clearanceMode: "RESTRICTED" as const }
      : null;

  if (
    targetExpertInfo &&
    data.lockAction !== "unlock" &&
    !hasExpertClearance(account, targetExpertInfo)
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: "Akun Anda tidak memiliki clearance untuk mengelola artikel Kolom Pakar ini.",
      },
      { status: 403 },
    );
  }

  // Article Locking & Presence handling (lock expires automatically after 10 minutes of inactivity)
  if (data.lockAction) {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
    const isActivelyLockedByOther =
      Boolean(target.lockedById) &&
      target.lockedById !== account.id &&
      Boolean(target.lockedAt && target.lockedAt > tenMinAgo);

    if (data.lockAction === "lock") {
      if (session.authType === "api_token" && !hasAnyTokenScope(account, ["articles:write_draft", "articles:publish"])) {
        return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengunci sunting naskah." }, { status: 403 });
      }
      if (isActivelyLockedByOther) {
        return NextResponse.json(
          {
            ok: false,
            lockedBy: target.lockedBy?.name ?? "Editor lain",
            error: `Naskah sedang disunting oleh ${target.lockedBy?.name ?? "anggota tim lain"}.`,
          },
          { status: 423 },
        );
      }
      await prisma.article.update({
        where: { id: target.id },
        data: { lockedById: account.id, lockedAt: new Date() },
      });
      return NextResponse.json({ ok: true, lockedById: account.id });
    }

    if (data.lockAction === "force_lock") {
      if (!perms.canEditAnyArticle) {
        return NextResponse.json({ ok: false, error: "Hanya editor yang dapat mengambil alih kunci sunting." }, { status: 403 });
      }
      await prisma.article.update({
        where: { id: target.id },
        data: { lockedById: account.id, lockedAt: new Date() },
      });
      return NextResponse.json({ ok: true, lockedById: account.id });
    }

    if (data.lockAction === "unlock") {
      if (target.lockedById === account.id) {
        await prisma.article.update({
          where: { id: target.id },
          data: { lockedById: null, lockedAt: null },
        });
      }
      return NextResponse.json({ ok: true });
    }
  }

  const updateData: Record<string, unknown> = {};

  // Check active edit lock by another editor before modifying status/placement
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  if (
    !data.restoreFromTrash &&
    target.lockedById &&
    target.lockedById !== account.id &&
    target.lockedAt &&
    target.lockedAt > tenMinAgo
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: `Naskah sedang disunting oleh ${target.lockedBy?.name ?? "anggota tim lain"}. Coba lagi setelah selesai.`,
      },
      { status: 423 },
    );
  }

  // Dedicated, strict Trash restoration path (cannot be combined with other mutations or pull live articles)
  if (data.restoreFromTrash) {
    if (
      data.status !== undefined ||
      data.isLead !== undefined ||
      data.isBreaking !== undefined ||
      data.liveBlogStatus !== undefined
    ) {
      return NextResponse.json(
        { ok: false, error: "Pemulihan dari sampah tidak boleh digabung dengan perubahan lain." },
        { status: 400 },
      );
    }
    if (!target.deletedAt) {
      return NextResponse.json(
        { ok: false, error: "Artikel ini tidak berada di Tempat Sampah." },
        { status: 400 },
      );
    }
    if (!perms.canDeleteArticle && target.authorId !== account.id) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin memulihkan naskah ini." },
        { status: 403 },
      );
    }
    if (session.authType === "api_token" && !hasTokenScope(account, "articles:delete_trash")) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin memulihkan naskah (articles:delete_trash)." },
        { status: 403 },
      );
    }
    updateData.deletedAt = null;
    updateData.status = "DRAFT";
  }

  if (data.scheduledAt !== undefined) {
    if (!perms.canPublish) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin menjadwalkan tayang berita." },
        { status: 403 },
      );
    }
    if (data.scheduledAt === null || data.scheduledAt === "") {
      updateData.scheduledAt = null;
    } else {
      const candidate = new Date(data.scheduledAt);
      if (Number.isNaN(candidate.getTime())) {
        return NextResponse.json({ ok: false, error: "Format tanggal jadwal tayang tidak valid." }, { status: 400 });
      }
      updateData.scheduledAt = candidate;
    }
  }

  if (data.status !== undefined) {
    if (target.deletedAt) {
      return NextResponse.json(
        { ok: false, error: "Pulihkan naskah dari Sampah terlebih dahulu sebelum mengubah status." },
        { status: 400 },
      );
    }
    const nextStatus = data.status;
    if (session.authType === "api_token") {
      if (nextStatus === "IN_REVIEW" && !hasAnyTokenScope(account, ["articles:submit_review", "articles:publish"])) {
        return NextResponse.json(
          { ok: false, error: "Token tidak memiliki izin mengajukan ke review (articles:submit_review)." },
          { status: 403 },
        );
      }
      if (nextStatus === "DRAFT" && !hasAnyTokenScope(account, ["articles:write_draft", "articles:publish"])) {
        return NextResponse.json(
          { ok: false, error: "Token tidak memiliki izin mengubah status ke draf (articles:write_draft)." },
          { status: 403 },
        );
      }
    }
    if ((nextStatus === "PUBLISHED" || nextStatus === "SCHEDULED") && !perms.canPublish) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin menerbitkan berita." },
        { status: 403 },
      );
    }
    if (nextStatus === "PUBLISHED") {
      if (target.title.trim().length < 5 || target.summary.trim().length < 10) {
        return NextResponse.json(
          {
            ok: false,
            error: "Lengkapi judul (min. 5 huruf) dan ringkasan (min. 10 huruf) di editor sebelum menerbitkan.",
          },
          { status: 400 },
        );
      }
    }
    if (nextStatus === "SCHEDULED" && !target.scheduledAt && !updateData.scheduledAt) {
      return NextResponse.json(
        { ok: false, error: "Atur tanggal & jam jadwal tayang di editor terlebih dahulu." },
        { status: 400 },
      );
    }
    if ((nextStatus === "ARCHIVED" || nextStatus === "RETRACTED") && !perms.canArchive) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengarsipkan atau mencabut berita." },
        { status: 403 },
      );
    }
    if (
      !canEditArticle(account, {
        authorId: target.authorId,
        status: target.status as ArticleStatus,
        expertId: target.expertId,
        expert: targetExpertInfo,
      }) &&
      !perms.canPublish
    ) {
      return NextResponse.json(
        { ok: false, error: "Akun Anda tidak memiliki izin mengubah status naskah ini." },
        { status: 403 },
      );
    }

    updateData.status = nextStatus;
    if (nextStatus !== "PUBLISHED") {
      updateData.isLead = false;
      updateData.isBreaking = false;
    } else {
      updateData.reviewedById = account.id;
      updateData.publishedAt = target.publishedAt ?? new Date();
    }
    if (nextStatus === "RETRACTED") {
      updateData.retractionReason =
        data.retractionReason ||
        target.retractionReason ||
        "Berita ini dicabut oleh Redaksi sesuai Pedoman Pemberitaan Media Siber Dewan Pers.";
    }
  }

  if (data.liveBlogStatus !== undefined) {
    if (session.authType === "api_token" && !hasAnyTokenScope(account, ["live:write", "live:moderate"])) {
      return NextResponse.json(
        { ok: false, error: "Token tidak memiliki izin mengubah status liputan langsung." },
        { status: 403 },
      );
    }
    if (
      !canEditArticle(account, {
        authorId: target.authorId,
        status: target.status as ArticleStatus,
        expertId: target.expertId,
        expert: targetExpertInfo,
      }) &&
      !perms.canPublish
    ) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengubah status Liputan Langsung." },
        { status: 403 },
      );
    }
    updateData.liveBlogStatus = data.liveBlogStatus;
  }

  if (data.isLead !== undefined) {
    if (!perms.canSetPlacement) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengatur Berita Utama." },
        { status: 403 },
      );
    }
    if (data.isLead) {
      await prisma.article.updateMany({
        where: { id: { not: target.id }, isLead: true },
        data: { isLead: false },
      });
    }
    updateData.isLead = data.isLead;
  }

  if (data.isBreaking !== undefined) {
    if (!perms.canSetPlacement) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin mengatur Berita Kilas." },
        { status: 403 },
      );
    }
    if (data.isBreaking) {
      await prisma.article.updateMany({
        where: { id: { not: target.id }, isBreaking: true },
        data: { isBreaking: false },
      });
    }
    updateData.isBreaking = data.isBreaking;
  }

  let newlyPublished = false;
  if (data.status === "PUBLISHED" && target.status !== "PUBLISHED") {
    // Atomic state transition prevents duplicate revisions or duplicate notifications on concurrent clicks
    const claimed = await prisma.article.updateMany({
      where: { id: target.id, status: { not: "PUBLISHED" }, deletedAt: null },
      data: updateData,
    });
    newlyPublished = claimed.count > 0;
  } else {
    await prisma.article.update({
      where: { id: target.id },
      data: updateData,
    });
  }

  const updated = await prisma.article.findUniqueOrThrow({
    where: { id: target.id },
    include: {
      ...ARTICLE_PUBLIC_INCLUDE,
      lockedBy: { select: { name: true } },
    },
  });

  void syncArticleSearchIndex(updated.id);

  // Unified publish side-effects only when this exact request won the atomic transition
  if (newlyPublished) {
    const revMax = await prisma.articleRevision.aggregate({
      where: { articleId: updated.id },
      _max: { versionNumber: true },
    });
    await prisma.articleRevision
      .create({
        data: {
          articleId: updated.id,
          versionNumber: (revMax._max.versionNumber ?? 0) + 1,
          title: updated.title,
          summary: updated.summary,
          blocksJson: updated.blocksJson,
          category: updated.category,
          status: updated.status,
          editorId: account.id,
          changeNote: "Diterbitkan melalui aksi cepat",
        },
      })
      .catch(() => {});

    if (updated.headlineVariantB) {
      const existingExp = await prisma.headlineExperiment.findFirst({
        where: { articleId: updated.id, status: "RUNNING" },
      });
      if (!existingExp) {
        await prisma.headlineExperiment
          .create({
            data: {
              articleId: updated.id,
              variantA: updated.title,
              variantB: updated.headlineVariantB,
              status: "RUNNING",
            },
          })
          .catch(() => {});
      }
    }

    // Fire optional Telegram / Webhook distribution asynchronously without blocking response
    void Promise.all([getIntegrationSettingsServer(), getSiteSettingsServer()])
      .then(([integrations, site]) => {
        const articleUrl = `${resolveSiteBaseUrl(site.seo.siteUrl)}/berita/${updated.slug}`;
        if (integrations.telegramBotToken && integrations.telegramChannelId) {
          void fetch(
            `https://api.telegram.org/bot${integrations.telegramBotToken}/sendMessage`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: integrations.telegramChannelId,
                text: `📰 ${updated.title}\n\n${updated.summary}\n\n${articleUrl}`,
              }),
            },
          ).catch(() => {});
        }
        if (integrations.webhookPublishUrl) {
          void fetch(integrations.webhookPublishUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              event: "article.published",
              title: updated.title,
              category: updated.category,
              url: articleUrl,
            }),
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: account.id,
    actorName: account.name,
    action: "PATCH_ARTICLE",
    entityType: "Article",
    entityId: updated.id,
    summary: `Mengubah status/pengaturan berita "${updated.title.slice(0, 70)}" (${updated.status})`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS, CACHE_TAGS.HOMEPAGE],
    [
      "/",
      `/berita/${updated.slug}`,
      `/live/${updated.slug}`,
      "/indeks",
      "/kolom",
      "/tersimpan",
      "/untuk-anda",
      "/sitemap.xml",
      "/rss.xml",
      "/news-sitemap.xml",
      ...(target.expert?.slug ? [`/kolom/${target.expert.slug}`] : []),
    ],
  );

  return NextResponse.json({
    ok: true,
    article: serializeArticle(updated),
  });
}

export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  const { id } = await ctx.params;
  const permanent = request.nextUrl.searchParams.get("permanent") === "1";
  const prisma = getPrisma();
  const target = await prisma.article.findUnique({
    where: { id },
    include: { expert: { select: { id: true, slug: true, clearanceMode: true } } },
  });

  if (!target) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  if (session.authType === "api_token") {
    const needed = permanent ? "articles:delete_permanent" : "articles:delete_trash";
    if (!hasTokenScope(session.account, needed)) {
      return NextResponse.json(
        { ok: false, error: `Token tidak memiliki izin ${permanent ? "hapus permanen" : "memindahkan ke sampah"} (${needed}).` },
        { status: 403 },
      );
    }
  }

  if (
    !canDeleteSpecificArticle(session.account, {
      authorId: target.authorId,
      status: target.status as ArticleStatus,
      expertId: target.expertId,
      expert: target.expert
        ? {
            id: target.expert.id,
            clearanceMode:
              target.expert.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED",
          }
        : null,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: target.expertId
          ? "Anda tidak memiliki clearance untuk menghapus artikel Kolom Pakar ini."
          : "Anda hanya dapat menghapus draf sendiri atau memerlukan izin hapus artikel.",
      },
      { status: 403 },
    );
  }

  const { ipAddress } = await getClientMetadata();

  // Idempotent soft-delete to Trash by default (safe for retries — never accidentally permanent-deletes!)
  if (!permanent) {
    if (target.deletedAt) {
      return NextResponse.json({ ok: true, trashed: true });
    }
    await prisma.article.update({
      where: { id: target.id },
      data: {
        deletedAt: new Date(),
        status: "ARCHIVED",
        isLead: false,
        isBreaking: false,
      },
    });
    void syncArticleSearchIndex(target.id);
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "TRASH_ARTICLE",
      entityType: "Article",
      entityId: target.id,
      summary: `Memindahkan berita "${target.title.slice(0, 70)}" ke Sampah`,
      ipAddress,
    });
    invalidateCacheTags(
      [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS, CACHE_TAGS.HOMEPAGE],
      [
        "/",
        `/berita/${target.slug}`,
        `/live/${target.slug}`,
        "/indeks",
        "/kolom",
        "/tersimpan",
        "/untuk-anda",
        "/sitemap.xml",
        "/rss.xml",
        "/news-sitemap.xml",
        ...(target.expert?.slug ? [`/kolom/${target.expert.slug}`] : []),
      ],
    );
    return NextResponse.json({ ok: true, trashed: true });
  }

  // Permanent delete requires explicit ?permanent=1 (and only cleans up unreferenced uploads)
  const blocks = parseBlocksJson(target.blocksJson, target.content);
  const mediaUrls: string[] = [];
  if (target.coverImage) mediaUrls.push(target.coverImage);
  for (const b of blocks) {
    if (b.url) mediaUrls.push(b.url);
  }

  await prisma.article.delete({ where: { id: target.id } });
  void syncArticleSearchIndex(target.id);

  // Only delete R2 media if NOT tracked in MediaAsset DAM and NOT referenced in any remaining article cover/blocks
  if (mediaUrls.length > 0) {
    const [remainingArticles, damAssets] = await Promise.all([
      prisma.article.findMany({
        where: {
          OR: [
            { coverImage: { in: mediaUrls } },
            ...mediaUrls.slice(0, 10).map((u) => ({ blocksJson: { contains: u } })),
          ],
        },
        select: { coverImage: true, blocksJson: true },
        take: 50,
      }),
      prisma.mediaAsset.findMany({
        where: { url: { in: mediaUrls } },
        select: { url: true },
      }),
    ]);
    const damSet = new Set(damAssets.map((a) => a.url));
    const safeToDelete = mediaUrls.filter((u) => {
      if (damSet.has(u)) return false;
      return !remainingArticles.some(
        (r) => r.coverImage === u || r.blocksJson.includes(u),
      );
    });
    if (safeToDelete.length > 0) {
      void deleteUploadedMediaUrls(safeToDelete);
    }
  }

  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "DELETE_ARTICLE_PERMANENT",
    entityType: "Article",
    entityId: target.id,
    summary: `Menghapus permanen berita "${target.title.slice(0, 70)}"`,
    ipAddress,
  });

  invalidateCacheTags(
    [CACHE_TAGS.ARTICLES, CACHE_TAGS.EXPERTS, CACHE_TAGS.HOMEPAGE],
    [
      "/",
      "/indeks",
      "/kolom",
      "/tersimpan",
      "/untuk-anda",
      "/sitemap.xml",
      "/rss.xml",
      "/news-sitemap.xml",
      ...(target.expert?.slug ? [`/kolom/${target.expert.slug}`] : []),
    ],
  );
  return NextResponse.json({ ok: true, deleted: true });
}
