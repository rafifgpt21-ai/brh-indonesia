import {
  getVideoEmbedUrl,
  sanitizeRichHtml,
} from "@/lib/article-blocks";
import { slugify } from "@/lib/format";
import type { ArticleBlock } from "@/lib/news-types";
import {
  IconArrowUpRight,
  IconLink,
  IconMessageCircle,
  IconPdf,
} from "./Icons";

export interface ContentHeading {
  id: string;
  text: string;
}

export function extractHeadings(content: string): ContentHeading[] {
  const headings: ContentHeading[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      if (text) {
        headings.push({
          id: slugify(text) || `bagian-${headings.length + 1}`,
          text,
        });
      }
    }
  }
  return headings;
}

interface ArticleContentProps {
  content: string;
  blocks?: ArticleBlock[];
  previewUrls?: Record<string, string>;
  scale?: "sm" | "md" | "lg";
}

export function ArticleContent({
  content,
  blocks,
  previewUrls,
  scale = "md",
}: ArticleContentProps) {
  if (blocks && blocks.length > 0) {
    return (
      <div className="article-prose article-blocks-flow" data-scale={scale}>
        {blocks.map((block) => {
          if (block.type === "text") {
            const safeHtml = sanitizeRichHtml(block.content);
            if (!safeHtml.trim()) return null;
            return (
              <div
                key={block.id}
                className="article-rich-text"
                dangerouslySetInnerHTML={{ __html: safeHtml }}
              />
            );
          }

          if (block.type === "quote") {
            if (!block.content.trim()) return null;
            return (
              <figure key={block.id} className="editorial-pullquote">
                <blockquote>&ldquo;{block.content.trim()}&rdquo;</blockquote>
                {(block.title || block.caption) && (
                  <figcaption className="editorial-pullquote-cite">
                    {block.title && <strong>{block.title}</strong>}
                    {block.title && block.caption && <span> · </span>}
                    {block.caption && <span>{block.caption}</span>}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === "callout") {
            const safeHtml = sanitizeRichHtml(block.content);
            if (!block.title?.trim() && !safeHtml.trim()) return null;
            return (
              <aside
                key={block.id}
                className="editorial-callout"
                data-tone={block.tone ?? "neutral"}
              >
                {block.title && <h3 className="editorial-callout-title">{block.title}</h3>}
                {safeHtml.trim() && (
                  <div
                    className="editorial-callout-body"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                )}
              </aside>
            );
          }

          if (block.type === "image") {
            const src = previewUrls?.[block.id] || block.url;
            if (!src) return null;
            return (
              <figure key={block.id} className="article-inline-figure">
                {block.title && <h3 className="article-inline-media-title">{block.title}</h3>}
                <div className="article-inline-img-frame">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={block.caption || block.title || "Foto berita"}
                    className="article-inline-img"
                    loading="lazy"
                  />
                </div>
                {(block.caption || block.credit) && (
                  <figcaption className="article-figcaption">
                    <span>{block.caption}</span>
                    {block.credit && <span>{block.credit}</span>}
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === "video") {
            const embed = getVideoEmbedUrl(block.url);
            if (!embed) return null;
            return (
              <figure key={block.id} className="article-inline-figure">
                {block.title && <h3 className="article-inline-media-title">{block.title}</h3>}
                <div className="video-embed-frame">
                  <iframe
                    src={embed}
                    title={block.title || "Video berita"}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
                {block.caption && (
                  <figcaption className="article-figcaption">
                    <span>{block.caption}</span>
                  </figcaption>
                )}
              </figure>
            );
          }

          if (block.type === "pdf") {
            const pdfUrl = previewUrls?.[block.id] || block.url;
            if (!pdfUrl) return null;
            return (
              <div key={block.id} className="article-embed-card-wrap">
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="article-resource-card"
                >
                  <span className="article-resource-icon">
                    <IconPdf size={19} />
                  </span>
                  <span className="article-resource-copy">
                    <strong>{block.title || "Buka Dokumen PDF"}</strong>
                    <span>{block.caption || "Dokumen lampiran redaksi · Format PDF"}</span>
                  </span>
                  <IconArrowUpRight size={16} />
                </a>
              </div>
            );
          }

          if (block.type === "link") {
            if (!block.url) return null;
            return (
              <div key={block.id} className="article-embed-card-wrap">
                <a
                  href={block.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="article-resource-card"
                >
                  <span className="article-resource-icon">
                    <IconLink size={18} />
                  </span>
                  <span className="article-resource-copy">
                    <strong>{block.title || block.url}</strong>
                    <span>{block.caption || block.url}</span>
                  </span>
                  <IconArrowUpRight size={16} />
                </a>
              </div>
            );
          }

          if (block.type === "contact") {
            const digits = block.content.replace(/[^\d]/g, "");
            if (!digits) return null;
            const waUrl = `https://wa.me/${digits}${
              block.caption ? `?text=${encodeURIComponent(block.caption)}` : ""
            }`;
            return (
              <div key={block.id} className="article-embed-card-wrap">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="article-wa-card"
                >
                  <span className="article-wa-icon">
                    <IconMessageCircle size={18} />
                  </span>
                  <span className="article-resource-copy">
                    <strong>{block.title || "Hubungi Redaksi via WhatsApp"}</strong>
                    <span>{block.caption || `WhatsApp +${digits}`}</span>
                  </span>
                  <IconArrowUpRight size={16} />
                </a>
              </div>
            );
          }

          return null;
        })}
      </div>
    );
  }

  // Fallback for legacy markdown content
  const legacyBlocks = content
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  return (
    <div className="article-prose" data-scale={scale}>
      {legacyBlocks.map((block, index) => {
        if (block.startsWith("## ")) {
          const text = block.slice(3).trim();
          const id = slugify(text) || `bagian-${index}`;
          return (
            <h2 key={index} id={id}>
              {text}
            </h2>
          );
        }

        if (block.startsWith("### ")) {
          return <h3 key={index}>{block.slice(4).trim()}</h3>;
        }

        if (block.startsWith("> ")) {
          const quote = block
            .split(/\r?\n/)
            .map((line) => line.replace(/^>\s?/, ""))
            .join(" ");
          return <blockquote key={index}>{quote}</blockquote>;
        }

        const lines = block.split(/\r?\n/).map((line) => line.trim());
        if (lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) {
          return (
            <ul key={index}>
              {lines.map((line, liIdx) => (
                <li key={liIdx}>{line.slice(2).trim()}</li>
              ))}
            </ul>
          );
        }

        return <p key={index}>{block}</p>;
      })}
    </div>
  );
}
