import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { getCurrentReader } from "@/lib/reader-auth";

const libraryActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("bookmark"),
    articleId: z.string().min(1),
  }),
  z.object({
    kind: z.literal("follow"),
    targetType: z.enum(["CATEGORY", "TAG", "AUTHOR"]),
    targetKey: z.string().min(1).max(120),
  }),
]);

export async function POST(request: Request) {
  const reader = await getCurrentReader();
  if (!reader) {
    return NextResponse.json({ ok: false, error: "Masuk sebagai pembaca untuk menyinkronkan ke akun." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = libraryActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Permintaan tidak valid." }, { status: 400 });

  const prisma = getPrisma();
  const data = parsed.data;

  if (data.kind === "bookmark") {
    const existing = await prisma.readerBookmark.findUnique({
      where: { readerId_articleId: { readerId: reader.id, articleId: data.articleId } },
    });
    if (existing) {
      await prisma.readerBookmark.delete({ where: { id: existing.id } });
      return NextResponse.json({ ok: true, saved: false });
    }
    await prisma.readerBookmark.create({ data: { readerId: reader.id, articleId: data.articleId } });
    return NextResponse.json({ ok: true, saved: true });
  }

  const existingFollow = await prisma.readerFollow.findUnique({
    where: {
      readerId_targetType_targetKey: {
        readerId: reader.id,
        targetType: data.targetType,
        targetKey: data.targetKey,
      },
    },
  });
  if (existingFollow) {
    await prisma.readerFollow.delete({ where: { id: existingFollow.id } });
    return NextResponse.json({ ok: true, following: false });
  }
  await prisma.readerFollow.create({
    data: { readerId: reader.id, targetType: data.targetType, targetKey: data.targetKey },
  });
  return NextResponse.json({ ok: true, following: true });
}
