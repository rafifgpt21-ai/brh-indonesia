import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeSubmission } from "@/lib/serializers";

const createSubmissionSchema = z.object({
  type: z.enum(["RIGHT_OF_REPLY", "CORRECTION", "TIP_LINE", "ADVERTISING", "GENERAL"]),
  name: z.string().trim().min(2, "Nama lengkap wajib diisi.").max(100),
  email: z.string().trim().email("Masukkan alamat email yang valid."),
  phone: z.string().trim().max(30).optional().nullable(),
  organization: z.string().trim().max(120).optional().nullable(),
  subject: z.string().trim().min(4, "Judul/perihal minimal 4 karakter.").max(180),
  message: z.string().trim().min(15, "Isi pesan minimal 15 karakter.").max(4000),
  articleUrl: z.string().trim().max(400).optional().nullable(),
});

const patchSubmissionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["NEW", "IN_REVIEW", "RESOLVED", "ARCHIVED"]).optional(),
  assignedToId: z.string().optional().nullable(),
  resolutionNote: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if (!perms.canModerateCommunity && !perms.canEditAnyArticle && !perms.canManageAds) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin membuka kotak masuk." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, submissions: [] });

  const type = request.nextUrl.searchParams.get("type");
  const prisma = getPrisma();
  const rows = await prisma.publicSubmission.findMany({
    where: type && type !== "ALL" ? { type } : {},
    include: { assignedTo: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 150,
  });
  return NextResponse.json({ ok: true, submissions: rows.map(serializeSubmission) });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: false, error: "Layanan belum tersedia." }, { status: 503 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = createSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Formulir belum lengkap." }, { status: 400 });
  }

  const prisma = getPrisma();
  const created = await prisma.publicSubmission.create({
    data: {
      type: parsed.data.type,
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      organization: parsed.data.organization || null,
      subject: parsed.data.subject,
      message: parsed.data.message,
      articleUrl: parsed.data.articleUrl || null,
      status: "NEW",
    },
  });

  return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const perms = getPermissions(session.account);
  if (!perms.canModerateCommunity && !perms.canEditAnyArticle && !perms.canManageAds) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = patchSubmissionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Data pembaruan tidak valid." }, { status: 400 });

  const prisma = getPrisma();
  const updated = await prisma.publicSubmission.update({
    where: { id: parsed.data.id },
    data: {
      status: parsed.data.status,
      assignedToId: parsed.data.assignedToId === undefined ? undefined : parsed.data.assignedToId,
      resolutionNote: parsed.data.resolutionNote === undefined ? undefined : parsed.data.resolutionNote,
    },
    include: { assignedTo: { select: { name: true } } },
  });

  const { ipAddress } = await getClientMetadata();
  await recordAuditLog({
    actorId: session.account.id,
    actorName: session.account.name,
    action: "UPDATE_SUBMISSION",
    entityType: "PublicSubmission",
    entityId: updated.id,
    summary: `Memperbarui status pengajuan "${updated.subject.slice(0, 60)}" → ${updated.status}`,
    ipAddress,
  });

  return NextResponse.json({ ok: true, submission: serializeSubmission(updated) });
}
