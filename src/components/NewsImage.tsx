import Image from "next/image";

interface NewsImageProps {
  src: string;
  alt: string;
  priority?: boolean;
  sizes?: string;
  className?: string;
}

export function NewsImage({
  src,
  alt,
  priority = false,
  sizes = "(max-width: 768px) 100vw, 50vw",
  className = "media-img",
}: NewsImageProps) {
  const isInline =
    src.startsWith("data:") ||
    src.startsWith("blob:") ||
    src.startsWith("/api/media/");

  if (isInline) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt} className={className} />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      preload={priority}
      sizes={sizes}
      className={className}
    />
  );
}
