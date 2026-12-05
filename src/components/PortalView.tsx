"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useNewsroom } from "@/lib/news-store";
import { NEWS_CATEGORIES, type Article, type NewsCategory } from "@/lib/news-types";
import { formatEditionDateWib, formatTimeWib } from "@/lib/format";
import { BrandWordmark } from "./BrandWordmark";
import { NewsImage } from "./NewsImage";
import { IconClose, IconSearch } from "./Icons";

interface PortalViewProps {
  initialQuery?: string;
  initialCategory?: string;
}

export function PortalView({
  initialQuery = "",
  initialCategory = "Semua",
}: PortalViewProps) {
  const { articles, briefing, getAccountById } = useNewsroom();

  const resolvedInitialCategory: "Semua" | NewsCategory = NEWS_CATEGORIES.includes(
    initialCategory as NewsCategory,
  )
    ? (initialCategory as NewsCategory)
    : "Semua";

  const [selectedCategory, setSelectedCategory] = useState<"Semua" | NewsCategory>(
    resolvedInitialCategory,
  );
  const [query, setQuery] = useState(initialQuery);
  const [searchOpen, setSearchOpen] = useState(Boolean(initialQuery));
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setSearchOpen(true);
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
      } else if (e.key === "Escape" && searchOpen && !query) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchOpen, query]);

  const publishedArticles = useMemo(() => {
    return articles
      .filter((art) => art.status === "PUBLISHED")
      .sort((a, b) => {
        const ta = new Date(a.publishedAt ?? a.updatedAt).getTime();
        const tb = new Date(b.publishedAt ?? b.updatedAt).getTime();
        return tb - ta;
      });
  }, [articles]);

  const breakingArticle = useMemo(
    () => publishedArticles.find((art) => art.isBreaking),
    [publishedArticles],
  );

  const filteredArticles = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return publishedArticles.filter((art) => {
      if (selectedCategory !== "Semua" && art.category !== selectedCategory) {
        return false;
      }
      if (!needle) return true;
      const authorName = getAccountById(art.authorId)?.name.toLowerCase() ?? "";
      return (
        art.title.toLowerCase().includes(needle) ||
        art.summary.toLowerCase().includes(needle) ||
        art.category.toLowerCase().includes(needle) ||
        art.location.toLowerCase().includes(needle) ||
        authorName.includes(needle) ||
        art.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
  }, [publishedArticles, selectedCategory, query, getAccountById]);

  const isFiltered = selectedCategory !== "Semua" || query.trim().length > 0;

  const {
    leadStory,
    featureStories,
    deepDiveStory,
    opinionStory,
    indexStories,
  } = useMemo(() => {
    if (filteredArticles.length === 0) {
      return {
        leadStory: undefined,
        featureStories: [] as Article[],
        deepDiveStory: undefined,
        opinionStory: undefined,
        indexStories: [] as Article[],
      };
    }

    if (isFiltered) {
      return {
        leadStory: filteredArticles[0],
        featureStories: [] as Article[],
        deepDiveStory: undefined,
        opinionStory: undefined,
        indexStories: filteredArticles.slice(1),
      };
    }

    const lead =
      filteredArticles.find((art) => art.isLead) ?? filteredArticles[0];
    const usedIds = new Set<string>([lead.id]);

    const deepDive = filteredArticles.find(
      (art) => !usedIds.has(art.id) && art.format === "DEEP_DIVE",
    );
    if (deepDive) usedIds.add(deepDive.id);

    const opinion = filteredArticles.find(
      (art) =>
        !usedIds.has(art.id) &&
        (art.format === "OPINION" || art.category === "Opini"),
    );
    if (opinion) usedIds.add(opinion.id);

    const remaining = filteredArticles.filter((art) => !usedIds.has(art.id));
    const features = remaining.slice(0, 3);
    const index = remaining.slice(3);

    return {
      leadStory: lead,
      featureStories: features,
      deepDiveStory: deepDive,
      opinionStory: opinion,
      indexStories: index,
    };
  }, [filteredArticles, isFiltered]);

  const latestWire = useMemo(
    () => publishedArticles.slice(0, 6),
    [publishedArticles],
  );

  const popularArticles = useMemo(() => {
    return [...publishedArticles]
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);
  }, [publishedArticles]);

  const editionDate = formatEditionDateWib(
    publishedArticles[0]?.publishedAt ?? "2026-12-02T17:00:00+07:00",
  );

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.requestAnimationFrame(() => searchInputRef.current?.focus());
      } else {
        setQuery("");
      }
      return next;
    });
  };

  return (
    <div className="portal-shell">
      {/* Single Whisper-Quiet Header */}
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <BrandWordmark href="/" />

          <nav className="portal-nav portal-nav-desktop" aria-label="Rubrik berita">
            {(["Semua", ...NEWS_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  className="nav-link"
                  data-active={active ? "true" : undefined}
                  aria-pressed={active}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat === "Semua" ? "Terbaru" : cat}
                </button>
              );
            })}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="btn-ghost btn-icon"
              data-open={searchOpen ? "true" : undefined}
              aria-label={searchOpen ? "Tutup pencarian" : "Cari berita"}
              aria-expanded={searchOpen}
              title="Cari berita (/)"
              onClick={toggleSearch}
            >
              {searchOpen ? <IconClose size={16} /> : <IconSearch size={16} />}
            </button>

            <Link href="/redaksi" className="btn-primary">
              Redaksi
            </Link>
          </div>
        </div>

        {searchOpen && (
          <div className="search-drawer">
            <div className="page-wrap search-drawer-inner">
              <div className="search-well">
                <span className="search-well-icon">
                  <IconSearch size={15} />
                </span>
                <input
                  ref={searchInputRef}
                  type="search"
                  className="well-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari judul berita, topik, kota, atau penulis..."
                  aria-label="Cari berita"
                />
                {query && (
                  <button
                    type="button"
                    className="btn-ghost btn-icon search-well-clear"
                    onClick={() => setQuery("")}
                    aria-label="Hapus kata kunci"
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Horizontal Desk Strip */}
      <nav className="mobile-desk-bar" aria-label="Rubrik berita seluler">
        <div className="portal-nav">
          {(["Semua", ...NEWS_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                className="nav-link"
                data-active={active ? "true" : undefined}
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat === "Semua" ? "Terbaru" : cat}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quiet Breaking Line & Edition Date */}
      {!isFiltered && breakingArticle && (
        <div className="breaking-ribbon">
          <div className="page-wrap breaking-ribbon-inner">
            <Link href={`/berita/${breakingArticle.slug}`} className="breaking-link">
              <span className="breaking-label">
                <span className="breaking-dot" aria-hidden="true" />
                <span>Kilas</span>
              </span>
              <span className="breaking-text">{breakingArticle.title}</span>
            </Link>
            <span className="edition-date tabular">{editionDate}</span>
          </div>
        </div>
      )}

      {/* Active Filter Indicator */}
      {isFiltered && (
        <div className="active-filter-strip">
          <div className="page-wrap active-filter-inner">
            <span>
              <strong className="tabular">{filteredArticles.length}</strong> berita
              {selectedCategory !== "Semua" ? ` di ${selectedCategory}` : ""}
              {query.trim() ? ` untuk "${query.trim()}"` : ""}
            </span>
            <button
              type="button"
              className="btn-ghost btn-compact"
              onClick={() => {
                setSelectedCategory("Semua");
                setQuery("");
                setSearchOpen(false);
              }}
            >
              Reset
            </button>
          </div>
        </div>
      )}

      <main style={{ flex: 1 }}>
        {!leadStory ? (
          <div className="page-wrap" style={{ paddingBlock: 72, textAlign: "center" }}>
            <p style={{ margin: "0 0 14px", color: "var(--text-secondary)" }}>
              Tidak ada berita yang sesuai dengan filter saat ini.
            </p>
            <button
              type="button"
              className="btn-raised"
              onClick={() => {
                setSelectedCategory("Semua");
                setQuery("");
              }}
            >
              Tampilkan semua berita
            </button>
          </div>
        ) : (
          <>
            {/* ZONE 1: Single-Focus Hero + Quiet Side Wire */}
            <section className="zone-hero" aria-label="Berita utama">
              <div className="page-wrap hero-grid">
                <article className="lead-article">
                  <Link
                    href={`/berita/${leadStory.slug}`}
                    className="editorial-link story-link lead-header-stack"
                  >
                    <div className="media-frame">
                      <NewsImage
                        src={leadStory.coverImage}
                        alt={leadStory.coverCaption || leadStory.title}
                        priority
                        sizes="(max-width: 1024px) 100vw, 48vw"
                      />
                    </div>
                    <div className="lead-text-col">
                      <div className="meta-line">
                        <span className="desk-tag">{leadStory.category}</span>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span>{leadStory.location}</span>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span className="tabular">
                          {formatTimeWib(leadStory.publishedAt)} WIB
                        </span>
                      </div>
                      <h1 className="headline-lead">{leadStory.title}</h1>
                      <p className="lead-deck">{leadStory.summary}</p>
                      <div className="meta-line">
                        <span>{getAccountById(leadStory.authorId)?.name ?? "Redaksi BRH"}</span>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span className="tabular">{leadStory.readMinutes} menit baca</span>
                      </div>
                    </div>
                  </Link>
                </article>

                <aside className="wire-column" aria-label="Berita terkini">
                  <div className="wire-column-head">
                    <h2 className="section-heading">Terkini</h2>
                    <span className="meta-line tabular">WIB</span>
                  </div>
                  <ol className="wire-list">
                    {latestWire.map((item) => (
                      <li key={item.id} className="wire-entry">
                        <Link
                          href={`/berita/${item.slug}`}
                          className="editorial-link wire-entry-link"
                        >
                          <span className="wire-timestamp tabular">
                            {formatTimeWib(item.publishedAt)}
                          </span>
                          <div>
                            <p className="headline-wire">{item.title}</p>
                            <span className="meta-line">{item.category}</span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </aside>
              </div>
            </section>

            {/* ZONE 2: Airy 3-Column Feature Row */}
            {featureStories.length > 0 && (
              <section className="zone-features" aria-label="Pilihan utama">
                <div className="page-wrap feature-grid-3">
                  {featureStories.map((article) => (
                    <article key={article.id}>
                      <Link
                        href={`/berita/${article.slug}`}
                        className="editorial-link story-link feature-item"
                      >
                        <div className="media-frame">
                          <NewsImage
                            src={article.coverImage}
                            alt={article.coverCaption || article.title}
                            sizes="(max-width: 768px) 100vw, 31vw"
                          />
                        </div>
                        <div className="meta-line">
                          <span className="desk-tag">{article.category}</span>
                          <span className="meta-dot" aria-hidden="true">·</span>
                          <span className="tabular">
                            {formatTimeWib(article.publishedAt)} WIB
                          </span>
                        </div>
                        <h2 className="headline-card">{article.title}</h2>
                        <p className="card-summary">{article.summary}</p>
                      </Link>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* ZONE 3: Calm Stepped Matte Band — Investigasi & Opini */}
            {(deepDiveStory || opinionStory) && (
              <section className="zone-spotlight" aria-label="Laporan mendalam dan opini">
                <div className="page-wrap spotlight-grid">
                  {deepDiveStory && (
                    <article>
                      <p className="section-heading" style={{ marginBottom: 18 }}>
                        Laporan Mendalam
                      </p>
                      <Link
                        href={`/berita/${deepDiveStory.slug}`}
                        className="editorial-link story-link spotlight-feature"
                      >
                        <div className="lead-text-col">
                          <div className="meta-line">
                            <span className="desk-tag">{deepDiveStory.category}</span>
                            <span className="meta-dot" aria-hidden="true">·</span>
                            <span className="tabular">
                              {deepDiveStory.readMinutes} menit baca
                            </span>
                          </div>
                          <h2 className="headline-card" style={{ fontSize: 25 }}>
                            {deepDiveStory.title}
                          </h2>
                          <p className="card-summary">{deepDiveStory.summary}</p>
                          <div className="meta-line">
                            <span>
                              {getAccountById(deepDiveStory.authorId)?.name ?? "Redaksi BRH"}
                            </span>
                          </div>
                        </div>
                        <div className="media-frame media-frame-wide">
                          <NewsImage
                            src={deepDiveStory.coverImage}
                            alt={deepDiveStory.coverCaption || deepDiveStory.title}
                            sizes="(max-width: 1024px) 100vw, 34vw"
                          />
                        </div>
                      </Link>
                    </article>
                  )}

                  {opinionStory && (
                    <aside className="spotlight-opinion" aria-label="Kolom opini">
                      <p className="section-heading">Kolom Opini</p>
                      <Link
                        href={`/berita/${opinionStory.slug}`}
                        className="editorial-link"
                        style={{ display: "flex", flexDirection: "column", gap: 12 }}
                      >
                        <h2 className="headline-card" style={{ fontSize: 23 }}>
                          {opinionStory.title}
                        </h2>
                        <p className="card-summary">{opinionStory.summary}</p>
                        <div className="meta-line" style={{ paddingTop: 6 }}>
                          <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                            {getAccountById(opinionStory.authorId)?.name ?? "Redaksi"}
                          </strong>
                          <span className="meta-dot" aria-hidden="true">·</span>
                          <span>
                            {getAccountById(opinionStory.authorId)?.jobTitle ?? "Kolumnis"}
                          </span>
                        </div>
                      </Link>
                    </aside>
                  )}
                </div>
              </section>
            )}

            {/* ZONE 4: Clean Scannable Index + Terpopuler & Ringkasan */}
            <section className="zone-index" aria-label="Indeks berita dan terpopuler">
              <div className="page-wrap index-grid">
                <div>
                  <h2 className="section-heading" style={{ marginBottom: 20 }}>
                    {isFiltered ? "Hasil Lainnya" : "Indeks Berita"}
                  </h2>
                  {indexStories.length === 0 ? (
                    <p className="card-summary">
                      Semua berita dalam rubrik ini sudah ditampilkan di atas.
                    </p>
                  ) : (
                    <div className="index-list">
                      {indexStories.map((article) => (
                        <article key={article.id}>
                          <Link
                            href={`/berita/${article.slug}`}
                            className="editorial-link story-link index-row"
                          >
                            <div className="index-copy">
                              <div className="meta-line">
                                <span className="desk-tag">{article.category}</span>
                                <span className="meta-dot" aria-hidden="true">·</span>
                                <span>{article.location}</span>
                                <span className="meta-dot" aria-hidden="true">·</span>
                                <span className="tabular">
                                  {formatTimeWib(article.publishedAt)} WIB
                                </span>
                              </div>
                              <h3 className="headline-row">{article.title}</h3>
                              <p className="card-summary">{article.summary}</p>
                            </div>
                            <div className="index-thumb">
                              <NewsImage
                                src={article.coverImage}
                                alt={article.coverCaption || article.title}
                                sizes="160px"
                              />
                            </div>
                          </Link>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                <aside className="wire-column" aria-label="Terpopuler dan ringkasan">
                  <div>
                    <h2 className="section-heading" style={{ marginBottom: 16 }}>
                      Terpopuler
                    </h2>
                    <ol className="popular-list">
                      {popularArticles.map((article, idx) => (
                        <li key={article.id} className="popular-row">
                          <Link
                            href={`/berita/${article.slug}`}
                            className="editorial-link popular-link"
                          >
                            <span className="popular-num tabular">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <div>
                              <p className="headline-wire">{article.title}</p>
                              <span className="meta-line">{article.category}</span>
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div style={{ paddingTop: 20, borderTop: "1px solid var(--seam)" }}>
                    <h2 className="section-heading" style={{ marginBottom: 14 }}>
                      Ringkasan Hari Ini
                    </h2>
                    <ul className="briefing-list">
                      {briefing.map((point) => (
                        <li key={point.id} className="briefing-row">
                          <span className="wire-timestamp tabular">{point.time}</span>
                          <Link href={`/berita/${point.articleSlug}`}>{point.text}</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </aside>
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="portal-footer">
        <div className="page-wrap portal-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandWordmark href="/" compact />
            <span>BRH Indonesia</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <Link href="/redaksi">Ruang Redaksi</Link>
            <span>Mode prototipe lokal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
