import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession, revokeOtherSessions } from "@/lib/auth";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { getPrisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Masukkan kata sandi saat ini."),
  newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(128),
  confirmPassword: z.string().min(1, "Konfirmasi kata sandi baru."),
  revokeOthers: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 });
  }
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Perubahan kata sandi hanya dapat dilakukan melalui sesi login web." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data kata sandi tidak valid." },
      { status: 400 },
    );
  }

  if (parsed.data.newPassword !== parsed.data.confirmPassword) {
    return NextResponse.json(
      { ok: false, error: "Konfirmasi kata sandi baru tidak cocok." },
      { status: 400 },
    );
  }

  const strength = validatePasswordStrength(parsed.data.newPassword);
  if (!strength.ok) {
    return NextResponse.json({ ok: false, error: strength.error }, { status: 400 });
  }

  const prisma = getPrisma();
  const row = await prisma.editorAccount.findUnique({
    where: { id: session.account.id },
  });

  if (!row) {
    return NextResponse.json({ ok: false, error: "Akun tidak ditemukan." }, { status: 404 });
  }

  const validCurrent = await verifyPassword(parsed.data.currentPassword, row.passwordHash);
  if (!validCurrent) {
    return NextResponse.json(
      { ok: false, error: "Kata sandi saat ini salah." },
      { status: 400 },
    );
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  const updated = await prisma.editorAccount.update({
    where: { id: row.id },
    data: {
      passwordHash: newHash,
      mustChangePassword: false,
    },
  });

  let revokedCount = 0;
  if (parsed.data.revokeOthers) {
    revokedCount = await revokeOtherSessions(row.id, session.sessionId);
  }

  return NextResponse.json({
    ok: true,
    revokedCount,
    account: serializeAccount(updated),
  });
}
