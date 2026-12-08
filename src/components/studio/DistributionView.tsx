"use client";

import { useEffect, useState } from "react";
import type { Article, NewsletterCampaignItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { QuoteCardModal } from "@/components/ReaderWidgets";
import { IconArrowUpRight, IconBell, IconCheck, IconMail, IconPlus, IconSend, IconShare } from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

interface PushBroadcastRow {
  id: string;
  title: string;
  body: string;
  url: string;
  sentCount: number;
  createdAt: string;
}

export function DistributionView({
  articles,
  hideFeedsTab = false,
  onlyFeeds = false,
}: {
  articles: Article[];
  hideFeedsTab?: boolean;
  onlyFeeds?: boolean;
}) {
  const { notify } = usePublishProgress();
  const [subTab, setSubTab] = useState<"newsletter" | "push" | "social" | "feeds">(
    onlyFeeds ? "feeds" : "newsletter",
  );
  const activeTab = onlyFeeds ? "feeds" : subTab;

  type NewsletterPayload = { subscriberCount: number; campaigns: NewsletterCampaignItem[] };
  type PushPayload = { subscriberCount: number; sentToday: number; broadcasts: PushBroadcastRow[] };

  const cachedNl = getStudioCache<NewsletterPayload>("dist:newsletter");
  const cachedPush = getStudioCache<PushPayload>("dist:push");

  const [subCount, setSubCount] = useState(cachedNl?.data.subscriberCount ?? 0);
  const [campaigns, setCampaigns] = useState<NewsletterCampaignItem[]>(cachedNl?.data.campaigns ?? []);
  const [nlLoading, setNlLoading] = useState(!cachedNl && activeTab === "newsletter");
  const [nlSheetOpen, setNlSheetOpen] = useState(false);
  const [subject, setSubject] = useState("Ringkasan Pagi BRH Indonesia");
  const [intro, setIntro] = useState("Pilihan berita terpenting hari ini dari meja redaksi.");
  const [pickedIds, setPickedIds] = useState<string[]>([]);

  const [pushCount, setPushCount] = useState(cachedPush?.data.subscriberCount ?? 0);
  const [sentToday, setSentToday] = useState(cachedPush?.data.sentToday ?? 0);
  const [broadcasts, setBroadcasts] = useState<PushBroadcastRow[]>(cachedPush?.data.broadcasts ?? []);
  const [pushLoading, setPushLoading] = useState(!cachedPush && activeTab === "push");
  const [pushSheetOpen, setPushSheetOpen] = useState(false);
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushUrl, setPushUrl] = useState("/");

  const [posterArticle, setPosterArticle] = useState<Article | null>(null);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const published = articles.filter((a) => a.status === "PUBLISHED" && !a.deletedAt).slice(0, 25);

  const loadData = async (force = false) => {
    // Only fetch what the active sub-tab actually needs (0 API calls for static feeds / social!)
    if (activeTab === "feeds" || activeTab === "social") return;

    if (activeTab === "newsletter") {
      const cached = !force ? getStudioCache<NewsletterPayload>("dist:newsletter") : null;
      if (cached) {
        setSubCount(cached.data.subscriberCount);
        setCampaigns(cached.data.campaigns);
        setNlLoading(false);
        if (cached.fresh) return;
      } else {
        setNlLoading(true);
      }
      try {
        const res = await fetchStudioCached<NewsletterPayload>(
          "dist:newsletter",
          async () => {
            const nRes = await fetch("/api/newsletter").then((r) => r.json()).catch(() => ({}));
            return {
              subscriberCount: typeof nRes.subscriberCount === "number" ? nRes.subscriberCount : 0,
              campaigns: Array.isArray(nRes.campaigns) ? (nRes.campaigns as NewsletterCampaignItem[]) : [],
            };
          },
          { force },
        );
        setSubCount(res.subscriberCount);
        setCampaigns(res.campaigns);
      } finally {
        setNlLoading(false);
      }
      return;
    }

    if (activeTab === "push") {
      const cached = !force ? getStudioCache<PushPayload>("dist:push") : null;
      if (cached) {
        setPushCount(cached.data.subscriberCount);
        setSentToday(cached.data.sentToday);
        setBroadcasts(cached.data.broadcasts);
        setPushLoading(false);
        if (cached.fresh) return;
      } else {
        setPushLoading(true);
      }
      try {
        const res = await fetchStudioCached<PushPayload>(
          "dist:push",
          async () => {
            const pRes = await fetch("/api/push").then((r) => r.json()).catch(() => ({}));
            return {
              subscriberCount: typeof pRes.subscriberCount === "number" ? pRes.subscriberCount : 0,
              sentToday: typeof pRes.sentToday === "number" ? pRes.sentToday : 0,
              broadcasts: Array.isArray(pRes.broadcasts) ? (pRes.broadcasts as PushBroadcastRow[]) : [],
            };
          },
          { force },
        );
        setPushCount(res.subscriberCount);
        setSentToday(res.sentToday);
        setBroadcasts(res.broadcasts);
      } finally {
        setPushLoading(false);
      }
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const sendCampaign = async (action: "save_campaign" | "send_campaign") => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          subject: subject.trim(),
          introHtml: `<p>${intro.trim()}</p>`,
          articleIds: pickedIds,
          channel: "daily",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal memproses buletin.");
        return;
      }
      setNlSheetOpen(false);
      invalidateStudioCache("dist:", true);
      await loadData(true);
      notify({
        tone: "success",
        message: action === "send_campaign" ? `Buletin dikirim ke ${subCount} pelanggan` : "Draf buletin disimpan",
      });
    } finally {
      setBusy(false);
    }
  };

  const sendPush = async () => {
    if (!pushTitle.trim() || !pushBody.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "broadcast",
          title: pushTitle.trim(),
          body: pushBody.trim(),
          url: pushUrl.trim() || "/",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal mengirim notifikasi.");
        return;
      }
      setPushTitle("");
      setPushBody("");
      setPushSheetOpen(false);
      invalidateStudioCache("dist:", true);
      await loadData(true);
      notify({ tone: "success", message: "Notifikasi kilas dikirim" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {!onlyFeeds && (
        <div
          className="rdx-filter-bar"
          style={{ justifyContent: "space-between", paddingBlock: 10, gap: 10 }}
        >
          <SegmentedControl
            ariaLabel="Kanal kirim"
            value={activeTab}
            onChange={setSubTab}
            options={[
              { id: "newsletter", label: "Buletin", count: subCount || undefined, icon: <IconMail size={13} /> },
              { id: "push", label: "Notifikasi", count: pushCount || undefined, icon: <IconBell size={13} /> },
              { id: "social", label: "Poster", icon: <IconShare size={13} /> },
              ...(!hideFeedsTab ? [{ id: "feeds" as const, label: "Umpan & RSS" }] : []),
            ]}
          />

          {activeTab === "newsletter" && (
            <button
              type="button"
              className="rdx-btn rdx-btn-primary rdx-btn-sm"
              onClick={() => {
                setErrMsg(null);
                setNlSheetOpen(true);
              }}
            >
              <IconPlus size={14} />
              <span>Susun Buletin</span>
            </button>
          )}
          {activeTab === "push" && (
            <button
              type="button"
              className="rdx-btn rdx-btn-primary rdx-btn-sm"
              onClick={() => {
                setErrMsg(null);
                setPushSheetOpen(true);
              }}
            >
              <IconBell size={14} />
              <span>Kirim Notifikasi</span>
            </button>
          )}
        </div>
      )}

      <div className="rdx-os-pane rdx-scroll">
        {/* BULETIN — FULL-WIDTH CAMPAIGN HISTORY + SLIDE-OVER BUILDER */}
        {activeTab === "newsletter" && (
          nlLoading && campaigns.length === 0 ? (
            <StudioListSkeleton rows={3} />
          ) : (
          <div className="rdx-col-surface">
            {campaigns.length === 0 ? (
              <div className="rdx-col-empty">
                <span>Belum ada edisi buletin ({subCount} pelanggan aktif).</span>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() => setNlSheetOpen(true)}
                >
                  <IconMail size={14} />
                  <span>Susun Buletin Pertama</span>
                </button>
              </div>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="rdx-col-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15 }}>{c.subject}</strong>
                      <span className="rdx-pill" data-tone={c.status === "SENT" ? "selection" : undefined}>
                        {c.status === "SENT" ? `Terkirim (${c.recipientCount})` : "Draf"}
                      </span>
                    </div>
                    <div className="rdx-hint tabular" style={{ marginTop: 2 }}>
                      {formatShortDateWib(c.sentAt ?? c.createdAt)}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* NOTIFIKASI KILAS — FULL-WIDTH HISTORY + SLIDE-OVER COMPOSER */}
        {activeTab === "push" && (
          pushLoading && broadcasts.length === 0 ? (
            <StudioListSkeleton rows={3} />
          ) : (
          <div className="rdx-col-surface">
            {broadcasts.length === 0 ? (
              <div className="rdx-col-empty">
                <span>Belum ada notifikasi kilas terkirim ({pushCount} perangkat terdaftar).</span>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() => setPushSheetOpen(true)}
                >
                  <IconBell size={14} />
                  <span>Kirim Notifikasi</span>
                </button>
              </div>
            ) : (
              broadcasts.map((b) => (
                <div key={b.id} className="rdx-col-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: 14 }}>{b.title}</strong>
                    <div style={{ fontSize: 13, color: "var(--st-text-secondary)", marginTop: 2 }}>
                      {b.body}
                    </div>
                    <div className="rdx-hint tabular" style={{ marginTop: 2 }}>
                      {formatShortDateWib(b.createdAt)} · {b.sentCount} perangkat
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* POSTER SOSMED — FULL-WIDTH CLEAN ROWS */}
        {activeTab === "social" && (
          <div className="rdx-col-surface">
            {published.length === 0 ? (
              <div className="rdx-col-empty">Belum ada berita terbit untuk dijadikan poster.</div>
            ) : (
              published.slice(0, 12).map((a) => (
                <div key={a.id} className="rdx-col-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: 14 }}>{a.title}</strong>
                    <div className="rdx-hint">{a.category}</div>
                  </div>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    onClick={() => setPosterArticle(a)}
                  >
                    Buat Poster
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* UMPAN & API PUBLIK */}
        {activeTab === "feeds" && (
          <div className="rdx-col-surface">
            {[
              { label: "Google News Sitemap (48 jam terakhir)", path: "/news-sitemap.xml" },
              { label: "Sitemap Utama", path: "/sitemap.xml" },
              { label: "Aturan Perayapan (robots.txt)", path: "/robots.txt" },
              { label: "Umpan RSS Berita Utama", path: "/rss.xml" },
              { label: "API Sindikasi Publik (JSON)", path: "/api/public/feed" },
            ].map((item) => (
              <div key={item.path} className="rdx-col-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ fontSize: 14 }}>{item.label}</strong>
                  <div className="rdx-hint"><code>{item.path}</code></div>
                </div>
                <a href={item.path} target="_blank" rel="noopener noreferrer" className="rdx-btn rdx-btn-raised rdx-btn-sm">
                  <span>Buka</span>
                  <IconArrowUpRight size={13} />
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SLIDE-OVER SHEET: COMPOSE NEWSLETTER */}
      <StudioSheet
        open={nlSheetOpen}
        title="Susun Edisi Buletin"
        subtitle={`${subCount} pelanggan aktif`}
        width="lg"
        onClose={() => !busy && setNlSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setNlSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised"
              disabled={busy || !subject.trim()}
              onClick={() => void sendCampaign("save_campaign")}
            >
              Simpan Draf
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !subject.trim()}
              onClick={() => void sendCampaign("send_campaign")}
            >
              <IconSend size={13} />
              <span>Kirim ke {subCount}</span>
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <label className="rdx-field">
          <span className="rdx-label">Subjek Email</span>
          <input className="rdx-input" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Pengantar Singkat</span>
          <textarea className="rdx-textarea" rows={2} value={intro} onChange={(e) => setIntro(e.target.value)} />
        </label>
        <div>
          <span className="rdx-label" style={{ display: "block", marginBottom: 8 }}>
            Pilih berita ({pickedIds.length} dipilih)
          </span>
          <div className="rdx-col-surface">
            {published.slice(0, 15).map((a) => {
              const sel = pickedIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  className="rdx-col-row"
                  data-clickable="true"
                  style={{
                    width: "100%",
                    border: 0,
                    borderBottom: "1px solid var(--st-seam)",
                    textAlign: "left",
                    background: sel ? "var(--st-selection-soft)" : "transparent",
                  }}
                  onClick={() =>
                    setPickedIds((prev) =>
                      sel ? prev.filter((id) => id !== a.id) : [...prev, a.id],
                    )
                  }
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "var(--st-text)" }}>{a.title}</div>
                    <div className="rdx-hint">{a.category}</div>
                  </div>
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 999,
                      border: sel ? "1px solid var(--st-selection)" : "1px solid var(--st-seam-well)",
                      background: sel ? "var(--st-selection)" : "transparent",
                      color: "#fff",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    {sel && <IconCheck size={12} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </StudioSheet>

      {/* SLIDE-OVER SHEET: SEND PUSH WITH LIVE LOCK-SCREEN PREVIEW */}
      <StudioSheet
        open={pushSheetOpen}
        title="Notifikasi Kilas"
        subtitle={`${pushCount} perangkat terdaftar`}
        onClose={() => !busy && setPushSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setPushSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !pushTitle.trim() || !pushBody.trim()}
              onClick={() => void sendPush()}
            >
              <IconBell size={13} />
              <span>Kirim Sekarang</span>
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        {sentToday >= 3 && (
          <div className="rdx-banner" data-tone="warning">
            Sudah {sentToday} notifikasi dikirim hari ini.
          </div>
        )}

        {/* Live iOS/Android Lock-Screen Mockup */}
        <div
          style={{
            padding: 14,
            borderRadius: "var(--st-r-lg)",
            background: "var(--st-panel)",
            border: "1px solid var(--st-seam-strong)",
          }}
        >
          <div style={{ fontSize: 11, color: "var(--st-text-muted)", marginBottom: 4 }}>
            BRH Indonesia · sekarang
          </div>
          <strong style={{ display: "block", fontSize: 14 }}>
            {pushTitle || "KILAS: Judul Notifikasi"}
          </strong>
          <div style={{ fontSize: 13, color: "var(--st-text-secondary)", marginTop: 2 }}>
            {pushBody || "Tampilan notifikasi di layar kunci ponsel pembaca."}
          </div>
        </div>

        <label className="rdx-field">
          <span className="rdx-label">Isi Otomatis dari Berita</span>
          <TactileSelect
            defaultValue=""
            ariaLabel="Isi Otomatis dari Berita"
            searchPlaceholder="Cari berita terbit..."
            onChange={(val) => {
              const art = published.find((a) => a.id === val);
              if (art) {
                setPushTitle(`KILAS: ${art.category}`);
                setPushBody(art.title);
                setPushUrl(`/berita/${art.slug}`);
              }
            }}
            options={[
              { value: "", label: "— Pilih berita terbit —" },
              ...published.slice(0, 15).map((a) => ({
                value: a.id,
                label: a.title,
                description: a.category,
              })),
            ]}
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Judul Notifikasi *</span>
          <input
            className="rdx-input"
            value={pushTitle}
            onChange={(e) => setPushTitle(e.target.value)}
            placeholder="Maksimal 65 huruf"
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Isi Ringkas *</span>
          <textarea
            className="rdx-textarea"
            rows={2}
            value={pushBody}
            onChange={(e) => setPushBody(e.target.value)}
            placeholder="Ringkasan singkat..."
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Tautan Tujuan</span>
          <input
            className="rdx-input"
            value={pushUrl}
            onChange={(e) => setPushUrl(e.target.value)}
            placeholder="/berita/..."
          />
        </label>
      </StudioSheet>

      {posterArticle && (
        <QuoteCardModal
          quote={posterArticle.summary}
          source={`${posterArticle.category} · ${posterArticle.author?.name ?? "Redaksi BRH"}`}
          articleTitle={posterArticle.title}
          onClose={() => setPosterArticle(null)}
        />
      )}
    </div>
  );
}
