import type { Metadata } from "next";
import { SmartLink as Link } from "@/components/SmartLink";
import { PortalView } from "@/components/PortalView";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import {
  buildBriefingFromArticles,
  getPublishedArticlesServer,
  getPublishedExpertColumnsServer,
} from "@/lib/public-data";
import {
  getActiveAdSlotsServer,
  getHomeSpecialSeriesServer,
  getPublishedHomepageLayoutServer,
  getSiteSettingsServer,
} from "@/lib/site-config";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  const siteName = settings.brand.siteName || "BRH Indonesia";
  const homeTitle =
    settings.seo.defaultTitle || `${siteName} — Portal Berita Independen & Terverifikasi`;
  const meta = buildPortalPageMetadata({
    settings,
    title: homeTitle,
    ogTitle: homeTitle,
    description: settings.seo.defaultDescription,
    pathname: "/",
  });
  return {
    ...meta,
    title: { absolute: homeTitle },
  };
}

export default async function HomePage() {
  const [articles, expertColumns, settings, layout, specialSeries, ads] = await Promise.all([
    getPublishedArticlesServer(36),
    getPublishedExpertColumnsServer(8),
    getSiteSettingsServer(),
    getPublishedHomepageLayoutServer(),
    getHomeSpecialSeriesServer(),
    getActiveAdSlotsServer(),
  ]);

  if (settings.features.maintenanceMode) {
    return (
      <div
        style={{
          minHeight: "calc(100dvh - var(--portal-header-h) - 180px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--surface-backdrop)",
          padding: 24,
        }}
      >
        <div
          style={{
            maxWidth: 480,
            background: "var(--surface-stage)",
            border: "1px solid var(--seam-strong)",
            borderRadius: 10,
            padding: 32,
            textAlign: "center",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 18, color: "var(--accent-primary)", marginBottom: 8 }}>
            {settings.brand.siteName}
          </div>
          <h1 style={{ margin: "0 0 10px", fontSize: 22 }}>Sedang Dalam Pemeliharaan</h1>
          <p style={{ margin: "0 0 20px", color: "var(--text-secondary)", lineHeight: "22px" }}>
            {settings.features.maintenanceMessage}
          </p>
          <Link href="/redaksi/masuk" prefetchStrategy="none" className="btn-raised">
            Masuk Tim Redaksi
          </Link>
        </div>
      </div>
    );
  }

  const briefing = buildBriefingFromArticles(articles, 4);

  return (
    <PortalView
      articles={articles}
      expertColumns={expertColumns}
      briefing={briefing}
      settings={settings}
      layout={layout}
      specialSeries={specialSeries}
      ads={ads}
    />
  );
}
