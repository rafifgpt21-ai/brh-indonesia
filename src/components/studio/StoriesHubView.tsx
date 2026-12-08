"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type {
  Article,
  ArticleStatus,
  CategoryItem,
  EditorAccount,
  ExpertColumnistItem,
  NewsCategory,
} from "@/lib/news-types";
import { getClearedExperts, getPermissions } from "@/lib/permissions";
import {
  IconArchive,
  IconClose,
  IconPlus,
  IconRadio,
  IconSearch,
  IconShield,
  IconTrash,
  IconUser,
} from "@/components/Icons";
import { SegmentedControl, StoryRow, type SegmentedOption } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import type { StoriesStatusFilter } from "./studioNavigation";
import { TactileSelect } from "@/components/TactileSelect";

const LiveBlogStudioView = dynamic(
  () => import("./LiveBlogStudioView").then((m) => m.LiveBlogStudioView),
  {
    loading: () => (
      <div className="rdx-os-pane rdx-scroll">
        <StudioListSkeleton rows={4} />
      </div>
    ),
  },
);

interface StoriesHubViewProps {
  currentUser: EditorAccount;
  articles: Article[];
  users: EditorAccount[];
  categories: CategoryItem[];
  experts: ExpertColumnistItem[];
  activeView: "list" | "experts" | "live";
  statusFilter: StoriesStatusFilter;
  scope: "all" | "mine";
  busyArticleId: string | null;
  onChangeView: (view: "list" | "experts" | "live") => void;
  onChangeFilter: (status: StoriesStatusFilter, scope: "all" | "mine") => void;
  onNewArticle: () => void;
  onNewExpertArticle: (expertId?: string) => void;
  onManageExperts?: () => void;
  onPreviewArticle: (id: string) => void;
  onEditArticle: (id: string) => void;
  onQuickStatus: (id: string, next: ArticleStatus) => void;
  onRestoreFromTrash: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onArticleCreated: (article: Article) => void;
}

export function StoriesHubView({
  currentUser,
  articles,
  users,
  categories,
  experts,
  activeView,
  statusFilter,
  scope,
  busyArticleId,
  onChangeView,
  onChangeFilter,
  onNewArticle,
  onNewExpertArticle,
  onManageExperts,
  onPreviewArticle,
  onEditArticle,
  onQuickStatus,
  onRestoreFromTrash,
  onPermanentDelete,
  onArticleCreated,
}: StoriesHubViewProps) {
  const [search, setSearch] = useState("");
  const [deskFilter, setDeskFilter] = useState<"ALL" | NewsCategory>("ALL");
  const [expertFilter, setExpertFilter] = useState<string>("ALL");

  const perms = getPermissions(currentUser);
  const clearedExperts = useMemo(
    () => getClearedExperts(currentUser, experts, true),
    [currentUser, experts],
  );

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) map.set(u.id, u.name);
    return map;
  }, [users]);

  const activeCategoryNames = useMemo(
    () => categories.filter((c) => c.active).map((c) => c.name),
    [categories],
  );

  const counts = useMemo(() => {
    const nonTrash = articles.filter((a) => !a.deletedAt);
    return {
      all: nonTrash.filter((a) => a.status !== "ARCHIVED").length,
      review: nonTrash.filter((a) => a.status === "IN_REVIEW").length,
      scheduled: nonTrash.filter((a) => a.status === "SCHEDULED").length,
      published: nonTrash.filter((a) => a.status === "PUBLISHED").length,
      mine: nonTrash.filter((a) => a.authorId === currentUser.id).length,
      archived: nonTrash.filter((a) => a.status === "ARCHIVED").length,
      trash: articles.filter((a) => Boolean(a.deletedAt)).length,
      live: nonTrash.filter((a) => a.isLiveBlog && a.liveBlogStatus === "LIVE").length,
      experts: nonTrash.filter((a) => Boolean(a.expertId) && a.status !== "ARCHIVED").length,
    };
  }, [articles, currentUser.id]);

  const showExpertsTab =
    clearedExperts.length > 0 || perms.canManageExperts || counts.experts > 0;

  const modeOptions = useMemo<Array<SegmentedOption<"list" | "experts" | "live">>>(() => {
    const opts: Array<SegmentedOption<"list" | "experts" | "live">> = [
      { id: "list", label: "Naskah", count: counts.all },
    ];
    if (showExpertsTab) {
      opts.push({
        id: "experts",
        label: "Kolom Pakar",
        icon: <IconUser size={13} />,
        count: counts.experts || undefined,
      });
    }
    opts.push({
      id: "live",
      label: "Liputan Langsung",
      icon: <IconRadio size={13} />,
      count: counts.live || undefined,
    });
    return opts;
  }, [counts.all, counts.experts, counts.live, showExpertsTab]);

  const visibleExpertArticles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return articles
      .filter((art) => {
        if (art.deletedAt || !art.expertId) return false;
        if (expertFilter !== "ALL" && art.expertId !== expertFilter) return false;
        if (!needle) return true;
        const expName = (art.expert?.name ?? "").toLowerCase();
        const authorName = (art.author?.name ?? userNameMap.get(art.authorId) ?? "").toLowerCase();
        return (
          art.title.toLowerCase().includes(needle) ||
          expName.includes(needle) ||
          art.category.toLowerCase().includes(needle) ||
          authorName.includes(needle)
        );
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [articles, expertFilter, search, userNameMap]);

  const visibleArticles = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return articles
      .filter((art) => {
        if (statusFilter === "trash") {
          if (!art.deletedAt) return false;
        } else {
          if (art.deletedAt) return false;
          if (scope === "mine") {
            // Preserve legacy "Naskah Saya" semantics: includes own archived, excludes trash
            if (art.authorId !== currentUser.id) return false;
            if (statusFilter === "review" && art.status !== "IN_REVIEW") return false;
            if (statusFilter === "scheduled" && art.status !== "SCHEDULED") return false;
            if (statusFilter === "published" && art.status !== "PUBLISHED") return false;
            if (statusFilter === "archived" && art.status !== "ARCHIVED") return false;
          } else {
            if (statusFilter === "all" && art.status === "ARCHIVED") return false;
            if (statusFilter === "review" && art.status !== "IN_REVIEW") return false;
            if (statusFilter === "scheduled" && art.status !== "SCHEDULED") return false;
            if (statusFilter === "published" && art.status !== "PUBLISHED") return false;
            if (statusFilter === "archived" && art.status !== "ARCHIVED") return false;
          }
        }
        if (deskFilter !== "ALL" && art.category !== deskFilter) return false;
        if (!needle) return true;
        const authorName = (art.author?.name ?? userNameMap.get(art.authorId) ?? "").toLowerCase();
        const expertName = (art.expert?.name ?? "").toLowerCase();
        return (
          art.title.toLowerCase().includes(needle) ||
          art.category.toLowerCase().includes(needle) ||
          art.location.toLowerCase().includes(needle) ||
          expertName.includes(needle) ||
          authorName.includes(needle)
        );
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [articles, statusFilter, scope, deskFilter, search, currentUser.id, userNameMap]);

  const activePillKey =
    scope === "mine"
      ? "mine"
      : statusFilter === "review" ||
          statusFilter === "scheduled" ||
          statusFilter === "published"
        ? statusFilter
        : "all";

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {/* Top Mode & Action Bar */}
      <div
        className="rdx-filter-bar"
        style={{ justifyContent: "space-between", paddingBlock: 10, gap: 10 }}
      >
        <SegmentedControl
          ariaLabel="Mode ruang naskah"
          value={activeView}
          onChange={onChangeView}
          options={modeOptions}
        />

        {activeView === "list" && (
          <button type="button" className="rdx-btn rdx-btn-primary" onClick={onNewArticle}>
            <IconPlus size={15} />
            <span>Tulis Berita</span>
          </button>
        )}

        {activeView === "experts" && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {onManageExperts && (
              <button
                type="button"
                className="rdx-btn rdx-btn-raised"
                onClick={onManageExperts}
              >
                <IconShield size={14} />
                <span>Kelola Pakar</span>
              </button>
            )}
            {clearedExperts.length > 0 && (
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                onClick={() =>
                  onNewExpertArticle(
                    expertFilter !== "ALL" &&
                      clearedExperts.some((e) => e.id === expertFilter)
                      ? expertFilter
                      : clearedExperts[0]?.id,
                  )
                }
              >
                <IconPlus size={15} />
                <span>Tulis Kolom Pakar</span>
              </button>
            )}
          </div>
        )}
      </div>

      {activeView === "live" ? (
        <LiveBlogStudioView
          currentUser={currentUser}
          articles={articles}
          categories={categories}
          onArticleCreated={onArticleCreated}
        />
      ) : activeView === "experts" ? (
        <div className="rdx-os-pane rdx-scroll" style={{ gap: 12 }}>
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
                placeholder="Cari judul kolom atau nama pakar..."
                aria-label="Cari kolom pakar"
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
              className="rdx-filter-select"
              ariaLabel="Filter pakar"
              searchPlaceholder="Cari nama pakar..."
              value={expertFilter}
              onChange={(val) => setExpertFilter(val)}
              options={[
                { value: "ALL", label: `Semua Pakar (${experts.length})` },
                ...experts.map((exp) => ({
                  value: exp.id,
                  label: `${exp.name}${!exp.active ? " (Nonaktif)" : ""}`,
                })),
              ]}
            />
          </div>

          {clearedExperts.length === 0 && (
            <div className="rdx-banner">
              <IconShield size={15} />
              <span>
                {experts.length === 0
                  ? "Belum ada profil pakar. Tambahkan pakar terlebih dahulu di Portal → Pakar."
                  : "Akun Anda belum memiliki clearance untuk menulis artikel atas nama pakar."}
              </span>
            </div>
          )}

          {visibleExpertArticles.length === 0 ? (
            <div className="rdx-empty-box">
              <p>
                {experts.length === 0
                  ? "Belum ada profil pakar terdaftar."
                  : "Belum ada artikel Kolom Pakar yang cocok."}
              </p>
              {clearedExperts.length > 0 ? (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary"
                  onClick={() => onNewExpertArticle(clearedExperts[0]?.id)}
                >
                  <IconPlus size={15} />
                  <span>Tulis Kolom Pakar</span>
                </button>
              ) : onManageExperts ? (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised"
                  onClick={onManageExperts}
                >
                  <IconShield size={14} />
                  <span>Tambah Pakar</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="rdx-story-surface">
              {visibleExpertArticles.map((art) => (
                <StoryRow
                  key={art.id}
                  article={art}
                  currentUser={currentUser}
                  authorName={art.author?.name ?? userNameMap.get(art.authorId) ?? "Redaksi"}
                  busy={busyArticleId === art.id}
                  onPreview={onPreviewArticle}
                  onEdit={onEditArticle}
                  onQuickStatus={onQuickStatus}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="rdx-os-pane rdx-scroll" style={{ gap: 12 }}>
          {/* Fluid Status Pills + Subtle Archive/Trash Collection Toggle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <SegmentedControl
              ariaLabel="Filter status naskah"
              value={statusFilter === "archived" || statusFilter === "trash" ? ("none" as never) : activePillKey}
              onChange={(val) => {
                if (val === "mine") {
                  onChangeFilter("all", "mine");
                } else {
                  onChangeFilter(val as StoriesStatusFilter, "all");
                }
              }}
              options={[
                { id: "all", label: "Semua", count: counts.all },
                { id: "review", label: "Perlu Ditinjau", count: counts.review || undefined },
                { id: "scheduled", label: "Terjadwal", count: counts.scheduled || undefined },
                { id: "published", label: "Terbit", count: counts.published || undefined },
                { id: "mine", label: "Milikku", count: counts.mine || undefined },
              ]}
            />

            <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button
                type="button"
                className={
                  statusFilter === "archived"
                    ? "rdx-btn rdx-btn-raised rdx-btn-sm"
                    : "rdx-btn rdx-btn-ghost rdx-btn-sm"
                }
                onClick={() => onChangeFilter("archived", "all")}
              >
                <IconArchive size={13} />
                <span>Arsip{counts.archived > 0 ? ` (${counts.archived})` : ""}</span>
              </button>
              <button
                type="button"
                className={
                  statusFilter === "trash"
                    ? "rdx-btn rdx-btn-raised rdx-btn-sm"
                    : "rdx-btn rdx-btn-ghost rdx-btn-sm"
                }
                onClick={() => onChangeFilter("trash", "all")}
              >
                <IconTrash size={13} />
                <span>Sampah{counts.trash > 0 ? ` (${counts.trash})` : ""}</span>
              </button>
            </div>
          </div>

          {/* Search & Rubric Filter Strip */}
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

            <TactileSelect
              className="rdx-filter-select"
              ariaLabel="Filter rubrik"
              searchPlaceholder="Cari rubrik..."
              value={deskFilter}
              onChange={(val) => setDeskFilter(val as "ALL" | NewsCategory)}
              options={[
                { value: "ALL", label: "Semua Rubrik" },
                ...activeCategoryNames.map((cat) => ({
                  value: cat,
                  label: cat,
                })),
              ]}
            />
          </div>

          {/* Unified Single-Mount Story Surface */}
          {visibleArticles.length === 0 ? (
            <div className="rdx-empty-box">
              <p>
                {statusFilter === "trash"
                  ? "Tempat sampah kosong."
                  : statusFilter === "review"
                    ? "Tidak ada naskah yang perlu ditinjau."
                    : "Belum ada naskah yang cocok."}
              </p>
              {statusFilter !== "trash" && (
                <button type="button" className="rdx-btn rdx-btn-raised" onClick={onNewArticle}>
                  <IconPlus size={15} />
                  <span>Tulis Berita</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rdx-story-surface">
              {visibleArticles.map((art) => (
                <StoryRow
                  key={art.id}
                  article={art}
                  currentUser={currentUser}
                  authorName={art.author?.name ?? userNameMap.get(art.authorId) ?? "Redaksi"}
                  busy={busyArticleId === art.id}
                  isTrash={statusFilter === "trash"}
                  onPreview={onPreviewArticle}
                  onEdit={onEditArticle}
                  onQuickStatus={onQuickStatus}
                  onRestore={onRestoreFromTrash}
                  onPermanentDelete={onPermanentDelete}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
