"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useNewsroom, type ArticleInput } from "@/lib/news-store";
import {
  FORMAT_LABELS,
  NEWS_CATEGORIES,
  ROLE_LABELS,
  STATUS_LABELS,
  type Article,
  type ArticleFormat,
  type ArticleStatus,
  type NewsCategory,
} from "@/lib/news-types";
import { MEDIA_PRESETS } from "@/lib/seed-data";
import {
  canDeleteSpecificArticle,
  canEditArticle,
  getPermissions,
} from "@/lib/permissions";
import { estimateReadMinutes, formatShortDateWib } from "@/lib/format";
import { ArticleContent } from "@/components/ArticleContent";
import { NewsImage } from "@/components/NewsImage";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconArrowUpRight,
  IconClose,
  IconEye,
  IconHeading,
  IconImage,
  IconList,
  IconLock,
  IconQuote,
  IconSend,
  IconSliders,
  IconTrash,
} from "@/components/Icons";

interface ArticleComposerProps {
  article: Article | null;
  onBack: () => void;
  onSaved: (saved: Article) => void;
  onDeleted: () => void;
}

function makeFormState(article: Article | null, activeAccountId: string): ArticleInput {
  if (article) {
    return {
      id: article.id,
      title: article.title,
      summary: article.summary,
      content: article.content,
      category: article.category,
      format: article.format,
      status: article.status,
      isLead: article.isLead,
      isBreaking: article.isBreaking,
      coverImage: article.coverImage,
      coverCaption: article.coverCaption,
      coverCredit: article.coverCredit,
      tags: article.tags,
      location: article.location,
      authorId: article.authorId,
    };
  }

  return {
    title: "",
    summary: "",
    content: "",
    category: "Nasional",
    format: "STANDARD",
    status: "DRAFT",
    isLead: false,
    isBreaking: false,
    coverImage: MEDIA_PRESETS[0].src,
    coverCaption: MEDIA_PRESETS[0].caption,
    coverCredit: MEDIA_PRESETS[0].credit,
    tags: [],
    location: "Jakarta",
    authorId: activeAccountId,
  };
}

function statusClassName(status: ArticleStatus): string {
  switch (status) {
    case "PUBLISHED":
      return "status-published";
    case "IN_REVIEW":
      return "status-review";
    case "ARCHIVED":
      return "status-archived";
    default:
      return "status-draft";
  }
}

export function ArticleComposer({
  article,
  onBack,
  onSaved,
  onDeleted,
}: ArticleComposerProps) {
  const {
    accounts,
    activeAccount,
    notes,
    saveArticle,
    deleteArticle,
    addNote,
    getAccountById,
  } = useNewsroom();

  const [form, setForm] = useState<ArticleInput>(() =>
    makeFormState(article, activeAccount.id),
  );
  const [tagsText, setTagsText] = useState(() => (article ? article.tags.join(", ") : ""));
  const [previewMode, setPreviewMode] = useState(false);
  const [inspectorVisible, setInspectorVisible] = useState(true);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const perms = getPermissions(activeAccount);
  const editable = article ? canEditArticle(activeAccount, article) : true;
  const deletable = article ? canDeleteSpecificArticle(activeAccount, article) : false;

  const articleNotes = useMemo(() => {
    if (!article) return [];
    return notes
      .filter((n) => n.articleId === article.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [notes, article]);

  const wordCount = useMemo(
    () => form.content.trim().split(/\s+/).filter(Boolean).length,
    [form.content],
  );
  const readMinutes = useMemo(() => estimateReadMinutes(form.content), [form.content]);

  const updateField = <K extends keyof ArticleInput>(key: K, value: ArticleInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setErrorMsg(null);
    setNoticeMsg(null);
  };

  const insertSnippet = (prefix: string, placeholder: string) => {
    if (!editable) return;
    const el = bodyRef.current;
    if (!el) {
      updateField("content", `${form.content}\n\n${prefix}${placeholder}`);
      return;
    }
    const start = el.selectionStart ?? form.content.length;
    const end = el.selectionEnd ?? form.content.length;
    const selected = form.content.slice(start, end) || placeholder;
    const before = form.content.slice(0, start);
    const after = form.content.slice(end);
    const needsLeadingBreak = before.length > 0 && !before.endsWith("\n\n");
    const spacer = needsLeadingBreak ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const nextContent = `${before}${spacer}${prefix}${selected}${after}`;
    updateField("content", nextContent);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = before.length + spacer.length + prefix.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSave = (targetStatus: ArticleStatus) => {
    const parsedTags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const res = saveArticle({
      ...form,
      tags: parsedTags,
      status: targetStatus,
    });

    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? "Gagal menyimpan naskah.");
      return;
    }

    setForm(makeFormState(res.data, activeAccount.id));
    setTagsText(res.data.tags.join(", "));
    setDirty(false);
    setErrorMsg(null);
    setNoticeMsg(
      targetStatus === "PUBLISHED"
        ? "Berita diterbitkan dan tayang di portal."
        : targetStatus === "IN_REVIEW"
          ? "Naskah dikirim ke antrean review."
          : targetStatus === "ARCHIVED"
            ? "Naskah dipindahkan ke arsip."
            : "Draf disimpan.",
    );
    onSaved(res.data);
  };

  const handleLocalUpload = (file: File | undefined) => {
    if (!file || !editable) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg("Ukuran gambar prototipe maksimal 3 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateField("coverImage", reader.result);
        setNoticeMsg("Gambar sampul dimuat untuk pratinjau lokal.");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    const res = addNote(article.id, noteInput);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Gagal menambahkan catatan.");
      return;
    }
    setNoteInput("");
    setErrorMsg(null);
  };

  const handleDelete = () => {
    if (!article) return;
    const res = deleteArticle(article.id);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Gagal menghapus naskah.");
      return;
    }
    onDeleted();
  };

  const primaryActionLabel = perms.canPublish
    ? form.status === "PUBLISHED"
      ? "Perbarui"
      : "Terbitkan"
    : "Kirim Review";

  const primaryActionTarget: ArticleStatus = perms.canPublish ? "PUBLISHED" : "IN_REVIEW";

  const inspectorContent = (
    <>
      <div className="inspector-section">
        <div className="toggle-row">
          <h2 className="inspector-heading">Publikasi</h2>
          <span className={`status-inline ${statusClassName(form.status)}`}>
            <span className="status-dot" aria-hidden="true" />
            <span>{STATUS_LABELS[form.status]}</span>
          </span>
        </div>

        <div className="field-group">
          <label htmlFor="field-category" className="field-label">
            Rubrik
          </label>
          <select
            id="field-category"
            className="well-select"
            value={form.category}
            disabled={!editable}
            onChange={(e) => updateField("category", e.target.value as NewsCategory)}
          >
            {NEWS_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="field-format" className="field-label">
            Format
          </label>
          <select
            id="field-format"
            className="well-select"
            value={form.format}
            disabled={!editable}
            onChange={(e) => updateField("format", e.target.value as ArticleFormat)}
          >
            {(Object.keys(FORMAT_LABELS) as ArticleFormat[]).map((fmt) => (
              <option key={fmt} value={fmt}>
                {FORMAT_LABELS[fmt]}
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="field-location" className="field-label">
            Kota Liputan
          </label>
          <input
            id="field-location"
            type="text"
            className="well-input"
            value={form.location}
            disabled={!editable}
            onChange={(e) => updateField("location", e.target.value)}
            placeholder="Jakarta"
          />
        </div>

        <div className="field-group">
          <label htmlFor="field-author" className="field-label">
            Penulis
          </label>
          <select
            id="field-author"
            className="well-select"
            value={form.authorId}
            disabled={!editable || !perms.canAssignAuthor}
            onChange={(e) => updateField("authorId", e.target.value)}
          >
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name} ({ROLE_LABELS[acc.role]})
              </option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label htmlFor="field-tags" className="field-label">
            Topik (pisahkan koma)
          </label>
          <input
            id="field-tags"
            type="text"
            className="well-input"
            value={tagsText}
            disabled={!editable}
            onChange={(e) => {
              setTagsText(e.target.value);
              setDirty(true);
            }}
            placeholder="Transportasi, Ekonomi"
          />
        </div>

        <div style={{ paddingTop: 6, display: "flex", flexDirection: "column", gap: 8 }}>
          <label className="toggle-row" style={{ cursor: perms.canSetPlacement ? "pointer" : "not-allowed" }}>
            <span>Berita Utama</span>
            <input
              type="checkbox"
              checked={form.isLead}
              disabled={!editable || !perms.canSetPlacement}
              onChange={(e) => updateField("isLead", e.target.checked)}
            />
          </label>
          <label className="toggle-row" style={{ cursor: perms.canSetPlacement ? "pointer" : "not-allowed" }}>
            <span>Berita Kilas</span>
            <input
              type="checkbox"
              checked={form.isBreaking}
              disabled={!editable || !perms.canSetPlacement}
              onChange={(e) => updateField("isBreaking", e.target.checked)}
            />
          </label>
        </div>

        {article && perms.canArchive && form.status !== "ARCHIVED" && (
          <button
            type="button"
            className="btn-ghost btn-compact"
            style={{ justifyContent: "flex-start", alignSelf: "flex-start" }}
            onClick={() => handleSave("ARCHIVED")}
          >
            Arsipkan naskah
          </button>
        )}
      </div>

      <div className="inspector-section">
        <h2 className="inspector-heading">Media Sampul</h2>
        <div className="cover-preview-box">
          <NewsImage
            src={form.coverImage}
            alt={form.coverCaption || "Pratinjau foto sampul"}
            sizes="300px"
          />
        </div>

        <div className="field-group">
          <label htmlFor="field-preset-img" className="field-label">
            Foto Redaksi
          </label>
          <select
            id="field-preset-img"
            className="well-select"
            disabled={!editable}
            value={
              MEDIA_PRESETS.some((p) => p.src === form.coverImage)
                ? form.coverImage
                : "__custom__"
            }
            onChange={(e) => {
              const chosen = MEDIA_PRESETS.find((p) => p.src === e.target.value);
              if (!chosen) return;
              updateField("coverImage", chosen.src);
              if (!form.coverCaption.trim()) updateField("coverCaption", chosen.caption);
              if (!form.coverCredit.trim()) updateField("coverCredit", chosen.credit);
            }}
          >
            {MEDIA_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.src}>
                {preset.label}
              </option>
            ))}
            {!MEDIA_PRESETS.some((p) => p.src === form.coverImage) && (
              <option value="__custom__">Unggahan lokal</option>
            )}
          </select>
        </div>

        {editable && (
          <label className="btn-raised btn-compact" style={{ justifyContent: "center" }}>
            <IconImage size={14} />
            <span>Unggah Gambar</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleLocalUpload(e.target.files?.[0])}
            />
          </label>
        )}

        <div className="field-group">
          <label htmlFor="field-caption" className="field-label">
            Keterangan Foto
          </label>
          <input
            id="field-caption"
            type="text"
            className="well-input"
            value={form.coverCaption}
            disabled={!editable}
            onChange={(e) => updateField("coverCaption", e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="field-credit" className="field-label">
            Kredit Foto
          </label>
          <input
            id="field-credit"
            type="text"
            className="well-input"
            value={form.coverCredit}
            disabled={!editable}
            onChange={(e) => updateField("coverCredit", e.target.value)}
          />
        </div>
      </div>

      {article && (
        <div className="inspector-section">
          <h2 className="inspector-heading">
            Catatan Redaksi ({articleNotes.length})
          </h2>
          <form onSubmit={handleAddNote} className="field-group" style={{ gap: 8 }}>
            <textarea
              aria-label="Tambah catatan redaksi"
              rows={2}
              className="well-textarea"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={`Tulis catatan sebagai ${activeAccount.name}...`}
            />
            <button
              type="submit"
              className="btn-raised btn-compact"
              disabled={!noteInput.trim()}
              style={{ alignSelf: "flex-start" }}
            >
              <IconSend size={13} />
              <span>Kirim</span>
            </button>
          </form>

          {articleNotes.length > 0 && (
            <div className="notes-list">
              {articleNotes.map((note) => {
                const noteAuthor = getAccountById(note.authorId);
                return (
                  <div key={note.id} className="note-item">
                    <div className="note-head">
                      <strong style={{ color: "var(--text-primary)" }}>
                        {noteAuthor?.name ?? "Editor"}
                      </strong>
                      <span className="tabular">{formatShortDateWib(note.createdAt)}</span>
                    </div>
                    <div>{note.message}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {deletable && article && (
        <div className="inspector-section">
          {!confirmDelete ? (
            <button
              type="button"
              className="btn-danger btn-compact"
              style={{ alignSelf: "flex-start" }}
              onClick={() => setConfirmDelete(true)}
            >
              <IconTrash size={14} />
              <span>Hapus naskah</span>
            </button>
          ) : (
            <div className="field-group" style={{ gap: 8 }}>
              <span className="field-error">Hapus permanen naskah ini?</span>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn-ghost btn-compact"
                  onClick={() => setConfirmDelete(false)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="btn-danger btn-compact"
                  onClick={handleDelete}
                >
                  Ya, hapus
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className="studio-main">
      <header className="studio-topbar">
        <div className="studio-topbar-left">
          <button type="button" className="btn-ghost btn-compact" onClick={onBack}>
            <IconArrowLeft size={15} />
            <span>Naskah</span>
          </button>
          <span style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap" }}>
            {!editable
              ? "Baca saja"
              : dirty
                ? "Belum disimpan"
                : article
                  ? "Tersimpan"
                  : "Draf baru"}
          </span>
        </div>

        <div className="studio-topbar-right">
          {article && article.status === "PUBLISHED" && (
            <Link
              href={`/berita/${article.slug}`}
              className="btn-ghost btn-icon btn-compact desktop-only"
              title="Buka di portal"
              aria-label="Buka artikel di portal"
            >
              <IconArrowUpRight size={15} />
            </Link>
          )}

          <button
            type="button"
            className="btn-ghost btn-compact"
            data-selected={previewMode ? "true" : undefined}
            onClick={() => setPreviewMode((prev) => !prev)}
          >
            <IconEye size={14} />
            <span>{previewMode ? "Sunting" : "Pratinjau"}</span>
          </button>

          <button
            type="button"
            className="btn-ghost btn-icon btn-compact desktop-only"
            data-selected={inspectorVisible ? "true" : undefined}
            aria-label="Tampilkan atau sembunyikan pengaturan"
            title="Panel pengaturan"
            onClick={() => setInspectorVisible((prev) => !prev)}
          >
            <IconSliders size={15} />
          </button>

          <button
            type="button"
            className="btn-ghost btn-icon mobile-only"
            aria-label="Pengaturan publikasi"
            onClick={() => setMobileInspectorOpen(true)}
          >
            <IconSliders size={16} />
          </button>

          {editable && (
            <>
              <button
                type="button"
                className="btn-raised btn-compact"
                onClick={() => handleSave("DRAFT")}
              >
                Simpan
              </button>
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={() => handleSave(primaryActionTarget)}
              >
                {primaryActionLabel}
              </button>
            </>
          )}
        </div>
      </header>

      <div
        className="composer-workspace"
        data-inspector-hidden={!inspectorVisible ? "true" : undefined}
      >
        <div className="composer-canvas">
          <div className="composer-sheet">
            {!editable && (
              <div className="inline-banner">
                <IconLock size={15} />
                <span>
                  Akun <strong>{activeAccount.name}</strong> hanya memiliki akses baca untuk naskah ini.
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="inline-banner inline-banner-danger" role="alert">
                <IconAlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            {noticeMsg && (
              <div className="inline-banner" role="status">
                <span>{noticeMsg}</span>
              </div>
            )}

            {previewMode ? (
              <article>
                <div className="meta-line" style={{ marginBottom: 10 }}>
                  <span className="desk-tag">{form.category}</span>
                  <span className="meta-dot">·</span>
                  <span>{form.location || "Jakarta"}</span>
                  <span className="meta-dot">·</span>
                  <span>{getAccountById(form.authorId)?.name ?? activeAccount.name}</span>
                </div>
                <h1 className="article-title" style={{ marginTop: 4 }}>
                  {form.title || "Judul berita belum diisi"}
                </h1>
                <p className="article-lead">
                  {form.summary || "Ringkasan berita belum diisi."}
                </p>
                <figure className="article-figure">
                  <div className="media-frame media-frame-wide">
                    <NewsImage
                      src={form.coverImage}
                      alt={form.coverCaption || form.title || "Sampul"}
                      sizes="720px"
                    />
                  </div>
                  <figcaption className="article-figcaption">
                    <span>{form.coverCaption}</span>
                    <span>{form.coverCredit}</span>
                  </figcaption>
                </figure>
                <ArticleContent content={form.content || "Belum ada isi naskah."} />
              </article>
            ) : (
              <>
                <div className="field-group">
                  <label htmlFor="composer-title" className="sr-only">
                    Judul Berita
                  </label>
                  <textarea
                    id="composer-title"
                    rows={2}
                    className="composer-headline-input"
                    value={form.title}
                    disabled={!editable}
                    onChange={(e) => updateField("title", e.target.value)}
                    placeholder="Tulis judul berita..."
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="composer-summary" className="field-label">
                    Ringkasan
                  </label>
                  <textarea
                    id="composer-summary"
                    rows={2}
                    className="well-textarea"
                    value={form.summary}
                    disabled={!editable}
                    onChange={(e) => updateField("summary", e.target.value)}
                    placeholder="Satu sampai dua kalimat inti berita..."
                  />
                </div>

                <div className="composer-format-inline">
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <button
                      type="button"
                      className="btn-ghost btn-icon btn-compact"
                      title="Sisipkan subjudul (##)"
                      aria-label="Sisipkan subjudul"
                      disabled={!editable}
                      onClick={() => insertSnippet("## ", "Subjudul bagian")}
                    >
                      <IconHeading size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-icon btn-compact"
                      title="Sisipkan kutipan (>)"
                      aria-label="Sisipkan kutipan"
                      disabled={!editable}
                      onClick={() => insertSnippet("> ", '"Kutipan narasumber."')}
                    >
                      <IconQuote size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-icon btn-compact"
                      title="Sisipkan poin daftar (-)"
                      aria-label="Sisipkan daftar"
                      disabled={!editable}
                      onClick={() => insertSnippet("- ", "Poin fakta penting")}
                    >
                      <IconList size={15} />
                    </button>
                  </div>

                  <span className="meta-line tabular">
                    {wordCount} kata · {readMinutes} mnt baca
                  </span>
                </div>

                <div className="field-group">
                  <label htmlFor="composer-body" className="sr-only">
                    Isi Naskah
                  </label>
                  <textarea
                    ref={bodyRef}
                    id="composer-body"
                    className="well-textarea composer-body-textarea"
                    value={form.content}
                    disabled={!editable}
                    onChange={(e) => updateField("content", e.target.value)}
                    placeholder="Mulai tulis laporan di sini..."
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {inspectorVisible && (
          <aside className="composer-inspector" aria-label="Pengaturan publikasi dan catatan">
            {inspectorContent}
          </aside>
        )}
      </div>

      {mobileInspectorOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileInspectorOpen(false)}
        >
          <aside
            className="drawer-sheet drawer-sheet-right"
            aria-label="Pengaturan publikasi"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title" style={{ fontSize: 14 }}>
                Pengaturan &amp; Catatan
              </h2>
              <button
                type="button"
                className="btn-ghost btn-icon"
                aria-label="Tutup pengaturan"
                onClick={() => setMobileInspectorOpen(false)}
              >
                <IconClose size={16} />
              </button>
            </div>
            <div style={{ overflowY: "auto", flex: 1 }}>{inspectorContent}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
