import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { hasTokenScope } from "@/lib/permissions";
import { getPrisma } from "@/lib/prisma";
import { serializeNote } from "@/lib/serializers";

const noteSchema = z.object({
  message: z.string().trim().min(1, "Catatan tidak boleh kosong.").max(1000),
});

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/articles/[id]/notes">,
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  if (!hasTokenScope(session.account, "articles:notes")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menambah catatan redaksi (articles:notes)." }, { status: 403 });
  }

  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Catatan tidak valid." },
      { status: 400 },
    );
  }

  const prisma = getPrisma();
  const article = await prisma.article.findUnique({ where: { id }, select: { id: true } });
  if (!article) {
    return NextResponse.json({ ok: false, error: "Artikel tidak ditemukan." }, { status: 404 });
  }

  const created = await prisma.editorialNote.create({
    data: {
      articleId: article.id,
      authorId: session.account.id,
      message: parsed.data.message,
    },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          desk: true,
          jobTitle: true,
          avatarUrl: true,
          bio: true,
        },
      },
    },
  });

  return NextResponse.json({ ok: true, note: serializeNote(created) }, { status: 201 });
}
