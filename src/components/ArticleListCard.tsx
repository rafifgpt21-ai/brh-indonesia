import { SmartLink as Link } from "./SmartLink";
import type { Article } from "@/lib/news-types";
import { formatShortDateWib, formatTimeWib, getInitials } from "@/lib/format";
import { resolvePublicMediaUrl } from "@/lib/media-url";
import { NewsImage } from "./NewsImage";

export function ArticleFeedGrid({
  articles,
  layoutMode = "BROADSHEET",
}: {
  articles: Article[];
  layoutMode?: "BROADSHEET" | "LIST" | "GALLERY";
}) {
  if (articles.length === 0) {
    return (
      <div className="portal-soft-card" style={{ paddingBlock: 48, textAlign: "center", color: "var(--text-muted)", marginTop: 16 }}>
        Belum ada berita yang tersedia di bagian ini.
      </div>
    );
  }

  if (layoutMode === "GALLERY") {
    return (
      <div className="related-grid-3" style={{ marginTop: 18 }}>
        {articles.map((article) => (
          <article key={article.id} className="related-cell">
            <Link
              href={article.isLiveBlog ? `/live/${article.slug}` : `/berita/${article.slug}`}
              className="editorial-link story-link feature-item"
            >
              <div className="media-frame">
                <span className="glass-media-badge">
                  {article.expert ? "Kolom Pakar" : article.category}
                </span>
                <NewsImage
                  src={article.coverImage || article.expert?.avatarUrl || ""}
                  alt={article.coverCaption || article.title}
                  sizes="(max-width:768px) 100vw, 31vw"
                />
              </div>
              <div className="meta-line">
                <span>{article.location}</span>
                <span className="meta-dot">·</span>
                <span className="tabular">{formatTimeWib(article.publishedAt)} WIB</span>
              </div>
              <h2 className="headline-card" style={{ fontSize: 19 }}>{article.title}</h2>
              <p className="card-summary card-summary-clamp">{article.summary}</p>
            </Link>
          </article>
        ))}
      </div>
    );
  }

  return (
    <div className={layoutMode === "LIST" ? "portal-list-stack" : "index-grid-2"} style={{ marginTop: 16 }}>
      {articles.map((article) => (
        <article key={article.id}>
          <Link
            href={article.isLiveBlog ? `/live/${article.slug}` : `/berita/${article.slug}`}
            className="editorial-link story-link index-row"
          >
            <div className="index-copy">
              <div className="meta-line">
                <span className="desk-tag">
                  {article.expert ? `Kolom · ${article.expert.name}` : article.category}
                </span>
                <span className="meta-dot">·</span>
                <span>{article.location}</span>
                <span className="meta-dot">·</span>
                <span className="tabular">{formatShortDateWib(article.publishedAt)}</span>
              </div>
              <h2 className="headline-row">{article.title}</h2>
              <p className="card-summary card-summary-clamp">{article.summary}</p>
            </div>
            {article.expert && !article.coverImage ? (
              <div className="index-thumb index-thumb-expert">
                <span className="kolom-avatar kolom-avatar-index" aria-hidden="true">
                  {article.expert.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolvePublicMediaUrl(article.expert.avatarUrl)}
                      alt={article.expert.name}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <span>{getInitials(article.expert.name)}</span>
                  )}
                </span>
              </div>
            ) : (
              <div className="index-thumb">
                <NewsImage src={article.coverImage} alt={article.coverCaption || article.title} sizes="156px" />
              </div>
            )}
          </Link>
        </article>
      ))}
    </div>
  );
}

export function PaginationNav({
  page,
  totalPages,
  buildHref,
  noInstantSkeleton = false,
}: {
  page: number;
  totalPages: number;
  buildHref: (p: number) => string;
  noInstantSkeleton?: boolean;
}) {
  if (totalPages <= 1) return null;
  const noSkel = noInstantSkeleton ? "true" : undefined;
  return (
    <nav className="pagination-bar" aria-label="Navigasi halaman">
      {page > 1 && (
        <Link
          href={buildHref(page - 1)}
          className="btn-raised btn-compact"
          data-no-instant-skeleton={noSkel}
        >
          ← Sebelumnya
        </Link>
      )}
      <span className="tabular" style={{ fontSize: 13, color: "var(--text-muted)", paddingInline: 8 }}>
        Halaman {page} dari {totalPages}
      </span>
      {page < totalPages && (
        <Link
          href={buildHref(page + 1)}
          className="btn-raised btn-compact"
          data-no-instant-skeleton={noSkel}
        >
          Berikutnya →
        </Link>
      )}
    </nav>
  );
}
