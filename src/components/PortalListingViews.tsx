import { SmartLink as Link } from "@/components/SmartLink";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { formatLongDateTimeWib, getInitials, slugify } from "@/lib/format";
import { resolvePublicMediaUrl } from "@/lib/media-url";
import {
  getActiveExpertsServer,
  getAuthorByUsernameServer,
  getCategoryBySlugServer,
  getExpertBySlugServer,
  getPaginatedArticlesServer,
  getTagBySlugServer,
} from "@/lib/public-data";
import { getSiteSettingsServer, lookupUrlRedirectServer } from "@/lib/site-config";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "@/lib/site-url";

export function parseStaticPageParam(rawPage: string): number | null {
  if (!/^\d+$/.test(rawPage)) return null;
  const parsed = Number.parseInt(rawPage, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 200) return null;
  return parsed;
}

export async function RubricListingView({
  slug,
  page,
}: {
  slug: string;
  page: number;
}) {
  // Normalize legacy uppercase/spaced category query redirects (e.g. /?kategori=Kota%20%26%20Daerah)
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {}
  const normalizedSlug = slugify(decoded);
  if (normalizedSlug && normalizedSlug !== slug) {
    permanentRedirect(page > 1 ? `/rubrik/${normalizedSlug}/hal/${page}` : `/rubrik/${normalizedSlug}`);
  }

  const [catData, pageData] = await Promise.all([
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
          <Link href={`/rubrik/${category.slug}/rss.xml`} prefetchStrategy="none" className="btn-ghost btn-compact">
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
        buildHref={(p) => (p <= 1 ? `/rubrik/${category.slug}` : `/rubrik/${category.slug}/hal/${p}`)}
      />
    </div>
  );
}

export async function KolomIndexListingView({ page }: { page: number }) {
  const [experts, pageData] = await Promise.all([
    getActiveExpertsServer(),
    getPaginatedArticlesServer({ onlyExpertColumns: true, page, pageSize: 12 }),
  ]);

  return (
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
                    <img
                      src={resolvePublicMediaUrl(exp.avatarUrl)}
                      alt={exp.name}
                      loading="lazy"
                      decoding="async"
                    />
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
                  <img
                    src={resolvePublicMediaUrl(article.expert.avatarUrl)}
                    alt={article.expert.name}
                    loading="lazy"
                    decoding="async"
                  />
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
        buildHref={(p) => (p <= 1 ? "/kolom" : `/kolom/hal/${p}`)}
      />
    </div>
  );
}

export async function ExpertProfileListingView({
  slug,
  page,
}: {
  slug: string;
  page: number;
}) {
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
              <img
                src={resolvePublicMediaUrl(expert.avatarUrl)}
                alt={expert.name}
                decoding="async"
              />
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
          buildHref={(p) => (p <= 1 ? `/kolom/${expert.slug}` : `/kolom/${expert.slug}/hal/${p}`)}
        />
      </div>
    </>
  );
}

export async function TopicDossierListingView({
  slug,
  page,
}: {
  slug: string;
  page: number;
}) {
  const [tag, pageData] = await Promise.all([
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
        buildHref={(p) => (p <= 1 ? `/topik/${tag.slug}` : `/topik/${tag.slug}/hal/${p}`)}
      />
    </div>
  );
}

export async function AuthorProfileListingView({
  username,
  page,
}: {
  username: string;
  page: number;
}) {
  const [author, pageData] = await Promise.all([
    getAuthorByUsernameServer(username),
    getPaginatedArticlesServer({ authorUsername: username, page, pageSize: 12 }),
  ]);

  if (!author) notFound();

  return (
    <div className="page-wrap portal-page-wrap">
      <header
        className="portal-page-header"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 18,
          alignItems: "center",
        }}
      >
        {author.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolvePublicMediaUrl(author.avatarUrl)}
            alt={author.name}
            decoding="async"
            style={{ width: 68, height: 68, borderRadius: "50%", objectFit: "cover", border: "1px solid var(--seam-strong)" }}
          />
        ) : (
          <span className="avatar-badge" style={{ width: 68, height: 68, fontSize: 22 }}>
            {getInitials(author.name)}
          </span>
        )}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0, fontSize: 26 }}>{author.name}</h1>
            {author.ukwLevel && (
              <span className="sponsor-disclosure">
                Sertifikat UKW {author.ukwLevel}
                {author.ukwNumber ? ` · No. ${author.ukwNumber}` : ""}
              </span>
            )}
          </div>
          <div className="meta-line" style={{ marginTop: 4 }}>
            <span>{author.jobTitle}</span>
            <span className="meta-dot">·</span>
            <span>Desk {author.desk}</span>
            <span className="meta-dot">·</span>
            <span className="tabular">{author.articleCount} berita terbit</span>
          </div>
          {author.bio && (
            <p style={{ margin: "10px 0 0", maxWidth: 680, color: "var(--text-secondary)", fontSize: 14, lineHeight: "22px" }}>
              {author.bio}
            </p>
          )}
        </div>
      </header>

      <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
      <PaginationNav
        page={pageData.page}
        totalPages={pageData.totalPages}
        buildHref={(p) => (p <= 1 ? `/penulis/${author.username}` : `/penulis/${author.username}/hal/${p}`)}
      />
    </div>
  );
}
