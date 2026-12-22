"use client";

import { memo, useEffect, useRef, useState, type DragEvent } from "react";
import dynamic from "next/dynamic";
import type { Article, ArticleBlock, ContactOption } from "@/lib/news-types";
import { getVideoEmbedUrl, stripHtml } from "@/lib/article-blocks";
import {
  SUPPORTED_IMAGE_FORMATS_HINT,
  formatCompressionBadge,
  formatFileSize,
  type ImageCompressionResult,
} from "@/lib/image-compression";
import {
  IconArrowDown,
  IconArrowUp,
  IconBarChart,
  IconChevronDown,
  IconClock,
  IconCopy,
  IconFileText,
  IconImage,
  IconInfo,
  IconLayers,
  IconLink,
  IconMessageCircle,
  IconPdf,
  IconQuote,
  IconShare,
  IconTrash,
  IconUpload,
  IconVideo,
  IconVolume,
} from "@/components/Icons";
import { RelatedArticlesBlockEditor } from "./RelatedArticlesBlockEditor";
import { StudioImage } from "./StudioImage";
import { StudioArticleBodySkeleton } from "./StudioSkeletons";
import { TactileSelect } from "@/components/TactileSelect";

const RichTextBlockEditor = dynamic(
  () => import("./RichTextBlockEditor").then((m) => m.RichTextBlockEditor),
  {
    ssr: false,
    loading: () => (
      <div style={{ padding: "14px 28px", display: "grid", gap: 12 }} aria-busy="true" aria-label="Memuat editor teks">
        <div className="rdx-skel" style={{ width: "100%", height: 34, borderRadius: 8 }} />
        <StudioArticleBodySkeleton />
      </div>
    ),
  },
);

const BLOCK_META: Record<
  ArticleBlock["type"],
  { label: string; icon: React.ReactNode }
> = {
  text: { label: "Teks", icon: <IconFileText size={15} /> },
  image: { label: "Foto", icon: <IconImage size={15} /> },
  quote: { label: "Kutipan", icon: <IconQuote size={15} /> },
  callout: { label: "Fakta Kunci", icon: <IconInfo size={15} /> },
  video: { label: "Video", icon: <IconVideo size={15} /> },
  pdf: { label: "Dokumen PDF", icon: <IconPdf size={15} /> },
  link: { label: "Tautan Sumber", icon: <IconLink size={15} /> },
  contact: { label: "Kontak WhatsApp", icon: <IconMessageCircle size={15} /> },
  gallery: { label: "Galeri Foto", icon: <IconLayers size={15} /> },
  comparison: { label: "Sebelum / Sesudah", icon: <IconImage size={15} /> },
  chart: { label: "Grafik & Tabel", icon: <IconBarChart size={15} /> },
  timeline: { label: "Linimasa", icon: <IconClock size={15} /> },
  social: { label: "Media Sosial", icon: <IconShare size={15} /> },
  audio: { label: "Audio / Podcast", icon: <IconVolume size={15} /> },
  related: { label: "Baca Juga", icon: <IconLink size={15} /> },
  poll: { label: "Jajak Pendapat", icon: <IconBarChart size={15} /> },
};

function AutoGrowTextarea({
  id,
  value,
  onChange,
  placeholder,
  className,
  disabled,
  rows = 2,
}: {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  className?: string;
  disabled?: boolean;
  rows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      id={id}
      ref={ref}
      rows={rows}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={className}
    />
  );
}

interface ArticleBlockCardProps {
  block: ArticleBlock;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  hideHeader?: boolean;
  editable: boolean;
  canUploadMedia: boolean;
  isDeleting: boolean;
  previewUrl?: string;
  fallbackPreviewUrl?: string;
  stagedFile?: File;
  compressionInfo?: ImageCompressionResult;
  isCompressing?: boolean;
  compressingLabel?: string;
  contacts: ContactOption[];
  availableArticles?: Article[];
  currentArticleId?: string | null;
  currentArticleSlug?: string | null;
  currentCategory?: string;
  onUpdate: (id: string, patch: Partial<ArticleBlock>) => void;
  onMove: (index: number, direction: "up" | "down") => void;
  onDuplicate: (index: number) => void;
  onRequestRemove: (id: string) => void;
  onConfirmRemove: (id: string) => void;
  onCancelRemove: () => void;
  onTriggerFilePick: (blockId: string) => void;
  onFileDropped: (blockId: string, file: File) => void;
  onUseAsCover?: (blockId: string) => void;
}

export const ArticleBlockCard = memo(function ArticleBlockCard({
  block,
  index,
  isFirst,
  isLast,
  hideHeader = false,
  editable,
  canUploadMedia,
  isDeleting,
  previewUrl,
  fallbackPreviewUrl,
  stagedFile,
  compressionInfo,
  isCompressing = false,
  compressingLabel,
  contacts,
  availableArticles = [],
  currentArticleId,
  currentArticleSlug,
  currentCategory,
  onUpdate,
  onMove,
  onDuplicate,
  onRequestRemove,
  onConfirmRemove,
  onCancelRemove,
  onTriggerFilePick,
  onFileDropped,
  onUseAsCover,
}: ArticleBlockCardProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const dragDepthRef = useRef(0);

  const meta = BLOCK_META[block.type];
  const mediaSrc = previewUrl || block.url || "";
  const embedUrl = block.type === "video" ? getVideoEmbedUrl(block.url) : null;

  const summaryPreview = (() => {
    if (block.type === "text" || block.type === "callout") {
      const plain = stripHtml(block.content);
      return plain.slice(0, 72) || "Kosong";
    }
    if (block.type === "quote") return block.content.slice(0, 72) || "Kutipan kosong";
    if (block.type === "related") {
      const count = block.relatedSlugs?.length ?? 0;
      const heading = block.title?.trim() || "Baca Juga";
      return count > 0 ? `${heading} · ${count} berita` : `${heading} · Belum ada berita`;
    }
    return block.title || block.caption || block.url || "Belum diisi";
  })();

  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !canUploadMedia || block.type !== "image" || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFile(true);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !canUploadMedia || block.type !== "image" || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (block.type !== "image") return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFile(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !canUploadMedia || block.type !== "image") return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFile(false);
    const file = e.dataTransfer.files[0];
    if (file) onFileDropped(block.id, file);
  };

  const indexLabel = String(index + 1).padStart(2, "0");

  return (
    <section
      className="rdx-block"
      data-type={block.type}
      data-collapsed={collapsed ? "true" : undefined}
      aria-label={`${meta.label} ${index + 1}`}
    >
      {!hideHeader && (
        <div className="rdx-block-head">
          <button
            type="button"
            className="rdx-block-type-btn"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            title={collapsed ? "Bentangkan bagian" : "Lipat bagian"}
          >
            <span className="rdx-block-type-icon">{meta.icon}</span>
            <span className="rdx-block-type-label">{meta.label}</span>
            <span className="rdx-block-index tabular">{indexLabel}</span>
            {collapsed && <span className="rdx-block-snippet">— {summaryPreview}</span>}
            <span
              className="rdx-block-chevron"
              style={{ transform: collapsed ? "rotate(-90deg)" : undefined }}
            >
              <IconChevronDown size={14} />
            </span>
          </button>

          {editable && (
            <div className="rdx-block-actions">
              {isDeleting ? (
                <div className="rdx-block-confirm">
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-danger rdx-btn-xs"
                    onClick={() => onConfirmRemove(block.id)}
                  >
                    Hapus
                  </button>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                    onClick={onCancelRemove}
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                    disabled={isFirst}
                    onClick={() => onMove(index, "up")}
                    title="Pindah ke atas"
                    aria-label="Pindah ke atas"
                  >
                    <IconArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                    disabled={isLast}
                    onClick={() => onMove(index, "down")}
                    title="Pindah ke bawah"
                    aria-label="Pindah ke bawah"
                  >
                    <IconArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                    onClick={() => onDuplicate(index)}
                    title="Duplikat"
                    aria-label="Duplikat"
                  >
                    <IconCopy size={14} />
                  </button>

                  <span className="rdx-tb-sep" style={{ height: 14 }} aria-hidden="true" />

                  <button
                    type="button"
                    className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                    onClick={() => onRequestRemove(block.id)}
                    title="Hapus"
                    aria-label="Hapus"
                  >
                    <IconTrash size={14} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {!collapsed && (
        <div className={block.type === "text" ? "rdx-block-body-text" : "rdx-block-body"}>
          {/* TEXT BLOCK (Flattened directly onto manuscript paper) */}
          {block.type === "text" && (
            <RichTextBlockEditor
              content={block.content}
              editable={editable}
              onChange={(html) => onUpdate(block.id, { content: html })}
            />
          )}

          {/* QUOTE BLOCK */}
          {block.type === "quote" && (
            <div className="rdx-quote-editor">
              <div className="rdx-quote-well">
                <span className="rdx-quote-mark" aria-hidden="true">
                  <IconQuote size={18} />
                </span>
                <AutoGrowTextarea
                  id={`q-text-${block.id}`}
                  value={block.content}
                  disabled={!editable}
                  onChange={(val) => onUpdate(block.id, { content: val })}
                  placeholder="Tulis kutipan langsung narasumber..."
                  className="rdx-quote-input"
                  rows={2}
                />
              </div>

              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`q-name-${block.id}`} className="rdx-label">
                    Nama Narasumber
                  </label>
                  <input
                    id={`q-name-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.title ?? ""}
                    onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                    placeholder="Opsional"
                  />
                </div>
                <div className="rdx-field">
                  <label htmlFor={`q-role-${block.id}`} className="rdx-label">
                    Jabatan / Instansi
                  </label>
                  <input
                    id={`q-role-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.caption ?? ""}
                    onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                    placeholder="Opsional"
                  />
                </div>
              </div>
            </div>
          )}

          {/* CALLOUT / FACT BOX */}
          {block.type === "callout" && (
            <div className="rdx-callout-box">
              <div className="rdx-grid-2" style={{ alignItems: "end" }}>
                <div className="rdx-field">
                  <label htmlFor={`c-title-${block.id}`} className="rdx-label">
                    Judul Kotak Fakta
                  </label>
                  <input
                    id={`c-title-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.title ?? ""}
                    onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                    placeholder="Poin Penting / Kronologi"
                  />
                </div>

                <div className="rdx-field">
                  <span className="rdx-label">Gaya Tampilan</span>
                  <div className="rdx-segmented" style={{ justifySelf: "start" }}>
                    {(
                      [
                        { id: "neutral", label: "Netral" },
                        { id: "accent", label: "Sorotan" },
                        { id: "info", label: "Data" },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className="rdx-seg-item"
                        disabled={!editable}
                        data-active={(block.tone ?? "neutral") === t.id ? "true" : undefined}
                        onClick={() => onUpdate(block.id, { tone: t.id })}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <RichTextBlockEditor
                content={block.content}
                editable={editable}
                compact
                framed
                placeholder="Tulis poin fakta utama atau ringkasan data..."
                onChange={(html) => onUpdate(block.id, { content: html })}
              />
            </div>
          )}

          {/* IMAGE OR PDF BLOCK */}
          {(block.type === "image" || block.type === "pdf") && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="rdx-field">
                <label htmlFor={`m-title-${block.id}`} className="rdx-label">
                  {block.type === "image" ? "Judul Foto (Opsional)" : "Judul Dokumen PDF"}
                </label>
                <input
                  id={`m-title-${block.id}`}
                  type="text"
                  className="rdx-input"
                  disabled={!editable}
                  value={block.title ?? ""}
                  onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                  placeholder={
                    block.type === "image"
                      ? "Momen utama liputan..."
                      : "Laporan Audit APBD 2026..."
                  }
                />
              </div>

              <div
                onDragEnter={onDragEnter}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                className="rdx-dropzone"
                data-dragging={draggingFile ? "true" : undefined}
              >
                {isCompressing ? (
                  <div className="rdx-dropzone-empty">
                    <IconUpload size={20} />
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {compressingLabel || "Mengoptimalkan ke WebP..."}
                    </div>
                  </div>
                ) : mediaSrc ? (
                  <div>
                    {block.type === "image" ? (
                      <div className="rdx-media-preview-wrap">
                        <StudioImage
                          src={mediaSrc}
                          fallbackSrc={fallbackPreviewUrl}
                          alt={block.caption || block.title || "Pratinjau foto"}
                          className="rdx-media-preview-img"
                          emptyLabel="Pratinjau foto tidak tersedia"
                          eager
                        />
                      </div>
                    ) : (
                      <div className="rdx-media-pdf-row">
                        <span className="rdx-avatar rdx-avatar-md">
                          <IconPdf size={17} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>
                            {stagedFile?.name || block.title || "Dokumen PDF terlampir"}
                          </div>
                          <div className="rdx-hint tabular">
                            {stagedFile
                              ? `${formatFileSize(stagedFile.size)} · Siap diunggah saat simpan`
                              : "Tersimpan di penyimpanan media"}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="rdx-media-bar">
                      <span className="rdx-hint tabular">
                        {compressionInfo
                          ? formatCompressionBadge(compressionInfo)
                          : stagedFile
                            ? "Siap diunggah saat simpan"
                            : "Tersedia"}
                      </span>

                      {editable && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {block.type === "image" && onUseAsCover && (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                              onClick={() => onUseAsCover(block.id)}
                            >
                              Jadikan Sampul
                            </button>
                          )}
                          {canUploadMedia && (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-raised rdx-btn-sm"
                              onClick={() => onTriggerFilePick(block.id)}
                            >
                              Ganti Berkas
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="rdx-dropzone-empty">
                    <span className="rdx-avatar rdx-avatar-md">
                      {block.type === "image" ? <IconImage size={18} /> : <IconPdf size={18} />}
                    </span>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {block.type === "image"
                        ? draggingFile
                          ? "Lepaskan foto di sini"
                          : "Tarik foto ke sini atau pilih berkas"
                        : "Unggah berkas PDF"}
                    </div>
                    <div className="rdx-hint">
                      {block.type === "image"
                        ? SUPPORTED_IMAGE_FORMATS_HINT
                        : "PDF · maks. 20 MB"}
                    </div>
                    {editable && canUploadMedia && (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-raised"
                        onClick={() => onTriggerFilePick(block.id)}
                      >
                        <IconUpload size={15} />
                        <span>{block.type === "image" ? "Pilih Foto" : "Pilih PDF"}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`m-cap-${block.id}`} className="rdx-label">
                    Keterangan
                  </label>
                  <input
                    id={`m-cap-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.caption ?? ""}
                    onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                    placeholder="Keterangan singkat..."
                  />
                </div>
                {block.type === "image" && (
                  <div className="rdx-field">
                    <label htmlFor={`m-cred-${block.id}`} className="rdx-label">
                      Kredit Foto
                    </label>
                    <input
                      id={`m-cred-${block.id}`}
                      type="text"
                      className="rdx-input"
                      disabled={!editable}
                      value={block.credit ?? ""}
                      onChange={(e) => onUpdate(block.id, { credit: e.target.value })}
                      placeholder="BRH Indonesia / Dok."
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIDEO BLOCK */}
          {block.type === "video" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`v-title-${block.id}`} className="rdx-label">
                    Judul Video (Opsional)
                  </label>
                  <input
                    id={`v-title-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.title ?? ""}
                    onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                    placeholder="Cuplikan konferensi pers..."
                  />
                </div>
                <div className="rdx-field">
                  <label htmlFor={`v-url-${block.id}`} className="rdx-label">
                    Tautan YouTube / Vimeo
                  </label>
                  <input
                    id={`v-url-${block.id}`}
                    type="url"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.url ?? ""}
                    onChange={(e) => onUpdate(block.id, { url: e.target.value })}
                    placeholder="https://youtube.com/watch?v=..."
                  />
                </div>
              </div>
              {embedUrl && (
                <div className="video-embed-frame">
                  <iframe
                    src={embedUrl}
                    title={block.title || "Pratinjau video"}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
              <div className="rdx-field">
                <label htmlFor={`v-cap-${block.id}`} className="rdx-label">
                  Keterangan Video (Opsional)
                </label>
                <input
                  id={`v-cap-${block.id}`}
                  type="text"
                  className="rdx-input"
                  disabled={!editable}
                  value={block.caption ?? ""}
                  onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                  placeholder="Konteks singkat video..."
                />
              </div>
            </div>
          )}

          {/* LINK / SOURCE BLOCK */}
          {block.type === "link" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`l-title-${block.id}`} className="rdx-label">
                    Judul Tautan / Sumber
                  </label>
                  <input
                    id={`l-title-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.title ?? ""}
                    onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                    placeholder="Laporan Resmi BPS 2026"
                  />
                </div>
                <div className="rdx-field">
                  <label htmlFor={`l-url-${block.id}`} className="rdx-label">
                    URL Sumber
                  </label>
                  <input
                    id={`l-url-${block.id}`}
                    type="url"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.url ?? ""}
                    onChange={(e) => onUpdate(block.id, { url: e.target.value })}
                    placeholder="https://sumber-resmi.go.id/data"
                  />
                </div>
              </div>
              <div className="rdx-field">
                <label htmlFor={`l-cap-${block.id}`} className="rdx-label">
                  Catatan Singkat (Opsional)
                </label>
                <input
                  id={`l-cap-${block.id}`}
                  type="text"
                  className="rdx-input"
                  disabled={!editable}
                  value={block.caption ?? ""}
                  onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                  placeholder="Relevansi sumber rujukan..."
                />
              </div>
            </div>
          )}

          {/* WHATSAPP CONTACT BLOCK */}
          {block.type === "gallery" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.title ?? ""}
                onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                placeholder="Judul galeri foto..."
              />
              {(block.items ?? []).map((slide, sIdx) => (
                <div key={sIdx} className="rdx-grid-2" style={{ padding: 8, background: "var(--st-panel)", borderRadius: 18 }}>
                  <input
                    className="rdx-input"
                    disabled={!editable}
                    value={slide.url}
                    onChange={(e) => {
                      const next = [...(block.items ?? [])];
                      next[sIdx] = { ...slide, url: e.target.value };
                      onUpdate(block.id, { items: next });
                    }}
                    placeholder="URL foto (atau salin dari Galeri Media)"
                  />
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className="rdx-input"
                      disabled={!editable}
                      value={slide.caption ?? ""}
                      onChange={(e) => {
                        const next = [...(block.items ?? [])];
                        next[sIdx] = { ...slide, caption: e.target.value };
                        onUpdate(block.id, { items: next });
                      }}
                      placeholder="Keterangan foto"
                    />
                    {editable && (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                        onClick={() =>
                          onUpdate(block.id, {
                            items: (block.items ?? []).filter((_, i) => i !== sIdx),
                          })
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {editable && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() =>
                    onUpdate(block.id, {
                      items: [...(block.items ?? []), { url: "", caption: "", credit: "BRH Indonesia" }],
                    })
                  }
                >
                  + Tambah Slide Foto
                </button>
              )}
            </div>
          )}

          {block.type === "comparison" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.title ?? ""}
                onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                placeholder="Judul perbandingan (mis. Kondisi Jalan Sebelum & Sesudah Revitalisasi)"
              />
              <div className="rdx-grid-2">
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.url ?? ""}
                  onChange={(e) => onUpdate(block.id, { url: e.target.value })}
                  placeholder="URL Foto Kiri (Sebelum)"
                />
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.secondaryUrl ?? ""}
                  onChange={(e) => onUpdate(block.id, { secondaryUrl: e.target.value })}
                  placeholder="URL Foto Kanan (Sesudah)"
                />
              </div>
              <div className="rdx-grid-2">
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.caption ?? ""}
                  onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                  placeholder="Label Kiri (mis. 2024)"
                />
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.secondaryCaption ?? ""}
                  onChange={(e) => onUpdate(block.id, { secondaryCaption: e.target.value })}
                  placeholder="Label Kanan (mis. 2026)"
                />
              </div>
            </div>
          )}

          {block.type === "chart" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="rdx-grid-2">
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.title ?? ""}
                  onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                  placeholder="Judul grafik/tabel data..."
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <TactileSelect
                    disabled={!editable}
                    ariaLabel="Tipe tampilan data"
                    searchPlaceholder="Cari tampilan..."
                    style={{ flex: 1 }}
                    value={block.chartType ?? "bar"}
                    onChange={(val) =>
                      onUpdate(block.id, {
                        chartType: val as "bar" | "line" | "table",
                      })
                    }
                    options={[
                      { value: "bar", label: "Grafik Batang" },
                      { value: "table", label: "Tabel Rapi" },
                    ]}
                  />
                  <input
                    className="rdx-input"
                    style={{ width: 84 }}
                    disabled={!editable}
                    value={block.chartUnit ?? ""}
                    onChange={(e) => onUpdate(block.id, { chartUnit: e.target.value })}
                    placeholder="Satuan (%)"
                  />
                </div>
              </div>
              {(block.chartData ?? []).map((row, rIdx) => (
                <div key={rIdx} style={{ display: "flex", gap: 6 }}>
                  <input
                    className="rdx-input"
                    style={{ flex: 2 }}
                    disabled={!editable}
                    value={row.label}
                    onChange={(e) => {
                      const next = [...(block.chartData ?? [])];
                      next[rIdx] = { ...row, label: e.target.value };
                      onUpdate(block.id, { chartData: next });
                    }}
                    placeholder="Label (mis. 2026)"
                  />
                  <input
                    type="number"
                    className="rdx-input tabular"
                    style={{ flex: 1 }}
                    disabled={!editable}
                    value={row.value}
                    onChange={(e) => {
                      const next = [...(block.chartData ?? [])];
                      next[rIdx] = { ...row, value: Number(e.target.value) || 0 };
                      onUpdate(block.id, { chartData: next });
                    }}
                  />
                  {editable && (
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                      onClick={() =>
                        onUpdate(block.id, {
                          chartData: (block.chartData ?? []).filter((_, i) => i !== rIdx),
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              {editable && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() =>
                    onUpdate(block.id, {
                      chartData: [...(block.chartData ?? []), { label: "Item Baru", value: 50 }],
                    })
                  }
                >
                  + Tambah Baris Data
                </button>
              )}
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.caption ?? ""}
                onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                placeholder="Sumber data (mis. BPS, 2026)"
              />
            </div>
          )}

          {block.type === "timeline" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.title ?? ""}
                onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                placeholder="Judul linimasa kronologi..."
              />
              {(block.timeline ?? []).map((step, tIdx) => (
                <div key={tIdx} style={{ display: "flex", flexDirection: "column", gap: 6, padding: 8, background: "var(--st-panel)", borderRadius: 18 }}>
                  <div className="rdx-grid-2">
                    <input
                      className="rdx-input"
                      disabled={!editable}
                      value={step.date}
                      onChange={(e) => {
                        const next = [...(block.timeline ?? [])];
                        next[tIdx] = { ...step, date: e.target.value };
                        onUpdate(block.id, { timeline: next });
                      }}
                      placeholder="Tanggal / Tahap"
                    />
                    <input
                      className="rdx-input"
                      disabled={!editable}
                      value={step.title}
                      onChange={(e) => {
                        const next = [...(block.timeline ?? [])];
                        next[tIdx] = { ...step, title: e.target.value };
                        onUpdate(block.id, { timeline: next });
                      }}
                      placeholder="Judul peristiwa"
                    />
                  </div>
                  <input
                    className="rdx-input"
                    disabled={!editable}
                    value={step.description}
                    onChange={(e) => {
                      const next = [...(block.timeline ?? [])];
                      next[tIdx] = { ...step, description: e.target.value };
                      onUpdate(block.id, { timeline: next });
                    }}
                    placeholder="Keterangan singkat..."
                  />
                </div>
              ))}
              {editable && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() =>
                    onUpdate(block.id, {
                      timeline: [...(block.timeline ?? []), { date: "", title: "", description: "" }],
                    })
                  }
                >
                  + Tambah Titik Kronologi
                </button>
              )}
            </div>
          )}

          {block.type === "social" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.url ?? ""}
                onChange={(e) => onUpdate(block.id, { url: e.target.value })}
                placeholder="Tempel tautan unggahan X / Instagram / TikTok / Threads..."
              />
              <div className="rdx-grid-2">
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.title ?? ""}
                  onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                  placeholder="Judul singkat unggahan"
                />
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.caption ?? ""}
                  onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                  placeholder="Keterangan konteks"
                />
              </div>
            </div>
          )}

          {block.type === "audio" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.url ?? ""}
                onChange={(e) => onUpdate(block.id, { url: e.target.value })}
                placeholder="URL berkas audio MP3/M4A (unggah via Galeri Media)"
              />
              <div className="rdx-grid-2">
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.title ?? ""}
                  onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                  placeholder="Judul rekaman / wawancara"
                />
                <input
                  className="rdx-input"
                  disabled={!editable}
                  value={block.caption ?? ""}
                  onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                  placeholder="Narasumber / durasi"
                />
              </div>
            </div>
          )}

          {block.type === "related" && (
            <RelatedArticlesBlockEditor
              blockId={block.id}
              title={block.title ?? ""}
              relatedSlugs={block.relatedSlugs ?? []}
              relatedItems={block.relatedItems}
              editable={editable}
              availableArticles={availableArticles}
              currentArticleId={currentArticleId}
              currentArticleSlug={currentArticleSlug}
              currentCategory={currentCategory}
              onChangeTitle={(nextTitle) => onUpdate(block.id, { title: nextTitle })}
              onChangeRelated={(relatedSlugs, relatedItems) =>
                onUpdate(block.id, { relatedSlugs, relatedItems })
              }
            />
          )}

          {block.type === "poll" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input
                className="rdx-input"
                disabled={!editable}
                value={block.pollId ?? ""}
                onChange={(e) => onUpdate(block.id, { pollId: e.target.value.trim() })}
                placeholder="Tempel ID Polling dari menu Komunitas & Aduan → Jajak Pendapat"
              />
            </div>
          )}

          {block.type === "contact" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`wa-pick-${block.id}`} className="rdx-label">
                    Kontak Redaksi
                  </label>
                  <TactileSelect
                    id={`wa-pick-${block.id}`}
                    disabled={!editable}
                    ariaLabel="Kontak Redaksi"
                    searchPlaceholder="Cari kontak redaksi..."
                    value={
                      contacts.some((c) => c.phone === block.content)
                        ? block.content
                        : block.content
                          ? "__custom__"
                          : ""
                    }
                    onChange={(val) => {
                      if (val === "__custom__") {
                        onUpdate(block.id, { content: "62" });
                      } else {
                        onUpdate(block.id, { content: val });
                      }
                    }}
                    options={[
                      { value: "", label: "Pilih kontak tim..." },
                      ...contacts.map((c) => ({
                        value: c.phone,
                        label: `${c.name} (${c.phone})`,
                      })),
                      { value: "__custom__", label: "Masukkan nomor manual..." },
                    ]}
                  />
                </div>

                <div className="rdx-field">
                  <label htmlFor={`wa-num-${block.id}`} className="rdx-label">
                    Nomor WhatsApp (62...)
                  </label>
                  <input
                    id={`wa-num-${block.id}`}
                    type="tel"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.content}
                    onChange={(e) =>
                      onUpdate(block.id, { content: e.target.value.replace(/[^\d]/g, "") })
                    }
                    placeholder="6281234567890"
                  />
                </div>
              </div>

              <div className="rdx-grid-2">
                <div className="rdx-field">
                  <label htmlFor={`wa-lbl-${block.id}`} className="rdx-label">
                    Label Tombol
                  </label>
                  <input
                    id={`wa-lbl-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.title ?? ""}
                    onChange={(e) => onUpdate(block.id, { title: e.target.value })}
                    placeholder="Kirim Info ke Redaksi via WhatsApp"
                  />
                </div>
                <div className="rdx-field">
                  <label htmlFor={`wa-msg-${block.id}`} className="rdx-label">
                    Pesan Pembuka (Opsional)
                  </label>
                  <input
                    id={`wa-msg-${block.id}`}
                    type="text"
                    className="rdx-input"
                    disabled={!editable}
                    value={block.caption ?? ""}
                    onChange={(e) => onUpdate(block.id, { caption: e.target.value })}
                    placeholder="Halo redaksi BRH..."
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
});
