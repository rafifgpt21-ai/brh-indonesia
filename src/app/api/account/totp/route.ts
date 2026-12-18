import { NextResponse } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import {
  buildOtpAuthUri,
  decryptSecret,
  encryptSecret,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/crypto-utils";
import { getPrisma } from "@/lib/prisma";

const verifySchema = z.object({
  code: z.string().trim().min(6, "Masukkan 6 digit kode Authenticator.").max(8),
});

export async function POST() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Pengaturan 2FA hanya dapat dilakukan melalui sesi login web." }, { status: 403 });
  }

  const secret = generateTotpSecret();
  const prisma = getPrisma();
  await prisma.editorAccount.update({
    where: { id: session.account.id },
    data: {
      totpSecretEncrypted: encryptSecret(secret),
      totpEnabled: false,
    },
  });

  const otpauthUri = buildOtpAuthUri({
    issuer: "BRH Indonesia Redaksi",
    accountName: session.account.email,
    secret,
  });

  return NextResponse.json({
    ok: true,
    secret,
    otpauthUri,
  });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Pengaturan 2FA hanya dapat dilakukan melalui sesi login web." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Kode tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();
  const row = await prisma.editorAccount.findUnique({ where: { id: session.account.id } });
  if (!row || !row.totpSecretEncrypted) {
    return NextResponse.json({ ok: false, error: "Klik 'Aktifkan 2FA' terlebih dahulu untuk membuat kode rahasia." }, { status: 400 });
  }

  const secret = decryptSecret(row.totpSecretEncrypted);
  if (!verifyTotpCode(secret, parsed.data.code)) {
    return NextResponse.json({ ok: false, error: "Kode 6 digit tidak sesuai. Pastikan jam perangkat akurat lalu coba lagi." }, { status: 400 });
  }

  await prisma.editorAccount.update({
    where: { id: row.id },
    data: { totpEnabled: true },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: row.id,
    actorName: row.name,
    action: "ENABLE_2FA",
    entityType: "EditorAccount",
    entityId: row.id,
    summary: `Mengaktifkan verifikasi 2 langkah (2FA) pada akun @${row.username}`,
    ipAddress,
  });

  return NextResponse.json({ ok: true, totpEnabled: true });
}

export async function DELETE() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (session.authType === "api_token") {
    return NextResponse.json({ ok: false, error: "Pengaturan 2FA hanya dapat dilakukan melalui sesi login web." }, { status: 403 });
  }

  const prisma = getPrisma();
  await prisma.editorAccount.update({
    where: { id: session.account.id },
    data: { totpEnabled: false, totpSecretEncrypted: null },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "DISABLE_2FA",
    entityType: "EditorAccount",
    entityId: session.account.id,
    summary: `Menonaktifkan verifikasi 2 langkah (2FA) pada akun @${session.account.username}`,
    ipAddress,
  });

  return NextResponse.json({ ok: true, totpEnabled: false });
}
