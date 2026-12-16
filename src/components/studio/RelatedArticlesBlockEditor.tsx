"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { formatShortDateWib } from "@/lib/format";
import { STATUS_LABELS, type Article, type RelatedArticleRef } from "@/lib/news-types";
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconClose,
  IconLink,
  IconPlus,
  IconSearch,
} from "@/components/Icons";
import { StudioImage } from "./StudioImage";
import { fetchStudioCached } from "./studioDataCache";

export interface RelatedArticlesBlockEditorProps {
  blockId: string;
  title: string;
  relatedSlugs: string[];
  relatedItems?: RelatedArticleRef[];
  editable: boolean;
  availableArticles: Article[];
  currentArticleId?: string | null;
  currentArticleSlug?: string | null;
  currentCategory?: string;
  onChangeTitle: (title: string) => void;
  onChangeRelated: (slugs: string[], items: RelatedArticleRef[]) => void;
}

interface FloatingPos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

function formatSlugFallback(slug: string): string {
  const cleaned = slug.replace(/-/g, " ").trim();
  if (!cleaned) return slug;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function extractSlugFromInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/berita\/([a-zA-Z0-9-]+)(?:[/?#]|$)/i);
  if (urlMatch?.[1]) return urlMatch[1].toLowerCase();
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

function isLinkableArticle(
  art: Article,
  currentArticleId?: string | null,
  currentArticleSlug?: string | null,
): boolean {
  if (art.deletedAt) return false;
  if (art.status === "RETRACTED" || art.status === "ARCHIVED") return false;
  if (currentArticleId && art.id === currentArticleId) return false;
  if (currentArticleSlug && art.slug === currentArticleSlug) return false;
  return true;
}

function toRelatedRef(art: Article): RelatedArticleRef {
  return {
    slug: art.slug,
    title: art.title,
    category: art.category,
    coverImage: art.coverImage || undefined,
    publishedAt: art.publishedAt ?? art.updatedAt ?? null,
  };
}

function computeDropdownPosition(rect: DOMRect): FloatingPos {
  const vv = typeof window !== "undefined" ? window.visualViewport : null;
  const vw = vv?.width ?? window.innerWidth;
  const vh = vv?.height ?? window.innerHeight;
  const offsetTop = vv?.offsetTop ?? 0;
  const margin = 8;
  const gap = 6;

  const desiredWidth = Math.max(rect.width, Math.min(540, vw - margin * 2));
  const width = Math.min(desiredWidth, vw - margin * 2);

  let left = rect.left;
  if (left + width > vw - margin) {
    left = Math.max(margin, rect.right - width);
  }
  if (left + width > vw - margin) {
    left = Math.max(margin, vw - width - margin);
  }
  if (left < margin) left = margin;

  const viewportBottom = offsetTop + vh;
  const spaceBelow = viewportBottom - rect.bottom - margin - gap;
  const spaceAbove = rect.top - offsetTop - margin - gap;
  const openBelow = spaceBelow >= 220 || spaceBelow >= spaceAbove;

  if (openBelow) {
    return {
      left,
      width,
      top: rect.bottom + gap,
      maxHeight: Math.max(176, Math.min(360, spaceBelow)),
      placement: "bottom",
    };
  }

  return {
    left,
    width,
    bottom: window.innerHeight - rect.top + gap,
    maxHeight: Math.max(176, Math.min(360, spaceAbove)),
    placement: "top",
  };
}

function getArticleTimestamp(art: Article): number {
  const iso = art.publishedAt ?? art.updatedAt;
  const ms = iso ? Date.parse(iso) : 0;
  return Number.isNaN(ms) ? 0 : ms;
}

export function RelatedArticlesBlockEditor({
  blockId,
  title,
  relatedSlugs,
  relatedItems,
  editable,
  availableArticles,
  currentArticleId,
  currentArticleSlug,
  currentCategory,
  onChangeTitle,
  onChangeRelated,
}: RelatedArticlesBlockEditorProps) {
  const reactId = useId();
  const listboxId = `rdx-related-list-${reactId}`;

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pos, setPos] = useState<FloatingPos | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [remoteBySlug, setRemoteBySlug] = useState<Record<string, Article>>({});
  const [remoteSearchResults, setRemoteSearchResults] = useState<Article[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);

  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchSeqRef = useRef(0);

  const selectedSlugSet = useMemo(() => new Set(relatedSlugs), [relatedSlugs]);

  const storedItemBySlug = useMemo(() => {
    const map = new Map<string, RelatedArticleRef>();
    for (const item of relatedItems ?? []) {
      if (item.slug) map.set(item.slug, item);
    }
    return map;
  }, [relatedItems]);

  const articleBySlug = useMemo(() => {
    const map = new Map<string, Article>();
    for (const art of Object.values(remoteBySlug)) {
      map.set(art.slug, art);
    }
    for (const art of availableArticles) {
      map.set(art.slug, art);
    }
    return map;
  }, [availableArticles, remoteBySlug]);

  const extractedSlug = useMemo(() => extractSlugFromInput(query), [query]);

  // Background server search when user types >= 2 chars to reach articles older than the 250 in memory
  useEffect(() => {
    if (!open || !editable) return;
    const trimmed = query.trim();
    const searchTerm = extractedSlug ?? trimmed;
    if (searchTerm.length < 2) return;

    const seq = ++searchSeqRef.current;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      setRemoteLoading(true);
      const cacheKey = `related-search:${searchTerm.toLowerCase()}`;
      void fetchStudioCached<Article[]>(
        cacheKey,
        async () => {
          const res = await fetch(
            `/api/articles?scope=studio&q=${encodeURIComponent(searchTerm)}&limit=24`,
            { signal: controller.signal },
          );
          if (!res.ok) return [];
          const data = (await res.json()) as { ok?: boolean; articles?: Article[] };
          return data.ok && Array.isArray(data.articles) ? data.articles : [];
        },
        { freshTtlMs: 30_000 },
      )
        .then((fetched) => {
          if (seq !== searchSeqRef.current) return;
          setRemoteSearchResults(fetched);
          if (fetched.length > 0) {
            setRemoteBySlug((prev) => {
              let changed = false;
              const next = { ...prev };
              for (const art of fetched) {
                if (!next[art.slug]) {
                  next[art.slug] = art;
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
          }
        })
        .catch(() => {
          // Ignore abort / network hiccups — local matches remain visible
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setRemoteLoading(false);
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (seq === searchSeqRef.current) {
        searchSeqRef.current += 1;
      }
    };
  }, [open, editable, query, extractedSlug]);

  const candidateResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const poolMap = new Map<string, Article>();

    for (const art of availableArticles) {
      if (isLinkableArticle(art, currentArticleId, currentArticleSlug)) {
        poolMap.set(art.slug, art);
      }
    }
    if (trimmed.length >= 2) {
      for (const art of remoteSearchResults) {
        if (isLinkableArticle(art, currentArticleId, currentArticleSlug)) {
          if (!poolMap.has(art.slug)) poolMap.set(art.slug, art);
        }
      }
    }

    const pool = Array.from(poolMap.values());

    if (!trimmed) {
      return pool
        .sort((a, b) => {
          const pubA = a.status === "PUBLISHED" ? 1 : 0;
          const pubB = b.status === "PUBLISHED" ? 1 : 0;
          if (pubA !== pubB) return pubB - pubA;

          const sameCatA =
            currentCategory && a.category.toLowerCase() === currentCategory.toLowerCase() ? 1 : 0;
          const sameCatB =
            currentCategory && b.category.toLowerCase() === currentCategory.toLowerCase() ? 1 : 0;
          if (sameCatA !== sameCatB) return sameCatB - sameCatA;

          return getArticleTimestamp(b) - getArticleTimestamp(a);
        })
        .slice(0, 12);
    }

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const scored: Array<{ art: Article; score: number }> = [];

    for (const art of pool) {
      const titleLower = art.title.toLowerCase();
      const slugLower = art.slug.toLowerCase();
      const haystack = `${titleLower} ${slugLower} ${art.category.toLowerCase()} ${(art.location || "").toLowerCase()} ${(art.tags ?? []).join(" ").toLowerCase()} ${(art.author?.name ?? "").toLowerCase()} ${(art.expert?.name ?? "").toLowerCase()}`;

      const matchesSlug = Boolean(extractedSlug && slugLower.includes(extractedSlug));
      const matchesTokens = tokens.every((tok) => haystack.includes(tok));
      if (!matchesSlug && !matchesTokens) continue;

      let score = 0;
      if (extractedSlug && slugLower === extractedSlug) score += 120;
      if (titleLower.startsWith(trimmed)) score += 60;
      else if (titleLower.includes(trimmed)) score += 35;
      if (matchesSlug) score += 30;
      if (art.status === "PUBLISHED") score += 20;
      if (currentCategory && art.category.toLowerCase() === currentCategory.toLowerCase()) {
        score += 8;
      }
      scored.push({ art, score });
    }

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return getArticleTimestamp(b.art) - getArticleTimestamp(a.art);
      })
      .map((entry) => entry.art)
      .slice(0, 20);
  }, [
    availableArticles,
    remoteSearchResults,
    query,
    extractedSlug,
    currentArticleId,
    currentArticleSlug,
    currentCategory,
  ]);

  const showManualSlugOption = useMemo(() => {
    if (!extractedSlug) return false;
    if (currentArticleSlug && extractedSlug === currentArticleSlug) return false;
    if (selectedSlugSet.has(extractedSlug)) return false;
    if (candidateResults.some((art) => art.slug.toLowerCase() === extractedSlug)) return false;
    return true;
  }, [extractedSlug, currentArticleSlug, selectedSlugSet, candidateResults]);

  const totalOptionsCount = candidateResults.length + (showManualSlugOption ? 1 : 0);

  const safeActiveIndex = useMemo(() => {
    if (totalOptionsCount === 0) return -1;
    if (activeIndex >= 0 && activeIndex < totalOptionsCount) return activeIndex;
    return 0;
  }, [activeIndex, totalOptionsCount]);

  const openDropdown = useCallback(() => {
    if (!editable) return;
    const anchorEl = anchorRef.current;
    if (anchorEl) {
      setPos(computeDropdownPosition(anchorEl.getBoundingClientRect()));
      const rdxRoot = anchorEl.closest(".rdx-root") as HTMLElement | null;
      setPortalTarget(rdxRoot ?? document.body);
    }
    setOpen(true);
  }, [editable]);

  const closeDropdown = useCallback(() => {
    setOpen(false);
    setRemoteLoading(false);
  }, []);

  const buildItemsForSlugs = useCallback(
    (slugs: string[], extraRef?: RelatedArticleRef): RelatedArticleRef[] => {
      return slugs.map((slug) => {
        if (extraRef && extraRef.slug === slug) return extraRef;
        const live = articleBySlug.get(slug);
        if (live) return toRelatedRef(live);
        const stored = storedItemBySlug.get(slug);
        if (stored) return stored;
        return {
          slug,
          title: formatSlugFallback(slug),
        };
      });
    },
    [articleBySlug, storedItemBySlug],
  );

  const toggleArticle = useCallback(
    (art: Article) => {
      if (!editable) return;
      const slug = art.slug;
      const exists = selectedSlugSet.has(slug);
      const nextSlugs = exists
        ? relatedSlugs.filter((s) => s !== slug)
        : [...relatedSlugs, slug];
      const nextItems = buildItemsForSlugs(nextSlugs, exists ? undefined : toRelatedRef(art));
      onChangeRelated(nextSlugs, nextItems);
    },
    [editable, selectedSlugSet, relatedSlugs, buildItemsForSlugs, onChangeRelated],
  );

  const addManualSlug = useCallback(
    (slug: string) => {
      if (!editable) return;
      if (selectedSlugSet.has(slug)) return;
      const nextSlugs = [...relatedSlugs, slug];
      const manualRef: RelatedArticleRef = {
        slug,
        title: formatSlugFallback(slug),
      };
      const nextItems = buildItemsForSlugs(nextSlugs, manualRef);
      onChangeRelated(nextSlugs, nextItems);
      setQuery("");
      setActiveIndex(0);
    },
    [editable, selectedSlugSet, relatedSlugs, buildItemsForSlugs, onChangeRelated],
  );

  const removeSlug = useCallback(
    (slug: string) => {
      if (!editable) return;
      const nextSlugs = relatedSlugs.filter((s) => s !== slug);
      const nextItems = buildItemsForSlugs(nextSlugs);
      onChangeRelated(nextSlugs, nextItems);
    },
    [editable, relatedSlugs, buildItemsForSlugs, onChangeRelated],
  );

  const moveSlug = useCallback(
    (idx: number, direction: -1 | 1) => {
      if (!editable) return;
      const target = idx + direction;
      if (target < 0 || target >= relatedSlugs.length) return;
      const nextSlugs = [...relatedSlugs];
      [nextSlugs[idx], nextSlugs[target]] = [nextSlugs[target], nextSlugs[idx]];
      const nextItems = buildItemsForSlugs(nextSlugs);
      onChangeRelated(nextSlugs, nextItems);
    },
    [editable, relatedSlugs, buildItemsForSlugs, onChangeRelated],
  );

  // Scroll active dropdown item into view on keyboard navigation
  useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    const listEl = listRef.current;
    if (!listEl) return;
    const activeEl = listEl.querySelector<HTMLElement>(
      `[data-option-index="${safeActiveIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex]);

  // Keep portaled popover anchored on viewport resize, virtual keyboard, or ancestor scroll
  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = (event?: Event) => {
      if (
        event?.type === "scroll" &&
        event.target instanceof Node &&
        popoverRef.current?.contains(event.target)
      ) {
        return;
      }
      const anchorEl = anchorRef.current;
      if (!anchorEl) return;
      const rect = anchorEl.getBoundingClientRect();
      if (rect.bottom < -4 || rect.top > window.innerHeight + 4) {
        closeDropdown();
        return;
      }
      setPos(computeDropdownPosition(rect));
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    window.visualViewport?.addEventListener("resize", updatePosition);
    window.visualViewport?.addEventListener("scroll", updatePosition);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      window.visualViewport?.removeEventListener("resize", updatePosition);
      window.visualViewport?.removeEventListener("scroll", updatePosition);
    };
  }, [open, closeDropdown]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeDropdown();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [open, closeDropdown]);

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!editable) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        openDropdown();
        setActiveIndex(0);
        return;
      }
      if (totalOptionsCount > 0) {
        setActiveIndex((safeActiveIndex + 1) % totalOptionsCount);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openDropdown();
        setActiveIndex(Math.max(0, totalOptionsCount - 1));
        return;
      }
      if (totalOptionsCount > 0) {
        setActiveIndex((safeActiveIndex - 1 + totalOptionsCount) % totalOptionsCount);
      }
      return;
    }

    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        closeDropdown();
      }
      return;
    }

    if (e.key === "Tab") {
      if (open) closeDropdown();
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      if (!open) {
        openDropdown();
        return;
      }
      if (safeActiveIndex >= 0 && safeActiveIndex < candidateResults.length) {
        const picked = candidateResults[safeActiveIndex];
        if (picked) toggleArticle(picked);
        return;
      }
      if (showManualSlugOption && extractedSlug && safeActiveIndex === candidateResults.length) {
        addManualSlug(extractedSlug);
      }
    }
  };

  const resolvedSelected = useMemo(() => {
    return relatedSlugs.map((slug) => {
      const live = articleBySlug.get(slug);
      const stored = storedItemBySlug.get(slug);
      return {
        slug,
        title: live?.title ?? stored?.title ?? formatSlugFallback(slug),
        category: live?.category ?? stored?.category ?? "",
        coverImage: live?.coverImage || stored?.coverImage || "",
        publishedAt: live?.publishedAt ?? live?.updatedAt ?? stored?.publishedAt ?? null,
        status: live?.status ?? null,
        isManualUnmatched: !live && !stored,
      };
    });
  }, [relatedSlugs, articleBySlug, storedItemBySlug]);

  const hasSameCategorySuggestion = useMemo(() => {
    if (query.trim() || !currentCategory) return false;
    return candidateResults.some(
      (a) => a.category.toLowerCase() === currentCategory.toLowerCase(),
    );
  }, [query, currentCategory, candidateResults]);

  const popoverHeaderText = (() => {
    if (!query.trim()) {
      return hasSameCategorySuggestion && currentCategory
        ? `Rekomendasi · ${currentCategory}`
        : "Berita terbaru";
    }
    if (remoteLoading && candidateResults.length === 0) {
      return "Mencari berita...";
    }
    if (candidateResults.length > 0) {
      return `${candidateResults.length} berita ditemukan`;
    }
    return "Tidak ada berita cocok";
  })();

  const listMaxHeight = pos ? Math.max(130, pos.maxHeight - 40) : 280;

  return (
    <div className="rdx-related-editor">
      <div className="rdx-related-controls">
        <div className="rdx-field">
          <label htmlFor={`rel-title-${blockId}`} className="rdx-label">
            Judul Kotak
          </label>
          <input
            id={`rel-title-${blockId}`}
            type="text"
            className="rdx-input"
            disabled={!editable}
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Baca Juga"
          />
        </div>

        <div className="rdx-field">
          <div className="rdx-field-head">
            <label htmlFor={`rel-search-${blockId}`} className="rdx-label">
              Cari &amp; Tambah Berita
            </label>
            {relatedSlugs.length > 0 && (
              <span className="rdx-hint tabular">{relatedSlugs.length} dipilih</span>
            )}
          </div>

          <div ref={anchorRef} className="rdx-related-search-wrap">
            <div className="rdx-search">
              <span className="rdx-search-icon" aria-hidden="true">
                <IconSearch size={14} />
              </span>
              <input
                ref={inputRef}
                id={`rel-search-${blockId}`}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={open ? listboxId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={
                  open && safeActiveIndex >= 0
                    ? `${listboxId}-opt-${safeActiveIndex}`
                    : undefined
                }
                className="rdx-input"
                disabled={!editable}
                value={query}
                onFocus={() => openDropdown()}
                onClick={() => openDropdown()}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setActiveIndex(0);
                  if (next.trim().length < 2) {
                    setRemoteSearchResults([]);
                    setRemoteLoading(false);
                  }
                  if (!open) openDropdown();
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Cari judul berita, rubrik, atau tempel tautan..."
                autoComplete="off"
                spellCheck={false}
              />
              {editable && query && (
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs rdx-search-clear"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuery("");
                    setRemoteSearchResults([]);
                    setRemoteLoading(false);
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  aria-label="Bersihkan pencarian"
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Related Articles List */}
      {resolvedSelected.length === 0 ? (
        editable ? (
          <button
            type="button"
            className="rdx-related-empty"
            onClick={() => {
              inputRef.current?.focus();
              openDropdown();
            }}
          >
            <IconLink size={14} />
            <span>Belum ada berita dipilih. Klik untuk cari dan tambahkan ke Baca Juga.</span>
          </button>
        ) : (
          <div className="rdx-hint">Belum ada berita terkait.</div>
        )
      ) : (
        <div className="rdx-related-list" role="list" aria-label="Daftar berita Baca Juga">
          {resolvedSelected.map((item, idx) => (
            <div key={item.slug} className="rdx-related-row" role="listitem">
              <span className="rdx-related-order tabular" aria-hidden="true">
                {idx + 1}
              </span>

              <div className="rdx-related-thumb">
                {item.coverImage ? (
                  <StudioImage
                    src={item.coverImage}
                    alt={item.title}
                    className="rdx-related-thumb-img"
                    compact
                  />
                ) : (
                  <span className="rdx-related-thumb-empty" aria-hidden="true">
                    <IconLink size={13} />
                  </span>
                )}
              </div>

              <div className="rdx-related-main">
                <div className="rdx-related-title">{item.title}</div>
                <div className="rdx-related-meta">
                  {item.isManualUnmatched ? (
                    <span className="rdx-related-slug">/berita/{item.slug}</span>
                  ) : (
                    <>
                      {item.category && <span>{item.category}</span>}
                      {item.publishedAt && (
                        <>
                          {item.category && <span aria-hidden="true">·</span>}
                          <span className="tabular">{formatShortDateWib(item.publishedAt)}</span>
                        </>
                      )}
                      {item.status && item.status !== "PUBLISHED" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="rdx-related-status-warn">
                            {STATUS_LABELS[item.status] ?? item.status}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>

              {editable && (
                <div className="rdx-related-actions">
                  {resolvedSelected.length > 1 && (
                    <>
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                        disabled={idx === 0}
                        onClick={() => moveSlug(idx, -1)}
                        title="Naikkan urutan"
                        aria-label={`Naikkan urutan ${item.title}`}
                      >
                        <IconArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm"
                        disabled={idx === resolvedSelected.length - 1}
                        onClick={() => moveSlug(idx, 1)}
                        title="Turunkan urutan"
                        aria-label={`Turunkan urutan ${item.title}`}
                      >
                        <IconArrowDown size={13} />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                    onClick={() => removeSlug(item.slug)}
                    title="Hapus dari Baca Juga"
                    aria-label={`Hapus ${item.title} dari Baca Juga`}
                  >
                    <IconClose size={13} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Portaled Floating Search & Multi-Add Popover */}
      {open &&
        pos &&
        portalTarget &&
        createPortal(
          <div
            ref={popoverRef}
            className="rdx-related-popover"
            data-placement={pos.placement}
            style={{
              position: "fixed",
              left: `${pos.left}px`,
              width: `${pos.width}px`,
              top: pos.top !== undefined ? `${pos.top}px` : undefined,
              bottom: pos.bottom !== undefined ? `${pos.bottom}px` : undefined,
            }}
          >
            <div className="rdx-related-pop-head">
              <span className="rdx-related-pop-label">{popoverHeaderText}</span>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                onMouseDown={(e) => e.preventDefault()}
                onClick={closeDropdown}
              >
                Selesai
              </button>
            </div>

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-label="Hasil pencarian berita"
              className="rdx-related-pop-list"
              style={{ maxHeight: `${listMaxHeight}px` }}
            >
              {remoteLoading && candidateResults.length === 0 ? (
                <div className="rdx-related-pop-loading" aria-busy="true">
                  {[0, 1, 2].map((n) => (
                    <div key={n} className="rdx-related-skel-row">
                      <div className="rdx-skel" style={{ width: 48, height: 32, borderRadius: 5, flexShrink: 0 }} />
                      <div style={{ flex: 1, display: "grid", gap: 6 }}>
                        <div className="rdx-skel" style={{ width: "82%", height: 12 }} />
                        <div className="rdx-skel" style={{ width: "42%", height: 10 }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : candidateResults.length === 0 && !showManualSlugOption ? (
                <div className="rdx-related-pop-empty">
                  {query.trim()
                    ? `Tidak ditemukan berita untuk "${query.trim()}".`
                    : "Belum ada berita lain yang tersedia."}
                </div>
              ) : (
                <>
                  {candidateResults.map((art, idx) => {
                    const isAdded = selectedSlugSet.has(art.slug);
                    const isActive = idx === safeActiveIndex;
                    return (
                      <button
                        key={art.id}
                        id={`${listboxId}-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isAdded}
                        data-option-index={idx}
                        data-active={isActive ? "true" : undefined}
                        data-added={isAdded ? "true" : undefined}
                        className="rdx-related-option"
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => toggleArticle(art)}
                      >
                        <div className="rdx-related-thumb">
                          {art.coverImage ? (
                            <StudioImage
                              src={art.coverImage}
                              alt={art.title}
                              className="rdx-related-thumb-img"
                              compact
                            />
                          ) : (
                            <span className="rdx-related-thumb-empty" aria-hidden="true">
                              <IconLink size={13} />
                            </span>
                          )}
                        </div>

                        <div className="rdx-related-main">
                          <div className="rdx-related-option-title">{art.title}</div>
                          <div className="rdx-related-meta">
                            <span>{art.category}</span>
                            {(art.publishedAt || art.updatedAt) && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular">
                                  {formatShortDateWib(art.publishedAt ?? art.updatedAt)}
                                </span>
                              </>
                            )}
                            {art.status !== "PUBLISHED" && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="rdx-related-status-warn">
                                  {STATUS_LABELS[art.status] ?? art.status}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <span
                          className="rdx-related-option-pill"
                          data-added={isAdded ? "true" : undefined}
                        >
                          {isAdded ? (
                            <>
                              <IconCheck size={12} />
                              <span>Ditambahkan</span>
                            </>
                          ) : (
                            <>
                              <IconPlus size={12} />
                              <span>Tambah</span>
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}

                  {showManualSlugOption && extractedSlug && (
                    <button
                      id={`${listboxId}-opt-${candidateResults.length}`}
                      type="button"
                      role="option"
                      aria-selected={false}
                      data-option-index={candidateResults.length}
                      data-active={safeActiveIndex === candidateResults.length ? "true" : undefined}
                      className="rdx-related-option rdx-related-option-manual"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(candidateResults.length)}
                      onClick={() => addManualSlug(extractedSlug)}
                    >
                      <div className="rdx-related-thumb">
                        <span className="rdx-related-thumb-empty" aria-hidden="true">
                          <IconLink size={13} />
                        </span>
                      </div>
                      <div className="rdx-related-main">
                        <div className="rdx-related-option-title">
                          Tambah tautan manual &ldquo;{extractedSlug}&rdquo;
                        </div>
                        <div className="rdx-related-meta">
                          <span>/berita/{extractedSlug}</span>
                        </div>
                      </div>
                      <span className="rdx-related-option-pill">
                        <IconPlus size={12} />
                        <span>Tambah</span>
                      </span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>,
          portalTarget,
        )}
    </div>
  );
}
