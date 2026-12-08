import Image from "next/image";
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

  const content = (
    <span className="brand-wordmark" data-compact={compact ? "true" : undefined}>
      <Image
        src="/brand/brh-mark.png"
        alt="BRH"
        width={markWidth}
        height={markHeight}
        preload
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
