"use client";

import { useMemo } from "react";
import { SmartLink as Link } from "./SmartLink";
import type {
  AdCampaignItem,
  Article,
  BriefingPoint,
  HomepageLayoutData,
  SiteSettingsBundle,
  SpecialSeriesItem,
} from "@/lib/news-types";
import { formatEditionDateWib, formatLongDateTimeWib, formatTimeWib, getInitials } from "@/lib/format";
import { allocateHomepageContent } from "@/lib/homepage-allocation";
import { NewsImage } from "./NewsImage";
import { AdSlotBanner, NewsletterInlineBox } from "./ReaderWidgets";
import { IconRadio } from "./Icons";

function resolveStoryMedia(article: Article): {
  src: string;
  isPortrait: boolean;
  useMonogram: boolean;
} {
  if (article.coverImage?.trim()) {
    return { src: article.coverImage.trim(), isPortrait: false, useMonogram: false };
  }
  if (article.expert?.avatarUrl?.trim()) {
    return { src: article.expert.avatarUrl.trim(), isPortrait: true, useMonogram: false };
  }
  if (article.expert) {
    return { src: "", isPortrait: false, useMonogram: true };
  }
  return { src: "", isPortrait: false, useMonogram: false };
}

interface PortalViewProps {
  articles: Article[];
  expertColumns?: Article[];
  briefing: BriefingPoint[];
  settings: SiteSettingsBundle;
  layout: HomepageLayoutData;
  specialSeries: SpecialSeriesItem[];
  ads: Record<string, AdCampaignItem | null>;
}

export function PortalView({
  articles,
  expertColumns = [],
  briefing,
  settings,
  layout,
  specialSeries,
  ads,
}: PortalViewProps) {
  const showArticleAuthor = settings.features.showArticleAuthor === true;
  const publishedArticles = useMemo(() => {
    return articles
      .filter((art) => art.status === "PUBLISHED")
      .sort((a, b) => {
        const ta = new Date(a.publishedAt ?? a.updatedAt).getTime();
        const tb = new Date(b.publishedAt ?? b.updatedAt).getTime();
        return tb - ta;
      });
  }, [articles]);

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

  // Compute balanced, deduplicated article allocation across ordered enabled homepage sections
  const {
    renderedZones,
    activeVerticalExpert,
    firstIndexZoneId,
    dockExpertInIndexRail,
    railExpertColumns,
    railExpertTitle,
    leadId,
    latestWire,
    popularArticles,
  } = useMemo(
    () =>
      allocateHomepageContent({
        publishedArticles,
        expertColumns,
        sections: layout.sections,
      }),
    [publishedArticles, expertColumns, layout.sections],
  );

  const showBreakingRibbon = Boolean(breakingState && breakingState.id !== leadId);
  const announcement = layout.announcementConfig;
  const showAnnouncement = Boolean(
    announcement?.enabled &&
      announcement.text.trim() &&
      (!announcement.expiresAt || new Date(announcement.expiresAt) > new Date()),
  );

  return (
    <div className="portal-stack">
      {showAnnouncement && announcement && (
        <div className="announcement-bar" data-tone={announcement.tone}>
          <div className="page-wrap announcement-bar-inner">
            {announcement.href ? (
              <Link href={announcement.href} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
                {announcement.text}
              </Link>
            ) : (
              <span>{announcement.text}</span>
            )}
          </div>
        </div>
      )}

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
            <Link href="/redaksi" prefetchStrategy="none" className="btn-raised">
              Buka Ruang Redaksi
            </Link>
          </div>
        ) : (
          renderedZones.map((zone) => {
            const { sec } = zone;

            if (sec.type === "BROADSHEET_HERO" && zone.lead) {
              const leadStory = zone.lead;
              const leadMedia = resolveStoryMedia(leadStory);
              const featureStories = zone.features ?? [];
              const showLeadBreakingLabel = leadStory.isBreaking && !leadStory.isLiveBlog;
              const hasBroadsheetRail =
                latestWire.length > 0 ||
                railExpertColumns.length > 0 ||
                popularArticles.length > 0 ||
                Boolean(ads.SIDEBAR_RAIL);
              return (
                <section key={sec.id} className="zone-broadsheet" aria-label={sec.title}>
                  <div
                    className="broadsheet-shell"
                    data-no-rail={!hasBroadsheetRail ? "true" : undefined}
                  >
                    <div className="broadsheet-main">
                      <article className="broadsheet-lead">
                        <Link
                          href={leadStory.isLiveBlog ? `/live/${leadStory.slug}` : `/berita/${leadStory.slug}`}
                          className="editorial-link story-link lead-header-stack"
                        >
                          <div
                            className={
                              leadMedia.useMonogram
                                ? "media-frame media-frame-lead media-frame-monogram"
                                : "media-frame media-frame-lead"
                            }
                          >
                            {!showLeadBreakingLabel && (
                              <span
                                className="glass-media-badge"
                                data-tone={leadStory.isLiveBlog ? "live" : undefined}
                              >
                                {leadStory.isLiveBlog && <span className="live-media-dot" aria-hidden="true" />}
                                {leadStory.isLiveBlog ? "Liputan Langsung" : leadStory.category}
                              </span>
                            )}
                            {leadMedia.useMonogram && leadStory.expert ? (
                              <span className="kolom-avatar kolom-avatar-profile" aria-hidden="true">
                                <span>{getInitials(leadStory.expert.name)}</span>
                              </span>
                            ) : (
                              <NewsImage
                                src={leadMedia.src}
                                alt={leadStory.coverCaption || leadStory.title}
                                priority
                                sizes="(max-width: 1024px) 100vw, 44vw"
                                className={leadMedia.isPortrait ? "media-img media-img-portrait" : "media-img"}
                              />
                            )}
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
                            {(leadStory.expert?.name || showArticleAuthor) && (
                              <div className="meta-line lead-byline">
                                <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                                  {leadStory.expert?.name ?? leadStory.author?.name ?? "Redaksi BRH"}
                                </strong>
                              </div>
                            )}
                          </div>
                        </Link>
                      </article>

                      {featureStories.length > 0 && (
                        <div
                          className="broadsheet-trio"
                          data-count={featureStories.length}
                          aria-label="Pilihan utama"
                        >
                          {featureStories.map((article) => {
                            const media = resolveStoryMedia(article);
                            return (
                              <article key={article.id} className="trio-cell">
                                <Link
                                  href={article.isLiveBlog ? `/live/${article.slug}` : `/berita/${article.slug}`}
                                  className="editorial-link story-link feature-item"
                                >
                                  <div
                                    className={
                                      media.useMonogram
                                        ? "media-frame media-frame-monogram"
                                        : "media-frame"
                                    }
                                  >
                                    <span
                                      className="glass-media-badge"
                                      data-tone={article.isLiveBlog ? "live" : undefined}
                                    >
                                      {article.isLiveBlog ? "LIVE" : article.category}
                                    </span>
                                    {media.useMonogram && article.expert ? (
                                      <span className="kolom-avatar kolom-avatar-feed" aria-hidden="true">
                                        <span>{getInitials(article.expert.name)}</span>
                                      </span>
                                    ) : (
                                      <NewsImage
                                        src={media.src}
                                        alt={article.coverCaption || article.title}
                                        sizes="(max-width: 768px) 100vw, 24vw"
                                        className={media.isPortrait ? "media-img media-img-portrait" : "media-img"}
                                      />
                                    )}
                                  </div>
                                  <div className="meta-line">
                                    <span>{article.location}</span>
                                    <span className="meta-dot" aria-hidden="true">·</span>
                                    <span className="tabular">{formatTimeWib(article.publishedAt)} WIB</span>
                                  </div>
                                  <h2 className="headline-card">{article.title}</h2>
                                  <p className="card-summary card-summary-clamp">{article.summary}</p>
                                  {(article.expert?.name || showArticleAuthor) && (
                                    <div className="meta-line trio-byline">
                                      <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                                        {article.expert?.name ?? article.author?.name ?? "Redaksi BRH"}
                                      </strong>
                                    </div>
                                  )}
                                </Link>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {hasBroadsheetRail && (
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
                        <div className="rail-section kolom-rail-section" aria-label={railExpertTitle}>
                          <div className="kolom-rail-head">
                            <h2 className="kolom-rail-title">
                              <span>{railExpertTitle}</span>
                              <span className="kolom-rail-accent" aria-hidden="true" />
                            </h2>
                            <Link
                              href="/kolom"
                              className="kolom-rail-more-link"
                              aria-label="Lihat semua Kolom Pakar"
                            >
                              <span>Semua</span>
                              <span aria-hidden="true">›</span>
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
                                      {item.expert?.name ?? (showArticleAuthor ? item.author?.name : null) ?? "Pakar"}
                                    </div>
                                    <p className="kolom-rail-headline">{item.title}</p>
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
                    )}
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

            if (sec.type === "EXPERT_COLUMN") {
              // Rendered exclusively as a vertical right-side rail (docked beside Indeks Berita or in broadsheet-rail)
              return null;
            }

            if (sec.type === "SPOTLIGHT_DEEP_OPINION" && (zone.deepDive || zone.opinion)) {
              const isSingleSpotlight = !(zone.deepDive && zone.opinion);
              const opinionMedia = zone.opinion ? resolveStoryMedia(zone.opinion) : null;
              const renderSoloOpinionFeature = Boolean(
                !zone.deepDive && zone.opinion && opinionMedia?.src,
              );
              return (
                <section key={sec.id} className="zone-spotlight" aria-label={sec.title}>
                  <div
                    className="page-wrap spotlight-grid"
                    data-single={isSingleSpotlight ? "true" : undefined}
                  >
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
                            {showArticleAuthor && (
                              <div className="meta-line">
                                <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                                  {zone.deepDive.author?.name ?? "Redaksi BRH"}
                                </strong>
                              </div>
                            )}
                          </div>
                        </Link>
                      </article>
                    )}

                    {zone.opinion && renderSoloOpinionFeature && opinionMedia ? (
                      <article className="spotlight-deep">
                        <Link href={`/berita/${zone.opinion.slug}`} className="editorial-link story-link spotlight-feature">
                          <div className="media-frame media-frame-wide">
                            <span className="glass-media-badge">
                              {zone.opinion.expert ? "Kolom Pakar" : "Kolom Opini"}
                            </span>
                            <NewsImage
                              src={opinionMedia.src}
                              alt={zone.opinion.coverCaption || zone.opinion.title}
                              sizes="(max-width: 1024px) 100vw, 44vw"
                              className={opinionMedia.isPortrait ? "media-img media-img-portrait" : "media-img"}
                            />
                          </div>
                          <div className="lead-text-col">
                            <div className="meta-line">
                              <span className="desk-tag">
                                {zone.opinion.expert ? "Kolom Pakar" : zone.opinion.category}
                              </span>
                              <span className="meta-dot">·</span>
                              <span>{zone.opinion.location}</span>
                              <span className="meta-dot">·</span>
                              <span className="tabular">{formatTimeWib(zone.opinion.publishedAt)} WIB</span>
                            </div>
                            <h2 className="headline-spotlight">{zone.opinion.title}</h2>
                            <p className="card-summary">{zone.opinion.summary}</p>
                            {(zone.opinion.expert || showArticleAuthor) && (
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
                            )}
                          </div>
                        </Link>
                      </article>
                    ) : (
                      zone.opinion && (
                        <aside className="spotlight-opinion" aria-label="Kolom opini">
                          <Link href={`/berita/${zone.opinion.slug}`} className="editorial-link opinion-plaque">
                            <span className="section-heading">
                              {zone.opinion.expert ? "Kolom Pakar" : "Kolom Opini"}
                            </span>
                            <h2 className="headline-opinion">{zone.opinion.title}</h2>
                            <p className="card-summary">{zone.opinion.summary}</p>
                            {(zone.opinion.expert || showArticleAuthor) && (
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
                            )}
                          </Link>
                        </aside>
                      )
                    )}
                  </div>
                </section>
              );
            }

            if ((sec.type === "INDEX_FEED" || sec.type === "CATEGORY_CLUSTER") && zone.items && zone.items.length > 0) {
              const showRightKolomRail =
                sec.type === "INDEX_FEED" &&
                sec.id === firstIndexZoneId &&
                dockExpertInIndexRail &&
                activeVerticalExpert;

              const indexContent = (
                <>
                  <div className="zone-section-head">
                    <h2 className="section-heading">{sec.title}</h2>
                    <Link
                      href={sec.categorySlug ? `/rubrik/${sec.categorySlug}` : "/indeks"}
                      style={{ fontSize: 13, fontWeight: 600, color: "var(--accent-text)" }}
                    >
                      Lihat semua →
                    </Link>
                  </div>
                  <div
                    className="index-grid-2"
                    data-count={zone.items.length}
                  >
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
                </>
              );

              if (showRightKolomRail) {
                return (
                  <section key={sec.id} className="zone-index zone-index-with-rail" aria-label={sec.title}>
                    <div className="index-rail-shell">
                      <div className="index-main-col">{indexContent}</div>
                      <aside
                        className="index-kolom-rail"
                        aria-label={activeVerticalExpert.title}
                      >
                        <div className="index-kolom-sticky">
                          <div className="kolom-rail-head">
                            <h2 className="kolom-rail-title">
                              <span>{activeVerticalExpert.title}</span>
                              <span className="kolom-rail-accent" aria-hidden="true" />
                            </h2>
                            <Link
                              href="/kolom"
                              className="kolom-rail-more-link"
                              aria-label="Lihat semua Kolom Pakar"
                            >
                              <span>Semua</span>
                              <span aria-hidden="true">›</span>
                            </Link>
                          </div>
                          <ol className="kolom-rail-list">
                            {activeVerticalExpert.items.map((item) => (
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
                                      {item.expert?.name ?? (showArticleAuthor ? item.author?.name : null) ?? "Pakar"}
                                    </div>
                                    <p className="kolom-rail-headline">{item.title}</p>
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
                      </aside>
                    </div>
                  </section>
                );
              }

              return (
                <section key={sec.id} className="zone-index" aria-label={sec.title}>
                  <div className="page-wrap">{indexContent}</div>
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
  );
}
