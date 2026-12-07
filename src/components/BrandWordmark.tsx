import Image from "next/image";
import Link from "next/link";

interface BrandWordmarkProps {
  href?: string;
  suffix?: string;
  compact?: boolean;
}

export function BrandWordmark({
  href = "/",
  suffix = "Indonesia",
  compact = false,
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

  if (!href) return content;

  return (
    <Link href={href} className="brand-link" aria-label={`BRH ${suffix} — Beranda`}>
      {content}
    </Link>
  );
}
