import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { recordAuditLog } from "@/lib/audit";
import { getClientMetadata, getCurrentSession } from "@/lib/auth";
import { getPermissions, hasAnyTokenScope, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeNewsletterCampaign } from "@/lib/serializers";
import { getIntegrationSettingsServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

const subscribeSchema = z.object({
  action: z.literal("subscribe"),
  email: z.string().trim().toLowerCase().email("Masukkan alamat email yang valid."),
  name: z.string().trim().max(80).optional().default(""),
  channels: z.array(z.string()).min(1).optional().default(["daily"]),
});

const campaignSchema = z.object({
  action: z.enum(["save_campaign", "send_campaign"]),
  id: z.string().optional(),
  subject: z.string().trim().min(4, "Subjek email minimal 4 karakter.").max(160),
  previewText: z.string().trim().max(200).optional().default(""),
  introHtml: z.string().max(4000).optional().default(""),
  articleIds: z.array(z.string()).max(10).default([]),
  channel: z.string().default("daily"),
});

export async function GET(request: NextRequest) {
  const unsub = request.nextUrl.searchParams.get("unsubscribe");
  if (unsub && hasDatabaseConfig()) {
    const prisma = getPrisma();
    await prisma.newsletterSubscriber
      .updateMany({ where: { unsubscribeToken: unsub }, data: { active: false } })
      .catch(() => {});
    return new NextResponse(
      `<!doctype html><html lang="id"><body style="font-family:system-ui;padding:48px;text-align:center"><h2>Berhenti Berlangganan Berhasil</h2><p>Email Anda telah dihapus dari daftar buletin BRH Indonesia.</p><a href="/">Kembali ke Beranda</a></body></html>`,
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canDistribute || !hasAnyTokenScope(session.account, ["newsletter:draft", "newsletter:send"])) {
    return NextResponse.json({ ok: false, error: "Tidak memiliki izin mengelola buletin." }, { status: 403 });
  }
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: true, subscriberCount: 0, subscribers: [], campaigns: [] });

  const prisma = getPrisma();
  const [subscribers, campaigns] = await Promise.all([
    prisma.newsletterSubscriber.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.newsletterCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
  ]);

  return NextResponse.json({
    ok: true,
    subscriberCount: subscribers.filter((s) => s.active).length,
    subscribers: subscribers.map((s) => ({
      id: s.id,
      email: s.email,
      name: s.name,
      active: s.active,
      createdAt: s.createdAt.toISOString(),
    })),
    campaigns: campaigns.map(serializeNewsletterCampaign),
  });
}

export async function POST(request: Request) {
  if (!hasDatabaseConfig()) return NextResponse.json({ ok: false, error: "Layanan belum tersedia." }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }

  const prisma = getPrisma();

  if (body.action === "subscribe") {
    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Email tidak valid." }, { status: 400 });
    }
    const token = crypto.randomBytes(20).toString("hex");
    await prisma.newsletterSubscriber.upsert({
      where: { email: parsed.data.email },
      create: {
        email: parsed.data.email,
        name: parsed.data.name,
        channelsJson: JSON.stringify(parsed.data.channels),
        active: true,
        unsubscribeToken: token,
      },
      update: {
        name: parsed.data.name || undefined,
        channelsJson: JSON.stringify(parsed.data.channels),
        active: true,
      },
    });
    return NextResponse.json({ ok: true, message: "Terima kasih! Anda berhasil berlangganan buletin BRH Indonesia." }, { status: 201 });
  }

  const session = await getCurrentSession();
  if (!session || !getPermissions(session.account).canDistribute) {
    return NextResponse.json({ ok: false, error: "Anda tidak memiliki izin mengirim buletin." }, { status: 403 });
  }

  const parsed = campaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Data buletin tidak valid." }, { status: 400 });
  }

  const data = parsed.data;
  if (session.authType === "api_token") {
    if (data.action === "send_campaign" && !hasTokenScope(session.account, "newsletter:send")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin mengirim buletin massal (newsletter:send)." }, { status: 403 });
    }
    if (data.action === "save_campaign" && !hasAnyTokenScope(session.account, ["newsletter:draft", "newsletter:send"])) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menyimpan draf buletin (newsletter:draft)." }, { status: 403 });
    }
  }
  const activeSubs = await prisma.newsletterSubscriber.findMany({ where: { active: true } });

  let status: "DRAFT" | "SENT" = "DRAFT";
  let sentAt: Date | null = null;
  let sentCount = 0;

  if (data.action === "send_campaign") {
    status = "SENT";
    sentAt = new Date();
    sentCount = activeSubs.length;

    // If Resend API key configured in Pengaturan Situs, actually dispatch via Resend HTTP API!
    const integrations = await getIntegrationSettingsServer(false);
    const siteSettings = await getSiteSettingsServer();
    if (integrations.resendApiKey && activeSubs.length > 0) {
      const selectedArticles = await prisma.article.findMany({
        where: { id: { in: data.articleIds } },
        select: { title: true, slug: true, summary: true, category: true },
      });
      const siteUrl = resolveSiteBaseUrl(siteSettings.seo.siteUrl);
      const articlesHtml = selectedArticles
        .map(
          (a) =>
            `<div style="margin:16px 0;padding-bottom:14px;border-bottom:1px solid #e2e8f0"><div style="font-size:11px;color:#bf091c;font-weight:600;text-transform:uppercase">${a.category}</div><h3 style="margin:4px 0 6px"><a href="${siteUrl}/berita/${a.slug}" style="color:#1e293b;text-decoration:none">${a.title}</a></h3><p style="margin:0;color:#475569;font-size:14px">${a.summary}</p></div>`,
        )
        .join("");

      for (const sub of activeSubs.slice(0, 100)) {
        const html = `<div style="max-width:600px;margin:0 auto;font-family:Inter,system-ui,sans-serif;color:#1e293b"><h2 style="color:#bf091c">${siteSettings.brand.siteName}</h2><h1>${data.subject}</h1><div>${data.introHtml}</div>${articlesHtml}<p style="font-size:12px;color:#64748b;margin-top:24px"><a href="${siteUrl}/api/newsletter?unsubscribe=${sub.unsubscribeToken}">Berhenti berlangganan</a></p></div>`;
        void fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${integrations.resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: integrations.newsletterFromEmail || "buletin@brh.id",
            to: [sub.email],
            subject: data.subject,
            html,
          }),
        }).catch(() => {});
      }
    }
  }

  const saved = data.id
    ? await prisma.newsletterCampaign.update({
        where: { id: data.id },
        data: {
          subject: data.subject,
          previewText: data.previewText,
          introHtml: data.introHtml,
          articleIdsJson: JSON.stringify(data.articleIds),
          channel: data.channel,
          status,
          sentAt,
          recipientCount: sentCount,
        },
      })
    : await prisma.newsletterCampaign.create({
        data: {
          subject: data.subject,
          previewText: data.previewText,
          introHtml: data.introHtml,
          articleIdsJson: JSON.stringify(data.articleIds),
          channel: data.channel,
          status,
          sentAt,
          recipientCount: sentCount,
          createdById: session.account.id,
        },
      });

  if (status === "SENT") {
    const { ipAddress } = await getClientMetadata();
    await recordAuditLog({
      actorId: session.account.id,
      actorName: session.account.name,
      action: "SEND_NEWSLETTER",
      entityType: "NewsletterCampaign",
      entityId: saved.id,
      summary: `Mengirim buletin "${saved.subject}" ke ${sentCount} pelanggan`,
      ipAddress,
    });
  }

  return NextResponse.json({ ok: true, campaign: serializeNewsletterCampaign(saved) });
}
