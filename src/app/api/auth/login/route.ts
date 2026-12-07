import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionForAccount,
  getClientMetadata,
  recordLoginFailure,
} from "@/lib/auth";
import { decryptSecret, verifyTotpCode } from "@/lib/crypto-utils";
import { verifyPassword } from "@/lib/password";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Masukkan username atau email."),
  password: z.string().min(1, "Masukkan kata sandi."),
  remember: z.boolean().optional().default(true),
  totpCode: z.string().trim().optional(),
});

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) {
    return NextResponse.json(
      { ok: false, error: "Konfigurasi database Turso belum tersedia." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Kredensial tidak lengkap." },
      { status: 400 },
    );
  }

  const identifier = parsed.data.identifier.trim().toLowerCase();
  const { ipAddress } = await getClientMetadata();
  const rateKey = `${identifier}|${ipAddress ?? "local"}`;

  const limit = await checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${limit.waitMinutes ?? 15} menit.`,
      },
      { status: 429 },
    );
  }

  const prisma = getPrisma();
  const account = await prisma.editorAccount.findFirst({
    where: {
      OR: [{ email: identifier }, { username: identifier }],
    },
  });

  if (!account || !account.passwordHash) {
    await recordLoginFailure(rateKey);
    return NextResponse.json(
      { ok: false, error: "Username/email atau kata sandi tidak sesuai." },
      { status: 401 },
    );
  }

  if (!account.active) {
    return NextResponse.json(
      {
        ok: false,
        error: "Akun Anda sedang dinonaktifkan. Hubungi Master Admin atau Pemimpin Redaksi.",
      },
      { status: 403 },
    );
  }

  const valid = await verifyPassword(parsed.data.password, account.passwordHash);
  if (!valid) {
    await recordLoginFailure(rateKey);
    return NextResponse.json(
      { ok: false, error: "Username/email atau kata sandi tidak sesuai." },
      { status: 401 },
    );
  }

  // Enforce 2FA TOTP if enabled on this account
  if (account.totpEnabled && account.totpSecretEncrypted) {
    if (!parsed.data.totpCode) {
      return NextResponse.json(
        {
          ok: false,
          requiresTotp: true,
          error: "Masukkan 6 digit kode dari aplikasi Authenticator Anda.",
        },
        { status: 401 },
      );
    }
    const secret = decryptSecret(account.totpSecretEncrypted);
    if (!verifyTotpCode(secret, parsed.data.totpCode)) {
      await recordLoginFailure(rateKey);
      return NextResponse.json(
        {
          ok: false,
          requiresTotp: true,
          error: "Kode 2FA tidak sesuai. Periksa aplikasi Authenticator Anda.",
        },
        { status: 401 },
      );
    }
  }

  await clearLoginRateLimit(rateKey);

  const updated = await prisma.editorAccount.update({
    where: { id: account.id },
    data: { lastLoginAt: new Date() },
  });

  await createSessionForAccount(account.id, { remember: parsed.data.remember });
  await recordAuditLog({
    actorId: account.id,
    actorName: account.name,
    action: "LOGIN",
    entityType: "EditorAccount",
    entityId: account.id,
    summary: `Masuk ke Ruang Redaksi (@${account.username})`,
    ipAddress,
  });

  return NextResponse.json({
    ok: true,
    account: serializeAccount(updated),
  });
}
