import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { getCategoryBySlugServer, getPaginatedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/rubrik/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const { category } = await getCategoryBySlugServer(slug);
  if (!category) return { title: "Rubrik Tidak Ditemukan" };
  return {
    title: category.seoTitle || `Rubrik ${category.name}`,
    description: category.seoDescription || category.description || `Berita terbaru rubrik ${category.name}.`,
    alternates: { types: { "application/rss+xml": `/rubrik/${category.slug}/rss.xml` } },
  };
}

export default async function RubricPage(props: PageProps<"/rubrik/[slug]">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;

  const [session, settings, categories, navItems, trendingTags, catData, pageData] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getCategoryBySlugServer(slug),
    getPaginatedArticlesServer({ categorySlug: slug, page, pageSize: 12 }),
  ]);

  if (!catData.category) {
    const redir = await lookupUrlRedirectServer(`/rubrik/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
    notFound();
  }

  const { category, children, parent } = catData;

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      activeCategorySlug={parent ? parent.slug : category.slug}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <div
          className="portal-page-header"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 14,
          }}
        >
          <div>
            {parent && (
              <div className="meta-line" style={{ marginBottom: 6 }}>
                <Link href={`/rubrik/${parent.slug}`} style={{ color: "var(--accent-text)" }}>
                  ← {parent.name}
                </Link>
              </div>
            )}
            <h1 className="headline-lead" style={{ margin: "0 0 6px", fontSize: "clamp(26px, 3vw, 36px)" }}>
              {category.name}
            </h1>
            {category.description && (
              <p className="card-summary" style={{ margin: 0, maxWidth: 680 }}>
                {category.description}
              </p>
            )}
            {category.leadEditorName && (
              <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                Penanggung Jawab Rubrik: <strong>{category.leadEditorName}</strong>
              </p>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Link href={`/rubrik/${category.slug}/rss.xml`} className="btn-ghost btn-compact">
              RSS Rubrik
            </Link>
            <span className="meta-line tabular">{pageData.total} berita</span>
          </div>
        </div>

        {children.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)", alignSelf: "center" }}>Sub-rubrik:</span>
            {children.map((sub) => (
              <Link key={sub.id} href={`/rubrik/${sub.slug}`} className="trending-pill">
                {sub.name}
              </Link>
            ))}
          </div>
        )}

        <ArticleFeedGrid articles={pageData.articles} layoutMode={category.layoutMode} />
        <PaginationNav
          page={pageData.page}
          totalPages={pageData.totalPages}
          buildHref={(p) => `/rubrik/${category.slug}?page=${p}`}
        />
      </div>
    </PortalChrome>
  );
}
