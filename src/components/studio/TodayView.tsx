"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import type {
  Article,
  ArticleStatus,
  CategoryItem,
  EditorAccount,
} from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import { formatCount, formatShortDateWib } from "@/lib/format";
import {
  IconCalendar,
  IconClock,
  IconInbox,
  IconMessageCircle,
  IconPlus,
  IconRadio,
} from "@/components/Icons";
import { SegmentedControl, StoryRow } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import type { StudioRoute } from "./studioNavigation";

const EditorialCalendarView = dynamic(
  () => import("./EditorialCalendarView").then((m) => m.EditorialCalendarView),
  { loading: () => <StudioListSkeleton rows={4} /> },
);

interface TodayViewProps {
  currentUser: EditorAccount;
  articles: Article[];
  users: EditorAccount[];
  categories: CategoryItem[];
  activeView: "today" | "agenda";
  busyArticleId: string | null;
  onChangeView: (view: "today" | "agenda") => void;
  onNewArticle: () => void;
  onPreviewArticle: (id: string) => void;
  onEditArticle: (id: string) => void;
  onQuickStatus: (id: string, next: ArticleStatus) => void;
  onNavigate: (route: StudioRoute) => void;
  onOpenAssignmentArticle: (articleId: string, createdArticle?: Article) => Promise<void>;
}

export function TodayView({
  currentUser,
  articles,
  users,
  categories,
  activeView,
  busyArticleId,
  onChangeView,
  onNewArticle,
  onPreviewArticle,
  onEditArticle,
  onQuickStatus,
  onNavigate,
  onOpenAssignmentArticle,
}: TodayViewProps) {
  const perms = getPermissions(currentUser);
  const firstName = currentUser.name.trim().split(/\s+/)[0] || currentUser.name;

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) map.set(u.id, u.name);
    return map;
  }, [users]);

  const activeArticles = useMemo(() => articles.filter((a) => !a.deletedAt), [articles]);
  const reviewQueue = useMemo(
    () =>
      activeArticles
        .filter((a) => a.status === "IN_REVIEW")
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [activeArticles],
  );
  const myDrafts = useMemo(
    () =>
      activeArticles
        .filter((a) => a.authorId === currentUser.id && (a.status === "DRAFT" || a.status === "IN_REVIEW"))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [activeArticles, currentUser.id],
  );
  const scheduledList = useMemo(
    () =>
      activeArticles
        .filter((a) => a.status === "SCHEDULED")
        .sort(
          (a, b) =>
            new Date(a.scheduledAt ?? a.updatedAt).getTime() -
            new Date(b.scheduledAt ?? b.updatedAt).getTime(),
        ),
    [activeArticles],
  );
  const publishedList = useMemo(
    () => activeArticles.filter((a) => a.status === "PUBLISHED"),
    [activeArticles],
  );
  const liveList = useMemo(
    () => publishedList.filter((a) => a.isLiveBlog && a.liveBlogStatus === "LIVE"),
    [publishedList],
  );
  const topPopular = useMemo(
    () => [...publishedList].sort((a, b) => b.views - a.views).slice(0, 5),
    [publishedList],
  );
  const totalViews = useMemo(
    () => publishedList.reduce((sum, a) => sum + a.views, 0),
    [publishedList],
  );

  const authorOf = (art: Article) =>
    art.author?.name ?? userNameMap.get(art.authorId) ?? "Redaksi";

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {/* Clean Contextual Subheader */}
      <div
        className="rdx-filter-bar"
        style={{
          justifyContent: "space-between",
          paddingBlock: 10,
          gap: 10,
        }}
      >
        <SegmentedControl
          ariaLabel="Tampilan Hari Ini"
          value={activeView}
          onChange={onChangeView}
          options={[
            { id: "today", label: "Hari Ini" },
            { id: "agenda", label: "Agenda", count: scheduledList.length || undefined },
          ]}
        />

        <button type="button" className="rdx-btn rdx-btn-primary" onClick={onNewArticle}>
          <IconPlus size={15} />
          <span>Tulis Berita</span>
        </button>
      </div>

      {activeView === "agenda" ? (
        <div className="rdx-os-pane rdx-scroll">
          {scheduledList.length > 0 && (
            <section>
              <div className="rdx-section-head">
                <h2 className="rdx-section-title">
                  <IconClock size={14} />
                  <span>Jadwal Tayang Otomatis ({scheduledList.length})</span>
                </h2>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                  onClick={() => onNavigate({ tab: "stories", status: "scheduled" })}
                >
                  Semua terjadwal
                </button>
              </div>
              <div className="rdx-story-surface">
                {scheduledList.map((art) => (
                  <StoryRow
                    key={art.id}
                    article={art}
                    currentUser={currentUser}
                    authorName={authorOf(art)}
                    busy={busyArticleId === art.id}
                    onPreview={onPreviewArticle}
                    onEdit={onEditArticle}
                    onQuickStatus={onQuickStatus}
                  />
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="rdx-section-head">
              <h2 className="rdx-section-title">
                <IconCalendar size={14} />
                <span>Penugasan &amp; Usulan Liputan</span>
              </h2>
            </div>
            <EditorialCalendarView
              categories={categories}
              users={users}
              embedded
              onOpenArticleId={onOpenAssignmentArticle}
            />
          </section>
        </div>
      ) : (
        <div className="rdx-os-pane rdx-scroll">
          <div className="rdx-today-stack">
            {/* Calm Personal Greeting + Quiet Pulse Strip */}
            <div className="rdx-space-header">
              <div>
                <h2 className="rdx-space-title">Halo, {firstName}</h2>
                <p className="rdx-space-subtitle">
                  {perms.canPublish && reviewQueue.length > 0
                    ? `${reviewQueue.length} naskah menunggu keputusan kamu hari ini.`
                    : myDrafts.length > 0
                      ? `${myDrafts.length} naskah kamu masih aktif dikerjakan.`
                      : "Meja redaksi tenang dan siap untuk cerita berikutnya."}
                </p>
              </div>

              <div className="rdx-today-pulse">
                {reviewQueue.length > 0 && (
                  <button
                    type="button"
                    className="rdx-pulse-chip"
                    data-alert="true"
                    onClick={() => onNavigate({ tab: "stories", status: "review" })}
                  >
                    <span className="rdx-dot" style={{ background: "var(--st-accent)" }} />
                    <span className="tabular">{reviewQueue.length} Perlu Ditinjau</span>
                  </button>
                )}

                {liveList.length > 0 && (
                  <button
                    type="button"
                    className="rdx-pulse-chip"
                    data-alert="true"
                    onClick={() => onNavigate({ tab: "stories", view: "live" })}
                  >
                    <IconRadio size={13} />
                    <span className="tabular">{liveList.length} Live</span>
                  </button>
                )}

                {scheduledList.length > 0 && (
                  <button
                    type="button"
                    className="rdx-pulse-chip"
                    onClick={() => onChangeView("agenda")}
                  >
                    <IconClock size={13} />
                    <span className="tabular">{scheduledList.length} Terjadwal</span>
                  </button>
                )}

                {perms.canModerateCommunity && (
                  <button
                    type="button"
                    className="rdx-pulse-chip"
                    onClick={() => onNavigate({ tab: "readers", view: "inbox" })}
                  >
                    <IconMessageCircle size={13} />
                    <span>Aduan</span>
                  </button>
                )}

                <button
                  type="button"
                  className="rdx-pulse-chip"
                  onClick={() =>
                    perms.canViewAnalytics
                      ? onNavigate({ tab: "readers", view: "stats" })
                      : onNavigate({ tab: "stories", status: "published" })
                  }
                >
                  <span className="tabular">{formatCount(totalViews)} baca</span>
                </button>
              </div>
            </div>

            {/* 1. Primary Work Queue — Role-Aware */}
            {perms.canPublish ? (
              <section>
                <div className="rdx-section-head">
                  <h3 className="rdx-section-title">
                    <IconInbox size={14} />
                    <span>Perlu Ditinjau</span>
                  </h3>
                  {reviewQueue.length > 5 && (
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                      onClick={() => onNavigate({ tab: "stories", status: "review" })}
                    >
                      Lihat semua ({reviewQueue.length})
                    </button>
                  )}
                </div>

                {reviewQueue.length === 0 ? (
                  <div className="rdx-story-surface" style={{ padding: "18px 16px", color: "var(--st-text-muted)", fontSize: 13 }}>
                    Semua antrean tinjauan sudah bersih.
                  </div>
                ) : (
                  <div className="rdx-story-surface">
                    {reviewQueue.slice(0, 5).map((art) => (
                      <StoryRow
                        key={art.id}
                        article={art}
                        currentUser={currentUser}
                        authorName={authorOf(art)}
                        busy={busyArticleId === art.id}
                        onPreview={onPreviewArticle}
                        onEdit={onEditArticle}
                        onQuickStatus={onQuickStatus}
                      />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section>
                <div className="rdx-section-head">
                  <h3 className="rdx-section-title">
                    <span>Naskah Aktif Kamu</span>
                  </h3>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                    onClick={() => onNavigate({ tab: "stories", status: "all", scope: "mine" })}
                  >
                    Semua naskah saya
                  </button>
                </div>

                {myDrafts.length === 0 ? (
                  <div className="rdx-story-surface" style={{ padding: "20px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <span style={{ color: "var(--st-text-muted)", fontSize: 13 }}>
                      Belum ada draf aktif. Mulai liputan baru kapan saja.
                    </span>
                    <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={onNewArticle}>
                      <IconPlus size={13} />
                      <span>Mulai Draf</span>
                    </button>
                  </div>
                ) : (
                  <div className="rdx-story-surface">
                    {myDrafts.slice(0, 5).map((art) => (
                      <StoryRow
                        key={art.id}
                        article={art}
                        currentUser={currentUser}
                        authorName={authorOf(art)}
                        busy={busyArticleId === art.id}
                        onPreview={onPreviewArticle}
                        onEdit={onEditArticle}
                        onQuickStatus={onQuickStatus}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 2. Live & Scheduled Strip (Only renders when items exist — zero empty clutter!) */}
            {(liveList.length > 0 || scheduledList.length > 0) && (
              <section>
                <div className="rdx-section-head">
                  <h3 className="rdx-section-title">
                    <IconClock size={14} />
                    <span>Sedang Berlangsung &amp; Terjadwal</span>
                  </h3>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                    onClick={() => onChangeView("agenda")}
                  >
                    Buka Agenda
                  </button>
                </div>
                <div className="rdx-story-surface">
                  {[...liveList, ...scheduledList].slice(0, 4).map((art) => (
                    <StoryRow
                      key={art.id}
                      article={art}
                      currentUser={currentUser}
                      authorName={authorOf(art)}
                      busy={busyArticleId === art.id}
                      onPreview={onPreviewArticle}
                      onEdit={onEditArticle}
                      onQuickStatus={onQuickStatus}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 3. Top Performing Stories — Unified StoryRow (clicks open StoryPreview!) */}
            {topPopular.length > 0 && (
              <section>
                <div className="rdx-section-head">
                  <h3 className="rdx-section-title">
                    <span>Paling Banyak Dibaca</span>
                  </h3>
                  {perms.canViewAnalytics ? (
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                      onClick={() => onNavigate({ tab: "readers", view: "stats" })}
                    >
                      Statistik
                    </button>
                  ) : (
                    <span className="rdx-hint tabular">
                      Diperbarui {formatShortDateWib(topPopular[0]?.updatedAt ?? null)}
                    </span>
                  )}
                </div>
                <div className="rdx-story-surface">
                  {topPopular.map((art, i) => (
                    <StoryRow
                      key={art.id}
                      article={art}
                      rank={i + 1}
                      showViews
                      currentUser={currentUser}
                      authorName={authorOf(art)}
                      busy={busyArticleId === art.id}
                      onPreview={onPreviewArticle}
                      onEdit={onEditArticle}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
