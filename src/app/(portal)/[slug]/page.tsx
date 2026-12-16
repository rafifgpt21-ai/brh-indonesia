import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { sanitizeRichHtml } from "@/lib/article-blocks";
import { formatShortDateWib } from "@/lib/format";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import {
  getSiteSettingsServer,
  getStaticPageBySlugServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [page, settings] = await Promise.all([
    getStaticPageBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!page) return { title: "Halaman Tidak Ditemukan" };
  const title = page.seoTitle || page.title;
  const description = page.seoDescription || page.summary || settings.seo.defaultDescription;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/${page.slug}`,
    imagePath: `/og/section/halaman/${encodeURIComponent(page.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([page.updatedAt, title]),
  });
}

export default async function DynamicStaticPage(props: PageProps<"/[slug]">) {
  const { slug } = await props.params;
  const page = await getStaticPageBySlugServer(slug);

  if (!page) {
    const redir = await lookupUrlRedirectServer(`/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
    notFound();
  }

  return (
    <div className="page-wrap article-canvas">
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
    </div>
  );
}
