import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";

const reactionSchema = z.object({
  articleId: z.string().min(1),
  reactionType: z.enum(["INFORMATIVE", "IMPORTANT", "INSPIRING"]),
});

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, count: 1 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = reactionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Reaksi tidak valid." }, { status: 400 });

  const prisma = getPrisma();
  const updated = await prisma.articleReaction.upsert({
    where: {
      articleId_reactionType: {
        articleId: parsed.data.articleId,
        reactionType: parsed.data.reactionType,
      },
    },
    create: {
      articleId: parsed.data.articleId,
      reactionType: parsed.data.reactionType,
      count: 1,
    },
    update: { count: { increment: 1 } },
  });

  return NextResponse.json({ ok: true, count: updated.count });
}
