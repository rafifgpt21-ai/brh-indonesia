import type { Metadata } from "next";
import { SmartLink as Link } from "@/components/SmartLink";
import { notFound } from "next/navigation";
import { PaginationNav } from "@/components/ArticleListCard";
import { formatLongDateTimeWib, getInitials } from "@/lib/format";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getExpertBySlugServer, getPaginatedArticlesServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "@/lib/site-url";

export const revalidate = 60;

export async function generateMetadata(props: PageProps<"/kolom/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [expert, settings] = await Promise.all([
    getExpertBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!expert) return { title: "Pakar Tidak Ditemukan" };
  const title = `${expert.name} — Kolom Pakar`;
  const description =
    expert.bio ||
    `Kumpulan tulisan dan analisis ${expert.name}${expert.title ? ` (${expert.title})` : ""} di Kolom Pakar ${settings.brand.siteName}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/kolom/${expert.slug}`,
    type: "profile",
    imagePath: `/og/section/kolom/${encodeURIComponent(expert.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([expert.name, expert.title, expert.avatarUrl]),
  });
}

export default async function ExpertProfilePage(props: PageProps<"/kolom/[slug]">) {
  const { slug } = await props.params;
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;

  const [settings, expert, pageData] = await Promise.all([
    getSiteSettingsServer(),
    getExpertBySlugServer(slug),
    getPaginatedArticlesServer({ expertSlug: slug, page, pageSize: 12 }),
  ]);

  if (!expert) notFound();

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: expert.name,
    url: `${baseUrl}/kolom/${expert.slug}`,
    ...(expert.title ? { jobTitle: expert.title } : {}),
    ...(expert.organization
      ? { worksFor: { "@type": "Organization", name: expert.organization } }
      : {}),
    ...(expert.bio ? { description: expert.bio } : {}),
    ...(expert.avatarUrl
      ? {
          image: toAbsoluteSiteUrl(expert.avatarUrl, baseUrl),
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />

      <div className="page-wrap portal-page-wrap">
        <div className="meta-line" style={{ marginBottom: 14 }}>
          <Link href="/kolom" style={{ color: "var(--accent-text)", fontWeight: 600 }}>
            ← Semua Kolom Pakar
          </Link>
        </div>

        <header
          className="portal-page-header"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 20,
            alignItems: "center",
          }}
        >
          <span className="kolom-avatar kolom-avatar-profile" aria-hidden="true">
            {expert.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={expert.avatarUrl} alt={expert.name} />
            ) : (
              <span>{getInitials(expert.name)}</span>
            )}
          </span>

          <div style={{ flex: 1, minWidth: 220 }}>
            <span className="desk-tag">Kolom Pakar</span>
            <h1 className="headline-lead" style={{ margin: "4px 0 6px", fontSize: "clamp(24px, 3vw, 34px)" }}>
              {expert.name}
            </h1>
            <div className="meta-line">
              {expert.title && <span>{expert.title}</span>}
              {expert.title && expert.organization && <span className="meta-dot">·</span>}
              {expert.organization && <span>{expert.organization}</span>}
              {(expert.title || expert.organization) && expert.expertise && (
                <span className="meta-dot">·</span>
              )}
              {expert.expertise && <span>{expert.expertise}</span>}
              {(expert.title || expert.organization || expert.expertise) && (
                <span className="meta-dot">·</span>
              )}
              <span className="tabular">{expert.articleCount} tulisan terbit</span>
            </div>
            {expert.bio && (
              <p
                style={{
                  margin: "12px 0 0",
                  maxWidth: 720,
                  color: "var(--text-secondary)",
                  fontSize: 14.5,
                  lineHeight: "23px",
                }}
              >
                {expert.bio}
              </p>
            )}
          </div>
        </header>

        {pageData.articles.length === 0 ? (
          <div className="portal-soft-card" style={{ paddingBlock: 48, textAlign: "center", color: "var(--text-muted)" }}>
            Belum ada tulisan yang diterbitkan oleh {expert.name}.
          </div>
        ) : (
          <div className="kolom-feed-list">
            {pageData.articles.map((article) => (
              <article key={article.id} className="kolom-feed-row kolom-feed-row-compact">
                <div className="kolom-feed-body">
                  <div className="meta-line">
                    <span className="desk-tag">{article.category}</span>
                    <span className="meta-dot" aria-hidden="true">·</span>
                    <time
                      dateTime={article.publishedAt ?? article.updatedAt}
                      className="tabular"
                    >
                      {formatLongDateTimeWib(article.publishedAt ?? article.updatedAt)}
                    </time>
                  </div>
                  <Link href={`/berita/${article.slug}`} className="editorial-link story-link">
                    <h2 className="headline-row" style={{ marginTop: 4 }}>
                      {article.title}
                    </h2>
                    <p className="card-summary card-summary-clamp" style={{ marginTop: 6 }}>
                      {article.summary}
                    </p>
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        <PaginationNav
          page={pageData.page}
          totalPages={pageData.totalPages}
          buildHref={(p) => `/kolom/${expert.slug}?page=${p}`}
        />
      </div>
    </>
  );
}
