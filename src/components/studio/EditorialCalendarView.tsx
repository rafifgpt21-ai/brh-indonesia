"use client";

import { useEffect, useState } from "react";
import type { Article, CategoryItem, EditorAccount, EditorialAssignmentItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { IconPen, IconPlus, IconTrash } from "@/components/Icons";
import { usePublishProgress } from "./PublishProgressProvider";
import { StudioSheet } from "./StudioPrimitives";

interface EditorialCalendarViewProps {
  categories: CategoryItem[];
  users: EditorAccount[];
  embedded?: boolean;
  onOpenArticleId: (articleId: string, createdArticle?: Article) => void;
}

const STATUS_ID: Record<EditorialAssignmentItem["status"], string> = {
  PITCH: "Usulan",
  ASSIGNED: "Ditugaskan",
  IN_PROGRESS: "Ditulis",
  DONE: "Selesai",
  CANCELLED: "Dibatalkan",
};

const PRIORITY_LABEL: Record<EditorialAssignmentItem["priority"], string> = {
  LOW: "Rendah",
  NORMAL: "Normal",
  HIGH: "Tinggi",
  URGENT: "Mendesak",
};

export function EditorialCalendarView({
  categories,
  users,
  embedded = false,
  onOpenArticleId,
}: EditorialCalendarViewProps) {
  const { notify } = usePublishProgress();
  const [items, setItems] = useState<EditorialAssignmentItem[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [category, setCategory] = useState(categories[0]?.name ?? "Nasional");
  const [priority, setPriority] = useState<EditorialAssignmentItem["priority"]>("NORMAL");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch("/api/assignments");
    const data = (await res.json()) as { ok?: boolean; assignments?: EditorialAssignmentItem[] };
    if (data.ok && Array.isArray(data.assignments)) setItems(data.assignments);
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const createTask = async () => {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          brief: brief.trim(),
          category,
          priority,
          status: assigneeId ? "ASSIGNED" : "PITCH",
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
        }),
      });
      if (res.ok) {
        setTitle("");
        setBrief("");
        setDueDate("");
        setSheetOpen(false);
        await load();
        notify({ tone: "success", message: "Rencana liputan ditambahkan" });
      }
    } finally {
      setBusy(false);
    }
  };

  const startDraftFromTask = async (id: string) => {
    const res = await fetch("/api/assignments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "start_draft" }),
    });
    const data = (await res.json()) as { ok?: boolean; articleId?: string; article?: Article };
    if (data.ok && data.articleId) {
      onOpenArticleId(data.articleId, data.article);
    }
  };

  const body = (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="rdx-col-head">
        <span className="rdx-hint tabular">{items.length} tugas &amp; usulan</span>
        <button
          type="button"
          className="rdx-btn rdx-btn-raised rdx-btn-sm"
          onClick={() => setSheetOpen(true)}
        >
          <IconPlus size={14} />
          <span>Tugas Baru</span>
        </button>
      </div>

      <div className="rdx-col-surface">
        {items.length === 0 ? (
          <div className="rdx-col-empty">
            <span>Belum ada rencana liputan.</span>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              onClick={() => setSheetOpen(true)}
            >
              <IconPlus size={14} />
              <span>Tambah Rencana</span>
            </button>
          </div>
        ) : (
          items.map((item) => {
            const displayBrief = item.brief.replace(/\s*\[sumber:[^\]]+\]\s*/g, "").trim();
            return (
              <div
                key={item.id}
                className="rdx-col-row"
                style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15 }}>{item.title}</strong>
                      {(item.priority === "HIGH" || item.priority === "URGENT") && (
                        <span className="rdx-pill" data-tone="warning">
                          {PRIORITY_LABEL[item.priority]}
                        </span>
                      )}
                    </div>
                    <div className="rdx-story-row-meta" style={{ marginTop: 2 }}>
                      <span>{item.category}</span>
                      <span>·</span>
                      <span>{item.assigneeName ?? "Belum ditugaskan"}</span>
                      {item.dueDate && (
                        <>
                          <span>·</span>
                          <span className="tabular">Tenggat {formatShortDateWib(item.dueDate)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                    <select
                      className="rdx-select"
                      style={{ height: 32, fontSize: 12, width: "auto" }}
                      value={item.status}
                      onChange={async (e) => {
                        await fetch("/api/assignments", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: item.id, status: e.target.value }),
                        });
                        await load();
                      }}
                    >
                      {Object.entries(STATUS_ID).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-raised rdx-btn-sm"
                      onClick={() => void startDraftFromTask(item.id)}
                    >
                      <IconPen size={13} />
                      <span>{item.linkedArticleId ? "Buka Naskah" : "Mulai Tulis"}</span>
                    </button>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                      aria-label="Hapus rencana"
                      onClick={async () => {
                        await fetch(`/api/assignments?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
                        await load();
                      }}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                </div>
                {displayBrief && (
                  <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)" }}>
                    {displayBrief}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      <StudioSheet
        open={sheetOpen}
        title="Rencana Liputan Baru"
        onClose={() => !busy && setSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !title.trim()}
              onClick={() => void createTask()}
            >
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </>
        }
      >
        <label className="rdx-field">
          <span className="rdx-label">Topik / Rencana Judul *</span>
          <input
            className="rdx-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Dampak Tarif Tol Baru terhadap Logistik"
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Arahan &amp; Narasumber</span>
          <textarea
            className="rdx-textarea"
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Sudut pandang, data kunci, atau narasumber..."
          />
        </label>
        <div className="rdx-os-grid-2">
          <label className="rdx-field">
            <span className="rdx-label">Rubrik</span>
            <select className="rdx-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Prioritas</span>
            <select
              className="rdx-select"
              value={priority}
              onChange={(e) => setPriority(e.target.value as EditorialAssignmentItem["priority"])}
            >
              <option value="LOW">Rendah</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">Tinggi</option>
              <option value="URGENT">Mendesak</option>
            </select>
          </label>
        </div>
        <div className="rdx-os-grid-2">
          <label className="rdx-field">
            <span className="rdx-label">Penanggung Jawab</span>
            <select className="rdx-select" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Diri sendiri</option>
              {users
                .filter((u) => u.active)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Tenggat</span>
            <input
              type="datetime-local"
              className="rdx-input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        </div>
      </StudioSheet>
    </div>
  );

  return embedded ? body : <div className="rdx-os-pane rdx-scroll">{body}</div>;
}
