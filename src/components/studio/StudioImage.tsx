"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { IconImage } from "@/components/Icons";
import { resolvePublicMediaUrl } from "@/lib/media-url";

interface StudioImageProps {
  src?: string | null;
  /** Optional local blob/preview URL shown seamlessly while the newly saved remote URL loads. */
  fallbackSrc?: string | null;
  alt: string;
  className?: string;
  emptyLabel?: string;
  compact?: boolean;
  eager?: boolean;
  style?: CSSProperties;
}

const RETRY_DELAYS_MS = [450, 1100, 2200, 3500];

function isLocalDataOrBlob(url: string): boolean {
  return url.startsWith("blob:") || url.startsWith("data:");
}

function appendRetryParam(url: string, attempt: number): string {
  if (attempt <= 0 || isLocalDataOrBlob(url)) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}_retry=${attempt}`;
}

/**
 * Resilient client-side media frame for Redaksi workspace.
 * - Supports seamless `fallbackSrc` handoff (e.g. local blob preview right after saving a draft)
 *   so newly uploaded photos never flicker or vanish while the remote R2 URL becomes ready.
 * - Automatically retries transient remote image load failures with backoff before showing
 *   a calm matte placeholder.
 */
export function StudioImage({
  src,
  fallbackSrc,
  alt,
  className = "rdx-img",
  emptyLabel = "Belum ada foto",
  compact = false,
  eager = false,
  style,
}: StudioImageProps) {
  const rawClean = src?.trim() || "";
  const cleanSrc = rawClean ? resolvePublicMediaUrl(rawClean) : "";
  const cleanFallback = fallbackSrc?.trim() || "";
  const useFallbackHandoff = Boolean(
    cleanFallback && cleanSrc && cleanFallback !== cleanSrc && !isLocalDataOrBlob(cleanSrc),
  );

  // Track retry & loaded state keyed to `cleanSrc` so changing `src` resets cleanly without stale failures
  const [loadState, setLoadState] = useState<{
    src: string;
    attempt: number;
    failed: boolean;
    remoteReady: boolean;
  }>({
    src: cleanSrc,
    attempt: 0,
    failed: false,
    remoteReady: !useFallbackHandoff,
  });

  const activeState =
    loadState.src === cleanSrc
      ? loadState
      : {
          src: cleanSrc,
          attempt: 0,
          failed: false,
          remoteReady: !useFallbackHandoff,
        };

  // When a local blob `fallbackSrc` is keeping the preview visible, silently preload `cleanSrc`
  // with backoff retries and switch over ONLY once the remote image loads cleanly.
  useEffect(() => {
    if (!useFallbackHandoff || !cleanSrc || activeState.remoteReady) return;
    let cancelled = false;
    let timerId: number | null = null;

    const tryPreload = (attempt: number) => {
      if (cancelled) return;
      const probe = new Image();
      probe.decoding = "async";
      probe.onload = () => {
        if (cancelled) return;
        setLoadState({
          src: cleanSrc,
          attempt,
          failed: false,
          remoteReady: true,
        });
      };
      probe.onerror = () => {
        if (cancelled) return;
        if (attempt < RETRY_DELAYS_MS.length) {
          timerId = window.setTimeout(() => {
            tryPreload(attempt + 1);
          }, RETRY_DELAYS_MS[attempt]);
        }
        // Keep displaying `fallbackSrc` cleanly if remote still isn't ready
      };
      probe.src = appendRetryParam(cleanSrc, attempt);
    };

    tryPreload(0);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [useFallbackHandoff, cleanSrc, activeState.remoteReady]);

  // Automatic retry for direct remote images without a local fallbackSrc
  useEffect(() => {
    if (useFallbackHandoff || !cleanSrc || isLocalDataOrBlob(cleanSrc)) return;
    if (!activeState.failed) return;
    if (activeState.attempt >= RETRY_DELAYS_MS.length) return;

    const delay = RETRY_DELAYS_MS[activeState.attempt];
    const timerId = window.setTimeout(() => {
      setLoadState((prev) =>
        prev.src === cleanSrc
          ? { ...prev, attempt: prev.attempt + 1, failed: false }
          : { src: cleanSrc, attempt: 1, failed: false, remoteReady: true },
      );
    }, delay);

    return () => window.clearTimeout(timerId);
  }, [useFallbackHandoff, cleanSrc, activeState.failed, activeState.attempt]);

  const effectiveUrl =
    useFallbackHandoff && !activeState.remoteReady
      ? cleanFallback
      : appendRetryParam(cleanSrc, activeState.attempt);

  const permanentlyFailed =
    !effectiveUrl ||
    (!useFallbackHandoff &&
      activeState.failed &&
      (isLocalDataOrBlob(cleanSrc) || activeState.attempt >= RETRY_DELAYS_MS.length));

  if (permanentlyFailed) {
    return (
      <div className="rdx-img-fallback" data-compact={compact ? "true" : undefined} aria-label={alt}>
        <IconImage size={compact ? 15 : 20} />
        {!compact && <span>{emptyLabel}</span>}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={effectiveUrl}
      alt={alt}
      className={className}
      style={style}
      loading={eager || isLocalDataOrBlob(effectiveUrl) ? "eager" : "lazy"}
      decoding="async"
      onError={() => {
        if (useFallbackHandoff && !activeState.remoteReady) {
          // Fallback blob itself failed (e.g., revoked) -> let remote URL render directly
          setLoadState({
            src: cleanSrc,
            attempt: 0,
            failed: false,
            remoteReady: true,
          });
          return;
        }
        setLoadState({
          src: cleanSrc,
          attempt: activeState.attempt,
          failed: true,
          remoteReady: true,
        });
      }}
    />
  );
}
