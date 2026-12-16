"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { SmartLink as Link } from "@/components/SmartLink";
import type { CategoryItem, NavigationItemData, StaticPageItem } from "@/lib/news-types";
import { IconArrowDown, IconArrowUp, IconArrowUpRight, IconPlus, IconTrash } from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet, TactileSwitch } from "./StudioPrimitives";
import { StudioArticleBodySkeleton, StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

const RichTextBlockEditor = dynamic(
  () => import("./RichTextBlockEditor").then((m) => m.RichTextBlockEditor),
  {
    ssr: false,
    loading: () => (
      <div style={{ padding: "12px 0" }}>
        <StudioArticleBodySkeleton />
      </div>
    ),
  },
);

const MENU_LOCATIONS: Array<{ id: NavigationItemData["menuLocation"]; label: string }> = [
  { id: "HEADER", label: "Header" },
  { id: "FOOTER_INFO", label: "Footer Info" },
  { id: "FOOTER_LAYANAN", label: "Footer Layanan" },
];

export function PagesMenusView({
  categories,
  lockedTab,
  onOpenPages,
  initialEditSlug,
  onConsumedInitialEditSlug,
}: {
  categories: CategoryItem[];
  lockedTab?: "menus" | "pages";
  onOpenPages?: () => void;
  initialEditSlug?: string;
  onConsumedInitialEditSlug?: () => void;
}) {
  const { notify } = usePublishProgress();
  const [subTab, setSubTab] = useState<"menus" | "pages">(lockedTab ?? "menus");
  const activeTab = lockedTab ?? subTab;
  const [navItems, setNavItems] = useState<NavigationItemData[]>(
    () => getStudioCache<NavigationItemData[]>("pagesmenus:nav")?.data ?? [],
  );
  const [pages, setPages] = useState<StaticPageItem[]>(
    () => getStudioCache<StaticPageItem[]>("pagesmenus:pages")?.data ?? [],
  );
  const [loadingTab, setLoadingTab] = useState<{ menus: boolean; pages: boolean }>(() => ({
    menus: !getStudioCache("pagesmenus:nav"),
    pages: !getStudioCache("pagesmenus:pages"),
  }));
  const [activeLoc, setActiveLoc] = useState<NavigationItemData["menuLocation"]>("HEADER");
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add menu sheet
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [navLabel, setNavLabel] = useState("");
  const [navHref, setNavHref] = useState("");
  const [navType, setNavType] = useState<NavigationItemData["targetType"]>("ROUTE");

  // Edit static page sheet
  const [pageSheetOpen, setPageSheetOpen] = useState(false);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pageTitle, setPageTitle] = useState("");
  const [pageSlug, setPageSlug] = useState("");
  const [pageSummary, setPageSummary] = useState("");
  const [pageHtml, setPageHtml] = useState("<p></p>");
  const [pageSeoTitle, setPageSeoTitle] = useState("");
  const [pageSeoDescription, setPageSeoDescription] = useState("");
  const [pageShowInFooter, setPageShowInFooter] = useState(true);
  const [pagePublished, setPagePublished] = useState(true);
  const [pageIsSystem, setPageIsSystem] = useState(false);
  const [deletingPageId, setDeletingPageId] = useState<string | null>(null);
  const consumedSlugRef = useRef<string | null>(null);

  const loadAll = useCallback(async (force = false) => {
    const targetKey = activeTab === "menus" ? "pagesmenus:nav" : "pagesmenus:pages";
    const cached = !force ? getStudioCache<unknown>(targetKey) : null;
    if (!cached) {
      setLoadingTab((prev) => ({ ...prev, [activeTab]: true }));
    }
    try {
      if (activeTab === "menus") {
        const items = await fetchStudioCached<NavigationItemData[]>(
          "pagesmenus:nav",
          async () => {
            const nRes = await fetch("/api/navigation").then((r) => r.json()).catch(() => ({}));
            return Array.isArray(nRes.items) ? (nRes.items as NavigationItemData[]) : [];
          },
          { force },
        );
        setNavItems(items);
      } else {
        const list = await fetchStudioCached<StaticPageItem[]>(
          "pagesmenus:pages",
          async () => {
            const pRes = await fetch("/api/pages").then((r) => r.json()).catch(() => ({}));
            return Array.isArray(pRes.pages) ? (pRes.pages as StaticPageItem[]) : [];
          },
          { force },
        );
        setPages(list);
      }
    } finally {
      setLoadingTab((prev) => ({ ...prev, [activeTab]: false }));
    }
  }, [activeTab]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  const locItems = navItems
    .filter((i) => i.menuLocation === activeLoc)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const addMenuItem = async () => {
    if (!navLabel.trim() || !navHref.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/navigation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          menuLocation: activeLoc,
          label: navLabel.trim(),
          href: navHref.trim(),
          targetType: navType,
          openInNewTab: navHref.startsWith("http"),
        }),
      });
      if (!res.ok) {
        setErrMsg("Gagal menambahkan item menu.");
        return;
      }
      setNavLabel("");
      setNavHref("");
      setMenuSheetOpen(false);
      invalidateStudioCache("pagesmenus:", true);
      await loadAll(true);
      notify({ tone: "success", message: "Tautan menu ditambahkan" });
    } finally {
      setBusy(false);
    }
  };

  const moveNav = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= locItems.length) return;
    const next = [...locItems];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    await fetch("/api/navigation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorderIds: next.map((n) => n.id) }),
    });
    await loadAll();
  };

  const openEditPage = useCallback((p: StaticPageItem) => {
    setEditingPageId(p.id);
    setPageTitle(p.title);
    setPageSlug(p.slug);
    setPageSummary(p.summary);
    setPageHtml(p.contentHtml || "<p></p>");
    setPageSeoTitle(p.seoTitle ?? "");
    setPageSeoDescription(p.seoDescription ?? "");
    setPageShowInFooter(p.showInFooter);
    setPagePublished(p.published);
    setPageIsSystem(p.isSystem);
    setErrMsg(null);
    setPageSheetOpen(true);
  }, []);

  useEffect(() => {
    if (!initialEditSlug || activeTab !== "pages") return;
    if (consumedSlugRef.current === initialEditSlug) return;
    const match = pages.find((p) => p.slug === initialEditSlug);
    if (!match) return;
    consumedSlugRef.current = initialEditSlug;
    const id = window.setTimeout(() => {
      openEditPage(match);
      onConsumedInitialEditSlug?.();
    }, 0);
    return () => window.clearTimeout(id);
  }, [initialEditSlug, activeTab, pages, openEditPage, onConsumedInitialEditSlug]);

  const openNewPage = () => {
    setEditingPageId(null);
    setPageTitle("");
    setPageSlug("");
    setPageSummary("");
    setPageHtml("<p></p>");
    setPageSeoTitle("");
    setPageSeoDescription("");
    setPageShowInFooter(true);
    setPagePublished(true);
    setPageIsSystem(false);
    setErrMsg(null);
    setPageSheetOpen(true);
  };

  const deletePage = async (p: StaticPageItem) => {
    if (p.isSystem) return;
    setDeletingPageId(p.id);
    try {
      const res = await fetch(`/api/pages?id=${encodeURIComponent(p.id)}`, { method: "DELETE" });
      if (!res.ok) {
        notify({ tone: "danger", message: "Gagal menghapus halaman" });
        return;
      }
      invalidateStudioCache("pagesmenus:", true);
      await loadAll(true);
      notify({ tone: "success", message: `Halaman "${p.title}" dihapus` });
    } finally {
      setDeletingPageId(null);
    }
  };

  const savePage = async () => {
    if (!pageTitle.trim()) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingPageId ?? undefined,
          title: pageTitle.trim(),
          slug: pageSlug.trim() || undefined,
          summary: pageSummary.trim(),
          contentHtml: pageHtml,
          seoTitle: pageSeoTitle.trim() || null,
          seoDescription: pageSeoDescription.trim() || null,
          showInFooter: pageShowInFooter,
          published: pagePublished,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal menyimpan halaman.");
        return;
      }
      setPageSheetOpen(false);
      invalidateStudioCache("pagesmenus:", true);
      await loadAll(true);
      notify({ tone: "success", message: "Halaman disimpan & langsung tayang" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {!lockedTab && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <SegmentedControl
            ariaLabel="Menu dan halaman"
            value={activeTab}
            onChange={setSubTab}
            options={[
              { id: "menus", label: "Menu Situs" },
              { id: "pages", label: "Halaman", count: pages.length || undefined },
            ]}
          />
        </div>
      )}

      <div className="rdx-os-pane rdx-scroll">
        {/* MENU SITUS — FULL-WIDTH REORDERABLE LIST + SLIDE-OVER ADD */}
        {activeTab === "menus" && (
          <>
            <div className="rdx-col-head">
              <SegmentedControl
                ariaLabel="Lokasi menu situs"
                value={activeLoc}
                onChange={setActiveLoc}
                options={MENU_LOCATIONS}
              />
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                {lockedTab === "menus" && onOpenPages && (
                  <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={onOpenPages}>
                    Isi Halaman
                  </button>
                )}
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary rdx-btn-sm"
                  onClick={() => {
                    setErrMsg(null);
                    setMenuSheetOpen(true);
                  }}
                >
                  <IconPlus size={14} />
                  <span>Tautan</span>
                </button>
              </div>
            </div>

            {loadingTab.menus && navItems.length === 0 ? (
              <StudioListSkeleton rows={4} />
            ) : (
            <div className="rdx-col-surface">
              {locItems.length === 0 ? (
                <div className="rdx-col-empty">Belum ada tautan pada posisi menu ini.</div>
              ) : (
                locItems.map((item, idx) => (
                  <div key={item.id} className="rdx-col-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong style={{ fontSize: 14 }}>{item.label}</strong>
                      <div className="rdx-hint">{item.href}</div>
                    </div>
                    <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                        disabled={idx === 0}
                        aria-label="Naikkan"
                        onClick={() => void moveNav(idx, -1)}
                      >
                        <IconArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                        disabled={idx === locItems.length - 1}
                        aria-label="Turunkan"
                        onClick={() => void moveNav(idx, 1)}
                      >
                        <IconArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                        aria-label="Hapus tautan"
                        onClick={async () => {
                          await fetch(`/api/navigation?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
                          invalidateStudioCache("pagesmenus:", true);
      await loadAll(true);
                        }}
                      >
                        <IconTrash size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            )}
          </>
        )}

        {/* HALAMAN STATIS — FULL-WIDTH CLEAN ROWS + WIDE SLIDE-OVER EDITOR */}
        {activeTab === "pages" && (
          <>
            <div className="rdx-col-head">
              <span className="rdx-hint tabular">{pages.length + 1} halaman kelembagaan &amp; statis</span>
              <button type="button" className="rdx-btn rdx-btn-primary rdx-btn-sm" onClick={openNewPage}>
                <IconPlus size={14} />
                <span>Halaman Baru</span>
              </button>
            </div>

            {loadingTab.pages && pages.length === 0 ? (
              <StudioListSkeleton rows={4} />
            ) : (
            <div className="rdx-col-surface">
              {/* Auto-generated Dewan Pers Masthead */}
              <div className="rdx-col-row" style={{ background: "var(--st-panel)" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 15 }}>Susunan Redaksi (Box Redaksi)</strong>
                    <span className="rdx-pill" data-tone="selection">Otomatis</span>
                  </div>
                  <div className="rdx-hint">/redaksi-kami · Menarik daftar tim aktif &amp; data badan hukum</div>
                </div>
                <Link href="/redaksi-kami" target="_blank" className="rdx-btn rdx-btn-raised rdx-btn-sm">
                  <span>Buka</span>
                  <IconArrowUpRight size={13} />
                </Link>
              </div>

              {pages.map((p) => {
                const systemBadge =
                  p.slug === "tentang"
                    ? "Profil"
                    : p.slug === "pedoman-media-siber" || p.slug === "kode-etik"
                      ? "Dewan Pers"
                      : p.isSystem
                        ? "Kelembagaan"
                        : null;
                return (
                <div
                  key={p.id}
                  className="rdx-col-row"
                  data-clickable="true"
                  onClick={() => openEditPage(p)}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15 }}>{p.title}</strong>
                      {!p.published && <span className="rdx-pill">Draf</span>}
                      {systemBadge && <span className="rdx-pill">{systemBadge}</span>}
                    </div>
                    <div className="rdx-hint">
                      /{p.slug}
                      {p.summary ? ` · ${p.summary.replace(/\s+/g, " ").slice(0, 90)}` : ""}
                    </div>
                  </div>
                  <div
                    style={{ display: "flex", gap: 6, flexShrink: 0 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                      onClick={() => openEditPage(p)}
                    >
                      Sunting
                    </button>
                    <Link
                      href={`/${p.slug}`}
                      target="_blank"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                      aria-label={`Buka ${p.title}`}
                    >
                      <IconArrowUpRight size={14} />
                    </Link>
                    {!p.isSystem && (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                        disabled={deletingPageId === p.id}
                        aria-label={`Hapus ${p.title}`}
                        onClick={() => void deletePage(p)}
                      >
                        <IconTrash size={14} />
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
            )}
          </>
        )}
      </div>

      {/* SLIDE-OVER SHEET: ADD MENU ITEM */}
      <StudioSheet
        open={menuSheetOpen}
        title="Tambah Tautan Menu"
        width="sm"
        onClose={() => !busy && setMenuSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setMenuSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !navLabel.trim() || !navHref.trim()}
              onClick={() => void addMenuItem()}
            >
              {busy ? "Menyimpan..." : "Tambah"}
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <label className="rdx-field">
          <span className="rdx-label">Isi Cepat</span>
          <TactileSelect
            defaultValue=""
            ariaLabel="Isi Cepat"
            searchPlaceholder="Cari rubrik atau halaman..."
            onChange={(val) => {
              if (!val) return;
              const [t, label, href] = val.split("|");
              setNavType(t as NavigationItemData["targetType"]);
              setNavLabel(label);
              setNavHref(href);
            }}
            options={[
              { value: "", label: "— Pilih rubrik atau halaman —" },
              ...categories.map((c) => ({
                value: `CATEGORY|${c.name}|/rubrik/${c.slug}`,
                label: `Rubrik: ${c.name}`,
              })),
              ...pages.map((p) => ({
                value: `PAGE|${p.title}|/${p.slug}`,
                label: `Halaman: ${p.title}`,
              })),
              { value: "ROUTE|Indeks Berita|/indeks", label: "Indeks Berita" },
              { value: "ROUTE|Susunan Redaksi|/redaksi-kami", label: "Box Redaksi" },
              { value: "ROUTE|Hak Jawab|/hak-jawab", label: "Hak Jawab" },
              { value: "ROUTE|Buletin|/buletin", label: "Buletin" },
            ]}
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Label Menu *</span>
          <input
            className="rdx-input"
            value={navLabel}
            onChange={(e) => setNavLabel(e.target.value)}
            placeholder="Teks menu..."
          />
        </label>
        <label className="rdx-field">
          <span className="rdx-label">Alamat Tujuan *</span>
          <input
            className="rdx-input"
            value={navHref}
            onChange={(e) => setNavHref(e.target.value)}
            placeholder="/rubrik/... atau https://..."
          />
        </label>
      </StudioSheet>

      {/* WIDE SLIDE-OVER SHEET: PAGE RICH TEXT EDITOR */}
      <StudioSheet
        open={pageSheetOpen}
        title={editingPageId ? pageTitle || "Sunting Halaman" : "Halaman Baru"}
        subtitle={pageSlug ? `/${pageSlug}` : "URL dibuat otomatis dari judul"}
        width="lg"
        onClose={() => !busy && setPageSheetOpen(false)}
        footer={
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, width: "100%" }}>
            <div>
              {editingPageId && pageSlug && pagePublished && (
                <Link
                  href={`/${pageSlug}`}
                  target="_blank"
                  className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                >
                  <span>Lihat Halaman</span>
                  <IconArrowUpRight size={13} />
                </Link>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setPageSheetOpen(false)}>
                Batal
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                disabled={busy || !pageTitle.trim()}
                onClick={() => void savePage()}
              >
                {busy ? "Menyimpan..." : "Simpan Halaman"}
              </button>
            </div>
          </div>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <div className="rdx-os-grid-2">
          <label className="rdx-field">
            <span className="rdx-label">Judul Halaman *</span>
            <input
              className="rdx-input"
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              placeholder="About Us — BRH Indonesia"
            />
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Alamat URL</span>
            <input
              className="rdx-input"
              value={pageSlug}
              disabled={pageIsSystem}
              onChange={(e) => setPageSlug(e.target.value)}
              placeholder="otomatis-dari-judul"
            />
          </label>
        </div>
        <label className="rdx-field">
          <span className="rdx-label">Subjudul / Ringkasan</span>
          <textarea
            className="rdx-textarea"
            rows={2}
            value={pageSummary}
            onChange={(e) => setPageSummary(e.target.value)}
            placeholder="Tagline atau ringkasan singkat (mendukung baris baru)..."
          />
        </label>
        <div className="rdx-field">
          <span className="rdx-label">Isi Halaman</span>
          <div className="rdx-page-editor-box">
            <RichTextBlockEditor
              key={editingPageId ?? "new-page"}
              content={pageHtml}
              editable
              placeholder="Tulis isi halaman..."
              onChange={setPageHtml}
            />
          </div>
        </div>
        <TactileSwitch
          label="Tayangkan Halaman"
          checked={pagePublished}
          onChange={setPagePublished}
        />
        <details className="rdx-page-seo-details">
          <summary>Tampilan di Google &amp; WhatsApp (Opsional)</summary>
          <div className="rdx-page-seo-fields">
            <label className="rdx-field">
              <span className="rdx-label">Judul Tab / Google</span>
              <input
                className="rdx-input"
                value={pageSeoTitle}
                onChange={(e) => setPageSeoTitle(e.target.value)}
                placeholder="Kosongkan untuk memakai judul halaman"
              />
            </label>
            <label className="rdx-field">
              <span className="rdx-label">Deskripsi Google &amp; WhatsApp</span>
              <textarea
                className="rdx-textarea"
                rows={2}
                value={pageSeoDescription}
                onChange={(e) => setPageSeoDescription(e.target.value)}
                placeholder="Kosongkan untuk memakai ringkasan halaman"
              />
            </label>
          </div>
        </details>
      </StudioSheet>
    </div>
  );
}
