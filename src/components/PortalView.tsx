"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  NEWS_CATEGORIES,
  type Article,
  type BriefingPoint,
  type NewsCategory,
} from "@/lib/news-types";
import { formatEditionDateWib, formatTimeWib } from "@/lib/format";
import { BrandWordmark } from "./BrandWordmark";
import { NewsImage } from "./NewsImage";
import { IconClose, IconSearch } from "./Icons";

interface PortalViewProps {
  articles: Article[];
  briefing: BriefingPoint[];
  isAuthenticated?: boolean;
  initialQuery?: string;
  initialCategory?: string;
}

export function PortalView({
  articles,
  briefing,
  isAuthenticated = false,
  initialQuery = "",
  initialCategory = "Semua",
}: PortalViewProps) {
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
      const authorName = art.author?.name.toLowerCase() ?? "";
      return (
        art.title.toLowerCase().includes(needle) ||
        art.summary.toLowerCase().includes(needle) ||
        art.category.toLowerCase().includes(needle) ||
        art.location.toLowerCase().includes(needle) ||
        authorName.includes(needle) ||
        art.tags.some((tag) => tag.toLowerCase().includes(needle))
      );
    });
  }, [publishedArticles, selectedCategory, query]);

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

  const latestWire = useMemo(() => {
    if (!leadStory || publishedArticles.length <= 5) {
      return publishedArticles.slice(0, 6);
    }
    return publishedArticles
      .filter((art) => art.id !== leadStory.id)
      .slice(0, 6);
  }, [publishedArticles, leadStory]);

  const showBreakingRibbon = Boolean(
    !isFiltered && breakingArticle && breakingArticle.id !== leadStory?.id,
  );

  const popularArticles = useMemo(() => {
    return [...publishedArticles]
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);
  }, [publishedArticles]);

  const editionDate = formatEditionDateWib(
    publishedArticles[0]?.publishedAt ?? new Date().toISOString(),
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
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="portal-brand-cluster">
            <BrandWordmark href="/" />
            <span className="portal-header-sep" aria-hidden="true" />
            <span className="edition-date tabular">{editionDate}</span>
          </div>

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

            <Link
              href={isAuthenticated ? "/redaksi" : "/redaksi/masuk"}
              className="btn-raised btn-compact"
            >
              {isAuthenticated ? "Ruang Redaksi" : "Redaksi"}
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

      {showBreakingRibbon && breakingArticle && (
        <div className="breaking-ribbon">
          <div className="page-wrap breaking-ribbon-inner">
            <Link href={`/berita/${breakingArticle.slug}`} className="breaking-link">
              <span className="breaking-label">
                <span className="breaking-dot" aria-hidden="true" />
                <span>Kilas</span>
              </span>
              <span className="breaking-text">{breakingArticle.title}</span>
            </Link>
          </div>
        </div>
      )}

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
            {/* ZONE 1: Architectural Front-Page Broadsheet (White Stage + Matte Right Rail) */}
            <section className="zone-broadsheet" aria-label="Berita utama dan terkini">
              <div className="broadsheet-shell">
                <div className="broadsheet-main">
                  <article className="broadsheet-lead">
                    <Link
                      href={`/berita/${leadStory.slug}`}
                      className="editorial-link story-link lead-header-stack"
                    >
                      <div className="media-frame media-frame-lead">
                        <NewsImage
                          src={leadStory.coverImage}
                          alt={leadStory.coverCaption || leadStory.title}
                          priority
                          sizes="(max-width: 1024px) 100vw, 44vw"
                        />
                      </div>
                      <div className="lead-text-col">
                        <div className="meta-line">
                          {leadStory.isBreaking && (
                            <>
                              <span className="breaking-label">
                                <span className="breaking-dot" aria-hidden="true" />
                                <span>Kilas</span>
                              </span>
                              <span className="meta-dot" aria-hidden="true">·</span>
                            </>
                          )}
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
                        <div className="meta-line lead-byline">
                          <span>{leadStory.author?.name ?? "Redaksi BRH"}</span>
                          <span className="meta-dot" aria-hidden="true">·</span>
                          <span className="tabular">{leadStory.readMinutes} mnt baca</span>
                        </div>
                      </div>
                    </Link>
                  </article>

                  {!isFiltered && featureStories.length > 0 && (
                    <div className="broadsheet-trio" aria-label="Pilihan utama">
                      {featureStories.map((article) => (
                        <article key={article.id} className="trio-cell">
                          <Link
                            href={`/berita/${article.slug}`}
                            className="editorial-link story-link feature-item"
                          >
                            <div className="media-frame">
                              <NewsImage
                                src={article.coverImage}
                                alt={article.coverCaption || article.title}
                                sizes="(max-width: 768px) 100vw, 24vw"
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
                            <p className="card-summary card-summary-clamp">{article.summary}</p>
                          </Link>
                        </article>
                      ))}
                    </div>
                  )}

                  {isFiltered && indexStories.length > 0 && (
                    <div className="broadsheet-filtered-list" aria-label="Hasil lainnya">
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
                              <p className="card-summary card-summary-clamp">{article.summary}</p>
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

                {/* Right Matte Live Rail (Panel Layer 2 — Echoes Ruang Redaksi Inspector) */}
                <aside className="broadsheet-rail" aria-label="Berita terkini dan terpopuler">
                  <div className="rail-band">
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
                          <div style={{ minWidth: 0 }}>
                            <p className="headline-wire">{item.title}</p>
                            <span className="meta-line">{item.category}</span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ol>

                  {popularArticles.length > 0 && (
                    <>
                      <div className="rail-band rail-band-top">
                        <h2 className="section-heading">Terpopuler</h2>
                      </div>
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
                              <div style={{ minWidth: 0 }}>
                                <p className="headline-wire">{article.title}</p>
                                <span className="meta-line">{article.category}</span>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </aside>
              </div>
            </section>

            {/* ZONE 2: Calm Matte Spotlight Band (Laporan Mendalam & Kolom Opini) */}
            {(deepDiveStory || opinionStory) && (
              <section className="zone-spotlight" aria-label="Laporan mendalam dan opini">
                <div className="page-wrap spotlight-grid">
                  {deepDiveStory && (
                    <article className="spotlight-deep">
                      <p className="section-heading" style={{ marginBottom: 16 }}>
                        Laporan Mendalam
                      </p>
                      <Link
                        href={`/berita/${deepDiveStory.slug}`}
                        className="editorial-link story-link spotlight-feature"
                      >
                        <div className="media-frame media-frame-wide">
                          <NewsImage
                            src={deepDiveStory.coverImage}
                            alt={deepDiveStory.coverCaption || deepDiveStory.title}
                            sizes="(max-width: 1024px) 100vw, 34vw"
                          />
                        </div>
                        <div className="lead-text-col">
                          <div className="meta-line">
                            <span className="desk-tag">{deepDiveStory.category}</span>
                            <span className="meta-dot" aria-hidden="true">·</span>
                            <span className="tabular">
                              {deepDiveStory.readMinutes} mnt baca
                            </span>
                          </div>
                          <h2 className="headline-spotlight">{deepDiveStory.title}</h2>
                          <p className="card-summary">{deepDiveStory.summary}</p>
                          <div className="meta-line">
                            <span>{deepDiveStory.author?.name ?? "Redaksi BRH"}</span>
                          </div>
                        </div>
                      </Link>
                    </article>
                  )}

                  {opinionStory && (
                    <aside className="spotlight-opinion" aria-label="Kolom opini">
                      <p className="section-heading">Kolom Opini</p>
                      <Link
                        href={`/berita/${opinionStory.slug}`}
                        className="editorial-link opinion-plaque"
                      >
                        <span className="opinion-glyph" aria-hidden="true">“</span>
                        <h2 className="headline-opinion">{opinionStory.title}</h2>
                        <p className="card-summary">{opinionStory.summary}</p>
                        <div className="opinion-author">
                          <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                            {opinionStory.author?.name ?? "Redaksi"}
                          </strong>
                          <span className="meta-dot" aria-hidden="true">·</span>
                          <span>{opinionStory.author?.jobTitle ?? "Kolumnis"}</span>
                        </div>
                      </Link>
                    </aside>
                  )}
                </div>
              </section>
            )}

            {/* ZONE 3: Clean Full-Width Indeks Berita (Shown Only When Additional Stories Exist) */}
            {!isFiltered && indexStories.length > 0 && (
              <section className="zone-index" aria-label="Indeks berita">
                <div className="page-wrap">
                  <div className="zone-section-head">
                    <h2 className="section-heading">Indeks Berita</h2>
                  </div>
                  <div className="index-grid-2">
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
                            <p className="card-summary card-summary-clamp">{article.summary}</p>
                          </div>
                          <div className="index-thumb">
                            <NewsImage
                              src={article.coverImage}
                              alt={article.coverCaption || article.title}
                              sizes="156px"
                            />
                          </div>
                        </Link>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* ZONE 4: Horizontal Editorial Digest Strip (Ringkasan Hari Ini) */}
            {!isFiltered && briefing.length > 0 && (
              <section className="zone-briefing" aria-label="Ringkasan hari ini">
                <div className="page-wrap">
                  <div className="zone-section-head">
                    <h2 className="section-heading">Ringkasan Hari Ini</h2>
                    <span className="meta-line tabular">{editionDate}</span>
                  </div>
                  <ul className="briefing-strip">
                    {briefing.map((point) => (
                      <li key={point.id} className="briefing-card">
                        <span className="wire-timestamp tabular">{point.time} WIB</span>
                        <Link href={`/berita/${point.articleSlug}`} className="editorial-link briefing-link">
                          {point.text}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="portal-footer">
        <div className="page-wrap portal-footer-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <BrandWordmark href="/" compact />
            <span>BRH Indonesia · Jurnalisme Independen</span>
          </div>
          <Link href={isAuthenticated ? "/redaksi" : "/redaksi/masuk"} className="footer-link">
            Ruang Redaksi
          </Link>
        </div>
      </footer>
    </div>
  );
}
