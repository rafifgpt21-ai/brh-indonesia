"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { SmartLink as Link } from "@/components/SmartLink";
import type {
  Article,
  CategoryItem,
  EditorAccount,
  SpecialSeriesItem,
  TagItem,
} from "@/lib/news-types";
import {
  IconArrowDown,
  IconArrowUp,
  IconArrowUpRight,
  IconClose,
  IconImage,
  IconLayers,
  IconPlus,
  IconTag,
  IconTrash,
} from "@/components/Icons";
import { usePublishProgress } from "./PublishProgressProvider";

const MediaPickerModal = dynamic(
  () => import("./MediaLibraryView").then((m) => m.MediaPickerModal),
  { ssr: false },
);
import { SegmentedControl, StudioSheet, TactileSwitch } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";
import { TactileSelect } from "@/components/TactileSelect";

interface LocationPresetItem {
  id: string;
  name: string;
  province: string;
  sortOrder: number;
}

const LAYOUT_LABELS: Record<CategoryItem["layoutMode"], string> = {
  BROADSHEET: "Surat Kabar",
  LIST: "Kronologis",
  GALLERY: "Galeri",
};

interface RubricsTopicsViewProps {
  categories: CategoryItem[];
  onCategoriesChange: (next: CategoryItem[]) => void;
  articles: Article[];
  users: EditorAccount[];
  hideLocationsTab?: boolean;
  onlyLocations?: boolean;
}

export function RubricsTopicsView({
  categories,
  onCategoriesChange,
  articles,
  users,
  hideLocationsTab = false,
  onlyLocations = false,
}: RubricsTopicsViewProps) {
  const { notify } = usePublishProgress();
  const [tab, setTab] = useState<"rubrics" | "tags" | "series" | "locations">(
    onlyLocations ? "locations" : "rubrics",
  );
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ---- Rubrik Sheet state ----
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catAccent, setCatAccent] = useState("#bf091c");
  const [catLayout, setCatLayout] = useState<CategoryItem["layoutMode"]>("BROADSHEET");
  const [catLeadId, setCatLeadId] = useState("");
  const [catShowInNav, setCatShowInNav] = useState(true);
  const [catActive, setCatActive] = useState(true);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryItem | null>(null);
  const [moveToCatId, setMoveToCatId] = useState("");

  // ---- Topik/Tag Sheet state ----
  const [tags, setTags] = useState<TagItem[]>(
    () => getStudioCache<TagItem[]>("rubrics:tags")?.data ?? [],
  );
  const [loadingTags, setLoadingTags] = useState(false);
  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [mergeSheetOpen, setMergeSheetOpen] = useState(false);
  const [tagName, setTagName] = useState("");
  const [tagDesc, setTagDesc] = useState("");
  const [tagTrending, setTagTrending] = useState(false);
  const [mergeFromId, setMergeFromId] = useState("");
  const [mergeIntoId, setMergeIntoId] = useState("");

  // ---- Liputan Khusus Sheet state ----
  const [seriesList, setSeriesList] = useState<SpecialSeriesItem[]>(
    () => getStudioCache<SpecialSeriesItem[]>("rubrics:series")?.data ?? [],
  );
  const [loadingSeries, setLoadingSeries] = useState(false);
  const [seriesSheetOpen, setSeriesSheetOpen] = useState(false);
  const [editingSeriesId, setEditingSeriesId] = useState<string | null>(null);
  const [seriesTitle, setSeriesTitle] = useState("");
  const [seriesSummary, setSeriesSummary] = useState("");
  const [seriesCover, setSeriesCover] = useState("");
  const [seriesAccent, setSeriesAccent] = useState("#bf091c");
  const [seriesShowOnHome, setSeriesShowOnHome] = useState(true);
  const [seriesActive, setSeriesActive] = useState(true);
  const [seriesArticles, setSeriesArticles] = useState<
    Array<{ articleId: string; chapterLabel: string }>
  >([]);
  const [addArticleId, setAddArticleId] = useState("");
  const [addChapterLabel, setAddChapterLabel] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  // ---- Daftar Kota state ----
  const [locations, setLocations] = useState<LocationPresetItem[]>(
    () => getStudioCache<LocationPresetItem[]>("rubrics:locations")?.data ?? [],
  );
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [locName, setLocName] = useState("");
  const [locProvince, setLocProvince] = useState("");

  const loadCategories = useCallback(async () => {
    const res = await fetch("/api/categories?all=1");
    const data = (await res.json()) as { ok?: boolean; categories?: CategoryItem[] };
    if (data.ok && Array.isArray(data.categories)) {
      onCategoriesChange(data.categories);
    }
  }, [onCategoriesChange]);

  const loadTags = useCallback(async (force = false) => {
    const cached = !force ? getStudioCache<TagItem[]>("rubrics:tags") : null;
    if (cached) {
      setTags(cached.data);
      setLoadingTags(false);
      if (cached.fresh) return;
    } else {
      setLoadingTags(true);
    }
    try {
      const list = await fetchStudioCached<TagItem[]>(
        "rubrics:tags",
        async () => {
          const res = await fetch("/api/tags");
          const data = (await res.json()) as { ok?: boolean; tags?: TagItem[] };
          return data.ok && Array.isArray(data.tags) ? data.tags : [];
        },
        { force },
      );
      setTags(list);
    } finally {
      setLoadingTags(false);
    }
  }, []);

  const loadSeries = useCallback(async (force = false) => {
    const cached = !force ? getStudioCache<SpecialSeriesItem[]>("rubrics:series") : null;
    if (cached) {
      setSeriesList(cached.data);
      setLoadingSeries(false);
      if (cached.fresh) return;
    } else {
      setLoadingSeries(true);
    }
    try {
      const list = await fetchStudioCached<SpecialSeriesItem[]>(
        "rubrics:series",
        async () => {
          const res = await fetch("/api/series");
          const data = (await res.json()) as { ok?: boolean; series?: SpecialSeriesItem[] };
          return data.ok && Array.isArray(data.series) ? data.series : [];
        },
        { force },
      );
      setSeriesList(list);
    } finally {
      setLoadingSeries(false);
    }
  }, []);

  const loadLocations = useCallback(async (force = false) => {
    const cached = !force ? getStudioCache<LocationPresetItem[]>("rubrics:locations") : null;
    if (cached) {
      setLocations(cached.data);
      setLoadingLocations(false);
      if (cached.fresh) return;
    } else {
      setLoadingLocations(true);
    }
    try {
      const list = await fetchStudioCached<LocationPresetItem[]>(
        "rubrics:locations",
        async () => {
          const res = await fetch("/api/locations");
          const data = (await res.json()) as { ok?: boolean; locations?: LocationPresetItem[] };
          return data.ok && Array.isArray(data.locations) ? data.locations : [];
        },
        { force },
      );
      setLocations(list);
    } finally {
      setLoadingLocations(false);
    }
  }, []);

  const effectiveTab = onlyLocations ? "locations" : tab;

  // Fetch ONLY the active tab's dataset (zero wasted API calls on Rubrik tab!)
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (effectiveTab === "tags") void loadTags();
      else if (effectiveTab === "series") void loadSeries();
      else if (effectiveTab === "locations") void loadLocations();
    }, 0);
    return () => window.clearTimeout(id);
  }, [effectiveTab, loadTags, loadSeries, loadLocations]);

  const openNewCat = () => {
    setEditingCatId(null);
    setCatName("");
    setCatSlug("");
    setCatDesc("");
    setCatAccent("#bf091c");
    setCatLayout("BROADSHEET");
    setCatLeadId("");
    setCatShowInNav(true);
    setCatActive(true);
    setErrMsg(null);
    setCatSheetOpen(true);
  };

  const openEditCat = (c: CategoryItem) => {
    setEditingCatId(c.id);
    setCatName(c.name);
    setCatSlug(c.slug);
    setCatDesc(c.description);
    setCatAccent(c.accentColor || "#bf091c");
    setCatLayout(c.layoutMode);
    setCatLeadId(c.leadEditorId ?? "");
    setCatShowInNav(c.showInNav);
    setCatActive(c.active);
    setErrMsg(null);
    setCatSheetOpen(true);
  };

  const handleSaveCategory = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/categories", {
        method: editingCatId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCatId ?? undefined,
          name: catName.trim(),
          slug: catSlug.trim() || undefined,
          description: catDesc.trim(),
          accentColor: catAccent,
          layoutMode: catLayout,
          leadEditorId: catLeadId || null,
          showInNav: catShowInNav,
          active: catActive,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menyimpan rubrik.");
        return;
      }
      await loadCategories();
      setCatSheetOpen(false);
      notify({
        tone: "success",
        message: editingCatId ? "Rubrik diperbarui" : "Rubrik baru ditambahkan",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleMoveCategory = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const next = [...categories];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    onCategoriesChange(next);
    await fetch("/api/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorderIds: next.map((c) => c.id) }),
    });
    notify({ tone: "success", message: "Urutan rubrik diperbarui" });
  };

  const handleConfirmDeleteCat = async () => {
    if (!deleteCatTarget) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const qs = new URLSearchParams({ id: deleteCatTarget.id });
      if (moveToCatId) qs.set("moveToId", moveToCatId);
      const res = await fetch(`/api/categories?${qs.toString()}`, { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menghapus rubrik.");
        return;
      }
      setDeleteCatTarget(null);
      setMoveToCatId("");
      await loadCategories();
      notify({ tone: "neutral", message: "Rubrik dihapus & berita dipindahkan" });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTag = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!tagName.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tagName.trim(),
          description: tagDesc.trim(),
          isTrending: tagTrending,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menambah topik.");
        return;
      }
      setTagName("");
      setTagDesc("");
      setTagTrending(false);
      setTagSheetOpen(false);
      invalidateStudioCache("rubrics:tags");
      await loadTags(true);
      notify({ tone: "success", message: "Topik baru dibuat" });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTagTrending = async (tag: TagItem) => {
    await fetch("/api/tags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tag.id, isTrending: !tag.isTrending }),
    });
    invalidateStudioCache("rubrics:tags");
      await loadTags(true);
  };

  const handleMergeTags = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!mergeFromId || !mergeIntoId || mergeFromId === mergeIntoId) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/tags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mergeFromId, mergeIntoId }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menggabungkan topik.");
        return;
      }
      setMergeFromId("");
      setMergeIntoId("");
      setMergeSheetOpen(false);
      invalidateStudioCache("rubrics:tags");
      await loadTags(true);
      notify({ tone: "success", message: "Topik digabungkan & dialihkan (301)" });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTag = async (id: string) => {
    await fetch(`/api/tags?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    invalidateStudioCache("rubrics:tags");
      await loadTags(true);
    notify({ tone: "neutral", message: "Topik dihapus" });
  };

  const openNewSeries = () => {
    setEditingSeriesId(null);
    setSeriesTitle("");
    setSeriesSummary("");
    setSeriesCover("");
    setSeriesAccent("#bf091c");
    setSeriesShowOnHome(true);
    setSeriesActive(true);
    setSeriesArticles([]);
    setErrMsg(null);
    setSeriesSheetOpen(true);
  };

  const openEditSeries = (s: SpecialSeriesItem) => {
    setEditingSeriesId(s.id);
    setSeriesTitle(s.title);
    setSeriesSummary(s.summary);
    setSeriesCover(s.coverImage ?? "");
    setSeriesAccent(s.accentColor || "#bf091c");
    setSeriesShowOnHome(s.showOnHome);
    setSeriesActive(s.active);
    setSeriesArticles(
      (s.articles ?? []).map((a) => ({
        articleId: a.articleId,
        chapterLabel: a.chapterLabel ?? "",
      })),
    );
    setErrMsg(null);
    setSeriesSheetOpen(true);
  };

  const handleSaveSeries = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!seriesTitle.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingSeriesId ?? undefined,
          title: seriesTitle.trim(),
          summary: seriesSummary.trim(),
          coverImage: seriesCover.trim() || null,
          accentColor: seriesAccent,
          showOnHome: seriesShowOnHome,
          active: seriesActive,
          articles: seriesArticles.map((a) => ({
            articleId: a.articleId,
            chapterLabel: a.chapterLabel.trim() || null,
          })),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menyimpan liputan khusus.");
        return;
      }
      invalidateStudioCache("rubrics:series");
      await loadSeries(true);
      setSeriesSheetOpen(false);
      notify({ tone: "success", message: "Liputan khusus disimpan" });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSeries = async (id: string) => {
    await fetch(`/api/series?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    invalidateStudioCache("rubrics:series");
      await loadSeries(true);
    notify({ tone: "neutral", message: "Liputan khusus dihapus" });
  };

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: locName.trim(), province: locProvince.trim() }),
      });
      if (res.ok) {
        setLocName("");
        setLocProvince("");
        invalidateStudioCache("rubrics:locations");
      await loadLocations(true);
        notify({ tone: "success", message: "Kota ditambahkan" });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLocation = async (id: string) => {
    await fetch(`/api/locations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    invalidateStudioCache("rubrics:locations");
      await loadLocations(true);
  };

  const publishedArticles = articles.filter((a) => !a.deletedAt && a.status === "PUBLISHED");

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {!onlyLocations && (
        <div
          className="rdx-filter-bar"
          style={{ justifyContent: "space-between", paddingBlock: 10, gap: 10 }}
        >
          <SegmentedControl
            ariaLabel="Kelola rubrik dan topik"
            value={effectiveTab}
            onChange={setTab}
            options={[
              { id: "rubrics", label: "Rubrik", count: categories.length, icon: <IconLayers size={13} /> },
              { id: "tags", label: "Topik", count: tags.length || undefined, icon: <IconTag size={13} /> },
              { id: "series", label: "Liputan Khusus", count: seriesList.length || undefined },
              ...(!hideLocationsTab
                ? [{ id: "locations" as const, label: "Daftar Kota", count: locations.length || undefined }]
                : []),
            ]}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {effectiveTab === "rubrics" && (
              <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-sm" onClick={openNewCat}>
                <IconPlus size={14} />
                <span>Rubrik</span>
              </button>
            )}
            {effectiveTab === "tags" && (
              <>
                {tags.length >= 2 && (
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    onClick={() => {
                      setErrMsg(null);
                      setMergeSheetOpen(true);
                    }}
                  >
                    Gabungkan
                  </button>
                )}
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary rdx-btn-sm"
                  onClick={() => {
                    setErrMsg(null);
                    setTagSheetOpen(true);
                  }}
                >
                  <IconPlus size={14} />
                  <span>Topik</span>
                </button>
              </>
            )}
            {effectiveTab === "series" && (
              <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-sm" onClick={openNewSeries}>
                <IconPlus size={14} />
                <span>Liputan Khusus</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="rdx-os-pane rdx-scroll">
        {/* TAB 1: FULL-WIDTH CLEAN RUBRIK LIST */}
        {effectiveTab === "rubrics" && (
          <div className="rdx-col-surface">
            {categories.length === 0 ? (
              <div className="rdx-col-empty">
                <span>Belum ada rubrik.</span>
                <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={openNewCat}>
                  <IconPlus size={14} />
                  <span>Tambah Rubrik</span>
                </button>
              </div>
            ) : (
              categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="rdx-col-row"
                  data-clickable="true"
                  onClick={() => openEditCat(cat)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 999,
                        background: cat.accentColor || "#bf091c",
                        flexShrink: 0,
                      }}
                      aria-hidden="true"
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: 15, lineHeight: "21px" }}>{cat.name}</strong>
                        <span className="rdx-hint">/rubrik/{cat.slug}</span>
                        {!cat.active && <span className="rdx-pill">Nonaktif</span>}
                        {cat.active && !cat.showInNav && <span className="rdx-pill">Tersembunyi</span>}
                      </div>
                      <div className="rdx-story-row-meta" style={{ marginTop: 2 }}>
                        <span className="tabular">{cat.articleCount ?? 0} berita</span>
                        <span>·</span>
                        <span>{LAYOUT_LABELS[cat.layoutMode]}</span>
                        {cat.leadEditorName && (
                          <>
                            <span>·</span>
                            <span>{cat.leadEditorName}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                      disabled={idx === 0}
                      onClick={() => void handleMoveCategory(idx, -1)}
                      aria-label={`Naikkan ${cat.name}`}
                    >
                      <IconArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                      disabled={idx === categories.length - 1}
                      onClick={() => void handleMoveCategory(idx, 1)}
                      aria-label={`Turunkan ${cat.name}`}
                    >
                      <IconArrowDown size={14} />
                    </button>
                    <Link
                      href={`/rubrik/${cat.slug}`}
                      target="_blank"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                      aria-label={`Buka rubrik ${cat.name}`}
                    >
                      <IconArrowUpRight size={14} />
                    </Link>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                      onClick={() => {
                        setDeleteCatTarget(cat);
                        const fallback = categories.find((c) => c.id !== cat.id);
                        setMoveToCatId(fallback?.id ?? "");
                      }}
                      aria-label={`Hapus ${cat.name}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 2: FULL-WIDTH CLEAN TOPIK LIST */}
        {effectiveTab === "tags" && (
          loadingTags && tags.length === 0 ? (
            <StudioListSkeleton rows={4} />
          ) : (
          <div className="rdx-col-surface">
            {tags.length === 0 ? (
              <div className="rdx-col-empty">
                <span>Belum ada topik. Topik juga muncul otomatis saat berita diberi tag.</span>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={() => setTagSheetOpen(true)}
                >
                  <IconPlus size={14} />
                  <span>Buat Topik</span>
                </button>
              </div>
            ) : (
              tags.map((t) => (
                <div key={t.id} className="rdx-col-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 14 }}>#{t.name}</strong>
                      <span className="rdx-hint">/topik/{t.slug}</span>
                      <span className="rdx-hint tabular">· {t.articleCount ?? 0} berita</span>
                    </div>
                    {t.description && (
                      <div className="rdx-hint" style={{ marginTop: 2 }}>
                        {t.description}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="rdx-choice-chip"
                      data-selected={t.isTrending ? "true" : undefined}
                      onClick={() => void handleToggleTagTrending(t)}
                    >
                      {t.isTrending ? "Sedang Ramai" : "Sorot"}
                    </button>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                      onClick={() => void handleDeleteTag(t.id)}
                      aria-label={`Hapus topik ${t.name}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* TAB 3: FULL-WIDTH LIPUTAN KHUSUS */}
        {effectiveTab === "series" && (
          loadingSeries && seriesList.length === 0 ? (
            <StudioListSkeleton rows={4} />
          ) : (
          <div className="rdx-col-surface">
            {seriesList.length === 0 ? (
              <div className="rdx-col-empty">
                <span>Belum ada paket liputan khusus.</span>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  onClick={openNewSeries}
                >
                  <IconPlus size={14} />
                  <span>Buat Liputan Khusus</span>
                </button>
              </div>
            ) : (
              seriesList.map((s) => (
                <div
                  key={s.id}
                  className="rdx-col-row"
                  data-clickable="true"
                  onClick={() => openEditSeries(s)}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15 }}>{s.title}</strong>
                      {s.showOnHome && <span className="rdx-pill" data-tone="selection">Beranda</span>}
                    </div>
                    <div className="rdx-story-row-meta" style={{ marginTop: 2 }}>
                      <span>/liputan-khusus/{s.slug}</span>
                      <span>·</span>
                      <span className="tabular">{s.articleCount ?? 0} berita</span>
                    </div>
                  </div>
                  <div
                    style={{ display: "flex", gap: 4, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link
                      href={`/liputan-khusus/${s.slug}`}
                      target="_blank"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                      aria-label={`Buka ${s.title}`}
                    >
                      <IconArrowUpRight size={14} />
                    </Link>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                      onClick={() => void handleDeleteSeries(s.id)}
                      aria-label={`Hapus ${s.title}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          )
        )}

        {/* TAB 4: SLEEK INLINE DAFTAR KOTA */}
        {effectiveTab === "locations" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <form
              onSubmit={handleAddLocation}
              style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
            >
              <input
                className="rdx-input"
                style={{ flex: "1 1 200px" }}
                required
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Tambah kota liputan (mis. Denpasar)..."
              />
              <input
                className="rdx-input"
                style={{ flex: "1 1 160px" }}
                value={locProvince}
                onChange={(e) => setLocProvince(e.target.value)}
                placeholder="Provinsi (opsional)"
              />
              <button type="submit" className="rdx-btn rdx-btn-primary" disabled={busy}>
                <IconPlus size={14} />
                <span>Tambah</span>
              </button>
            </form>

            {loadingLocations && locations.length === 0 ? (
              <StudioListSkeleton rows={3} compact />
            ) : (
            <div className="rdx-city-grid">
              {locations.map((loc) => (
                <span key={loc.id} className="rdx-city-pill">
                  <span>
                    <strong>{loc.name}</strong>
                    {loc.province && (
                      <span className="rdx-hint" style={{ marginLeft: 6 }}>
                        {loc.province}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                    onClick={() => void handleDeleteLocation(loc.id)}
                    aria-label={`Hapus ${loc.name}`}
                  >
                    <IconClose size={12} />
                  </button>
                </span>
              ))}
            </div>
            )}
          </div>
        )}
      </div>

      {/* SLIDE-OVER SHEET: CREATE / EDIT RUBRIK */}
      <StudioSheet
        open={catSheetOpen}
        title={editingCatId ? "Ubah Rubrik" : "Rubrik Baru"}
        subtitle={editingCatId ? `/rubrik/${catSlug}` : "Muncul otomatis di editor & navigasi"}
        onClose={() => !busy && setCatSheetOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost"
              disabled={busy}
              onClick={() => setCatSheetOpen(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !catName.trim()}
              onClick={() => void handleSaveCategory()}
            >
              {busy ? "Menyimpan..." : editingCatId ? "Simpan" : "Tambah Rubrik"}
            </button>
          </>
        }
      >
        {errMsg && (
          <div className="rdx-banner" data-tone="danger" role="alert">
            {errMsg}
          </div>
        )}
        <div className="rdx-field">
          <label className="rdx-label">Nama Rubrik *</label>
          <input
            className="rdx-input"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Ekonomi, Teknologi, Gaya Hidup..."
          />
        </div>
        <div className="rdx-os-grid-2">
          <div className="rdx-field">
            <label className="rdx-label">Alamat Tautan</label>
            <input
              className="rdx-input"
              value={catSlug}
              onChange={(e) => setCatSlug(e.target.value)}
              placeholder="otomatis-dari-nama"
            />
          </div>
          <div className="rdx-field">
            <label className="rdx-label">Warna Aksen</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="color"
                value={catAccent}
                onChange={(e) => setCatAccent(e.target.value)}
                style={{ width: 38, height: 34, border: "1px solid var(--st-seam-strong)", borderRadius: 6, padding: 2 }}
              />
              <input
                className="rdx-input"
                value={catAccent}
                onChange={(e) => setCatAccent(e.target.value)}
              />
            </div>
          </div>
        </div>
        <div className="rdx-field">
          <label className="rdx-label">Deskripsi Singkat</label>
          <textarea
            className="rdx-textarea"
            rows={2}
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="Ringkasan rubrik di halaman publik..."
          />
        </div>
        <div className="rdx-os-grid-2">
          <div className="rdx-field">
            <label className="rdx-label">Tampilan Halaman</label>
            <TactileSelect
              value={catLayout}
              ariaLabel="Tampilan Halaman"
              searchPlaceholder="Cari tampilan..."
              onChange={(val) =>
                setCatLayout(val as CategoryItem["layoutMode"])
              }
              options={[
                { value: "BROADSHEET", label: "Surat Kabar" },
                { value: "LIST", label: "Kronologis" },
                { value: "GALLERY", label: "Galeri Visual" },
              ]}
            />
          </div>
          <div className="rdx-field">
            <label className="rdx-label">Penanggung Jawab</label>
            <TactileSelect
              value={catLeadId}
              ariaLabel="Penanggung Jawab"
              searchPlaceholder="Cari anggota tim..."
              onChange={(val) => setCatLeadId(val)}
              options={[
                { value: "", label: "Belum ditetapkan" },
                ...users
                  .filter((u) => u.active)
                  .map((u) => ({ value: u.id, label: u.name })),
              ]}
            />
          </div>
        </div>
        <TactileSwitch
          label="Tampil di Menu Atas"
          checked={catShowInNav}
          onChange={setCatShowInNav}
        />
        <TactileSwitch
          label="Rubrik Aktif"
          checked={catActive}
          onChange={setCatActive}
        />
      </StudioSheet>

      {/* SLIDE-OVER SHEET: CREATE TOPIK */}
      <StudioSheet
        open={tagSheetOpen}
        title="Topik Baru"
        width="sm"
        onClose={() => !busy && setTagSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setTagSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !tagName.trim()}
              onClick={() => void handleCreateTag()}
            >
              {busy ? "Menyimpan..." : "Simpan"}
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <div className="rdx-field">
          <label className="rdx-label">Nama Topik *</label>
          <input
            className="rdx-input"
            value={tagName}
            onChange={(e) => setTagName(e.target.value)}
            placeholder="Pemilu 2029, Transisi Energi..."
          />
        </div>
        <div className="rdx-field">
          <label className="rdx-label">Keterangan</label>
          <input
            className="rdx-input"
            value={tagDesc}
            onChange={(e) => setTagDesc(e.target.value)}
            placeholder="Opsional..."
          />
        </div>
        <TactileSwitch
          label="Tampilkan di Topik Ramai"
          checked={tagTrending}
          onChange={setTagTrending}
        />
      </StudioSheet>

      {/* SLIDE-OVER SHEET: MERGE DUPLICATE TAGS */}
      <StudioSheet
        open={mergeSheetOpen}
        title="Gabungkan Topik Kembar"
        subtitle="Semua berita dipindahkan & tautan lama dialihkan otomatis (301)"
        width="sm"
        onClose={() => !busy && setMergeSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setMergeSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !mergeFromId || !mergeIntoId}
              onClick={() => void handleMergeTags()}
            >
              {busy ? "Menggabungkan..." : "Gabungkan"}
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <div className="rdx-field">
          <label className="rdx-label">Topik Lama (akan dihapus)</label>
          <TactileSelect
            value={mergeFromId}
            ariaLabel="Topik Lama"
            searchPlaceholder="Cari topik lama..."
            onChange={(val) => setMergeFromId(val)}
            options={[
              { value: "", label: "Pilih topik lama..." },
              ...tags.map((t) => ({
                value: t.id,
                label: `#${t.name} (${t.articleCount ?? 0} berita)`,
              })),
            ]}
          />
        </div>
        <div className="rdx-field">
          <label className="rdx-label">Gabungkan ke Topik Utama</label>
          <TactileSelect
            value={mergeIntoId}
            ariaLabel="Gabungkan ke Topik Utama"
            searchPlaceholder="Cari topik tujuan..."
            onChange={(val) => setMergeIntoId(val)}
            options={[
              { value: "", label: "Pilih topik tujuan..." },
              ...tags
                .filter((t) => t.id !== mergeFromId)
                .map((t) => ({
                  value: t.id,
                  label: `#${t.name}`,
                })),
            ]}
          />
        </div>
      </StudioSheet>

      {/* SLIDE-OVER SHEET: CREATE / EDIT LIPUTAN KHUSUS */}
      <StudioSheet
        open={seriesSheetOpen}
        title={editingSeriesId ? "Ubah Liputan Khusus" : "Liputan Khusus Baru"}
        width="lg"
        onClose={() => !busy && setSeriesSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setSeriesSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !seriesTitle.trim()}
              onClick={() => void handleSaveSeries()}
            >
              {busy ? "Menyimpan..." : "Simpan Paket"}
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <div className="rdx-field">
          <label className="rdx-label">Judul Paket *</label>
          <input
            className="rdx-input"
            value={seriesTitle}
            onChange={(e) => setSeriesTitle(e.target.value)}
            placeholder="Jejak Transisi Energi Indonesia..."
          />
        </div>
        <div className="rdx-field">
          <label className="rdx-label">Ringkasan</label>
          <textarea
            className="rdx-textarea"
            rows={2}
            value={seriesSummary}
            onChange={(e) => setSeriesSummary(e.target.value)}
            placeholder="Pengantar singkat rangkaian laporan..."
          />
        </div>
        <div className="rdx-field">
          <label className="rdx-label">Foto Sampul</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="rdx-input"
              value={seriesCover}
              onChange={(e) => setSeriesCover(e.target.value)}
              placeholder="Pilih dari Galeri Media..."
            />
            <button type="button" className="rdx-btn rdx-btn-raised" onClick={() => setPickerOpen(true)}>
              <IconImage size={14} />
              <span>Galeri</span>
            </button>
          </div>
        </div>

        <div className="rdx-inset-box" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>
            Berita dalam Paket ({seriesArticles.length})
          </span>
          {seriesArticles.map((item, idx) => {
            const art = articles.find((a) => a.id === item.articleId);
            return (
              <div key={item.articleId} className="rdx-os-row" style={{ padding: "8px 0" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                    {idx + 1}. {art?.title ?? item.articleId}
                  </div>
                  {item.chapterLabel && <div className="rdx-hint">{item.chapterLabel}</div>}
                </div>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                  onClick={() => setSeriesArticles((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <IconClose size={13} />
                </button>
              </div>
            );
          })}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <TactileSelect
              style={{ flex: "1 1 200px" }}
              value={addArticleId}
              ariaLabel="Tambah berita terbit"
              searchPlaceholder="Cari berita terbit..."
              onChange={(val) => setAddArticleId(val)}
              options={[
                { value: "", label: "Tambah berita terbit..." },
                ...publishedArticles
                  .filter((a) => !seriesArticles.some((s) => s.articleId === a.id))
                  .map((a) => ({
                    value: a.id,
                    label: `[${a.category}] ${a.title}`,
                  })),
              ]}
            />
            <input
              className="rdx-input"
              style={{ width: 120 }}
              value={addChapterLabel}
              onChange={(e) => setAddChapterLabel(e.target.value)}
              placeholder="Bagian 1..."
            />
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              disabled={!addArticleId}
              onClick={() => {
                if (!addArticleId) return;
                setSeriesArticles((prev) => [
                  ...prev,
                  { articleId: addArticleId, chapterLabel: addChapterLabel },
                ]);
                setAddArticleId("");
                setAddChapterLabel("");
              }}
            >
              Tambah
            </button>
          </div>
        </div>

        <TactileSwitch
          label="Sorot di Halaman Beranda"
          checked={seriesShowOnHome}
          onChange={setSeriesShowOnHome}
        />
      </StudioSheet>

      {/* Safe Delete Category Modal */}
      {deleteCatTarget && (
        <div
          className="rdx-modal-backdrop"
          role="presentation"
          onClick={() => !busy && setDeleteCatTarget(null)}
        >
          <div className="rdx-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="rdx-modal-head">
              <h2 className="rdx-modal-title">Hapus Rubrik &ldquo;{deleteCatTarget.name}&rdquo;?</h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => setDeleteCatTarget(null)}
              >
                <IconClose size={15} />
              </button>
            </div>
            <div className="rdx-modal-body">
              {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
              {(deleteCatTarget.articleCount ?? 0) > 0 ? (
                <>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    Rubrik ini memiliki <strong>{deleteCatTarget.articleCount} berita</strong>. Pilih rubrik tujuan (pengalihan 301 dibuat otomatis):
                  </p>
                  <TactileSelect
                    value={moveToCatId}
                    ariaLabel="Rubrik tujuan pemindahan berita"
                    searchPlaceholder="Cari rubrik tujuan..."
                    onChange={(val) => setMoveToCatId(val)}
                    options={categories
                      .filter((c) => c.id !== deleteCatTarget.id)
                      .map((c) => ({
                        value: c.id,
                        label: `Pindahkan ke: ${c.name}`,
                      }))}
                  />
                </>
              ) : (
                <p style={{ margin: 0, fontSize: 13 }}>
                  Rubrik ini belum memiliki berita dan aman dihapus permanen.
                </p>
              )}
            </div>
            <div className="rdx-modal-foot">
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost"
                onClick={() => setDeleteCatTarget(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-danger"
                disabled={busy || ((deleteCatTarget.articleCount ?? 0) > 0 && !moveToCatId)}
                onClick={() => void handleConfirmDeleteCat()}
              >
                {busy ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {pickerOpen && (
        <MediaPickerModal
          open={pickerOpen}
          onSelect={(asset) => {
            setSeriesCover(asset.url);
            setPickerOpen(false);
          }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
