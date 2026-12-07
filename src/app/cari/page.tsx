import type { Metadata } from "next";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cari Berita",
  description: "Pencarian cepat seluruh arsip berita BRH Indonesia.",
};

export default async function SearchPage(props: PageProps<"/cari">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const categorySlug = typeof sp.rubrik === "string" ? sp.rubrik : "";
  const page = Number(sp.page ?? "1") || 1;

  const [session, settings, categories, navItems, trendingTags, pageData] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getPaginatedArticlesServer({
      q: q || undefined,
      categorySlug: categorySlug || undefined,
      page,
      pageSize: 12,
    }),
  ]);

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categorySlug) params.set("rubrik", categorySlug);
    params.set("page", String(p));
    return `/cari?${params.toString()}`;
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
        <div className="portal-page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <h1 className="headline-lead" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
            Pencarian Berita
          </h1>
          <span className="meta-line tabular">
            <strong>{pageData.total}</strong> hasil{q ? ` untuk "${q}"` : ""}
          </span>
        </div>

        <form
          method="get"
          action="/cari"
          className="portal-filter-bar"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            className="well-input"
            style={{ flex: "1 1 260px" }}
            placeholder="Ketik judul, topik, tokoh, kota, atau penulis..."
            aria-label="Kata kunci pencarian"
          />
          <select name="rubrik" defaultValue={categorySlug} className="well-select" style={{ width: "auto", minWidth: 170 }}>
            <option value="">Semua Rubrik</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary">
            Cari
          </button>
        </form>

        <ArticleFeedGrid articles={pageData.articles} layoutMode="LIST" />
        <PaginationNav page={pageData.page} totalPages={pageData.totalPages} buildHref={buildHref} />
      </div>
    </PortalChrome>
  );
}
