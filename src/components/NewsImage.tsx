import Image from "next/image";
import {
  resolvePublicMediaUrl,
  shouldBypassNextImageOptimizer,
} from "@/lib/media-url";

interface NewsImageProps {
  src: string;
  alt: string;
  priority?: boolean;
  sizes?: string;
  className?: string;
  objectPosition?: string;
}

export function NewsImage({
  src,
  alt,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
  className = "media-img",
  objectPosition,
}: NewsImageProps) {
  const resolvedSrc = resolvePublicMediaUrl(src);
  const imgStyle = objectPosition ? { objectPosition } : undefined;

  if (shouldBypassNextImageOptimizer(resolvedSrc)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resolvedSrc}
        alt={alt}
        className={className}
        style={imgStyle}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
      />
    );
  }

  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      fill
      preload={priority}
      sizes={sizes}
      className={className}
      style={imgStyle}
    />
  );
}
