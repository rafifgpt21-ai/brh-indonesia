"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  MEDIA_LIBRARY_FILE_ACCEPT,
  compressImage,
  formatFileSize,
  isLikelyImageFile,
  runWithConcurrency,
} from "@/lib/image-compression";
import { readJsonSafe, uploadMediaFileSafe } from "@/lib/safe-json";
import type { MediaAssetItem } from "@/lib/news-types";
import { IconClose, IconImage, IconSearch, IconTrash, IconUpload } from "@/components/Icons";
import { TactileDatePicker } from "@/components/TactileDatePicker";
import { TactileSelect } from "@/components/TactileSelect";
import { StudioImage } from "./StudioImage";
import { StudioSheet, TactileSwitch } from "./StudioPrimitives";
import { StudioMediaGridSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

interface MediaLibraryViewProps {
  pickerMode?: boolean;
  onSelectAsset?: (asset: MediaAssetItem) => void;
  onClosePicker?: () => void;
  onPreviewArticle?: (articleId: string) => void;
}

export function MediaLibraryView({
  pickerMode = false,
  onSelectAsset,
  onClosePicker,
  onPreviewArticle,
}: MediaLibraryViewProps) {
  const [assets, setAssets] = useState<MediaAssetItem[]>(
    () => getStudioCache<MediaAssetItem[]>("media::")?.data ?? [],
  );
  const [loading, setLoading] = useState<boolean>(() => !getStudioCache("media::"));
  const [selected, setSelected] = useState<MediaAssetItem | null>(null);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [hideUnused, setHideUnused] = useState(true);
  const [recentlyUploadedIds, setRecentlyUploadedIds] = useState<Set<string>>(() => new Set());
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [draggingFiles, setDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Editable metadata for selected asset
  const [altText, setAltText] = useState("");
  const [caption, setCaption] = useState("");
  const [credit, setCredit] = useState("");
  const [folder, setFolder] = useState("Umum");
  const [licenseType, setLicenseType] = useState<MediaAssetItem["licenseType"]>("ORIGINAL");
  const [licenseExpiresAt, setLicenseExpiresAt] = useState("");
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);

  const loadAssets = useCallback(async (force = false) => {
    const qTrim = search.trim();
    const cacheKey = `media:${kindFilter}:${qTrim}`;
    const cached = !force ? getStudioCache<MediaAssetItem[]>(cacheKey) : null;
    if (cached) {
      setAssets(cached.data);
      setLoading(false);
      if (cached.fresh) return;
    } else {
      setLoading(true);
    }
    try {
      const list = await fetchStudioCached<MediaAssetItem[]>(
        cacheKey,
        async () => {
          const params = new URLSearchParams();
          if (qTrim) params.set("q", qTrim);
          if (kindFilter) params.set("kind", kindFilter);
          const res = await fetch(`/api/media/assets?${params.toString()}`);
          const data = (await res.json()) as { ok?: boolean; assets?: MediaAssetItem[] };
          return data.ok && Array.isArray(data.assets) ? data.assets : [];
        },
        { force },
      );
      setAssets(list);
    } finally {
      setLoading(false);
    }
  }, [search, kindFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAssets();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAssets]);

  const pickItem = (item: MediaAssetItem) => {
    setSelected(item);
    setAltText(item.altText);
    setCaption(item.caption);
    setCredit(item.credit);
    setFolder(item.folder);
    setLicenseType(item.licenseType);
    setLicenseExpiresAt(item.licenseExpiresAt ? item.licenseExpiresAt.slice(0, 10) : "");
    setFocalX(item.focalX);
    setFocalY(item.focalY);
    setMsg(null);
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    setUploading(true);
    setUploadProgressText(list.length > 1 ? `Mengunggah 0/${list.length}...` : "Mengoptimalkan...");
    setMsg(null);
    let okCount = 0;
    let doneCount = 0;
    let totalOrigBytes = 0;
    let totalFinalBytes = 0;
    let firstErr: string | null = null;
    const uploadedAssetIds: string[] = [];
    try {
      await runWithConcurrency(list, 3, async (rawFile) => {
        try {
          let uploadFile = rawFile;
          let kind: "image" | "pdf" | "audio" = "image";
          let clientOptimized = false;
          let animated = false;
          let origSize = rawFile.size;
          let width = 0;
          let height = 0;

          if (rawFile.type === "application/pdf" || rawFile.name.toLowerCase().endsWith(".pdf")) {
            kind = "pdf";
          } else if (rawFile.type.startsWith("audio/")) {
            kind = "audio";
          } else if (isLikelyImageFile(rawFile)) {
            const compressed = await compressImage(rawFile, "content");
            uploadFile = compressed.file;
            clientOptimized = compressed.clientOptimized;
            animated = compressed.animated;
            origSize = compressed.originalBytes;
            width = compressed.width;
            height = compressed.height;
          }

          const outcome = await uploadMediaFileSafe({
            file: uploadFile,
            kind,
            folder: "Umum",
            originalSize: origSize,
            width,
            height,
            clientOptimized,
            animated,
          });
          if (!outcome.ok) {
            if (!firstErr) firstErr = outcome.error ?? `Gagal mengunggah ${rawFile.name}`;
          } else {
            okCount += 1;
            if (outcome.data?.assetId) uploadedAssetIds.push(outcome.data.assetId);
            if (kind === "image") {
              totalOrigBytes += outcome.data?.originalSize ?? origSize;
              totalFinalBytes += outcome.data?.size ?? uploadFile.size;
            }
          }
        } catch (err) {
          if (!firstErr) {
            firstErr = err instanceof Error ? err.message : `Gagal memproses ${rawFile.name}`;
          }
        } finally {
          doneCount += 1;
          if (list.length > 1) {
            setUploadProgressText(`Mengunggah ${doneCount}/${list.length}...`);
          }
        }
      });

      if (uploadedAssetIds.length > 0) {
        setRecentlyUploadedIds((prev) => {
          const next = new Set(prev);
          for (const id of uploadedAssetIds) next.add(id);
          return next;
        });
      }
      invalidateStudioCache("media:", true);
      await loadAssets(true);
      const savedPct =
        totalOrigBytes > 0 && totalFinalBytes > 0 && totalFinalBytes < totalOrigBytes
          ? Math.round((1 - totalFinalBytes / totalOrigBytes) * 100)
          : 0;
      const savingsNote = savedPct > 0 ? ` · optimasi WebP hemat ${savedPct}%` : "";
      if (firstErr) {
        setMsg({
          type: "error",
          text: okCount > 0 ? `${okCount} berkas terunggah${savingsNote}; sebagian gagal: ${firstErr}` : firstErr,
        });
      } else if (okCount > 0) {
        setMsg({ type: "ok", text: `${okCount} berkas diunggah ke Galeri Media${savingsNote}.` });
      }
    } finally {
      setUploading(false);
      setUploadProgressText("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onPaneDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDraggingFiles(true);
  };

  const onPaneDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onPaneDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDraggingFiles(false);
  };

  const onPaneDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDraggingFiles(false);
    if (!uploading && e.dataTransfer.files.length > 0) {
      void handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handleFocalClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.min(100, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    setFocalX(x);
    setFocalY(y);
  };

  const saveMetadata = async () => {
    if (!selected) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/media/assets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selected.id,
          focalX,
          focalY,
          altText,
          caption,
          credit,
          folder,
          licenseType,
          licenseExpiresAt: licenseExpiresAt || null,
        }),
      });
      const parsed = await readJsonSafe<{ ok?: boolean; asset?: MediaAssetItem; error?: string }>(
        res,
        "Gagal menyimpan detail media.",
      );
      if (!parsed.ok || !parsed.data?.asset) {
        setMsg({ type: "error", text: parsed.error ?? "Gagal menyimpan detail media." });
        return;
      }
      const savedAsset = parsed.data.asset;
      setAssets((prev) => prev.map((a) => (a.id === savedAsset.id ? { ...a, ...savedAsset } : a)));
      setSelected((prev) => (prev ? { ...prev, ...savedAsset } : null));
      setMsg({ type: "ok", text: "Detail & titik fokus foto disimpan." });
    } finally {
      setSaving(false);
    }
  };

  const deleteAsset = async (asset: MediaAssetItem, force = false) => {
    const res = await fetch(
      `/api/media/assets?id=${encodeURIComponent(asset.id)}${force ? "&force=1" : ""}`,
      { method: "DELETE" },
    );
    const parsed = await readJsonSafe<{ ok?: boolean; error?: string; inUse?: boolean }>(
      res,
      "Gagal menghapus media.",
    );
    if (!parsed.ok) {
      setMsg({ type: "error", text: parsed.error ?? "Gagal menghapus media." });
      return;
    }
    invalidateStudioCache("media:", true);
    setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    if (selected?.id === asset.id) setSelected(null);
    setMsg({ type: "ok", text: "Berkas media dihapus." });
  };

  const unusedCount = useMemo(
    () => assets.filter((a) => (a.usageCount ?? 0) === 0 && !recentlyUploadedIds.has(a.id)).length,
    [assets, recentlyUploadedIds],
  );

  const visibleAssets = useMemo(() => {
    if (!hideUnused) return assets;
    return assets.filter((a) => (a.usageCount ?? 0) > 0 || recentlyUploadedIds.has(a.id));
  }, [assets, hideUnused, recentlyUploadedIds]);

  return (
    <div
      className="rdx-os-pane rdx-scroll rdx-media-drop-pane"
      data-dragging={draggingFiles ? "true" : undefined}
      onDragEnter={onPaneDragEnter}
      onDragOver={onPaneDragOver}
      onDragLeave={onPaneDragLeave}
      onDrop={onPaneDrop}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", flex: 1 }}>
          <div className="rdx-search" style={{ flex: "1 1 200px", maxWidth: 340 }}>
            <span className="rdx-search-icon"><IconSearch size={14} /></span>
            <input
              type="search"
              className="rdx-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama foto, kredit, keterangan..."
            />
          </div>
          <TactileSelect
            className="rdx-filter-select"
            ariaLabel="Filter tipe media"
            searchPlaceholder="Cari tipe media..."
            value={kindFilter}
            onChange={(val) => setKindFilter(val)}
            options={[
              { value: "", label: "Semua Tipe" },
              { value: "cover", label: "Foto Sampul" },
              { value: "image", label: "Foto Isi" },
              { value: "pdf", label: "Dokumen PDF" },
              { value: "audio", label: "Audio" },
            ]}
          />
          <div
            onClick={() => setHideUnused((v) => !v)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              height: 36,
              padding: "0 4px 0 12px",
              borderRadius: "var(--st-r-md)",
              border: "1px solid var(--st-seam-strong)",
              background: "var(--st-raised)",
              fontSize: 12,
              fontWeight: 500,
              color: "var(--st-text-secondary)",
              whiteSpace: "nowrap",
              cursor: "pointer",
              userSelect: "none",
            }}
            title="Sembunyikan media yang belum atau tidak dipakai di konten aktif"
          >
            <span>
              Sembunyikan 0× dipakai{unusedCount > 0 ? ` (${unusedCount})` : ""}
            </span>
            <TactileSwitch
              checked={hideUnused}
              onChange={setHideUnused}
            />
          </div>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={MEDIA_LIBRARY_FILE_ACCEPT}
            style={{ display: "none" }}
            onChange={(e) => void handleUploadFiles(e.target.files)}
          />
          <button type="button" className="rdx-btn rdx-btn-primary" disabled={uploading} onClick={() => fileRef.current?.click()}>
            <IconUpload size={14} />
            <span>{uploading ? (uploadProgressText || "Mengunggah...") : "Unggah Media"}</span>
          </button>
          {pickerMode && onClosePicker && (
            <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-icon" onClick={onClosePicker} aria-label="Tutup">
              <IconClose size={16} />
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="rdx-banner" data-tone={msg.type === "error" ? "danger" : "success"}>
          <span style={{ flex: 1 }}>{msg.text}</span>
          <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-xs" onClick={() => setMsg(null)}>Tutup</button>
        </div>
      )}

      {loading && assets.length === 0 ? (
        <StudioMediaGridSkeleton count={8} />
      ) : visibleAssets.length === 0 ? (
        <div className="rdx-col-surface">
          <div className="rdx-col-empty">
            <IconImage size={24} style={{ color: "var(--st-text-disabled)" }} />
            <div style={{ fontWeight: 600, fontSize: 14 }}>
              {hideUnused && unusedCount > 0
                ? "Semua media di filter ini belum dipakai di artikel"
                : "Belum ada berkas media"}
            </div>
            <div className="rdx-hint">
              {hideUnused && unusedCount > 0
                ? `${unusedCount} berkas berstatus 0× dipakai sedang disembunyikan.`
                : "Unggah foto, dokumen PDF, atau audio untuk dipakai di naskah."}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {hideUnused && unusedCount > 0 ? (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() => setHideUnused(false)}
                >
                  Tampilkan 0× dipakai ({unusedCount})
                </button>
              ) : (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary rdx-btn-sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <IconUpload size={14} />
                  <span>Unggah Media</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
      <div className="rdx-media-grid">
        {visibleAssets.map((asset) => {
          const isImg = asset.mimeType.startsWith("image/");
          return (
            <button
              key={asset.id}
              type="button"
              className="rdx-media-tile"
              data-selected={selected?.id === asset.id ? "true" : undefined}
              onClick={() => pickItem(asset)}
            >
              <div className="rdx-media-thumb">
                {isImg ? (
                  <StudioImage
                    src={asset.url}
                    alt={asset.altText || asset.originalName}
                    className="rdx-img"
                    style={{ objectPosition: `${asset.focalX}% ${asset.focalY}%` }}
                    compact
                  />
                ) : (
                  <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 12, color: "var(--st-text-muted)" }}>
                    {asset.kind.toUpperCase()}
                  </div>
                )}
              </div>
              <div style={{ padding: "8px 10px" }}>
                <div style={{ fontSize: 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {asset.caption || asset.originalName}
                </div>
                <div style={{ fontSize: 11, color: "var(--st-text-muted)" }}>
                  {asset.folder} · Dipakai {asset.usageCount ?? 0}x
                </div>
              </div>
            </button>
          );
        })}
      </div>
      )}

      <StudioSheet
        open={selected !== null}
        onClose={() => setSelected(null)}
        title="Detail & Titik Fokus Media"
        subtitle={selected ? `${selected.originalName} · ${formatFileSize(selected.sizeBytes)}` : undefined}
        width="md"
        footer={
          selected ? (
            <>
              <button
                type="button"
                className="rdx-btn rdx-btn-danger-ghost"
                style={{ marginRight: "auto" }}
                onClick={() => void deleteAsset(selected, false)}
              >
                <IconTrash size={14} />
                <span>Hapus</span>
              </button>
              <button
                type="button"
                className={pickerMode ? "rdx-btn rdx-btn-raised" : "rdx-btn rdx-btn-primary"}
                disabled={saving}
                onClick={() => void saveMetadata()}
              >
                {saving ? "Menyimpan..." : "Simpan Detail"}
              </button>
              {pickerMode && onSelectAsset && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary"
                  onClick={() => onSelectAsset({ ...selected, focalX, focalY, caption, credit, altText })}
                >
                  Pakai Media Ini
                </button>
              )}
            </>
          ) : undefined
        }
      >
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {selected.mimeType.startsWith("image/") && (
              <>
                <div style={{ fontSize: 12, color: "var(--st-text-muted)" }}>
                  Ketuk bagian terpenting foto (mis. wajah narasumber) agar tidak terpotong di HP:
                </div>
                <div className="rdx-focal-stage" onClick={handleFocalClick}>
                  <StudioImage src={selected.url} alt={selected.altText} eager />
                  <span className="rdx-focal-dot" style={{ left: `${focalX}%`, top: `${focalY}%` }} />
                </div>
                <div style={{ fontSize: 11, color: "var(--st-text-muted)" }} className="tabular">
                  Titik Fokus: X {focalX}% · Y {focalY}%
                </div>
              </>
            )}

            {!pickerMode && (selected.usedInArticles?.length ?? 0) > 0 && (
              <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  Dipakai di {selected.usageCount ?? selected.usedInArticles?.length} berita
                </span>
                {selected.usedInArticles?.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                    style={{ justifyContent: "space-between", width: "100%", height: "auto", padding: "6px 8px", textAlign: "left" }}
                    onClick={() => onPreviewArticle?.(art.id)}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {art.title}
                    </span>
                    <span className="rdx-hint" style={{ flexShrink: 0 }}>{art.category}</span>
                  </button>
                ))}
              </div>
            )}

            <label className="rdx-field">
              <span className="rdx-label">Keterangan Foto (Caption)</span>
              <input className="rdx-input" value={caption} onChange={(e) => setCaption(e.target.value)} />
            </label>
            <label className="rdx-field">
              <span className="rdx-label">Teks Alt (Aksesibilitas &amp; Google Image)</span>
              <input className="rdx-input" value={altText} onChange={(e) => setAltText(e.target.value)} />
            </label>
            <div className="rdx-os-grid-2">
              <label className="rdx-field">
                <span className="rdx-label">Kredit / Fotografer</span>
                <input className="rdx-input" value={credit} onChange={(e) => setCredit(e.target.value)} />
              </label>
              <label className="rdx-field">
                <span className="rdx-label">Folder / Rubrik</span>
                <input className="rdx-input" value={folder} onChange={(e) => setFolder(e.target.value)} />
              </label>
            </div>
            <div className="rdx-os-grid-2">
              <label className="rdx-field">
                <span className="rdx-label">Sumber Lisensi</span>
                <TactileSelect
                  value={licenseType}
                  ariaLabel="Sumber Lisensi"
                  searchPlaceholder="Cari sumber lisensi..."
                  onChange={(val) =>
                    setLicenseType(val as MediaAssetItem["licenseType"])
                  }
                  options={[
                    { value: "ORIGINAL", label: "Milik Redaksi BRH" },
                    { value: "AGENCY", label: "Agensi Berita" },
                    { value: "CONTRIBUTOR", label: "Kontributor" },
                    { value: "PUBLIC_DOMAIN", label: "Domain Publik / CC" },
                  ]}
                />
              </label>
              <label className="rdx-field">
                <span className="rdx-label">Masa Berlaku Lisensi</span>
                <TactileDatePicker
                  value={licenseExpiresAt}
                  onChange={(val) => setLicenseExpiresAt(val)}
                  ariaLabel="Masa Berlaku Lisensi"
                />
              </label>
            </div>
          </div>
        )}
      </StudioSheet>
    </div>
  );
}

export function MediaPickerModal({
  open,
  onSelect,
  onClose,
}: {
  open: boolean;
  onSelect: (asset: MediaAssetItem) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="rdx-modal-backdrop" role="dialog" aria-modal="true" aria-label="Pilih dari Galeri Media" onClick={onClose}>
      <div
        className="rdx-modal"
        style={{ maxWidth: 960, width: "96vw", height: "85dvh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rdx-modal-head">
          <strong>Pilih Foto / Berkas dari Galeri Media</strong>
          <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm" onClick={onClose}>
            <IconClose size={15} />
          </button>
        </div>
        <MediaLibraryView pickerMode onSelectAsset={onSelect} onClosePicker={onClose} />
      </div>
    </div>
  );
}
