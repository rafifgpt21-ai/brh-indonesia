import type { Metadata } from "next";
import Link from "next/link";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { FORMAT_LABELS } from "@/lib/news-types";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Indeks Berita",
  description: "Arsip kronologis seluruh berita BRH Indonesia berdasarkan tanggal, rubrik, dan format.",
};

export default async function IndeksPage(props: PageProps<"/indeks">) {
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;
  const categorySlug = typeof sp.rubrik === "string" ? sp.rubrik : "";
  const format = typeof sp.format === "string" ? sp.format : "";
  const dateFrom = typeof sp.dari === "string" ? sp.dari : "";
  const dateTo = typeof sp.sampai === "string" ? sp.sampai : "";

  const [session, settings, categories, navItems, trendingTags, pageData] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getPaginatedArticlesServer({
      page,
      pageSize: 14,
      categorySlug: categorySlug || undefined,
      format: format || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }),
  ]);

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (categorySlug) params.set("rubrik", categorySlug);
    if (format) params.set("format", format);
    if (dateFrom) params.set("dari", dateFrom);
    if (dateTo) params.set("sampai", dateTo);
    params.set("page", String(p));
    return `/indeks?${params.toString()}`;
  };

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <div
          className="portal-page-header"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
        >
          <h1 className="headline-lead" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
            Indeks Berita
          </h1>
          <span className="meta-line tabular">{pageData.total} berita</span>
        </div>

        <form
          method="get"
          action="/indeks"
          className="portal-filter-bar"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 10,
          }}
        >
          <select name="rubrik" defaultValue={categorySlug} className="well-select" aria-label="Pilih rubrik">
            <option value="">Semua Rubrik</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>

          <select name="format" defaultValue={format} className="well-select" aria-label="Pilih jenis">
            <option value="">Semua Jenis</option>
            {Object.entries(FORMAT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>

          <input type="date" name="dari" defaultValue={dateFrom} className="well-input" aria-label="Dari tanggal" />
          <input type="date" name="sampai" defaultValue={dateTo} className="well-input" aria-label="Sampai tanggal" />

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn-primary" style={{ flex: 1 }}>
              Terapkan
            </button>
            {(categorySlug || format || dateFrom || dateTo) && (
              <Link href="/indeks" className="btn-ghost">
                Reset
              </Link>
            )}
          </div>
        </form>

        <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
        <PaginationNav page={pageData.page} totalPages={pageData.totalPages} buildHref={buildHref} />
      </div>
    </PortalChrome>
  );
}
