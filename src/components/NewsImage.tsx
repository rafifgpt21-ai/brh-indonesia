import Image from "next/image";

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
  const safeSrc = src?.trim() || "/api/media/placeholders/jakarta-transit.jpg";
  const isInline =
    safeSrc.startsWith("data:") ||
    safeSrc.startsWith("blob:") ||
    safeSrc.startsWith("/api/media/");
  const imgStyle = objectPosition ? { objectPosition } : undefined;

  if (isInline) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={safeSrc}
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
      src={safeSrc}
      alt={alt}
      fill
      preload={priority}
      sizes={sizes}
      className={className}
      style={imgStyle}
    />
  );
}
