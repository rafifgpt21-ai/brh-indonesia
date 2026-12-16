"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useInstantNavigation } from "./InstantNavigationProvider";
import { RouteContentSkeleton } from "./RouteSkeletons";
import { SmartLink as Link } from "./SmartLink";
import type {
  AnnouncementConfig,
  CategoryItem,
  NavigationItemData,
  SiteSettingsBundle,
  TagItem,
} from "@/lib/news-types";
import { BrandWordmark } from "./BrandWordmark";
import {
  IconBookmark,
  IconClose,
  IconHome,
  IconLayers,
  IconMoon,
  IconSearch,
  IconSun,
} from "./Icons";

export const READER_THEME_EVENT = "brhid:theme-change";

interface PortalChromeProps {
  settings: SiteSettingsBundle;
  categories: CategoryItem[];
  navItems: NavigationItemData[];
  trendingTags?: TagItem[];
  announcement?: AnnouncementConfig | null;
  activeCategorySlug?: string;
  isAuthenticated?: boolean;
  children: React.ReactNode;
}

interface TopNavEntry {
  id: string;
  label: string;
  href: string;
  targetSlug: string | null;
  openInNewTab: boolean;
}

function NavPendingDot({ optimisticPending }: { optimisticPending: boolean }) {
  const { pending } = useLinkStatus();
  const active = pending || optimisticPending;
  return <span aria-hidden="true" className={`nav-link-pending${active ? " is-pending" : ""}`} />;
}

function normalizePathname(raw: string): string {
  if (!raw) return "/";
  const clean = raw.split(/[?#]/)[0] || "/";
  if (clean.length > 1 && clean.endsWith("/")) return clean.slice(0, -1);
  return clean;
}

function resolveActiveNavId(
  effectivePathname: string,
  entries: TopNavEntry[],
  categories: CategoryItem[],
  explicitCategorySlug?: string,
): string | null {
  const path = normalizePathname(effectivePathname);

  if (path === "/") {
    return explicitCategorySlug
      ? entries.find((item) => item.targetSlug === explicitCategorySlug)?.id ?? "__home__"
      : "__home__";
  }

  if (path.startsWith("/rubrik/")) {
    const rawSlug = path.slice("/rubrik/".length).split("/")[0] || "";
    let slug = rawSlug;
    try {
      slug = decodeURIComponent(rawSlug);
    } catch {}

    const directMatch = entries.find(
      (item) => item.targetSlug === slug || normalizePathname(item.href) === `/rubrik/${slug}`,
    );
    if (directMatch) return directMatch.id;

    // Resolve sub-category slug to its parent rubrik in top bar
    const matchedCat = categories.find((c) => c.slug === slug);
    if (matchedCat?.parentId) {
      const parentCat = categories.find((c) => c.id === matchedCat.parentId);
      if (parentCat) {
        const parentMatch = entries.find(
          (item) =>
            item.targetSlug === parentCat.slug ||
            normalizePathname(item.href) === `/rubrik/${parentCat.slug}`,
        );
        if (parentMatch) return parentMatch.id;
      }
    }
    return null;
  }

  if (explicitCategorySlug) {
    const explicitMatch = entries.find((item) => item.targetSlug === explicitCategorySlug);
    if (explicitMatch) return explicitMatch.id;
  }

  for (const item of entries) {
    if (item.id === "__home__") continue;
    const itemPath = normalizePathname(item.href);
    if (itemPath === "/") continue;
    if (path === itemPath || path.startsWith(`${itemPath}/`)) {
      return item.id;
    }
  }

  return null;
}

interface SlidingPortalNavProps {
  items: TopNavEntry[];
  activeId: string | null;
  pendingId: string | null;
  className: string;
  ariaLabel?: string;
  asNav?: boolean;
  scrollActiveIntoView?: boolean;
}

function SlidingPortalNav({
  items,
  activeId,
  pendingId,
  className,
  ariaLabel,
  asNav = false,
  scrollActiveIntoView = false,
}: SlidingPortalNavProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const hadVisiblePillRef = useRef(false);
  const activeIdRef = useRef<string | null>(activeId);
  const scrollIntoViewRef = useRef(scrollActiveIntoView);

  const setItemRef = useCallback((id: string) => {
    return (node: HTMLAnchorElement | null) => {
      if (node) {
        itemRefs.current.set(id, node);
      } else {
        itemRefs.current.delete(id);
      }
    };
  }, []);

  const syncIndicator = useCallback((animate: boolean, scrollToTarget: boolean) => {
    const container = containerRef.current;
    const slider = sliderRef.current;
    if (!container || !slider) return;

    const currentActiveId = activeIdRef.current;
    const targetEl = currentActiveId ? itemRefs.current.get(currentActiveId) ?? null : null;

    if (!targetEl || targetEl.offsetWidth === 0 || targetEl.offsetHeight === 0) {
      slider.dataset.visible = "false";
      hadVisiblePillRef.current = false;
      return;
    }

    const x = targetEl.offsetLeft;
    const y = targetEl.offsetTop;
    const w = targetEl.offsetWidth;
    const h = targetEl.offsetHeight;

    const shouldSlide = animate && hadVisiblePillRef.current;

    if (!shouldSlide) {
      // Snap geometry silently on first paint, resize, or re-entry from non-topbar route
      slider.dataset.animate = "false";
      slider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      slider.style.width = `${w}px`;
      slider.style.height = `${h}px`;
      // Force layout commit before enabling transitions so opacity fades cleanly at target
      void slider.offsetWidth;
      slider.dataset.animate = "true";
      slider.dataset.visible = "true";
    } else {
      slider.dataset.animate = "true";
      slider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      slider.style.width = `${w}px`;
      slider.style.height = `${h}px`;
      slider.dataset.visible = "true";
    }

    container.dataset.sliderReady = "true";
    hadVisiblePillRef.current = true;

    if (scrollToTarget && scrollIntoViewRef.current) {
      const targetScrollLeft = Math.max(
        0,
        x - (container.clientWidth - w) / 2,
      );
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      container.scrollTo({
        left: targetScrollLeft,
        behavior: animate && !reducedMotion ? "smooth" : "auto",
      });
    }
  }, []);

  // Measure synchronously before paint on mount & whenever activeId or nav items change
  useLayoutEffect(() => {
    activeIdRef.current = activeId;
    scrollIntoViewRef.current = scrollActiveIntoView;
    syncIndicator(hadVisiblePillRef.current, true);
  }, [activeId, scrollActiveIntoView, items, syncIndicator]);

  // Keep pill locked to exact rect on viewport resize, breakpoint crossing, or webfont load
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;
    const scheduleResync = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        syncIndicator(false, false);
      });
    };

    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleResync) : null;
    ro?.observe(container);
    window.addEventListener("resize", scheduleResync, { passive: true });
    void document.fonts?.ready.then(scheduleResync);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleResync);
    };
  }, [syncIndicator]);

  const content = (
    <>
      <span ref={sliderRef} className="nav-pill-slider" aria-hidden="true" />
      {items.map((item) => {
        const isActive = item.id === activeId;
        const isPending = item.id === pendingId;
        return (
          <Link
            key={item.id}
            ref={setItemRef(item.id)}
            href={item.href}
            target={item.openInNewTab ? "_blank" : undefined}
            rel={item.openInNewTab ? "noopener noreferrer" : undefined}
            className="nav-link"
            data-active={isActive ? "true" : undefined}
            data-pending={isPending ? "true" : undefined}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="nav-link-label" data-label={item.label}>
              {item.label}
            </span>
            <NavPendingDot optimisticPending={isPending} />
          </Link>
        );
      })}
    </>
  );

  if (asNav) {
    return (
      <nav
        ref={containerRef as React.RefObject<HTMLElement>}
        className={className}
        aria-label={ariaLabel}
      >
        {content}
      </nav>
    );
  }

  return (
    <div ref={containerRef} className={className}>
      {content}
    </div>
  );
}

export function PortalChrome({
  settings,
  categories,
  navItems,
  trendingTags = [],
  announcement,
  activeCategorySlug,
  isAuthenticated = false,
  children,
}: PortalChromeProps) {
  const {
    navigateInstant,
    hasNavigated,
    pendingHref,
    pendingPathname,
    pendingKind,
    pendingSurface,
  } = useInstantNavigation();
  const pathname = usePathname() || "/";
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<"light" | "dark" | "sepia">("light");
  const [editorAuthenticated, setEditorAuthenticated] = useState(isAuthenticated);
  const inputRef = useRef<HTMLInputElement>(null);

  const isPortalTransition = pendingSurface === "portal" && pendingKind !== null;
  const effectivePathname =
    isPortalTransition && pendingPathname ? pendingPathname : pathname;
  const normalizedEffectivePath = normalizePathname(effectivePathname);
  const isArticleView =
    normalizedEffectivePath.startsWith("/berita/") ||
    normalizedEffectivePath.startsWith("/live/");

  // Scroll smoothly to top of the new content skeleton on within-portal route transitions
  useEffect(() => {
    if (isPortalTransition && pendingHref) {
      window.scrollTo(0, 0);
    }
  }, [isPortalTransition, pendingHref]);

  // Register PWA Service Worker + restore/sync reader theme + detect editor hint cookie
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedTheme = window.localStorage.getItem("brhid_reader_theme");
        if (savedTheme === "dark" || savedTheme === "sepia" || savedTheme === "light") {
          setTheme(savedTheme);
          document.documentElement.dataset.readerTheme = savedTheme;
        }
        if (document.cookie.split(";").some((c) => c.trim().startsWith("brhid_editor=1"))) {
          setEditorAuthenticated(true);
        }
      } catch {}
    });

    const onThemeSync = (event: Event) => {
      const next = (event as CustomEvent<"light" | "dark" | "sepia">).detail;
      if (next === "light" || next === "dark" || next === "sepia") {
        setTheme(next);
      }
    };
    window.addEventListener(READER_THEME_EVENT, onThemeSync);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      active = false;
      window.removeEventListener(READER_THEME_EVENT, onThemeSync);
    };
  }, []);

  // Open Spotlight Search on "/" or "⌘K / Ctrl+K", close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = document.activeElement;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        (target as HTMLElement | null)?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => {
          const next = !prev;
          if (next) window.requestAnimationFrame(() => inputRef.current?.focus());
          return next;
        });
        return;
      }

      if (e.key === "/" && !isTyping) {
        e.preventDefault();
        setSearchOpen(true);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      } else if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [searchOpen]);

  const openSearch = () => {
    setSearchOpen(true);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const cycleTheme = () => {
    const next = theme === "light" ? "dark" : theme === "dark" ? "sepia" : "light";
    setTheme(next);
    document.documentElement.dataset.readerTheme = next;
    try {
      window.localStorage.setItem("brhid_reader_theme", next);
    } catch {}
    window.dispatchEvent(new CustomEvent(READER_THEME_EVENT, { detail: next }));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchOpen(false);
    navigateInstant(`/cari?q=${encodeURIComponent(q)}`);
  };

  const headerNav = useMemo<TopNavEntry[]>(() => {
    const configured = navItems.filter((n) => n.menuLocation === "HEADER" && n.active);
    if (configured.length > 0) {
      return configured.map((n) => ({
        id: n.id,
        label: n.label,
        href: n.href,
        targetSlug: n.targetSlug ?? null,
        openInNewTab: Boolean(n.openInNewTab),
      }));
    }
    return [
      ...categories
        .filter((c) => c.active && c.showInNav && !c.parentId)
        .map((c) => ({
          id: c.id,
          label: c.name,
          href: `/rubrik/${c.slug}`,
          targetSlug: c.slug,
          openInNewTab: false,
        })),
      {
        id: "__about__",
        label: "About Us",
        href: "/tentang",
        targetSlug: null,
        openInNewTab: false,
      },
    ];
  }, [navItems, categories]);

  const desktopNavEntries = useMemo<TopNavEntry[]>(
    () => [
      { id: "__home__", label: "Terbaru", href: "/", targetSlug: null, openInNewTab: false },
      ...headerNav.slice(0, 9),
    ],
    [headerNav],
  );

  const mobileNavEntries = useMemo<TopNavEntry[]>(
    () => [
      { id: "__home__", label: "Terbaru", href: "/", targetSlug: null, openInNewTab: false },
      ...headerNav,
    ],
    [headerNav],
  );

  const desktopActiveId = useMemo(
    () =>
      resolveActiveNavId(
        effectivePathname,
        desktopNavEntries,
        categories,
        isPortalTransition ? undefined : activeCategorySlug,
      ),
    [effectivePathname, desktopNavEntries, categories, isPortalTransition, activeCategorySlug],
  );

  const mobileActiveId = useMemo(
    () =>
      resolveActiveNavId(
        effectivePathname,
        mobileNavEntries,
        categories,
        isPortalTransition ? undefined : activeCategorySlug,
      ),
    [effectivePathname, mobileNavEntries, categories, isPortalTransition, activeCategorySlug],
  );

  const footerInfo = useMemo(
    () => navItems.filter((n) => n.menuLocation === "FOOTER_INFO" && n.active),
    [navItems],
  );
  const footerLayanan = useMemo(
    () => navItems.filter((n) => n.menuLocation === "FOOTER_LAYANAN" && n.active),
    [navItems],
  );

  const showAnnouncement = Boolean(
    announcement?.enabled &&
      announcement.text.trim() &&
      (!announcement.expiresAt || new Date(announcement.expiresAt) > new Date()),
  );

  return (
    <div className="portal-shell" data-hide-mobile-dock={isArticleView ? "true" : undefined}>
      {showAnnouncement && announcement && (
        <div className="announcement-bar" data-tone={announcement.tone}>
          <div className="page-wrap announcement-bar-inner">
            {announcement.href ? (
              <Link href={announcement.href} style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
                {announcement.text}
              </Link>
            ) : (
              <span>{announcement.text}</span>
            )}
          </div>
        </div>
      )}

      {/* Persistent Sticky Frosted Glass Top Bar (Never unloads across portal pages) */}
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="portal-brand-cluster">
            <BrandWordmark href="/" />
          </div>

          <SlidingPortalNav
            items={desktopNavEntries}
            activeId={desktopActiveId}
            pendingId={isPortalTransition ? desktopActiveId : null}
            className="portal-nav portal-nav-desktop"
            ariaLabel="Rubrik berita"
            asNav
          />

          <div className="header-actions">
            <button
              type="button"
              className="header-search-trigger"
              aria-label="Cari berita"
              title="Cari berita"
              onClick={openSearch}
            >
              <IconSearch size={16} />
              <span className="header-search-label">Cari</span>
            </button>

            <Link
              href="/tersimpan"
              className="btn-ghost btn-icon desktop-only"
              title="Daftar baca tersimpan"
              aria-label="Daftar baca tersimpan"
              data-active={normalizedEffectivePath === "/tersimpan" ? "true" : undefined}
            >
              <IconBookmark size={17} />
            </Link>

            {settings.features.readerThemeToggle && (
              <button
                type="button"
                className="btn-ghost btn-icon"
                onClick={cycleTheme}
                title={`Mode tampilan: ${theme === "light" ? "Terang" : theme === "dark" ? "Gelap" : "Sepia"}`}
                aria-label="Ubah mode tampilan baca"
              >
                {theme === "dark" ? <IconSun size={17} /> : <IconMoon size={17} />}
              </button>
            )}

            <Link
              href={editorAuthenticated ? "/redaksi" : "/redaksi/masuk"}
              prefetchStrategy="none"
              className="btn-raised btn-compact"
            >
              {editorAuthenticated ? "Ruang Redaksi" : "Redaksi"}
            </Link>
          </div>
        </div>
      </header>

      {/* Persistent Mobile Sticky Frosted Rubrik Strip */}
      <nav className="mobile-desk-bar" aria-label="Rubrik berita seluler">
        <SlidingPortalNav
          items={mobileNavEntries}
          activeId={mobileActiveId}
          pendingId={isPortalTransition ? mobileActiveId : null}
          className="portal-nav"
          scrollActiveIntoView
        />
      </nav>

      {/* Only <main> content transitions while header & top bar remain mounted and interactive */}
      <main className="portal-main-stage">
        {isPortalTransition && pendingKind ? (
          <div
            key={pendingHref ?? pendingKind}
            className="portal-stage-skeleton"
            role="status"
            aria-live="polite"
            aria-label="Memuat halaman"
          >
            <RouteContentSkeleton kind={pendingKind} />
          </div>
        ) : (
          <div
            key={hasNavigated ? pathname : "initial"}
            className="portal-stage-content"
            data-transitioned={hasNavigated ? "true" : undefined}
          >
            {children}
          </div>
        )}
      </main>

      <footer className="portal-footer">
        <div className="page-wrap">
          <div className="portal-footer-grid">
            <div>
              <BrandWordmark href="/" compact />
              <p style={{ margin: "10px 0 8px", fontSize: 13, color: "var(--text-secondary)", maxWidth: 360 }}>
                {settings.brand.tagline}
              </p>
              <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)" }}>
                {settings.company.legalEntity} · {settings.company.address}
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
                Redaksi: {settings.company.editorialEmail} · Pengaduan: {settings.company.complaintsEmail}
              </p>
            </div>

            <div>
              <h3 className="portal-footer-col-title">Kelembagaan &amp; Etika</h3>
              <ul className="portal-footer-links">
                {(footerInfo.length > 0
                  ? footerInfo
                  : [
                      { id: "1", label: "About Us", href: "/tentang", openInNewTab: false },
                      { id: "2", label: "Susunan Redaksi", href: "/redaksi-kami", openInNewTab: false },
                      { id: "3", label: "Pedoman Media Siber", href: "/pedoman-media-siber", openInNewTab: false },
                      { id: "4", label: "Kode Etik & AI", href: "/kode-etik", openInNewTab: false },
                    ]
                ).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="portal-footer-col-title">Layanan &amp; Kanal</h3>
              <ul className="portal-footer-links">
                {(footerLayanan.length > 0
                  ? footerLayanan
                  : [
                      { id: "1", label: "Indeks Berita", href: "/indeks", openInNewTab: false },
                      { id: "1b", label: "Kolom Pakar", href: "/kolom", openInNewTab: false },
                      { id: "2", label: "Untuk Anda", href: "/untuk-anda", openInNewTab: false },
                      { id: "3", label: "Hak Jawab & Koreksi", href: "/hak-jawab", openInNewTab: false },
                      { id: "4", label: "Kirim Laporan Warga", href: "/kirim-laporan", openInNewTab: false },
                      { id: "5", label: "Buletin Harian", href: "/buletin", openInNewTab: false },
                      { id: "6", label: "Info Iklan", href: "/info-iklan", openInNewTab: false },
                    ]
                ).map((item) => (
                  <li key={item.id}>
                    <Link href={item.href}>{item.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="portal-footer-bottom">
            <span>{settings.brand.footerNote}</span>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              <Link href="/rss.xml" className="footer-link">RSS</Link>
              <Link href="/sitemap.xml" className="footer-link">Sitemap</Link>
              <Link href="/kebijakan-privasi" className="footer-link">Privasi</Link>
              <Link
                href={editorAuthenticated ? "/redaksi" : "/redaksi/masuk"}
                prefetchStrategy="none"
                className="footer-link"
              >
                Ruang Redaksi
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Frosted Glass Mobile Navigation Dock (hidden on article/live where reader dock lives) */}
      {!isArticleView && (
        <nav className="mobile-glass-dock" aria-label="Navigasi cepat seluler">
          <Link
            href="/"
            className="mobile-dock-item"
            data-active={normalizedEffectivePath === "/" ? "true" : undefined}
          >
            <IconHome size={16} />
            <span>Beranda</span>
          </Link>
          <Link
            href="/indeks"
            className="mobile-dock-item"
            data-active={normalizedEffectivePath === "/indeks" ? "true" : undefined}
          >
            <IconLayers size={16} />
            <span>Indeks</span>
          </Link>
          <button type="button" className="mobile-dock-item" onClick={openSearch}>
            <IconSearch size={16} />
            <span>Cari</span>
          </button>
          <Link
            href="/tersimpan"
            className="mobile-dock-item"
            data-active={
              normalizedEffectivePath === "/tersimpan" ||
              normalizedEffectivePath === "/untuk-anda"
                ? "true"
                : undefined
            }
          >
            <IconBookmark size={16} />
            <span>Simpan</span>
          </Link>
        </nav>
      )}

      {/* Floating Frosted Glass Spotlight Search Palette */}
      {searchOpen && (
        <div
          className="portal-search-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Pencarian cepat berita"
          onClick={() => setSearchOpen(false)}
        >
          <div className="portal-search-modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSearchSubmit} className="portal-search-input-row">
              <IconSearch size={17} />
              <input
                ref={inputRef}
                type="search"
                className="portal-search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari berita, topik, kota, atau penulis..."
                aria-label="Kata kunci pencarian"
              />
              {query && (
                <button
                  type="button"
                  className="btn-ghost btn-icon btn-compact"
                  onClick={() => setQuery("")}
                  aria-label="Bersihkan pencarian"
                >
                  <IconClose size={14} />
                </button>
              )}
              <button type="submit" className="btn-primary btn-compact">
                Cari
              </button>
            </form>

            <div className="portal-search-body">
              <div>
                <div className="section-heading" style={{ marginBottom: 8 }}>
                  Rubrik
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {headerNav.slice(0, 9).map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="trending-pill"
                      onClick={() => setSearchOpen(false)}
                    >
                      {item.label}
                    </Link>
                  ))}
                  <Link href="/kolom" className="trending-pill" onClick={() => setSearchOpen(false)}>
                    Kolom Pakar
                  </Link>
                  <Link href="/indeks" className="trending-pill" onClick={() => setSearchOpen(false)}>
                    Indeks Berita
                  </Link>
                  <Link href="/untuk-anda" className="trending-pill" onClick={() => setSearchOpen(false)}>
                    Untuk Anda
                  </Link>
                  {!headerNav.some((item) => normalizePathname(item.href) === "/tentang") && (
                    <Link href="/tentang" className="trending-pill" onClick={() => setSearchOpen(false)}>
                      About Us
                    </Link>
                  )}
                </div>
              </div>

              {trendingTags.length > 0 && (
                <div>
                  <div className="section-heading" style={{ marginBottom: 8 }}>
                    Topik Hangat
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {trendingTags.map((tag) => (
                      <Link
                        key={tag.id}
                        href={`/topik/${tag.slug}`}
                        className="trending-pill"
                        onClick={() => setSearchOpen(false)}
                      >
                        #{tag.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
