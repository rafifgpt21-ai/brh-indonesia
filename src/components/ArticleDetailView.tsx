"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useNewsroom } from "@/lib/news-store";
import { canEditArticle } from "@/lib/permissions";
import { formatShortDateWib, formatTimeWib } from "@/lib/format";
import { BrandWordmark } from "./BrandWordmark";
import { NewsImage } from "./NewsImage";
import { ArticleContent } from "./ArticleContent";
import { IconArrowLeft, IconCheck, IconLink, IconPen } from "./Icons";

interface ArticleDetailViewProps {
  slug: string;
}

export function ArticleDetailView({ slug }: ArticleDetailViewProps) {
  const { articles, activeAccount, getAccountById } = useNewsroom();
  const [textScale, setTextScale] = useState<"sm" | "md" | "lg">("md");
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  const article = useMemo(
    () => articles.find((item) => item.slug === slug),
    [articles, slug],
  );

  const relatedArticles = useMemo(() => {
    if (!article) return [];
    return articles
      .filter((item) => item.status === "PUBLISHED" && item.id !== article.id)
      .sort((a, b) => {
        const sameCatA = a.category === article.category ? 1 : 0;
        const sameCatB = b.category === article.category ? 1 : 0;
        if (sameCatA !== sameCatB) return sameCatB - sameCatA;
        return (
          new Date(b.publishedAt ?? b.updatedAt).getTime() -
          new Date(a.publishedAt ?? a.updatedAt).getTime()
        );
      })
      .slice(0, 3);
  }, [articles, article]);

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
            <div className="header-actions">
              <Link href="/" className="btn-ghost btn-compact">
                <IconArrowLeft size={15} />
                <span>Beranda</span>
              </Link>
              <BrandWordmark href="/" />
            </div>
            <Link href="/redaksi" className="btn-primary">
              Redaksi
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

  const author = getAccountById(article.authorId);
  const reviewer = getAccountById(article.reviewedById);
  const editable = canEditArticle(activeAccount, article);

  return (
    <div className="portal-shell">
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="header-actions" style={{ gap: 12 }}>
            <Link href="/" className="btn-ghost btn-compact">
              <IconArrowLeft size={15} />
              <span>Beranda</span>
            </Link>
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

            <Link href="/redaksi" className="btn-primary">
              Redaksi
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
                Pratinjau naskah ({article.status === "IN_REVIEW" ? "Menunggu Review" : "Draf"}) — belum tayang di beranda publik.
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
            <div className="meta-line">
              <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                {author?.name ?? "Redaksi BRH"}
              </strong>
              {reviewer && reviewer.id !== author?.id && (
                <>
                  <span className="meta-dot" aria-hidden="true">·</span>
                  <span>Editor: {reviewer.name}</span>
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

          <ArticleContent content={article.content} scale={textScale} />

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
            <h2 className="section-heading" style={{ marginBottom: 20 }}>
              Baca Juga
            </h2>
            <div className="feature-grid-3">
              {relatedArticles.map((item) => (
                <article key={item.id}>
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
    </div>
  );
}
