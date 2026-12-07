import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";

const createSchema = z.object({
  name: z.string().trim().min(2, "Nama kota minimal 2 karakter.").max(60),
  province: z.string().trim().max(60).optional().default(""),
});

export async function GET() {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, locations: [] });
  const prisma = getPrisma();
  const rows = await prisma.locationPreset.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ ok: true, locations: rows });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin mengelola lokasi." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }
  const prisma = getPrisma();
  const max = await prisma.locationPreset.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.locationPreset.upsert({
    where: { name: parsed.data.name },
    create: {
      name: parsed.data.name,
      province: parsed.data.province,
      sortOrder: (max._max.sortOrder ?? 0) + 1,
    },
    update: { province: parsed.data.province },
  });
  return NextResponse.json({ ok: true, location: created }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canManageRubrics) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.locationPreset.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
