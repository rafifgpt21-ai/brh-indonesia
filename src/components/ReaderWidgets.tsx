"use client";

import { useEffect, useRef, useState } from "react";
import { SmartLink as Link } from "./SmartLink";
import type { AdCampaignItem, CommentItem, PollItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { resolvePublicMediaUrl } from "@/lib/media-url";
import {
  IconBookmark,
  IconCheck,
  IconClose,
  IconDownload,
  IconMail,
  IconPause,
  IconPlay,
  IconShare,
  IconVolume,
} from "./Icons";

export function hasReaderSessionHint(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim().startsWith("brhid_reader=1"));
}

/* ==========================================================================
   Coalesced Client Telemetry Queues (Analytics + Ad Impressions)
   Batches multi-article / multi-slot events into 1 Beacon per session exit
   (cuts serverless invocations & DB round-trips by 10x–50x without data loss).
   ========================================================================== */

type TrafficSource = "search" | "discover" | "social" | "direct" | "newsletter";

interface QueuedAnalyticsEvent {
  articleId: string;
  countView: boolean;
  completed: boolean;
  readSeconds: number;
  source: TrafficSource;
}

const BOT_UA_RE =
  /bot|crawler|spider|slurp|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|preview|headless|lighthouse|pagespeed|curl|wget|python-requests/i;
const SESSION_VIEW_DEDUP_MS = 30 * 60_000;
const ANALYTICS_FLUSH_THRESHOLD = 8;
const AD_FLUSH_THRESHOLD = 6;

const analyticsQueue: QueuedAnalyticsEvent[] = [];
const adImpressionQueue = new Map<string, number>();
const seenAdSessions = new Set<string>();
let globalFlushListenersAttached = false;

function isAutomatedClient(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return true;
  if (navigator.webdriver) return true;
  if (BOT_UA_RE.test(navigator.userAgent || "")) return true;
  const vis = document.visibilityState as string;
  if (vis === "prerender") return true;
  return false;
}

function sendBeaconJson(url: string, payload: unknown): void {
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const ok = navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      if (ok) return;
    }
  } catch {}
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

function flushAnalyticsQueue(): void {
  if (analyticsQueue.length === 0) return;
  const batch = analyticsQueue.splice(0, 25);
  sendBeaconJson("/api/analytics", { events: batch });
}

function flushAdImpressionQueue(): void {
  if (adImpressionQueue.size === 0) return;
  const items = Array.from(adImpressionQueue.entries()).map(([campaignId, count]) => ({
    campaignId,
    count,
  }));
  adImpressionQueue.clear();
  sendBeaconJson("/api/ads", { action: "batch_impressions", items });
}

function ensureGlobalTelemetryFlushers(): void {
  if (globalFlushListenersAttached || typeof window === "undefined") return;
  globalFlushListenersAttached = true;
  const flushAll = () => {
    flushAnalyticsQueue();
    flushAdImpressionQueue();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushAll();
  });
  window.addEventListener("pagehide", flushAll);
}

function enqueueAnalyticsEvent(ev: QueuedAnalyticsEvent): void {
  ensureGlobalTelemetryFlushers();
  const existing = analyticsQueue.find((item) => item.articleId === ev.articleId);
  if (existing) {
    existing.countView = existing.countView || ev.countView;
    existing.completed = existing.completed || ev.completed;
    existing.readSeconds = Math.min(1800, existing.readSeconds + ev.readSeconds);
  } else {
    analyticsQueue.push(ev);
  }
  if (analyticsQueue.length >= ANALYTICS_FLUSH_THRESHOLD) {
    flushAnalyticsQueue();
  }
}

function enqueueAdImpression(campaignId: string): void {
  if (seenAdSessions.has(campaignId)) return;
  seenAdSessions.add(campaignId);
  ensureGlobalTelemetryFlushers();
  adImpressionQueue.set(campaignId, (adImpressionQueue.get(campaignId) ?? 0) + 1);
  if (adImpressionQueue.size >= AD_FLUSH_THRESHOLD) {
    flushAdImpressionQueue();
  }
}

/* 1. Zero-CLS Viewable Ad Slot Banner (IAB 50% >= 1s viewable + batched impressions) */
export function AdSlotBanner({ campaign }: { campaign: AdCampaignItem | null | undefined }) {
  const slotRef = useRef<HTMLElement>(null);
  const trackedRef = useRef(false);

  useEffect(() => {
    if (!campaign || trackedRef.current || isAutomatedClient()) return;
    const el = slotRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let dwellTimer: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5);
        if (visible && !trackedRef.current && dwellTimer === null) {
          dwellTimer = window.setTimeout(() => {
            dwellTimer = null;
            if (!trackedRef.current && document.visibilityState === "visible") {
              trackedRef.current = true;
              enqueueAdImpression(campaign.id);
              observer.disconnect();
            }
          }, 1000);
        } else if (!visible && dwellTimer !== null) {
          window.clearTimeout(dwellTimer);
          dwellTimer = null;
        }
      },
      { threshold: [0.5] },
    );
    observer.observe(el);

    return () => {
      if (dwellTimer !== null) window.clearTimeout(dwellTimer);
      observer.disconnect();
    };
  }, [campaign]);

  if (!campaign) return null;

  const handleClick = () => {
    sendBeaconJson("/api/ads", { action: "click", campaignId: campaign.id });
  };

  if (campaign.kind === "PROGRAMMATIC_ID" && campaign.programmaticUnitId) {
    return (
      <aside ref={slotRef} className="ad-slot-frame" aria-label="Ruang iklan">
        <span className="ad-slot-label">Iklan</span>
        <div
          data-ad-unit={campaign.programmaticUnitId}
          style={{ minHeight: 90, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--text-muted)" }}
        >
          Ruang Iklan Mitra ({campaign.advertiser || campaign.name})
        </div>
      </aside>
    );
  }

  const rawImgSrc = campaign.desktopImageUrl || campaign.mobileImageUrl;
  const imgSrc = rawImgSrc ? resolvePublicMediaUrl(rawImgSrc) : "";
  if (!imgSrc && !campaign.targetUrl) return null;

  return (
    <aside ref={slotRef} className="ad-slot-frame" aria-label="Iklan sponsor">
      <span className="ad-slot-label">
        {campaign.kind === "NATIVE_SPONSOR" ? `Sponsor · ${campaign.advertiser || "Mitra"}` : "Iklan"}
      </span>
      <a
        href={campaign.targetUrl || "#"}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={handleClick}
        style={{ display: "inline-block", maxWidth: "100%" }}
      >
        {imgSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imgSrc}
            alt={campaign.altText || campaign.name}
            style={{ maxHeight: 220, margin: "0 auto" }}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div style={{ padding: "12px 18px", fontWeight: 600 }}>{campaign.name}</div>
        )}
      </a>
    </aside>
  );
}

/* 2. Article Audio / Text-to-Speech Player */
export function ArticleAudioPlayer({
  title,
  plainText,
  audioUrl,
}: {
  title: string;
  plainText: string;
  audioUrl?: string | null;
}) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState<1 | 1.25 | 1.5>(1);
  const [ttsSupported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window,
  );
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (audioUrl) {
    return (
      <div className="audio-player-bar" role="region" aria-label="Dengarkan berita">
        <IconVolume size={15} />
        <strong style={{ fontSize: 12.5 }}>Dengarkan Berita</strong>
        <audio
          ref={audioRef}
          controls
          preload="none"
          src={resolvePublicMediaUrl(audioUrl)}
          style={{ width: "min(100%, 360px)", minWidth: 0, height: 34 }}
        />
      </div>
    );
  }

  if (!ttsSupported) return null;

  const toggleSpeak = () => {
    if (playing) {
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${title}. ${plainText.slice(0, 6000)}`);
    utterance.lang = "id-ID";
    utterance.rate = rate;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : 1;
    setRate(next);
    if (playing) {
      window.speechSynthesis.cancel();
      setPlaying(false);
    }
  };

  return (
    <div className="audio-player-bar" role="region" aria-label="Dengarkan berita">
      <button type="button" className="btn-raised btn-compact" onClick={toggleSpeak}>
        {playing ? <IconPause size={14} /> : <IconPlay size={14} />}
        <span>{playing ? "Hentikan" : "Dengarkan Berita"}</span>
      </button>
      <button
        type="button"
        className="btn-ghost btn-compact tabular"
        onClick={cycleRate}
        title="Ubah kecepatan suara"
        aria-label={`Kecepatan suara ${rate} kali`}
      >
        {rate}×
      </button>
    </div>
  );
}

/* 3. Quote Card Image Generator Modal (1080x1350 PNG for WhatsApp Status / IG Story) */
export function QuoteCardModal({
  quote,
  source,
  articleTitle,
  siteName = "BRH Indonesia",
  onClose,
}: {
  quote: string;
  source?: string;
  articleTitle: string;
  siteName?: string;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [readyUrl, setReadyUrl] = useState<string>("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Matte slate editorial card
    ctx.fillStyle = "#eceff3";
    ctx.fillRect(0, 0, 1080, 1350);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(60, 60, 960, 1230);
    ctx.fillStyle = "#bf091c";
    ctx.fillRect(60, 60, 960, 16);

    // Header
    ctx.fillStyle = "#bf091c";
    ctx.font = "700 36px sans-serif";
    ctx.fillText(siteName.toUpperCase(), 120, 165);

    ctx.fillStyle = "#475569";
    ctx.font = "400 24px sans-serif";
    ctx.fillText("KUTIPAN PILIHAN", 120, 208);

    // Quote text wrap
    ctx.fillStyle = "#1e293b";
    ctx.font = "600 50px Georgia, serif";
    const words = `“${quote}”`.split(/\s+/);
    let line = "";
    let y = 340;
    const maxWidth = 840;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, 120, y);
        line = word;
        y += 72;
        if (y > 960) break;
      } else {
        line = test;
      }
    }
    if (line && y <= 980) ctx.fillText(line, 120, y);

    // Source
    if (source) {
      ctx.fillStyle = "#bf091c";
      ctx.font = "600 30px sans-serif";
      ctx.fillText(`— ${source}`, 120, Math.min(1070, y + 90));
    }

    // Footer divider & title
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(120, 1130, 840, 2);
    ctx.fillStyle = "#475569";
    ctx.font = "400 24px sans-serif";
    ctx.fillText(articleTitle.slice(0, 74), 120, 1185);
    ctx.fillStyle = "#64748b";
    ctx.font = "600 22px sans-serif";
    ctx.fillText("brhindonesia.com · Membaca Peristiwa, Memahami Dunia.", 120, 1230);

    setReadyUrl(canvas.toDataURL("image/png"));
  }, [quote, source, articleTitle, siteName]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan kartu kutipan"
      className="quote-modal-backdrop"
      onClick={onClose}
    >
      <div
        className="quote-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <strong style={{ fontSize: 15 }}>Kartu Kutipan (WhatsApp / IG Story)</strong>
          <button type="button" className="btn-ghost btn-icon" onClick={onClose} aria-label="Tutup">
            <IconClose size={16} />
          </button>
        </div>
        <canvas ref={canvasRef} style={{ width: "100%", height: "auto", borderRadius: 11, border: "1px solid var(--seam)" }} />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Tutup
          </button>
          {readyUrl && (
            <a
              href={readyUrl}
              download="kutipan-brh-indonesia.png"
              className="btn-primary"
            >
              <IconDownload size={15} />
              <span>Unduh Gambar</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* 4. Bookmark & Reactions Bar */
export function ArticleReactionsBar({
  articleId,
  articleSlug,
  articleTitle,
  articleCategory,
  initialReactions,
  reactionsEnabled = true,
  hideShareSave = false,
}: {
  articleId: string;
  articleSlug: string;
  articleTitle: string;
  articleCategory: string;
  initialReactions: Record<string, number>;
  reactionsEnabled?: boolean;
  hideShareSave?: boolean;
}) {
  const [counts, setCounts] = useState(initialReactions);
  const [reacted, setReacted] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem("brhid_bookmarks");
        if (raw) {
          const list = JSON.parse(raw) as Array<{ id: string }>;
          setSaved(list.some((item) => item.id === articleId));
        }
        const prevReact = window.localStorage.getItem(`brhid_react_${articleId}`);
        if (prevReact) setReacted(prevReact);
      } catch {}
    });
    return () => {
      active = false;
    };
  }, [articleId]);

  const toggleBookmark = async () => {
    const next = !saved;
    setSaved(next);
    try {
      const raw = window.localStorage.getItem("brhid_bookmarks");
      const list: Array<{ id: string; slug: string; title: string; category: string; savedAt: string }> =
        raw ? JSON.parse(raw) : [];
      const updated = next
        ? [{ id: articleId, slug: articleSlug, title: articleTitle, category: articleCategory, savedAt: new Date().toISOString() }, ...list.filter((i) => i.id !== articleId)]
        : list.filter((i) => i.id !== articleId);
      window.localStorage.setItem("brhid_bookmarks", JSON.stringify(updated.slice(0, 100)));
    } catch {}
    // Only sync to ReaderAccount API when logged-in reader hint cookie is present (0 wasted 401s!)
    if (hasReaderSessionHint()) {
      void fetch("/api/reader/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bookmark", articleId }),
      }).catch(() => {});
    }
  };

  const handleReact = async (type: "INFORMATIVE" | "IMPORTANT" | "INSPIRING") => {
    if (reacted) return;
    setReacted(type);
    setCounts((prev) => ({ ...prev, [type]: (prev[type] ?? 0) + 1 }));
    try {
      window.localStorage.setItem(`brhid_react_${articleId}`, type);
    } catch {}
    void fetch("/api/reactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId, reactionType: type }),
    }).catch(() => {});
  };

  const handleNativeShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: articleTitle, url }).catch(() => {});
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${articleTitle}\n${url}`)}`, "_blank", "noopener,noreferrer");
    }
  };

  if (!reactionsEnabled && hideShareSave) return null;

  return (
    <div className="reactions-bar">
      {reactionsEnabled ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              { id: "INFORMATIVE", label: "Informatif" },
              { id: "IMPORTANT", label: "Penting" },
              { id: "INSPIRING", label: "Menggugah" },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              className={reacted === r.id ? "btn-raised btn-compact" : "btn-ghost btn-compact"}
              onClick={() => void handleReact(r.id)}
              disabled={Boolean(reacted)}
              aria-pressed={reacted === r.id}
            >
              <span>{r.label}</span>
              <span className="tabular" style={{ opacity: 0.72 }}>
                {counts[r.id] ?? 0}
              </span>
            </button>
          ))}
        </div>
      ) : <span />}

      {!hideShareSave && (
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className={saved ? "btn-raised btn-compact" : "btn-ghost btn-compact"}
            onClick={() => void toggleBookmark()}
            aria-pressed={saved}
          >
            {saved ? <IconCheck size={14} /> : <IconBookmark size={14} />}
            <span>{saved ? "Tersimpan" : "Simpan"}</span>
          </button>
          <button type="button" className="btn-ghost btn-compact" onClick={() => void handleNativeShare()}>
            <IconShare size={14} />
            <span>Bagikan</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* 5. Lazy-Loaded CDN-Cached Poll Block Widget */
export function PollBlockWidget({ pollId }: { pollId: string }) {
  const [poll, setPoll] = useState<PollItem | null>(null);
  const [busy, setBusy] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pollId) return;
    let active = true;
    let fetched = false;

    const load = () => {
      if (fetched) return;
      fetched = true;
      void fetch(`/api/polls?id=${encodeURIComponent(pollId)}`)
        .then((r) => r.json())
        .then((d: { ok?: boolean; poll?: PollItem }) => {
          if (!active || !d.ok || !d.poll) return;
          let localVote: string | null = null;
          try {
            localVote = window.localStorage.getItem(`brhid_poll_${pollId}`);
          } catch {}
          setPoll({
            ...d.poll,
            userVotedOptionId: d.poll.userVotedOptionId ?? localVote,
          });
        })
        .catch(() => {});
    };

    const el = hostRef.current;
    if (typeof IntersectionObserver === "undefined" || !el) {
      load();
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(el);

    return () => {
      active = false;
      observer.disconnect();
    };
  }, [pollId]);

  if (!poll) return <div ref={hostRef} aria-hidden="true" style={{ minHeight: 1 }} />;

  const vote = async (optionId: string) => {
    if (!poll.active || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "vote", pollId: poll.id, optionId }),
      });
      const data = (await res.json()) as { ok?: boolean; poll?: PollItem };
      if (data.ok && data.poll) {
        try {
          window.localStorage.setItem(`brhid_poll_${poll.id}`, optionId);
        } catch {}
        setPoll(data.poll);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="poll-card" aria-label="Jajak pendapat pembaca">
      <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--accent-text)", marginBottom: 6 }}>
        Jajak Pendapat Pembaca
      </div>
      <h3 style={{ margin: "0 0 10px", fontSize: 17, fontWeight: 600 }}>{poll.question}</h3>
      {poll.options.map((opt) => {
        const pct = poll.totalVotes > 0 ? Math.round(((opt.votes ?? 0) / poll.totalVotes) * 100) : 0;
        const chosen = poll.userVotedOptionId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            className="poll-option-btn"
            disabled={!poll.active || busy}
            onClick={() => void vote(opt.id)}
            style={chosen ? { borderColor: "var(--accent-primary)" } : undefined}
          >
            {poll.userVotedOptionId && (
              <span className="poll-option-bar" style={{ width: `${pct}%` }} aria-hidden="true" />
            )}
            <span style={{ position: "relative", fontWeight: chosen ? 600 : 400 }}>{opt.label}</span>
            {poll.userVotedOptionId && (
              <span className="tabular" style={{ position: "relative", fontSize: 13, fontWeight: 600 }}>
                {pct}%
              </span>
            )}
          </button>
        );
      })}
      <div style={{ marginTop: 10, fontSize: 12, color: "var(--text-muted)" }} className="tabular">
        {poll.totalVotes} suara · {poll.active ? "Aktif" : "Ditutup"}
      </div>
    </aside>
  );
}

/* 6. Inline Newsletter Subscription Box */
export function NewsletterInlineBox({
  compact = false,
  open = false,
}: {
  compact?: boolean;
  open?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("busy");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "subscribe", email: email.trim(), channels: ["daily"] }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setMsg(data.error ?? "Gagal mendaftar buletin.");
        return;
      }
      setStatus("done");
      setMsg(data.message ?? "Berhasil berlangganan buletin harian.");
      setEmail("");
    } catch {
      setStatus("error");
      setMsg("Koneksi gagal. Coba lagi.");
    }
  };

  return (
    <section
      className="newsletter-inline-card"
      data-open={open ? "true" : undefined}
      aria-label="Berlangganan buletin harian"
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <IconMail size={16} />
        <strong style={{ fontSize: compact ? 14 : 16 }}>Buletin Ringkasan Pagi BRH</strong>
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
        Ringkasan berita pilihan redaksi ke email Anda setiap pagi.
      </p>
      {status === "done" ? (
        <div style={{ fontSize: 13, color: "var(--status-success)", fontWeight: 600 }}>{msg}</div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input
            type="email"
            required
            className="well-input"
            style={{ flex: "1 1 220px", minHeight: 38 }}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            aria-label="Alamat email buletin"
          />
          <button type="submit" className="btn-primary" disabled={status === "busy"}>
            {status === "busy" ? "Mendaftar..." : "Langganan"}
          </button>
        </form>
      )}
      {status === "error" && (
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--status-danger)" }}>{msg}</p>
      )}
    </section>
  );
}

/* 7. Moderated Comments Section (Zero-Fetch when initialCommentCount === 0!) */
export function ArticleCommentsSection({
  articleId,
  allowComments,
  initialCommentCount,
}: {
  articleId: string;
  allowComments: boolean;
  initialCommentCount?: number;
}) {
  const hasKnownZero = initialCommentCount === 0;
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(!hasKnownZero);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // Skip API call completely when SSR confirms 0 approved comments; otherwise lazy-fetch on scroll
  useEffect(() => {
    if (hasKnownZero) return;
    let active = true;
    let fetched = false;

    const load = () => {
      if (fetched) return;
      fetched = true;
      void fetch(`/api/comments?articleId=${encodeURIComponent(articleId)}`)
        .then((r) => r.json())
        .then((d: { ok?: boolean; comments?: CommentItem[] }) => {
          if (!active) return;
          if (d.ok && Array.isArray(d.comments)) setComments(d.comments);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingComments(false);
        });
    };

    const el = sectionRef.current;
    if (typeof IntersectionObserver === "undefined" || !el) {
      load();
      return () => {
        active = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(el);

    return () => {
      active = false;
      observer.disconnect();
    };
  }, [articleId, hasKnownZero]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId, authorName: name.trim(), body: body.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        comment?: CommentItem;
        pendingModeration?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice(data.error ?? "Gagal mengirim komentar.");
        return;
      }
      if (data.pendingModeration) {
        setNotice("Komentar Anda telah diterima dan menunggu moderasi redaksi sebelum tampil.");
      } else if (data.comment) {
        setComments((prev) => [data.comment!, ...prev]);
        setNotice("Komentar Anda berhasil ditayangkan.");
      }
      setBody("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={sectionRef} className="comments-section" aria-label="Tanggapan pembaca">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h2 className="section-heading" style={{ margin: 0 }}>
          Tanggapan Pembaca {!loadingComments ? `(${comments.length})` : ""}
        </h2>
        <Link href="/hak-jawab" style={{ fontSize: 12, color: "var(--accent-text)" }}>
          Ajukan Koreksi / Hak Jawab
        </Link>
      </div>

      {allowComments ? (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
          <input
            type="text"
            required
            className="well-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama Anda"
            aria-label="Nama komentator"
          />
          <textarea
            required
            rows={3}
            className="well-textarea"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Tulis tanggapan yang santun dan relevan..."
            aria-label="Isi komentar"
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Dimoderasi sesuai Pedoman Media Siber.
            </span>
            <button type="submit" className="btn-raised" disabled={busy}>
              {busy ? "Mengirim..." : "Kirim Tanggapan"}
            </button>
          </div>
          {notice && <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{notice}</div>}
        </form>
      ) : (
        <p style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Kolom tanggapan ditutup untuk artikel ini.
        </p>
      )}

      {loadingComments ? (
        <div style={{ display: "grid", gap: 10 }} aria-busy="true" aria-label="Memuat tanggapan pembaca">
          {[0, 1].map((i) => (
            <div key={i} className="comment-card" style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <div className="portal-skel" style={{ width: 120, height: 13, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: 84, height: 12, borderRadius: 6 }} />
              </div>
              <div className="portal-skel" style={{ width: "92%", height: 14, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "68%", height: 14, borderRadius: 6 }} />
            </div>
          ))}
        </div>
      ) : comments.length > 0 ? (
        <div>
          {comments.map((c) => (
            <div key={c.id} className="comment-card">
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                <strong>{c.authorName}</strong>
                <span style={{ color: "var(--text-muted)" }}>{formatShortDateWib(c.createdAt)}</span>
              </div>
              <p style={{ margin: 0, fontSize: 14, lineHeight: "21px", color: "var(--text-secondary)" }}>{c.body}</p>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/* 8. Coalesced Session-Batched Read-Depth & Engagement Analytics Beacon */
export function ArticleAnalyticsBeacon({ articleId }: { articleId: string }) {
  useEffect(() => {
    if (isAutomatedClient()) return;
    ensureGlobalTelemetryFlushers();

    let visibleAccumMs = 0;
    let visibleSince: number | null = document.visibilityState === "visible" ? Date.now() : null;
    let completed = false;
    let committed = false;

    const ref = document.referrer.toLowerCase();
    const source: TrafficSource = ref.includes("google.")
      ? ref.includes("discover")
        ? "discover"
        : "search"
      : ref.includes("t.co") || ref.includes("facebook") || ref.includes("instagram") || ref.includes("whatsapp")
        ? "social"
        : window.location.search.includes("utm_medium=newsletter")
          ? "newsletter"
          : "direct";

    const getVisibleSeconds = () => {
      const running = visibleSince !== null ? Date.now() - visibleSince : 0;
      return Math.min(1800, Math.round((visibleAccumMs + running) / 1000));
    };

    const shouldCountView = (): boolean => {
      try {
        const key = `brhid_seen_art_${articleId}`;
        const prev = Number(window.sessionStorage.getItem(key) || "0");
        const now = Date.now();
        if (prev && now - prev < SESSION_VIEW_DEDUP_MS) return false;
        window.sessionStorage.setItem(key, String(now));
        return true;
      } catch {
        return true;
      }
    };

    const commitToQueue = () => {
      if (committed) return;
      const secs = getVisibleSeconds();
      // Ignore accidental taps / instant bounces < 2 seconds of real visible time
      if (secs < 2 && !completed) return;
      committed = true;
      const countView = shouldCountView();
      if (!countView && !completed && secs < 4) return;
      enqueueAnalyticsEvent({
        articleId,
        countView,
        completed,
        readSeconds: secs >= 4 ? secs : 0,
        source,
      });
    };

    const onScroll = () => {
      if (completed) return;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable > 0 && window.scrollY / scrollable >= 0.82) {
        completed = true;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (visibleSince !== null) {
          visibleAccumMs += Date.now() - visibleSince;
          visibleSince = null;
        }
        commitToQueue();
        flushAnalyticsQueue();
      } else if (visibleSince === null) {
        visibleSince = Date.now();
      }
    };

    const onPageHide = () => {
      if (visibleSince !== null) {
        visibleAccumMs += Date.now() - visibleSince;
        visibleSince = null;
      }
      commitToQueue();
      flushAnalyticsQueue();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      // On SPA route transition to another page, push into session batch without firing a network request yet
      commitToQueue();
    };
  }, [articleId]);

  return null;
}
