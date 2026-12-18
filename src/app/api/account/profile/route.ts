import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { hasTokenScope } from "@/lib/permissions";
import { CACHE_TAGS, invalidateCacheTags } from "@/lib/cache-tags";
import { deleteUploadedMediaUrls } from "@/lib/media-storage";
import { getPrisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username minimal 3 karakter.")
    .max(32, "Username maksimal 32 karakter.")
    .regex(/^[a-z0-9._-]+$/, "Username hanya boleh huruf kecil, angka, titik, strip, atau garis bawah."),
  email: z.string().trim().toLowerCase().email("Masukkan alamat email yang valid."),
  phone: z
    .string()
    .trim()
    .max(24)
    .optional()
    .nullable()
    .transform((v) => (v ? v.replace(/[^\d+]/g, "") : null)),
  desk: z.string().trim().min(2, "Desk wajib diisi.").max(60),
  jobTitle: z.string().trim().min(2, "Jabatan wajib diisi.").max(80),
  bio: z
    .string()
    .trim()
    .max(320, "Bio maksimal 320 karakter.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  avatarUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .nullable()
    .transform((v) => v || null),
  showInMasthead: z.boolean().optional(),
  ukwLevel: z.string().trim().max(40).optional().nullable(),
  ukwNumber: z.string().trim().max(60).optional().nullable(),
});

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Sesi berakhir. Silakan masuk kembali." }, { status: 401 });
  }
  if (!hasTokenScope(session.account, "users:manage")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengubah profil akun (users:manage)." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? "Data profil tidak valid." },
      { status: 400 },
    );
  }

  const prisma = getPrisma();
  const data = parsed.data;

  // Check uniqueness for username and email
  const conflict = await prisma.editorAccount.findFirst({
    where: {
      id: { not: session.account.id },
      OR: [{ username: data.username }, { email: data.email }],
    },
    select: { username: true, email: true },
  });

  if (conflict) {
    if (conflict.username === data.username) {
      return NextResponse.json(
        { ok: false, error: "Username tersebut sudah digunakan akun lain." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { ok: false, error: "Email tersebut sudah digunakan akun lain." },
      { status: 409 },
    );
  }

  const oldAvatar = session.account.avatarUrl;
  const updated = await prisma.editorAccount.update({
    where: { id: session.account.id },
    data: {
      name: data.name,
      username: data.username,
      email: data.email,
      phone: data.phone,
      desk: data.desk,
      jobTitle: data.jobTitle,
      bio: data.bio,
      avatarUrl: data.avatarUrl,
      ...(data.showInMasthead !== undefined ? { showInMasthead: data.showInMasthead } : {}),
      ...(data.ukwLevel !== undefined ? { ukwLevel: data.ukwLevel || null } : {}),
      ...(data.ukwNumber !== undefined ? { ukwNumber: data.ukwNumber || null } : {}),
    },
  });

  if (oldAvatar && oldAvatar !== data.avatarUrl) {
    void deleteUploadedMediaUrls([oldAvatar]);
  }

  invalidateCacheTags(
    [CACHE_TAGS.SETTINGS],
    [
      "/redaksi-kami",
      `/penulis/${updated.username}`,
      ...(session.account.username && session.account.username !== updated.username
        ? [`/penulis/${session.account.username}`]
        : []),
    ],
  );

  return NextResponse.json({
    ok: true,
    account: serializeAccount(updated),
  });
}
