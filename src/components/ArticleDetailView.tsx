"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Article } from "@/lib/news-types";
import { formatShortDateWib, formatTimeWib, getInitials } from "@/lib/format";
import { BrandWordmark } from "./BrandWordmark";
import { NewsImage } from "./NewsImage";
import { ArticleContent } from "./ArticleContent";
import { IconArrowLeft, IconCheck, IconLink, IconPen } from "./Icons";

interface ArticleDetailViewProps {
  article: Article | null;
  relatedArticles: Article[];
  editable?: boolean;
  isAuthenticated?: boolean;
}

export function ArticleDetailView({
  article,
  relatedArticles,
  editable = false,
  isAuthenticated = false,
}: ArticleDetailViewProps) {
  const [textScale, setTextScale] = useState<"sm" | "md" | "lg">("md");
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  // Track view once for published articles
  useEffect(() => {
    if (!article || article.status !== "PUBLISHED") return;
    void fetch(`/api/articles/${encodeURIComponent(article.id)}?trackView=1`).catch(() => {});
  }, [article]);

  useEffect(() => {
    const onScroll = () => {
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        setProgress(100);
        return;
      }
      const ratio = Math.min(
        100,
        Math.max(0, Math.round((window.scrollY / scrollable) * 100)),
      );
      setProgress(ratio);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (!article) {
    return (
      <div className="portal-shell">
        <header className="portal-header">
          <div className="page-wrap portal-header-inner">
            <div className="header-actions" style={{ gap: 10 }}>
              <Link href="/" className="btn-ghost btn-compact">
                <IconArrowLeft size={15} />
                <span>Beranda</span>
              </Link>
              <span className="portal-header-sep" aria-hidden="true" />
              <BrandWordmark href="/" />
            </div>
            <Link href={isAuthenticated ? "/redaksi" : "/redaksi/masuk"} className="btn-raised btn-compact">
              {isAuthenticated ? "Ruang Redaksi" : "Redaksi"}
            </Link>
          </div>
        </header>
        <main className="page-wrap" style={{ paddingBlock: 72, textAlign: "center" }}>
          <h1 className="headline-card" style={{ marginBottom: 10 }}>
            Artikel tidak ditemukan
          </h1>
          <p className="card-summary" style={{ marginBottom: 20 }}>
            Naskah ini mungkin sudah dihapus atau belum diterbitkan.
          </p>
          <Link href="/" className="btn-raised">
            Kembali ke beranda
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="header-actions" style={{ gap: 10 }}>
            <Link href="/" className="btn-ghost btn-compact">
              <IconArrowLeft size={15} />
              <span>Beranda</span>
            </Link>
            <span className="portal-header-sep" aria-hidden="true" />
            <BrandWordmark href="/" />
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn-ghost btn-compact"
              onClick={handleCopyLink}
              aria-label="Salin tautan artikel"
            >
              {copied ? <IconCheck size={14} /> : <IconLink size={14} />}
              <span className="desktop-only">
                {copied ? "Tersalin" : "Salin tautan"}
              </span>
            </button>

            {editable && (
              <Link
                href={`/redaksi?edit=${article.id}`}
                className="btn-raised btn-compact"
              >
                <IconPen size={14} />
                <span>Sunting</span>
              </Link>
            )}

            <Link href={isAuthenticated ? "/redaksi" : "/redaksi/masuk"} className="btn-raised btn-compact">
              {isAuthenticated ? "Ruang Redaksi" : "Redaksi"}
            </Link>
          </div>
        </div>
      </header>

      <div className="reading-progress-hairline" aria-hidden="true">
        <div
          className="reading-progress-fill"
          style={{ width: `${progress}%` }}
        />
      </div>

      <main className="page-wrap article-canvas">
        <article className="article-measure">
          {article.status !== "PUBLISHED" && (
            <div className="inline-banner" style={{ marginBottom: 20 }}>
              <span>
                Pratinjau naskah ({article.status === "IN_REVIEW" ? "Menunggu Review" : article.status === "ARCHIVED" ? "Arsip" : "Draf"}) — belum tayang di beranda publik.
              </span>
            </div>
          )}

          <div className="meta-line">
            <Link
              href={`/?kategori=${encodeURIComponent(article.category)}`}
              className="desk-tag"
            >
              {article.category}
            </Link>
            <span className="meta-dot" aria-hidden="true">·</span>
            <span>{article.location}</span>
            <span className="meta-dot" aria-hidden="true">·</span>
            <span className="tabular">
              {formatShortDateWib(article.publishedAt ?? article.updatedAt)}
            </span>
          </div>

          <h1 className="article-title">{article.title}</h1>
          <p className="article-lead">{article.summary}</p>

          <div className="article-byline-bar">
            <div className="meta-line" style={{ gap: 10 }}>
              {article.author?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={article.author.avatarUrl}
                  alt={article.author.name}
                  className="avatar-img-xs"
                />
              ) : (
                <span className="avatar-badge" aria-hidden="true">
                  {getInitials(article.author?.name ?? "BRH")}
                </span>
              )}
              <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                {article.author?.name ?? "Redaksi BRH"}
              </strong>
              {article.reviewedBy && article.reviewedBy.id !== article.author?.id && (
                <>
                  <span className="meta-dot" aria-hidden="true">·</span>
                  <span>Editor: {article.reviewedBy.name}</span>
                </>
              )}
              <span className="meta-dot" aria-hidden="true">·</span>
              <span className="tabular">{article.readMinutes} menit baca</span>
            </div>

            <div className="segmented" role="group" aria-label="Ukuran teks artikel">
              {(
                [
                  { id: "sm", label: "A-" },
                  { id: "md", label: "A" },
                  { id: "lg", label: "A+" },
                ] as const
              ).map((size) => (
                <button
                  key={size.id}
                  type="button"
                  className="segmented-item"
                  data-active={textScale === size.id ? "true" : undefined}
                  aria-pressed={textScale === size.id}
                  onClick={() => setTextScale(size.id)}
                >
                  {size.label}
                </button>
              ))}
            </div>
          </div>

          <figure className="article-figure">
            <div className="media-frame media-frame-wide">
              <NewsImage
                src={article.coverImage}
                alt={article.coverCaption || article.title}
                priority
                sizes="(max-width: 768px) 100vw, 720px"
              />
            </div>
            <figcaption className="article-figcaption">
              <span>{article.coverCaption}</span>
              <span>{article.coverCredit}</span>
            </figcaption>
          </figure>

          <ArticleContent
            content={article.content}
            blocks={article.blocks}
            scale={textScale}
          />

          {article.author?.bio && (
            <div className="author-bio-card">
              {article.author.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={article.author.avatarUrl}
                  alt={article.author.name}
                  className="avatar-img-sm"
                />
              ) : (
                <span className="avatar-badge" style={{ width: 38, height: 38, fontSize: 13 }}>
                  {getInitials(article.author.name)}
                </span>
              )}
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{article.author.name}</div>
                <div className="field-hint" style={{ marginBottom: 4 }}>
                  {article.author.jobTitle} · {article.author.desk}
                </div>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: "20px" }}>
                  {article.author.bio}
                </p>
              </div>
            </div>
          )}

          {article.tags.length > 0 && (
            <div className="article-tags" aria-label="Topik terkait">
              {article.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/?q=${encodeURIComponent(tag)}`}
                  className="tag-link"
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}
        </article>
      </main>

      {relatedArticles.length > 0 && (
        <section className="related-band" aria-label="Baca juga">
          <div className="page-wrap">
            <div className="zone-section-head">
              <h2 className="section-heading">Baca Juga</h2>
            </div>
            <div className="related-grid-3">
              {relatedArticles.map((item) => (
                <article key={item.id} className="related-cell">
                  <Link
                    href={`/berita/${item.slug}`}
                    className="editorial-link story-link feature-item"
                  >
                    <div className="media-frame">
                      <NewsImage
                        src={item.coverImage}
                        alt={item.coverCaption || item.title}
                        sizes="(max-width: 768px) 100vw, 31vw"
                      />
                    </div>
                    <div className="meta-line">
                      <span className="desk-tag">{item.category}</span>
                      <span className="meta-dot" aria-hidden="true">·</span>
                      <span className="tabular">{formatTimeWib(item.publishedAt)} WIB</span>
                    </div>
                    <h3 className="headline-card" style={{ fontSize: 19 }}>
                      {item.title}
                    </h3>
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <footer className="portal-footer">
        <div className="page-wrap portal-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandWordmark href="/" compact />
            <span>BRH Indonesia · Jurnalisme Independen</span>
          </div>
          <Link href="/" className="footer-link">
            Kembali ke Beranda
          </Link>
        </div>
      </footer>
    </div>
  );
}
