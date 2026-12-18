import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { parseBlocksJson } from "@/lib/article-blocks";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import type { ArticleFormat } from "@/lib/news-types";

const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Nama kerangka minimal 2 karakter.").max(80),
  description: z.string().trim().max(240).optional().default(""),
  format: z.enum(["STANDARD", "BRIEF", "DEEP_DIVE", "OPINION", "ANALYSIS", "SPONSORED"]).default("STANDARD"),
  blocks: z.array(z.record(z.string(), z.unknown())).default([]),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "studio:read")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membaca templat (studio:read)." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, templates: [] });

  const prisma = getPrisma();
  const rows = await prisma.articleTemplate.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json({
    ok: true,
    templates: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      format: r.format as ArticleFormat,
      blocks: parseBlocksJson(r.blocksJson),
      isDefault: r.isDefault,
    })),
  });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasAnyTokenScope(session.account, ["taxonomy:write", "articles:write_draft"])) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin membuat templat." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data templat tidak valid." }, { status: 400 });
  }
  const prisma = getPrisma();
  const created = await prisma.articleTemplate.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description,
      format: parsed.data.format,
      blocksJson: JSON.stringify(parsed.data.blocks),
      createdById: session.account.id,
    },
  });
  return NextResponse.json(
    {
      ok: true,
      template: {
        id: created.id,
        name: created.name,
        description: created.description,
        format: created.format,
        blocks: parseBlocksJson(created.blocksJson),
        isDefault: created.isDefault,
      },
    },
    { status: 201 },
  );
}

export async function DELETE(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!getPermissions(session.account).canEditAnyArticle || !hasTokenScope(session.account, "taxonomy:write")) {
    return NextResponse.json({ ok: false, error: "Hanya editor yang dapat menghapus templat." }, { status: 403 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "ID wajib diisi." }, { status: 400 });
  const prisma = getPrisma();
  await prisma.articleTemplate.delete({ where: { id } }).catch(() => {});
  return NextResponse.json({ ok: true });
}
