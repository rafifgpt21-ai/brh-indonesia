import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createEmptyBlock } from "@/lib/article-blocks";
import { getCurrentSession } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { getPermissions, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { ARTICLE_PUBLIC_INCLUDE } from "@/lib/public-data";
import { serializeArticle, serializeAssignment } from "@/lib/serializers";

const createSchema = z.object({
  title: z.string().trim().min(3, "Judul rencana liputan minimal 3 karakter.").max(180),
  brief: z.string().trim().max(1000).optional().default(""),
  category: z.string().trim().max(80).default("Nasional"),
  status: z.enum(["PITCH", "ASSIGNED", "IN_PROGRESS", "DONE", "CANCELLED"]).optional().default("PITCH"),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional().default("NORMAL"),
  dueDate: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
  sourceSubmissionId: z.string().trim().max(80).optional().nullable(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["update", "start_draft"]).optional().default("update"),
  title: z.string().trim().min(3).max(180).optional(),
  brief: z.string().trim().max(1000).optional(),
  category: z.string().trim().max(80).optional(),
  status: z.enum(["PITCH", "ASSIGNED", "IN_PROGRESS", "DONE", "CANCELLED"]).optional(),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
  dueDate: z.string().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "studio:read")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca agenda liputan (studio:read)." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, assignments: [] });

  const prisma = getPrisma();
  const rows = await prisma.editorialAssignment.findMany({
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
      linkedArticle: { select: { title: true } },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    take: 150,
  });
  return NextResponse.json({ ok: true, assignments: rows.map(serializeAssignment) });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token" && !hasAnyTokenScope(session.account, ["articles:write_draft", "articles:publish", "community:moderate"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membuat agenda liputan." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data tugas tidak valid." }, { status: 400 });
  }

  const d = parsed.data;
  const prisma = getPrisma();

  // Forwarding a PublicSubmission requires community moderation permission & runs atomically
  const sourceMarker = d.sourceSubmissionId ? `[sumber:${d.sourceSubmissionId}]` : null;
  if (d.sourceSubmissionId) {
    if (!getPermissions(session.account).canModerateCommunity) {
      return NextResponse.json(
        { ok: false, error: "Anda tidak memiliki izin meneruskan aduan warga." },
        { status: 403 },
      );
    }
    const subExists = await prisma.publicSubmission.findUnique({
      where: { id: d.sourceSubmissionId },
      select: { id: true },
    });
    if (!subExists) {
      return NextResponse.json(
        { ok: false, error: "Aduan sumber tidak ditemukan." },
        { status: 404 },
      );
    }
  }

  if (sourceMarker) {
    const existingFromSub = await prisma.editorialAssignment.findFirst({
      where: { brief: { contains: sourceMarker } },
      include: {
        assignee: { select: { name: true } },
        createdBy: { select: { name: true } },
        linkedArticle: { select: { title: true } },
      },
    });
    if (existingFromSub) {
      return NextResponse.json({
        ok: true,
        alreadyExists: true,
        assignment: serializeAssignment(existingFromSub),
      });
    }
  }

  const trimmedEditorialBrief = d.brief.slice(0, 880).trim();
  const finalBrief = sourceMarker
    ? `${trimmedEditorialBrief ? `${trimmedEditorialBrief}\n\n` : ""}${sourceMarker}`.slice(0, 1000)
    : d.brief;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.editorialAssignment.create({
      data: {
        title: d.title,
        brief: finalBrief,
        category: d.category,
        status: d.status,
        priority: d.priority,
        dueDate: d.dueDate ? new Date(d.dueDate) : null,
        assigneeId: d.assigneeId || session.account.id,
        createdById: session.account.id,
      },
      include: {
        assignee: { select: { name: true } },
        createdBy: { select: { name: true } },
        linkedArticle: { select: { title: true } },
      },
    });

    if (d.sourceSubmissionId) {
      await tx.publicSubmission.update({
        where: { id: d.sourceSubmissionId },
        data: {
          status: "IN_REVIEW",
          assignedToId: d.assigneeId || session.account.id,
          resolutionNote: `Diteruskan ke Agenda Liputan (${row.id})`,
        },
      });
    }

    return row;
  });

  return NextResponse.json({ ok: true, assignment: serializeAssignment(created) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token" && !hasAnyTokenScope(session.account, ["articles:write_draft", "articles:publish", "community:moderate"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengubah agenda liputan." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Data pembaruan tidak valid." }, { status: 400 });

  const d = parsed.data;
  const prisma = getPrisma();
  const existing = await prisma.editorialAssignment.findUnique({ where: { id: d.id } });
  if (!existing) return NextResponse.json({ ok: false, error: "Tugas tidak ditemukan." }, { status: 404 });

  // 1-click "Mulai Tulis Naskah" atomically creates & returns full linked DRAFT article (never copies internal markers!)
  if (d.action === "start_draft") {
    if (session.authType === "api_token" && !hasTokenScope(session.account, "articles:write_draft")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membuat draf artikel (articles:write_draft)." }, { status: 403 });
    }
    if (existing.linkedArticleId) {
      const existingArticle = await prisma.article.findUnique({
        where: { id: existing.linkedArticleId },
        include: { ...ARTICLE_PUBLIC_INCLUDE, lockedBy: { select: { name: true } } },
      });
      return NextResponse.json({
        ok: true,
        articleId: existing.linkedArticleId,
        article: existingArticle ? serializeArticle(existingArticle) : undefined,
      });
    }
    const cleanEditorialText = existing.brief.replace(/\s*\[sumber:[^\]]+\]\s*/g, "").trim();
    const baseSlug = slugify(existing.title) || `naskah-${Date.now()}`;
    let slug = baseSlug;
    let i = 2;
    while (await prisma.article.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${i++}`;
    }
    const cat = await prisma.category.findFirst({ where: { name: existing.category } });
    const draft = await prisma.article.create({
      data: {
        slug,
        title: existing.title,
        summary: cleanEditorialText.slice(0, 260) || `Laporan terkait ${existing.title}.`,
        content: cleanEditorialText,
        blocksJson: JSON.stringify([
          {
            ...createEmptyBlock("text"),
            content: cleanEditorialText ? `<p>${cleanEditorialText}</p>` : "",
          },
        ]),
        category: existing.category,
        categoryId: cat?.id ?? null,
        status: "DRAFT",
        authorId: existing.assigneeId || session.account.id,
      },
      include: { ...ARTICLE_PUBLIC_INCLUDE, lockedBy: { select: { name: true } } },
    });

    const linked = await prisma.editorialAssignment.updateMany({
      where: { id: existing.id, linkedArticleId: null },
      data: { linkedArticleId: draft.id, status: "IN_PROGRESS" },
    });
    if (linked.count === 0) {
      // Another concurrent click already linked a draft — clean up orphan draft and return winning article
      await prisma.article.delete({ where: { id: draft.id } }).catch(() => {});
      const winner = await prisma.editorialAssignment.findUnique({ where: { id: existing.id } });
      const winnerArt = winner?.linkedArticleId
        ? await prisma.article.findUnique({
            where: { id: winner.linkedArticleId },
            include: { ...ARTICLE_PUBLIC_INCLUDE, lockedBy: { select: { name: true } } },
          })
        : null;
      return NextResponse.json({
        ok: true,
        articleId: winner?.linkedArticleId ?? draft.id,
        article: winnerArt ? serializeArticle(winnerArt) : undefined,
      });
    }

    const updated = await prisma.editorialAssignment.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        assignee: { select: { name: true } },
        createdBy: { select: { name: true } },
        linkedArticle: { select: { title: true } },
      },
    });
    return NextResponse.json({
      ok: true,
      articleId: draft.id,
      article: serializeArticle(draft),
      assignment: serializeAssignment(updated),
    });
  }

  const updated = await prisma.editorialAssignment.update({
    where: { id: existing.id },
    data: {
      title: d.title ?? existing.title,
      brief: d.brief ?? existing.brief,
      category: d.category ?? existing.category,
      status: d.status ?? existing.status,
      priority: d.priority ?? existing.priority,
      dueDate: d.dueDate === undefined ? existing.dueDate : d.dueDate ? new Date(d.dueDate) : null,
      assigneeId: d.assigneeId === undefined ? existing.assigneeId : d.assigneeId,
    },
    include: {
      assignee: { select: { name: true } },
      createdBy: { select: { name: true } },
      linkedArticle: { select: { title: true } },
    },
  });

  return NextResponse.json({ ok: true, assignment: serializeAssignment(updated) });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token" && !hasAnyTokenScope(session.account, ["articles:write_draft", "articles:publish"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menghapus agenda liputan." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.editorialAssignment.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
