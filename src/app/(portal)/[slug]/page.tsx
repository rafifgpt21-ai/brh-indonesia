import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { SmartLink as Link } from "@/components/SmartLink";
import { StaticPageEditLink } from "@/components/StaticPageEditLink";
import { sanitizeRichHtml } from "@/lib/article-blocks";
import { formatShortDateWib } from "@/lib/format";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import {
  getSiteSettingsServer,
  getStaticPageBySlugServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const revalidate = 86400;
export const dynamicParams = true;

const ABOUT_PAGE_ALIASES = new Set(["about", "about-us", "tentang-kami"]);

// Fast zero-DB rejection for common vulnerability/bot probes hitting root /[slug]
const BOT_PROBE_RE =
  /^(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|adminer|cgi-bin|vendor|\.env|\.git|\.well-known|ads\.txt|app-ads\.txt)/i;
const NON_PAGE_EXT_RE = /\.(php|asp|aspx|jsp|cgi|env|sql|bak|zip|tar|gz|rar|ini|log|yml|yaml|sh|txt|ico|map|json|xml|js|css|png|jpe?g|gif|webp|svg|woff2?)$/i;

function isBotOrAssetProbe(slug: string): boolean {
  const lower = slug.toLowerCase();
  return BOT_PROBE_RE.test(lower) || NON_PAGE_EXT_RE.test(lower);
}

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  if (isBotOrAssetProbe(slug)) return { title: "Halaman Tidak Ditemukan" };
  const resolvedSlug = ABOUT_PAGE_ALIASES.has(slug.toLowerCase()) ? "tentang" : slug;
  const [page, settings] = await Promise.all([
    getStaticPageBySlugServer(resolvedSlug),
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
  if (isBotOrAssetProbe(slug)) notFound();
  const page = await getStaticPageBySlugServer(slug);

  if (!page) {
    const redir = await lookupUrlRedirectServer(`/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
    if (ABOUT_PAGE_ALIASES.has(slug.toLowerCase())) {
      permanentRedirect("/tentang");
    }
    notFound();
  }

  return (
    <div className="page-wrap article-canvas">
      <div className="article-layout">
        <article className="article-measure">
          <div className="static-page-meta-row">
            <div className="meta-line">
              <span className="tabular">Diperbarui {formatShortDateWib(page.updatedAt)}</span>
            </div>
            <StaticPageEditLink slug={page.slug} />
          </div>
          <h1 className="article-title">{page.title}</h1>
          {page.summary && <p className="article-lead static-page-lead">{page.summary}</p>}
          <div
            className="article-prose article-rich-text static-page-prose"
            dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(page.contentHtml) }}
          />
          {page.slug === "tentang" && (
            <nav className="static-page-footer-links" aria-label="Tautan kelembagaan">
              <Link href="/redaksi-kami" className="btn-raised btn-compact">
                Susunan Redaksi
              </Link>
              <Link href="/kirim-laporan" className="btn-raised btn-compact">
                Kemitraan &amp; Kontak
              </Link>
              <Link href="/pedoman-media-siber" className="btn-ghost btn-compact">
                Pedoman Media Siber
              </Link>
            </nav>
          )}
        </article>
      </div>
    </div>
  );
}
