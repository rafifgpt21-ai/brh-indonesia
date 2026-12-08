"use client";

import { useState } from "react";
import { IconImage } from "@/components/Icons";

interface StudioImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  emptyLabel?: string;
  compact?: boolean;
}

/**
 * Resilient client-side media frame for Redaksi workspace.
 * Never renders a broken browser image icon; degrades to a calm matte placeholder.
 */
export function StudioImage({
  src,
  alt,
  className = "rdx-img",
  emptyLabel = "Belum ada foto",
  compact = false,
}: StudioImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const cleanSrc = src?.trim() || "";
  const isBroken = !cleanSrc || failedSrc === cleanSrc;

  if (isBroken) {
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
      src={cleanSrc}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(cleanSrc)}
    />
  );
}
