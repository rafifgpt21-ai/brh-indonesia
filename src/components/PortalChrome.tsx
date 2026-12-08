"use client";

import { useEffect, useRef, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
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

function NavPendingDot() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`nav-link-pending${pending ? " is-pending" : ""}`} />;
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
  const router = useRouter();
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState<"light" | "dark" | "sepia">("light");
  const [editorAuthenticated, setEditorAuthenticated] = useState(isAuthenticated);
  const inputRef = useRef<HTMLInputElement>(null);

  // Register PWA Service Worker + restore reader theme preference + detect editor hint cookie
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
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => {
      active = false;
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
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchOpen(false);
    router.push(`/cari?q=${encodeURIComponent(q)}`);
  };

  const headerNav =
    navItems.filter((n) => n.menuLocation === "HEADER" && n.active).length > 0
      ? navItems.filter((n) => n.menuLocation === "HEADER" && n.active)
      : categories
          .filter((c) => c.active && c.showInNav && !c.parentId)
          .map((c) => ({
            id: c.id,
            label: c.name,
            href: `/rubrik/${c.slug}`,
            targetSlug: c.slug,
            openInNewTab: false,
          }));

  const footerInfo = navItems.filter((n) => n.menuLocation === "FOOTER_INFO" && n.active);
  const footerLayanan = navItems.filter((n) => n.menuLocation === "FOOTER_LAYANAN" && n.active);

  const showAnnouncement = Boolean(
    announcement?.enabled &&
      announcement.text.trim() &&
      (!announcement.expiresAt || new Date(announcement.expiresAt) > new Date()),
  );

  const isHomeActive = pathname === "/" && !activeCategorySlug;

  return (
    <div className="portal-shell">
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

      {/* Sticky Frosted Glass Header (Page visibly scrolls behind it) */}
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="portal-brand-cluster">
            <BrandWordmark href="/" />
          </div>

          <nav className="portal-nav portal-nav-desktop" aria-label="Rubrik berita">
            <Link
              href="/"
              className="nav-link"
              data-active={isHomeActive ? "true" : undefined}
            >
              <span>Terbaru</span>
              <NavPendingDot />
            </Link>
            {headerNav.slice(0, 8).map((item) => {
              const isActive =
                (activeCategorySlug && item.targetSlug === activeCategorySlug) ||
                (item.href === "/kolom" && pathname.startsWith("/kolom"));
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  target={item.openInNewTab ? "_blank" : undefined}
                  rel={item.openInNewTab ? "noopener noreferrer" : undefined}
                  className="nav-link"
                  data-active={isActive ? "true" : undefined}
                >
                  <span>{item.label}</span>
                  <NavPendingDot />
                </Link>
              );
            })}
          </nav>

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
              className="btn-raised btn-compact"
            >
              {editorAuthenticated ? "Ruang Redaksi" : "Redaksi"}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Sticky Frosted Rubrik Strip */}
      <nav className="mobile-desk-bar" aria-label="Rubrik berita seluler">
        <div className="portal-nav">
          <Link href="/" className="nav-link" data-active={isHomeActive ? "true" : undefined}>
            Terbaru
          </Link>
          {headerNav.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="nav-link"
              data-active={activeCategorySlug && item.targetSlug === activeCategorySlug ? "true" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      <main style={{ flex: 1 }}>{children}</main>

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
                      { id: "1", label: "Tentang Kami", href: "/tentang", openInNewTab: false },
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
              <Link href={editorAuthenticated ? "/redaksi" : "/redaksi/masuk"} className="footer-link">
                Ruang Redaksi
              </Link>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating Frosted Glass Mobile Navigation Dock */}
      <nav className="mobile-glass-dock" aria-label="Navigasi cepat seluler">
        <Link href="/" className="mobile-dock-item" data-active={pathname === "/" ? "true" : undefined}>
          <IconHome size={16} />
          <span>Beranda</span>
        </Link>
        <Link href="/indeks" className="mobile-dock-item" data-active={pathname === "/indeks" ? "true" : undefined}>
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
          data-active={pathname === "/tersimpan" || pathname === "/untuk-anda" ? "true" : undefined}
        >
          <IconBookmark size={16} />
          <span>Simpan</span>
        </Link>
      </nav>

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
                  {headerNav.slice(0, 8).map((item) => (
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
