"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type {
  Article,
  ArticleCorrectionItem,
  ArticleRevisionItem,
} from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { IconHistory, IconMic, IconSparkles, IconWifiOff } from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { invalidateComposerBundleCache } from "./studioArticleLoader";
import { fetchStudioCached, invalidateStudioCache } from "./studioDataCache";

/* 1. Revision History & 1-Click Restore Panel */
export function ArticleRevisionsPanel({
  articleId,
  currentTitle,
  initialRevisions,
  revisionsLoading = false,
  refreshVersion = 0,
  onRevisionsLoaded,
  onRestored,
}: {
  articleId: string;
  currentTitle: string;
  /** Preloaded from 1-RTT composer bundle or SSR; null = still loading in parent; undefined = standalone fetch */
  initialRevisions?: ArticleRevisionItem[] | null;
  revisionsLoading?: boolean;
  refreshVersion?: number;
  onRevisionsLoaded?: (revisions: ArticleRevisionItem[]) => void;
  onRestored: (article: Article) => void;
}) {
  const [fetchedRevisions, setFetchedRevisions] = useState<ArticleRevisionItem[] | null>(null);
  const [settledFetchKey, setSettledFetchKey] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const shouldFetch = initialRevisions === undefined || refreshVersion > 0;
  const fetchKey = shouldFetch ? `${articleId}:${refreshVersion}` : null;
  const fetching = fetchKey !== null && settledFetchKey !== fetchKey;
  const revisions = fetchedRevisions ?? initialRevisions ?? [];

  // Fetch independently ONLY when standalone (initialRevisions === undefined) or explicitly refreshed after save/restore
  useEffect(() => {
    if (!fetchKey) return;
    let alive = true;
    const force = refreshVersion > 0;
    if (force) {
      invalidateStudioCache(`article:revisions:${articleId}`);
    }
    void fetchStudioCached<ArticleRevisionItem[]>(
      `article:revisions:${articleId}`,
      async () => {
        const res = await fetch(
          `/api/articles/${encodeURIComponent(articleId)}/revisions?lite=1`,
        );
        const d = (await res.json()) as { ok?: boolean; revisions?: ArticleRevisionItem[] };
        if (!res.ok || !d.ok || !Array.isArray(d.revisions)) {
          throw new Error("Failed to load revisions");
        }
        return d.revisions;
      },
      { freshTtlMs: 45_000, force },
    )
      .then((list) => {
        if (!alive) return;
        setFetchedRevisions(list);
        onRevisionsLoaded?.(list);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setSettledFetchKey(fetchKey);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articleId, fetchKey, refreshVersion]);

  const restore = async (revisionId: string) => {
    setBusyId(revisionId);
    try {
      const res = await fetch(`/api/articles/${encodeURIComponent(articleId)}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionId }),
      });
      const data = (await res.json()) as { ok?: boolean; article?: Article };
      if (res.ok && data.ok && data.article) {
        invalidateComposerBundleCache(articleId);
        onRestored(data.article);
      }
    } finally {
      setBusyId(null);
    }
  };

  if ((revisionsLoading || fetching) && revisions.length === 0) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-busy="true" aria-label="Memuat riwayat versi">
        <div className="rdx-skel" style={{ height: 14, width: "68%" }} />
        <div className="rdx-skel" style={{ height: 12, width: "90%" }} />
        <div className="rdx-skel" style={{ height: 14, width: "58%", marginTop: 4 }} />
      </div>
    );
  }

  if (revisions.length === 0) {
    return <p className="rdx-hint" style={{ margin: 0 }}>Riwayat versi tercatat otomatis setiap kali naskah disimpan.</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {revisions.slice(0, 8).map((rev) => (
        <div key={rev.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--st-seam)", fontSize: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
            <strong className="tabular">Versi #{rev.versionNumber}</strong>
            <span style={{ color: "var(--st-text-muted)" }}>{formatShortDateWib(rev.createdAt)}</span>
          </div>
          <div style={{ color: "var(--st-text-secondary)", marginTop: 2 }}>
            {rev.editorName ?? "Redaksi"} · {rev.changeNote || rev.status}
          </div>
          {expandedId === rev.id && (
            <div style={{ marginTop: 6, padding: 8, background: "var(--st-panel)", borderRadius: 6, border: "1px solid var(--st-seam)" }}>
              {rev.title !== currentTitle ? (
                <div>
                  <span className="rdx-diff-del">{currentTitle}</span>{" "}
                  <span className="rdx-diff-add">{rev.title}</span>
                </div>
              ) : (
                <div><strong>Judul:</strong> {rev.title}</div>
              )}
              <div style={{ marginTop: 4, color: "var(--st-text-muted)" }}>{rev.summary}</div>
            </div>
          )}
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-xs"
              onClick={() => setExpandedId((prev) => (prev === rev.id ? null : rev.id))}
            >
              {expandedId === rev.id ? "Tutup Bandingkan" : "Bandingkan"}
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-xs"
              disabled={busyId === rev.id}
              onClick={() => void restore(rev.id)}
            >
              <IconHistory size={12} />
              <span>{busyId === rev.id ? "..." : "Pulihkan"}</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* 2. Dewan Pers Corrections & Right of Reply Panel */
export function ArticleCorrectionsPanel({
  articleId,
  initialCorrections = [],
}: {
  articleId: string;
  initialCorrections?: ArticleCorrectionItem[];
}) {
  const [items, setItems] = useState<ArticleCorrectionItem[]>(initialCorrections);
  const [type, setType] = useState<"UPDATE" | "CORRECTION" | "RIGHT_OF_REPLY">("CORRECTION");
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (summary.trim().length < 10) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/articles/${encodeURIComponent(articleId)}/corrections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, summary: summary.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; correction?: ArticleCorrectionItem };
      if (res.ok && data.ok && data.correction) {
        setItems((prev) => [data.correction!, ...prev]);
        setSummary("");
        invalidateComposerBundleCache(articleId);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <form onSubmit={add} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <TactileSelect
          value={type}
          onChange={(val) => setType(val as typeof type)}
          ariaLabel="Jenis catatan transparansi"
          searchPlaceholder="Cari jenis catatan..."
          options={[
            { value: "UPDATE", label: "Catatan Pembaruan Berita" },
            { value: "CORRECTION", label: "Ralat / Koreksi Fakta (Dewan Pers)" },
            { value: "RIGHT_OF_REPLY", label: "Hak Jawab Pihak Terkait" },
          ]}
        />
        <textarea
          rows={2}
          className="rdx-textarea"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Jelaskan apa yang diperbaiki/diperbarui (minimal 10 huruf)..."
        />
        <button type="submit" className="rdx-btn rdx-btn-raised rdx-btn-sm" disabled={busy || summary.trim().length < 10}>
          {busy ? "Menyimpan..." : "Tambahkan ke Kotak Transparansi"}
        </button>
      </form>
      {items.map((c) => (
        <div key={c.id} style={{ padding: 8, background: "var(--st-panel)", borderRadius: 6, fontSize: 12 }}>
          <strong>{c.type === "RIGHT_OF_REPLY" ? "Hak Jawab" : c.type === "UPDATE" ? "Pembaruan" : "Ralat"}</strong>{" "}
          · <span style={{ color: "var(--st-text-muted)" }}>{formatShortDateWib(c.createdAt)}</span>
          <div style={{ marginTop: 2 }}>{c.summary}</div>
        </div>
      ))}
    </div>
  );
}

/* 3. Ethical Human-in-the-Loop AI Editorial Copilot Panel */
export function AiEditorialCopilotPanel({
  title,
  summary,
  plainText,
  category,
  onApplyTakeaways,
  onApplyHeadline,
  onApplyTags,
}: {
  title: string;
  summary: string;
  plainText: string;
  category: string;
  onApplyTakeaways: (points: string[]) => void;
  onApplyHeadline: (headline: string) => void;
  onApplyTags: (tags: string[]) => void;
}) {
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [result, setResult] = useState<{ task: string; items?: string[]; text?: string; error?: string } | null>(null);

  const runTask = async (task: "takeaways" | "headlines" | "tags" | "eyd_check") => {
    setBusyTask(task);
    setResult(null);
    try {
      const res = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, title, summary, plainText, category }),
      });
      const d = (await res.json()) as { ok?: boolean; items?: string[]; text?: string; error?: string };
      if (!res.ok || !d.ok) {
        setResult({ task, error: d.error ?? "Asisten belum tersedia." });
      } else {
        setResult({ task, items: d.items, text: d.text });
      }
    } finally {
      setBusyTask(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" disabled={Boolean(busyTask)} onClick={() => void runTask("takeaways")}>
          <IconSparkles size={12} />
          <span>{busyTask === "takeaways" ? "..." : "3 Poin Intisari"}</span>
        </button>
        <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" disabled={Boolean(busyTask)} onClick={() => void runTask("headlines")}>
          <IconSparkles size={12} />
          <span>{busyTask === "headlines" ? "..." : "Saran Judul"}</span>
        </button>
        <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" disabled={Boolean(busyTask)} onClick={() => void runTask("eyd_check")}>
          <span>{busyTask === "eyd_check" ? "..." : "Cek EYD & Typo"}</span>
        </button>
        <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" disabled={Boolean(busyTask)} onClick={() => void runTask("tags")}>
          <span>{busyTask === "tags" ? "..." : "Saran Topik"}</span>
        </button>
      </div>

      {result?.error && <div className="rdx-hint" style={{ color: "var(--st-danger)" }}>{result.error}</div>}

      {result?.items && result.items.length > 0 && (
        <div style={{ padding: 10, background: "var(--st-panel)", borderRadius: 6, border: "1px solid var(--st-seam)", fontSize: 12, display: "flex", flexDirection: "column", gap: 6 }}>
          {result.task === "takeaways" && (
            <>
              <ul style={{ margin: 0, paddingLeft: 16 }}>
                {result.items.map((p, i) => <li key={i}>{p}</li>)}
              </ul>
              <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-xs" onClick={() => onApplyTakeaways(result.items!)}>
                Pakai sebagai Intisari 30 Detik
              </button>
            </>
          )}
          {result.task === "headlines" &&
            result.items.map((h, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
                <span>{h}</span>
                <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" onClick={() => onApplyHeadline(h)}>
                  Pakai
                </button>
              </div>
            ))}
          {result.task === "tags" && (
            <>
              <div>{result.items.map((t) => `#${t}`).join("  ")}</div>
              <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-xs" onClick={() => onApplyTags(result.items!)}>
                Tambahkan Semua Topik
              </button>
            </>
          )}
          {result.task === "eyd_check" && (
            <ul style={{ margin: 0, paddingLeft: 16 }}>
              {result.items.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* 4. Voice Dictation Button + Offline Field Reporter Status */
export function FieldReporterVoiceAndOffline({
  onDictatedText,
}: {
  onDictatedText: (text: string) => void;
}) {
  const online = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
  const [listening, setListening] = useState(false);

  const toggleVoice = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void; stop: () => void }; webkitSpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void; stop: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void; stop: () => void } }).webkitSpeechRecognition;

    if (!SpeechRec) return;
    if (listening) {
      setListening(false);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "id-ID";
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript?.trim();
      if (transcript) onDictatedText(transcript);
    };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  };

  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      {!online && (
        <span className="rdx-pill" data-tone="warning" title="Sinyal terputus — draf tersimpan aman di perangkat Anda">
          <IconWifiOff size={12} />
          <span>Offline (Aman)</span>
        </span>
      )}
      <button
        type="button"
        className={listening ? "rdx-btn rdx-btn-primary rdx-btn-sm" : "rdx-btn rdx-btn-ghost rdx-btn-sm"}
        onClick={toggleVoice}
        title="Dikte suara bahasa Indonesia untuk wartawan lapangan"
      >
        <IconMic size={14} />
        <span className="rdx-desktop-only">{listening ? "Mendengarkan..." : "Dikte"}</span>
      </button>
    </div>
  );
}
