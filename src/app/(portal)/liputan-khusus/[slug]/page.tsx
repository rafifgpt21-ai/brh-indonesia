import type { Metadata } from "next";
import { SmartLink as Link } from "@/components/SmartLink";
import { notFound } from "next/navigation";
import { NewsImage } from "@/components/NewsImage";
import { formatShortDateWib } from "@/lib/format";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getSpecialSeriesBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/liputan-khusus/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [series, settings] = await Promise.all([
    getSpecialSeriesBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!series) return { title: "Liputan Khusus Tidak Ditemukan" };
  const title = `Liputan Khusus: ${series.title}`;
  return buildPortalPageMetadata({
    settings,
    title,
    description: series.summary,
    pathname: `/liputan-khusus/${series.slug}`,
    imagePath: `/og/section/liputan-khusus/${encodeURIComponent(series.slug)}`,
    imageAlt: series.title,
    imageVersion: buildOgVersionTag([series.title, series.summary, series.coverImage]),
  });
}

export default async function SpecialSeriesPage(props: PageProps<"/liputan-khusus/[slug]">) {
  const { slug } = await props.params;
  const series = await getSpecialSeriesBySlugServer(slug);

  if (!series) notFound();

  return (
    <div className="page-wrap portal-page-wrap">
      <section className="portal-page-header">
        <span className="desk-tag" style={{ color: series.accentColor }}>
          Liputan Khusus · {series.articles?.length ?? 0} Bagian
        </span>
        <h1 className="headline-lead" style={{ margin: "8px 0 10px", maxWidth: 880 }}>
          {series.title}
        </h1>
        <p className="lead-deck" style={{ margin: 0, maxWidth: 760 }}>
          {series.summary}
        </p>
      </section>

      {series.coverImage && (
        <div className="media-frame media-frame-wide" style={{ marginBottom: 28, maxHeight: 460 }}>
          <NewsImage src={series.coverImage} alt={series.title} priority sizes="100vw" />
        </div>
      )}

      {(!series.articles || series.articles.length === 0) ? (
        <p style={{ color: "var(--text-muted)", paddingBlock: 32 }}>
          Belum ada artikel yang terbit dalam seri liputan ini.
        </p>
      ) : (
        <ol className="portal-list-stack" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {series.articles.map((item, idx) =>
            item.article ? (
              <li key={item.id}>
                <Link href={`/berita/${item.article.slug}`} className="editorial-link story-link index-row">
                  <div className="index-copy">
                    <div className="meta-line">
                      <span className="desk-tag">
                        {item.chapterLabel || `Bagian ${idx + 1}`}
                      </span>
                      <span className="meta-dot">·</span>
                      <span>{item.article.category}</span>
                      <span className="meta-dot">·</span>
                      <span className="tabular">{formatShortDateWib(item.article.publishedAt)}</span>
                    </div>
                    <h2 className="headline-row">{item.article.title}</h2>
                    <p className="card-summary">{item.article.summary}</p>
                  </div>
                  <div className="index-thumb">
                    <NewsImage src={item.article.coverImage} alt={item.article.title} sizes="156px" />
                  </div>
                </Link>
              </li>
            ) : null,
          )}
        </ol>
      )}
    </div>
  );
}
