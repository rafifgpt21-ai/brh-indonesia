"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AnnouncementConfig,
  Article,
  BreakingConfig,
  CategoryItem,
  HomepageLayoutData,
  HomepagePreset,
  HomepageSection,
} from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import {
  IconArrowDown,
  IconArrowUp,
  IconSliders,
  IconHistory,
  IconPlus,
  IconTrash,
} from "@/components/Icons";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet, TactileSwitch } from "./StudioPrimitives";

const PRESETS: Array<{ id: HomepagePreset; label: string }> = [
  { id: "BROADSHEET", label: "Harian" },
  { id: "BREAKING", label: "Darurat" },
  { id: "SPECIAL", label: "Khusus" },
  { id: "WEEKEND", label: "Akhir Pekan" },
];

const SECTION_TYPE_LABELS: Record<HomepageSection["type"], string> = {
  BROADSHEET_HERO: "Berita Utama & Pilihan",
  SPECIAL_SERIES_BANNER: "Banner Liputan Khusus",
  SPOTLIGHT_DEEP_OPINION: "Laporan Mendalam & Opini",
  EXPERT_COLUMN: "Kolom Pakar",
  CATEGORY_CLUSTER: "Klaster Rubrik",
  LIVE_BLOG_STRIP: "Strip Liputan Langsung",
  INDEX_FEED: "Indeks Berita",
  DAILY_BRIEFING: "Ringkasan Hari Ini",
  NEWSLETTER_BAND: "Kotak Buletin",
  AD_BANNER: "Slot Iklan",
};

type SelectedZone =
  | { kind: "breaking" }
  | { kind: "announcement" }
  | { kind: "section"; id: string };

interface HomepageBuilderViewProps {
  articles: Article[];
  categories: CategoryItem[];
  onPreviewArticle?: (articleId: string) => void;
}

export function HomepageBuilderView({
  articles,
  categories,
  onPreviewArticle,
}: HomepageBuilderViewProps) {
  const { notify } = usePublishProgress();
  const [preset, setPreset] = useState<HomepagePreset>("BROADSHEET");
  const [name, setName] = useState("Edisi Harian");
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [breaking, setBreaking] = useState<BreakingConfig>({
    enabled: true,
    mode: "AUTO",
    customText: "",
    customHref: "",
    expiresAt: null,
  });
  const [announcement, setAnnouncement] = useState<AnnouncementConfig>({
    enabled: false,
    text: "",
    href: "",
    tone: "neutral",
    expiresAt: null,
  });
  const [history, setHistory] = useState<HomepageLayoutData[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sheetZone, setSheetZone] = useState<SelectedZone | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadedAtMs, setLoadedAtMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const publishedArticles = useMemo(
    () => articles.filter((a) => a.status === "PUBLISHED" && !a.deletedAt),
    [articles],
  );
  const publishedExpertArticles = useMemo(
    () => publishedArticles.filter((a) => Boolean(a.expertId)),
    [publishedArticles],
  );

  const loadLayout = async () => {
    const res = await fetch("/api/homepage");
    const data = (await res.json()) as {
      ok?: boolean;
      published?: HomepageLayoutData | null;
      draft?: HomepageLayoutData | null;
      history?: HomepageLayoutData[];
    };
    if (!data.ok) return;
    const active = data.draft ?? data.published;
    if (active) {
      setPreset(active.preset);
      setName(active.name);
      setSections(active.sections);
      setBreaking(active.breakingConfig);
      setAnnouncement(active.announcementConfig);
      setLoadedAtMs(Date.now());
      setLoaded(true);
    }
    if (Array.isArray(data.history)) setHistory(data.history);
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadLayout();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const applyPreset = (p: HomepagePreset) => {
    setPreset(p);
    const info = PRESETS.find((x) => x.id === p);
    if (info) setName(`Edisi ${info.label}`);
    if (p === "BREAKING") {
      setBreaking((prev) => ({ ...prev, enabled: true }));
    } else if (p === "WEEKEND") {
      setSections((prev) => {
        const deep = prev.find((s) => s.type === "SPOTLIGHT_DEEP_OPINION");
        const rest = prev.filter((s) => s.type !== "SPOTLIGHT_DEEP_OPINION");
        return deep ? [rest[0], deep, ...rest.slice(1)].filter(Boolean) : prev;
      });
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    setSections((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const updateSection = (id: string, patch: Partial<HomepageSection>) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSection = (id: string) => {
    setSections((prev) => prev.filter((s) => s.id !== id));
    setSheetZone(null);
  };

  const addCategoryCluster = () => {
    const firstCat = categories[0];
    const id = `sec-cat-${Date.now().toString(36)}`;
    setSections((prev) => [
      ...prev,
      {
        id,
        type: "CATEGORY_CLUSTER",
        title: firstCat ? `Sorotan ${firstCat.name}` : "Sorotan Rubrik",
        enabled: true,
        sourceMode: "AUTO",
        categorySlug: firstCat?.slug ?? "",
        format: "",
        limit: 4,
        pinnedArticleIds: [],
        pinExpiresAt: null,
        deduplicate: true,
      },
    ]);
    setSheetZone({ kind: "section", id });
  };

  const hasExpertSection = useMemo(
    () => sections.some((s) => s.type === "EXPERT_COLUMN"),
    [sections],
  );

  const addExpertSection = () => {
    const id = `sec-expert-${Date.now().toString(36)}`;
    setSections((prev) => [
      ...prev,
      {
        id,
        type: "EXPERT_COLUMN",
        title: "Kolom Pakar",
        enabled: true,
        sourceMode: "AUTO",
        categorySlug: "",
        format: "",
        limit: 5,
        pinnedArticleIds: [],
        pinExpiresAt: null,
        deduplicate: false,
      },
    ]);
    setSheetZone({ kind: "section", id });
  };

  const saveLayout = async (action: "save_draft" | "publish") => {
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/homepage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          name,
          preset,
          sections,
          breakingConfig: breaking,
          announcementConfig: announcement,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menyimpan tata letak.");
        return;
      }
      await loadLayout();
      notify({
        tone: "success",
        message: action === "publish" ? "Susunan beranda diterapkan" : "Draf beranda disimpan",
        actionLabel: action === "publish" ? "Lihat Portal" : undefined,
        href: action === "publish" ? "/" : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const restoreHistory = async (layoutId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/homepage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", restoreLayoutId: layoutId }),
      });
      if (res.ok) {
        await loadLayout();
        setHistoryOpen(false);
        notify({ tone: "success", message: "Susunan beranda dipulihkan dari riwayat" });
      }
    } finally {
      setBusy(false);
    }
  };

  const leadArticle = publishedArticles.find((a) => a.isLead) ?? publishedArticles[0] ?? null;
  const breakingArticle = publishedArticles.find((a) => a.isBreaking) ?? null;
  const activeSection =
    sheetZone?.kind === "section" ? sections.find((s) => s.id === sheetZone.id) ?? null : null;

  const resolvePreviewStory = (sec: HomepageSection): Article | null => {
    const pinActive =
      sec.pinnedArticleIds[0] &&
      (!sec.pinExpiresAt || !loadedAtMs || new Date(sec.pinExpiresAt).getTime() > loadedAtMs);
    if (pinActive) {
      const pinned = publishedArticles.find((a) => a.id === sec.pinnedArticleIds[0]);
      if (pinned) return pinned;
    }
    if (sec.type === "BROADSHEET_HERO") return leadArticle;
    if (sec.type === "EXPERT_COLUMN") {
      return publishedExpertArticles[0] ?? null;
    }
    if (sec.type === "CATEGORY_CLUSTER" && sec.categorySlug) {
      const cat = categories.find((c) => c.slug === sec.categorySlug);
      if (cat) {
        return publishedArticles.find((a) => a.category === cat.name) ?? null;
      }
    }
    return publishedArticles[0] ?? null;
  };

  const sheetTitle =
    sheetZone?.kind === "announcement"
      ? "Pengumuman Atas"
      : sheetZone?.kind === "breaking"
        ? "Pita Berita Kilas"
        : activeSection
          ? activeSection.title || SECTION_TYPE_LABELS[activeSection.type]
          : "";

  const sheetSubtitle =
    sheetZone?.kind === "announcement"
      ? "Pita pengumuman tipis di bagian paling atas portal."
      : sheetZone?.kind === "breaking"
        ? "Tampil di bawah header saat ada kabar mendesak."
        : activeSection
          ? SECTION_TYPE_LABELS[activeSection.type]
          : undefined;

  return (
    <div className="rdx-os-pane rdx-scroll">
      {/* Compact Top Control Strip */}
      <div className="rdx-space-header">
        <SegmentedControl
          ariaLabel="Preset edisi beranda"
          value={preset}
          onChange={applyPreset}
          options={PRESETS}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="rdx-btn rdx-btn-raised rdx-btn-sm"
            onClick={addCategoryCluster}
          >
            <IconPlus size={14} />
            <span>Zona Rubrik</span>
          </button>
          {!hasExpertSection && (
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              onClick={addExpertSection}
            >
              <IconPlus size={14} />
              <span>Zona Pakar</span>
            </button>
          )}
          {history.length > 0 && (
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
              onClick={() => setHistoryOpen((v) => !v)}
            >
              <IconHistory size={14} />
              <span>Riwayat</span>
            </button>
          )}
          <button
            type="button"
            className="rdx-btn rdx-btn-raised rdx-btn-sm"
            disabled={busy || !loaded || sections.length === 0}
            onClick={() => void saveLayout("save_draft")}
          >
            Simpan Draf
          </button>
          <button
            type="button"
            className="rdx-btn rdx-btn-primary rdx-btn-sm"
            disabled={busy || !loaded || sections.length === 0}
            onClick={() => void saveLayout("publish")}
          >
            {busy ? "Menerapkan..." : "Terapkan"}
          </button>
        </div>
      </div>

      {errMsg && (
        <div className="rdx-banner" data-tone="danger" role="alert">
          <span style={{ flex: 1 }}>{errMsg}</span>
          <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-xs" onClick={() => setErrMsg(null)}>
            Tutup
          </button>
        </div>
      )}

      {/* Collapsible Rollback History */}
      {historyOpen && history.length > 0 && (
        <div className="rdx-col-surface">
          <div className="rdx-col-row" style={{ background: "var(--st-panel)", paddingBlock: 10 }}>
            <strong style={{ fontSize: 13 }}>Riwayat Versi Beranda</strong>
            <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-xs" onClick={() => setHistoryOpen(false)}>
              Tutup
            </button>
          </div>
          {history.slice(0, 5).map((h) => (
            <div key={h.id} className="rdx-col-row">
              <div className="rdx-col-row-main">
                <div className="rdx-col-row-title">{h.name}</div>
                <div className="rdx-col-row-meta">
                  {formatShortDateWib(h.publishedAt)} · {h.publishedByName ?? "Redaksi"}
                </div>
              </div>
              <div className="rdx-col-row-actions">
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-xs"
                  disabled={busy}
                  onClick={() => void restoreHistory(h.id)}
                >
                  Pulihkan
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full-Width Single-Surface Front-Page Blueprint */}
      <div className="rdx-col-surface">
        {/* Announcement Strip Row */}
        <div
          className="rdx-col-row"
          data-clickable="true"
          role="button"
          tabIndex={0}
          style={{ opacity: announcement.enabled ? 1 : 0.6 }}
          onClick={() => setSheetZone({ kind: "announcement" })}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSheetZone({ kind: "announcement" });
            }
          }}
        >
          <div className="rdx-col-row-main">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="rdx-hint" style={{ fontWeight: 600, fontSize: 11, letterSpacing: "0.02em" }}>
                PENGUMUMAN ATAS
              </span>
              {!announcement.enabled && <span className="rdx-pill">Nonaktif</span>}
            </div>
            <div className="rdx-col-row-title" style={{ fontWeight: 500 }}>
              {announcement.text.trim() || "Tidak ada pengumuman khusus"}
            </div>
          </div>

          <div
            className="rdx-col-row-actions"
            onClick={(e) => e.stopPropagation()}
          >
            <TactileSwitch
              label=""
              checked={announcement.enabled}
              onChange={(v) => setAnnouncement({ ...announcement, enabled: v })}
            />
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-xs"
              onClick={() => setSheetZone({ kind: "announcement" })}
            >
              <IconSliders size={13} />
              <span>Atur</span>
            </button>
          </div>
        </div>

        {/* Breaking Ticker Row */}
        <div
          className="rdx-col-row"
          data-clickable="true"
          role="button"
          tabIndex={0}
          style={{ opacity: breaking.enabled ? 1 : 0.6 }}
          onClick={() => setSheetZone({ kind: "breaking" })}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSheetZone({ kind: "breaking" });
            }
          }}
        >
          <div className="rdx-col-row-main">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--st-accent-text)" }}>
                ● PITA KILAS
              </span>
              {breaking.enabled && breaking.mode === "CUSTOM" && (
                <span className="rdx-pill">Teks Khusus</span>
              )}
              {!breaking.enabled && <span className="rdx-pill">Nonaktif</span>}
            </div>
            <div className="rdx-col-row-title">
              {breaking.mode === "CUSTOM" && breaking.customText.trim()
                ? breaking.customText
                : breakingArticle?.title ?? "Mengikuti berita berlabel Kilas"}
            </div>
          </div>

          <div
            className="rdx-col-row-actions"
            onClick={(e) => e.stopPropagation()}
          >
            <TactileSwitch
              label=""
              checked={breaking.enabled}
              onChange={(v) => setBreaking({ ...breaking, enabled: v })}
            />
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-xs"
              onClick={() => setSheetZone({ kind: "breaking" })}
            >
              <IconSliders size={13} />
              <span>Atur</span>
            </button>
          </div>
        </div>

        {/* Ordered Modular Zones */}
        {sections.map((sec, idx) => {
          const previewStory = resolvePreviewStory(sec);
          const typeLabel = SECTION_TYPE_LABELS[sec.type];
          const displayTitle = sec.title?.trim() || typeLabel;
          const showTypeHint = displayTitle.toLowerCase() !== typeLabel.toLowerCase();
          const hasStoryPreview =
            previewStory &&
            (sec.type === "BROADSHEET_HERO" ||
              sec.type === "EXPERT_COLUMN" ||
              sec.type === "CATEGORY_CLUSTER" ||
              sec.type === "INDEX_FEED");

          return (
            <div
              key={sec.id}
              className="rdx-col-row"
              data-clickable="true"
              role="button"
              tabIndex={0}
              style={{ opacity: sec.enabled ? 1 : 0.55 }}
              onClick={() => setSheetZone({ kind: "section", id: sec.id })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSheetZone({ kind: "section", id: sec.id });
                }
              }}
            >
              <div className="rdx-col-row-main">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: "var(--st-text-muted)",
                      minWidth: 18,
                    }}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="rdx-col-row-title" style={{ fontSize: 14 }}>
                    {displayTitle}
                  </span>
                  {showTypeHint && <span className="rdx-hint">· {typeLabel}</span>}
                  {sec.pinnedArticleIds[0] && (
                    <span className="rdx-pill" data-tone="selection">Disematkan</span>
                  )}
                  {!sec.enabled && <span className="rdx-pill">Nonaktif</span>}
                </div>

                {hasStoryPreview && (
                  <div
                    className="rdx-col-row-meta"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      paddingLeft: 26,
                      marginTop: 2,
                    }}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {sec.pinnedArticleIds[0] ? "Pilihan: " : "Otomatis: "}
                      {previewStory.title}
                    </span>
                    {onPreviewArticle && (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                        style={{ flexShrink: 0 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewArticle(previewStory.id);
                        }}
                      >
                        Pratinjau
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div
                className="rdx-col-row-actions"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                  disabled={idx === 0}
                  aria-label="Naikkan zona"
                  onClick={() => moveSection(idx, -1)}
                >
                  <IconArrowUp size={13} />
                </button>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                  disabled={idx === sections.length - 1}
                  aria-label="Turunkan zona"
                  onClick={() => moveSection(idx, 1)}
                >
                  <IconArrowDown size={13} />
                </button>
                <TactileSwitch
                  label=""
                  checked={sec.enabled}
                  onChange={(v) => updateSection(sec.id, { enabled: v })}
                />
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                  onClick={() => setSheetZone({ kind: "section", id: sec.id })}
                >
                  <IconSliders size={13} />
                  <span>Atur</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contextual Slide-Over / Bottom Sheet for Zone Configuration */}
      <StudioSheet
        open={sheetZone !== null}
        onClose={() => setSheetZone(null)}
        title={sheetTitle}
        subtitle={sheetSubtitle}
        width="sm"
        footer={
          <>
            {sheetZone?.kind === "section" &&
              (activeSection?.type === "CATEGORY_CLUSTER" ||
                activeSection?.type === "EXPERT_COLUMN") && (
              <button
                type="button"
                className="rdx-btn rdx-btn-danger-ghost"
                style={{ marginRight: "auto" }}
                onClick={() => removeSection(activeSection.id)}
              >
                <IconTrash size={14} />
                <span>Hapus Zona</span>
              </button>
            )}
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              onClick={() => setSheetZone(null)}
            >
              Selesai
            </button>
          </>
        }
      >
        {sheetZone?.kind === "breaking" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <TactileSwitch
              label="Tampilkan Pita Kilas"
              checked={breaking.enabled}
              onChange={(v) => setBreaking({ ...breaking, enabled: v })}
            />
            <label className="rdx-field">
              <span className="rdx-label">Sumber Teks</span>
              <select
                className="rdx-select"
                value={breaking.mode}
                onChange={(e) => setBreaking({ ...breaking, mode: e.target.value as "AUTO" | "CUSTOM" })}
              >
                <option value="AUTO">Otomatis dari berita Kilas</option>
                <option value="CUSTOM">Tulis teks khusus</option>
              </select>
            </label>
            {breaking.mode === "CUSTOM" && (
              <>
                <label className="rdx-field">
                  <span className="rdx-label">Teks Kilas</span>
                  <input
                    className="rdx-input"
                    value={breaking.customText}
                    onChange={(e) => setBreaking({ ...breaking, customText: e.target.value })}
                    placeholder="Teks kilas singkat..."
                  />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Tautan Tujuan</span>
                  <input
                    className="rdx-input"
                    value={breaking.customHref}
                    onChange={(e) => setBreaking({ ...breaking, customHref: e.target.value })}
                    placeholder="/berita/..."
                  />
                </label>
              </>
            )}
            <label className="rdx-field">
              <span className="rdx-label">Berakhir Otomatis</span>
              <input
                type="datetime-local"
                className="rdx-input"
                value={breaking.expiresAt ? breaking.expiresAt.slice(0, 16) : ""}
                onChange={(e) =>
                  setBreaking({
                    ...breaking,
                    expiresAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                  })
                }
              />
            </label>
          </div>
        )}

        {sheetZone?.kind === "announcement" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <TactileSwitch
              label="Tampilkan Pengumuman"
              checked={announcement.enabled}
              onChange={(v) => setAnnouncement({ ...announcement, enabled: v })}
            />
            <label className="rdx-field">
              <span className="rdx-label">Isi Pengumuman</span>
              <input
                className="rdx-input"
                value={announcement.text}
                onChange={(e) => setAnnouncement({ ...announcement, text: e.target.value })}
                placeholder="Isi pengumuman singkat..."
              />
            </label>
            <label className="rdx-field">
              <span className="rdx-label">Tautan (Opsional)</span>
              <input
                className="rdx-input"
                value={announcement.href}
                onChange={(e) => setAnnouncement({ ...announcement, href: e.target.value })}
                placeholder="https://... atau /halaman"
              />
            </label>
            <label className="rdx-field">
              <span className="rdx-label">Gaya Warna</span>
              <select
                className="rdx-select"
                value={announcement.tone}
                onChange={(e) =>
                  setAnnouncement({ ...announcement, tone: e.target.value as AnnouncementConfig["tone"] })
                }
              >
                <option value="neutral">Matte Netral</option>
                <option value="info">Biru Tenang</option>
                <option value="accent">Merah Sorotan</option>
              </select>
            </label>
          </div>
        )}

        {sheetZone?.kind === "section" && activeSection && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <TactileSwitch
              label="Tampilkan di Beranda"
              checked={activeSection.enabled}
              onChange={(v) => updateSection(activeSection.id, { enabled: v })}
            />

            <label className="rdx-field">
              <span className="rdx-label">Judul Zona</span>
              <input
                className="rdx-input"
                value={activeSection.title}
                onChange={(e) => updateSection(activeSection.id, { title: e.target.value })}
              />
            </label>

            {activeSection.type === "CATEGORY_CLUSTER" && (
              <label className="rdx-field">
                <span className="rdx-label">Rubrik Sumber</span>
                <select
                  className="rdx-select"
                  value={activeSection.categorySlug}
                  onChange={(e) =>
                    updateSection(activeSection.id, { categorySlug: e.target.value })
                  }
                >
                  <option value="">Semua Rubrik</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {activeSection.type === "EXPERT_COLUMN" && (
              <>
                <label className="rdx-field">
                  <span className="rdx-label">Jumlah Kolom Ditampilkan</span>
                  <select
                    className="rdx-select"
                    value={activeSection.limit || 5}
                    onChange={(e) =>
                      updateSection(activeSection.id, { limit: Number(e.target.value) || 5 })
                    }
                  >
                    <option value={3}>3 kolom (1 utama + 2 pendamping)</option>
                    <option value={5}>5 kolom (1 utama + 4 pendamping)</option>
                    <option value={6}>6 kolom</option>
                    <option value={8}>8 kolom</option>
                  </select>
                </label>

                <label className="rdx-field">
                  <span className="rdx-label">Kolom Utama Zona</span>
                  <select
                    className="rdx-select"
                    value={activeSection.pinnedArticleIds[0] ?? ""}
                    onChange={(e) =>
                      updateSection(activeSection.id, {
                        pinnedArticleIds: e.target.value ? [e.target.value] : [],
                        sourceMode: e.target.value ? "HYBRID" : "AUTO",
                      })
                    }
                  >
                    <option value="">Otomatis (Kolom Terbaru)</option>
                    {publishedExpertArticles.slice(0, 30).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.expert?.name ? `${a.expert.name} — ` : ""}
                        {a.title.slice(0, 62)}
                      </option>
                    ))}
                  </select>
                </label>

                {activeSection.pinnedArticleIds.length > 0 && (
                  <label className="rdx-field">
                    <span className="rdx-label">Lepas Sematan Otomatis</span>
                    <input
                      type="datetime-local"
                      className="rdx-input"
                      value={
                        activeSection.pinExpiresAt ? activeSection.pinExpiresAt.slice(0, 16) : ""
                      }
                      onChange={(e) =>
                        updateSection(activeSection.id, {
                          pinExpiresAt: e.target.value
                            ? new Date(e.target.value).toISOString()
                            : null,
                        })
                      }
                    />
                  </label>
                )}
              </>
            )}

            {(activeSection.type === "BROADSHEET_HERO" ||
              activeSection.type === "CATEGORY_CLUSTER" ||
              activeSection.type === "INDEX_FEED") && (
              <>
                <label className="rdx-field">
                  <span className="rdx-label">Berita Utama Zona</span>
                  <select
                    className="rdx-select"
                    value={activeSection.pinnedArticleIds[0] ?? ""}
                    onChange={(e) =>
                      updateSection(activeSection.id, {
                        pinnedArticleIds: e.target.value ? [e.target.value] : [],
                        sourceMode: e.target.value ? "HYBRID" : "AUTO",
                      })
                    }
                  >
                    <option value="">Otomatis (Berita Terbaru)</option>
                    {publishedArticles.slice(0, 30).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title.slice(0, 68)}
                      </option>
                    ))}
                  </select>
                </label>

                {activeSection.pinnedArticleIds.length > 0 && (
                  <label className="rdx-field">
                    <span className="rdx-label">Lepas Sematan Otomatis</span>
                    <input
                      type="datetime-local"
                      className="rdx-input"
                      value={
                        activeSection.pinExpiresAt ? activeSection.pinExpiresAt.slice(0, 16) : ""
                      }
                      onChange={(e) =>
                        updateSection(activeSection.id, {
                          pinExpiresAt: e.target.value
                            ? new Date(e.target.value).toISOString()
                            : null,
                        })
                      }
                    />
                  </label>
                )}
              </>
            )}
          </div>
        )}
      </StudioSheet>
    </div>
  );
}
