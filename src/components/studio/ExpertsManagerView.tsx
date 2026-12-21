"use client";

import { useMemo, useRef, useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  ROLE_LABELS,
  type EditorAccount,
  type ExpertClearanceMode,
  type ExpertColumnistItem,
} from "@/lib/news-types";
import { getPermissions, hasExpertClearance } from "@/lib/permissions";
import { IMAGE_FILE_ACCEPT, compressImage } from "@/lib/image-compression";
import { getInitials, slugify } from "@/lib/format";
import { TactileSelect } from "@/components/TactileSelect";
import {
  IconAlertCircle,
  IconArrowUpRight,
  IconCheck,
  IconClose,
  IconImage,
  IconPen,
  IconPlus,
  IconSearch,
  IconShield,
  IconTrash,
  IconUpload,
} from "@/components/Icons";
import { MediaPickerModal } from "./MediaLibraryView";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet, TactileSwitch } from "./StudioPrimitives";

interface ExpertsManagerViewProps {
  currentUser: EditorAccount;
  experts: ExpertColumnistItem[];
  users: EditorAccount[];
  onExpertsChange: (next: ExpertColumnistItem[]) => void;
  onRefreshUsers?: () => Promise<void>;
  onWriteForExpert?: (expertId: string) => void;
}

export function ExpertsManagerView({
  currentUser,
  experts,
  users,
  onExpertsChange,
  onRefreshUsers,
  onWriteForExpert,
}: ExpertsManagerViewProps) {
  const { notify } = usePublishProgress();
  const perms = getPermissions(currentUser);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  // Sheet form state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [title, setTitle] = useState("");
  const [organization, setOrganization] = useState("");
  const [expertise, setExpertise] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [bio, setBio] = useState("");
  const [clearanceMode, setClearanceMode] = useState<ExpertClearanceMode>("RESTRICTED");
  const [clearedEditorIds, setClearedEditorIds] = useState<string[]>([]);
  const [active, setActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(100);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const editingExpert = useMemo(
    () => (editingId ? experts.find((e) => e.id === editingId) ?? null : null),
    [experts, editingId],
  );

  // Active non-SUPER_ADMIN editors that can be granted explicit clearance
  const selectableEditors = useMemo(() => {
    return users
      .filter((u) => u.active && u.role !== "SUPER_ADMIN")
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [users]);

  const userById = useMemo(() => {
    const map = new Map<string, EditorAccount>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const filteredExperts = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return experts.filter((exp) => {
      if (statusFilter === "ACTIVE" && !exp.active) return false;
      if (statusFilter === "INACTIVE" && exp.active) return false;
      if (!needle) return true;
      return (
        exp.name.toLowerCase().includes(needle) ||
        exp.title.toLowerCase().includes(needle) ||
        exp.organization.toLowerCase().includes(needle) ||
        exp.expertise.toLowerCase().includes(needle) ||
        exp.slug.toLowerCase().includes(needle)
      );
    });
  }, [experts, search, statusFilter]);

  const openCreateSheet = () => {
    setEditingId(null);
    setName("");
    setSlug("");
    setSlugEdited(false);
    setTitle("");
    setOrganization("");
    setExpertise("");
    setAvatarUrl("");
    setBio("");
    setClearanceMode("RESTRICTED");
    // Pre-select creator if not SUPER_ADMIN so they don't accidentally lock themselves out
    setClearedEditorIds(currentUser.role === "SUPER_ADMIN" ? [] : [currentUser.id]);
    setActive(true);
    setSortOrder(100);
    setFormError(null);
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const openEditSheet = (exp: ExpertColumnistItem) => {
    setEditingId(exp.id);
    setName(exp.name);
    setSlug(exp.slug);
    setSlugEdited(true);
    setTitle(exp.title);
    setOrganization(exp.organization);
    setExpertise(exp.expertise);
    setAvatarUrl(exp.avatarUrl ?? "");
    setBio(exp.bio);
    setClearanceMode(exp.clearanceMode);
    setClearedEditorIds([...exp.clearedEditorIds]);
    setActive(exp.active);
    setSortOrder(exp.sortOrder);
    setFormError(null);
    setConfirmDelete(false);
    setSheetOpen(true);
  };

  const toggleClearedEditor = (editorId: string) => {
    setClearedEditorIds((prev) =>
      prev.includes(editorId) ? prev.filter((id) => id !== editorId) : [...prev, editorId],
    );
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    setFormError(null);
    try {
      const compressed = await compressImage(file, "avatar");
      const fd = new FormData();
      fd.append("file", compressed.file);
      fd.append("kind", "avatar");
      fd.append("originalSize", String(compressed.originalBytes));
      if (compressed.width > 0) fd.append("width", String(compressed.width));
      if (compressed.height > 0) fd.append("height", String(compressed.height));
      if (compressed.clientOptimized) fd.append("clientOptimized", "1");
      const res = await fetch("/api/media/upload", { method: "POST", body: fd });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        throw new Error(data.error ?? "Gagal mengunggah foto profil pakar.");
      }
      setAvatarUrl(data.url);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    if (name.trim().length < 2) {
      setFormError("Nama pakar minimal 2 karakter.");
      return;
    }
    setSaving(true);
    setFormError(null);

    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        title: title.trim(),
        organization: organization.trim(),
        expertise: expertise.trim(),
        avatarUrl: avatarUrl.trim() || null,
        bio: bio.trim(),
        clearanceMode,
        active,
        sortOrder,
        clearedEditorIds,
      };

      const res = await fetch(
        editingId ? `/api/experts/${encodeURIComponent(editingId)}` : "/api/experts",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        expert?: ExpertColumnistItem;
      };
      if (!res.ok || !data.ok || !data.expert) {
        setFormError(data.error ?? "Gagal menyimpan profil pakar.");
        return;
      }

      const saved = data.expert;
      if (editingId) {
        onExpertsChange(experts.map((e) => (e.id === saved.id ? saved : e)));
      } else {
        onExpertsChange([saved, ...experts]);
      }
      if (onRefreshUsers) {
        void onRefreshUsers();
      }
      setSheetOpen(false);
      notify({
        tone: "success",
        message: editingId ? `Profil ${saved.name} diperbarui` : `Pakar ${saved.name} ditambahkan`,
      });
    } catch {
      setFormError("Gagal menghubungi server. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (exp: ExpertColumnistItem, nextActive: boolean) => {
    try {
      const res = await fetch(`/api/experts/${encodeURIComponent(exp.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        expert?: ExpertColumnistItem;
      };
      if (!res.ok || !data.ok || !data.expert) {
        notify({ tone: "danger", message: data.error ?? "Gagal mengubah status pakar." });
        return;
      }
      onExpertsChange(experts.map((e) => (e.id === data.expert!.id ? data.expert! : e)));
      notify({
        tone: "neutral",
        message: nextActive ? `${exp.name} diaktifkan` : `${exp.name} dinonaktifkan`,
      });
    } catch {
      notify({ tone: "danger", message: "Gagal mengubah status pakar." });
    }
  };

  const handleDelete = async () => {
    if (!editingExpert) return;
    setDeleting(true);
    setFormError(null);
    try {
      const qs = editingExpert.articleCount > 0 ? "?detach=1" : "";
      const res = await fetch(`/api/experts/${encodeURIComponent(editingExpert.id)}${qs}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setFormError(data.error ?? "Gagal menghapus pakar.");
        return;
      }
      onExpertsChange(experts.filter((e) => e.id !== editingExpert.id));
      if (onRefreshUsers) {
        void onRefreshUsers();
      }
      setSheetOpen(false);
      notify({ tone: "neutral", message: `Profil ${editingExpert.name} dihapus` });
    } finally {
      setDeleting(false);
    }
  };

  const describeClearance = (exp: ExpertColumnistItem): string => {
    if (exp.clearanceMode === "ALL_CLEARED") {
      return exp.clearedEditorIds.length > 0
        ? `Semua editor berizin kolom + ${exp.clearedEditorIds.length} khusus`
        : "Semua editor berizin kolom";
    }
    const names = exp.clearedEditorIds
      .map((id) => userById.get(id)?.name ?? exp.clearedEditors?.find((e) => e.id === id)?.name)
      .filter((n): n is string => Boolean(n));
    if (names.length === 0) return "Terbatas · Hanya Master Admin";
    if (names.length <= 2) return `Terbatas · ${names.join(", ")}`;
    return `Terbatas · ${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  };

  const globalClearedCount = useMemo(
    () => selectableEditors.filter((u) => getPermissions(u).canWriteExpertColumn).length,
    [selectableEditors],
  );

  return (
    <div className="rdx-os-pane rdx-scroll" style={{ gap: 12 }}>
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_FILE_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleAvatarUpload(file);
          e.target.value = "";
        }}
      />

      {/* Top Filter & Action Bar */}
      <div className="rdx-space-header" style={{ gap: 10, flexWrap: "wrap" }}>
        <div className="rdx-filter-controls" style={{ flex: "1 1 320px" }}>
          <div className="rdx-search rdx-filter-search">
            <span className="rdx-search-icon">
              <IconSearch size={15} />
            </span>
            <input
              type="search"
              className="rdx-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pakar, jabatan, atau bidang..."
              aria-label="Cari pakar"
            />
            {search && (
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs rdx-search-clear"
                onClick={() => setSearch("")}
                aria-label="Hapus pencarian"
              >
                <IconClose size={13} />
              </button>
            )}
          </div>

          <TactileSelect
            className="rdx-filter-select rdx-filter-select-sm"
            ariaLabel="Filter status pakar"
            searchPlaceholder="Cari status..."
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as "ALL" | "ACTIVE" | "INACTIVE")}
            options={[
              { value: "ALL", label: `Semua (${experts.length})` },
              { value: "ACTIVE", label: "Aktif" },
              { value: "INACTIVE", label: "Nonaktif" },
            ]}
          />
        </div>

        {perms.canManageExperts && (
          <button type="button" className="rdx-btn rdx-btn-primary" onClick={openCreateSheet}>
            <IconPlus size={15} />
            <span>Tambah Pakar</span>
          </button>
        )}
      </div>

      {/* Full-Width Single-Surface Collection */}
      {filteredExperts.length === 0 ? (
        <div className="rdx-col-empty">
          <p style={{ margin: 0, color: "var(--st-text-muted)", fontSize: 13 }}>
            {experts.length === 0
              ? "Belum ada profil pakar. Tambahkan pakar lalu tentukan editor mana yang punya clearance untuk menulis atas namanya."
              : "Tidak ada profil pakar yang cocok dengan pencarian."}
          </p>
          {experts.length === 0 && perms.canManageExperts && (
            <button type="button" className="rdx-btn rdx-btn-primary" onClick={openCreateSheet}>
              <IconPlus size={15} />
              <span>Tambah Pakar Pertama</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rdx-col-surface">
          {filteredExperts.map((exp) => {
            const canWriteThis = exp.active && hasExpertClearance(currentUser, exp);
            const subtitleParts = [exp.title, exp.organization, exp.expertise].filter(Boolean);
            return (
              <div
                key={exp.id}
                className="rdx-col-row"
                data-clickable="true"
                role="button"
                tabIndex={0}
                style={{ opacity: exp.active ? 1 : 0.62 }}
                onClick={() => openEditSheet(exp)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openEditSheet(exp);
                  }
                }}
              >
                <span
                  className="rdx-avatar rdx-avatar-lg"
                  style={{ width: 44, height: 44, fontSize: 14, flexShrink: 0 }}
                  aria-hidden="true"
                >
                  {exp.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={exp.avatarUrl} alt={exp.name} />
                  ) : (
                    getInitials(exp.name)
                  )}
                </span>

                <div className="rdx-col-row-main">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="rdx-col-row-title">{exp.name}</span>
                    {!exp.active && <span className="rdx-pill">Nonaktif</span>}
                  </div>
                  {subtitleParts.length > 0 && (
                    <div className="rdx-col-row-meta" style={{ color: "var(--st-text-secondary)" }}>
                      {subtitleParts.join(" · ")}
                    </div>
                  )}
                  <div className="rdx-col-row-meta">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <IconShield size={12} />
                      <span>{describeClearance(exp)}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular">{exp.articleCount} artikel</span>
                  </div>
                </div>

                <div className="rdx-col-row-actions" onClick={(e) => e.stopPropagation()}>
                  {canWriteThis && onWriteForExpert && (
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-raised rdx-btn-xs"
                      onClick={() => onWriteForExpert(exp.id)}
                    >
                      <IconPen size={12} />
                      <span>Tulis</span>
                    </button>
                  )}
                  {exp.active && (
                    <Link
                      href={`/kolom/${exp.slug}`}
                      target="_blank"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                      title={`Buka halaman /kolom/${exp.slug}`}
                      aria-label={`Buka halaman ${exp.name}`}
                    >
                      <IconArrowUpRight size={14} />
                    </Link>
                  )}
                  <TactileSwitch
                    label=""
                    checked={exp.active}
                    onChange={(next) => void handleToggleActive(exp, next)}
                  />
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                    onClick={() => openEditSheet(exp)}
                  >
                    Atur
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Slide-Over / Bottom Sheet for Expert Profile & Editor Clearance */}
      <StudioSheet
        open={sheetOpen}
        onClose={() => !saving && setSheetOpen(false)}
        title={editingId ? `Kelola Pakar — ${editingExpert?.name ?? ""}` : "Tambah Pakar Baru"}
        subtitle="Atur profil publik dan batasi editor yang memiliki clearance."
        width="md"
        footer={
          <>
            {editingExpert && !confirmDelete && (
              <button
                type="button"
                className="rdx-btn rdx-btn-danger-ghost"
                style={{ marginRight: "auto" }}
                disabled={saving || deleting}
                onClick={() => setConfirmDelete(true)}
              >
                <IconTrash size={14} />
                <span>Hapus</span>
              </button>
            )}
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost"
              disabled={saving || deleting}
              onClick={() => setSheetOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={saving || deleting || uploadingAvatar}
              onClick={() => void handleSave()}
            >
              {saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Simpan Pakar"}
            </button>
          </>
        }
      >
        {formError && (
          <div className="rdx-banner" data-tone="danger" role="alert">
            <IconAlertCircle size={15} />
            <span>{formError}</span>
          </div>
        )}

        {confirmDelete && editingExpert && (
          <div className="rdx-inset-box" style={{ borderColor: "var(--st-danger)" }}>
            <p className="rdx-error-text" style={{ margin: "0 0 8px", fontSize: 13 }}>
              Hapus profil <strong>{editingExpert.name}</strong>?
              {editingExpert.articleCount > 0
                ? ` Atribusi pakar pada ${editingExpert.articleCount} artikel akan dilepas (isi artikel tetap aman).`
                : ""}
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                onClick={() => setConfirmDelete(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-danger rdx-btn-sm"
                disabled={deleting}
                onClick={() => void handleDelete()}
              >
                {deleting ? "Menghapus..." : "Ya, Hapus Pakar"}
              </button>
            </div>
          </div>
        )}

        {/* Portrait Photo */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span
            className="rdx-avatar"
            style={{ width: 72, height: 72, fontSize: 22, flexShrink: 0 }}
            aria-hidden="true"
          >
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt={name || "Foto Pakar"} />
            ) : (
              getInitials(name || "PK")
            )}
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 180 }}>
            <span className="rdx-label">Foto Profil Pakar (Bulat)</span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
              >
                <IconUpload size={14} />
                <span>{uploadingAvatar ? "Mengunggah..." : "Unggah Foto"}</span>
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                onClick={() => setMediaPickerOpen(true)}
              >
                <IconImage size={14} />
                <span>Galeri</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                  onClick={() => setAvatarUrl("")}
                >
                  Hapus
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Identity Fields */}
        <div className="rdx-field">
          <label htmlFor="exp-name" className="rdx-label">
            Nama Lengkap &amp; Gelar *
          </label>
          <input
            id="exp-name"
            type="text"
            className="rdx-input"
            value={name}
            onChange={(e) => {
              const val = e.target.value;
              setName(val);
              if (!editingId && !slugEdited) {
                setSlug(slugify(val));
              }
            }}
            placeholder="Prof. Dr. Ermaya Suradinata"
          />
        </div>

        <div className="rdx-field">
          <label htmlFor="exp-slug" className="rdx-label">
            Tautan Profil (/kolom/...)
          </label>
          <input
            id="exp-slug"
            type="text"
            className="rdx-input"
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
            placeholder="prof-dr-ermaya-suradinata"
          />
        </div>

        <div className="rdx-grid-2">
          <div className="rdx-field">
            <label htmlFor="exp-title" className="rdx-label">
              Jabatan / Kredensial
            </label>
            <input
              id="exp-title"
              type="text"
              className="rdx-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Guru Besar Geopolitik"
            />
          </div>

          <div className="rdx-field">
            <label htmlFor="exp-org" className="rdx-label">
              Institusi / Afiliasi
            </label>
            <input
              id="exp-org"
              type="text"
              className="rdx-input"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="IPDN / Unika Soegijapranata"
            />
          </div>
        </div>

        <div className="rdx-field">
          <label htmlFor="exp-expertise" className="rdx-label">
            Bidang Kepakaran
          </label>
          <input
            id="exp-expertise"
            type="text"
            className="rdx-input"
            value={expertise}
            onChange={(e) => setExpertise(e.target.value)}
            placeholder="Geopolitik, Transportasi, Kesehatan Publik"
          />
        </div>

        <div className="rdx-field">
          <label htmlFor="exp-bio" className="rdx-label">
            Biografi Singkat
          </label>
          <textarea
            id="exp-bio"
            rows={3}
            className="rdx-textarea"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Profil singkat pakar yang tampil di halaman kolom dan akhir artikel..."
          />
        </div>

        {/* Editor Clearance Controls */}
        <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <IconShield size={14} style={{ color: "var(--st-accent-text)" }} />
            <span style={{ fontSize: 13, fontWeight: 600 }}>Clearance Editor</span>
          </div>

          <SegmentedControl
            ariaLabel="Mode clearance editor pakar"
            value={clearanceMode}
            onChange={setClearanceMode}
            options={[
              { id: "RESTRICTED", label: "Editor Terpilih" },
              { id: "ALL_CLEARED", label: "Semua Berizin Kolom" },
            ]}
          />

          <span className="rdx-hint" style={{ margin: 0 }}>
            {clearanceMode === "RESTRICTED"
              ? "Hanya editor yang dipilih di bawah (dan Master Admin) yang bisa membuat atau menyunting artikel atas nama pakar ini."
              : `Semua editor dengan izin "Tulis Artikel Kolom Pakar" (${globalClearedCount} akun) dan editor tambahan di bawah bisa menulis untuk pakar ini.`}
          </span>

          {selectableEditors.length === 0 ? (
            <div className="rdx-hint" style={{ paddingBlock: 6 }}>
              Belum ada akun editor lain selain Master Admin. Tambahkan tim di Pengaturan → Tim.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 240, overflowY: "auto" }}>
              {selectableEditors.map((ed) => {
                const isSelected = clearedEditorIds.includes(ed.id);
                const hasGlobal = getPermissions(ed).canWriteExpertColumn;
                const effectiveAllowed =
                  clearanceMode === "ALL_CLEARED" ? hasGlobal || isSelected : isSelected;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    className="rdx-perm-row"
                    data-selected={isSelected ? "true" : undefined}
                    onClick={() => toggleClearedEditor(ed.id)}
                    style={{
                      textAlign: "left",
                      width: "100%",
                      border: isSelected
                        ? "1px solid var(--st-selection-border)"
                        : "1px solid var(--st-seam)",
                      background: isSelected ? "var(--st-selection-soft)" : "var(--st-paper)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <span
                        className="rdx-avatar"
                        style={{ width: 30, height: 30, fontSize: 11, flexShrink: 0 }}
                        aria-hidden="true"
                      >
                        {ed.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={ed.avatarUrl} alt={ed.name} />
                        ) : (
                          getInitials(ed.name)
                        )}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span>{ed.name}</span>
                          {clearanceMode === "ALL_CLEARED" && hasGlobal && !isSelected && (
                            <span className="rdx-pill">Via izin peran</span>
                          )}
                        </div>
                        <div className="rdx-hint">
                          {ROLE_LABELS[ed.role]} · @{ed.username}
                        </div>
                      </div>
                    </div>

                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        flexShrink: 0,
                        background: effectiveAllowed
                          ? isSelected
                            ? "var(--st-selection)"
                            : "var(--st-seam-strong)"
                          : "var(--st-well)",
                        color: effectiveAllowed ? "#ffffff" : "transparent",
                      }}
                      aria-hidden="true"
                    >
                      <IconCheck size={13} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <span className="rdx-hint" style={{ margin: 0 }}>
            Master Admin selalu memiliki akses penuh ke seluruh pakar.
          </span>
        </div>

        <TactileSwitch
          label="Profil Pakar Aktif"
          description="Pakar nonaktif disembunyikan dari pilihan penulis baru dan halaman publik."
          checked={active}
          onChange={setActive}
        />
      </StudioSheet>

      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={(asset) => {
          setAvatarUrl(asset.url);
          setMediaPickerOpen(false);
        }}
      />
    </div>
  );
}
