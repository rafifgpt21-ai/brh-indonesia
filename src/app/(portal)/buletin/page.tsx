import type { Metadata } from "next";
import { NewsletterInlineBox } from "@/components/ReaderWidgets";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Buletin Harian & Notifikasi",
    description:
      "Berlangganan buletin Ringkasan Pagi BRH Indonesia langsung ke kotak masuk Anda.",
    pathname: "/buletin",
  });
}

export default function BuletinPage() {
  return (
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
  );
}
