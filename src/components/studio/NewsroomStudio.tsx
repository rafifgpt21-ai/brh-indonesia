"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useNewsroom } from "@/lib/news-store";
import {
  NEWS_CATEGORIES,
  ROLE_LABELS,
  STATUS_LABELS,
  type Article,
  type ArticleStatus,
  type NewsCategory,
} from "@/lib/news-types";
import { canEditArticle, getPermissions } from "@/lib/permissions";
import { formatShortDateWib, getInitials } from "@/lib/format";
import { BrandWordmark } from "@/components/BrandWordmark";
import { ArticleComposer } from "./ArticleComposer";
import { TeamAccountsView } from "./TeamAccountsView";
import {
  IconAlertCircle,
  IconArchive,
  IconArrowUpRight,
  IconCheck,
  IconChevronDown,
  IconClose,
  IconFileText,
  IconInbox,
  IconLock,
  IconMenu,
  IconPen,
  IconPlus,
  IconRotateCcw,
  IconSearch,
  IconUsers,
} from "@/components/Icons";

type StudioSection = "all" | "review" | "published" | "mine" | "archived" | "team";

interface NewsroomStudioProps {
  initialEditId?: string;
}

function statusClassName(status: ArticleStatus): string {
  switch (status) {
    case "PUBLISHED":
      return "status-published";
    case "IN_REVIEW":
      return "status-review";
    case "ARCHIVED":
      return "status-archived";
    default:
      return "status-draft";
  }
}

export function NewsroomStudio({ initialEditId }: NewsroomStudioProps) {
  const {
    articles,
    accounts,
    activeAccount,
    switchAccount,
    transitionStatus,
    getAccountById,
    resetPrototypeData,
  } = useNewsroom();

  const [section, setSection] = useState<StudioSection>("all");
  const [composerOpen, setComposerOpen] = useState(Boolean(initialEditId));
  const [editingId, setEditingId] = useState<string | null>(initialEditId ?? null);
  const [search, setSearch] = useState("");
  const [deskFilter, setDeskFilter] = useState<"ALL" | NewsCategory>("ALL");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const accountDockRef = useRef<HTMLDivElement>(null);

  const perms = getPermissions(activeAccount);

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

  const counts = useMemo(() => {
    return {
      all: articles.filter((a) => a.status !== "ARCHIVED").length,
      review: articles.filter((a) => a.status === "IN_REVIEW").length,
      published: articles.filter((a) => a.status === "PUBLISHED").length,
      mine: articles.filter((a) => a.authorId === activeAccount.id).length,
      archived: articles.filter((a) => a.status === "ARCHIVED").length,
      activeAccounts: accounts.filter((a) => a.active).length,
    };
  }, [articles, accounts, activeAccount.id]);

  const visibleArticles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return articles
      .filter((art) => {
        if (section === "all" && art.status === "ARCHIVED") return false;
        if (section === "review" && art.status !== "IN_REVIEW") return false;
        if (section === "published" && art.status !== "PUBLISHED") return false;
        if (section === "mine" && art.authorId !== activeAccount.id) return false;
        if (section === "archived" && art.status !== "ARCHIVED") return false;
        if (deskFilter !== "ALL" && art.category !== deskFilter) return false;
        if (!needle) return true;
        const authorName = getAccountById(art.authorId)?.name.toLowerCase() ?? "";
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
  }, [articles, section, deskFilter, search, activeAccount.id, getAccountById]);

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

  const handleQuickStatus = (articleId: string, nextStatus: ArticleStatus) => {
    const res = transitionStatus(articleId, nextStatus);
    if (!res.ok) {
      setFeedback({ type: "error", text: res.error ?? "Aksi ditolak." });
      return;
    }
    setFeedback({
      type: "ok",
      text:
        nextStatus === "PUBLISHED"
          ? "Berita diterbitkan ke portal publik."
          : nextStatus === "IN_REVIEW"
            ? "Naskah dikirim ke antrean review."
            : "Status naskah diperbarui.",
    });
  };

  const sectionTitle: Record<StudioSection, string> = {
    all: "Semua Naskah",
    review: "Antrean Review",
    published: "Berita Terbit",
    mine: "Naskah Saya",
    archived: "Arsip",
    team: "Tim Editor",
  };

  const sidebarContent = (
    <>
      <div className="studio-sidebar-head">
        <BrandWordmark href="/redaksi" suffix="Redaksi" />
        <Link
          href="/"
          className="btn-ghost btn-icon btn-compact"
          title="Buka portal publik"
          aria-label="Buka portal publik"
        >
          <IconArrowUpRight size={15} />
        </Link>
      </div>

      <nav className="studio-nav" aria-label="Navigasi ruang redaksi">
        {(
          [
            { id: "all", label: "Semua Naskah", count: counts.all, icon: <IconFileText size={15} /> },
            { id: "review", label: "Review", count: counts.review, icon: <IconInbox size={15} /> },
            { id: "published", label: "Terbit", count: counts.published, icon: <IconCheck size={15} /> },
            { id: "mine", label: "Naskah Saya", count: counts.mine, icon: <IconPen size={15} /> },
            { id: "archived", label: "Arsip", count: counts.archived, icon: <IconArchive size={15} /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            className="studio-nav-item"
            data-active={!composerOpen && section === item.id ? "true" : undefined}
            onClick={() => {
              setSection(item.id);
              setComposerOpen(false);
              setMobileNavOpen(false);
              setFeedback(null);
            }}
          >
            <span className="studio-nav-left">
              {item.icon}
              <span>{item.label}</span>
            </span>
            <span className="studio-nav-count tabular">{item.count}</span>
          </button>
        ))}

        <div style={{ height: 1, background: "var(--seam)", margin: "10px 6px" }} />

        <button
          type="button"
          className="studio-nav-item"
          data-active={!composerOpen && section === "team" ? "true" : undefined}
          onClick={() => {
            setSection("team");
            setComposerOpen(false);
            setMobileNavOpen(false);
            setFeedback(null);
          }}
        >
          <span className="studio-nav-left">
            <IconUsers size={15} />
            <span>Tim Editor</span>
          </span>
          <span className="studio-nav-count tabular">{counts.activeAccounts}</span>
        </button>
      </nav>

      <div className="studio-account-dock" ref={accountDockRef}>
        <div className="popover-anchor" style={{ width: "100%" }}>
          <button
            type="button"
            className="account-trigger"
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
          >
            <span className="avatar-badge" aria-hidden="true">
              {getInitials(activeAccount.name)}
            </span>
            <span className="account-info">
              <span className="account-name" style={{ display: "block" }}>
                {activeAccount.name}
              </span>
              <span className="account-role" style={{ display: "block" }}>
                {ROLE_LABELS[activeAccount.role]}
              </span>
            </span>
            <IconChevronDown size={15} />
          </button>

          {accountMenuOpen && (
            <div
              className="popover-menu popover-menu-left popover-menu-up"
              role="menu"
              aria-label="Ganti akun editor"
              style={{ width: "100%", minWidth: 212 }}
            >
              <div className="popover-section-label">Ganti Akun Editor</div>
              {accounts
                .filter((acc) => acc.active)
                .map((acc) => {
                  const selected = acc.id === activeAccount.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      className="popover-item"
                      data-selected={selected ? "true" : undefined}
                      onClick={() => {
                        switchAccount(acc.id);
                        setAccountMenuOpen(false);
                        setFeedback(null);
                      }}
                    >
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13 }}>{acc.name}</span>
                        <span
                          style={{
                            display: "block",
                            fontSize: 11,
                            color: "var(--text-muted)",
                          }}
                        >
                          {ROLE_LABELS[acc.role]}
                        </span>
                      </span>
                      {selected && <IconCheck size={14} />}
                    </button>
                  );
                })}

              <div style={{ height: 1, background: "var(--seam)", margin: "4px 4px" }} />
              <button
                type="button"
                role="menuitem"
                className="popover-item"
                style={{ color: "var(--text-muted)", fontSize: 12 }}
                onClick={() => {
                  resetPrototypeData();
                  setAccountMenuOpen(false);
                  setComposerOpen(false);
                  setEditingId(null);
                  setFeedback({ type: "ok", text: "Data prototipe dikembalikan ke bawaan." });
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <IconRotateCcw size={13} />
                  Reset data prototipe
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar" aria-label="Menu samping ruang redaksi">
        {sidebarContent}
      </aside>

      {composerOpen ? (
        <ArticleComposer
          key={editingId ?? "new-article"}
          article={editingArticle}
          onBack={() => {
            setComposerOpen(false);
            setEditingId(null);
          }}
          onSaved={(saved) => {
            setEditingId(saved.id);
          }}
          onDeleted={() => {
            setComposerOpen(false);
            setEditingId(null);
            setFeedback({ type: "ok", text: "Naskah dihapus." });
          }}
        />
      ) : (
        <div className="studio-main">
          <header className="studio-topbar">
            <div className="studio-topbar-left">
              <button
                type="button"
                className="btn-ghost btn-icon mobile-only"
                aria-label="Buka navigasi redaksi"
                onClick={() => setMobileNavOpen(true)}
              >
                <IconMenu size={16} />
              </button>
              <h1 className="studio-view-title">{sectionTitle[section]}</h1>
            </div>

            <div className="studio-topbar-right">
              <Link href="/" className="btn-ghost btn-compact desktop-only">
                <span>Portal</span>
                <IconArrowUpRight size={14} />
              </Link>
              {section !== "team" && (
                <button type="button" className="btn-primary" onClick={openNewComposer}>
                  <IconPlus size={15} />
                  <span>Tulis Berita</span>
                </button>
              )}
            </div>
          </header>

          {section === "team" ? (
            <TeamAccountsView />
          ) : (
            <>
              <div className="studio-filter-row">
                <div className="studio-filter-controls">
                  <div className="search-well" style={{ flex: 1, minWidth: 180 }}>
                    <span className="search-well-icon">
                      <IconSearch size={15} />
                    </span>
                    <input
                      type="search"
                      className="well-input"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari judul atau penulis..."
                      aria-label="Cari naskah"
                    />
                    {search && (
                      <button
                        type="button"
                        className="btn-ghost btn-icon search-well-clear"
                        onClick={() => setSearch("")}
                        aria-label="Hapus pencarian"
                      >
                        <IconClose size={14} />
                      </button>
                    )}
                  </div>

                  <select
                    className="well-select"
                    style={{ width: 156 }}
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

                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {activeAccount.name} · {ROLE_LABELS[activeAccount.role]}
                </span>
              </div>

              {feedback && (
                <div style={{ padding: "12px 24px 0" }}>
                  <div
                    className={`inline-banner ${feedback.type === "error" ? "inline-banner-danger" : ""}`}
                    role={feedback.type === "error" ? "alert" : "status"}
                  >
                    {feedback.type === "error" && <IconAlertCircle size={15} />}
                    <span>{feedback.text}</span>
                  </div>
                </div>
              )}

              <div className="table-wrap">
                {visibleArticles.length === 0 ? (
                  <div style={{ padding: "56px 24px", textAlign: "center" }}>
                    <p style={{ margin: "0 0 14px", color: "var(--text-muted)" }}>
                      Belum ada naskah di bagian ini.
                    </p>
                    <button
                      type="button"
                      className="btn-raised"
                      onClick={openNewComposer}
                    >
                      Tulis berita baru
                    </button>
                  </div>
                ) : (
                  <table className="data-table">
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
                        const author = getAccountById(art.authorId);
                        const editable = canEditArticle(activeAccount, art);
                        return (
                          <tr key={art.id}>
                            <td style={{ maxWidth: 520 }}>
                              <button
                                type="button"
                                className="row-title-btn"
                                onClick={() => openEditComposer(art.id)}
                              >
                                {art.title}
                              </button>
                              <div className="row-sub">
                                <span>{art.category}</span>
                                <span aria-hidden="true">·</span>
                                <span>{author?.name ?? "Redaksi"}</span>
                                {art.isLead && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <strong style={{ color: "var(--accent-text)" }}>
                                      Headline
                                    </strong>
                                  </>
                                )}
                                {art.isBreaking && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <strong style={{ color: "var(--accent-text)" }}>
                                      Kilas
                                    </strong>
                                  </>
                                )}
                              </div>
                            </td>

                            <td>
                              <span
                                className={`status-inline ${statusClassName(art.status)}`}
                              >
                                <span className="status-dot" aria-hidden="true" />
                                <span>{STATUS_LABELS[art.status]}</span>
                              </span>
                            </td>

                            <td
                              className="tabular"
                              style={{
                                whiteSpace: "nowrap",
                                color: "var(--text-muted)",
                                fontSize: 12,
                              }}
                            >
                              {formatShortDateWib(art.updatedAt)}
                            </td>

                            <td>
                              <div className="row-actions">
                                {perms.canPublish && art.status === "IN_REVIEW" && (
                                  <button
                                    type="button"
                                    className="btn-raised btn-compact"
                                    onClick={() => handleQuickStatus(art.id, "PUBLISHED")}
                                  >
                                    Terbitkan
                                  </button>
                                )}

                                {!perms.canPublish &&
                                  art.status === "DRAFT" &&
                                  art.authorId === activeAccount.id && (
                                    <button
                                      type="button"
                                      className="btn-raised btn-compact"
                                      onClick={() => handleQuickStatus(art.id, "IN_REVIEW")}
                                    >
                                      Kirim Review
                                    </button>
                                  )}

                                <button
                                  type="button"
                                  className="btn-ghost btn-compact"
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
                                    className="btn-ghost btn-icon btn-compact"
                                    title="Buka di portal"
                                    aria-label={`Buka ${art.title} di portal`}
                                  >
                                    <IconArrowUpRight size={14} />
                                  </Link>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {mobileNavOpen && (
        <div className="drawer-backdrop" onClick={() => setMobileNavOpen(false)}>
          <aside
            className="drawer-sheet"
            aria-label="Navigasi ruang redaksi"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </div>
  );
}
