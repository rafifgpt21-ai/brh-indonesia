"use client";

import { useCallback, useEffect, useRef } from "react";
import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";

const PREFETCH_TTL_MS = 60_000;
const MAX_PREFETCH_ENTRIES = 80;
const HOVER_INTENT_MS = 65;

const prefetchedUrls = new Map<string, number>();

const SKIP_PREFETCH_EXT_RE =
  /\.(xml|json|txt|rss|png|jpe?g|webp|avif|gif|svg|ico|pdf|csv)$/i;

function canAutoPrefetchNetwork(): boolean {
  if (typeof navigator === "undefined") return true;
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (!conn) return true;
  if (conn.saveData) return false;
  if (conn.effectiveType === "slow-2g" || conn.effectiveType === "2g") return false;
  return true;
}

function shouldPrefetchHref(href: string): boolean {
  if (!href || !href.startsWith("/") || href.startsWith("//")) return false;
  if (href.startsWith("/api/")) return false;
  const pathOnly = href.split(/[?#]/)[0] ?? "";
  if (SKIP_PREFETCH_EXT_RE.test(pathOnly)) return false;
  return true;
}

function resolveHrefString(href: LinkProps["href"]): string {
  if (typeof href === "string") return href;
  const pathname = href.pathname ?? "";
  const query =
    typeof href.query === "string"
      ? href.query
      : href.query
        ? new URLSearchParams(
            Object.entries(href.query).reduce<Record<string, string>>((acc, [k, v]) => {
              if (v !== undefined && v !== null) acc[k] = String(v);
              return acc;
            }, {}),
          ).toString()
        : "";
  return query ? `${pathname}?${query}` : pathname;
}

function markPrefetched(url: string): boolean {
  const now = Date.now();
  const prev = prefetchedUrls.get(url);
  if (prev && now - prev < PREFETCH_TTL_MS) return false;

  if (prefetchedUrls.size >= MAX_PREFETCH_ENTRIES) {
    const oldestKey = prefetchedUrls.keys().next().value;
    if (oldestKey !== undefined) prefetchedUrls.delete(oldestKey);
  }
  prefetchedUrls.set(url, now);
  return true;
}

export type SmartLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> &
  React.RefAttributes<HTMLAnchorElement> &
  LinkProps & {
    /**
     * Server-light prefetching strategy (default: "intent").
     * - "intent": disables Next.js eager viewport prefetch storm (`prefetch={false}`),
     *   and warms RSC payload ONLY on real user intent (65ms hover, keyboard focus, or touchstart).
     * - "none": never prefetches (use for auth/heavy/external/RSS routes).
     */
    prefetchStrategy?: "intent" | "none";
  };

export function SmartLink({
  href,
  prefetch = false,
  prefetchStrategy = "intent",
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onTouchStart,
  target,
  ...rest
}: SmartLinkProps) {
  const router = useRouter();
  const hoverTimerRef = useRef<number | null>(null);
  const hrefStr = resolveHrefString(href);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearHoverTimer, [clearHoverTimer]);

  const triggerPrefetch = useCallback(() => {
    if (prefetchStrategy === "none") return;
    if (target === "_blank") return;
    if (!shouldPrefetchHref(hrefStr)) return;
    if (!canAutoPrefetchNetwork()) return;
    if (typeof window !== "undefined") {
      const current = `${window.location.pathname}${window.location.search}`;
      if (hrefStr === current) return;
    }
    if (!markPrefetched(hrefStr)) return;
    router.prefetch(hrefStr);
  }, [hrefStr, prefetchStrategy, router, target]);

  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      onMouseEnter?.(e);
      if (prefetchStrategy === "none" || target === "_blank") return;
      clearHoverTimer();
      hoverTimerRef.current = window.setTimeout(() => {
        hoverTimerRef.current = null;
        triggerPrefetch();
      }, HOVER_INTENT_MS);
    },
    [clearHoverTimer, onMouseEnter, prefetchStrategy, target, triggerPrefetch],
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      clearHoverTimer();
      onMouseLeave?.(e);
    },
    [clearHoverTimer, onMouseLeave],
  );

  const handleFocus = useCallback(
    (e: React.FocusEvent<HTMLAnchorElement>) => {
      onFocus?.(e);
      triggerPrefetch();
    },
    [onFocus, triggerPrefetch],
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLAnchorElement>) => {
      onTouchStart?.(e);
      triggerPrefetch();
    },
    [onTouchStart, triggerPrefetch],
  );

  return (
    <Link
      href={href}
      prefetch={prefetch}
      target={target}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onTouchStart={handleTouchStart}
      {...rest}
    />
  );
}
