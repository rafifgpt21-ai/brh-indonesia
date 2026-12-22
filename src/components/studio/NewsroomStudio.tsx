"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useInstantNavigation } from "@/components/InstantNavigationProvider";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  NEWS_CATEGORIES,
  ROLE_LABELS,
  type Article,
  type ArticleRevisionItem,
  type ArticleStatus,
  type CategoryItem,
  type ContactOption,
  type EditorAccount,
  type EditorialNote,
  type ExpertColumnistItem,
} from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import { getInitials } from "@/lib/format";
import { BrandWordmark } from "@/components/BrandWordmark";
import {
  IconAlertCircle,
  IconArrowUpRight,
  IconCalendar,
  IconChevronDown,
  IconFileText,
  IconHome,
  IconImage,
  IconInbox,
  IconLayout,
  IconLogOut,
  IconMegaphone,
  IconMessageCircle,
  IconRadio,
  IconSearch,
  IconSettings,
  IconUser,
  IconUsers,
} from "@/components/Icons";
import { PublishProgressProvider, usePublishProgress } from "./PublishProgressProvider";
import { StoriesHubView } from "./StoriesHubView";
import { CommandPalette, StoryPreviewDrawer } from "./StudioPrimitives";
import { StudioComposerSkeleton, StudioViewSkeleton } from "./StudioSkeletons";
import { clearStudioCache } from "./studioDataCache";
import {
  fetchComposerArticleBundle,
  getCachedComposerBundle,
  invalidateComposerBundleCache,
  preloadComposerChunks,
  seedComposerBundleCache,
} from "./studioArticleLoader";
import { TodayView } from "./TodayView";

const ArticleComposer = dynamic(
  () => import("./ArticleComposer").then((m) => m.ArticleComposer),
  { loading: () => <StudioComposerSkeleton /> },
);
const PortalHubView = dynamic(
  () => import("./PortalHubView").then((m) => m.PortalHubView),
  { loading: () => <StudioViewSkeleton kind="hub" /> },
);
const MediaLibraryView = dynamic(
  () => import("./MediaLibraryView").then((m) => m.MediaLibraryView),
  { loading: () => <StudioViewSkeleton kind="grid" /> },
);
const AudienceHubView = dynamic(
  () => import("./AudienceHubView").then((m) => m.AudienceHubView),
  { loading: () => <StudioViewSkeleton kind="hub" /> },
);
const SettingsHubView = dynamic(
  () => import("./SettingsHubView").then((m) => m.SettingsHubView),
  { loading: () => <StudioViewSkeleton kind="hub" /> },
);
import {
  getDesktopNavItems,
  getMobileBottomNavItems,
  resolveStudioRoute,
  routeToQueryString,
  type AdvancedPanelId,
  type NavSlot,
  type PortalSubView,
  type PreferencesSubView,
  type ReadersSubView,
  type StudioRoute,
  type StudioTab,
} from "./studioNavigation";

interface NewsroomStudioProps {
  initialUser: EditorAccount;
  initialArticles: Article[];
  initialUsers: EditorAccount[];
  initialContacts: ContactOption[];
  initialCategories: CategoryItem[];
  initialExperts: ExpertColumnistItem[];
  initialShowArticleTakeaways?: boolean;
  initialRoute: StudioRoute;
  initialWasLegacyAlias?: boolean;
  initialFallbackNotice?: string;
  initialDirectArticleId?: string | null;
  initialDirectNotes?: EditorialNote[];
  initialDirectRevisions?: ArticleRevisionItem[];
}

function renderSlotIcon(icon: NavSlot["icon"], size = 17) {
  switch (icon) {
    case "today":
      return <IconHome size={size} />;
    case "stories":
      return <IconFileText size={size} />;
    case "portal":
      return <IconLayout size={size} />;
    case "media":
      return <IconImage size={size} />;
    case "readers":
      return <IconUsers size={size} />;
    case "agenda":
      return <IconCalendar size={size} />;
    case "live":
      return <IconRadio size={size} />;
    case "ads":
      return <IconMegaphone size={size} />;
    case "inbox":
      return <IconInbox size={size} />;
    case "comments":
      return <IconMessageCircle size={size} />;
    case "preferences":
      return <IconSettings size={size} />;
  }
}

const TAB_TITLES: Record<StudioTab, string> = {
  today: "Hari Ini",
  stories: "Naskah",
  portal: "Portal",
  media: "Media",
  readers: "Pembaca",
  preferences: "Pengaturan",
};

function StudioInner({
  initialUser,
  initialArticles,
  initialUsers,
  initialContacts,
  initialCategories,
  initialExperts,
  initialShowArticleTakeaways = false,
  initialRoute,
  initialWasLegacyAlias = false,
  initialFallbackNotice,
  initialDirectArticleId = null,
  initialDirectNotes,
  initialDirectRevisions,
}: NewsroomStudioProps) {
  const router = useRouter();
  const { startNavigation } = useInstantNavigation();
  const { notify } = usePublishProgress();

  const [currentUser, setCurrentUser] = useState<EditorAccount>(initialUser);
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [users, setUsers] = useState<EditorAccount[]>(initialUsers);
  const [contacts, setContacts] = useState<ContactOption[]>(initialContacts);
  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories);
  const [experts, setExperts] = useState<ExpertColumnistItem[]>(initialExperts);
  const [showArticleTakeaways, setShowArticleTakeaways] = useState<boolean>(
    initialShowArticleTakeaways,
  );

  const [route, setRoute] = useState<StudioRoute>(initialRoute);
  const [composerOpen, setComposerOpen] = useState<boolean>(Boolean(initialRoute.edit));
  const [editingId, setEditingId] = useState<string | null>(initialRoute.edit ?? null);
  const [composerInitialExpertId, setComposerInitialExpertId] = useState<string | null>(null);
  const [composerSessionKey, setComposerSessionKey] = useState<string>(
    initialRoute.edit ? `edit-${initialRoute.edit}` : "session-init",
  );
  const sessionSeqRef = useRef(1);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);
  const [hydratingArticleId, setHydratingArticleId] = useState<string | null>(null);
  const accountDockRef = useRef<HTMLDivElement>(null);

  const perms = getPermissions(currentUser);

  const activeCategoryNames = useMemo<string[]>(() => {
    const active = categories.filter((c) => c.active).map((c) => c.name);
    return active.length > 0 ? active : [...NEWS_CATEGORIES];
  }, [categories]);

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) map.set(u.id, u.name);
    return map;
  }, [users]);

  const composerOpenRef = useRef(composerOpen);
  useEffect(() => {
    composerOpenRef.current = composerOpen;
  }, [composerOpen]);

  const syncUrl = useCallback((nextRoute: StudioRoute, replace = false) => {
    if (typeof window === "undefined") return;
    const qs = routeToQueryString(nextRoute);
    const targetUrl = `/redaksi${qs}`;
    if (window.location.pathname + window.location.search === targetUrl) return;
    if (replace) {
      window.history.replaceState(null, "", targetUrl);
    } else {
      window.history.pushState(null, "", targetUrl);
    }
  }, []);

  // Normalize legacy ?tab= alias URL cleanly on first load without breaking Back button
  useEffect(() => {
    if (initialWasLegacyAlias) {
      syncUrl(initialRoute, true);
    }
    if (initialFallbackNotice) {
      const t = window.setTimeout(() => {
        notify({ tone: "neutral", message: initialFallbackNotice });
      }, 100);
      return () => window.clearTimeout(t);
    }
  }, [initialWasLegacyAlias, initialRoute, initialFallbackNotice, syncUrl, notify]);

  // Seed client SWR cache with SSR-hydrated direct article (?edit= / ?story=) so
  // closing & reopening the same story is 0ms with 0 extra network requests.
  useEffect(() => {
    if (!initialDirectArticleId) return;
    const directArt = initialArticles.find((a) => a.id === initialDirectArticleId);
    if (directArt?.bodyLoaded) {
      seedComposerBundleCache(initialDirectArticleId, {
        article: directArt,
        notes: initialDirectNotes ?? [],
        revisions: initialDirectRevisions ?? [],
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDirectArticleId]);

  const mergeHydratedArticle = useCallback((full: Article) => {
    setArticles((prev) => {
      const hydrated = { ...full, bodyLoaded: true };
      const exists = prev.some((a) => a.id === hydrated.id);
      return exists ? prev.map((a) => (a.id === hydrated.id ? hydrated : a)) : [hydrated, ...prev];
    });
  }, []);

  const hydrateArticleBody = useCallback(
    async (articleId: string) => {
      const existing = articles.find((a) => a.id === articleId);
      const cached = getCachedComposerBundle(articleId);
      if (existing?.bodyLoaded && cached?.fresh) return;
      if (!existing?.bodyLoaded) {
        setHydratingArticleId(articleId);
      }
      try {
        const bundle = await fetchComposerArticleBundle(articleId);
        if (bundle?.article) {
          mergeHydratedArticle(bundle.article);
        }
      } catch {
        // Ignore
      } finally {
        setHydratingArticleId((cur) => (cur === articleId ? null : cur));
      }
    },
    [articles, mergeHydratedArticle],
  );

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const onPopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const record: Record<string, string> = {};
      sp.forEach((v, k) => {
        record[k] = v;
      });
      const resolved = resolveStudioRoute(record, currentUser);
      setRoute(resolved.route);
      if (resolved.route.edit) {
        preloadComposerChunks(false);
        void hydrateArticleBody(resolved.route.edit);
        setComposerSessionKey(`edit-${resolved.route.edit}`);
        setEditingId(resolved.route.edit);
        setComposerOpen(true);
      } else {
        setComposerOpen(false);
        setEditingId(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [currentUser, hydrateArticleBody]);

  // Global ⌘K / Ctrl+K Spotlight Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Account popover click-outside
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!accountDockRef.current?.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  const navigate = useCallback(
    (next: StudioRoute, options?: { replace?: boolean }) => {
      const resolved = resolveStudioRoute(
        {
          tab: next.tab,
          view: next.view,
          status: next.status,
          scope: next.scope,
          panel: next.panel,
          story: next.story,
          edit: next.edit,
        },
        currentUser,
      );
      setRoute(resolved.route);
      if (!resolved.route.edit) {
        setComposerOpen(false);
        setEditingId(null);
      }
      syncUrl(resolved.route, options?.replace ?? false);
      if (resolved.fallbackNotice) {
        notify({ tone: "neutral", message: resolved.fallbackNotice });
      }
    },
    [currentUser, syncUrl, notify],
  );

  const openPreview = useCallback(
    (articleId: string) => {
      const next: StudioRoute = { ...route, story: articleId, edit: undefined };
      setRoute(next);
      syncUrl(next, false);
      void hydrateArticleBody(articleId);
    },
    [route, syncUrl, hydrateArticleBody],
  );

  const closePreview = useCallback(() => {
    const next: StudioRoute = { ...route, story: undefined };
    setRoute(next);
    syncUrl(next, true);
  }, [route, syncUrl]);

  const openPreviewBySlug = useCallback(
    (slug: string) => {
      const found = articles.find((a) => a.slug === slug && !a.deletedAt);
      if (found) {
        openPreview(found.id);
      } else {
        notify({ tone: "neutral", message: "Berita terkait tidak ditemukan di daftar aktif" });
      }
    },
    [articles, openPreview, notify],
  );

  const openNewComposer = useCallback(() => {
    preloadComposerChunks(false);
    const key = `new-${sessionSeqRef.current++}`;
    setComposerSessionKey(key);
    setEditingId(null);
    setComposerInitialExpertId(null);
    setComposerOpen(true);
    const next: StudioRoute = { ...route, story: undefined, edit: undefined };
    setRoute(next);
    syncUrl(next, true);
  }, [route, syncUrl]);

  const openNewExpertComposer = useCallback(
    (expertId?: string) => {
      preloadComposerChunks(false);
      const key = `new-exp-${sessionSeqRef.current++}`;
      setComposerSessionKey(key);
      setEditingId(null);
      setComposerInitialExpertId(expertId ?? null);
      setComposerOpen(true);
      const next: StudioRoute = { ...route, story: undefined, edit: undefined };
      setRoute(next);
      syncUrl(next, true);
    },
    [route, syncUrl],
  );

  const openEditComposer = useCallback(
    (id: string) => {
      // Start downloading Composer + TipTap chunks AND fetching article body/notes/revisions
      // IN PARALLEL at click time (t = 0ms) to completely eliminate sequential waterfalls.
      preloadComposerChunks(false);
      void hydrateArticleBody(id);
      setComposerSessionKey(`edit-${id}`);
      setEditingId(id);
      setComposerInitialExpertId(null);
      setComposerOpen(true);
      const next: StudioRoute = { ...route, story: undefined, edit: id };
      setRoute(next);
      syncUrl(next, false);
    },
    [route, syncUrl, hydrateArticleBody],
  );

  const closeComposer = useCallback(() => {
    setComposerOpen(false);
    setEditingId(null);
    setComposerInitialExpertId(null);
    const next: StudioRoute = { ...route, edit: undefined };
    setRoute(next);
    syncUrl(next, true);
  }, [route, syncUrl]);

  const refreshCurrentUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = (await res.json()) as {
        authenticated?: boolean;
        account?: EditorAccount | null;
      };
      if (data.authenticated && data.account) {
        setCurrentUser(data.account);
        setUsers((prev) =>
          prev.map((u) => (u.id === data.account!.id ? { ...u, ...data.account! } : u)),
        );
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/users?scope=contacts");
      const data = (await res.json()) as { ok?: boolean; contacts?: ContactOption[] };
      if (data.ok && Array.isArray(data.contacts)) {
        setContacts(data.contacts);
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshExperts = useCallback(async () => {
    try {
      const res = await fetch("/api/experts?scope=studio");
      const data = (await res.json()) as { ok?: boolean; experts?: ExpertColumnistItem[] };
      if (data.ok && Array.isArray(data.experts)) {
        setExperts(data.experts);
      }
    } catch {
      // Ignore
    }
  }, []);

  const refreshUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/users");
      const data = (await res.json()) as { ok?: boolean; users?: EditorAccount[] };
      if (data.ok && Array.isArray(data.users)) {
        setUsers(data.users);
        const me = data.users.find((u) => u.id === currentUser.id);
        if (me) setCurrentUser(me);
      }
    } catch {
      // Ignore
    }
  }, [currentUser.id]);

  const refreshArticles = useCallback(async () => {
    try {
      const res = await fetch("/api/articles?scope=studio&includeAll=1");
      const data = (await res.json()) as { ok?: boolean; articles?: Article[] };
      if (data.ok && Array.isArray(data.articles)) {
        setArticles((prev) => {
          const hydratedMap = new Map(
            prev.filter((a) => a.bodyLoaded).map((a) => [a.id, a]),
          );
          return data.articles!.map((item) => {
            const prevHydrated = hydratedMap.get(item.id);
            if (prevHydrated && prevHydrated.updatedAt === item.updatedAt) {
              return prevHydrated;
            }
            return item;
          });
        });
      }
    } catch {
      // Ignore
    }
  }, []);

  const handleLogout = useCallback(async () => {
    clearStudioCache();
    startNavigation("/redaksi/masuk");
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/redaksi/masuk");
      router.refresh();
    }
  }, [router, startNavigation]);

  const handleQuickStatus = useCallback(
    async (articleId: string, nextStatus: ArticleStatus) => {
      setBusyArticleId(articleId);
      try {
        const res = await fetch(`/api/articles/${articleId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          article?: Article;
        };
        if (!res.ok || !data.ok || !data.article) {
          notify({
            tone: "danger",
            message: data.error ?? "Gagal mengubah status naskah.",
          });
          return;
        }
        const saved = data.article;
        invalidateComposerBundleCache(saved.id);
        setArticles((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
        notify({
          tone: "success",
          message:
            nextStatus === "PUBLISHED"
              ? "Berita diterbitkan"
              : nextStatus === "IN_REVIEW"
                ? "Diajukan untuk ditinjau"
                : "Status diperbarui",
          actionLabel: nextStatus === "PUBLISHED" ? "Lihat" : undefined,
          href: nextStatus === "PUBLISHED" ? `/berita/${saved.slug}` : undefined,
        });
      } catch {
        notify({ tone: "danger", message: "Koneksi gagal saat memperbarui status." });
      } finally {
        setBusyArticleId(null);
      }
    },
    [notify],
  );

  const handleRestoreFromTrash = useCallback(
    async (articleId: string) => {
      setBusyArticleId(articleId);
      try {
        const res = await fetch(`/api/articles/${articleId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ restoreFromTrash: true }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string; article?: Article };
        if (!res.ok || !data.ok || !data.article) {
          notify({ tone: "danger", message: data.error ?? "Gagal memulihkan naskah." });
          return;
        }
        const saved = data.article;
        invalidateComposerBundleCache(saved.id);
        setArticles((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
        notify({
          tone: "success",
          message: "Dipulihkan ke draf",
          actionLabel: "Buka",
          onAction: () => openEditComposer(saved.id),
        });
      } finally {
        setBusyArticleId(null);
      }
    },
    [notify, openEditComposer],
  );

  const handlePermanentDelete = useCallback(
    async (articleId: string) => {
      if (!window.confirm("Hapus naskah ini secara permanen? Tindakan ini tidak bisa dibatalkan.")) {
        return;
      }
      setBusyArticleId(articleId);
      try {
        const res = await fetch(`/api/articles/${articleId}?permanent=1`, { method: "DELETE" });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          notify({ tone: "danger", message: data.error ?? "Gagal menghapus permanen." });
          return;
        }
        invalidateComposerBundleCache(articleId);
        setArticles((prev) => prev.filter((a) => a.id !== articleId));
        notify({ tone: "neutral", message: "Naskah dihapus permanen" });
      } finally {
        setBusyArticleId(null);
      }
    },
    [notify],
  );

  const handleArticleSaved = useCallback(
    (saved: Article) => {
      invalidateComposerBundleCache(saved.id);
      setArticles((prev) => {
        const exists = prev.some((a) => a.id === saved.id);
        const cleaned = prev.map((item) => {
          if (item.id === saved.id) return saved;
          return {
            ...item,
            isLead: saved.isLead ? false : item.isLead,
            isBreaking: saved.isBreaking ? false : item.isBreaking,
          };
        });
        return exists ? cleaned : [saved, ...cleaned];
      });
      // Only sync ?edit= when the composer is still active (never hijack route after background publish!)
      if (composerOpenRef.current) {
        setEditingId(saved.id);
        const next: StudioRoute = { ...route, edit: saved.id };
        setRoute(next);
        syncUrl(next, true);
      }
    },
    [route, syncUrl],
  );

  const handleArticleDeleted = useCallback(
    (articleId: string) => {
      invalidateComposerBundleCache(articleId);
      setArticles((prev) =>
        prev.map((a) =>
          a.id === articleId
            ? { ...a, deletedAt: new Date().toISOString(), status: "ARCHIVED", isLead: false, isBreaking: false }
            : a,
        ),
      );
      closeComposer();
      notify({
        tone: "neutral",
        message: "Dipindahkan ke Sampah",
        actionLabel: "Pulihkan",
        onAction: () => void handleRestoreFromTrash(articleId),
      });
    },
    [closeComposer, notify, handleRestoreFromTrash],
  );

  const navCounts = useMemo(() => {
    const active = articles.filter((a) => !a.deletedAt);
    return {
      review: active.filter((a) => a.status === "IN_REVIEW").length,
      live: active.filter((a) => a.isLiveBlog && a.liveBlogStatus === "LIVE").length,
    };
  }, [articles]);

  const desktopNav = useMemo(
    () => getDesktopNavItems(currentUser, navCounts),
    [currentUser, navCounts],
  );

  const mobileNav = useMemo(
    () => getMobileBottomNavItems(currentUser, navCounts),
    [currentUser, navCounts],
  );

  const editingArticle = useMemo<Article | null>(
    () => (editingId ? (articles.find((a) => a.id === editingId) ?? null) : null),
    [articles, editingId],
  );

  const previewArticle = useMemo<Article | null>(
    () => (route.story ? (articles.find((a) => a.id === route.story && !a.deletedAt) ?? null) : null),
    [articles, route.story],
  );

  return (
    <div className="rdx-shell">
      {/* Slim Apple-Clean Desktop Left Rail (5 Main Spaces + Bottom Pengaturan) */}
      <aside className="rdx-sidebar" aria-label="Navigasi ruang redaksi">
        <div className="rdx-sidebar-head">
          <BrandWordmark
            href="/redaksi"
            suffix="Redaksi"
            onClick={() => navigate({ tab: "today" })}
          />
          <Link
            href="/"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
            title="Buka portal publik"
            aria-label="Buka portal publik"
          >
            <IconArrowUpRight size={15} />
          </Link>
        </div>

        <div style={{ padding: "10px 10px 4px" }}>
          <button
            type="button"
            className="rdx-cmd-trigger"
            onClick={() => setCmdOpen(true)}
            aria-label="Cari dan lompat cepat"
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <IconSearch size={14} />
              <span>Cari &amp; lompat...</span>
            </span>
          </button>
        </div>

        <nav className="rdx-nav rdx-scroll" aria-label="Ruang utama">
          {desktopNav.map((item) => (
            <button
              key={item.id}
              type="button"
              className="rdx-nav-item"
              data-active={!composerOpen && item.isActive(route) ? "true" : undefined}
              onClick={() => navigate(item.target)}
            >
              <span className="rdx-nav-left">
                {renderSlotIcon(item.icon, 16)}
                <span>{item.label}</span>
              </span>
              {typeof item.badgeCount === "number" && (
                <span className="rdx-nav-count tabular">{item.badgeCount}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Bottom Docked Settings + Calm Account Pill */}
        <div style={{ padding: "6px 10px 4px", borderTop: "1px solid var(--st-seam)" }}>
          <button
            type="button"
            className="rdx-nav-item"
            data-active={!composerOpen && route.tab === "preferences" ? "true" : undefined}
            onClick={() =>
              navigate({
                tab: "preferences",
                view: currentUser.mustChangePassword ? "account" : perms.canManageSettings ? "site" : "account",
              })
            }
          >
            <span className="rdx-nav-left">
              <IconSettings size={16} />
              <span>Pengaturan</span>
            </span>
            {currentUser.mustChangePassword && (
              <span
                className="rdx-dot"
                style={{ background: "var(--st-warning)" }}
                title="Wajib ganti kata sandi"
              />
            )}
          </button>
        </div>

        <div className="rdx-account-dock" ref={accountDockRef} style={{ borderTop: 0, paddingTop: 4 }}>
          <div className="rdx-popover-anchor" style={{ width: "100%" }}>
            <button
              type="button"
              className="rdx-account-trigger"
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
            >
              <span className="rdx-avatar" aria-hidden="true">
                {currentUser.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={currentUser.avatarUrl} alt={currentUser.name} />
                ) : (
                  getInitials(currentUser.name)
                )}
              </span>
              <span className="rdx-account-meta">
                <span className="rdx-account-name">{currentUser.name}</span>
                <span className="rdx-account-role">{ROLE_LABELS[currentUser.role]}</span>
              </span>
              <IconChevronDown size={15} />
            </button>

            {accountMenuOpen && (
              <div
                className="rdx-popover rdx-popover-left rdx-popover-up"
                role="menu"
                aria-label="Menu akun"
                style={{ width: "100%" }}
              >
                <div className="rdx-popover-label">@{currentUser.username}</div>
                <button
                  type="button"
                  role="menuitem"
                  className="rdx-popover-item"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    navigate({ tab: "preferences", view: "account" });
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <IconUser size={15} />
                    <span>Akun &amp; Keamanan</span>
                  </span>
                </button>
                <Link
                  href="/"
                  role="menuitem"
                  className="rdx-popover-item"
                  onClick={() => setAccountMenuOpen(false)}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <IconArrowUpRight size={15} />
                    <span>Portal Publik</span>
                  </span>
                </Link>
                <div className="rdx-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="rdx-popover-item"
                  data-danger="true"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    void handleLogout();
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <IconLogOut size={15} />
                    <span>Keluar</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Stage */}
      {composerOpen ? (
        <ArticleComposer
          key={composerSessionKey}
          article={editingArticle}
          initialNotes={
            editingId && editingId === initialDirectArticleId
              ? initialDirectNotes
              : undefined
          }
          initialRevisions={
            editingId && editingId === initialDirectArticleId
              ? initialDirectRevisions
              : undefined
          }
          currentUser={currentUser}
          authors={users}
          contacts={contacts}
          availableArticles={articles}
          experts={experts}
          initialExpertId={composerInitialExpertId}
          availableCategories={activeCategoryNames}
          showArticleTakeaways={showArticleTakeaways}
          onBack={closeComposer}
          onSaved={handleArticleSaved}
          onDeleted={handleArticleDeleted}
          onHydrated={mergeHydratedArticle}
          onOpenSavedArticle={openEditComposer}
        />
      ) : (
        <div className="rdx-main">
          {/* Calm Top App Bar */}
          <header className="rdx-topbar">
            <div className="rdx-topbar-left">
              <span className="rdx-mobile-only">
                <BrandWordmark
                  href="/redaksi"
                  compact
                  onClick={() => navigate({ tab: "today" })}
                />
              </span>
              <span className="rdx-topbar-sep rdx-mobile-only" aria-hidden="true" />
              <h1 className="rdx-view-title">{TAB_TITLES[route.tab]}</h1>
            </div>

            <div className="rdx-topbar-right">
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-mobile-only"
                onClick={() => setCmdOpen(true)}
                aria-label="Cari dan lompat cepat"
              >
                <IconSearch size={16} />
              </button>

              <Link
                href="/"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm rdx-desktop-only"
              >
                <span>Portal</span>
                <IconArrowUpRight size={14} />
              </Link>

              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-mobile-only"
                onClick={() => navigate({ tab: "preferences", view: "account" })}
                aria-label="Akun dan pengaturan"
                style={{ padding: 0 }}
              >
                <span className="rdx-avatar" style={{ width: 28, height: 28, fontSize: 11 }}>
                  {currentUser.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={currentUser.avatarUrl} alt={currentUser.name} />
                  ) : (
                    getInitials(currentUser.name)
                  )}
                </span>
              </button>
            </div>
          </header>

          {currentUser.mustChangePassword && route.tab !== "preferences" && (
            <div
              className="rdx-banner"
              data-tone="warning"
              role="alert"
              style={{ borderRadius: 0, borderLeft: 0, borderRight: 0, borderTop: 0 }}
            >
              <IconAlertCircle size={15} />
              <span style={{ flex: 1 }}>
                Kata sandi sementara masih aktif. Segera ganti di Pengaturan → Akun.
              </span>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-xs"
                onClick={() => navigate({ tab: "preferences", view: "account" })}
              >
                Ganti Sandi
              </button>
            </div>
          )}

          {/* Active Workspace */}
          {route.tab === "today" && (
            <TodayView
              currentUser={currentUser}
              articles={articles}
              users={users}
              categories={categories}
              activeView={route.view === "agenda" ? "agenda" : "today"}
              busyArticleId={busyArticleId}
              onChangeView={(view) =>
                navigate({ tab: "today", view: view === "agenda" ? "agenda" : undefined })
              }
              onNewArticle={openNewComposer}
              onPreviewArticle={openPreview}
              onEditArticle={openEditComposer}
              onQuickStatus={(id, status) => void handleQuickStatus(id, status)}
              onNavigate={(target) => navigate(target)}
              onOpenAssignmentArticle={async (articleId, createdArticle) => {
                if (createdArticle) {
                  setArticles((prev) => {
                    const exists = prev.some((a) => a.id === createdArticle.id);
                    return exists
                      ? prev.map((a) => (a.id === createdArticle.id ? createdArticle : a))
                      : [createdArticle, ...prev];
                  });
                } else {
                  await refreshArticles();
                }
                openEditComposer(articleId);
              }}
            />
          )}

          {route.tab === "stories" && (
            <StoriesHubView
              currentUser={currentUser}
              articles={articles}
              users={users}
              categories={categories}
              experts={experts}
              activeView={
                route.view === "live"
                  ? "live"
                  : route.view === "experts"
                    ? "experts"
                    : "list"
              }
              statusFilter={route.status ?? "all"}
              scope={route.scope ?? "all"}
              busyArticleId={busyArticleId}
              onChangeView={(view) =>
                navigate(
                  view === "live"
                    ? { tab: "stories", view: "live" }
                    : view === "experts"
                      ? { tab: "stories", view: "experts" }
                      : { tab: "stories", status: route.status ?? "all", scope: route.scope },
                )
              }
              onChangeFilter={(status, scope) =>
                navigate({ tab: "stories", status, scope: scope === "mine" ? "mine" : undefined })
              }
              onNewArticle={openNewComposer}
              onNewExpertArticle={openNewExpertComposer}
              onManageExperts={
                perms.canManageExperts
                  ? () => navigate({ tab: "portal", view: "experts" })
                  : undefined
              }
              onPreviewArticle={openPreview}
              onEditArticle={openEditComposer}
              onQuickStatus={(id, status) => void handleQuickStatus(id, status)}
              onRestoreFromTrash={(id) => void handleRestoreFromTrash(id)}
              onPermanentDelete={(id) => void handlePermanentDelete(id)}
              onArticleCreated={handleArticleSaved}
            />
          )}

          {route.tab === "portal" && (
            <PortalHubView
              currentUser={currentUser}
              articles={articles}
              users={users}
              categories={categories}
              experts={experts}
              activeView={(route.view as PortalSubView | undefined) ?? "home"}
              initialEditPageSlug={route.page}
              onChangeView={(view) => navigate({ tab: "portal", view })}
              onClearEditPageSlug={() => {
                if (route.page) {
                  navigate({ tab: "portal", view: "pages" }, { replace: true });
                }
              }}
              onCategoriesChange={setCategories}
              onExpertsChange={setExperts}
              onRefreshUsers={refreshUsers}
              onWriteForExpert={openNewExpertComposer}
              onPreviewArticle={openPreview}
            />
          )}

          {route.tab === "media" && perms.canUploadMedia && (
            <MediaLibraryView onPreviewArticle={openPreview} />
          )}

          {route.tab === "readers" && (
            <AudienceHubView
              currentUser={currentUser}
              articles={articles}
              activeView={(route.view as ReadersSubView | undefined) ?? "stats"}
              onChangeView={(view) => navigate({ tab: "readers", view })}
              onPreviewArticle={openPreview}
              onPreviewArticleBySlug={openPreviewBySlug}
              onOpenAgenda={() => navigate({ tab: "today", view: "agenda" })}
            />
          )}

          {route.tab === "preferences" && (
            <SettingsHubView
              currentUser={currentUser}
              users={users}
              articles={articles}
              categories={categories}
              experts={experts}
              activeView={(route.view as PreferencesSubView | undefined) ?? "account"}
              activePanel={route.panel}
              onChangeView={(view, panel?: AdvancedPanelId) =>
                navigate({ tab: "preferences", view, panel })
              }
              onUsersChange={(next) => {
                setUsers(next);
                void refreshContacts();
              }}
              onCategoriesChange={setCategories}
              onRefreshCurrentUser={refreshCurrentUser}
              onRefreshExperts={refreshExperts}
              onAccountUpdated={(updated) => {
                setCurrentUser(updated);
                setUsers((prev) =>
                  prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
                );
                void refreshContacts();
              }}
              onLogout={handleLogout}
              onOpenPortalPages={() => navigate({ tab: "portal", view: "pages" })}
              onFeaturesSaved={(next) =>
                setShowArticleTakeaways(next.showArticleTakeaways === true)
              }
            />
          )}

          {/* Clean Role-Tailored 5-Slot Mobile Bottom Dock (ZERO 14-Tile Drawer!) */}
          <nav
            className="rdx-mobile-bottom-nav"
            aria-label="Navigasi utama ponsel"
            style={{ gridTemplateColumns: `repeat(${mobileNav.length}, minmax(0, 1fr))` }}
          >
            {mobileNav.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className="rdx-bnav-item"
                data-active={slot.isActive(route) ? "true" : undefined}
                onClick={() => navigate(slot.target)}
              >
                {renderSlotIcon(slot.icon, 18)}
                <span>{slot.label}</span>
                {typeof slot.badgeCount === "number" && (
                  <span className="rdx-bnav-badge tabular">{slot.badgeCount}</span>
                )}
              </button>
            ))}
          </nav>
        </div>
      )}

      {/* Unified Slide-Over Story Preview Drawer */}
      <StoryPreviewDrawer
        article={previewArticle}
        currentUser={currentUser}
        suppressEscape={cmdOpen}
        authorName={
          previewArticle
            ? (previewArticle.author?.name ?? userNameMap.get(previewArticle.authorId) ?? "Redaksi")
            : "Redaksi"
        }
        busy={previewArticle ? busyArticleId === previewArticle.id : false}
        bodyLoading={
          previewArticle
            ? !previewArticle.bodyLoaded && hydratingArticleId === previewArticle.id
            : false
        }
        onClose={closePreview}
        onEdit={openEditComposer}
        onQuickStatus={(id, status) => void handleQuickStatus(id, status)}
      />

      {/* ⌘K Spotlight Command Palette */}
      <CommandPalette
        open={cmdOpen}
        currentUser={currentUser}
        articles={articles}
        categories={categories}
        counts={navCounts}
        onClose={() => setCmdOpen(false)}
        onNavigate={(target) => navigate(target)}
        onNewArticle={openNewComposer}
        onPreviewArticle={openPreview}
      />
    </div>
  );
}

export function NewsroomStudio(props: NewsroomStudioProps) {
  return (
    <PublishProgressProvider>
      <StudioInner {...props} />
    </PublishProgressProvider>
  );
}
