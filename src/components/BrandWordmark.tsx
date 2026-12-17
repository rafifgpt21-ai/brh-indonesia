import { SmartLink } from "./SmartLink";

interface BrandWordmarkProps {
  href?: string;
  suffix?: string;
  compact?: boolean;
  onClick?: () => void;
}

export function BrandWordmark({
  href = "/",
  suffix = "Indonesia",
  compact = false,
  onClick,
}: BrandWordmarkProps) {
  const markHeight = compact ? 24 : 30;
  const markWidth = Math.round(markHeight * (988 / 332));

  // Uses pre-sized 7.9 KB Retina 3x WebP static asset -> 0 Vercel Image Optimization transforms
  const content = (
    <span className="brand-wordmark" data-compact={compact ? "true" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/brh-mark-nav.webp"
        alt="BRH"
        width={markWidth}
        height={markHeight}
        decoding="async"
        fetchPriority="high"
        className="brand-mark-img"
      />
      {!compact && <span className="brand-wordmark-text">{suffix}</span>}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="brand-link"
        style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}
        aria-label={`BRH ${suffix} — Beranda`}
      >
        {content}
      </button>
    );
  }

  if (!href) return content;

  return (
    <SmartLink href={href} className="brand-link" aria-label={`BRH ${suffix} — Beranda`}>
      {content}
    </SmartLink>
  );
}
