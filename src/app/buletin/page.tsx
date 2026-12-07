import type { Metadata } from "next";
import { PortalChrome } from "@/components/PortalChrome";
import { NewsletterInlineBox } from "@/components/ReaderWidgets";
import { getCurrentSession } from "@/lib/auth";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Buletin Harian & Notifikasi",
  description: "Berlangganan buletin Ringkasan Pagi BRH Indonesia langsung ke kotak masuk Anda.",
};

export default async function BuletinPage() {
  const [session, settings, categories, navItems, trendingTags] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
  ]);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <div className="portal-page-header">
          <h1 className="headline-lead" style={{ margin: "0 0 8px", fontSize: "clamp(26px, 3vw, 36px)" }}>
            Buletin Harian
          </h1>
          <p className="lead-deck" style={{ margin: 0, maxWidth: 740 }}>
            Kurasi berita utama dan laporan mendalam pilihan redaksi langsung ke email Anda setiap pagi.
          </p>
        </div>

        <div style={{ maxWidth: 640 }}>
          <NewsletterInlineBox open />
        </div>

        <div
          style={{
            marginTop: 28,
            paddingTop: 20,
            borderTop: "1px solid var(--seam)",
            fontSize: 13,
            color: "var(--text-secondary)",
          }}
        >
          <strong style={{ display: "block", marginBottom: 4, color: "var(--text-primary)" }}>
            Umpan RSS Resmi
          </strong>
          Ikuti seluruh berita melalui{" "}
          <a href="/rss.xml" style={{ color: "var(--accent-text)", textDecoration: "underline", textUnderlineOffset: 3 }}>
            /rss.xml
          </a>{" "}
          atau per rubrik di <code>/rubrik/[nama-rubrik]/rss.xml</code>.
        </div>
      </div>
    </PortalChrome>
  );
}
