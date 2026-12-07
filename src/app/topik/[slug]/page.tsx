import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { getPaginatedArticlesServer, getTagBySlugServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/topik/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const tag = await getTagBySlugServer(slug);
  if (!tag) return { title: "Topik Tidak Ditemukan" };
  return {
    title: `Topik #${tag.name}`,
    description: tag.description || `Kumpulan liputan terbaru terkait topik ${tag.name}.`,
  };
}

export default async function TopicDossierPage(props: PageProps<"/topik/[slug]">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;

  const [session, settings, categories, navItems, trendingTags, tag, pageData] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getTagBySlugServer(slug),
    getPaginatedArticlesServer({ tagSlug: slug, page, pageSize: 12 }),
  ]);

  if (!tag) {
    const redir = await lookupUrlRedirectServer(`/topik/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
    notFound();
  }

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <div className="portal-page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h1 className="headline-lead" style={{ margin: "0 0 6px", fontSize: "clamp(26px, 3vw, 36px)" }}>
              #{tag.name}
            </h1>
            {tag.description && (
              <p className="card-summary" style={{ margin: 0, maxWidth: 680 }}>
                {tag.description}
              </p>
            )}
          </div>
          <div className="meta-line tabular">
            {pageData.total} berita
          </div>
        </div>

        <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
        <PaginationNav
          page={pageData.page}
          totalPages={pageData.totalPages}
          buildHref={(p) => `/topik/${tag.slug}?page=${p}`}
        />
      </div>
    </PortalChrome>
  );
}
