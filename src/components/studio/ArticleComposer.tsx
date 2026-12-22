"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type DragEvent,
} from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  ARTICLE_TEMPLATES,
  createBlockId,
  createEmptyBlock,
  getArticleStats,
  stripHtml,
} from "@/lib/article-blocks";
import { formatShortDateWib, getInitials, slugify } from "@/lib/format";
import {
  IMAGE_FILE_ACCEPT,
  compressImage,
  formatCompressionBadge,
  isLikelyImageFile,
  runWithConcurrency,
  type ImageCompressionResult,
} from "@/lib/image-compression";
import { readJsonSafe, uploadMediaFileSafe } from "@/lib/safe-json";
import {
  FORMAT_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type Article,
  type ArticleBlock,
  type ArticleBlockType,
  type ArticleFormat,
  type ArticleRevisionItem,
  type ArticleStatus,
  type ContactOption,
  type EditorAccount,
  type EditorialNote,
  type ExpertColumnistItem,
  type NewsCategory,
} from "@/lib/news-types";
import {
  canDeleteSpecificArticle,
  canEditArticle,
  getAllowedCategories,
  getClearedExperts,
  getPermissions,
  hasExpertClearance,
} from "@/lib/permissions";
import { MEDIA_PRESETS } from "@/lib/seed-data";
import { ArticleContent } from "@/components/ArticleContent";
import { TactileDatePicker } from "@/components/TactileDatePicker";
import { TactileSelect } from "@/components/TactileSelect";
import {
  IconAlertCircle,
  IconArchive,
  IconArrowLeft,
  IconArrowUpRight,
  IconBarChart,
  IconCheck,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconClose,
  IconEye,
  IconFileText,
  IconImage,
  IconInfo,
  IconLayers,
  IconLink,
  IconLock,
  IconMessageCircle,
  IconMonitor,
  IconPanelRight,
  IconPdf,
  IconPlus,
  IconQuote,
  IconRotateCcw,
  IconSend,
  IconShare,
  IconSmartphone,
  IconTrash,
  IconUpload,
  IconVideo,
  IconVolume,
} from "@/components/Icons";
import { ArticleBlockCard } from "./ArticleBlockCard";
import {
  ArticleCorrectionsPanel,
  ArticleRevisionsPanel,
  FieldReporterVoiceAndOffline,
} from "./ComposerProPanels";
import {
  usePublishProgress,
  type PublishProgressUpdate,
  type PublishStage,
} from "./PublishProgressProvider";
import { StudioImage } from "./StudioImage";
import { StudioArticleBodySkeleton } from "./StudioSkeletons";
import {
  fetchComposerArticleBundle,
  getCachedComposerBundle,
  invalidateComposerBundleCache,
  preloadRichTextEditorChunk,
  seedComposerBundleCache,
} from "./studioArticleLoader";

const MediaPickerModal = dynamic(
  () => import("./MediaLibraryView").then((m) => m.MediaPickerModal),
  { ssr: false },
);

interface ArticleComposerProps {
  article: Article | null;
  initialNotes?: EditorialNote[];
  initialRevisions?: ArticleRevisionItem[];
  currentUser: EditorAccount;
  authors: EditorAccount[];
  contacts: ContactOption[];
  availableArticles?: Article[];
  experts?: ExpertColumnistItem[];
  initialExpertId?: string | null;
  availableCategories?: string[];
  showArticleTakeaways?: boolean;
  onBack: () => void;
  onSaved: (saved: Article) => void;
  onDeleted: (articleId: string) => void;
  onHydrated?: (full: Article) => void;
  onOpenSavedArticle?: (articleId: string) => void;
}

interface AutosaveSnapshot {
  title: string;
  summary: string;
  category: NewsCategory;
  format: ArticleFormat;
  location: string;
  publishedAt: string;
  expertId?: string;
  tags: string[];
  isLead: boolean;
  isBreaking: boolean;
  coverImage: string;
  coverCaption: string;
  coverCredit: string;
  blocks: ArticleBlock[];
  timestamp: number;
}

type MobileComposerMode = "write" | "meta" | "seo" | "preview";

const ADD_BLOCK_OPTIONS: Array<{
  type: ArticleBlockType;
  label: string;
  shortLabel: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  { type: "text", label: "Teks / Paragraf", shortLabel: "Teks", hint: "Paragraf, subjudul, daftar", icon: <IconFileText size={15} /> },
  { type: "image", label: "Foto Liputan", shortLabel: "Foto", hint: "Kompresi WebP otomatis", icon: <IconImage size={15} /> },
  { type: "quote", label: "Kutipan", shortLabel: "Kutipan", hint: "Pernyataan narasumber", icon: <IconQuote size={15} /> },
  { type: "callout", label: "Fakta Kunci", shortLabel: "Fakta", hint: "Poin penting & kronologi", icon: <IconInfo size={15} /> },
  { type: "gallery", label: "Galeri Foto", shortLabel: "Galeri", hint: "Slideshow beberapa foto", icon: <IconLayers size={15} /> },
  { type: "comparison", label: "Sebelum & Sesudah", shortLabel: "Banding", hint: "Geser perbandingan 2 foto", icon: <IconImage size={15} /> },
  { type: "chart", label: "Grafik & Tabel", shortLabel: "Grafik", hint: "Grafik batang atau tabel data", icon: <IconBarChart size={15} /> },
  { type: "timeline", label: "Linimasa", shortLabel: "Linimasa", hint: "Kronologi berurutan", icon: <IconClock size={15} /> },
  { type: "video", label: "Video Embed", shortLabel: "Video", hint: "YouTube / Shorts / Vimeo", icon: <IconVideo size={15} /> },
  { type: "audio", label: "Audio / Podcast", shortLabel: "Audio", hint: "Rekaman suara wawancara", icon: <IconVolume size={15} /> },
  { type: "social", label: "Media Sosial", shortLabel: "Sosmed", hint: "X, Instagram, TikTok, Threads", icon: <IconShare size={15} /> },
  { type: "related", label: "Baca Juga", shortLabel: "Baca Juga", hint: "Sisipkan tautan berita internal", icon: <IconLink size={15} /> },
  { type: "poll", label: "Jajak Pendapat", shortLabel: "Polling", hint: "Interaksi suara pembaca", icon: <IconBarChart size={15} /> },
  { type: "pdf", label: "Dokumen PDF", shortLabel: "PDF", hint: "Lampiran laporan", icon: <IconPdf size={15} /> },
  { type: "link", label: "Tautan Sumber", shortLabel: "Tautan", hint: "Rujukan resmi", icon: <IconLink size={15} /> },
  { type: "contact", label: "Kontak WhatsApp", shortLabel: "WhatsApp", hint: "Tombol hotline redaksi", icon: <IconMessageCircle size={15} /> },
];

const ADD_BLOCK_MAP = new Map(ADD_BLOCK_OPTIONS.map((opt) => [opt.type, opt]));

const DESKTOP_DOCK_PRIMARY_TYPES: ArticleBlockType[] = [
  "text",
  "image",
  "quote",
  "callout",
  "gallery",
  "related",
];

const DESKTOP_DOCK_PRIMARY_SET = new Set<ArticleBlockType>(DESKTOP_DOCK_PRIMARY_TYPES);

const DESKTOP_DOCK_PRIMARY_OPTIONS = DESKTOP_DOCK_PRIMARY_TYPES.map(
  (type) => ADD_BLOCK_MAP.get(type)!,
);

const DESKTOP_DOCK_MORE_OPTIONS = ADD_BLOCK_OPTIONS.filter(
  (opt) => !DESKTOP_DOCK_PRIMARY_SET.has(opt.type),
);

const MOBILE_BLOCK_GROUPS: Array<{
  id: string;
  label: string;
  types: ArticleBlockType[];
}> = [
  {
    id: "core",
    label: "Dasar & Media",
    types: ["text", "image", "quote", "callout", "gallery", "video"],
  },
  {
    id: "visual",
    label: "Data & Visual",
    types: ["comparison", "chart", "timeline", "audio"],
  },
  {
    id: "embed",
    label: "Tautan & Interaksi",
    types: ["related", "social", "poll", "pdf", "link", "contact"],
  },
];

function isSvgPreviewUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const clean = url.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  return clean.endsWith(".svg") || url.startsWith("data:image/svg");
}

function resolveWaPhotoSource(
  previews: Record<string, string>,
  coverImage: string,
  existingArticleOg: string | null | undefined,
  blocks: ArticleBlock[],
): { url: string; isCover: boolean } | null {
  const directCover = (previews.cover || coverImage || "").trim();
  if (directCover && !isSvgPreviewUrl(directCover)) {
    return { url: directCover, isCover: true };
  }
  const og = (existingArticleOg || "").trim();
  if (og && !isSvgPreviewUrl(og)) {
    return { url: og, isCover: false };
  }
  for (const block of blocks) {
    if (block.type === "image") {
      const u = (previews[block.id] || block.url || "").trim();
      if (u && !isSvgPreviewUrl(u)) return { url: u, isCover: false };
    } else if (block.type === "gallery" && Array.isArray(block.items)) {
      for (const item of block.items) {
        const u = (item.url || "").trim();
        if (u && !isSvgPreviewUrl(u)) return { url: u, isCover: false };
      }
    }
  }
  return null;
}

function toDateInputValue(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

const MOBILE_QUERY = "(max-width: 1023px)";

function subscribeIsMobile(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getIsMobileSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getIsMobileServerSnapshot(): boolean {
  return false;
}

function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribeIsMobile,
    getIsMobileSnapshot,
    getIsMobileServerSnapshot,
  );
}

function useCurrentHost(): string {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.host,
    () => "brhindonesia.com",
  );
}

function isBlocksPristine(blks: ArticleBlock[]): boolean {
  if (blks.length === 0) return true;
  if (blks.length === 1 && blks[0].type === "text") {
    return stripHtml(blks[0].content).length === 0;
  }
  return false;
}

const QUICK_TEMPLATES = ARTICLE_TEMPLATES.filter((t) => t.id !== "blank");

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

interface FloatingPopoverPos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function computeInserterMenuPosition(triggerEl: HTMLElement): FloatingPopoverPos | null {
  const rect = triggerEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 8;
  const estHeight = 160;

  const stageEl = triggerEl.closest(".rdx-composer-stage") as HTMLElement | null;
  const stageRect = stageEl?.getBoundingClientRect();
  const footEl = stageEl?.querySelector(".rdx-manuscript-foot") as HTMLElement | null;
  const footRect = footEl?.getBoundingClientRect();

  const topLimit = stageRect ? Math.max(margin, stageRect.top + 4) : margin;
  const bottomLimit = Math.min(
    vh - margin,
    stageRect ? stageRect.bottom - 4 : vh - margin,
    footRect && footRect.height > 0 ? footRect.top - 4 : vh - margin,
  );

  if (rect.bottom < topLimit - 14 || rect.top > bottomLimit + 14) {
    return null;
  }

  const width = Math.min(456, vw - margin * 2);
  let minLeft = margin;
  let maxLeft = vw - width - margin;
  if (stageRect && stageRect.width >= width + 16) {
    minLeft = Math.max(margin, stageRect.left + 8);
    maxLeft = Math.min(vw - width - margin, stageRect.right - width - 8);
  }
  const centered = rect.left + rect.width / 2 - width / 2;
  const left = Math.min(Math.max(centered, minLeft), Math.max(minLeft, maxLeft));

  const spaceBelow = bottomLimit - rect.bottom - gap;
  const spaceAbove = rect.top - topLimit - gap;
  const openBelow = spaceBelow >= estHeight || spaceBelow >= spaceAbove;

  if (openBelow) {
    return {
      left,
      width,
      top: rect.bottom + gap,
      maxHeight: Math.max(120, Math.min(280, vh - rect.bottom - gap - margin)),
    };
  }

  return {
    left,
    width,
    bottom: vh - rect.top + gap,
    maxHeight: Math.max(120, Math.min(280, rect.top - gap - margin)),
  };
}

function InlineBlockInserter({
  atIndex,
  onInsert,
}: {
  atIndex: number;
  onInsert: (atIndex: number, type: ArticleBlockType) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<FloatingPopoverPos | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => btnRef.current?.focus());
    }
  }, []);

  const toggleMenu = () => {
    if (open) {
      closeMenu(false);
      return;
    }
    const triggerEl = btnRef.current;
    if (triggerEl) {
      const nextPos = computeInserterMenuPosition(triggerEl);
      setPos(nextPos);
      const rdxRoot = triggerEl.closest(".rdx-root") as HTMLElement | null;
      setPortalTarget(rdxRoot ?? document.body);
    }
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = (event?: Event) => {
      if (
        event?.type === "scroll" &&
        event.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      const triggerEl = btnRef.current;
      if (!triggerEl) return;
      const nextPos = computeInserterMenuPosition(triggerEl);
      if (!nextPos) {
        closeMenu(false);
        return;
      }
      setPos(nextPos);
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, closeMenu]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (ref.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, closeMenu]);

  const menuStyle: CSSProperties | undefined = pos
    ? {
        position: "fixed",
        left: `${pos.left}px`,
        width: `${pos.width}px`,
        top: pos.top !== undefined ? `${pos.top}px` : undefined,
        bottom: pos.bottom !== undefined ? `${pos.bottom}px` : undefined,
        maxHeight: `${pos.maxHeight}px`,
      }
    : undefined;

  return (
    <div className="rdx-inserter" data-open={open ? "true" : undefined} ref={ref}>
      <div className="rdx-inserter-hit">
        <span className="rdx-inserter-line" aria-hidden="true" />
        <button
          ref={btnRef}
          type="button"
          className="rdx-inserter-btn"
          onClick={toggleMenu}
          title="Sisipkan balok di sini"
          aria-label="Sisipkan balok di sini"
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <IconPlus size={12} />
        </button>

        {open &&
          pos &&
          portalTarget &&
          createPortal(
            <div
              ref={menuRef}
              className="rdx-inserter-menu"
              role="menu"
              aria-label="Sisipkan balok konten"
              style={menuStyle}
            >
              {ADD_BLOCK_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  role="menuitem"
                  className="rdx-inserter-opt"
                  title={opt.hint}
                  onClick={() => {
                    onInsert(atIndex, opt.type);
                    closeMenu(false);
                  }}
                >
                  <span className="rdx-inserter-opt-icon">{opt.icon}</span>
                  <span className="rdx-inserter-opt-label">{opt.shortLabel}</span>
                </button>
              ))}
            </div>,
            portalTarget,
          )}
      </div>
    </div>
  );
}

function DesktopDockMoreMenu({
  onSelect,
}: {
  onSelect: (type: ArticleBlockType) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<FloatingPopoverPos | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computePos = useCallback((triggerEl: HTMLElement): FloatingPopoverPos => {
    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;
    const width = Math.min(448, vw - margin * 2);
    const left = Math.min(Math.max(rect.right - width, margin), vw - width - margin);
    const spaceAbove = rect.top - margin - gap;
    return {
      left,
      width,
      bottom: vh - rect.top + gap,
      maxHeight: Math.max(180, Math.min(380, spaceAbove)),
    };
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => btnRef.current?.focus());
    }
  }, []);

  const toggleMenu = () => {
    if (open) {
      closeMenu(false);
      return;
    }
    const triggerEl = btnRef.current;
    if (triggerEl) {
      setPos(computePos(triggerEl));
      const rdxRoot = triggerEl.closest(".rdx-root") as HTMLElement | null;
      setPortalTarget(rdxRoot ?? document.body);
    }
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = (event?: Event) => {
      if (
        event?.type === "scroll" &&
        event.target instanceof Node &&
        menuRef.current?.contains(event.target)
      ) {
        return;
      }
      const triggerEl = btnRef.current;
      if (!triggerEl) return;
      setPos(computePos(triggerEl));
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, computePos]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (btnRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, closeMenu]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="rdx-btn rdx-btn-raised rdx-btn-sm rdx-dock-more-btn"
        data-open={open ? "true" : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggleMenu}
        title="Pilih jenis balok lainnya"
      >
        <IconPlus size={13} />
        <span>Lainnya</span>
        <IconChevronDown
          size={13}
          style={{
            transform: open ? "rotate(180deg)" : undefined,
            transition: "transform var(--st-ease)",
          }}
        />
      </button>

      {open &&
        pos &&
        portalTarget &&
        createPortal(
          <div
            ref={menuRef}
            className="rdx-dock-more-menu"
            role="menu"
            aria-label="Balok konten lainnya"
            style={{
              position: "fixed",
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              bottom: pos.bottom !== undefined ? `${pos.bottom}px` : undefined,
              maxHeight: `${pos.maxHeight}px`,
            }}
          >
            <div className="rdx-dock-more-grid">
              {DESKTOP_DOCK_MORE_OPTIONS.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  role="menuitem"
                  className="rdx-dock-more-item"
                  onClick={() => {
                    onSelect(opt.type);
                    closeMenu(false);
                  }}
                >
                  <span className="rdx-dock-more-icon">{opt.icon}</span>
                  <span className="rdx-dock-more-copy">
                    <span className="rdx-dock-more-title">{opt.label}</span>
                    <span className="rdx-dock-more-hint">{opt.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>,
          portalTarget,
        )}
    </>
  );
}

function LiveEditorialOgPreview({
  kicker,
  title,
  description,
  footerTags,
  domainLabel,
  expert,
}: {
  kicker: string;
  title: string;
  description: string;
  footerTags: string[];
  domainLabel: string;
  expert: Pick<ExpertColumnistItem, "name" | "title" | "organization" | "avatarUrl"> | null;
}) {
  const displayTitle = title.trim() || "Membaca Peristiwa, Memahami Dunia.";
  const displayDesc =
    description.trim() ||
    "Jejaring media dan pengetahuan digital multiplatform yang menyajikan berita strategis, analisis mendalam, dan perspektif kredibel.";
  const displayFooter =
    footerTags.length > 0
      ? footerTags.slice(0, 3).join(" · ")
      : "Membaca Peristiwa, Memahami Dunia.";
  const expertSubtitle = expert
    ? [expert.title, expert.organization].filter(Boolean).join(" · ")
    : "";

  return (
    <div className="rdx-og-live" aria-label="Pratinjau kartu Open Graph editorial BRH Indonesia">
      <div className="rdx-og-live-head">
        <div className="rdx-og-live-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/brh-mark.png"
            alt="BRH"
            className="rdx-og-live-mark"
          />
          <span className="rdx-og-live-wordmark">Indonesia</span>
        </div>
        <span className="rdx-og-live-kicker">{kicker}</span>
      </div>

      <div className="rdx-og-live-main">
        <div className="rdx-og-live-copy">
          <div className="rdx-og-live-title">{displayTitle}</div>
          <div className="rdx-og-live-desc">{displayDesc}</div>
        </div>

        {expert && (
          <div className="rdx-og-live-expert">
            {expert.avatarUrl && !isSvgPreviewUrl(expert.avatarUrl) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={expert.avatarUrl}
                alt={expert.name}
                className="rdx-og-live-avatar"
              />
            ) : (
              <span className="rdx-og-live-initials">
                {getInitials(expert.name)}
              </span>
            )}
            <span className="rdx-og-live-expert-name">{expert.name}</span>
            {expertSubtitle && (
              <span className="rdx-og-live-expert-sub">{expertSubtitle}</span>
            )}
          </div>
        )}
      </div>

      <div className="rdx-og-live-foot">
        <span className="rdx-og-live-tags">{displayFooter}</span>
        <span className="rdx-og-live-domain">{domainLabel}</span>
      </div>
    </div>
  );
}

export function ArticleComposer({
  article,
  initialNotes,
  initialRevisions,
  currentUser,
  authors,
  contacts,
  availableArticles = [],
  experts = [],
  initialExpertId = null,
  availableCategories,
  showArticleTakeaways = false,
  onBack,
  onSaved,
  onDeleted,
  onHydrated,
  onOpenSavedArticle,
}: ArticleComposerProps) {
  const { isPublishing, startPublish, notify } = usePublishProgress();

  // Warm TipTap/RichTextBlockEditor chunk immediately on mount in parallel with data hydration
  useEffect(() => {
    preloadRichTextEditorChunk();
  }, []);

  const cachedInitialBundle = article?.id ? getCachedComposerBundle(article.id) : null;
  const resolvedInitialArticle =
    article && !article.bodyLoaded && cachedInitialBundle?.data.article.bodyLoaded
      ? cachedInitialBundle.data.article
      : article;

  const perms = getPermissions(currentUser);
  const allowedCategories = useMemo(
    () => getAllowedCategories(currentUser, availableCategories),
    [currentUser, availableCategories],
  );
  const clearedExperts = useMemo(
    () => getClearedExperts(currentUser, experts, true),
    [currentUser, experts],
  );
  const resolvedInitialExpertId = article?.expertId
    ? article.expertId
    : initialExpertId && clearedExperts.some((e) => e.id === initialExpertId)
      ? initialExpertId
      : "";

  const editable = article ? canEditArticle(currentUser, article) : true;
  const deletable = article ? canDeleteSpecificArticle(currentUser, article) : false;

  const defaultCategory: NewsCategory = article
    ? article.category
    : resolvedInitialExpertId && allowedCategories.includes("Opini")
      ? "Opini"
      : allowedCategories[0] ?? "Nasional";

  // Article fields
  const [title, setTitle] = useState(article?.title ?? "");
  const [summary, setSummary] = useState(article?.summary ?? "");
  const [category, setCategory] = useState<NewsCategory>(defaultCategory);
  const [format, setFormat] = useState<ArticleFormat>(
    article?.format ?? (resolvedInitialExpertId ? "OPINION" : "STANDARD"),
  );
  const [status, setStatus] = useState<ArticleStatus>(article?.status ?? "DRAFT");
  const [location, setLocation] = useState(article?.location ?? "Jakarta");
  const [publishedDate, setPublishedDate] = useState(() =>
    toDateInputValue(article?.publishedAt ?? article?.createdAt),
  );
  const [authorId, setAuthorId] = useState(article?.authorId ?? currentUser.id);
  const [expertId, setExpertId] = useState<string>(resolvedInitialExpertId);
  const [tags, setTags] = useState<string[]>(article?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [isLead, setIsLead] = useState(article?.isLead ?? false);
  const [isBreaking, setIsBreaking] = useState(article?.isBreaking ?? false);
  const [coverImage, setCoverImage] = useState(article?.coverImage ?? "");
  const [coverCaption, setCoverCaption] = useState(article?.coverCaption ?? "");
  const [coverCredit, setCoverCredit] = useState(article?.coverCredit ?? "BRH Indonesia");
  const [coverFocalX, setCoverFocalX] = useState(article?.coverFocalX ?? 50);
  const [coverFocalY, setCoverFocalY] = useState(article?.coverFocalY ?? 50);
  const customSlug = article?.slug ?? "";
  const [scheduledAt, setScheduledAt] = useState(article?.scheduledAt ? article.scheduledAt.slice(0, 16) : "");
  const [keyTakeawaysText, setKeyTakeawaysText] = useState((article?.keyTakeaways ?? []).join("\n"));
  const seoTitle = article?.seoTitle ?? "";
  const seoDescription = article?.seoDescription ?? "";
  const headlineVariantB = article?.headlineVariantB ?? "";
  const [isSponsored, setIsSponsored] = useState(article?.isSponsored ?? false);
  const [sponsorName, setSponsorName] = useState(article?.sponsorName ?? "");
  const aiDisclosure = article?.aiDisclosure ?? "";
  const audioUrl = article?.audioUrl ?? "";
  const [allowComments, setAllowComments] = useState(article?.allowComments ?? true);
  const noIndex = article?.noIndex ?? false;
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [lockWarning, setLockWarning] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const currentHost = useCurrentHost();

  // Acquire & release Article Lock only when this editor session owns the lease
  useEffect(() => {
    if (!article?.id || !editable) return;
    let active = true;
    let ownsLock = false;
    void fetch(`/api/articles/${encodeURIComponent(article.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lockAction: "lock" }),
    })
      .then((r) => r.json())
      .then((d: { ok?: boolean; error?: string }) => {
        if (!active) return;
        if (d.ok) {
          ownsLock = true;
          setLockWarning(null);
        } else if (d.error) {
          setLockWarning(d.error);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (!ownsLock) return;
      void fetch(`/api/articles/${encodeURIComponent(article.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lockAction: "unlock" }),
      }).catch(() => {});
    };
  }, [article?.id, editable]);
  const [bodyLoading, setBodyLoading] = useState<boolean>(
    Boolean(article?.id && !resolvedInitialArticle?.bodyLoaded),
  );
  const bodyHydratedRef = useRef<boolean>(Boolean(resolvedInitialArticle?.bodyLoaded));
  const [blocks, setBlocks] = useState<ArticleBlock[]>(() => {
    if (resolvedInitialArticle && resolvedInitialArticle.blocks.length > 0) {
      return JSON.parse(JSON.stringify(resolvedInitialArticle.blocks)) as ArticleBlock[];
    }
    return [createEmptyBlock("text")];
  });

  // Staged media
  const [stagedFiles, setStagedFiles] = useState<Record<string, File>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [savedFallbackPreviews, setSavedFallbackPreviews] = useState<Record<string, string>>({});
  const createdBlobUrlsRef = useRef<Set<string>>(new Set());
  const [compressionInfo, setCompressionInfo] = useState<Record<string, ImageCompressionResult>>({});
  const [compressingIds, setCompressingIds] = useState<Set<string>>(new Set());
  const [compressingStages, setCompressingStages] = useState<Record<string, string>>({});
  const [coverDragging, setCoverDragging] = useState(false);
  const coverDragDepthRef = useRef(0);
  const compressionTokensRef = useRef<Record<string, symbol>>({});

  // Desktop & Dedicated Mobile UI states
  const [previewMode, setPreviewMode] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<"web" | "phone">("web");
  const [inspectorTab, setInspectorTab] = useState<"meta" | "seo">("meta");
  const [inspectorVisible, setInspectorVisible] = useState(true);
  const [mobileMode, setMobileMode] = useState<MobileComposerMode>("write");
  const [mobileSaveOpen, setMobileSaveOpen] = useState(false);
  const [mobileAddOpen, setMobileAddOpen] = useState(false);
  const [blockToDelete, setBlockToDelete] = useState<string | null>(null);
  const [confirmDeleteArticle, setConfirmDeleteArticle] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [savingInline, setSavingInline] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Notes & Revisions (hydrated together in 1-RTT bundle or SSR)
  const [notes, setNotes] = useState<EditorialNote[]>(
    () => initialNotes ?? cachedInitialBundle?.data.notes ?? [],
  );
  const [revisions, setRevisions] = useState<ArticleRevisionItem[] | null>(
    () => initialRevisions ?? cachedInitialBundle?.data.revisions ?? null,
  );
  const [revisionsLoading, setRevisionsLoading] = useState<boolean>(
    () => Boolean(article?.id && initialRevisions === undefined && cachedInitialBundle?.data.revisions === undefined),
  );
  const [revisionsRefreshKey, setRevisionsRefreshKey] = useState(0);
  const [noteInput, setNoteInput] = useState("");
  const [noteSending, setNoteSending] = useState(false);

  // Autosave
  const autosaveKey = `brhid.autosave.${article?.id ?? "new"}`;
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [recoveryData, setRecoveryData] = useState<AutosaveSnapshot | null>(null);
  const [dirty, setDirty] = useState(false);

  const headlineRef = useRef<HTMLTextAreaElement>(null);
  const deckRef = useRef<HTMLTextAreaElement>(null);
  const coverFileRef = useRef<HTMLInputElement>(null);
  const blockFileRef = useRef<HTMLInputElement>(null);
  const [activeBlockFileTarget, setActiveBlockFileTarget] = useState<string | null>(null);

  // Auto-grow headline and deck
  useEffect(() => {
    const el = headlineRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [title, previewMode, mobileMode, isMobile]);

  useEffect(() => {
    const el = deckRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [summary, previewMode, mobileMode, isMobile]);

  const articleId = article?.id;

  useEffect(() => {
    if (!articleId) return;

    // Skip network fetch completely if SSR or fresh SWR cache already delivered body + notes + revisions
    const cached = getCachedComposerBundle(articleId);
    const hasFreshHydration =
      bodyHydratedRef.current &&
      ((initialNotes !== undefined && initialRevisions !== undefined) ||
        Boolean(cached?.fresh && cached.data.revisions !== undefined));

    if (hasFreshHydration) {
      setBodyLoading(false);
      setRevisionsLoading(false);
      return;
    }

    let alive = true;
    void fetchComposerArticleBundle(articleId)
      .then((bundle) => {
        if (!alive) return;
        if (!bundle) {
          setBodyLoading(false);
          setRevisionsLoading(false);
          return;
        }
        setNotes(bundle.notes);
        if (bundle.revisions !== undefined) {
          setRevisions(bundle.revisions);
        } else {
          setRevisionsRefreshKey((prev) => prev + 1);
        }
        setRevisionsLoading(false);
        if (!bodyHydratedRef.current && bundle.article) {
          const loadedBlocks =
            bundle.article.blocks.length > 0
              ? (JSON.parse(JSON.stringify(bundle.article.blocks)) as ArticleBlock[])
              : [createEmptyBlock("text")];
          bodyHydratedRef.current = true;
          setBlocks(loadedBlocks);
          setBodyLoading(false);
          onHydrated?.({ ...bundle.article, bodyLoaded: true });
        } else {
          setBodyLoading(false);
        }
      })
      .catch(() => {
        if (alive) {
          setBodyLoading(false);
          setRevisionsLoading(false);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articleId]);

  useEffect(() => {
    if (!editable || bodyLoading) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(autosaveKey);
        if (!raw) return;
        const parsed = JSON.parse(raw) as AutosaveSnapshot;
        const differs = article
          ? parsed.title !== article.title ||
            parsed.summary !== article.summary ||
            JSON.stringify(parsed.blocks) !== JSON.stringify(blocks)
          : Boolean(parsed.title.trim() || parsed.summary.trim() || !isBlocksPristine(parsed.blocks));
        if (differs) {
          setRecoveryData(parsed);
        }
      } catch {
        // Ignore
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaveKey, bodyLoading]);

  useEffect(() => {
    if (!dirty || !editable) return;
    const timer = window.setTimeout(() => {
      const snapshot: AutosaveSnapshot = {
        title,
        summary,
        category,
        format,
        location,
        publishedAt: publishedDate,
        expertId: expertId || undefined,
        tags,
        isLead,
        isBreaking,
        coverImage,
        coverCaption,
        coverCredit,
        blocks,
        timestamp: Date.now(),
      };
      try {
        window.localStorage.setItem(autosaveKey, JSON.stringify(snapshot));
        setAutosaveStatus("saved");
      } catch {
        setAutosaveStatus("idle");
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    dirty,
    editable,
    autosaveKey,
    title,
    summary,
    category,
    format,
    location,
    publishedDate,
    expertId,
    tags,
    isLead,
    isBreaking,
    coverImage,
    coverCaption,
    coverCredit,
    blocks,
  ]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    const blobs = createdBlobUrlsRef.current;
    return () => {
      blobs.forEach((url) => {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      });
      blobs.clear();
    };
  }, []);

  const markDirty = useCallback(() => {
    setDirty(true);
    setAutosaveStatus("saving");
    setErrorMsg(null);
    setNoticeMsg(null);
  }, []);

  const firstImageBlock = useMemo(
    () => blocks.find((b) => b.type === "image" && Boolean(previews[b.id] || b.url)),
    [blocks, previews],
  );
  const autoCoverUrl = firstImageBlock ? previews[firstImageBlock.id] || firstImageBlock.url || "" : "";
  // Actual chosen or derived cover (never forces a broken default image on empty drafts)
  const resolvedCoverPreview = previews.cover || coverImage || autoCoverUrl || "";

  // Mirror pickArticleRasterSource() in /og/article/[slug] (cover -> image block -> gallery block, skipping SVG)
  const resolvedWaPhoto = resolveWaPhotoSource(previews, coverImage, article?.ogImage, blocks);

  const selectedExpert = useMemo(() => {
    if (!expertId) return null;
    return (
      experts.find((e) => e.id === expertId) ??
      (article?.expert?.id === expertId ? article.expert : null)
    );
  }, [expertId, experts, article]);

  const selectableExpertsForComposer = useMemo(() => {
    if (!selectedExpert || clearedExperts.some((e) => e.id === selectedExpert.id)) {
      return clearedExperts;
    }
    return [selectedExpert, ...clearedExperts];
  }, [clearedExperts, selectedExpert]);

  const stats = useMemo(() => getArticleStats(blocks, summary), [blocks, summary]);

  const qualityChecks = useMemo(() => {
    const titleLen = title.trim().length;
    const summaryLen = summary.trim().length;
    const hasCustomCover = Boolean(resolvedCoverPreview || selectedExpert?.avatarUrl);
    const hasEnoughWords = stats.words >= 80;
    const hasTags = tags.length > 0;
    const list = [
      { id: "title", label: "Judul kuat (20–95 karakter)", done: titleLen >= 20 && titleLen <= 95 },
      { id: "summary", label: "Ringkasan padat (≥40 karakter)", done: summaryLen >= 40 },
      {
        id: "cover",
        label: selectedExpert ? "Foto profil pakar / sampul siap" : "Foto sampul terpasang",
        done: hasCustomCover,
      },
      { id: "body", label: "Isi berita terstruktur (≥80 kata)", done: hasEnoughWords },
      { id: "tags", label: "Minimal 1 topik/tag", done: hasTags },
    ];
    const score = Math.round((list.filter((c) => c.done).length / list.length) * 100);
    return { list, score };
  }, [title, summary, resolvedCoverPreview, selectedExpert, stats.words, tags.length]);

  const stageCompressedImage = useCallback(
    async (key: string, file: File, profile: "thumbnail" | "content") => {
      const token = Symbol(key);
      compressionTokensRef.current[key] = token;
      setCompressingIds((prev) => new Set(prev).add(key));
      setCompressingStages((prev) => ({ ...prev, [key]: "Menyiapkan gambar..." }));
      setErrorMsg(null);

      try {
        const result = await compressImage(file, profile, {
          onProgress: (stageLabel) => {
            if (compressionTokensRef.current[key] === token) {
              setCompressingStages((prev) => ({ ...prev, [key]: stageLabel }));
            }
          },
        });
        if (compressionTokensRef.current[key] !== token) return;

        const nextBlobUrl = URL.createObjectURL(result.file);
        createdBlobUrlsRef.current.add(nextBlobUrl);
        setPreviews((prev) => {
          const old = prev[key];
          if (old?.startsWith("blob:") && old !== nextBlobUrl) {
            URL.revokeObjectURL(old);
            createdBlobUrlsRef.current.delete(old);
          }
          return { ...prev, [key]: nextBlobUrl };
        });
        setStagedFiles((prev) => ({ ...prev, [key]: result.file }));
        setCompressionInfo((prev) => ({ ...prev, [key]: result }));
        markDirty();
      } catch (err) {
        if (compressionTokensRef.current[key] === token) {
          setErrorMsg(err instanceof Error ? err.message : "Gagal memproses gambar.");
        }
      } finally {
        if (compressionTokensRef.current[key] === token) {
          delete compressionTokensRef.current[key];
          setCompressingIds((prev) => {
            const next = new Set(prev);
            next.delete(key);
            return next;
          });
          setCompressingStages((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
      }
    },
    [markDirty],
  );

  const handleBlockFile = useCallback(
    (blockId: string, file: File) => {
      const target = blocks.find((b) => b.id === blockId);
      if (!target) return;
      if (target.type === "image") {
        void stageCompressedImage(blockId, file, "content");
        return;
      }
      if (file.type !== "application/pdf") {
        setErrorMsg("Bagian dokumen hanya menerima berkas PDF.");
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setErrorMsg("Ukuran berkas PDF maksimal 20 MB.");
        return;
      }
      const pdfBlobUrl = URL.createObjectURL(file);
      createdBlobUrlsRef.current.add(pdfBlobUrl);
      setPreviews((prev) => {
        const old = prev[blockId];
        if (old?.startsWith("blob:") && old !== pdfBlobUrl) {
          URL.revokeObjectURL(old);
          createdBlobUrlsRef.current.delete(old);
        }
        return { ...prev, [blockId]: pdfBlobUrl };
      });
      setStagedFiles((prev) => ({ ...prev, [blockId]: file }));
      markDirty();
    },
    [blocks, stageCompressedImage, markDirty],
  );

  const handleTriggerBlockFilePick = useCallback(
    (blockId: string) => {
      const target = blocks.find((b) => b.id === blockId);
      if (blockFileRef.current) {
        blockFileRef.current.accept =
          target?.type === "pdf" ? "application/pdf" : IMAGE_FILE_ACCEPT;
      }
      setActiveBlockFileTarget(blockId);
      blockFileRef.current?.click();
    },
    [blocks],
  );

  // Seamless clipboard image paste (Ctrl+V / Cmd+V screenshot or copied photo)
  useEffect(() => {
    if (!editable || !perms.canUploadMedia) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => isLikelyImageFile(f));
      if (files.length === 0) return;
      const file = files[0];
      e.preventDefault();
      // Reuse an empty image block if one exists; otherwise append a new image block
      const emptyImgBlock = blocks.find((b) => b.type === "image" && !b.url && !stagedFiles[b.id]);
      if (emptyImgBlock) {
        void stageCompressedImage(emptyImgBlock.id, file, "content");
        setNoticeMsg("Foto dari papan klip dimasukkan ke balok foto.");
      } else {
        const created = createEmptyBlock("image");
        setBlocks((prev) => [...prev, created]);
        void stageCompressedImage(created.id, file, "content");
        setNoticeMsg("Balok foto baru dibuat dari papan klip.");
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [editable, perms.canUploadMedia, blocks, stagedFiles, stageCompressedImage]);

  const onCoverDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !perms.canUploadMedia || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    coverDragDepthRef.current += 1;
    setCoverDragging(true);
  };

  const onCoverDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !perms.canUploadMedia || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const onCoverDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    coverDragDepthRef.current = Math.max(0, coverDragDepthRef.current - 1);
    if (coverDragDepthRef.current === 0) setCoverDragging(false);
  };

  const onCoverDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!editable || !perms.canUploadMedia) return;
    e.preventDefault();
    coverDragDepthRef.current = 0;
    setCoverDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) void stageCompressedImage("cover", file, "thumbnail");
  };

  const insertBlock = useCallback(
    (atIndex: number, type: ArticleBlockType) => {
      const created = createEmptyBlock(type);
      setBlocks((prev) => {
        const next = [...prev];
        next.splice(atIndex, 0, created);
        return next;
      });
      markDirty();
    },
    [markDirty],
  );

  const appendBlock = useCallback(
    (type: ArticleBlockType) => {
      setBlocks((prev) => [...prev, createEmptyBlock(type)]);
      markDirty();
    },
    [markDirty],
  );

  const updateBlock = useCallback(
    (id: string, patch: Partial<ArticleBlock>) => {
      setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
      markDirty();
    },
    [markDirty],
  );

  const moveBlock = useCallback(
    (index: number, direction: "up" | "down") => {
      setBlocks((prev) => {
        const swap = direction === "up" ? index - 1 : index + 1;
        if (swap < 0 || swap >= prev.length) return prev;
        const next = [...prev];
        [next[index], next[swap]] = [next[swap], next[index]];
        return next;
      });
      markDirty();
    },
    [markDirty],
  );

  const duplicateBlock = useCallback(
    (index: number) => {
      setBlocks((prev) => {
        const orig = prev[index];
        if (!orig) return prev;
        const copy: ArticleBlock = {
          ...orig,
          id: createBlockId(),
          relatedSlugs: orig.relatedSlugs ? [...orig.relatedSlugs] : undefined,
          relatedItems: orig.relatedItems ? orig.relatedItems.map((r) => ({ ...r })) : undefined,
        };
        const next = [...prev];
        next.splice(index + 1, 0, copy);
        return next;
      });
      markDirty();
    },
    [markDirty],
  );

  const cleanupStagedKey = useCallback((key: string) => {
    setStagedFiles((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setCompressionInfo((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setPreviews((prev) => {
      if (!(key in prev)) return prev;
      if (prev[key]?.startsWith("blob:")) URL.revokeObjectURL(prev[key]);
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const requestRemoveBlock = useCallback(
    (id: string) => {
      const target = blocks.find((b) => b.id === id);
      if (!target) return;
      const isEmpty =
        target.type === "text" || target.type === "callout"
          ? stripHtml(target.content).length === 0
          : target.type === "related"
            ? (target.relatedSlugs?.length ?? 0) === 0
            : !target.content.trim() && !target.url?.trim() && !target.title?.trim() && !stagedFiles[id];

      if (isEmpty) {
        cleanupStagedKey(id);
        setBlocks((prev) => {
          const next = prev.filter((b) => b.id !== id);
          return next.length > 0 ? next : [createEmptyBlock("text")];
        });
        markDirty();
        return;
      }
      setBlockToDelete(id);
    },
    [blocks, stagedFiles, cleanupStagedKey, markDirty],
  );

  const confirmRemoveBlock = useCallback(
    (id: string) => {
      cleanupStagedKey(id);
      setBlocks((prev) => {
        const next = prev.filter((b) => b.id !== id);
        return next.length > 0 ? next : [createEmptyBlock("text")];
      });
      setBlockToDelete(null);
      markDirty();
    },
    [cleanupStagedKey, markDirty],
  );

  const useBlockAsCover = useCallback(
    (blockId: string) => {
      const target = blocks.find((b) => b.id === blockId);
      if (!target || target.type !== "image") return;
      if (stagedFiles[blockId]) {
        setStagedFiles((prev) => ({ ...prev, cover: prev[blockId] }));
        if (compressionInfo[blockId]) {
          setCompressionInfo((prev) => ({ ...prev, cover: prev[blockId] }));
        }
        if (previews[blockId]) {
          setPreviews((prev) => ({ ...prev, cover: prev[blockId] }));
        }
      } else if (target.url) {
        cleanupStagedKey("cover");
        setCoverImage(target.url);
      }
      if (target.caption && !coverCaption.trim()) setCoverCaption(target.caption);
      if (target.credit) setCoverCredit(target.credit);
      setNoticeMsg("Foto ditetapkan sebagai sampul berita.");
      markDirty();
    },
    [blocks, stagedFiles, compressionInfo, previews, cleanupStagedKey, coverCaption, markDirty],
  );

  const commitTag = (raw: string) => {
    const pieces = raw
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setTags((prev) => Array.from(new Set([...prev, ...pieces])).slice(0, 6));
    setTagDraft("");
    markDirty();
  };

  const persistArticle = useCallback(
    async (
      targetStatus: ArticleStatus,
      onProgress?: (update: PublishStage | PublishProgressUpdate) => void,
    ): Promise<{
      ok: boolean;
      error?: string;
      article?: Article;
      uploadedMap?: Record<string, string>;
    }> => {
      const uploadedUrls: string[] = [];
      const uploadedMap: Record<string, string> = {};

      try {
        let resolvedCover = coverImage;
        let resolvedBlocks = [...blocks];

        const uploadTargets = Object.entries(stagedFiles).filter(([key]) => {
          if (key === "cover") return true;
          return resolvedBlocks.some((b) => b.id === key);
        });

        if (uploadTargets.length > 0) {
          const totalUploads = uploadTargets.length;
          let completedUploads = 0;
          onProgress?.({
            stage: "uploading",
            detail:
              totalUploads === 1
                ? "Mengunggah media ke WebP..."
                : `Mengunggah media 0/${totalUploads}...`,
            progress: 14,
          });

          // Bounded parallel uploads (3 concurrent) for 2.5-3x faster multi-photo publishing
          const uploadResults = await runWithConcurrency(
            uploadTargets,
            3,
            async ([key, file]) => {
              const isCover = key === "cover";
              const blk = isCover ? null : resolvedBlocks.find((b) => b.id === key);
              const kind = isCover ? "cover" : blk?.type === "pdf" ? "pdf" : "image";
              const meta = compressionInfo[key];

              const uploadOutcome = await uploadMediaFileSafe({
                file,
                kind,
                originalSize: meta?.originalBytes,
                width: meta?.width,
                height: meta?.height,
                clientOptimized: meta?.clientOptimized,
                animated: meta?.animated,
              });

              if (!uploadOutcome.ok || !uploadOutcome.data?.url) {
                throw new Error(uploadOutcome.error ?? "Gagal mengunggah berkas.");
              }

              const uploadedUrl = uploadOutcome.data.url;
              uploadedUrls.push(uploadedUrl);
              uploadedMap[key] = uploadedUrl;

              completedUploads += 1;
              const uploadPct = 14 + Math.round((completedUploads / totalUploads) * 56);
              onProgress?.({
                stage: "uploading",
                detail:
                  totalUploads === 1
                    ? "Media terunggah, menyiapkan penyimpanan..."
                    : `Mengunggah media ${completedUploads}/${totalUploads}...`,
                progress: uploadPct,
              });

              return { key, isCover, url: uploadedUrl };
            },
          );

          for (const item of uploadResults) {
            if (item.isCover) {
              resolvedCover = item.url;
            } else {
              resolvedBlocks = resolvedBlocks.map((b) =>
                b.id === item.key ? { ...b, url: item.url } : b,
              );
            }
          }
        }

        const savingDetail =
          targetStatus === "PUBLISHED"
            ? "Menerbitkan berita..."
            : targetStatus === "IN_REVIEW"
              ? "Mengirim ke antrean review..."
              : targetStatus === "SCHEDULED"
                ? "Menjadwalkan publikasi..."
                : targetStatus === "ARCHIVED"
                  ? "Mengarsipkan naskah..."
                  : "Menyimpan draf...";
        onProgress?.({
          stage: "saving",
          detail: savingDetail,
          progress: uploadTargets.length > 0 ? 78 : 55,
        });

        const finalTags = tagDraft.trim()
          ? Array.from(new Set([...tags, tagDraft.trim()])).slice(0, 6)
          : tags;

        const publishedIso = publishedDate
          ? `${publishedDate}T${new Date().toISOString().slice(11, 19)}Z`
          : null;

        const saveRes = await fetch("/api/articles", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: articleId,
            slug: customSlug.trim() || undefined,
            title: title.trim(),
            summary: summary.trim(),
            blocks: resolvedBlocks,
            category,
            format,
            status: targetStatus,
            isLead,
            isBreaking,
            coverImage: resolvedCover,
            coverCaption: coverCaption.trim(),
            coverCredit: coverCredit.trim(),
            coverFocalX,
            coverFocalY,
            tags: finalTags,
            location: location.trim() || "Jakarta",
            authorId,
            expertId: expertId || null,
            publishedAt: publishedIso,
            scheduledAt: targetStatus === "SCHEDULED" && scheduledAt ? new Date(scheduledAt).toISOString() : null,
            keyTakeaways: keyTakeawaysText
              .split(/\r?\n/)
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 5),
            seoTitle: seoTitle.trim() || null,
            seoDescription: seoDescription.trim() || null,
            headlineVariantB: headlineVariantB.trim() || null,
            isSponsored,
            sponsorName: sponsorName.trim() || null,
            aiDisclosure: aiDisclosure.trim() || null,
            audioUrl: audioUrl.trim() || null,
            allowComments,
            noIndex,
          }),
        });

        const saveOutcome = await readJsonSafe<{
          ok?: boolean;
          error?: string;
          article?: Article;
        }>(saveRes, "Gagal menyimpan artikel.");

        if (!saveOutcome.ok || !saveOutcome.data?.article) {
          throw new Error(saveOutcome.error ?? "Gagal menyimpan artikel.");
        }

        try {
          window.localStorage.removeItem(autosaveKey);
        } catch {
          // Ignore
        }

        return { ok: true, article: saveOutcome.data.article, uploadedMap };
      } catch (err) {
        if (uploadedUrls.length > 0) {
          void fetch("/api/media/upload", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ urls: uploadedUrls }),
          }).catch(() => {});
        }
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.",
        };
      }
    },
    [
      articleId,
      title,
      summary,
      blocks,
      category,
      format,
      isLead,
      isBreaking,
      coverImage,
      coverCaption,
      coverCredit,
      tags,
      tagDraft,
      location,
      authorId,
      expertId,
      publishedDate,
      customSlug,
      scheduledAt,
      keyTakeawaysText,
      seoTitle,
      seoDescription,
      headlineVariantB,
      isSponsored,
      sponsorName,
      aiDisclosure,
      audioUrl,
      allowComments,
      noIndex,
      coverFocalX,
      coverFocalY,
      stagedFiles,
      compressionInfo,
      autosaveKey,
    ],
  );

  const handleSave = useCallback(
    async (targetStatus: ArticleStatus, backgroundExit = false) => {
      if (!editable || bodyLoading) return;
      if (compressingIds.size > 0) {
        setErrorMsg("Tunggu sebentar hingga optimasi foto selesai.");
        return;
      }
      if (title.trim().length < 8) {
        setErrorMsg("Judul berita minimal 8 karakter.");
        setMobileMode("write");
        headlineRef.current?.focus();
        return;
      }
      if (summary.trim().length < 12) {
        setErrorMsg("Ringkasan berita minimal 12 karakter.");
        setMobileMode("write");
        deckRef.current?.focus();
        return;
      }
      if (targetStatus === "SCHEDULED" && !scheduledAt) {
        setErrorMsg("Pilih tanggal dan jam tayang untuk menjadwalkan berita.");
        setMobileMode("meta");
        setInspectorVisible(true);
        return;
      }

      setErrorMsg(null);
      setNoticeMsg(null);
      setMobileSaveOpen(false);

      if (backgroundExit) {
        const hasPendingUploads = Object.keys(stagedFiles).some(
          (key) => key === "cover" || blocks.some((b) => b.id === key),
        );
        const actionLabel =
          targetStatus === "PUBLISHED"
            ? status === "PUBLISHED"
              ? "Pembaruan berita"
              : "Publikasi"
            : targetStatus === "IN_REVIEW"
              ? "Pengiriman review"
              : targetStatus === "SCHEDULED"
                ? "Penjadwalan"
                : targetStatus === "ARCHIVED"
                  ? "Pengarsipan"
                  : "Simpan draf";

        const started = startPublish({
          title: title.trim(),
          actionLabel,
          initialStage: hasPendingUploads ? "uploading" : "saving",
          initialDetail: hasPendingUploads ? "Mengunggah media ke WebP..." : `${actionLabel}...`,
          task: (report) => persistArticle(targetStatus, report),
          onSuccess: (saved) => {
            onSaved(saved);
          },
          onOpenArticle: onOpenSavedArticle,
        });
        if (started) {
          setDirty(false);
          onBack();
        } else {
          setErrorMsg("Masih ada proses simpan/publikasi lain yang sedang berjalan.");
        }
        return;
      }

      setSavingInline(true);
      const res = await persistArticle(targetStatus);
      setSavingInline(false);

      if (!res.ok || !res.article) {
        setErrorMsg(res.error ?? "Gagal menyimpan naskah.");
        return;
      }

      const saved = res.article;
      // Hand off existing local blob previews keyed by their new remote URLs so StudioImage
      // keeps displaying crisp images seamlessly without flickering or vanishing after save!
      if (res.uploadedMap && Object.keys(res.uploadedMap).length > 0) {
        setSavedFallbackPreviews((prev) => {
          const next = { ...prev };
          for (const [key, remoteUrl] of Object.entries(res.uploadedMap!)) {
            const localBlob = previews[key];
            if (localBlob && remoteUrl) {
              next[remoteUrl] = localBlob;
            }
          }
          if (saved.coverImage && !next[saved.coverImage]) {
            const firstImg = saved.blocks.find((b) => b.type === "image" && b.url === saved.coverImage);
            if (firstImg && previews[firstImg.id]) {
              next[saved.coverImage] = previews[firstImg.id];
            }
          }
          return next;
        });
      }

      setStatus(saved.status);
      setCoverImage(saved.coverImage);
      setCoverCaption(saved.coverCaption);
      setCoverCredit(saved.coverCredit);
      setBlocks(saved.blocks);
      setTags(saved.tags);
      setTagDraft("");
      setStagedFiles({});
      setCompressionInfo({});
      setPreviews({});
      setDirty(false);
      setAutosaveStatus("idle");
      invalidateComposerBundleCache(saved.id);
      setRevisionsRefreshKey((prev) => prev + 1);
      notify({
        tone: "success",
        message:
          saved.status === "PUBLISHED"
            ? "Perubahan berita diterbitkan"
            : saved.status === "IN_REVIEW"
              ? "Naskah dikirim ke review"
              : "Draf tersimpan",
      });
      onSaved(saved);
    },
    [
      editable,
      bodyLoading,
      compressingIds.size,
      title,
      summary,
      scheduledAt,
      stagedFiles,
      blocks,
      status,
      previews,
      startPublish,
      persistArticle,
      notify,
      onSaved,
      onOpenSavedArticle,
      onBack,
    ],
  );

  // Keyboard shortcuts: Ctrl+S (Save), Ctrl+P (Preview), Ctrl+Shift+I (Inspector)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (editable) void handleSave(status === "PUBLISHED" && perms.canPublish ? "PUBLISHED" : "DRAFT");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setPreviewMode((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setInspectorVisible((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editable, handleSave, status, perms.canPublish]);

  const handleBackRequest = () => {
    if (dirty && editable) {
      setShowUnsavedModal(true);
    } else {
      onBack();
    }
  };

  const handleRestoreAutosave = () => {
    if (!recoveryData) return;
    setTitle(recoveryData.title);
    setSummary(recoveryData.summary);
    setCategory(recoveryData.category);
    setFormat(recoveryData.format);
    setLocation(recoveryData.location);
    setPublishedDate(recoveryData.publishedAt);
    if (
      recoveryData.expertId &&
      clearedExperts.some((e) => e.id === recoveryData.expertId)
    ) {
      setExpertId(recoveryData.expertId);
    }
    setTags(recoveryData.tags);
    setIsLead(recoveryData.isLead);
    setIsBreaking(recoveryData.isBreaking);
    setCoverImage(recoveryData.coverImage);
    setCoverCaption(recoveryData.coverCaption);
    setCoverCredit(recoveryData.coverCredit);
    setBlocks(recoveryData.blocks);
    setRecoveryData(null);
    setDirty(true);
    setNoticeMsg("Cadangan lokal dipulihkan.");
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article?.id || !noteInput.trim()) return;
    setNoteSending(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: noteInput.trim() }),
      });
      const parsed = await readJsonSafe<{ ok?: boolean; note?: EditorialNote; error?: string }>(
        res,
        "Gagal mengirim catatan.",
      );
      if (!parsed.ok || !parsed.data?.note) {
        setErrorMsg(parsed.error ?? "Gagal mengirim catatan.");
        return;
      }
      const nextNote = parsed.data.note;
      setNotes((prev) => {
        const updatedNotes = [nextNote, ...prev];
        const cached = getCachedComposerBundle(article.id);
        if (cached) {
          seedComposerBundleCache(article.id, {
            ...cached.data,
            notes: updatedNotes,
          });
        }
        return updatedNotes;
      });
      setNoteInput("");
    } finally {
      setNoteSending(false);
    }
  };

  const handleDeleteArticle = async () => {
    if (!article?.id) return;
    setSavingInline(true);
    try {
      const res = await fetch(`/api/articles/${article.id}`, { method: "DELETE" });
      const parsed = await readJsonSafe<{ ok?: boolean; error?: string }>(
        res,
        "Gagal menghapus naskah.",
      );
      if (!parsed.ok) {
        setErrorMsg(parsed.error ?? "Gagal menghapus naskah.");
        setSavingInline(false);
        return;
      }
      try {
        window.localStorage.removeItem(autosaveKey);
      } catch {
        // Ignore
      }
      onDeleted(article.id);
    } catch {
      setErrorMsg("Terjadi kesalahan saat menghapus naskah.");
      setSavingInline(false);
    }
  };

  const primaryActionLabel = perms.canPublish
    ? status === "PUBLISHED"
      ? "Perbarui"
      : "Terbitkan"
    : "Kirim Review";
  const primaryActionStatus: ArticleStatus = perms.canPublish ? "PUBLISHED" : "IN_REVIEW";

  const currentAuthorName =
    authors.find((a) => a.id === authorId)?.name ?? article?.author?.name ?? currentUser.name;

  const busy = savingInline || isPublishing || bodyLoading;

  const saveStatusText = !editable
    ? "Baca saja"
    : autosaveStatus === "saving"
      ? "Menyimpan lokal..."
      : autosaveStatus === "saved"
        ? "Tersimpan lokal"
        : dirty
          ? "Belum disimpan"
          : article
            ? "Tersimpan"
            : "Draf baru";

  const saveDotColor = !editable
    ? "var(--st-text-disabled)"
    : autosaveStatus === "saving"
      ? "var(--st-warning)"
      : autosaveStatus === "saved" || !dirty
        ? "var(--st-success)"
        : "var(--st-selection)";

  /* Inspector Section: Publication & Media */
  const renderPublicationFields = (idPrefix: string) => (
    <>
      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Publikasi</h2>
        <span className="rdx-status" data-tone={statusTone(status)}>
          <span className="rdx-dot" aria-hidden="true" />
          <span>{STATUS_LABELS[status]}</span>
        </span>
      </div>

      <div className="rdx-inspector-group">
        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-cat`} className="rdx-label">
            Rubrik
          </label>
          <TactileSelect
            id={`${idPrefix}-cat`}
            value={category}
            disabled={!editable}
            ariaLabel="Rubrik"
            searchPlaceholder="Cari rubrik..."
            onChange={(val) => {
              setCategory(val as NewsCategory);
              markDirty();
            }}
            options={allowedCategories.map((cat) => ({
              value: cat,
              label: cat,
            }))}
          />
        </div>

        <div className="rdx-grid-2">
          <div className="rdx-field">
            <label htmlFor={`${idPrefix}-fmt`} className="rdx-label">
              Format
            </label>
            <TactileSelect
              id={`${idPrefix}-fmt`}
              value={format}
              disabled={!editable}
              ariaLabel="Format"
              searchPlaceholder="Cari format..."
              onChange={(val) => {
                setFormat(val as ArticleFormat);
                markDirty();
              }}
              options={(Object.keys(FORMAT_LABELS) as ArticleFormat[]).map(
                (fmt) => ({
                  value: fmt,
                  label: FORMAT_LABELS[fmt],
                }),
              )}
            />
          </div>

          <div className="rdx-field">
            <label htmlFor={`${idPrefix}-loc`} className="rdx-label">
              Kota Liputan
            </label>
            <input
              id={`${idPrefix}-loc`}
              type="text"
              className="rdx-input"
              value={location}
              disabled={!editable}
              onChange={(e) => {
                setLocation(e.target.value);
                markDirty();
              }}
              placeholder="Jakarta"
            />
          </div>
        </div>

        <div className="rdx-field">
          <div className="rdx-field-head">
            <label htmlFor={`${idPrefix}-date`} className="rdx-label">
              Tanggal Terbit
            </label>
            {editable && (
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                onClick={() => {
                  setPublishedDate(toDateInputValue());
                  markDirty();
                }}
              >
                Hari ini
              </button>
            )}
          </div>
          <TactileDatePicker
            id={`${idPrefix}-date`}
            value={publishedDate}
            disabled={!editable}
            ariaLabel="Tanggal Terbit"
            onChange={(val) => {
              setPublishedDate(val);
              markDirty();
            }}
          />
        </div>

        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-sched`} className="rdx-label">
            Jadwalkan Tayang Otomatis (Opsional)
          </label>
          <div style={{ display: "flex", gap: 6 }}>
            <TactileDatePicker
              id={`${idPrefix}-sched`}
              mode="datetime"
              style={{ flex: 1 }}
              value={scheduledAt}
              disabled={!editable || !perms.canPublish}
              ariaLabel="Jadwalkan Tayang Otomatis"
              onChange={(val) => {
                setScheduledAt(val);
                markDirty();
              }}
            />
            {scheduledAt && editable && perms.canPublish && (
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                disabled={busy}
                onClick={() => void handleSave("SCHEDULED", true)}
              >
                Jadwalkan
              </button>
            )}
          </div>
        </div>

        {(selectableExpertsForComposer.length > 0 || Boolean(selectedExpert)) && (
          <div className="rdx-field">
            <label htmlFor={`${idPrefix}-expert`} className="rdx-label">
              Atas Nama Pakar (Kolom Pakar)
            </label>
            <TactileSelect
              id={`${idPrefix}-expert`}
              value={expertId}
              disabled={!editable || clearedExperts.length === 0}
              ariaLabel="Atas Nama Pakar"
              searchPlaceholder="Cari nama pakar..."
              onChange={(nextId) => {
                setExpertId(nextId);
                if (nextId) {
                  if (format === "STANDARD") setFormat("OPINION");
                  if (allowedCategories.includes("Opini") && !article) {
                    setCategory("Opini");
                  }
                }
                markDirty();
              }}
              options={[
                { value: "", label: "Tidak (Berita Redaksi Biasa)" },
                ...selectableExpertsForComposer.map((exp) => ({
                  value: exp.id,
                  label: exp.name,
                  description: exp.title || undefined,
                })),
              ]}
            />
            {selectedExpert && (
              <span className="rdx-hint">
                Tayang di Kolom Pakar dengan foto bulat &amp; nama {selectedExpert.name}.
              </span>
            )}
          </div>
        )}

        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-author`} className="rdx-label">
            {selectedExpert ? "Editor / Penyiap Naskah" : "Penulis / Byline"}
          </label>
          <TactileSelect
            id={`${idPrefix}-author`}
            value={authorId}
            disabled={!editable || !perms.canAssignAuthor}
            ariaLabel={selectedExpert ? "Editor / Penyiap Naskah" : "Penulis / Byline"}
            searchPlaceholder="Cari penulis..."
            onChange={(val) => {
              setAuthorId(val);
              markDirty();
            }}
            options={authors.map((acc) => ({
              value: acc.id,
              label: `${acc.name} (${ROLE_LABELS[acc.role]})`,
            }))}
          />
        </div>

        <div className="rdx-field">
          <div className="rdx-field-head">
            <label htmlFor={`${idPrefix}-tags`} className="rdx-label">
              Topik / Tag
            </label>
            <span className="rdx-hint tabular">{tags.length}/6</span>
          </div>
          {tags.length > 0 && (
            <div className="rdx-tags-list">
              {tags.map((t) => (
                <span key={t} className="rdx-tag-chip">
                  <span>{t}</span>
                  {editable && (
                    <button
                      type="button"
                      aria-label={`Hapus tag ${t}`}
                      onClick={() => {
                        setTags((prev) => prev.filter((item) => item !== t));
                        markDirty();
                      }}
                    >
                      <IconClose size={11} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
          {editable && tags.length < 6 && (
            <input
              id={`${idPrefix}-tags`}
              type="text"
              className="rdx-input"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  commitTag(tagDraft);
                }
              }}
              onBlur={() => commitTag(tagDraft)}
              placeholder="Ketik topik lalu Enter..."
            />
          )}
        </div>

        <div className="rdx-divider" style={{ margin: "2px 0" }} />

        <label
          className="rdx-switch-row"
          data-disabled={!editable || !perms.canSetPlacement ? "true" : undefined}
        >
          <span className="rdx-switch-label">Berita Utama (Headline)</span>
          <span className="rdx-switch">
            <input
              type="checkbox"
              checked={isLead}
              disabled={!editable || !perms.canSetPlacement}
              onChange={(e) => {
                setIsLead(e.target.checked);
                markDirty();
              }}
            />
            <span className="rdx-switch-track">
              <span className="rdx-switch-thumb" />
            </span>
          </span>
        </label>

        <label
          className="rdx-switch-row"
          data-disabled={!editable || !perms.canSetPlacement ? "true" : undefined}
        >
          <span className="rdx-switch-label">Pita Berita Kilas</span>
          <span className="rdx-switch">
            <input
              type="checkbox"
              checked={isBreaking}
              disabled={!editable || !perms.canSetPlacement}
              onChange={(e) => {
                setIsBreaking(e.target.checked);
                markDirty();
              }}
            />
            <span className="rdx-switch-track">
              <span className="rdx-switch-thumb" />
            </span>
          </span>
        </label>
      </div>

      {/* Cover Photo Section */}
      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Foto Sampul</h2>
        {selectedExpert ? (
          <span className="rdx-hint">Opsional (Kolom)</span>
        ) : !previews.cover && !coverImage && autoCoverUrl ? (
          <span className="rdx-hint">Otomatis dari isi</span>
        ) : null}
      </div>

      <div className="rdx-inspector-group">
        {resolvedCoverPreview ? (
          <div
            className="rdx-cover-frame"
            data-dragging={coverDragging ? "true" : undefined}
            onDragEnter={onCoverDragEnter}
            onDragOver={onCoverDragOver}
            onDragLeave={onCoverDragLeave}
            onDrop={onCoverDrop}
          >
            <StudioImage
              src={resolvedCoverPreview}
              fallbackSrc={savedFallbackPreviews[resolvedCoverPreview]}
              alt={coverCaption || title || "Pratinjau sampul"}
              emptyLabel="Foto sampul belum dimuat"
              eager
            />
          </div>
        ) : (
          <div
            className="rdx-cover-empty"
            data-dragging={coverDragging ? "true" : undefined}
            onDragEnter={onCoverDragEnter}
            onDragOver={onCoverDragOver}
            onDragLeave={onCoverDragLeave}
            onDrop={onCoverDrop}
          >
            <IconImage size={20} style={{ color: "var(--st-text-disabled)" }} />
            <span className="rdx-hint">
              {coverDragging ? "Lepaskan foto sampul di sini" : "Tarik foto atau unggah sampul"}
            </span>
            {editable && perms.canUploadMedia && (
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                disabled={compressingIds.has("cover")}
                onClick={() => coverFileRef.current?.click()}
              >
                <IconUpload size={14} />
                <span>Unggah Foto</span>
              </button>
            )}
          </div>
        )}

        {compressingIds.has("cover") && (
          <span className="rdx-hint" style={{ color: "var(--st-selection)" }}>
            {compressingStages.cover || "Mengoptimalkan foto sampul..."}
          </span>
        )}
        {compressionInfo.cover && (
          <span className="rdx-hint tabular">
            {formatCompressionBadge(compressionInfo.cover)}
          </span>
        )}

        {resolvedCoverPreview && editable && perms.canUploadMedia && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              style={{ flex: 1 }}
              disabled={compressingIds.has("cover")}
              onClick={() => coverFileRef.current?.click()}
            >
              <IconUpload size={14} />
              <span>Unggah</span>
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-sm"
              style={{ flex: 1 }}
              onClick={() => setMediaPickerOpen(true)}
            >
              <IconImage size={14} />
              <span>Galeri Media</span>
            </button>
            {(previews.cover || coverImage) && (
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                onClick={() => {
                  cleanupStagedKey("cover");
                  setCoverImage("");
                  markDirty();
                }}
              >
                Hapus
              </button>
            )}
          </div>
        )}

        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-preset`} className="rdx-label">
            Foto Arsip Redaksi
          </label>
          <TactileSelect
            id={`${idPrefix}-preset`}
            disabled={!editable}
            ariaLabel="Foto Arsip Redaksi"
            searchPlaceholder="Cari foto arsip..."
            value={
              !previews.cover && MEDIA_PRESETS.some((p) => p.src === coverImage)
                ? coverImage
                : "__custom__"
            }
            onChange={(val) => {
              const chosen = MEDIA_PRESETS.find((p) => p.src === val);
              if (!chosen) return;
              cleanupStagedKey("cover");
              setCoverImage(chosen.src);
              if (!coverCaption.trim()) setCoverCaption(chosen.caption);
              if (!coverCredit.trim()) setCoverCredit(chosen.credit);
              markDirty();
            }}
            options={[
              {
                value: "__custom__",
                label:
                  previews.cover ||
                  (coverImage && !MEDIA_PRESETS.some((p) => p.src === coverImage))
                    ? "Foto unggahan sendiri"
                    : "Pilih foto bawaan...",
              },
              ...MEDIA_PRESETS.map((p) => ({
                value: p.src,
                label: p.label,
              })),
            ]}
          />
        </div>

        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-cap`} className="rdx-label">
            Keterangan Foto
          </label>
          <input
            id={`${idPrefix}-cap`}
            type="text"
            className="rdx-input"
            value={coverCaption}
            disabled={!editable}
            onChange={(e) => {
              setCoverCaption(e.target.value);
              markDirty();
            }}
            placeholder="Peristiwa singkat pada foto..."
          />
        </div>

        <div className="rdx-field">
          <label htmlFor={`${idPrefix}-cred`} className="rdx-label">
            Kredit Foto
          </label>
          <input
            id={`${idPrefix}-cred`}
            type="text"
            className="rdx-input"
            value={coverCredit}
            disabled={!editable}
            onChange={(e) => {
              setCoverCredit(e.target.value);
              markDirty();
            }}
          />
        </div>
        {showArticleTakeaways && (
          <div className="rdx-field">
            <label htmlFor={`${idPrefix}-takeaways`} className="rdx-label">
              Intisari 30 Detik (1 poin per baris, opsional)
            </label>
            <textarea
              id={`${idPrefix}-takeaways`}
              rows={3}
              className="rdx-textarea"
              disabled={!editable}
              value={keyTakeawaysText}
              onChange={(e) => {
                setKeyTakeawaysText(e.target.value);
                markDirty();
              }}
              placeholder="Poin kunci 1&#10;Poin kunci 2&#10;Poin kunci 3"
            />
          </div>
        )}

        <label className="rdx-switch-row">
          <span className="rdx-switch-label">Konten Sponsor / Advertorial</span>
          <span className="rdx-switch">
            <input
              type="checkbox"
              checked={isSponsored}
              disabled={!editable}
              onChange={(e) => {
                setIsSponsored(e.target.checked);
                markDirty();
              }}
            />
            <span className="rdx-switch-track"><span className="rdx-switch-thumb" /></span>
          </span>
        </label>
        {isSponsored && (
          <input
            className="rdx-input"
            value={sponsorName}
            disabled={!editable}
            onChange={(e) => { setSponsorName(e.target.value); markDirty(); }}
            placeholder="Nama Mitra Sponsor (tampil transparan di artikel)"
          />
        )}

        <label className="rdx-switch-row">
          <span className="rdx-switch-label">Izinkan Komentar Pembaca</span>
          <span className="rdx-switch">
            <input
              type="checkbox"
              checked={allowComments}
              disabled={!editable}
              onChange={(e) => {
                setAllowComments(e.target.checked);
                markDirty();
              }}
            />
            <span className="rdx-switch-track"><span className="rdx-switch-thumb" /></span>
          </span>
        </label>
      </div>

      {/* Dewan Pers Corrections & Revision History */}
      {article && (
        <>
          <div className="rdx-inspector-band">
            <h2 className="rdx-band-title">Ralat &amp; Hak Jawab (Dewan Pers)</h2>
          </div>
          <div className="rdx-inspector-group">
            <ArticleCorrectionsPanel articleId={article.id} initialCorrections={article.corrections} />
          </div>

          <div className="rdx-inspector-band">
            <h2 className="rdx-band-title">Riwayat Versi &amp; Pulihkan</h2>
          </div>
          <div className="rdx-inspector-group">
            <ArticleRevisionsPanel
              articleId={article.id}
              currentTitle={title}
              initialRevisions={revisions}
              revisionsLoading={revisionsLoading}
              refreshVersion={revisionsRefreshKey}
              onRevisionsLoaded={(list) => setRevisions(list)}
              onRestored={(restored) => {
                setTitle(restored.title);
                setSummary(restored.summary);
                setBlocks(restored.blocks);
                setCategory(restored.category);
                invalidateComposerBundleCache(restored.id);
                setRevisionsRefreshKey((prev) => prev + 1);
                onSaved(restored);
                setNoticeMsg("Versi naskah berhasil dipulihkan.");
              }}
            />
          </div>
        </>
      )}

      {/* Editorial Notes */}
      {article && (
        <>
          <div className="rdx-inspector-band">
            <h2 className="rdx-band-title">Catatan Redaksi</h2>
            <span className="rdx-hint tabular">{notes.length}</span>
          </div>
          <div className="rdx-inspector-group">
            <form onSubmit={handleAddNote} className="rdx-field" style={{ gap: 8 }}>
              <textarea
                aria-label="Tambah catatan redaksi"
                rows={2}
                className="rdx-textarea"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={`Catatan sebagai ${currentUser.name}...`}
              />
              <button
                type="submit"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                disabled={!noteInput.trim() || noteSending}
                style={{ alignSelf: "flex-start" }}
              >
                <IconSend size={13} />
                <span>{noteSending ? "Mengirim..." : "Kirim Catatan"}</span>
              </button>
            </form>

            {notes.length > 0 && (
              <div className="rdx-notes-list">
                {notes.map((n) => (
                  <div key={n.id} className="rdx-note-card">
                    <div className="rdx-note-head">
                      <strong style={{ color: "var(--st-text)" }}>
                        {n.author?.name ?? "Editor"}
                      </strong>
                      <span className="tabular">{formatShortDateWib(n.createdAt)}</span>
                    </div>
                    <div>{n.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Archive / Delete */}
      {article && (perms.canArchive || deletable) && (
        <>
          <div className="rdx-inspector-band">
            <h2 className="rdx-band-title">Tindakan Lainnya</h2>
          </div>
          <div className="rdx-inspector-group">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {perms.canArchive && status !== "ARCHIVED" && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  disabled={busy}
                  onClick={() => void handleSave("ARCHIVED", true)}
                >
                  <IconArchive size={14} />
                  <span>Arsipkan</span>
                </button>
              )}

              {deletable && !confirmDeleteArticle && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-danger rdx-btn-sm"
                  disabled={busy}
                  onClick={() => setConfirmDeleteArticle(true)}
                >
                  <IconTrash size={14} />
                  <span>Hapus Naskah</span>
                </button>
              )}
            </div>

            {deletable && confirmDeleteArticle && (
              <div className="rdx-inset-box">
                <p className="rdx-error-text" style={{ margin: "0 0 8px" }}>
                  Hapus permanen naskah dan media unggahannya?
                </p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                    onClick={() => setConfirmDeleteArticle(false)}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-danger rdx-btn-sm"
                    disabled={busy}
                    onClick={handleDeleteArticle}
                  >
                    Ya, Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </>
  );

  /* Inspector Section: SEO & Editorial Quality */
  const renderSeoFields = () => (
    <>
      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Statistik Naskah</h2>
      </div>
      <div className="rdx-inspector-group">
        <div className="rdx-kpi-grid">
          <div className="rdx-kpi-tile">
            <span className="rdx-kpi-val tabular">{stats.blockCount}</span>
            <span className="rdx-kpi-lbl">Balok</span>
          </div>
          <div className="rdx-kpi-tile">
            <span className="rdx-kpi-val tabular">{stats.words}</span>
            <span className="rdx-kpi-lbl">Kata</span>
          </div>
          <div className="rdx-kpi-tile">
            <span className="rdx-kpi-val tabular">{stats.readMinutes}m</span>
            <span className="rdx-kpi-lbl">Baca</span>
          </div>
          <div className="rdx-kpi-tile">
            <span className="rdx-kpi-val tabular">{stats.chars}</span>
            <span className="rdx-kpi-lbl">Huruf</span>
          </div>
        </div>
      </div>

      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Kesiapan Terbit</h2>
        <span className="tabular" style={{ fontSize: 12, fontWeight: 600 }}>
          {qualityChecks.score}%
        </span>
      </div>
      <div className="rdx-inspector-group">
        <div className="rdx-progress-track">
          <div
            className="rdx-progress-fill"
            style={{ width: `${qualityChecks.score}%` }}
          />
        </div>
        <ul className="rdx-checklist">
          {qualityChecks.list.map((chk) => (
            <li key={chk.id} data-done={chk.done ? "true" : undefined}>
              <IconCheckCircle size={14} />
              <span>{chk.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Pratinjau Google</h2>
      </div>
      <div className="rdx-inspector-group">
        <div className="rdx-seo-box">
          <div className="seo-google-url">
            {currentHost} › berita ›{" "}
            {article?.slug || slugify(title) || "judul-artikel"}
          </div>
          <div className="seo-google-title">
            {seoTitle.trim() || title.trim() || "Judul berita Anda"} — BRH Indonesia
          </div>
          <div className="seo-google-desc">
            {seoDescription.trim() ||
              summary.trim() ||
              "Ringkasan berita 1–2 kalimat muncul di hasil pencarian."}
          </div>
        </div>
      </div>

      <div className="rdx-inspector-band">
        <h2 className="rdx-band-title">Kartu Bagikan (WhatsApp &amp; Facebook)</h2>
      </div>
      <div className="rdx-inspector-group">
        <div className="rdx-wa-card">
          <div className="rdx-wa-thumb">
            {resolvedWaPhoto ? (
              <StudioImage
                src={resolvedWaPhoto.url}
                alt="Pratinjau bagikan"
                emptyLabel="Kartu editorial otomatis"
                style={
                  resolvedWaPhoto.isCover
                    ? { objectPosition: `${coverFocalX}% ${coverFocalY}%` }
                    : undefined
                }
              />
            ) : (
              <LiveEditorialOgPreview
                kicker={
                  selectedExpert
                    ? "Kolom Pakar"
                    : category || "Jejaring Media, Analisis & Perspektif"
                }
                title={seoTitle.trim() || title.trim()}
                description={seoDescription.trim() || summary.trim()}
                footerTags={[
                  ...(category ? [category] : []),
                  ...(location.trim() ? [location.trim()] : []),
                  ...tags.slice(0, 2).map((t) => `#${t}`),
                ]}
                domainLabel={currentHost.replace(/^www\./i, "")}
                expert={selectedExpert}
              />
            )}
          </div>
          <div className="seo-wa-copy">
            <div className="seo-wa-domain">
              {currentHost.replace(/^www\./i, "").toUpperCase()} ·{" "}
              {(selectedExpert ? "Kolom Pakar" : category).toUpperCase()}
            </div>
            <div className="seo-wa-title">
              {seoTitle.trim() || title.trim() || "Judul berita"}
            </div>
            <div className="seo-wa-desc">
              {seoDescription.trim() || summary.trim() || "Ringkasan berita..."}
            </div>
          </div>
        </div>
      </div>
    </>
  );

  /* Live Preview Stage */
  const renderPreviewStage = (forceViewport?: "web" | "phone") => {
    const activeViewport = forceViewport ?? previewViewport;
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {!forceViewport && (
          <div className="rdx-preview-bar">
            <span className="rdx-hint">Pratinjau tampilan pembaca</span>
            <div className="rdx-segmented" role="group" aria-label="Ukuran pratinjau">
              <button
                type="button"
                className="rdx-seg-item"
                data-active={previewViewport === "web" ? "true" : undefined}
                onClick={() => setPreviewViewport("web")}
              >
                <IconMonitor size={13} />
                <span>Web</span>
              </button>
              <button
                type="button"
                className="rdx-seg-item"
                data-active={previewViewport === "phone" ? "true" : undefined}
                onClick={() => setPreviewViewport("phone")}
              >
                <IconSmartphone size={13} />
                <span>Ponsel</span>
              </button>
            </div>
          </div>
        )}

        <div className="rdx-preview-frame" data-viewport={activeViewport}>
          <article>
            <div className="rdx-manuscript-meta" style={{ marginBottom: 10 }}>
              <span className="rdx-manuscript-desk">
                {selectedExpert ? "Kolom Pakar" : category}
              </span>
              {selectedExpert && category !== "Opini" && (
                <>
                  <span>·</span>
                  <span>{category}</span>
                </>
              )}
              <span>·</span>
              <span>{location || "Jakarta"}</span>
              <span>·</span>
              <span>{selectedExpert ? selectedExpert.name : currentAuthorName}</span>
              <span>·</span>
              <span className="tabular">{stats.readMinutes} mnt baca</span>
            </div>

            <h1 className="article-title" style={{ marginTop: 4 }}>
              {title.trim() || "Judul berita belum diisi"}
            </h1>
            <p className="article-lead">
              {summary.trim() || "Ringkasan berita belum diisi."}
            </p>

            {resolvedCoverPreview && (
              <figure className="article-figure">
                <div className="media-frame media-frame-wide">
                  <StudioImage
                    src={resolvedCoverPreview}
                    alt={coverCaption || title || "Sampul"}
                    className="media-img"
                  />
                </div>
                {(coverCaption || coverCredit) && (
                  <figcaption className="article-figcaption">
                    <span>{coverCaption}</span>
                    <span>{coverCredit}</span>
                  </figcaption>
                )}
              </figure>
            )}

            {selectedExpert ? (
              <div className="expert-article-flow">
                <figure className="expert-lead-portrait">
                  <span className="expert-lead-avatar">
                    {selectedExpert.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={selectedExpert.avatarUrl} alt={selectedExpert.name} />
                    ) : (
                      <span className="expert-lead-initials">{getInitials(selectedExpert.name)}</span>
                    )}
                  </span>
                  <figcaption className="expert-lead-caption">
                    <strong>{selectedExpert.name}</strong>
                    {selectedExpert.title && <span>{selectedExpert.title}</span>}
                  </figcaption>
                </figure>
                <ArticleContent content="" blocks={blocks} previewUrls={previews} />
              </div>
            ) : (
              <ArticleContent content="" blocks={blocks} previewUrls={previews} />
            )}
          </article>
        </div>
      </div>
    );
  };

  const showQuickTemplates =
    editable && !article && !title.trim() && !summary.trim() && isBlocksPristine(blocks);
  const singleTextOnly = blocks.length === 1 && blocks[0].type === "text";

  /* Unified Paper Writing Manuscript */
  const renderManuscriptEditor = () => (
    <div className="rdx-manuscript">
      <div className="rdx-manuscript-head">
        {selectedExpert && (
          <div className="rdx-expert-strip">
            <span className="rdx-avatar" style={{ width: 34, height: 34, fontSize: 12, flexShrink: 0 }}>
              {selectedExpert.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={selectedExpert.avatarUrl} alt={selectedExpert.name} />
              ) : (
                getInitials(selectedExpert.name)
              )}
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--st-text)" }}>
                Kolom Pakar · {selectedExpert.name}
              </div>
              {(selectedExpert.title || selectedExpert.organization) && (
                <div className="rdx-hint">
                  {[selectedExpert.title, selectedExpert.organization].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
            {editable && (
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                onClick={() => {
                  setExpertId("");
                  markDirty();
                }}
              >
                Lepas
              </button>
            )}
          </div>
        )}

        <label htmlFor="composer-title" className="sr-only">
          Judul Berita
        </label>
        <textarea
          ref={headlineRef}
          id="composer-title"
          rows={1}
          className="rdx-headline-input"
          value={title}
          disabled={!editable}
          onChange={(e) => {
            setTitle(e.target.value);
            markDirty();
          }}
          placeholder="Judul berita..."
        />

        <label htmlFor="composer-summary" className="sr-only">
          Ringkasan Berita
        </label>
        <textarea
          ref={deckRef}
          id="composer-summary"
          rows={1}
          className="rdx-deck-input"
          value={summary}
          disabled={!editable}
          onChange={(e) => {
            setSummary(e.target.value);
            markDirty();
          }}
          placeholder="Ringkasan singkat..."
        />
      </div>

      <div className="rdx-blocks-flow">
        {bodyLoading ? (
          <div style={{ padding: "8px 0" }}>
            <StudioArticleBodySkeleton />
          </div>
        ) : (
          <>
        {editable && !singleTextOnly && <InlineBlockInserter atIndex={0} onInsert={insertBlock} />}

        {blocks.map((blk, i) => {
          const isLastTextFill = blk.type === "text" && i === blocks.length - 1;
          return (
            <div
              key={blk.id}
              className="rdx-block-item"
              data-fill={isLastTextFill ? "true" : undefined}
            >
              <ArticleBlockCard
                block={blk}
                index={i}
                isFirst={i === 0}
                isLast={i === blocks.length - 1}
                hideHeader={singleTextOnly}
                editable={editable}
                canUploadMedia={perms.canUploadMedia}
                isDeleting={blockToDelete === blk.id}
                previewUrl={previews[blk.id]}
                fallbackPreviewUrl={blk.url ? savedFallbackPreviews[blk.url] : undefined}
                stagedFile={stagedFiles[blk.id]}
                compressionInfo={compressionInfo[blk.id]}
                isCompressing={compressingIds.has(blk.id)}
                compressingLabel={compressingStages[blk.id]}
                contacts={contacts}
                availableArticles={availableArticles}
                currentArticleId={articleId}
                currentArticleSlug={customSlug.trim() || article?.slug || null}
                currentCategory={category}
                onUpdate={updateBlock}
                onMove={moveBlock}
                onDuplicate={duplicateBlock}
                onRequestRemove={requestRemoveBlock}
                onConfirmRemove={confirmRemoveBlock}
                onCancelRemove={() => setBlockToDelete(null)}
                onTriggerFilePick={handleTriggerBlockFilePick}
                onFileDropped={handleBlockFile}
                onUseAsCover={useBlockAsCover}
              />
              {editable && !singleTextOnly && (
                <InlineBlockInserter atIndex={i + 1} onInsert={insertBlock} />
              )}
            </div>
          );
        })}
          </>
        )}
      </div>

      {(showQuickTemplates || (editable && !isMobile)) && (
        <div className="rdx-manuscript-foot">
          {showQuickTemplates && (
            <div className="rdx-template-strip" aria-label="Gunakan kerangka naskah">
              <span className="rdx-template-strip-label">Kerangka:</span>
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                  onClick={() => {
                    setBlocks(tpl.blocks());
                    setFormat(tpl.format);
                    markDirty();
                  }}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          )}

          {/* Desktop Docked Footer Add-Block Bar (Single-Row, Curated Primary + Lainnya Popover) */}
          {editable && !isMobile && (
            <div className="rdx-add-dock" role="toolbar" aria-label="Tambah balok konten">
              <span className="rdx-add-dock-label">Tambah</span>
              <div className="rdx-add-dock-quick">
                {DESKTOP_DOCK_PRIMARY_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-sm rdx-add-dock-btn"
                    onClick={() => appendBlock(opt.type)}
                    title={opt.hint}
                  >
                    {opt.icon}
                    <span>{opt.shortLabel}</span>
                  </button>
                ))}
              </div>
              <div className="rdx-add-dock-end">
                <DesktopDockMoreMenu onSelect={appendBlock} />
                <span className="rdx-tb-sep" aria-hidden="true" />
                <FieldReporterVoiceAndOffline
                  onDictatedText={(spoken) => {
                    setBlocks((prev) => {
                      const next = [...prev];
                      const last = next[next.length - 1];
                      if (last && last.type === "text") {
                        next[next.length - 1] = {
                          ...last,
                          content: `${last.content}<p>${spoken}</p>`,
                        };
                        return next;
                      }
                      return [...next, { id: createBlockId(), type: "text", content: `<p>${spoken}</p>` }];
                    });
                    markDirty();
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderStatusBanners = () => (
    <>
      {recoveryData && (
        <div className="rdx-recovery-bar" role="status">
          <span className="rdx-recovery-copy">
            <IconRotateCcw size={14} style={{ flexShrink: 0, color: "var(--st-selection)" }} />
            <span className="tabular">
              Cadangan lokal · {formatShortDateWib(new Date(recoveryData.timestamp).toISOString())}
            </span>
          </span>
          <div className="rdx-recovery-actions">
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-xs"
              onClick={handleRestoreAutosave}
            >
              Pulihkan
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-xs"
              onClick={() => {
                try {
                  window.localStorage.removeItem(autosaveKey);
                } catch {
                  // Ignore
                }
                setRecoveryData(null);
              }}
            >
              Abaikan
            </button>
          </div>
        </div>
      )}

      {!editable && (
        <div className="rdx-banner">
          <IconLock size={15} />
          <span>
            {article?.expert && !hasExpertClearance(currentUser, article.expert) ? (
              <>
                Artikel Kolom Pakar atas nama <strong>{article.expert.name}</strong>. Akun Anda tidak memiliki clearance untuk menyunting pakar ini.
              </>
            ) : (
              <>
                Akun <strong>{currentUser.name}</strong> hanya memiliki akses baca untuk naskah ini.
              </>
            )}
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="rdx-banner" data-tone="danger" role="alert">
          <IconAlertCircle size={15} />
          <span style={{ flex: 1 }}>{errorMsg}</span>
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
            onClick={() => setErrorMsg(null)}
            aria-label="Tutup"
          >
            <IconClose size={13} />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div className="rdx-banner" data-tone="success" role="status">
          <IconCheckCircle size={15} />
          <span style={{ flex: 1 }}>{noticeMsg}</span>
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
            onClick={() => setNoticeMsg(null)}
            aria-label="Tutup"
          >
            <IconClose size={13} />
          </button>
        </div>
      )}
    </>
  );

  return (
    <div className="rdx-main">
      {/* Hidden native file inputs */}
      <input
        ref={coverFileRef}
        type="file"
        accept={IMAGE_FILE_ACCEPT}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void stageCompressedImage("cover", f, "thumbnail");
          e.target.value = "";
        }}
      />
      <input
        ref={blockFileRef}
        type="file"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && activeBlockFileTarget) {
            handleBlockFile(activeBlockFileTarget, f);
          }
          e.target.value = "";
        }}
      />

      {/* Unified Top Bar (Shell Layer 1) */}
      <header className="rdx-topbar">
        <div className="rdx-topbar-left">
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-sm"
            onClick={handleBackRequest}
            aria-label="Kembali ke daftar naskah"
          >
            <IconArrowLeft size={16} />
            <span className="rdx-desktop-only">Naskah</span>
          </button>

          <span className="rdx-topbar-sep" aria-hidden="true" />

          <div className="rdx-topbar-title-stack">
            <span className="rdx-mobile-title">
              {title.trim() || "Naskah Baru"}
            </span>
            <span className="rdx-status" style={{ color: "var(--st-text-muted)", fontSize: 11 }}>
              <span className="rdx-dot" style={{ background: saveDotColor }} />
              <span>{saveStatusText}</span>
            </span>
          </div>
        </div>

        <div className="rdx-topbar-right">
          {article && article.status === "PUBLISHED" && (
            <Link
              href={`/berita/${article.slug}`}
              className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm rdx-desktop-only"
              title="Buka di portal"
              aria-label="Buka di portal"
            >
              <IconArrowUpRight size={15} />
            </Link>
          )}

          {/* Desktop Preview & Inspector Toggles */}
          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-sm rdx-desktop-only"
            data-selected={previewMode ? "true" : undefined}
            onClick={() => setPreviewMode((prev) => !prev)}
            title="Pratinjau (Ctrl+P)"
          >
            <IconEye size={15} />
            <span>{previewMode ? "Sunting" : "Pratinjau"}</span>
          </button>

          <button
            type="button"
            className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm rdx-desktop-only"
            data-selected={inspectorVisible ? "true" : undefined}
            onClick={() => setInspectorVisible((prev) => !prev)}
            title="Panel Pengaturan (Ctrl+Shift+I)"
            aria-label="Panel Pengaturan"
          >
            <IconPanelRight size={16} />
          </button>

          {editable && (
            <>
              <span className="rdx-topbar-sep rdx-desktop-only" aria-hidden="true" />
              <div className="rdx-desktop-only" style={{ gap: 8, alignItems: "center" }}>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  disabled={busy}
                  onClick={() => void handleSave("DRAFT", true)}
                  title="Simpan draf di latar belakang & kembali ke daftar (Ctrl+S untuk simpan cepat di tempat)"
                >
                  Simpan Draf
                </button>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-primary rdx-btn-sm"
                  disabled={busy}
                  onClick={() => void handleSave(primaryActionStatus, true)}
                >
                  {primaryActionLabel}
                </button>
              </div>

              {/* Mobile Primary Save Sheet Trigger */}
              <button
                type="button"
                className="rdx-btn rdx-btn-primary rdx-btn-sm rdx-mobile-only"
                disabled={busy}
                onClick={() => setMobileSaveOpen(true)}
              >
                <span>Simpan</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Dedicated Mobile Mode Switcher (Tulis | Publikasi | Kualitas | Pratinjau) */}
      {isMobile && (
        <div className="rdx-mobile-mode-bar">
          <div
            className="rdx-segmented rdx-segmented-full"
            style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
            role="tablist"
            aria-label="Mode editor ponsel"
          >
            {(
              [
                { id: "write", label: "Tulis" },
                { id: "meta", label: "Publikasi" },
                { id: "seo", label: "Kualitas" },
                { id: "preview", label: "Pratinjau" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mobileMode === tab.id}
                className="rdx-seg-item tabular"
                data-active={mobileMode === tab.id ? "true" : undefined}
                onClick={() => setMobileMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Single-Mount Body (Full-Bleed Paper Canvas + Docked Inspector) */}
      <div
        className="rdx-composer-body"
        data-inspector-hidden={!inspectorVisible || isMobile ? "true" : undefined}
      >
        <div
          className="rdx-composer-stage rdx-scroll"
          data-stage-mode={
            isMobile ? mobileMode : previewMode ? "preview" : "write"
          }
        >
          <div className="rdx-composer-inner">
            {renderStatusBanners()}
            {isMobile ? (
              <>
                {mobileMode === "write" && renderManuscriptEditor()}
                {mobileMode === "preview" && renderPreviewStage("phone")}
                {mobileMode === "meta" && (
                  <div className="rdx-mobile-pane">{renderPublicationFields("mob")}</div>
                )}
                {mobileMode === "seo" && (
                  <div className="rdx-mobile-pane">{renderSeoFields()}</div>
                )}
              </>
            ) : previewMode ? (
              renderPreviewStage()
            ) : (
              renderManuscriptEditor()
            )}
          </div>
        </div>

        {/* Desktop Right Inspector (Panel Layer 2, Independent Scrollbar) */}
        {!isMobile && inspectorVisible && (
          <aside className="rdx-inspector" aria-label="Pengaturan publikasi dan kualitas">
            <div className="rdx-inspector-tabs">
              <div
                className="rdx-segmented rdx-segmented-full"
                style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === "meta"}
                  className="rdx-seg-item"
                  data-active={inspectorTab === "meta" ? "true" : undefined}
                  onClick={() => setInspectorTab("meta")}
                >
                  Publikasi
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === "seo"}
                  className="rdx-seg-item tabular"
                  data-active={inspectorTab === "seo" ? "true" : undefined}
                  onClick={() => setInspectorTab("seo")}
                >
                  Kualitas · {qualityChecks.score}%
                </button>
              </div>
            </div>

            <div className="rdx-inspector-scroll rdx-scroll">
              {inspectorTab === "meta"
                ? renderPublicationFields("desk")
                : renderSeoFields()}
            </div>
          </aside>
        )}
      </div>

      {/* Dedicated Mobile Bottom Composer Dock (Matte Tactile Ghost Quick-Add + Raised Lainnya) */}
      {isMobile && editable && mobileMode === "write" && (
        <div className="rdx-mobile-composer-bar" role="toolbar" aria-label="Tambah balok cepat">
          <div className="rdx-mobile-add-strip">
            {(["text", "image", "quote"] as const).map((type) => {
              const opt = ADD_BLOCK_MAP.get(type)!;
              return (
                <button
                  key={type}
                  type="button"
                  className="rdx-mobile-add-btn"
                  onClick={() => appendBlock(type)}
                  title={opt.hint}
                >
                  <span className="rdx-mobile-add-icon">{opt.icon}</span>
                  <span>{opt.shortLabel}</span>
                </button>
              );
            })}
          </div>
          <span className="rdx-mobile-dock-sep" aria-hidden="true" />
          <button
            type="button"
            className="rdx-mobile-add-more"
            data-open={mobileAddOpen ? "true" : undefined}
            aria-haspopup="dialog"
            aria-expanded={mobileAddOpen}
            onClick={() => setMobileAddOpen(true)}
          >
            <IconPlus size={14} />
            <span>Lainnya</span>
          </button>
        </div>
      )}

      {/* Mobile Bottom Sheet: Categorized Matte Tactile Block Picker */}
      {mobileAddOpen && (
        <div
          className="rdx-sheet-backdrop"
          role="presentation"
          onClick={() => setMobileAddOpen(false)}
        >
          <div
            className="rdx-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah balok konten"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-sheet-handle" />
            <div className="rdx-sheet-head">
              <h2 className="rdx-modal-title">Tambah Balok</h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => setMobileAddOpen(false)}
                aria-label="Tutup"
              >
                <IconClose size={16} />
              </button>
            </div>
            <div className="rdx-block-picker-scroll">
              {MOBILE_BLOCK_GROUPS.map((group) => (
                <div key={group.id} className="rdx-block-picker-section">
                  <div className="rdx-block-picker-heading">{group.label}</div>
                  <div className="rdx-block-picker-grid">
                    {group.types.map((type) => {
                      const opt = ADD_BLOCK_MAP.get(type)!;
                      return (
                        <button
                          key={opt.type}
                          type="button"
                          className="rdx-block-picker-tile"
                          onClick={() => {
                            appendBlock(opt.type);
                            setMobileAddOpen(false);
                          }}
                        >
                          <span className="rdx-block-picker-row">
                            <span className="rdx-block-picker-icon">{opt.icon}</span>
                            <span className="rdx-block-picker-title">{opt.label}</span>
                          </span>
                          <span className="rdx-block-picker-hint">{opt.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Sheet: Save & Publish Actions */}
      {mobileSaveOpen && (
        <div
          className="rdx-sheet-backdrop"
          role="presentation"
          onClick={() => setMobileSaveOpen(false)}
        >
          <div
            className="rdx-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Simpan dan publikasi"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-sheet-handle" />
            <div className="rdx-sheet-head">
              <h2 className="rdx-modal-title">Simpan Naskah</h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => setMobileSaveOpen(false)}
                aria-label="Tutup"
              >
                <IconClose size={16} />
              </button>
            </div>
            <div className="rdx-save-sheet-list">
              <button
                type="button"
                className="rdx-save-option"
                data-primary="true"
                disabled={busy}
                onClick={() => void handleSave(primaryActionStatus, true)}
              >
                <IconCheck size={18} />
                <span className="rdx-save-option-copy">
                  <strong>{primaryActionLabel}</strong>
                  <span className="rdx-save-option-sub">
                    {perms.canPublish
                      ? "Tayangkan langsung ke portal"
                      : "Kirim ke antrean review redaksi"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                className="rdx-save-option"
                disabled={busy}
                onClick={() => void handleSave("DRAFT", true)}
              >
                <IconFileText size={18} />
                <span className="rdx-save-option-copy">
                  <strong>Simpan Draf</strong>
                  <span className="rdx-save-option-sub">Simpan di latar belakang &amp; kembali</span>
                </span>
              </button>

              {article && perms.canArchive && status !== "ARCHIVED" && (
                <button
                  type="button"
                  className="rdx-save-option"
                  disabled={busy}
                  onClick={() => void handleSave("ARCHIVED", true)}
                >
                  <IconArchive size={18} />
                  <span className="rdx-save-option-copy">
                    <strong>Arsipkan</strong>
                    <span className="rdx-save-option-sub">Tarik dari portal publik</span>
                  </span>
                </button>
              )}

              {deletable && article && (
                <button
                  type="button"
                  className="rdx-save-option"
                  data-danger="true"
                  disabled={busy}
                  onClick={() => {
                    setMobileSaveOpen(false);
                    setConfirmDeleteArticle(true);
                    setMobileMode("meta");
                  }}
                >
                  <IconTrash size={18} />
                  <span className="rdx-save-option-copy">
                    <strong>Hapus Naskah</strong>
                    <span className="rdx-save-option-sub">Hapus permanen dari redaksi</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unsaved Changes Modal */}
      {lockWarning && (
        <div className="rdx-banner" data-tone="warning" role="alert" style={{ borderRadius: 0 }}>
          <IconAlertCircle size={15} />
          <span style={{ flex: 1 }}>{lockWarning}</span>
          {perms.canEditAnyArticle && article && (
            <button
              type="button"
              className="rdx-btn rdx-btn-raised rdx-btn-xs"
              onClick={async () => {
                await fetch(`/api/articles/${encodeURIComponent(article.id)}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ lockAction: "force_lock" }),
                });
                setLockWarning(null);
              }}
            >
              Ambil Alih Suntingan
            </button>
          )}
        </div>
      )}

      {showUnsavedModal && (
        <div
          className="rdx-modal-backdrop"
          role="presentation"
          onClick={() => setShowUnsavedModal(false)}
        >
          <div
            className="rdx-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="unsaved-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rdx-modal-head">
              <h2 id="unsaved-modal-title" className="rdx-modal-title">
                Perubahan Belum Disimpan
              </h2>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                onClick={() => setShowUnsavedModal(false)}
                aria-label="Tutup"
              >
                <IconClose size={16} />
              </button>
            </div>
            <div className="rdx-modal-body">
              <p style={{ margin: 0, fontSize: 13, color: "var(--st-text-secondary)" }}>
                Simpan naskah sebagai draf sebelum kembali ke daftar?
              </p>
            </div>
            <div className="rdx-modal-foot" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost"
                onClick={() => {
                  setShowUnsavedModal(false);
                  onBack();
                }}
              >
                Keluar Saja
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised"
                onClick={() => setShowUnsavedModal(false)}
              >
                Lanjut Menulis
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                disabled={busy}
                onClick={() => {
                  setShowUnsavedModal(false);
                  void handleSave("DRAFT", true);
                }}
              >
                Simpan Draf
              </button>
            </div>
          </div>
        </div>
      )}
      {mediaPickerOpen && (
        <MediaPickerModal
          open={mediaPickerOpen}
          onClose={() => setMediaPickerOpen(false)}
          onSelect={(asset) => {
            cleanupStagedKey("cover");
            setCoverImage(asset.url);
            setCoverFocalX(asset.focalX);
            setCoverFocalY(asset.focalY);
            if (!coverCaption.trim() && asset.caption) setCoverCaption(asset.caption);
            if (asset.credit) setCoverCredit(asset.credit);
            setMediaPickerOpen(false);
            markDirty();
          }}
        />
      )}
    </div>
  );
}
