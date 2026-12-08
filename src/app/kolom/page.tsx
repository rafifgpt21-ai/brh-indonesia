import type { Metadata } from "next";
import Link from "next/link";
import { PaginationNav } from "@/components/ArticleListCard";
import { PortalChrome } from "@/components/PortalChrome";
import { formatLongDateTimeWib, getInitials } from "@/lib/format";
import { getActiveExpertsServer, getPaginatedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Kolom Pakar",
  description: "Analisis, opini, dan pandangan mendalam dari para pakar, akademisi, dan praktisi di BRH Indonesia.",
};

export default async function KolomPakarIndexPage(props: PageProps<"/kolom">) {
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;

  const [settings, categories, navItems, trendingTags, experts, pageData] = await Promise.all([
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getActiveExpertsServer(),
    getPaginatedArticlesServer({ onlyExpertColumns: true, page, pageSize: 12 }),
  ]);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
    >
      <div className="page-wrap portal-page-wrap">
        <header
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
            <h1 className="kolom-page-title">
              <span>Kolom Pakar</span>
              <span className="kolom-rail-accent" aria-hidden="true" />
            </h1>
            <p className="card-summary" style={{ margin: "10px 0 0", maxWidth: 660 }}>
              Analisis, opini, dan gagasan mendalam dari para pakar, akademisi, serta praktisi lintas bidang.
            </p>
          </div>
          <span className="meta-line tabular">{pageData.total} tulisan</span>
        </header>

        {experts.length > 0 && (
          <section className="kolom-roster-section" aria-label="Daftar pakar">
            <h2 className="section-heading" style={{ marginBottom: 14 }}>
              Daftar Pakar ({experts.length})
            </h2>
            <div className="kolom-roster-strip">
              {experts.map((exp) => (
                <Link key={exp.id} href={`/kolom/${exp.slug}`} className="kolom-roster-item">
                  <span className="kolom-avatar kolom-avatar-roster" aria-hidden="true">
                    {exp.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={exp.avatarUrl} alt={exp.name} loading="lazy" />
                    ) : (
                      <span>{getInitials(exp.name)}</span>
                    )}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="kolom-expert-name">{exp.name}</div>
                    {(exp.title || exp.organization) && (
                      <div className="kolom-roster-sub">
                        {[exp.title, exp.organization].filter(Boolean).join(" · ")}
                      </div>
                    )}
                    <div className="kolom-article-date tabular">{exp.articleCount} tulisan</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {pageData.articles.length === 0 ? (
          <div className="portal-soft-card" style={{ paddingBlock: 56, textAlign: "center", color: "var(--text-muted)" }}>
            Belum ada artikel Kolom Pakar yang diterbitkan.
          </div>
        ) : (
          <div className="kolom-feed-list">
            {pageData.articles.map((article) => (
              <article key={article.id} className="kolom-feed-row">
                <Link
                  href={article.expert ? `/kolom/${article.expert.slug}` : `/berita/${article.slug}`}
                  className="kolom-avatar kolom-avatar-feed"
                  aria-label={article.expert?.name ?? article.title}
                >
                  {article.expert?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={article.expert.avatarUrl} alt={article.expert.name} loading="lazy" />
                  ) : (
                    <span>{getInitials(article.expert?.name ?? "PK")}</span>
                  )}
                </Link>

                <div className="kolom-feed-body">
                  <div className="meta-line" style={{ gap: 6 }}>
                    {article.expert && (
                      <Link href={`/kolom/${article.expert.slug}`} className="kolom-expert-name">
                        {article.expert.name}
                      </Link>
                    )}
                    {article.expert?.title && (
                      <>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span>{article.expert.title}</span>
                      </>
                    )}
                  </div>

                  <Link href={`/berita/${article.slug}`} className="editorial-link story-link">
                    <h2 className="headline-row" style={{ marginTop: 4 }}>
                      {article.title}
                    </h2>
                    <p className="card-summary card-summary-clamp" style={{ marginTop: 6 }}>
                      {article.summary}
                    </p>
                  </Link>

                  <time
                    dateTime={article.publishedAt ?? article.updatedAt}
                    className="kolom-article-date tabular"
                    style={{ marginTop: 8, display: "block" }}
                  >
                    {formatLongDateTimeWib(article.publishedAt ?? article.updatedAt)}
                  </time>
                </div>
              </article>
            ))}
          </div>
        )}

        <PaginationNav
          page={pageData.page}
          totalPages={pageData.totalPages}
          buildHref={(p) => `/kolom?page=${p}`}
        />
      </div>
    </PortalChrome>
  );
}
