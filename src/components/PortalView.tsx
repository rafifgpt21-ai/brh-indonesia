"use client";

import { useMemo } from "react";
import Link from "next/link";
import type {
  AdCampaignItem,
  Article,
  BriefingPoint,
  CategoryItem,
  HomepageLayoutData,
  NavigationItemData,
  SiteSettingsBundle,
  SpecialSeriesItem,
  TagItem,
} from "@/lib/news-types";
import { formatEditionDateWib, formatLongDateTimeWib, formatTimeWib, getInitials } from "@/lib/format";
import { NewsImage } from "./NewsImage";
import { PortalChrome } from "./PortalChrome";
import { AdSlotBanner, NewsletterInlineBox } from "./ReaderWidgets";
import { IconRadio } from "./Icons";

interface PortalViewProps {
  articles: Article[];
  expertColumns?: Article[];
  briefing: BriefingPoint[];
  settings: SiteSettingsBundle;
  categories: CategoryItem[];
  navItems: NavigationItemData[];
  layout: HomepageLayoutData;
  trendingTags: TagItem[];
  specialSeries: SpecialSeriesItem[];
  ads: Record<string, AdCampaignItem | null>;
  isAuthenticated?: boolean;
}

export function PortalView({
  articles,
  expertColumns = [],
  briefing,
  settings,
  categories,
  navItems,
  layout,
  trendingTags,
  specialSeries,
  ads,
  isAuthenticated = false,
}: PortalViewProps) {
  const publishedArticles = useMemo(() => {
    return articles
      .filter((art) => art.status === "PUBLISHED")
      .sort((a, b) => {
        const ta = new Date(a.publishedAt ?? a.updatedAt).getTime();
        const tb = new Date(b.publishedAt ?? b.updatedAt).getTime();
        return tb - ta;
      });
  }, [articles]);

  const articleById = useMemo(
    () => new Map(publishedArticles.map((a) => [a.id, a])),
    [publishedArticles],
  );

  // Resolve breaking ribbon from layout.breakingConfig (with expiry guard)
  const breakingState = useMemo(() => {
    const cfg = layout.breakingConfig;
    if (!cfg.enabled) return null;
    if (cfg.expiresAt && new Date(cfg.expiresAt) <= new Date()) return null;
    if (cfg.mode === "CUSTOM" && cfg.customText.trim()) {
      return {
        id: "custom-breaking",
        title: cfg.customText.trim(),
        href: cfg.customHref.trim() || "/indeks",
      };
    }
    const found = publishedArticles.find((a) => a.isBreaking);
    return found
      ? { id: found.id, title: found.title, href: found.isLiveBlog ? `/live/${found.slug}` : `/berita/${found.slug}` }
      : null;
  }, [layout.breakingConfig, publishedArticles]);

  const liveBlogs = useMemo(
    () => publishedArticles.filter((a) => a.isLiveBlog && a.liveBlogStatus === "LIVE").slice(0, 3),
    [publishedArticles],
  );

  const editionDate = formatEditionDateWib(
    publishedArticles[0]?.publishedAt ?? new Date().toISOString(),
  );

  // Compute deduplicated article allocation across ordered enabled homepage sections
  const renderedZones = useMemo(() => {
    const usedIds = new Set<string>();
    const activeSections = layout.sections.filter((s) => s.enabled);

    return activeSections.map((sec) => {
      const pinExpired = Boolean(sec.pinExpiresAt && new Date(sec.pinExpiresAt) <= new Date());
      const pinned = !pinExpired
        ? sec.pinnedArticleIds
            .map((id) => articleById.get(id))
            .filter((a): a is Article => Boolean(a))
        : [];

      const pool = publishedArticles.filter((a) => {
        if (sec.deduplicate && usedIds.has(a.id)) return false;
        if (sec.categorySlug && a.categorySlug !== sec.categorySlug) return false;
        if (sec.format && a.format !== sec.format) return false;
        return true;
      });

      if (sec.type === "BROADSHEET_HERO") {
        const lead =
          pinned[0] ??
          pool.find((a) => a.isLead) ??
          pool.find((a) => !a.expertId) ??
          pool[0];
        if (lead) usedIds.add(lead.id);

        const features: Article[] = [];
        for (const p of pinned.slice(1)) {
          if (!usedIds.has(p.id) && features.length < 3) {
            features.push(p);
            usedIds.add(p.id);
          }
        }
        for (const a of pool) {
          if (features.length >= 3) break;
          if (!usedIds.has(a.id) && a.format !== "OPINION" && !a.expertId) {
            features.push(a);
            usedIds.add(a.id);
          }
        }
        return { sec, lead, features };
      }

      if (sec.type === "EXPERT_COLUMN") {
        const limit = Math.max(1, sec.limit || 5);
        const expertById = new Map(expertColumns.map((a) => [a.id, a]));
        const items: Article[] = [];
        for (const id of !pinExpired ? sec.pinnedArticleIds : []) {
          const found = expertById.get(id) ?? articleById.get(id);
          if (found && found.expertId && !items.some((x) => x.id === found.id)) {
            items.push(found);
          }
        }
        if (sec.sourceMode !== "MANUAL") {
          for (const a of expertColumns) {
            if (items.length >= limit) break;
            if (!items.some((x) => x.id === a.id)) {
              items.push(a);
            }
          }
        }
        for (const it of items) {
          if (sec.deduplicate) usedIds.add(it.id);
        }
        return { sec, items };
      }

      if (sec.type === "SPOTLIGHT_DEEP_OPINION") {
        const deepDive =
          pinned.find((a) => a.format === "DEEP_DIVE") ??
          pool.find((a) => a.format === "DEEP_DIVE");
        if (deepDive) usedIds.add(deepDive.id);

        const opinion =
          pinned.find((a) => a.format === "OPINION" || a.category === "Opini") ??
          pool.find((a) => !usedIds.has(a.id) && (a.format === "OPINION" || a.category === "Opini"));
        if (opinion) usedIds.add(opinion.id);

        return { sec, deepDive, opinion };
      }

      const items: Article[] = [];
      for (const p of pinned) {
        if (!usedIds.has(p.id) || !sec.deduplicate) {
          items.push(p);
          if (sec.deduplicate) usedIds.add(p.id);
        }
      }
      if (sec.sourceMode !== "MANUAL") {
        for (const a of pool) {
          if (items.length >= sec.limit) break;
          if (!items.some((x) => x.id === a.id)) {
            items.push(a);
            if (sec.deduplicate) usedIds.add(a.id);
          }
        }
      }
    return { sec, items };
    });
  }, [layout.sections, publishedArticles, articleById, expertColumns]);

  const hasDedicatedExpertZone = useMemo(
    () => layout.sections.some((s) => s.enabled && s.type === "EXPERT_COLUMN"),
    [layout.sections],
  );
  const railExpertColumns = useMemo(
    () => (hasDedicatedExpertZone ? [] : expertColumns.slice(0, 5)),
    [hasDedicatedExpertZone, expertColumns],
  );
  const railExpertIds = useMemo(
    () => new Set(railExpertColumns.map((a) => a.id)),
    [railExpertColumns],
  );

  const firstHeroZone = renderedZones.find((z) => z.sec.type === "BROADSHEET_HERO");
  const leadId = firstHeroZone?.lead?.id;

  const dedicatedExpertIds = useMemo(() => {
    const ids = new Set<string>();
    for (const z of renderedZones) {
      if (z.sec.type === "EXPERT_COLUMN" && z.items) {
        for (const it of z.items) ids.add(it.id);
      }
    }
    return ids;
  }, [renderedZones]);

  // Deduplicate Terkini & Terpopuler strictly against Lead + Trio + Kolom Pakar
  const { latestWire, popularArticles } = useMemo(() => {
    const heroIds = new Set<string>();
    if (firstHeroZone?.lead) heroIds.add(firstHeroZone.lead.id);
    for (const f of firstHeroZone?.features ?? []) heroIds.add(f.id);

    const wire = publishedArticles
      .filter((a) => !heroIds.has(a.id) && !railExpertIds.has(a.id) && !dedicatedExpertIds.has(a.id))
      .slice(0, 5);
    const wireIds = new Set(wire.map((a) => a.id));

    const popularPool = [...publishedArticles]
      .sort((a, b) => b.views - a.views)
      .filter((a) => !heroIds.has(a.id) && !wireIds.has(a.id) && !dedicatedExpertIds.has(a.id));

    const fallbackPopular =
      popularPool.length >= 3
        ? popularPool.slice(0, 5)
        : [...publishedArticles]
            .sort((a, b) => b.views - a.views)
            .filter((a) => a.id !== leadId)
            .slice(0, 5);

    return { latestWire: wire, popularArticles: fallbackPopular };
  }, [publishedArticles, firstHeroZone, leadId, railExpertIds, dedicatedExpertIds]);

  const showBreakingRibbon = Boolean(breakingState && breakingState.id !== leadId);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      announcement={layout.announcementConfig}
      isAuthenticated={isAuthenticated}
    >
      <div className="portal-stack">
        {showBreakingRibbon && breakingState && (
          <div className="breaking-band">
            <div className="page-wrap breaking-ribbon">
              <Link href={breakingState.href} className="breaking-link">
                <span className="breaking-label">Kilas</span>
                <span className="breaking-text">{breakingState.title}</span>
              </Link>
            </div>
          </div>
        )}

        {ads.HEADER_TOP && (
          <div className="page-wrap">
            <AdSlotBanner campaign={ads.HEADER_TOP} />
          </div>
        )}

        {/* Slim Live Coverage Strip */}
        {liveBlogs.length > 0 && (
          <section className="live-strip-band" aria-label="Liputan langsung">
            <div className="page-wrap live-strip-card">
              <span className="live-badge">
                <IconRadio size={12} />
                <span>Sedang Berlangsung</span>
              </span>
              {liveBlogs.map((lb) => (
                <Link
                  key={lb.id}
                  href={`/live/${lb.slug}`}
                  style={{ fontWeight: 600, fontSize: 13.5, color: "var(--text-primary)" }}
                >
                  {lb.title} →
                </Link>
              ))}
            </div>
          </section>
        )}

        {publishedArticles.length === 0 ? (
          <div className="page-wrap" style={{ paddingBlock: 72, textAlign: "center" }}>
            <p style={{ margin: "0 0 14px", color: "var(--text-secondary)" }}>
              Belum ada berita yang diterbitkan. Masuk ke Ruang Redaksi untuk menulis berita pertama.
            </p>
            <Link href="/redaksi" className="btn-raised">
              Buka Ruang Redaksi
            </Link>
          </div>
        ) : (
          renderedZones.map((zone) => {
            const { sec } = zone;

            if (sec.type === "BROADSHEET_HERO" && zone.lead) {
              const leadStory = zone.lead;
              const featureStories = zone.features ?? [];
              const showLeadBreakingLabel = leadStory.isBreaking && !leadStory.isLiveBlog;
              return (
                <section key={sec.id} className="zone-broadsheet" aria-label={sec.title}>
                  <div className="broadsheet-shell">
                    <div className="broadsheet-main">
                      <article className="broadsheet-lead">
                        <Link
                          href={leadStory.isLiveBlog ? `/live/${leadStory.slug}` : `/berita/${leadStory.slug}`}
                          className="editorial-link story-link lead-header-stack"
                        >
                          <div className="media-frame media-frame-lead">
                            {!showLeadBreakingLabel && (
                              <span
                                className="glass-media-badge"
                                data-tone={leadStory.isLiveBlog ? "live" : undefined}
                              >
                                {leadStory.isLiveBlog && <span className="live-media-dot" aria-hidden="true" />}
                                {leadStory.isLiveBlog ? "Liputan Langsung" : leadStory.category}
                              </span>
                            )}
                            <NewsImage
                              src={leadStory.coverImage}
                              alt={leadStory.coverCaption || leadStory.title}
                              priority
                              sizes="(max-width: 1024px) 100vw, 44vw"
                            />
                          </div>
                          <div className="lead-text-col">
                            <div className="meta-line">
                              {showLeadBreakingLabel && (
                                <>
                                  <span className="breaking-label">Kilas</span>
                                  <span>{leadStory.category}</span>
                                  <span className="meta-dot" aria-hidden="true">·</span>
                                </>
                              )}
                              <span>{leadStory.location}</span>
                              <span className="meta-dot" aria-hidden="true">·</span>
                              <span className="tabular">{formatTimeWib(leadStory.publishedAt)} WIB</span>
                            </div>
                            <h1 className="headline-lead">{leadStory.title}</h1>
                            <p className="lead-deck">{leadStory.summary}</p>
                            <div className="meta-line lead-byline">
                              <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                                {leadStory.expert?.name ?? leadStory.author?.name ?? "Redaksi BRH"}
                              </strong>
                            </div>
                          </div>
                        </Link>
                      </article>

                      {featureStories.length > 0 && (
                        <div className="broadsheet-trio" aria-label="Pilihan utama">
                          {featureStories.map((article) => (
                            <article key={article.id} className="trio-cell">
                              <Link
                                href={article.isLiveBlog ? `/live/${article.slug}` : `/berita/${article.slug}`}
                                className="editorial-link story-link feature-item"
                              >
                                <div className="media-frame">
                                  <span
                                    className="glass-media-badge"
                                    data-tone={article.isLiveBlog ? "live" : undefined}
                                  >
                                    {article.isLiveBlog ? "LIVE" : article.category}
                                  </span>
                                  <NewsImage
                                    src={article.coverImage}
                                    alt={article.coverCaption || article.title}
                                    sizes="(max-width: 768px) 100vw, 24vw"
                                  />
                                </div>
                                <div className="meta-line">
                                  <span>{article.location}</span>
                                  <span className="meta-dot" aria-hidden="true">·</span>
                                  <span className="tabular">{formatTimeWib(article.publishedAt)} WIB</span>
                                </div>
                                <h2 className="headline-card">{article.title}</h2>
                                <p className="card-summary card-summary-clamp">{article.summary}</p>
                              </Link>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>

                    <aside className="broadsheet-rail" aria-label="Berita terkini dan terpopuler">
                      {latestWire.length > 0 && (
                        <div className="rail-section">
                          <div className="rail-band">
                            <h2 className="section-heading">Terkini</h2>
                            <Link href="/indeks" className="meta-line" style={{ color: "var(--accent-text)", fontWeight: 600 }}>
                              Indeks →
                            </Link>
                          </div>
                          <ol className="wire-list">
                            {latestWire.map((item) => (
                              <li key={item.id} className="wire-entry">
                                <Link
                                  href={item.isLiveBlog ? `/live/${item.slug}` : `/berita/${item.slug}`}
                                  className="editorial-link wire-entry-link"
                                >
                                  <span className="wire-timestamp tabular">{formatTimeWib(item.publishedAt)}</span>
                                  <div style={{ minWidth: 0 }}>
                                    <p className="headline-wire">{item.title}</p>
                                    <span className="meta-line">{item.category}</span>
                                  </div>
                                </Link>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {railExpertColumns.length > 0 && (
                        <div className="rail-section kolom-rail-section" aria-label="Kolom Pakar">
                          <div className="kolom-rail-head">
                            <h2 className="kolom-rail-title">
                              <span>Kolom</span>
                              <span className="kolom-rail-accent" aria-hidden="true" />
                            </h2>
                            <Link
                              href="/kolom"
                              className="kolom-rail-more"
                              aria-label="Lihat semua Kolom Pakar"
                            >
                              ›
                            </Link>
                          </div>
                          <ol className="kolom-rail-list">
                            {railExpertColumns.map((item) => (
                              <li key={item.id} className="kolom-rail-item">
                                <Link
                                  href={`/berita/${item.slug}`}
                                  className="editorial-link kolom-rail-link"
                                >
                                  <span className="kolom-avatar kolom-avatar-rail" aria-hidden="true">
                                    {item.expert?.avatarUrl ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={item.expert.avatarUrl}
                                        alt={item.expert.name}
                                        loading="lazy"
                                      />
                                    ) : (
                                      <span>{getInitials(item.expert?.name ?? "PK")}</span>
                                    )}
                                  </span>
                                  <div className="kolom-rail-copy">
                                    <div className="kolom-expert-name">
                                      {item.expert?.name ?? item.author?.name ?? "Pakar"}
                                    </div>
                                    <p className="kolom-article-title headline-wire">{item.title}</p>
                                    <time
                                      dateTime={item.publishedAt ?? item.updatedAt}
                                      className="kolom-article-date tabular"
                                    >
                                      {formatLongDateTimeWib(item.publishedAt ?? item.updatedAt)}
                                    </time>
                                  </div>
                                </Link>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {popularArticles.length > 0 && (
                        <div className="rail-section">
                          <div className="rail-band">
                            <h2 className="section-heading">Terpopuler</h2>
                          </div>
                          <ol className="popular-list">
                            {popularArticles.map((article, idx) => (
                              <li key={article.id} className="popular-row">
                                <Link href={`/berita/${article.slug}`} className="editorial-link popular-link">
                                  <span className="popular-num tabular">{String(idx + 1).padStart(2, "0")}</span>
                                  <div style={{ minWidth: 0 }}>
                                    <p className="headline-wire">{article.title}</p>
                                    <span className="meta-line">{article.category}</span>
                                  </div>
                                </Link>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {ads.SIDEBAR_RAIL && (
                        <div className="rail-section">
                          <AdSlotBanner campaign={ads.SIDEBAR_RAIL} />
                        </div>
                      )}
                    </aside>
                  </div>
                </section>
              );
            }

            if (sec.type === "SPECIAL_SERIES_BANNER" && specialSeries.length > 0) {
              const topSeries = specialSeries[0];
              return (
                <section key={sec.id} className="series-home-band" aria-label="Liputan khusus">
                  <div className="page-wrap">
                    <Link href={`/liputan-khusus/${topSeries.slug}`} className="series-banner-card editorial-link story-link">
                      <div className="series-banner-copy">
                        <span className="desk-tag" style={{ color: topSeries.accentColor }}>
                          Liputan Khusus · {topSeries.articleCount ?? 0} Bagian
                        </span>
                        <h2 className="headline-spotlight" style={{ margin: 0 }}>{topSeries.title}</h2>
                        <p className="card-summary" style={{ margin: 0 }}>{topSeries.summary}</p>
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--accent-text)", marginTop: 4 }}>
                          Baca seri →
                        </span>
                      </div>
                      {topSeries.coverImage && (
                        <div className="media-frame media-frame-wide" style={{ minHeight: 200 }}>
                          <NewsImage src={topSeries.coverImage} alt={topSeries.title} sizes="(max-width: 768px) 100vw, 44vw" />
                        </div>
                      )}
                    </Link>
                  </div>
                </section>
              );
            }

            if (sec.type === "EXPERT_COLUMN" && zone.items && zone.items.length > 0) {
              const useSplitLayout = zone.items.length >= 3;
              const leadColumn = zone.items[0];
              const secondaryColumns = useSplitLayout ? zone.items.slice(1) : zone.items;

              return (
                <section key={sec.id} className="zone-kolom-band" aria-label={sec.title || "Kolom Pakar"}>
                  <div className="page-wrap">
                    <div className="zone-section-head kolom-band-head">
                      <h2 className="kolom-band-title">
                        <span>{sec.title || "Kolom Pakar"}</span>
                        <span className="kolom-rail-accent" aria-hidden="true" />
                      </h2>
                      <Link
                        href="/kolom"
                        className="kolom-band-more"
                      >
                        Semua Kolom →
                      </Link>
                    </div>

                    {useSplitLayout ? (
                      <div className="kolom-band-split">
                        <article className="kolom-lead-col">
                          <Link href={`/berita/${leadColumn.slug}`} className="editorial-link story-link kolom-lead-link">
                            <div className="kolom-lead-author">
                              <span className="kolom-avatar kolom-avatar-lead" aria-hidden="true">
                                {leadColumn.expert?.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={leadColumn.expert.avatarUrl}
                                    alt={leadColumn.expert.name}
                                    loading="lazy"
                                  />
                                ) : (
                                  <span>{getInitials(leadColumn.expert?.name ?? "PK")}</span>
                                )}
                              </span>
                              <div className="kolom-lead-author-meta">
                                <div className="kolom-lead-expert-name">
                                  {leadColumn.expert?.name ?? leadColumn.author?.name ?? "Pakar"}
                                </div>
                                {(leadColumn.expert?.title || leadColumn.expert?.organization) && (
                                  <div className="kolom-expert-cred">
                                    {[leadColumn.expert.title, leadColumn.expert.organization]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </div>
                                )}
                              </div>
                            </div>

                            <h3 className="kolom-lead-title">{leadColumn.title}</h3>
                            <p className="card-summary card-summary-clamp kolom-lead-summary">
                              {leadColumn.summary}
                            </p>
                            <time
                              dateTime={leadColumn.publishedAt ?? leadColumn.updatedAt}
                              className="kolom-article-date tabular"
                            >
                              {formatLongDateTimeWib(leadColumn.publishedAt ?? leadColumn.updatedAt)}
                            </time>
                          </Link>
                        </article>

                        <div className="kolom-sub-grid">
                          {secondaryColumns.map((item) => (
                            <article key={item.id} className="kolom-sub-item">
                              <Link href={`/berita/${item.slug}`} className="editorial-link story-link kolom-sub-link">
                                <span className="kolom-avatar kolom-avatar-band" aria-hidden="true">
                                  {item.expert?.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={item.expert.avatarUrl} alt={item.expert.name} loading="lazy" />
                                  ) : (
                                    <span>{getInitials(item.expert?.name ?? "PK")}</span>
                                  )}
                                </span>
                                <div className="kolom-rail-copy">
                                  <div className="kolom-expert-name">
                                    {item.expert?.name ?? item.author?.name ?? "Pakar"}
                                  </div>
                                  <h3 className="kolom-sub-title">{item.title}</h3>
                                  <time
                                    dateTime={item.publishedAt ?? item.updatedAt}
                                    className="kolom-article-date tabular"
                                  >
                                    {formatLongDateTimeWib(item.publishedAt ?? item.updatedAt)}
                                  </time>
                                </div>
                              </Link>
                            </article>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="kolom-band-grid">
                        {secondaryColumns.map((item) => (
                          <article key={item.id} className="kolom-band-item">
                            <Link href={`/berita/${item.slug}`} className="editorial-link story-link kolom-rail-link">
                              <span className="kolom-avatar kolom-avatar-band" aria-hidden="true">
                                {item.expert?.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={item.expert.avatarUrl} alt={item.expert.name} loading="lazy" />
                                ) : (
                                  <span>{getInitials(item.expert?.name ?? "PK")}</span>
                                )}
                              </span>
                              <div className="kolom-rail-copy">
                                <div className="kolom-expert-name">
                                  {item.expert?.name ?? item.author?.name ?? "Pakar"}
                                </div>
                                <h3 className="kolom-sub-title">{item.title}</h3>
                                <time
                                  dateTime={item.publishedAt ?? item.updatedAt}
                                  className="kolom-article-date tabular"
                                >
                                  {formatLongDateTimeWib(item.publishedAt ?? item.updatedAt)}
                                </time>
                              </div>
                            </Link>
                          </article>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              );
            }

            if (sec.type === "SPOTLIGHT_DEEP_OPINION" && (zone.deepDive || zone.opinion)) {
              return (
                <section key={sec.id} className="zone-spotlight" aria-label={sec.title}>
                  <div className="page-wrap spotlight-grid">
                    {zone.deepDive && (
                      <article className="spotlight-deep">
                        <Link href={`/berita/${zone.deepDive.slug}`} className="editorial-link story-link spotlight-feature">
                          <div className="media-frame media-frame-wide">
                            <span className="glass-media-badge">Laporan Mendalam</span>
                            <NewsImage
                              src={zone.deepDive.coverImage}
                              alt={zone.deepDive.coverCaption || zone.deepDive.title}
                              sizes="(max-width: 1024px) 100vw, 34vw"
                            />
                          </div>
                          <div className="lead-text-col">
                            <div className="meta-line">
                              <span className="desk-tag">{zone.deepDive.category}</span>
                              <span className="meta-dot">·</span>
                              <span>{zone.deepDive.location}</span>
                            </div>
                            <h2 className="headline-spotlight">{zone.deepDive.title}</h2>
                            <p className="card-summary">{zone.deepDive.summary}</p>
                            <div className="meta-line">
                              <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                                {zone.deepDive.author?.name ?? "Redaksi BRH"}
                              </strong>
                            </div>
                          </div>
                        </Link>
                      </article>
                    )}

                    {zone.opinion && (
                      <aside className="spotlight-opinion" aria-label="Kolom opini">
                        <Link href={`/berita/${zone.opinion.slug}`} className="editorial-link opinion-plaque">
                          <span className="section-heading">
                            {zone.opinion.expert ? "Kolom Pakar" : "Kolom Opini"}
                          </span>
                          <h2 className="headline-opinion">{zone.opinion.title}</h2>
                          <p className="card-summary">{zone.opinion.summary}</p>
                          <div className="opinion-author">
                            {zone.opinion.expert && (
                              <span className="kolom-avatar kolom-avatar-xs" aria-hidden="true">
                                {zone.opinion.expert.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={zone.opinion.expert.avatarUrl} alt={zone.opinion.expert.name} />
                                ) : (
                                  <span>{getInitials(zone.opinion.expert.name)}</span>
                                )}
                              </span>
                            )}
                            <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                              {zone.opinion.expert?.name ?? zone.opinion.author?.name ?? "Redaksi"}
                            </strong>
                            <span className="meta-dot">·</span>
                            <span>
                              {zone.opinion.expert?.title || zone.opinion.author?.jobTitle || "Kolumnis"}
                            </span>
                          </div>
                        </Link>
                      </aside>
                    )}
                  </div>
                </section>
              );
            }

            if ((sec.type === "INDEX_FEED" || sec.type === "CATEGORY_CLUSTER") && zone.items && zone.items.length > 0) {
              return (
                <section key={sec.id} className="zone-index" aria-label={sec.title}>
                  <div className="page-wrap">
                    <div className="zone-section-head">
                      <h2 className="section-heading">{sec.title}</h2>
                      <Link
                        href={sec.categorySlug ? `/rubrik/${sec.categorySlug}` : "/indeks"}
                        style={{ fontSize: 13, fontWeight: 600, color: "var(--accent-text)" }}
                      >
                        Lihat semua →
                      </Link>
                    </div>
                    <div className="index-grid-2">
                      {zone.items.map((article) => (
                        <article key={article.id}>
                          <Link href={`/berita/${article.slug}`} className="editorial-link story-link index-row">
                            <div className="index-copy">
                              <div className="meta-line">
                                <span className="desk-tag">
                                  {article.expert ? `Kolom · ${article.expert.name}` : article.category}
                                </span>
                                <span className="meta-dot">·</span>
                                <span className="tabular">{formatTimeWib(article.publishedAt)} WIB</span>
                              </div>
                              <h3 className="headline-row">{article.title}</h3>
                              <p className="card-summary card-summary-clamp">{article.summary}</p>
                            </div>
                            {article.expert && !article.coverImage ? (
                              <div className="index-thumb index-thumb-expert">
                                <span className="kolom-avatar kolom-avatar-index" aria-hidden="true">
                                  {article.expert.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={article.expert.avatarUrl} alt={article.expert.name} loading="lazy" />
                                  ) : (
                                    <span>{getInitials(article.expert.name)}</span>
                                  )}
                                </span>
                              </div>
                            ) : (
                              <div className="index-thumb">
                                <NewsImage
                                  src={article.coverImage}
                                  alt={article.coverCaption || article.title}
                                  sizes="156px"
                                />
                              </div>
                            )}
                          </Link>
                        </article>
                      ))}
                    </div>
                  </div>
                </section>
              );
            }

            if (sec.type === "DAILY_BRIEFING" && briefing.length > 0) {
              return (
                <section key={sec.id} className="zone-briefing" aria-label={sec.title}>
                  <div className="page-wrap">
                    <div className="zone-section-head">
                      <h2 className="section-heading">{sec.title}</h2>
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
              );
            }

            if (sec.type === "NEWSLETTER_BAND" && settings.features.newsletterEnabled) {
              return (
                <div key={sec.id} className="page-wrap">
                  <NewsletterInlineBox />
                </div>
              );
            }

            if (sec.type === "AD_BANNER" && ads.INDEX_NATIVE) {
              return (
                <div key={sec.id} className="page-wrap">
                  <AdSlotBanner campaign={ads.INDEX_NATIVE} />
                </div>
              );
            }

            return null;
          })
        )}
      </div>
    </PortalChrome>
  );
}
