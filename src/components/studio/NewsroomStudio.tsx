"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  NEWS_CATEGORIES,
  ROLE_LABELS,
  STATUS_LABELS,
  type Article,
  type ArticleStatus,
  type ContactOption,
  type EditorAccount,
  type NewsCategory,
} from "@/lib/news-types";
import { canEditArticle, getPermissions } from "@/lib/permissions";
import { formatShortDateWib, getInitials } from "@/lib/format";
import { BrandWordmark } from "@/components/BrandWordmark";
import {
  IconAlertCircle,
  IconArchive,
  IconArrowUpRight,
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconClose,
  IconFileText,
  IconInbox,
  IconLock,
  IconLogOut,
  IconPen,
  IconPlus,
  IconSearch,
  IconUser,
  IconUsers,
} from "@/components/Icons";
import { ArticleComposer } from "./ArticleComposer";
import { MyAccountView } from "./MyAccountView";
import { PublishProgressProvider } from "./PublishProgressProvider";
import { StudioImage } from "./StudioImage";
import { TeamAccountsView } from "./TeamAccountsView";

type StudioSection =
  | "all"
  | "review"
  | "published"
  | "mine"
  | "archived"
  | "team"
  | "account";

interface NewsroomStudioProps {
  initialUser: EditorAccount;
  initialArticles: Article[];
  initialUsers: EditorAccount[];
  initialContacts: ContactOption[];
  initialEditId?: string;
  initialSection?: StudioSection;
}

function statusTone(status: ArticleStatus): "published" | "review" | "archived" | "draft" {
  switch (status) {
    case "PUBLISHED":
      return "published";
    case "IN_REVIEW":
      return "review";
    case "ARCHIVED":
      return "archived";
    default:
      return "draft";
  }
}

function StudioInner({
  initialUser,
  initialArticles,
  initialUsers,
  initialContacts,
  initialEditId,
  initialSection,
}: NewsroomStudioProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<EditorAccount>(initialUser);
  const [articles, setArticles] = useState<Article[]>(initialArticles);
  const [users, setUsers] = useState<EditorAccount[]>(initialUsers);
  const [contacts, setContacts] = useState<ContactOption[]>(initialContacts);

  const [section, setSection] = useState<StudioSection>(
    initialSection ?? (initialUser.mustChangePassword ? "account" : "all"),
  );
  const [composerOpen, setComposerOpen] = useState(Boolean(initialEditId));
  const [editingId, setEditingId] = useState<string | null>(initialEditId ?? null);
  const [search, setSearch] = useState("");
  const [deskFilter, setDeskFilter] = useState<"ALL" | NewsCategory>("ALL");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [busyArticleId, setBusyArticleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const accountDockRef = useRef<HTMLDivElement>(null);

  const perms = getPermissions(currentUser);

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

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/redaksi/masuk");
      router.refresh();
    }
  }, [router]);

  const counts = useMemo(() => {
    return {
      all: articles.filter((a) => a.status !== "ARCHIVED").length,
      review: articles.filter((a) => a.status === "IN_REVIEW").length,
      published: articles.filter((a) => a.status === "PUBLISHED").length,
      mine: articles.filter((a) => a.authorId === currentUser.id).length,
      archived: articles.filter((a) => a.status === "ARCHIVED").length,
      activeAccounts: users.filter((u) => u.active).length,
    };
  }, [articles, users, currentUser.id]);

  const visibleArticles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return articles
      .filter((art) => {
        if (section === "all" && art.status === "ARCHIVED") return false;
        if (section === "review" && art.status !== "IN_REVIEW") return false;
        if (section === "published" && art.status !== "PUBLISHED") return false;
        if (section === "mine" && art.authorId !== currentUser.id) return false;
        if (section === "archived" && art.status !== "ARCHIVED") return false;
        if (deskFilter !== "ALL" && art.category !== deskFilter) return false;
        if (!needle) return true;
        const authorName =
          art.author?.name.toLowerCase() ??
          users.find((u) => u.id === art.authorId)?.name.toLowerCase() ??
          "";
        return (
          art.title.toLowerCase().includes(needle) ||
          art.category.toLowerCase().includes(needle) ||
          art.location.toLowerCase().includes(needle) ||
          authorName.includes(needle)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }, [articles, section, deskFilter, search, currentUser.id, users]);

  const editingArticle = useMemo<Article | null>(
    () => (editingId ? (articles.find((a) => a.id === editingId) ?? null) : null),
    [articles, editingId],
  );

  const openNewComposer = () => {
    setEditingId(null);
    setComposerOpen(true);
    setFeedback(null);
  };

  const openEditComposer = (id: string) => {
    setEditingId(id);
    setComposerOpen(true);
    setFeedback(null);
  };

  const handleQuickStatus = async (articleId: string, nextStatus: ArticleStatus) => {
    setBusyArticleId(articleId);
    setFeedback(null);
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
        setFeedback({ type: "error", text: data.error ?? "Gagal mengubah status naskah." });
        return;
      }
      setArticles((prev) => prev.map((a) => (a.id === data.article!.id ? data.article! : a)));
      setFeedback({
        type: "ok",
        text:
          nextStatus === "PUBLISHED"
            ? "Berita diterbitkan ke portal publik."
            : nextStatus === "IN_REVIEW"
              ? "Naskah dikirim ke antrean review redaksi."
              : "Status naskah diperbarui.",
      });
    } catch {
      setFeedback({ type: "error", text: "Koneksi gagal saat mengubah status." });
    } finally {
      setBusyArticleId(null);
    }
  };

  const handleArticleSaved = useCallback((saved: Article) => {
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
    setEditingId(saved.id);
  }, []);

  const handleArticleDeleted = useCallback((articleId: string) => {
    setArticles((prev) => prev.filter((a) => a.id !== articleId));
    setComposerOpen(false);
    setEditingId(null);
    setFeedback({ type: "ok", text: "Naskah berhasil dihapus." });
  }, []);

  const sectionTitle: Record<StudioSection, string> = {
    all: "Semua Naskah",
    review: "Antrean Review",
    published: "Terbit",
    mine: "Naskah Saya",
    archived: "Arsip",
    team: "Tim & Akses",
    account: "Akun Saya",
  };

  const isArticleSection =
    section === "all" ||
    section === "review" ||
    section === "published" ||
    section === "mine" ||
    section === "archived";

  const isMobileNaskahTab =
    section === "all" ||
    section === "published" ||
    section === "mine" ||
    section === "archived";

  const navigateSection = (target: StudioSection) => {
    setSection(target);
    setComposerOpen(false);
    setFeedback(null);
  };

  return (
    <div className="rdx-shell">
      {/* Desktop Left Navigation Rail (Shell Layer 1) */}
      <aside className="rdx-sidebar" aria-label="Navigasi ruang redaksi">
        <div className="rdx-sidebar-head">
          <BrandWordmark href="/redaksi" suffix="Redaksi" />
          <Link
            href="/"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
            title="Buka portal publik"
            aria-label="Buka portal publik"
          >
            <IconArrowUpRight size={15} />
          </Link>
        </div>

        <nav className="rdx-nav rdx-scroll" aria-label="Menu redaksi">
          <div className="rdx-nav-group-label">Naskah</div>
          {(
            [
              { id: "all", label: "Semua Naskah", count: counts.all, icon: <IconFileText size={16} /> },
              { id: "review", label: "Antrean Review", count: counts.review, icon: <IconInbox size={16} /> },
              { id: "published", label: "Terbit", count: counts.published, icon: <IconCheck size={16} /> },
              { id: "mine", label: "Naskah Saya", count: counts.mine, icon: <IconPen size={16} /> },
              { id: "archived", label: "Arsip", count: counts.archived, icon: <IconArchive size={16} /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className="rdx-nav-item"
              data-active={!composerOpen && section === item.id ? "true" : undefined}
              onClick={() => navigateSection(item.id)}
            >
              <span className="rdx-nav-left">
                {item.icon}
                <span>{item.label}</span>
              </span>
              <span className="rdx-nav-count tabular">{item.count}</span>
            </button>
          ))}

          <div className="rdx-divider" style={{ margin: "10px 6px" }} />
          <div className="rdx-nav-group-label">Redaksi</div>

          <button
            type="button"
            className="rdx-nav-item"
            data-active={!composerOpen && section === "team" ? "true" : undefined}
            onClick={() => navigateSection("team")}
          >
            <span className="rdx-nav-left">
              <IconUsers size={16} />
              <span>Tim &amp; Akses</span>
            </span>
            <span className="rdx-nav-count tabular">{counts.activeAccounts}</span>
          </button>

          <button
            type="button"
            className="rdx-nav-item"
            data-active={!composerOpen && section === "account" ? "true" : undefined}
            onClick={() => navigateSection("account")}
          >
            <span className="rdx-nav-left">
              <IconUser size={16} />
              <span>Akun Saya</span>
            </span>
            {currentUser.mustChangePassword && (
              <span
                className="rdx-dot"
                style={{ background: "var(--st-warning)" }}
                title="Wajib ganti kata sandi"
              />
            )}
          </button>
        </nav>

        <div className="rdx-account-dock" ref={accountDockRef}>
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
                    navigateSection("account");
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <IconUser size={15} />
                    <span>Profil &amp; Sandi</span>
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
          key={editingId ?? "new-article"}
          article={editingArticle}
          currentUser={currentUser}
          authors={users}
          contacts={contacts}
          onBack={() => {
            setComposerOpen(false);
            setEditingId(null);
          }}
          onSaved={handleArticleSaved}
          onDeleted={handleArticleDeleted}
        />
      ) : (
        <div className="rdx-main">
          {/* Top App Bar (Shell Layer 1) */}
          <header className="rdx-topbar">
            <div className="rdx-topbar-left">
              <span className="rdx-mobile-only">
                <BrandWordmark href="/redaksi" compact />
              </span>
              <span className="rdx-topbar-sep rdx-mobile-only" aria-hidden="true" />
              <h1 className="rdx-view-title">{sectionTitle[section]}</h1>
              {isArticleSection && (
                <span className="rdx-view-count tabular">{visibleArticles.length}</span>
              )}
            </div>

            <div className="rdx-topbar-right">
              <Link
                href="/"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm rdx-desktop-only"
              >
                <span>Portal</span>
                <IconArrowUpRight size={14} />
              </Link>

              <Link
                href="/"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-mobile-only"
                title="Buka portal publik"
                aria-label="Buka portal publik"
              >
                <IconArrowUpRight size={16} />
              </Link>

              {isArticleSection && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary rdx-desktop-only"
                  onClick={openNewComposer}
                >
                  <IconPlus size={15} />
                  <span>Tulis Berita</span>
                </button>
              )}
            </div>
          </header>

          {section === "team" ? (
            <TeamAccountsView
              currentUser={currentUser}
              users={users}
              onUsersChange={(next) => {
                setUsers(next);
                void refreshContacts();
              }}
              onRefreshCurrentUser={refreshCurrentUser}
            />
          ) : section === "account" ? (
            <MyAccountView
              account={currentUser}
              onAccountUpdated={(updated) => {
                setCurrentUser(updated);
                setUsers((prev) =>
                  prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
                );
                void refreshContacts();
              }}
              onLogout={handleLogout}
            />
          ) : (
            <div className="rdx-hub-pane rdx-scroll">
              {/* Mobile Horizontal Status Strip (when browsing Naskah hub) */}
              {isMobileNaskahTab && (
                <div className="rdx-mobile-status-strip" role="tablist" aria-label="Filter naskah">
                  {(
                    [
                      { id: "all", label: "Semua", count: counts.all },
                      { id: "published", label: "Terbit", count: counts.published },
                      { id: "mine", label: "Naskah Saya", count: counts.mine },
                      { id: "archived", label: "Arsip", count: counts.archived },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={section === tab.id}
                      className="rdx-mobile-pill-tab"
                      data-active={section === tab.id ? "true" : undefined}
                      onClick={() => navigateSection(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular" style={{ opacity: 0.72 }}>
                        {tab.count}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Filter Bar (Panel Layer 2) */}
              <div className="rdx-filter-bar">
                <div className="rdx-filter-controls">
                  <div className="rdx-search rdx-filter-search">
                    <span className="rdx-search-icon">
                      <IconSearch size={15} />
                    </span>
                    <input
                      type="search"
                      className="rdx-input"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari judul, rubrik, kota, atau penulis..."
                      aria-label="Cari naskah"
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

                  <select
                    className="rdx-select rdx-filter-select"
                    aria-label="Filter rubrik"
                    value={deskFilter}
                    onChange={(e) =>
                      setDeskFilter(e.target.value as "ALL" | NewsCategory)
                    }
                  >
                    <option value="ALL">Semua Rubrik</option>
                    {NEWS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Scrollable Hub Workspace */}
              <div className="rdx-hub-scroll rdx-scroll">
                {currentUser.mustChangePassword && (
                  <div className="rdx-banner" data-tone="warning" role="alert">
                    <IconAlertCircle size={15} />
                    <span style={{ flex: 1 }}>
                      Kata sandi sementara masih aktif. Segera ganti di menu Akun Saya.
                    </span>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-raised rdx-btn-sm"
                      onClick={() => navigateSection("account")}
                    >
                      Ganti Sandi
                    </button>
                  </div>
                )}

                {feedback && (
                  <div
                    className="rdx-banner"
                    data-tone={feedback.type === "error" ? "danger" : "success"}
                    role={feedback.type === "error" ? "alert" : "status"}
                  >
                    {feedback.type === "error" ? (
                      <IconAlertCircle size={15} />
                    ) : (
                      <IconCheckCircle size={15} />
                    )}
                    <span style={{ flex: 1 }}>{feedback.text}</span>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                      onClick={() => setFeedback(null)}
                      aria-label="Tutup"
                    >
                      <IconClose size={13} />
                    </button>
                  </div>
                )}

                {visibleArticles.length === 0 ? (
                  <div className="rdx-empty-box">
                    <p>Belum ada naskah di bagian ini.</p>
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-primary"
                      onClick={openNewComposer}
                    >
                      <IconPlus size={15} />
                      <span>Tulis Berita</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Desktop Crisp Paper Table Sheet */}
                    <div className="rdx-sheet-table">
                      <table className="rdx-table">
                        <thead>
                          <tr>
                            <th>Naskah</th>
                            <th>Status</th>
                            <th>Diperbarui</th>
                            <th style={{ textAlign: "right" }}>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleArticles.map((art) => {
                            const authorName =
                              art.author?.name ??
                              users.find((u) => u.id === art.authorId)?.name ??
                              "Redaksi";
                            const editable = canEditArticle(currentUser, art);
                            const isBusy = busyArticleId === art.id;
                            return (
                              <tr key={art.id}>
                                <td style={{ maxWidth: 540 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                    <div className="rdx-row-thumb">
                                      <StudioImage
                                        src={art.coverImage}
                                        alt={art.title}
                                        compact
                                      />
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                      <button
                                        type="button"
                                        className="rdx-row-title"
                                        onClick={() => openEditComposer(art.id)}
                                      >
                                        {art.title}
                                      </button>
                                      <div className="rdx-row-meta">
                                        <span>{art.category}</span>
                                        <span aria-hidden="true">·</span>
                                        <span>{authorName}</span>
                                        <span aria-hidden="true">·</span>
                                        <span className="tabular">{art.blocks.length || 1} balok</span>
                                        {art.isLead && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="rdx-row-flag">Headline</span>
                                          </>
                                        )}
                                        {art.isBreaking && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="rdx-row-flag">Kilas</span>
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td>
                                  <span
                                    className="rdx-status"
                                    data-tone={statusTone(art.status)}
                                  >
                                    <span className="rdx-dot" aria-hidden="true" />
                                    <span>{STATUS_LABELS[art.status]}</span>
                                  </span>
                                </td>

                                <td
                                  className="tabular"
                                  style={{
                                    whiteSpace: "nowrap",
                                    color: "var(--st-text-muted)",
                                    fontSize: 12,
                                  }}
                                >
                                  {formatShortDateWib(art.updatedAt)}
                                </td>

                                <td>
                                  <div className="rdx-row-actions">
                                    {perms.canPublish && art.status === "IN_REVIEW" && (
                                      <button
                                        type="button"
                                        className="rdx-btn rdx-btn-raised rdx-btn-sm"
                                        disabled={isBusy}
                                        onClick={() => void handleQuickStatus(art.id, "PUBLISHED")}
                                      >
                                        Terbitkan
                                      </button>
                                    )}

                                    {!perms.canPublish &&
                                      art.status === "DRAFT" &&
                                      art.authorId === currentUser.id && (
                                        <button
                                          type="button"
                                          className="rdx-btn rdx-btn-raised rdx-btn-sm"
                                          disabled={isBusy}
                                          onClick={() => void handleQuickStatus(art.id, "IN_REVIEW")}
                                        >
                                          Kirim Review
                                        </button>
                                      )}

                                    <button
                                      type="button"
                                      className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                                      onClick={() => openEditComposer(art.id)}
                                    >
                                      {editable ? (
                                        <span>Sunting</span>
                                      ) : (
                                        <>
                                          <IconLock size={13} />
                                          <span>Lihat</span>
                                        </>
                                      )}
                                    </button>

                                    {art.status === "PUBLISHED" && (
                                      <Link
                                        href={`/berita/${art.slug}`}
                                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                                        title="Buka di portal"
                                        aria-label={`Buka ${art.title} di portal`}
                                      >
                                        <IconArrowUpRight size={15} />
                                      </Link>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Dedicated Mobile Touch-First Cards */}
                    <div className="rdx-mobile-cards">
                      {visibleArticles.map((art) => {
                        const authorName =
                          art.author?.name ??
                          users.find((u) => u.id === art.authorId)?.name ??
                          "Redaksi";
                        const editable = canEditArticle(currentUser, art);
                        const isBusy = busyArticleId === art.id;
                        return (
                          <article key={art.id} className="rdx-mobile-card">
                            <div
                              className="rdx-mobile-article-top"
                              onClick={() => openEditComposer(art.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  openEditComposer(art.id);
                                }
                              }}
                            >
                              <div className="rdx-mobile-thumb">
                                <StudioImage
                                  src={art.coverImage}
                                  alt={art.title}
                                  compact
                                />
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span className="rdx-manuscript-desk" style={{ fontSize: 11 }}>
                                    {art.category}
                                  </span>
                                  <span
                                    className="rdx-status"
                                    data-tone={statusTone(art.status)}
                                  >
                                    <span className="rdx-dot" />
                                    <span>{STATUS_LABELS[art.status]}</span>
                                  </span>
                                </div>
                                <h3 className="rdx-mobile-card-title">{art.title}</h3>
                                <div className="rdx-row-meta" style={{ marginTop: 4 }}>
                                  <span>{authorName}</span>
                                  <span>·</span>
                                  <span className="tabular">{formatShortDateWib(art.updatedAt)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="rdx-mobile-card-foot">
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                <button
                                  type="button"
                                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                                  onClick={() => openEditComposer(art.id)}
                                >
                                  {editable ? "Sunting" : "Lihat"}
                                </button>
                                {perms.canPublish && art.status === "IN_REVIEW" && (
                                  <button
                                    type="button"
                                    className="rdx-btn rdx-btn-primary rdx-btn-sm"
                                    disabled={isBusy}
                                    onClick={() => void handleQuickStatus(art.id, "PUBLISHED")}
                                  >
                                    Terbitkan
                                  </button>
                                )}
                                {!perms.canPublish &&
                                  art.status === "DRAFT" &&
                                  art.authorId === currentUser.id && (
                                    <button
                                      type="button"
                                      className="rdx-btn rdx-btn-raised rdx-btn-sm"
                                      disabled={isBusy}
                                      onClick={() => void handleQuickStatus(art.id, "IN_REVIEW")}
                                    >
                                      Kirim Review
                                    </button>
                                  )}
                              </div>

                              {art.status === "PUBLISHED" && (
                                <Link
                                  href={`/berita/${art.slug}`}
                                  className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                                >
                                  <span>Portal</span>
                                  <IconArrowUpRight size={14} />
                                </Link>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Dedicated Mobile Thumb-Zone Bottom Navigation Bar */}
          <nav className="rdx-mobile-bottom-nav" aria-label="Navigasi utama ponsel">
            <button
              type="button"
              className="rdx-bnav-item"
              data-active={isMobileNaskahTab ? "true" : undefined}
              onClick={() => navigateSection("all")}
            >
              <IconFileText size={18} />
              <span>Naskah</span>
            </button>

            <button
              type="button"
              className="rdx-bnav-item"
              data-active={section === "review" ? "true" : undefined}
              onClick={() => navigateSection("review")}
            >
              <IconInbox size={18} />
              <span>Review</span>
              {counts.review > 0 && (
                <span className="rdx-bnav-badge tabular">{counts.review}</span>
              )}
            </button>

            <button
              type="button"
              className="rdx-bnav-create"
              onClick={openNewComposer}
              aria-label="Tulis berita baru"
            >
              <IconPlus size={16} />
              <span>Tulis</span>
            </button>

            <button
              type="button"
              className="rdx-bnav-item"
              data-active={section === "team" ? "true" : undefined}
              onClick={() => navigateSection("team")}
            >
              <IconUsers size={18} />
              <span>Tim</span>
            </button>

            <button
              type="button"
              className="rdx-bnav-item"
              data-active={section === "account" ? "true" : undefined}
              onClick={() => navigateSection("account")}
            >
              <IconUser size={18} />
              <span>Akun</span>
              {currentUser.mustChangePassword && (
                <span
                  className="rdx-dot"
                  style={{
                    position: "absolute",
                    top: 6,
                    right: "calc(50% - 14px)",
                    background: "var(--st-warning)",
                  }}
                />
              )}
            </button>
          </nav>
        </div>
      )}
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
