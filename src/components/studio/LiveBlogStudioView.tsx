"use client";

import { useCallback, useEffect, useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import type { Article, CategoryItem, EditorAccount, LiveBlogEntryItem } from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import { formatTimeWib } from "@/lib/format";
import { IconArrowUpRight, IconCheck, IconPlus, IconRadio, IconSend, IconTrash } from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { usePublishProgress } from "./PublishProgressProvider";
import { StudioSheet, TactileSwitch } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

interface LiveBlogStudioViewProps {
  currentUser: EditorAccount;
  articles: Article[];
  categories: CategoryItem[];
  onArticleCreated: (article: Article) => void;
}

export function LiveBlogStudioView({
  currentUser,
  articles,
  categories,
  onArticleCreated,
}: LiveBlogStudioViewProps) {
  const { notify } = usePublishProgress();
  const perms = getPermissions(currentUser);
  const liveArticles = articles.filter((a) => a.isLiveBlog && !a.deletedAt);
  const [selectedId, setSelectedId] = useState<string>(liveArticles[0]?.id ?? "");
  const initialLiveId = liveArticles[0]?.id ?? "";
  const [entries, setEntries] = useState<LiveBlogEntryItem[]>(
    () => (initialLiveId ? getStudioCache<LiveBlogEntryItem[]>(`live:${initialLiveId}`)?.data ?? [] : []),
  );
  const [loadingEntries, setLoadingEntries] = useState<boolean>(
    () => Boolean(initialLiveId && !getStudioCache(`live:${initialLiveId}`)),
  );
  const [entryTitle, setEntryTitle] = useState("");
  const [entryContent, setEntryContent] = useState("");
  const [entryPinned, setEntryPinned] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSummary, setNewSummary] = useState("");
  const [newCat, setNewCat] = useState(categories[0]?.name ?? "Nasional");
  const [busy, setBusy] = useState(false);
  const [createErr, setCreateErr] = useState<string | null>(null);

  const selectedArticle = liveArticles.find((a) => a.id === selectedId) ?? liveArticles[0] ?? null;

  const loadEntries = useCallback(async (id: string, force = false) => {
    if (!id) return;
    const cacheKey = `live:${id}`;
    const cached = !force ? getStudioCache<LiveBlogEntryItem[]>(cacheKey, 15_000) : null;
    if (cached) {
      setEntries(cached.data);
      setLoadingEntries(false);
      if (cached.fresh) return;
    } else {
      setLoadingEntries(true);
    }
    try {
      const list = await fetchStudioCached<LiveBlogEntryItem[]>(
        cacheKey,
        async () => {
          const res = await fetch(`/api/articles/${encodeURIComponent(id)}/live?scope=studio`);
          const data = (await res.json()) as { ok?: boolean; entries?: LiveBlogEntryItem[] };
          return data.ok && Array.isArray(data.entries) ? data.entries : [];
        },
        { freshTtlMs: 15_000, force },
      );
      setEntries(list);
    } finally {
      setLoadingEntries(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedArticle?.id) return;
    const targetId = selectedArticle.id;
    const id = window.setTimeout(() => {
      void loadEntries(targetId);
    }, 0);
    return () => window.clearTimeout(id);
  }, [selectedArticle?.id, loadEntries]);

  const createLiveRoom = async () => {
    if (!newTitle.trim() || !newSummary.trim()) return;
    setBusy(true);
    setCreateErr(null);
    try {
      const res = await fetch("/api/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          summary: newSummary.trim(),
          category: newCat,
          format: "BRIEF",
          status: perms.canPublish ? "PUBLISHED" : "IN_REVIEW",
          isLiveBlog: true,
          liveBlogStatus: "LIVE",
          isBreaking: true,
          location: "Jakarta",
          blocks: [{ id: "live-intro", type: "text", content: `<p>${newSummary.trim()}</p>` }],
        }),
      });
      const data = (await res.json()) as { ok?: boolean; article?: Article; error?: string };
      if (!res.ok || !data.ok || !data.article) {
        setCreateErr(data.error ?? "Gagal membuat ruang liputan langsung.");
        return;
      }
      onArticleCreated(data.article);
      setSelectedId(data.article.id);
      setCreatingNew(false);
      setNewTitle("");
      setNewSummary("");
      notify({
        tone: "success",
        message: "Ruang Liputan Langsung dibuka",
        actionLabel: "Lihat Live",
        href: `/live/${data.article.slug}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const sendUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArticle || !entryContent.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/articles/${encodeURIComponent(selectedArticle.id)}/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: entryTitle.trim(),
          content: entryContent.trim(),
          isPinned: entryPinned,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify({ tone: "danger", message: data.error ?? "Gagal mengirim pembaruan." });
        return;
      }
      setEntryTitle("");
      setEntryContent("");
      setEntryPinned(false);
      invalidateStudioCache(`live:${selectedArticle.id}`);
    await loadEntries(selectedArticle.id, true);
      notify({
        tone: "success",
        message: perms.canPublish ? "Pembaruan tayang langsung" : "Pembaruan dikirim ke meja editor",
      });
    } finally {
      setBusy(false);
    }
  };

  const patchEntry = async (entryId: string, patch: { status?: "PUBLISHED"; isPinned?: boolean }) => {
    if (!selectedArticle) return;
    await fetch(`/api/articles/${encodeURIComponent(selectedArticle.id)}/live`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId, ...patch }),
    });
    invalidateStudioCache(`live:${selectedArticle.id}`);
    await loadEntries(selectedArticle.id, true);
  };

  const toggleLiveStatus = async () => {
    if (!selectedArticle) return;
    const nextStatus = selectedArticle.liveBlogStatus === "LIVE" ? "ENDED" : "LIVE";
    const res = await fetch(`/api/articles/${encodeURIComponent(selectedArticle.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liveBlogStatus: nextStatus }),
    });
    const data = (await res.json()) as { ok?: boolean; article?: Article };
    if (data.ok && data.article) {
      onArticleCreated(data.article);
      notify({
        tone: "neutral",
        message: nextStatus === "ENDED" ? "Liputan ditutup" : "Liputan diaktifkan kembali",
      });
    }
  };

  return (
    <div className="rdx-os-pane rdx-scroll">
      <div className="rdx-col-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: "1 1 260px" }}>
          <TactileSelect
            style={{ maxWidth: 420 }}
            value={selectedArticle?.id ?? ""}
            onChange={(val) => setSelectedId(val)}
            ariaLabel="Pilih ruang liputan langsung"
            searchPlaceholder="Cari ruang liputan..."
            options={
              liveArticles.length === 0
                ? [{ value: "", label: "Belum ada ruang liputan langsung" }]
                : liveArticles.map((a) => ({
                    value: a.id,
                    label: `[${a.liveBlogStatus === "LIVE" ? "LIVE" : "SELESAI"}] ${a.title}`,
                  }))
            }
          />
          {selectedArticle && (
            <>
              <Link href={`/live/${selectedArticle.slug}`} target="_blank" className="rdx-btn rdx-btn-ghost rdx-btn-sm">
                <span>Halaman Live</span>
                <IconArrowUpRight size={13} />
              </Link>
              {perms.canPublish && (
                <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={() => void toggleLiveStatus()}>
                  {selectedArticle.liveBlogStatus === "LIVE" ? "Tutup Liputan" : "Aktifkan Lagi"}
                </button>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          className="rdx-btn rdx-btn-primary rdx-btn-sm"
          onClick={() => {
            setCreateErr(null);
            setCreatingNew(true);
          }}
        >
          <IconPlus size={14} />
          <span>Ruang Live</span>
        </button>
      </div>

      {!selectedArticle ? (
        <div className="rdx-col-surface">
          <div className="rdx-col-empty">
            <span>Belum ada ruang Liputan Langsung. Buka ruang baru untuk laporan menit demi menit.</span>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              onClick={() => setCreatingNew(true)}
            >
              <IconRadio size={14} />
              <span>Buka Ruang Live</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 880, width: "100%" }}>
          {/* Compact Inline Live Update Bar (No 50/50 split box, no 700px full-width red bar!) */}
          <form onSubmit={sendUpdate} className="rdx-col-surface" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <input
              className="rdx-input"
              value={entryTitle}
              onChange={(e) => setEntryTitle(e.target.value)}
              placeholder="Judul singkat pembaruan (opsional)"
            />
            <textarea
              className="rdx-textarea"
              rows={3}
              required
              value={entryContent}
              onChange={(e) => setEntryContent(e.target.value)}
              placeholder="Ketik laporan lapangan terkini... (langsung tercatat dengan waktu WIB)"
            />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                {perms.canPublish && (
                  <TactileSwitch
                    label="Sematkan ke Poin Utama"
                    checked={entryPinned}
                    onChange={setEntryPinned}
                  />
                )}
              </div>
              <button type="submit" className="rdx-btn rdx-btn-primary rdx-btn-sm" disabled={busy || !entryContent.trim()}>
                <IconSend size={13} />
                <span>{perms.canPublish ? "Tayangkan" : "Kirim ke Editor"}</span>
              </button>
            </div>
          </form>

          {/* Chronological Live Feed */}
          {loadingEntries && entries.length === 0 ? (
            <StudioListSkeleton rows={3} />
          ) : (
          <div className="rdx-col-surface">
            {entries.length === 0 ? (
              <div className="rdx-col-empty">Belum ada pembaruan di linimasa ini.</div>
            ) : (
              entries.map((e) => (
                <div
                  key={e.id}
                  className="rdx-col-row"
                  style={{ flexDirection: "column", alignItems: "stretch", gap: 6 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div className="rdx-story-row-meta">
                      <strong className="tabular" style={{ color: "var(--st-accent-text)" }}>
                        {formatTimeWib(e.createdAt)} WIB
                      </strong>
                      <span>·</span>
                      <span>{e.author?.name ?? "Tim"}</span>
                      {e.status === "PENDING" && <span className="rdx-pill" data-tone="warning">Menunggu</span>}
                      {e.isPinned && <span className="rdx-pill" data-tone="selection">Poin Utama</span>}
                    </div>
                    <div style={{ display: "flex", gap: 4 }}>
                      {perms.canPublish && e.status === "PENDING" && (
                        <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-xs" onClick={() => void patchEntry(e.id, { status: "PUBLISHED" })}>
                          <IconCheck size={12} />
                          <span>Setujui</span>
                        </button>
                      )}
                      {perms.canPublish && e.status === "PUBLISHED" && (
                        <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-xs" onClick={() => void patchEntry(e.id, { isPinned: !e.isPinned })}>
                          {e.isPinned ? "Lepas" : "Sematkan"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-xs"
                        aria-label="Hapus pembaruan"
                        onClick={async () => {
                          await fetch(`/api/articles/${encodeURIComponent(selectedArticle.id)}/live?entryId=${encodeURIComponent(e.id)}`, { method: "DELETE" });
                          invalidateStudioCache(`live:${selectedArticle.id}`);
    await loadEntries(selectedArticle.id, true);
                        }}
                      >
                        <IconTrash size={12} />
                      </button>
                    </div>
                  </div>
                  {e.title && <strong style={{ fontSize: 14 }}>{e.title}</strong>}
                  <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)", whiteSpace: "pre-line" }}>
                    {e.content}
                  </p>
                </div>
              ))
            )}
          </div>
          )}
        </div>
      )}

      {/* SLIDE-OVER SHEET: NEW LIVE ROOM */}
      <StudioSheet
        open={creatingNew}
        title="Ruang Liputan Langsung Baru"
        onClose={() => !busy && setCreatingNew(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setCreatingNew(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || newTitle.trim().length < 8 || newSummary.trim().length < 12}
              onClick={() => void createLiveRoom()}
            >
              {busy ? "Membuka..." : "Buka Ruang"}
            </button>
          </>
        }
      >
        {createErr && <div className="rdx-banner" data-tone="danger">{createErr}</div>}
        <label className="rdx-field">
          <span className="rdx-label">Judul Liputan *</span>
          <input
            className="rdx-input"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="LIVE: Sidang Paripurna DPR Pengesahan APBN"
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Ringkasan Pengantar *</span>
          <textarea
            className="rdx-textarea"
            rows={3}
            value={newSummary}
            onChange={(e) => setNewSummary(e.target.value)}
            placeholder="Gambaran situasi terkini..."
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Rubrik</span>
          <TactileSelect
            value={newCat}
            onChange={(val) => setNewCat(val)}
            ariaLabel="Rubrik"
            searchPlaceholder="Cari rubrik..."
            options={categories.map((c) => ({ value: c.name, label: c.name }))}
          />
        </label>
      </StudioSheet>
    </div>
  );
}
