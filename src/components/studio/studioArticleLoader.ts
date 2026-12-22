"use client";

import type { Article, ArticleRevisionItem, EditorialNote } from "@/lib/news-types";
import {
  fetchStudioCached,
  getStudioCache,
  invalidateStudioCache,
  setStudioCache,
} from "./studioDataCache";

export interface ComposerArticleBundle {
  article: Article;
  notes: EditorialNote[];
  revisions?: ArticleRevisionItem[];
}

const COMPOSER_BUNDLE_FRESH_TTL_MS = 45_000;

export function composerBundleCacheKey(articleId: string): string {
  return `article:composer:${articleId}`;
}

export function getCachedComposerBundle(
  articleId: string,
  freshTtlMs = COMPOSER_BUNDLE_FRESH_TTL_MS,
): { data: ComposerArticleBundle; fresh: boolean } | null {
  return getStudioCache<ComposerArticleBundle>(composerBundleCacheKey(articleId), freshTtlMs);
}

export function seedComposerBundleCache(
  articleId: string,
  bundle: ComposerArticleBundle,
): void {
  setStudioCache(composerBundleCacheKey(articleId), bundle);
}

export function invalidateComposerBundleCache(articleId: string): void {
  invalidateStudioCache(composerBundleCacheKey(articleId));
  invalidateStudioCache(`article:revisions:${articleId}`);
}

/**
 * Fetches full article body + editorial notes + lightweight revision summaries
 * in a SINGLE 1-RTT API request with in-flight deduplication and SWR caching.
 */
export async function fetchComposerArticleBundle(
  articleId: string,
  options?: { force?: boolean; freshTtlMs?: number },
): Promise<ComposerArticleBundle | null> {
  try {
    return await fetchStudioCached<ComposerArticleBundle>(
      composerBundleCacheKey(articleId),
      async () => {
        const res = await fetch(
          `/api/articles/${encodeURIComponent(articleId)}?includeRevisions=1`,
        );
        const data = (await res.json()) as {
          ok?: boolean;
          article?: Article;
          notes?: EditorialNote[];
          revisions?: ArticleRevisionItem[];
        };
        if (!res.ok || !data.ok || !data.article) {
          throw new Error("Failed to load article bundle");
        }
        return {
          article: { ...data.article, bodyLoaded: true },
          notes: Array.isArray(data.notes) ? data.notes : [],
          revisions: Array.isArray(data.revisions) ? data.revisions : undefined,
        };
      },
      {
        freshTtlMs: options?.freshTtlMs ?? COMPOSER_BUNDLE_FRESH_TTL_MS,
        force: options?.force,
      },
    );
  } catch {
    return null;
  }
}

let composerChunksPromise: Promise<unknown> | null = null;
let richTextChunkPromise: Promise<unknown> | null = null;

/**
 * Warms both ArticleComposer and TipTap/RichTextBlockEditor static JS chunks in
 * parallel (0 server/DB requests) so opening an article never suffers a 2-stage
 * chunk waterfall. Respects browser Save-Data mode for hover preloading.
 */
export function preloadComposerChunks(respectSaveData = true): void {
  if (typeof window === "undefined") return;
  if (respectSaveData) {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
  }
  if (!composerChunksPromise) {
    composerChunksPromise = Promise.all([
      import("./ArticleComposer"),
      import("./RichTextBlockEditor"),
    ]).catch(() => {
      composerChunksPromise = null;
    });
  }
}

/**
 * Unconditionally starts loading TipTap/RichTextBlockEditor when ArticleComposer
 * is already opening, running in parallel with article hydration rather than
 * waiting until `bodyLoading` finishes.
 */
export function preloadRichTextEditorChunk(): void {
  if (typeof window === "undefined") return;
  if (!richTextChunkPromise) {
    richTextChunkPromise = import("./RichTextBlockEditor").catch(() => {
      richTextChunkPromise = null;
    });
  }
}
