import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "@/lib/password";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import {
  createReaderSession,
  destroyReaderSession,
  getCurrentReader,
} from "@/lib/reader-auth";

const authActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("register"),
    name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
    email: z.string().trim().toLowerCase().email("Masukkan alamat email yang valid."),
    password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(128),
  }),
  z.object({
    action: z.literal("login"),
    email: z.string().trim().toLowerCase().email("Masukkan alamat email yang valid."),
    password: z.string().min(1, "Masukkan kata sandi."),
  }),
  z.object({
    action: z.literal("logout"),
  }),
]);

export async function GET() {
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: true, reader: null, bookmarkIds: [], follows: [] });
  }
  const reader = await getCurrentReader();
  if (!reader) {
    return NextResponse.json({ ok: true, reader: null, bookmarkIds: [], follows: [] });
  }
  const prisma = getPrisma();
  const [bookmarks, follows] = await Promise.all([
    prisma.readerBookmark.findMany({
      where: { readerId: reader.id },
      select: { articleId: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.readerFollow.findMany({
      where: { readerId: reader.id },
      select: { targetType: true, targetKey: true },
    }),
  ]);
  return NextResponse.json({
    ok: true,
    reader,
    bookmarkIds: bookmarks.map((b) => b.articleId),
    follows,
  });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) {
    return NextResponse.json({ ok: false, error: "Layanan akun pembaca belum aktif." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = authActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  if (data.action === "logout") {
    await destroyReaderSession();
    return NextResponse.json({ ok: true });
  }

  const prisma = getPrisma();

  if (data.action === "register") {
    const existing = await prisma.readerAccount.findUnique({ where: { email: data.email } });
    if (existing) {
      return NextResponse.json({ ok: false, error: "Email tersebut sudah terdaftar. Silakan masuk." }, { status: 409 });
    }
    const passwordHash = await hashPassword(data.password);
    const created = await prisma.readerAccount.create({
      data: { email: data.email, name: data.name, passwordHash },
    });
    await createReaderSession(created.id);
    const reader = await getCurrentReader();
    return NextResponse.json({ ok: true, reader }, { status: 201 });
  }

  const account = await prisma.readerAccount.findUnique({ where: { email: data.email } });
  if (!account || !(await verifyPassword(data.password, account.passwordHash))) {
    return NextResponse.json({ ok: false, error: "Email atau kata sandi tidak sesuai." }, { status: 401 });
  }
  await createReaderSession(account.id);
  const reader = await getCurrentReader();
  return NextResponse.json({ ok: true, reader });
}

export async function PATCH(request: Request) {
  const reader = await getCurrentReader();
  if (!reader) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  try {
    const body = (await request.json()) as { preferences?: Record<string, unknown>; name?: string };
    const prisma = getPrisma();
    const updated = await prisma.readerAccount.update({
      where: { id: reader.id },
      data: {
        name: body.name?.trim() || reader.name,
        preferencesJson: body.preferences ? JSON.stringify({ ...reader.preferences, ...body.preferences }) : undefined,
      },
    });
    return NextResponse.json({ ok: true, name: updated.name });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal menyimpan preferensi." }, { status: 400 });
  }
}
