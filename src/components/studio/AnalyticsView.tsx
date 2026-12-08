"use client";

import { useEffect, useState } from "react";
import type { HeadlineExperimentItem } from "@/lib/news-types";
import { formatCount } from "@/lib/format";
import { IconDownload } from "@/components/Icons";
import { SegmentedControl } from "./StudioPrimitives";
import { StudioAnalyticsSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

interface AnalyticsResponse {
  ok: boolean;
  summary: {
    totalArticles: number;
    totalViewsAllTime: number;
    recentViews: number;
    completionRate: number;
    avgReadSeconds: number;
    sources: {
      search: number;
      discover: number;
      social: number;
      direct: number;
      newsletter: number;
    };
  } | null;
  topArticles: Array<{
    id: string;
    slug: string;
    title: string;
    category: string;
    authorName: string;
    views: number;
    completionRate: number;
    avgReadSeconds: number;
  }>;
  byCategory: Array<{ category: string; articles: number; views: number }>;
  byAuthor: Array<{ name: string; articles: number; views: number }>;
  experiments: HeadlineExperimentItem[];
}

export function AnalyticsView({
  canPublish = false,
  onPreviewArticle,
}: {
  canPublish?: boolean;
  onPreviewArticle?: (articleId: string) => void;
} = {}) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AnalyticsResponse | null>(
    () => getStudioCache<AnalyticsResponse>("analytics:30")?.data ?? null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async (d: number, force = false) => {
    setLoadError(null);
    const cacheKey = `analytics:${d}`;
    const cached = !force ? getStudioCache<AnalyticsResponse>(cacheKey) : null;
    if (cached) {
      setData(cached.data);
      if (cached.fresh) return;
    } else {
      setData(null);
    }
    try {
      const json = await fetchStudioCached<AnalyticsResponse>(
        cacheKey,
        async () => {
          const res = await fetch(`/api/analytics?days=${d}`);
          const parsed = (await res.json()) as AnalyticsResponse & { error?: string };
          if (!res.ok || !parsed.ok) {
            throw new Error(parsed.error ?? "Gagal memuat statistik pembaca.");
          }
          return parsed;
        },
        { force },
      );
      setData(json);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Koneksi bermasalah saat memuat statistik.",
      );
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load(days);
    }, 0);
    return () => window.clearTimeout(id);
  }, [days]);

  const pickWinner = async (experimentId: string, winner: "A" | "B") => {
    const res = await fetch("/api/analytics", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ experimentId, winner }),
    });
    if (res.ok) {
      setMsg(`Judul Varian ${winner} telah dikunci sebagai judul resmi berita!`);
      invalidateStudioCache("analytics:", true);
      void load(days, true);
    }
  };

  if (loadError) {
    return (
      <div className="rdx-os-pane">
        <div className="rdx-banner" data-tone="danger" role="alert">
          <span style={{ flex: 1 }}>{loadError}</span>
          <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" onClick={() => void load(days)}>
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  if (!data?.summary) {
    return <StudioAnalyticsSkeleton />;
  }

  const { summary } = data;
  const maxCatViews = Math.max(...data.byCategory.map((c) => c.views), 1);

  return (
    <div className="rdx-os-pane rdx-scroll">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <SegmentedControl
          ariaLabel="Rentang waktu statistik"
          value={String(days) as "7" | "30" | "90"}
          onChange={(v) => setDays(Number(v))}
          options={[
            { id: "7", label: "7 Hari" },
            { id: "30", label: "30 Hari" },
            { id: "90", label: "90 Hari" },
          ]}
        />
        <a href={`/api/analytics?days=${days}&format=csv`} className="rdx-btn rdx-btn-raised rdx-btn-sm">
          <IconDownload size={14} />
          <span>Unduh CSV</span>
        </a>
      </div>

      {msg && <div className="rdx-banner" data-tone="success">{msg}</div>}

      <div className="rdx-os-grid-4">
        <div className="rdx-stat-card">
          <div className="rdx-stat-label">Total Tayangan Berita</div>
          <div className="rdx-stat-value tabular">{formatCount(summary.totalViewsAllTime)}</div>
        </div>
        <div className="rdx-stat-card">
          <div className="rdx-stat-label">Kunjungan {days} hari</div>
          <div className="rdx-stat-value tabular">{formatCount(summary.recentViews)}</div>
        </div>
        <div className="rdx-stat-card">
          <div className="rdx-stat-label">Tingkat Selesai Baca</div>
          <div className="rdx-stat-value tabular">{summary.completionRate}%</div>
        </div>
        <div className="rdx-stat-card">
          <div className="rdx-stat-label">Rata-rata Lama Baca</div>
          <div className="rdx-stat-value tabular">
            {Math.floor(summary.avgReadSeconds / 60)}m {summary.avgReadSeconds % 60}d
          </div>
        </div>
      </div>

      <div className="rdx-os-grid-2">
        <div className="rdx-os-card">
          <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Performa per Rubrik</h2></div>
          <div className="rdx-os-card-body">
            {data.byCategory.map((c) => (
              <div key={c.category} style={{ display: "grid", gridTemplateColumns: "110px 1fr auto", gap: 10, alignItems: "center", fontSize: 12 }}>
                <strong>{c.category}</strong>
                <div style={{ height: 8, background: "var(--st-well)", borderRadius: 99, overflow: "hidden" }}>
                  <div style={{ width: `${Math.max(4, Math.round((c.views / maxCatViews) * 100))}%`, height: "100%", background: "var(--st-accent)" }} />
                </div>
                <span className="tabular">{formatCount(c.views)} ({c.articles})</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rdx-os-card">
          <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Asal Pembaca &amp; Produktivitas Tim</h2></div>
          <div className="rdx-os-card-body">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, fontSize: 12 }}>
              <div>Google Search: <strong className="tabular">{formatCount(summary.sources.search)}</strong></div>
              <div>Google Discover: <strong className="tabular">{formatCount(summary.sources.discover)}</strong></div>
              <div>WhatsApp / Langsung: <strong className="tabular">{formatCount(summary.sources.direct)}</strong></div>
              <div>Media Sosial: <strong className="tabular">{formatCount(summary.sources.social)}</strong></div>
              <div>Buletin Email: <strong className="tabular">{formatCount(summary.sources.newsletter)}</strong></div>
            </div>
            <div className="rdx-divider" />
            {data.byAuthor.slice(0, 6).map((a) => (
              <div key={a.name} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                <span>{a.name}</span>
                <span className="tabular">{a.articles} berita · {formatCount(a.views)} baca</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Headline A/B Experiments */}
      {data.experiments.length > 0 && (
        <div className="rdx-os-card">
          <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Uji Variasi Judul (A/B Testing)</h2></div>
          {data.experiments.map((exp) => {
            const ctrA = exp.impressionsA > 0 ? ((exp.clicksA / exp.impressionsA) * 100).toFixed(1) : "0.0";
            const ctrB = exp.impressionsB > 0 ? ((exp.clicksB / exp.impressionsB) * 100).toFixed(1) : "0.0";
            return (
              <div key={exp.id} className="rdx-os-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
                <div style={{ fontSize: 12 }}>
                  <strong>Varian A:</strong> {exp.variantA} <span className="tabular">({exp.clicksA}/{exp.impressionsA} · CTR {ctrA}%)</span>
                </div>
                <div style={{ fontSize: 12 }}>
                  <strong>Varian B:</strong> {exp.variantB} <span className="tabular">({exp.clicksB}/{exp.impressionsB} · CTR {ctrB}%)</span>
                </div>
                {exp.status === "RUNNING" ? (
                  canPublish ? (
                    <div style={{ display: "flex", gap: 8 }}>
                      <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" onClick={() => void pickWinner(exp.id, "A")}>
                        Kunci Varian A
                      </button>
                      <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-xs" onClick={() => void pickWinner(exp.id, "B")}>
                        Kunci Varian B
                      </button>
                    </div>
                  ) : (
                    <span className="rdx-hint">Eksperimen sedang berjalan</span>
                  )
                ) : (
                  <span style={{ fontSize: 12, color: "var(--st-success)" }}>Selesai · Pemenang: Varian {exp.winner}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Top Articles — Connected Interactive Rows */}
      <div className="rdx-story-surface">
        <div className="rdx-os-card-head">
          <h2 className="rdx-os-card-title">20 Berita Teratas</h2>
        </div>
        {data.topArticles.map((a, idx) => (
          <div key={a.id} className="rdx-os-row">
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0, flex: 1 }}>
              <span className="tabular rdx-hint" style={{ width: 22, fontWeight: 600, flexShrink: 0 }}>
                {String(idx + 1).padStart(2, "0")}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                {onPreviewArticle ? (
                  <button
                    type="button"
                    className="rdx-story-row-title"
                    style={{ fontSize: 14, lineHeight: "20px" }}
                    onClick={() => onPreviewArticle(a.id)}
                  >
                    {a.title}
                  </button>
                ) : (
                  <strong style={{ fontSize: 14 }}>{a.title}</strong>
                )}
                <div className="rdx-story-row-meta">
                  <span>{a.category}</span>
                  <span>·</span>
                  <span>{a.authorName}</span>
                </div>
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div className="tabular" style={{ fontSize: 13, fontWeight: 600 }}>{formatCount(a.views)}</div>
              <div className="tabular rdx-hint">{a.completionRate}% selesai</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
