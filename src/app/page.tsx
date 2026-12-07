import { redirect } from "next/navigation";
import Link from "next/link";
import { PortalView } from "@/components/PortalView";
import { getCurrentSession } from "@/lib/auth";
import { slugify } from "@/lib/format";
import {
  buildBriefingFromArticles,
  getPublishedArticlesServer,
} from "@/lib/public-data";
import {
  getActiveAdSlotsServer,
  getCategoriesServer,
  getHomeSpecialSeriesServer,
  getNavigationServer,
  getPublishedHomepageLayoutServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function HomePage(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const kategori = typeof sp.kategori === "string" ? sp.kategori.trim() : "";

  if (q) {
    redirect(`/cari?q=${encodeURIComponent(q)}`);
  }
  if (kategori && kategori !== "Semua") {
    redirect(`/rubrik/${encodeURIComponent(slugify(kategori))}`);
  }

  const [
    articles,
    session,
    settings,
    categories,
    navItems,
    layout,
    trendingTags,
    specialSeries,
    ads,
  ] = await Promise.all([
    getPublishedArticlesServer(36),
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getPublishedHomepageLayoutServer(),
    getTrendingTagsServer(),
    getHomeSpecialSeriesServer(),
    getActiveAdSlotsServer(),
  ]);

  if (settings.features.maintenanceMode && !session) {
    return (
      <main
        style={{
          minHeight: "100dvh",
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
          <Link href="/redaksi/masuk" className="btn-raised">
            Masuk Tim Redaksi
          </Link>
        </div>
      </main>
    );
  }

  const briefing = buildBriefingFromArticles(articles, 4);

  return (
    <PortalView
      articles={articles}
      briefing={briefing}
      settings={settings}
      categories={categories}
      navItems={navItems}
      layout={layout}
      trendingTags={trendingTags}
      specialSeries={specialSeries}
      ads={ads}
      isAuthenticated={Boolean(session)}
    />
  );
}
