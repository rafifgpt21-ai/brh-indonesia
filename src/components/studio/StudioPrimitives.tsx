"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  STATUS_LABELS,
  type Article,
  type ArticleStatus,
  type CategoryItem,
  type EditorAccount,
} from "@/lib/news-types";
import { canEditArticle, getPermissions, hasExpertClearance } from "@/lib/permissions";
import { formatCount, formatShortDateWib, getInitials } from "@/lib/format";
import { ArticleContent } from "@/components/ArticleContent";
import {
  IconArrowUpRight,
  IconCheck,
  IconClose,
  IconFileText,
  IconHome,
  IconImage,
  IconLayers,
  IconLayout,
  IconLock,
  IconPen,
  IconPlus,
  IconRadio,
  IconRotateCcw,
  IconSearch,
  IconSettings,
  IconSparkles,
  IconTrash,
  IconUser,
  IconUsers,
} from "@/components/Icons";
import { StudioImage } from "./StudioImage";
import { StudioArticleBodySkeleton } from "./StudioSkeletons";
import { preloadComposerChunks } from "./studioArticleLoader";
import { getDesktopNavItems, type StudioRoute } from "./studioNavigation";

export function storyStatusTone(
  status: ArticleStatus,
): "published" | "review" | "archived" | "draft" | "scheduled" | "retracted" {
  switch (status) {
    case "PUBLISHED":
      return "published";
    case "IN_REVIEW":
      return "review";
    case "SCHEDULED":
      return "scheduled";
    case "RETRACTED":
      return "retracted";
    case "ARCHIVED":
      return "archived";
    default:
      return "draft";
  }
}

/* ==========================================================================
   1. TactileSwitch — Apple-clean matte pill toggle (36×20 track, 44×44 touch)
   ========================================================================== */
export function TactileSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  tone = "accent",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  tone?: "accent" | "neutral";
}) {
  const button = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label || "Sakelar"}
      disabled={disabled}
      data-tone={tone}
      className="rdx-tswitch-btn"
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
    >
      <span className="rdx-tswitch-track" aria-hidden="true">
        <span className="rdx-tswitch-thumb" />
      </span>
    </button>
  );

  if (!label && !description) return button;

  return (
    <div
      className="rdx-tswitch-wrap"
      data-disabled={disabled ? "true" : undefined}
      onClick={() => !disabled && onChange(!checked)}
    >
      <div className="rdx-tswitch-text">
        {label && <span className="rdx-tswitch-label">{label}</span>}
        {description && <span className="rdx-tswitch-desc">{description}</span>}
      </div>
      {button}
    </div>
  );
}

/* ==========================================================================
   2. SegmentedControl — Recessed pill track + elevated spring active segment
   ========================================================================== */
export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="rdx-seg-pill" role="tablist" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            className="rdx-seg-pill-btn"
            data-active={active ? "true" : undefined}
            onClick={() => onChange(opt.id)}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && opt.count > 0 && (
              <span className="rdx-seg-pill-count tabular">{opt.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   3. StoryRow — Single-mount responsive story row (used across ALL spaces!)
   ========================================================================== */
export function StoryRow({
  article,
  currentUser,
  authorName,
  busy = false,
  isTrash = false,
  showViews = false,
  rank,
  onPreview,
  onEdit,
  onQuickStatus,
  onRestore,
  onPermanentDelete,
}: {
  article: Article;
  currentUser: EditorAccount;
  authorName: string;
  busy?: boolean;
  isTrash?: boolean;
  showViews?: boolean;
  rank?: number;
  onPreview: (articleId: string) => void;
  onEdit: (articleId: string) => void;
  onQuickStatus?: (articleId: string, next: ArticleStatus) => void;
  onRestore?: (articleId: string) => void;
  onPermanentDelete?: (articleId: string) => void;
}) {
  const perms = getPermissions(currentUser);
  const editable = canEditArticle(currentUser, article);

  return (
    <article className="rdx-story-row">
      {typeof rank === "number" && (
        <span
          className="tabular"
          style={{
            width: 22,
            flexShrink: 0,
            fontSize: 12,
            fontWeight: 600,
            color: "var(--st-text-muted)",
          }}
        >
          {String(rank).padStart(2, "0")}
        </span>
      )}

      <div
        className="rdx-story-row-thumb"
        onClick={() => !isTrash && onPreview(article.id)}
        style={{
          cursor: isTrash ? "default" : "pointer",
          ...(article.expert && !article.coverImage
            ? {
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "var(--st-panel)",
              }
            : {}),
        }}
      >
        {article.expert && !article.coverImage ? (
          <span className="rdx-avatar" style={{ width: 34, height: 34, fontSize: 12 }}>
            {article.expert.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={article.expert.avatarUrl} alt={article.expert.name} />
            ) : (
              getInitials(article.expert.name)
            )}
          </span>
        ) : (
          <StudioImage src={article.coverImage} alt={article.title} compact />
        )}
      </div>

      <div className="rdx-story-row-main">
        <button
          type="button"
          className="rdx-story-row-title"
          onClick={() => (isTrash ? undefined : onPreview(article.id))}
        >
          {article.title}
        </button>

        <div className="rdx-story-row-meta">
          <span className="rdx-status" data-tone={storyStatusTone(article.status)}>
            <span className="rdx-dot" aria-hidden="true" />
            <span>{article.status === "IN_REVIEW" ? "Perlu Ditinjau" : STATUS_LABELS[article.status]}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>{article.category}</span>
          <span aria-hidden="true">·</span>
          <span>
            {article.expert ? `Pakar: ${article.expert.name}` : authorName}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular">
            {article.status === "SCHEDULED" && article.scheduledAt
              ? formatShortDateWib(article.scheduledAt)
              : formatShortDateWib(article.updatedAt)}
          </span>
          {showViews && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular">{formatCount(article.views)} baca</span>
            </>
          )}
          {article.isLead && <span className="rdx-row-flag">Utama</span>}
          {article.isBreaking && <span className="rdx-row-flag">Kilas</span>}
          {article.isLiveBlog && article.liveBlogStatus === "LIVE" && (
            <span className="rdx-row-flag">LIVE</span>
          )}
        </div>
      </div>

      <div className="rdx-story-row-actions">
        {isTrash ? (
          <>
            {onRestore && (
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                disabled={busy}
                onClick={() => onRestore(article.id)}
              >
                <IconRotateCcw size={13} />
                <span>Pulihkan</span>
              </button>
            )}
            {perms.canDeleteArticle && onPermanentDelete && (
              <button
                type="button"
                className="rdx-btn rdx-btn-danger-ghost rdx-btn-sm"
                disabled={busy}
                onClick={() => onPermanentDelete(article.id)}
              >
                <IconTrash size={13} />
                <span>Hapus</span>
              </button>
            )}
          </>
        ) : (
          <>
            {onQuickStatus &&
              perms.canPublish &&
              article.status === "IN_REVIEW" &&
              (!article.expertId ||
                hasExpertClearance(currentUser, {
                  id: article.expertId,
                  clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
                })) && (
              <button
                type="button"
                className="rdx-btn rdx-btn-primary rdx-btn-sm"
                disabled={busy}
                onClick={() => onQuickStatus(article.id, "PUBLISHED")}
              >
                <IconCheck size={13} />
                <span>Terbitkan</span>
              </button>
            )}

            {onQuickStatus &&
              !perms.canPublish &&
              article.status === "DRAFT" &&
              article.authorId === currentUser.id &&
              editable && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  disabled={busy}
                  onClick={() => onQuickStatus(article.id, "IN_REVIEW")}
                >
                  Ajukan
                </button>
              )}

            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
              onMouseEnter={() => preloadComposerChunks(true)}
              onFocus={() => preloadComposerChunks(true)}
              onClick={() => onEdit(article.id)}
            >
              {editable ? (
                <>
                  <IconPen size={13} />
                  <span>Sunting</span>
                </>
              ) : (
                <>
                  <IconLock size={13} />
                  <span>Buka</span>
                </>
              )}
            </button>

            {article.status === "PUBLISHED" && (
              <Link
                href={`/berita/${article.slug}`}
                target="_blank"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                title="Buka di portal"
                aria-label={`Buka ${article.title} di portal`}
              >
                <IconArrowUpRight size={14} />
              </Link>
            )}
          </>
        )}
      </div>
    </article>
  );
}

/* ==========================================================================
   4. StoryPreviewDrawer — Read-only Apple slide-over preview (no edit lock!)
   ========================================================================== */
export function StoryPreviewDrawer({
  article,
  currentUser,
  authorName,
  busy = false,
  bodyLoading = false,
  suppressEscape = false,
  onClose,
  onEdit,
  onQuickStatus,
}: {
  article: Article | null;
  currentUser: EditorAccount;
  authorName: string;
  busy?: boolean;
  bodyLoading?: boolean;
  suppressEscape?: boolean;
  onClose: () => void;
  onEdit: (articleId: string) => void;
  onQuickStatus: (articleId: string, next: ArticleStatus) => void;
}) {
  useEffect(() => {
    if (!article || suppressEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [article, suppressEscape, onClose]);

  if (!article) return null;

  const perms = getPermissions(currentUser);
  const editable = canEditArticle(currentUser, article);
  const expertCleared =
    !article.expertId ||
    hasExpertClearance(currentUser, {
      id: article.expertId,
      clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
    });
  const readyToPublish =
    article.title.trim().length >= 5 && article.summary.trim().length >= 10;
  const canQuickPublish =
    perms.canPublish &&
    expertCleared &&
    readyToPublish &&
    (article.status === "IN_REVIEW" || article.status === "DRAFT");
  const canSendReview =
    !perms.canPublish &&
    editable &&
    article.status === "DRAFT" &&
    article.authorId === currentUser.id;

  return (
    <div className="rdx-preview-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="rdx-preview-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`Pratinjau ${article.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rdx-preview-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span className="rdx-status" data-tone={storyStatusTone(article.status)}>
              <span className="rdx-dot" />
              <span>{article.status === "IN_REVIEW" ? "Perlu Ditinjau" : STATUS_LABELS[article.status]}</span>
            </span>
            <span className="rdx-pill">{article.category}</span>
            {article.expert && (
              <span className="rdx-pill" data-tone="selection">
                Kolom Pakar
              </span>
            )}
            {article.lockedByName && article.lockedById !== currentUser.id && (
              <span className="rdx-pill" data-tone="warning">
                Disunting {article.lockedByName}
              </span>
            )}
          </div>
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
            onClick={onClose}
            aria-label="Tutup pratinjau"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div className="rdx-preview-body rdx-scroll">
          <h2
            style={{
              margin: "0 0 10px",
              fontFamily: "var(--font-editorial), Georgia, serif",
              fontSize: "clamp(22px, 3vw, 28px)",
              lineHeight: 1.24,
              fontWeight: 500,
              color: "var(--st-text)",
            }}
          >
            {article.title}
          </h2>

          {article.summary && (
            <p
              style={{
                margin: "0 0 16px",
                fontSize: 15,
                lineHeight: 1.55,
                color: "var(--st-text-secondary)",
              }}
            >
              {article.summary}
            </p>
          )}

          <div
            className="rdx-story-row-meta"
            style={{
              paddingBottom: 14,
              marginBottom: 18,
              borderBottom: "1px solid var(--st-seam)",
            }}
          >
            <strong>{article.expert ? article.expert.name : authorName}</strong>
            {article.expert && (
              <>
                <span>·</span>
                <span>Editor: {authorName}</span>
              </>
            )}
            <span>·</span>
            <span>{article.location}</span>
            <span>·</span>
            <span className="tabular">{article.readMinutes} menit baca</span>
            <span>·</span>
            <span className="tabular">{formatShortDateWib(article.updatedAt)}</span>
            {article.status === "PUBLISHED" && (
              <>
                <span>·</span>
                <span className="tabular">{formatCount(article.views)} baca</span>
              </>
            )}
          </div>

          {article.expert && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: "var(--st-r-md)",
                background: "var(--st-panel)",
                border: "1px solid var(--st-seam)",
                marginBottom: 18,
              }}
            >
              <span className="rdx-avatar" style={{ width: 46, height: 46, fontSize: 15 }}>
                {article.expert.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={article.expert.avatarUrl} alt={article.expert.name} />
                ) : (
                  getInitials(article.expert.name)
                )}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{article.expert.name}</div>
                {(article.expert.title || article.expert.organization) && (
                  <div className="rdx-hint">
                    {[article.expert.title, article.expert.organization].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
            </div>
          )}

          {article.coverImage && (
            <figure style={{ margin: "0 0 20px" }}>
              <div
                style={{
                  borderRadius: "var(--st-r-md)",
                  overflow: "hidden",
                  border: "1px solid var(--st-seam)",
                  aspectRatio: "16 / 9",
                  background: "var(--st-well)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={article.coverImage}
                  alt={article.coverCaption || article.title}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: `${article.coverFocalX ?? 50}% ${article.coverFocalY ?? 50}%`,
                  }}
                />
              </div>
              {(article.coverCaption || article.coverCredit) && (
                <figcaption style={{ fontSize: 12, color: "var(--st-text-muted)", marginTop: 6 }}>
                  {article.coverCaption}
                  {article.coverCredit ? ` (${article.coverCredit})` : ""}
                </figcaption>
              )}
            </figure>
          )}

          {bodyLoading || article.bodyLoaded === false ? (
            <StudioArticleBodySkeleton />
          ) : (
            <ArticleContent
              content={article.content}
              blocks={article.blocks}
              articleTitle={article.title}
            />
          )}
        </div>

        <div className="rdx-preview-foot">
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {article.status === "PUBLISHED" && (
              <Link
                href={`/berita/${article.slug}`}
                target="_blank"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm"
              >
                <span>Buka di Portal</span>
                <IconArrowUpRight size={13} />
              </Link>
            )}
            {editable && (
              <button
                type="button"
                className={canQuickPublish ? "rdx-btn rdx-btn-raised" : "rdx-btn rdx-btn-primary"}
                onClick={() => onEdit(article.id)}
              >
                <IconPen size={14} />
                <span>Sunting Naskah</span>
              </button>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {canSendReview && (
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                disabled={busy}
                onClick={() => onQuickStatus(article.id, "IN_REVIEW")}
              >
                Ajukan Tinjauan
              </button>
            )}
            {canQuickPublish && (
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                disabled={busy}
                onClick={() => onQuickStatus(article.id, "PUBLISHED")}
              >
                <IconCheck size={14} />
                <span>{busy ? "Menerbitkan..." : "Terbitkan"}</span>
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

/* ==========================================================================
   6. StudioSheet — Reusable Apple Slide-Over Form/Inspector Sheet
   Desktop: smooth right slide-over | Mobile: 90dvh rounded bottom sheet
   ========================================================================== */
export function StudioSheet({
  open,
  title,
  subtitle,
  width = "md",
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  width?: "sm" | "md" | "lg";
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const maxW = width === "lg" ? 720 : width === "sm" ? 420 : 500;

  return (
    <div className="rdx-preview-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="rdx-preview-drawer"
        style={{ width: `min(${maxW}px, 95vw)` }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rdx-preview-head">
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--st-text)" }}>
              {title}
            </h2>
            {subtitle && (
              <div className="rdx-hint" style={{ marginTop: 1 }}>
                {subtitle}
              </div>
            )}
          </div>
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
            onClick={onClose}
            aria-label="Tutup panel"
          >
            <IconClose size={16} />
          </button>
        </div>

        <div className="rdx-preview-body rdx-scroll" style={{ padding: "18px 20px 28px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{children}</div>
        </div>

        {footer && (
          <div className="rdx-preview-foot" style={{ justifyContent: "flex-end" }}>
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}

/* ==========================================================================
   5. CommandPalette (⌘K / Ctrl+K Spotlight Jump)
   ========================================================================== */
interface PaletteEntry {
  id: string;
  group: "Aksi" | "Ruang" | "Naskah" | "Rubrik";
  title: string;
  meta?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  currentUser,
  articles,
  categories,
  counts,
  onClose,
  onNavigate,
  onNewArticle,
  onPreviewArticle,
}: {
  open: boolean;
  currentUser: EditorAccount;
  articles: Article[];
  categories: CategoryItem[];
  counts: { review: number; live: number };
  onClose: () => void;
  onNavigate: (route: StudioRoute) => void;
  onNewArticle: () => void;
  onPreviewArticle: (articleId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setQuery("");
      setActiveIdx(0);
      inputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(t);
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const perms = getPermissions(currentUser);
    const list: PaletteEntry[] = [];

    // 1. Quick actions
    const actions: PaletteEntry[] = [
      {
        id: "act-new",
        group: "Aksi",
        title: "Tulis Berita Baru",
        meta: "Naskah kosong",
        icon: <IconPlus size={15} />,
        run: () => {
          onClose();
          onNewArticle();
        },
      },
      {
        id: "act-live",
        group: "Aksi",
        title: "Buka Liputan Langsung",
        meta: `${counts.live} aktif`,
        icon: <IconRadio size={15} />,
        run: () => {
          onClose();
          onNavigate({ tab: "stories", view: "live" });
        },
      },
      {
        id: "act-agenda",
        group: "Aksi",
        title: "Buka Agenda & Penugasan",
        meta: "Hari Ini",
        icon: <IconHome size={15} />,
        run: () => {
          onClose();
          onNavigate({ tab: "today", view: "agenda" });
        },
      },
      ...(perms.canManageExperts
        ? [
            {
              id: "act-experts",
              group: "Aksi" as const,
              title: "Kelola Pakar & Clearance",
              meta: "Portal · Kolom Pakar",
              icon: <IconUser size={15} />,
              run: () => {
                onClose();
                onNavigate({ tab: "portal", view: "experts" });
              },
            },
          ]
        : []),
      ...(perms.canManagePages
        ? [
            {
              id: "act-about-page",
              group: "Aksi" as const,
              title: "Sunting About Us",
              meta: "Portal · Halaman /tentang",
              icon: <IconFileText size={15} />,
              run: () => {
                onClose();
                onNavigate({ tab: "portal", view: "pages", page: "tentang" });
              },
            },
          ]
        : []),
      ...(perms.canManageAccounts
        ? [
            {
              id: "act-ai-cli",
              group: "Aksi" as const,
              title: "Asisten AI & CLI (Kunci Akses)",
              meta: "Pengaturan · Lanjutan · Token",
              icon: <IconSparkles size={15} />,
              run: () => {
                onClose();
                onNavigate({ tab: "preferences", view: "advanced", panel: "tokens" });
              },
            },
          ]
        : []),
    ];
    for (const a of actions) {
      if (!q || a.title.toLowerCase().includes(q) || (a.meta?.toLowerCase().includes(q) ?? false)) {
        list.push(a);
      }
    }

    // 2. Spaces
    const navItems = getDesktopNavItems(currentUser, counts);
    const spaceEntries: PaletteEntry[] = navItems.map((item) => ({
      id: `space-${item.id}`,
      group: "Ruang",
      title: item.label,
      icon:
        item.icon === "today" ? (
          <IconHome size={15} />
        ) : item.icon === "stories" ? (
          <IconFileText size={15} />
        ) : item.icon === "portal" ? (
          <IconLayout size={15} />
        ) : item.icon === "media" ? (
          <IconImage size={15} />
        ) : (
          <IconUsers size={15} />
        ),
      run: () => {
        onClose();
        onNavigate(item.target);
      },
    }));

    spaceEntries.push({
      id: "space-prefs",
      group: "Ruang",
      title: "Pengaturan & Lanjutan",
      meta: perms.canManageSettings ? "Akun, Tim, Situs, Audit" : "Akun & Tim",
      icon: <IconSettings size={15} />,
      run: () => {
        onClose();
        onNavigate({ tab: "preferences", view: "account" });
      },
    });

    for (const s of spaceEntries) {
      if (!q || s.title.toLowerCase().includes(q) || (s.meta?.toLowerCase().includes(q) ?? false)) {
        list.push(s);
      }
    }

    // 3. Matching articles
    const activeArts = articles.filter((a) => !a.deletedAt);
    const matchedArts = activeArts
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          a.location.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 8 : 5);

    for (const art of matchedArts) {
      list.push({
        id: `art-${art.id}`,
        group: "Naskah",
        title: art.title,
        meta: `${art.category} · ${art.status === "IN_REVIEW" ? "Perlu Ditinjau" : STATUS_LABELS[art.status]}`,
        icon: <IconFileText size={15} />,
        run: () => {
          onClose();
          onPreviewArticle(art.id);
        },
      });
    }

    // 4. Matching rubrics (if permitted)
    if (perms.canManageRubrics && q) {
      for (const c of categories.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 4)) {
        list.push({
          id: `cat-${c.id}`,
          group: "Rubrik",
          title: c.name,
          meta: `/rubrik/${c.slug}`,
          icon: <IconLayers size={15} />,
          run: () => {
            onClose();
            onNavigate({ tab: "portal", view: "rubrics" });
          },
        });
      }
    }

    return list;
  }, [query, currentUser, articles, categories, counts, onClose, onNavigate, onNewArticle, onPreviewArticle]);

  const safeActiveIdx = Math.min(activeIdx, Math.max(0, entries.length - 1));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => (entries.length === 0 ? 0 : (i + 1) % entries.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => (entries.length === 0 ? 0 : (i - 1 + entries.length) % entries.length));
      } else if (e.key === "Enter" && entries[safeActiveIdx]) {
        if (document.activeElement?.getAttribute("aria-label") === "Tutup pencarian") return;
        e.preventDefault();
        entries[safeActiveIdx].run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, entries, safeActiveIdx, onClose]);

  if (!open) return null;

  let lastGroup = "";

  return (
    <div className="rdx-cmd-backdrop" role="presentation" onClick={onClose}>
      <div
        className="rdx-cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Cari dan lompat cepat"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rdx-cmd-input-row">
          <IconSearch size={16} />
          <input
            ref={inputRef}
            type="search"
            className="rdx-cmd-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder="Cari naskah, rubrik, atau lompat ke ruang..."
          />
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
            onClick={onClose}
            aria-label="Tutup pencarian"
          >
            <IconClose size={14} />
          </button>
        </div>

        <div className="rdx-cmd-list rdx-scroll">
          {entries.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--st-text-muted)", fontSize: 13 }}>
              Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const showHeader = entry.group !== lastGroup;
              lastGroup = entry.group;
              return (
                <div key={entry.id}>
                  {showHeader && <div className="rdx-cmd-group">{entry.group}</div>}
                  <button
                    type="button"
                    className="rdx-cmd-item"
                    data-active={idx === safeActiveIdx ? "true" : undefined}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={entry.run}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <span style={{ color: "var(--st-text-muted)", display: "inline-flex", flexShrink: 0 }}>
                        {entry.icon}
                      </span>
                      <span
                        style={{
                          fontWeight: 500,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {entry.title}
                      </span>
                    </span>
                    {entry.meta && (
                      <span
                        style={{
                          fontSize: 11,
                          color: "var(--st-text-muted)",
                          whiteSpace: "nowrap",
                          flexShrink: 0,
                        }}
                      >
                        {entry.meta}
                      </span>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="rdx-cmd-foot">
          <span>↑↓ pilih · Enter buka · Esc tutup</span>
        </div>
      </div>
    </div>
  );
}
