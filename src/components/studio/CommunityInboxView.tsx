"use client";

import { useCallback, useEffect, useState } from "react";
import type { CommentItem, PollItem, PublicSubmissionItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { IconCalendar, IconCheck, IconCopy, IconPlus, IconTrash } from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

const SUB_LABELS: Record<PublicSubmissionItem["type"], string> = {
  RIGHT_OF_REPLY: "Hak Jawab",
  CORRECTION: "Koreksi",
  TIP_LINE: "Laporan Warga",
  ADVERTISING: "Iklan",
  GENERAL: "Umum",
};

export function CommunityInboxView({
  lockedTab,
  onOpenAgenda,
  onPreviewArticleBySlug,
}: {
  lockedTab?: "inbox" | "comments" | "polls";
  onOpenAgenda?: () => void;
  onPreviewArticleBySlug?: (slug: string) => void;
} = {}) {
  const { notify } = usePublishProgress();
  const [subTab, setSubTab] = useState<"inbox" | "comments" | "polls">(lockedTab ?? "inbox");
  const activeTab = lockedTab ?? subTab;
  const [forwardingId, setForwardingId] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<PublicSubmissionItem[]>(
    () => getStudioCache<PublicSubmissionItem[]>("community:inbox")?.data ?? [],
  );
  const [comments, setComments] = useState<CommentItem[]>(
    () => getStudioCache<CommentItem[]>("community:comments")?.data ?? [],
  );
  const [polls, setPolls] = useState<PollItem[]>(
    () => getStudioCache<PollItem[]>("community:polls")?.data ?? [],
  );
  const [loadingTab, setLoadingTab] = useState<{ inbox: boolean; comments: boolean; polls: boolean }>(() => ({
    inbox: !getStudioCache("community:inbox"),
    comments: !getStudioCache("community:comments"),
    polls: !getStudioCache("community:polls"),
  }));
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [pollQ, setPollQ] = useState("");
  const [pollOpts, setPollOpts] = useState("Setuju\nTidak Setuju\nNetral");
  const [pollErr, setPollErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTab = useCallback(async (tab: "inbox" | "comments" | "polls", force = false) => {
    const cacheKey = `community:${tab}`;
    const cached = !force ? getStudioCache<unknown>(cacheKey) : null;
    if (!cached) {
      setLoadingTab((prev) => ({ ...prev, [tab]: true }));
    }
    try {
      if (tab === "inbox") {
        const list = await fetchStudioCached<PublicSubmissionItem[]>(
          cacheKey,
          async () => {
            const r = await fetch("/api/submissions").then((res) => res.json()).catch(() => ({}));
            return Array.isArray(r.submissions) ? (r.submissions as PublicSubmissionItem[]) : [];
          },
          { force },
        );
        setSubmissions(list);
      } else if (tab === "comments") {
        const list = await fetchStudioCached<CommentItem[]>(
          cacheKey,
          async () => {
            const r = await fetch("/api/comments?scope=studio").then((res) => res.json()).catch(() => ({}));
            return Array.isArray(r.comments) ? (r.comments as CommentItem[]) : [];
          },
          { force },
        );
        setComments(list);
      } else {
        const list = await fetchStudioCached<PollItem[]>(
          cacheKey,
          async () => {
            const r = await fetch("/api/polls").then((res) => res.json()).catch(() => ({}));
            return Array.isArray(r.polls) ? (r.polls as PollItem[]) : [];
          },
          { force },
        );
        setPolls(list);
      }
    } finally {
      setLoadingTab((prev) => ({ ...prev, [tab]: false }));
    }
  }, []);

  const loadAll = useCallback(async () => {
    invalidateStudioCache(`community:${activeTab}`);
    await loadTab(activeTab, true);
  }, [activeTab, loadTab]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadTab(activeTab);
    }, 0);
    return () => window.clearTimeout(id);
  }, [activeTab, loadTab]);

  const updateSubStatus = async (id: string, status: PublicSubmissionItem["status"]) => {
    await fetch("/api/submissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await loadAll();
  };

  const moderateComment = async (id: string, status: CommentItem["status"]) => {
    await fetch("/api/comments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await loadAll();
  };

  const createPoll = async () => {
    const options = pollOpts
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pollQ.trim() || options.length < 2) {
      setPollErr("Isi pertanyaan dan minimal 2 pilihan jawaban (satu per baris).");
      return;
    }
    setBusy(true);
    setPollErr(null);
    try {
      const res = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", question: pollQ.trim(), options }),
      });
      if (!res.ok) {
        setPollErr("Gagal membuat jajak pendapat.");
        return;
      }
      setPollQ("");
      setPollSheetOpen(false);
      await loadAll();
      notify({
        tone: "success",
        message: "Jajak pendapat dibuat — siap disisipkan ke balok Polling",
      });
    } finally {
      setBusy(false);
    }
  };

  const forwardToAssignment = async (s: PublicSubmissionItem) => {
    if (forwardingId) return;
    setForwardingId(s.id);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: s.subject.slice(0, 175),
          brief: s.message.slice(0, 820),
          category: "Nasional",
          status: "ASSIGNED",
          priority: s.type === "RIGHT_OF_REPLY" ? "URGENT" : "HIGH",
          sourceSubmissionId: s.id,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; alreadyExists?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify({ tone: "danger", message: data.error ?? "Gagal meneruskan ke Agenda" });
        return;
      }
      await loadAll();
      notify({
        tone: "success",
        message: data.alreadyExists ? "Sudah tercatat di Agenda" : "Diteruskan ke Agenda Liputan",
        actionLabel: onOpenAgenda ? "Buka Agenda" : undefined,
        onAction: onOpenAgenda,
      });
    } finally {
      setForwardingId(null);
    }
  };

  const pendingComments = comments.filter((c) => c.status === "PENDING").length;
  const newSubmissions = submissions.filter((s) => s.status === "NEW").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {!lockedTab && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <SegmentedControl
            ariaLabel="Bagian komunitas"
            value={activeTab}
            onChange={setSubTab}
            options={[
              { id: "inbox", label: "Aduan", count: newSubmissions || undefined },
              { id: "comments", label: "Komentar", count: pendingComments || undefined },
              { id: "polls", label: "Jajak Pendapat", count: polls.length || undefined },
            ]}
          />
        </div>
      )}

      <div className="rdx-os-pane rdx-scroll">
        {/* ADUAN & HAK JAWAB */}
        {activeTab === "inbox" && (
          loadingTab.inbox && submissions.length === 0 ? (
            <StudioListSkeleton rows={4} />
          ) : (
          <div className="rdx-col-surface">
            {submissions.length === 0 ? (
              <div className="rdx-col-empty">Belum ada pengajuan hak jawab atau laporan warga.</div>
            ) : (
              submissions.map((s) => (
                <div
                  key={s.id}
                  className="rdx-col-row"
                  style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span
                        className="rdx-pill"
                        data-tone={s.type === "RIGHT_OF_REPLY" ? "warning" : undefined}
                      >
                        {SUB_LABELS[s.type]}
                      </span>
                      <strong style={{ fontSize: 14 }}>{s.subject}</strong>
                    </div>
                    <TactileSelect
                      size="sm"
                      align="end"
                      style={{ width: "auto", minWidth: 118 }}
                      ariaLabel="Status kiriman"
                      searchPlaceholder="Cari status..."
                      value={s.status}
                      onChange={(val) =>
                        void updateSubStatus(s.id, val as PublicSubmissionItem["status"])
                      }
                      options={[
                        { value: "NEW", label: "Baru" },
                        { value: "IN_REVIEW", label: "Ditinjau" },
                        { value: "RESOLVED", label: "Selesai" },
                        { value: "ARCHIVED", label: "Arsip" },
                      ]}
                    />
                  </div>

                  <div className="rdx-story-row-meta">
                    <span>{s.name}</span>
                    <span>·</span>
                    <span>{s.email}</span>
                    {s.phone && (
                      <>
                        <span>·</span>
                        <span>{s.phone}</span>
                      </>
                    )}
                    <span>·</span>
                    <span className="tabular">{formatShortDateWib(s.createdAt)}</span>
                  </div>

                  <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)", whiteSpace: "pre-line" }}>
                    {s.message}
                  </p>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-raised rdx-btn-xs"
                      disabled={forwardingId === s.id}
                      onClick={() => void forwardToAssignment(s)}
                    >
                      <IconCalendar size={12} />
                      <span>{forwardingId === s.id ? "Meneruskan..." : "Buat Tugas Liputan"}</span>
                    </button>
                    {s.articleUrl && onPreviewArticleBySlug && s.articleUrl.includes("/berita/") && (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                        onClick={() => {
                          const slug = s.articleUrl!.split("/berita/")[1]?.split(/[?#]/)[0];
                          if (slug) onPreviewArticleBySlug(slug);
                        }}
                      >
                        Buka Berita Terkait
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* MODERASI KOMENTAR */}
        {activeTab === "comments" && (
          loadingTab.comments && comments.length === 0 ? (
            <StudioListSkeleton rows={4} />
          ) : (
          <div className="rdx-col-surface">
            {comments.length === 0 ? (
              <div className="rdx-col-empty">Belum ada komentar pembaca.</div>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className="rdx-col-row"
                  style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div className="rdx-story-row-meta">
                      <strong style={{ color: "var(--st-text)" }}>{c.authorName}</strong>
                      <span>pada</span>
                      <em>{c.articleTitle ?? "Berita"}</em>
                      <span className="rdx-pill">{c.status}</span>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      {c.status !== "APPROVED" && (
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-primary rdx-btn-xs"
                          onClick={() => void moderateComment(c.id, "APPROVED")}
                        >
                          <IconCheck size={12} />
                          <span>Setujui</span>
                        </button>
                      )}
                      {c.status !== "HIDDEN" && (
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-raised rdx-btn-xs"
                          onClick={() => void moderateComment(c.id, "HIDDEN")}
                        >
                          Sembunyikan
                        </button>
                      )}
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-xs"
                        aria-label="Hapus komentar"
                        onClick={async () => {
                          await fetch(`/api/comments?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
                          await loadAll();
                        }}
                      >
                        <IconTrash size={12} />
                      </button>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)" }}>{c.body}</p>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* JAJAK PENDAPAT — FULL-WIDTH VISUAL POLL CARDS + SLIDE-OVER CREATOR */}
        {activeTab === "polls" && (
          <>
            <div className="rdx-col-head">
              <span className="rdx-hint tabular">{polls.length} jajak pendapat</span>
              <button
                type="button"
                className="rdx-btn rdx-btn-primary rdx-btn-sm"
                onClick={() => {
                  setPollErr(null);
                  setPollSheetOpen(true);
                }}
              >
                <IconPlus size={14} />
                <span>Buat Polling</span>
              </button>
            </div>

            {loadingTab.polls && polls.length === 0 ? (
              <StudioListSkeleton rows={3} />
            ) : polls.length === 0 ? (
              <div className="rdx-col-surface">
                <div className="rdx-col-empty">
                  <span>Belum ada jajak pendapat. Buat polling untuk disisipkan di artikel.</span>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    onClick={() => {
                      setPollErr(null);
                      setPollSheetOpen(true);
                    }}
                  >
                    <IconPlus size={14} />
                    <span>Buat Polling</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rdx-poll-grid">
                {polls.map((p) => (
                  <article key={p.id} className="rdx-poll-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                      <strong style={{ fontSize: 15, lineHeight: "21px" }}>{p.question}</strong>
                      <span className="rdx-pill" data-tone={p.active ? "selection" : undefined}>
                        {p.active ? "Aktif" : "Ditutup"}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {p.options.map((opt) => {
                        const votes = opt.votes ?? 0;
                        const total = p.totalVotes ?? 0;
                        const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
                        return (
                          <div key={opt.id} className="rdx-poll-opt">
                            <span className="rdx-poll-bar" style={{ width: `${pct}%` }} aria-hidden="true" />
                            <span style={{ position: "relative", fontWeight: 500 }}>{opt.label}</span>
                            <span className="tabular rdx-hint" style={{ position: "relative" }}>
                              {pct}% ({votes})
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        paddingTop: 8,
                        borderTop: "1px solid var(--st-seam)",
                      }}
                    >
                      <span className="rdx-hint tabular">{p.totalVotes} suara</span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                          onClick={() => {
                            void navigator.clipboard?.writeText(p.id);
                            notify({ tone: "success", message: "ID polling disalin untuk balok artikel" });
                          }}
                        >
                          <IconCopy size={12} />
                          <span>Salin ID</span>
                        </button>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-raised rdx-btn-xs"
                          onClick={async () => {
                            await fetch("/api/polls", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: p.id, active: !p.active }),
                            });
                            await loadAll();
                          }}
                        >
                          {p.active ? "Tutup" : "Buka"}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* SLIDE-OVER SHEET: CREATE POLL */}
      <StudioSheet
        open={pollSheetOpen}
        title="Jajak Pendapat Baru"
        subtitle="Sisipkan ke berita lewat balok Polling"
        width="sm"
        onClose={() => !busy && setPollSheetOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost"
              onClick={() => setPollSheetOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !pollQ.trim()}
              onClick={() => void createPoll()}
            >
              {busy ? "Menyimpan..." : "Buat Polling"}
            </button>
          </>
        }
      >
        {pollErr && <div className="rdx-banner" data-tone="danger">{pollErr}</div>}
        <label className="rdx-field">
          <span className="rdx-label">Pertanyaan *</span>
          <input
            className="rdx-input"
            value={pollQ}
            onChange={(e) => setPollQ(e.target.value)}
            placeholder="Bagaimana tanggapan Anda terhadap kebijakan ini?"
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Pilihan Jawaban (1 pilihan per baris)</span>
          <textarea
            className="rdx-textarea"
            rows={5}
            value={pollOpts}
            onChange={(e) => setPollOpts(e.target.value)}
          />
        </label>
      </StudioSheet>
    </div>
  );
}
