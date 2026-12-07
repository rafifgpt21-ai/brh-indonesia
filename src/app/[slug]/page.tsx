import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { sanitizeRichHtml } from "@/lib/article-blocks";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { formatShortDateWib } from "@/lib/format";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getStaticPageBySlugServer,
  getTrendingTagsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const page = await getStaticPageBySlugServer(slug);
  if (!page) return { title: "Halaman Tidak Ditemukan" };
  return {
    title: page.seoTitle || page.title,
    description: page.seoDescription || page.summary,
  };
}

export default async function DynamicStaticPage(props: PageProps<"/[slug]">) {
  const { slug } = await props.params;
  const [session, settings, categories, navItems, trendingTags, page] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getStaticPageBySlugServer(slug),
  ]);

  if (!page) {
    const redir = await lookupUrlRedirectServer(`/${slug}`);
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
      <main className="page-wrap article-canvas">
        <div className="article-layout">
          <article className="article-measure">
            <div className="meta-line">
              <span className="tabular">Diperbarui {formatShortDateWib(page.updatedAt)}</span>
            </div>
            <h1 className="article-title">{page.title}</h1>
            {page.summary && <p className="article-lead">{page.summary}</p>}
            <div
              className="article-prose article-rich-text"
              style={{ marginTop: 24 }}
              dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(page.contentHtml) }}
            />
          </article>
        </div>
      </main>
    </PortalChrome>
  );
}
