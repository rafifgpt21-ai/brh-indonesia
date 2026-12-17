"use client";

import { useEffect, useMemo, useState } from "react";
import { SmartLink as Link } from "./SmartLink";
import {
  FORMAT_LABELS,
  type AdCampaignItem,
  type Article,
  type EditorAccount,
  type LiveBlogEntryItem,
  type SiteSettingsBundle,
} from "@/lib/news-types";
import { canEditArticle } from "@/lib/permissions";
import { formatShortDateWib, formatTimeWib, getInitials, slugify } from "@/lib/format";
import { resolvePublicMediaUrl } from "@/lib/media-url";
import { READER_THEME_EVENT } from "./PortalChrome";
import { NewsImage } from "./NewsImage";
import { ArticleContent, extractHeadingsFromBlocks } from "./ArticleContent";
import {
  AdSlotBanner,
  ArticleAnalyticsBeacon,
  ArticleAudioPlayer,
  ArticleCommentsSection,
  ArticleReactionsBar,
  hasReaderSessionHint,
  NewsletterInlineBox,
} from "./ReaderWidgets";
import {
  IconBookmark,
  IconCheck,
  IconLink,
  IconMoon,
  IconPen,
  IconPrinter,
  IconRadio,
  IconShare,
  IconSun,
} from "./Icons";

interface ArticleDetailViewProps {
  article: Article | null;
  relatedArticles: Article[];
  liveEntries?: LiveBlogEntryItem[];
  reactions?: Record<string, number>;
  initialCommentCount?: number;
  ads?: Record<string, AdCampaignItem | null>;
  settings?: SiteSettingsBundle;
  editable?: boolean;
  isAuthenticated?: boolean;
}

const CORRECTION_LABELS: Record<string, string> = {
  UPDATE: "Pembaruan",
  CORRECTION: "Ralat / Koreksi",
  RIGHT_OF_REPLY: "Hak Jawab (Dewan Pers)",
};

const COAUTHOR_LABELS: Record<string, string> = {
  CO_AUTHOR: "Ko-Penulis",
  REPORTER: "Reporter",
  PHOTOGRAPHER: "Fotografer",
  FACT_CHECKER: "Pemeriksa Fakta",
};

const EDITOR_ME_CACHE_TTL_MS = 600_000;
let cachedEditorMe: {
  at: number;
  authenticated: boolean;
  account: EditorAccount | null;
} | null = null;
let inflightEditorMe: Promise<{
  authenticated: boolean;
  account: EditorAccount | null;
}> | null = null;

async function fetchEditorMeCached(): Promise<{
  authenticated: boolean;
  account: EditorAccount | null;
}> {
  if (cachedEditorMe && Date.now() - cachedEditorMe.at < EDITOR_ME_CACHE_TTL_MS) {
    return { authenticated: cachedEditorMe.authenticated, account: cachedEditorMe.account };
  }
  if (!inflightEditorMe) {
    inflightEditorMe = fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { authenticated?: boolean; account?: EditorAccount | null } | null) => {
        const result = {
          authenticated: Boolean(d?.authenticated),
          account: d?.account ?? null,
        };
        cachedEditorMe = { at: Date.now(), ...result };
        return result;
      })
      .catch(() => ({ authenticated: false, account: null }))
      .finally(() => {
        inflightEditorMe = null;
      });
  }
  return inflightEditorMe;
}

export function ArticleDetailView({
  article,
  relatedArticles,
  liveEntries = [],
  reactions = {},
  initialCommentCount,
  ads = {},
  settings,
  editable = false,
  isAuthenticated = false,
}: ArticleDetailViewProps) {
  const [textScale, setTextScale] = useState<"sm" | "md" | "lg">("md");
  const [theme, setTheme] = useState<"light" | "dark" | "sepia">("light");
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [liveItems, setLiveItems] = useState<LiveBlogEntryItem[]>(liveEntries);
  const [canEdit, setCanEdit] = useState(editable);

  // Lazily check editor edit permissions ONLY if editor hint cookie is present (zero overhead for normal readers)
  useEffect(() => {
    if (isAuthenticated && editable) return;
    if (!article) return;
    let active = true;
    const hasEditorHint =
      typeof document !== "undefined" &&
      document.cookie.split(";").some((c) => c.trim().startsWith("brhid_editor=1"));
    if (!hasEditorHint) return;
    void fetchEditorMeCached().then((d) => {
      if (!active) return;
      if (d.authenticated && d.account) {
        setCanEdit(canEditArticle(d.account, article));
      }
    });
    return () => {
      active = false;
    };
  }, [article, editable, isAuthenticated]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedTheme = window.localStorage.getItem("brhid_reader_theme");
        if (savedTheme === "dark" || savedTheme === "sepia" || savedTheme === "light") {
          setTheme(savedTheme);
          document.documentElement.dataset.readerTheme = savedTheme;
        }
        const savedScale = window.localStorage.getItem("brhid_text_scale");
        if (savedScale === "sm" || savedScale === "md" || savedScale === "lg") {
          setTextScale(savedScale);
        }
        if (article?.id) {
          const rawBm = window.localStorage.getItem("brhid_bookmarks");
          if (rawBm) {
            const list = JSON.parse(rawBm) as Array<{ id: string }>;
            setBookmarked(list.some((item) => item.id === article.id));
          }
        }
      } catch {}
    });

    const onThemeSync = (event: Event) => {
      const next = (event as CustomEvent<"light" | "dark" | "sepia">).detail;
      if (next === "light" || next === "dark" || next === "sepia") {
        setTheme(next);
      }
    };
    window.addEventListener(READER_THEME_EVENT, onThemeSync);

    return () => {
      active = false;
      window.removeEventListener(READER_THEME_EVENT, onThemeSync);
    };
  }, [article?.id]);

  // View tracking is consolidated into <ArticleAnalyticsBeacon /> (POST /api/analytics)
  // to eliminate duplicate heavy GET /api/articles/[id]?trackView=1 requests on every read.

  // Visibility-aware adaptive Live Blog polling (pauses in hidden tabs, backs off 30s -> 45s -> 60s when idle)
  useEffect(() => {
    if (!article?.isLiveBlog || article.liveBlogStatus !== "LIVE") return;
    let active = true;
    let stopped = false;
    let timerId: number | null = null;
    let idleStreak = 0;
    let lastSignature = `${liveEntries.length}:${liveEntries[0]?.id ?? ""}`;
    let lastCheckedAt = Date.now();

    const nextDelayMs = () => {
      if (idleStreak <= 1) return 30_000;
      if (idleStreak === 2) return 45_000;
      return 60_000;
    };

    const scheduleNext = () => {
      if (!active || stopped) return;
      if (timerId !== null) window.clearTimeout(timerId);
      if (document.visibilityState !== "visible") return;
      timerId = window.setTimeout(() => {
        void pollNow();
      }, nextDelayMs());
    };

    const pollNow = async () => {
      if (!active || stopped || document.visibilityState !== "visible") return;
      lastCheckedAt = Date.now();
      try {
        const res = await fetch(`/api/articles/${encodeURIComponent(article.id)}/live`);
        if (res.ok) {
          const d = (await res.json()) as {
            ok?: boolean;
            article?: { liveBlogStatus?: string };
            entries?: LiveBlogEntryItem[];
          };
          if (!active) return;
          if (d.ok && Array.isArray(d.entries)) {
            const sig = `${d.entries.length}:${d.entries[0]?.id ?? ""}`;
            if (sig !== lastSignature) {
              lastSignature = sig;
              idleStreak = 0;
              setLiveItems(d.entries);
            } else {
              idleStreak = Math.min(4, idleStreak + 1);
            }
          }
          if (d.article?.liveBlogStatus && d.article.liveBlogStatus !== "LIVE") {
            stopped = true;
            return;
          }
        }
      } catch {}
      scheduleNext();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !stopped) {
        if (Date.now() - lastCheckedAt >= 30_000) {
          void pollNow();
        } else {
          scheduleNext();
        }
      } else if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    scheduleNext();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [article?.id, article?.isLiveBlog, article?.liveBlogStatus, liveEntries]);

  useEffect(() => {
    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        setProgress(100);
        return;
      }
      const ratio = Math.min(100, Math.max(0, Math.round((window.scrollY / scrollable) * 100)));
      setProgress(ratio);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const headings = useMemo(
    () => (article ? extractHeadingsFromBlocks(article.blocks, article.content) : []),
    [article],
  );

  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "sepia" : "light";
    setTheme(next);
    document.documentElement.dataset.readerTheme = next;
    try {
      window.localStorage.setItem("brhid_reader_theme", next);
    } catch {}
    window.dispatchEvent(new CustomEvent(READER_THEME_EVENT, { detail: next }));
  };

  const changeScale = (s: "sm" | "md" | "lg") => {
    setTextScale(s);
    try {
      window.localStorage.setItem("brhid_text_scale", s);
    } catch {}
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!article) return;
    const next = !bookmarked;
    setBookmarked(next);
    try {
      const raw = window.localStorage.getItem("brhid_bookmarks");
      const list: Array<{ id: string; slug: string; title: string; category: string; savedAt: string }> =
        raw ? JSON.parse(raw) : [];
      const updated = next
        ? [
            {
              id: article.id,
              slug: article.slug,
              title: article.title,
              category: article.category,
              savedAt: new Date().toISOString(),
            },
            ...list.filter((i) => i.id !== article.id),
          ]
        : list.filter((i) => i.id !== article.id);
      window.localStorage.setItem("brhid_bookmarks", JSON.stringify(updated.slice(0, 100)));
    } catch {}
    if (hasReaderSessionHint()) {
      void fetch("/api/reader/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bookmark", articleId: article.id }),
      }).catch(() => {});
    }
  };

  const handleNativeShare = async () => {
    if (!article) return;
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: article.title, url }).catch(() => {});
    } else {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(`${article.title}\n${url}`)}`,
        "_blank",
        "noopener,noreferrer",
      );
    }
  };

  if (!article) {
    return (
      <div className="page-wrap" style={{ paddingBlock: 72, textAlign: "center" }}>
        <h1 className="headline-card" style={{ marginBottom: 10 }}>
          Artikel tidak ditemukan
        </h1>
        <p className="card-summary" style={{ marginBottom: 20 }}>
          Naskah ini mungkin sudah dihapus atau belum diterbitkan.
        </p>
        <Link href="/" className="btn-raised">
          Kembali ke beranda
        </Link>
      </div>
    );
  }

  const categorySlug = article.categorySlug || slugify(article.category);
  const pinnedLive = liveItems.filter((e) => e.isPinned);
  const features = settings?.features;
  const showArticleAuthor = features?.showArticleAuthor === true;
  const showArticleTakeaways = features?.showArticleTakeaways === true;
  const expert = article.expert ?? null;

  const formatLabel = article.format !== "STANDARD" ? FORMAT_LABELS[article.format] : "";
  const showFormatTag = Boolean(
    !expert &&
      formatLabel &&
      formatLabel.trim().toLowerCase() !== article.category.trim().toLowerCase(),
  );
  const hasTakeaways = Boolean(
    showArticleTakeaways && article.keyTakeaways && article.keyTakeaways.length > 0,
  );
  const hasToc = article.format === "DEEP_DIVE" && headings.length >= 2;
  const hasRail = hasTakeaways || hasToc;
  const hasAudioTts = features?.audioTts !== false && article.status !== "RETRACTED";
  const hasNativeAudioFile = Boolean(article.audioUrl);

  return (
    <>
      {article.status === "PUBLISHED" && <ArticleAnalyticsBeacon articleId={article.id} />}

      <div className="reading-progress-hairline" aria-hidden="true">
        <div className="reading-progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <div className="page-wrap article-canvas">
        <div className="article-layout" data-has-rail={hasRail ? "true" : undefined}>
          <article className="article-measure">
            {article.status !== "PUBLISHED" && article.status !== "RETRACTED" && (
              <div className="inline-banner" style={{ marginBottom: 20 }}>
                <span>
                  Pratinjau naskah ({article.status === "IN_REVIEW" ? "Menunggu Review" : article.status === "SCHEDULED" ? "Dijadwalkan" : article.status === "ARCHIVED" ? "Arsip" : "Draf"}) — belum tayang di beranda publik.
                </span>
              </div>
            )}

            {article.status === "RETRACTED" && (
              <div className="retraction-box" role="alert">
                <strong style={{ display: "block", marginBottom: 6 }}>Pernyataan Pencabutan Berita (Dewan Pers)</strong>
                <p style={{ margin: 0, fontSize: 14, lineHeight: "22px" }}>
                  {article.retractionReason || "Berita ini telah dicabut oleh Redaksi sesuai Pedoman Pemberitaan Media Siber."}
                </p>
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div className="meta-line" style={{ flexWrap: "wrap" }}>
                {article.isLiveBlog && (
                  <>
                    <span className="live-badge">
                      <IconRadio size={12} />
                      <span>{article.liveBlogStatus === "LIVE" ? "Liputan Langsung" : "Arsip Liputan"}</span>
                    </span>
                    <span className="meta-dot" aria-hidden="true">·</span>
                  </>
                )}
                {expert ? (
                  <>
                    <Link href="/kolom" className="desk-tag">
                      Kolom Pakar
                    </Link>
                    {article.category.trim().toLowerCase() !== "opini" && (
                      <>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <Link href={`/rubrik/${categorySlug}`}>{article.category}</Link>
                      </>
                    )}
                  </>
                ) : (
                  <Link href={`/rubrik/${categorySlug}`} className="desk-tag">
                    {article.category}
                  </Link>
                )}
                {showFormatTag && (
                  <>
                    <span className="meta-dot" aria-hidden="true">·</span>
                    <span style={{ fontWeight: 600 }}>{formatLabel}</span>
                  </>
                )}
                {article.location && (
                  <>
                    <span className="meta-dot" aria-hidden="true">·</span>
                    <span>{article.location}</span>
                  </>
                )}
                <span className="meta-dot" aria-hidden="true">·</span>
                <time dateTime={article.publishedAt ?? article.updatedAt} className="tabular">
                  {formatShortDateWib(article.publishedAt ?? article.updatedAt)}
                </time>
              </div>

              {canEdit && (
                <Link href={`/redaksi?edit=${article.id}`} prefetchStrategy="none" className="btn-raised btn-compact">
                  <IconPen size={14} />
                  <span>Sunting</span>
                </Link>
              )}
            </div>

            {article.isSponsored && (
              <div style={{ marginTop: 10 }}>
                <span className="sponsor-disclosure">
                  Advertorial · Didukung oleh {article.sponsorName || "Mitra BRH"}
                </span>
              </div>
            )}

            <h1 className="article-title">{article.title}</h1>
            <p className="article-lead">{article.summary}</p>

            <div className="article-byline-bar">
              <div className="meta-line" style={{ gap: 10, flexWrap: "wrap" }}>
                {expert ? (
                  <>
                    {expert.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={resolvePublicMediaUrl(expert.avatarUrl)} alt={expert.name} className="avatar-img-xs" loading="lazy" decoding="async" />
                    ) : (
                      <span className="avatar-badge" aria-hidden="true">
                        {getInitials(expert.name)}
                      </span>
                    )}
                    <Link
                      href={`/kolom/${expert.slug}`}
                      style={{ color: "var(--text-primary)", fontWeight: 600 }}
                    >
                      {expert.name}
                    </Link>
                    {expert.title && (
                      <>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span>{expert.title}</span>
                      </>
                    )}
                    {showArticleAuthor && (article.reviewedBy?.name || article.author?.name) && (
                      <>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span>Editor: {article.reviewedBy?.name ?? article.author?.name}</span>
                      </>
                    )}
                  </>
                ) : showArticleAuthor ? (
                  <>
                    {article.author?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={resolvePublicMediaUrl(article.author.avatarUrl)} alt={article.author.name} className="avatar-img-xs" loading="lazy" decoding="async" />
                    ) : (
                      <span className="avatar-badge" aria-hidden="true">
                        {getInitials(article.author?.name ?? "BRH")}
                      </span>
                    )}
                    {article.author?.username ? (
                      <Link
                        href={`/penulis/${article.author.username}`}
                        style={{ color: "var(--text-primary)", fontWeight: 600 }}
                      >
                        {article.author.name}
                      </Link>
                    ) : (
                      <strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                        {article.author?.name ?? "Redaksi BRH"}
                      </strong>
                    )}
                    {article.coAuthors &&
                      article.coAuthors.map((ca) =>
                        ca.account ? (
                          <span key={ca.id} style={{ fontSize: 12 }}>
                            · {COAUTHOR_LABELS[ca.role] ?? ca.role}:{" "}
                            {ca.account.username ? (
                              <Link href={`/penulis/${ca.account.username}`}>{ca.account.name}</Link>
                            ) : (
                              ca.account.name
                            )}
                          </span>
                        ) : null,
                      )}
                    {article.reviewedBy && article.reviewedBy.id !== article.author?.id && (
                      <>
                        <span className="meta-dot" aria-hidden="true">·</span>
                        <span>Editor: {article.reviewedBy.name}</span>
                      </>
                    )}
                  </>
                ) : null}
                {(expert || showArticleAuthor) && (
                  <span className="meta-dot" aria-hidden="true">·</span>
                )}
                <span className="tabular">{article.readMinutes} menit baca</span>
              </div>

              {/* Compact inline TTS directly on the byline row (zero wasted 820px box!) */}
              {hasAudioTts && !hasNativeAudioFile && (
                <ArticleAudioPlayer
                  title={article.title}
                  plainText={article.content || article.summary}
                />
              )}
            </div>

            {hasAudioTts && hasNativeAudioFile && (
              <div style={{ marginTop: 16 }}>
                <ArticleAudioPlayer
                  title={article.title}
                  plainText={article.content || article.summary}
                  audioUrl={article.audioUrl}
                />
              </div>
            )}

            {article.status !== "RETRACTED" && (
              <>
                {Boolean(article.coverImage) && (
                  <figure className="article-figure">
                    <div className="media-frame media-frame-wide">
                      <NewsImage
                        src={article.coverImage}
                        alt={article.coverCaption || article.title}
                        priority
                        sizes="(max-width: 1024px) 100vw, 820px"
                      />
                    </div>
                    {(article.coverCaption || article.coverCredit) && (
                      <figcaption className="article-figcaption">
                        <span>{article.coverCaption}</span>
                        <span>{article.coverCredit}</span>
                      </figcaption>
                    )}
                  </figure>
                )}

              {/* Dewan Pers Corrections / Right of Reply Transparency Box */}
              {article.corrections && article.corrections.length > 0 && (
                <aside className="correction-box" aria-label="Riwayat ralat dan hak jawab">
                  <strong style={{ display: "block", marginBottom: 8 }}>
                    Catatan Redaksi — Ralat, Pembaruan &amp; Hak Jawab
                  </strong>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {article.corrections.map((c) => (
                      <div key={c.id}>
                        <span style={{ fontWeight: 600, color: "var(--status-warning)" }}>
                          [{CORRECTION_LABELS[c.type] ?? c.type}]
                        </span>{" "}
                        <span style={{ color: "var(--text-muted)" }} className="tabular">
                          {formatShortDateWib(c.createdAt)} —
                        </span>{" "}
                        <span>{c.summary}</span>
                        {c.linkedArticleSlug && (
                          <span>
                            {" "}
                            <Link
                              href={`/berita/${c.linkedArticleSlug}`}
                              style={{ color: "var(--accent-text)", fontWeight: 600, textDecoration: "underline" }}
                            >
                              Baca naskah lengkap: {c.linkedArticleTitle || "Hak Jawab"}
                            </Link>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </aside>
              )}

              {/* Live Blog Stream if article is a Live Blog */}
              {article.isLiveBlog && (
                <section aria-label="Pembaruan liputan langsung" style={{ margin: "24px 0" }}>
                  {pinnedLive.length > 0 && (
                    <div className="takeaways-box">
                      <h2 className="takeaways-title">Poin Utama Tersemat</h2>
                      <ul className="takeaways-list">
                        {pinnedLive.map((item) => (
                          <li key={item.id}>
                            <strong className="tabular">{formatTimeWib(item.createdAt)} WIB</strong> —{" "}
                            {item.title ? <strong>{item.title}: </strong> : null}
                            {item.content}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <h2 className="section-heading" style={{ margin: 0 }}>
                      Linimasa Liputan ({liveItems.length})
                    </h2>
                    {article.liveBlogStatus === "LIVE" && (
                      <span style={{ fontSize: 12, color: "var(--accent-text)", fontWeight: 600 }}>
                        ● Diperbarui otomatis
                      </span>
                    )}
                  </div>

                  {liveItems.length === 0 ? (
                    <p style={{ fontSize: 14, color: "var(--text-muted)" }}>
                      Menunggu pembaruan pertama dari wartawan di lapangan.
                    </p>
                  ) : (
                    liveItems.map((entry) => (
                      <div key={entry.id} className="live-entry-card" data-pinned={entry.isPinned ? "true" : undefined}>
                        <div className="meta-line" style={{ marginBottom: 6 }}>
                          <strong className="tabular" style={{ color: "var(--accent-text)" }}>
                            {formatTimeWib(entry.createdAt)} WIB
                          </strong>
                          <span className="meta-dot">·</span>
                          <span>{showArticleAuthor ? (entry.author?.name ?? "Tim Liputan") : "Tim Liputan"}</span>
                          {entry.isPinned && (
                            <>
                              <span className="meta-dot">·</span>
                              <span style={{ fontWeight: 600 }}>Tersemat</span>
                            </>
                          )}
                        </div>
                        {entry.title && <h3 style={{ margin: "0 0 6px", fontSize: 18 }}>{entry.title}</h3>}
                        <p style={{ margin: 0, fontSize: 15, lineHeight: "24px", whiteSpace: "pre-line" }}>
                          {entry.content}
                        </p>
                        {entry.blocks.length > 0 && (
                          <div style={{ marginTop: 12 }}>
                            <ArticleContent content="" blocks={entry.blocks} scale="sm" />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>
              )}

              {expert ? (
                <div className="expert-article-flow">
                  <figure className="expert-lead-portrait">
                    <Link href={`/kolom/${expert.slug}`} className="expert-lead-link">
                      <span className="expert-lead-avatar">
                        {expert.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={resolvePublicMediaUrl(expert.avatarUrl)} alt={expert.name} decoding="async" />
                        ) : (
                          <span className="expert-lead-initials">{getInitials(expert.name)}</span>
                        )}
                      </span>
                      <figcaption className="expert-lead-caption">
                        <strong>{expert.name}</strong>
                        {expert.title && <span>{expert.title}</span>}
                      </figcaption>
                    </Link>
                  </figure>
                  <ArticleContent
                    content={article.content}
                    blocks={article.blocks}
                    scale={textScale}
                    articleTitle={article.title}
                    inArticleAd={ads.IN_ARTICLE ?? null}
                  />
                </div>
              ) : (
                <ArticleContent
                  content={article.content}
                  blocks={article.blocks}
                  scale={textScale}
                  articleTitle={article.title}
                  inArticleAd={ads.IN_ARTICLE ?? null}
                />
              )}

              {article.aiDisclosure && (
                <div className="ai-disclosure-note">
                  <strong>Transparansi Teknologi:</strong> {article.aiDisclosure}
                </div>
              )}

              <AdSlotBanner campaign={ads.ARTICLE_BOTTOM ?? null} />

              <ArticleReactionsBar
                articleId={article.id}
                articleSlug={article.slug}
                articleTitle={article.title}
                articleCategory={article.category}
                initialReactions={reactions}
                reactionsEnabled={features?.reactionsEnabled !== false}
                hideShareSave
              />
            </>
          )}

          {expert ? (
            <div className="author-bio-card">
              <Link href={`/kolom/${expert.slug}`} style={{ flexShrink: 0 }}>
                {expert.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolvePublicMediaUrl(expert.avatarUrl)}
                    alt={expert.name}
                    className="avatar-img-sm"
                    loading="lazy"
                    decoding="async"
                    style={{ width: 52, height: 52 }}
                  />
                ) : (
                  <span className="avatar-badge" style={{ width: 52, height: 52, fontSize: 16 }}>
                    {getInitials(expert.name)}
                  </span>
                )}
              </Link>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <Link href={`/kolom/${expert.slug}`} style={{ fontWeight: 600, fontSize: 15 }}>
                    {expert.name}
                  </Link>
                  <Link
                    href={`/kolom/${expert.slug}`}
                    style={{ fontSize: 12, fontWeight: 600, color: "var(--accent-text)" }}
                  >
                    Semua kolom →
                  </Link>
                </div>
                {(expert.title || expert.organization || expert.expertise) && (
                  <div className="field-hint" style={{ marginBottom: 4 }}>
                    {[expert.title, expert.organization, expert.expertise].filter(Boolean).join(" · ")}
                  </div>
                )}
                {expert.bio && (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: "20px" }}>
                    {expert.bio}
                  </p>
                )}
              </div>
            </div>
          ) : showArticleAuthor && article.author ? (
            <div className="author-bio-card">
              {article.author.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={resolvePublicMediaUrl(article.author.avatarUrl)} alt={article.author.name} className="avatar-img-sm" loading="lazy" decoding="async" />
              ) : (
                <span className="avatar-badge" style={{ width: 38, height: 38, fontSize: 13 }}>
                  {getInitials(article.author.name)}
                </span>
              )}
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {article.author.username ? (
                    <Link href={`/penulis/${article.author.username}`} style={{ fontWeight: 600, fontSize: 14 }}>
                      {article.author.name}
                    </Link>
                  ) : (
                    <strong style={{ fontSize: 14 }}>{article.author.name}</strong>
                  )}
                  {article.author.ukwLevel && (
                    <span className="sponsor-disclosure" style={{ fontSize: 11 }}>
                      UKW {article.author.ukwLevel}
                    </span>
                  )}
                </div>
                <div className="field-hint" style={{ marginBottom: 4 }}>
                  {article.author.jobTitle} · {article.author.desk}
                </div>
                {article.author.bio && (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: "20px" }}>
                    {article.author.bio}
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {article.tags.length > 0 && (
            <div className="article-tags" aria-label="Topik terkait">
              {article.tags.map((tag) => (
                <Link key={tag} href={`/topik/${slugify(tag)}`} className="tag-link">
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {features?.supporterEnabled && (
            <aside className="newsletter-inline-card" style={{ borderLeft: "3px solid var(--accent-primary)" }}>
              <strong style={{ display: "block", fontSize: 15, marginBottom: 4 }}>
                {features.supporterTitle}
              </strong>
              <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
                {features.supporterDescription}
              </p>
              {features.supporterPaymentUrl ? (
                <a
                  href={features.supporterPaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  Dukung Redaksi
                </a>
              ) : (
                <Link href="/tentang" className="btn-raised">
                  Pelajari Independensi Kami
                </Link>
              )}
            </aside>
          )}

          {features?.newsletterEnabled !== false && <NewsletterInlineBox />}

          {features?.commentsEnabled !== false && article.status === "PUBLISHED" && (
            <ArticleCommentsSection
              articleId={article.id}
              allowComments={article.allowComments !== false}
              initialCommentCount={initialCommentCount}
            />
          )}
          </article>

          {hasRail && (
            <aside className="article-rail" aria-label="Ringkasan dan navigasi artikel">
              {hasTakeaways && article.keyTakeaways && (
                <div className="article-rail-block">
                  <div className="takeaways-box">
                    <h2 className="takeaways-title">Intisari 30 Detik</h2>
                    <ul className="takeaways-list">
                      {article.keyTakeaways.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {hasToc && (
                <nav className="article-rail-block" aria-label="Daftar isi artikel">
                  <h2 className="section-heading">Daftar Isi</h2>
                  <ol className="article-toc-list">
                    {headings.map((h) => (
                      <li key={h.id}>
                        <a href={`#${h.id}`}>{h.text}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}
            </aside>
          )}
        </div>
      </div>

      {relatedArticles.length > 0 && (
        <section className="related-band" aria-label="Baca juga">
          <div className="page-wrap">
            <div className="zone-section-head">
              <h2 className="section-heading">Baca Juga</h2>
            </div>
            <div className="related-grid-3">
              {relatedArticles.map((item) => (
                <article key={item.id} className="related-cell">
                  <Link href={`/berita/${item.slug}`} className="editorial-link story-link feature-item">
                    <div className="media-frame">
                      <span className="glass-media-badge">
                        {item.expert ? "Kolom Pakar" : item.category}
                      </span>
                      <NewsImage
                        src={item.coverImage || item.expert?.avatarUrl || ""}
                        alt={item.coverCaption || item.title}
                        sizes="(max-width: 768px) 100vw, 31vw"
                      />
                    </div>
                    <div className="meta-line">
                      <span>{item.location}</span>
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

      {/* Floating Frosted Glass Reader Dock (Text & photos visibly blur beneath it) */}
      <aside className="reader-floating-dock" aria-label="Kontrol membaca cepat">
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
              onClick={() => changeScale(size.id)}
            >
              {size.label}
            </button>
          ))}
        </div>

        <span className="reader-dock-sep" aria-hidden="true" />

        {features?.readerThemeToggle !== false && (
          <button
            type="button"
            className="btn-ghost btn-icon btn-compact"
            onClick={cycleTheme}
            title={`Mode baca: ${theme === "light" ? "Terang" : theme === "dark" ? "Gelap" : "Sepia"}`}
            aria-label="Ubah mode baca"
          >
            {theme === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>
        )}

        <button
          type="button"
          className="btn-ghost btn-icon btn-compact"
          data-selected={bookmarked ? "true" : undefined}
          onClick={() => void handleToggleBookmark()}
          title={bookmarked ? "Tersimpan di daftar baca" : "Simpan untuk dibaca nanti"}
          aria-label={bookmarked ? "Hapus dari daftar baca" : "Simpan artikel"}
          aria-pressed={bookmarked}
        >
          {bookmarked ? <IconCheck size={15} /> : <IconBookmark size={15} />}
        </button>

        <button
          type="button"
          className="btn-ghost btn-icon btn-compact"
          onClick={() => void handleCopyLink()}
          title={copied ? "Tautan tersalin" : "Salin tautan"}
          aria-label="Salin tautan artikel"
        >
          {copied ? <IconCheck size={15} /> : <IconLink size={15} />}
        </button>

        <button
          type="button"
          className="btn-ghost btn-icon btn-compact"
          onClick={() => void handleNativeShare()}
          title="Bagikan artikel"
          aria-label="Bagikan artikel"
        >
          <IconShare size={15} />
        </button>

        <button
          type="button"
          className="btn-ghost btn-icon btn-compact desktop-only"
          onClick={() => window.print()}
          title="Cetak artikel"
          aria-label="Cetak artikel"
        >
          <IconPrinter size={15} />
        </button>
      </aside>
    </>
  );
}
