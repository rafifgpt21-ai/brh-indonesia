"use client";

import { Fragment, useState } from "react";
import { SmartLink as Link } from "./SmartLink";
import {
  detectSocialPlatform,
  getVideoEmbedUrl,
  sanitizeRichHtml,
} from "@/lib/article-blocks";
import { slugify } from "@/lib/format";
import { resolvePublicMediaUrl } from "@/lib/media-url";
import type { AdCampaignItem, ArticleBlock } from "@/lib/news-types";
import {
  IconArrowUpRight,
  IconLink,
  IconMessageCircle,
  IconPdf,
  IconShare,
  IconVolume,
} from "./Icons";
import { AdSlotBanner, PollBlockWidget, QuoteCardModal } from "./ReaderWidgets";

export interface ContentHeading {
  id: string;
  text: string;
}

export function extractHeadingsFromBlocks(blocks: ArticleBlock[], fallbackContent = ""): ContentHeading[] {
  const headings: ContentHeading[] = [];
  if (blocks.length > 0) {
    for (const block of blocks) {
      if (block.type !== "text") continue;
      const matches = block.content.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi);
      for (const m of matches) {
        const text = m[1].replace(/<[^>]+>/g, "").trim();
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
  for (const rawLine of fallbackContent.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("## ")) {
      const text = line.slice(3).trim();
      if (text) headings.push({ id: slugify(text) || `bagian-${headings.length + 1}`, text });
    }
  }
  return headings;
}

function injectHeadingIds(html: string): string {
  let idx = 0;
  return html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/gi, (_full, attrs, inner) => {
    idx += 1;
    const text = String(inner).replace(/<[^>]+>/g, "").trim();
    const id = slugify(text) || `bagian-${idx}`;
    return `<h2 id="${id}"${attrs}>${inner}</h2>`;
  });
}

function GalleryBlockView({ block }: { block: ArticleBlock }) {
  const items = block.items ?? [];
  const [idx, setIdx] = useState(0);
  if (items.length === 0) return null;
  const current = items[Math.min(idx, items.length - 1)];

  return (
    <figure className="gallery-block">
      <div className="gallery-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvePublicMediaUrl(current.url)}
          alt={current.caption || block.title || "Galeri foto"}
          loading="lazy"
          decoding="async"
        />
      </div>
      <figcaption className="gallery-controls">
        <div style={{ minWidth: 0 }}>
          {block.title && <strong style={{ display: "block", fontSize: 13 }}>{block.title}</strong>}
          <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>
            {current.caption || "Foto liputan"}
            {current.credit ? ` · ${current.credit}` : ""}
          </span>
        </div>
        {items.length > 1 && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <button
              type="button"
              className="btn-raised btn-compact"
              onClick={() => setIdx((p) => (p - 1 + items.length) % items.length)}
              aria-label="Foto sebelumnya"
            >
              ←
            </button>
            <span className="tabular" style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {idx + 1}/{items.length}
            </span>
            <button
              type="button"
              className="btn-raised btn-compact"
              onClick={() => setIdx((p) => (p + 1) % items.length)}
              aria-label="Foto berikutnya"
            >
              →
            </button>
          </div>
        )}
      </figcaption>
    </figure>
  );
}

function ComparisonBlockView({ block }: { block: ArticleBlock }) {
  const [pos, setPos] = useState(50);
  if (!block.url || !block.secondaryUrl) return null;

  return (
    <figure className="comparison-block">
      {block.title && <h3 className="article-inline-media-title">{block.title}</h3>}
      <div className="comparison-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvePublicMediaUrl(block.secondaryUrl)}
          alt={block.secondaryCaption || "Sesudah"}
          loading="lazy"
          decoding="async"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolvePublicMediaUrl(block.url)}
          alt={block.caption || "Sebelum"}
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
          loading="lazy"
          decoding="async"
        />
        <div className="comparison-divider" style={{ left: `${pos}%` }} aria-hidden="true" />
      </div>
      <input
        type="range"
        min={5}
        max={95}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        className="comparison-range"
        aria-label="Geser perbandingan sebelum dan sesudah"
      />
      <figcaption className="article-figcaption">
        <span>
          Kiri: {block.caption || "Sebelum"} · Kanan: {block.secondaryCaption || "Sesudah"}
        </span>
        {block.credit && <span>{block.credit}</span>}
      </figcaption>
    </figure>
  );
}

function ChartBlockView({ block }: { block: ArticleBlock }) {
  const data = block.chartData ?? [];
  if (data.length === 0) return null;
  const max = Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const unit = block.chartUnit ?? "";

  return (
    <figure className="chart-block">
      {block.title && <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 600 }}>{block.title}</h3>}
      {block.chartType === "table" ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--seam-strong)", textAlign: "left" }}>
                <th style={{ padding: "8px 6px" }}>Kategori</th>
                <th style={{ padding: "8px 6px", textAlign: "right" }}>Nilai</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d, i) => (
                <tr key={i} style={{ borderBottom: "1px solid var(--seam)" }}>
                  <td style={{ padding: "8px 6px" }}>{d.label}</td>
                  <td style={{ padding: "8px 6px", textAlign: "right", fontWeight: 600 }} className="tabular">
                    {d.value}
                    {unit}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div>
          {data.map((d, i) => (
            <div key={i} className="chart-bar-row">
              <span style={{ color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis" }}>
                {d.label}
              </span>
              <div className="chart-bar-track">
                <div
                  className="chart-bar-fill"
                  style={{ width: `${Math.max(4, Math.round((Math.abs(d.value) / max) * 100))}%` }}
                />
              </div>
              <strong className="tabular" style={{ fontSize: 13 }}>
                {d.value}
                {unit}
              </strong>
            </div>
          ))}
        </div>
      )}
      {block.caption && (
        <figcaption style={{ marginTop: 10, fontSize: 12, color: "var(--text-muted)" }}>
          {block.caption}
        </figcaption>
      )}
    </figure>
  );
}

interface ArticleContentProps {
  content: string;
  blocks?: ArticleBlock[];
  previewUrls?: Record<string, string>;
  scale?: "sm" | "md" | "lg";
  articleTitle?: string;
  inArticleAd?: AdCampaignItem | null;
}

export function ArticleContent({
  content,
  blocks,
  previewUrls,
  scale = "md",
  articleTitle = "BRH Indonesia",
  inArticleAd = null,
}: ArticleContentProps) {
  const [quoteModal, setQuoteModal] = useState<{ quote: string; source?: string } | null>(null);

  if (blocks && blocks.length > 0) {
    return (
      <>
        <div className="article-prose article-blocks-flow" data-scale={scale}>
          {blocks.map((block, index) => {
            const showMidAd = Boolean(inArticleAd && index === 1);
            let node: React.ReactNode = null;

            if (block.type === "text") {
              const safeHtml = injectHeadingIds(sanitizeRichHtml(block.content));
              if (safeHtml.trim()) {
                node = (
                  <div
                    className="article-rich-text"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                );
              }
            } else if (block.type === "quote") {
              if (block.content.trim()) {
                node = (
                  <figure className="editorial-pullquote">
                    <blockquote>&ldquo;{block.content.trim()}&rdquo;</blockquote>
                    <figcaption
                      className="editorial-pullquote-cite"
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}
                    >
                      <span>
                        {block.title && <strong>{block.title}</strong>}
                        {block.title && block.caption && <span> · </span>}
                        {block.caption && <span>{block.caption}</span>}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost btn-compact"
                        onClick={() =>
                          setQuoteModal({
                            quote: block.content.trim(),
                            source: [block.title, block.caption].filter(Boolean).join(" — "),
                          })
                        }
                        title="Buat gambar kartu kutipan untuk WhatsApp / IG Story"
                      >
                        <IconShare size={13} />
                        <span>Kartu Kutipan</span>
                      </button>
                    </figcaption>
                  </figure>
                );
              }
            } else if (block.type === "callout") {
              const safeHtml = sanitizeRichHtml(block.content);
              if (block.title?.trim() || safeHtml.trim()) {
                node = (
                  <aside className="editorial-callout" data-tone={block.tone ?? "neutral"}>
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
            } else if (block.type === "image") {
              const src = previewUrls?.[block.id] || block.url;
              if (src) {
                node = (
                  <figure className="article-inline-figure">
                    {block.title && <h3 className="article-inline-media-title">{block.title}</h3>}
                    <div className="article-inline-img-frame">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolvePublicMediaUrl(src)}
                        alt={block.caption || block.title || "Foto berita"}
                        className="article-inline-img"
                        style={
                          block.focalX !== undefined && block.focalY !== undefined
                            ? { objectPosition: `${block.focalX}% ${block.focalY}%` }
                            : undefined
                        }
                        loading="lazy"
                        decoding="async"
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
            } else if (block.type === "gallery") {
              node = <GalleryBlockView block={block} />;
            } else if (block.type === "comparison") {
              node = <ComparisonBlockView block={block} />;
            } else if (block.type === "chart") {
              node = <ChartBlockView block={block} />;
            } else if (block.type === "timeline") {
              if (block.timeline && block.timeline.length > 0) {
                node = (
                  <aside className="timeline-block">
                    {block.title && <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{block.title}</h3>}
                    <ol className="timeline-list">
                      {block.timeline.map((step, idx) => (
                        <li key={idx} className="timeline-item">
                          <div style={{ fontSize: 11, fontWeight: 600, color: "var(--accent-text)", textTransform: "uppercase" }}>
                            {step.date}
                          </div>
                          <div style={{ fontWeight: 600, fontSize: 15, margin: "2px 0 4px" }}>{step.title}</div>
                          <p style={{ margin: 0, fontSize: 14, lineHeight: "21px", color: "var(--text-secondary)" }}>
                            {step.description}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </aside>
                );
              }
            } else if (block.type === "video") {
              const embed = getVideoEmbedUrl(block.url);
              if (embed) {
                node = (
                  <figure className="article-inline-figure">
                    {block.title && <h3 className="article-inline-media-title">{block.title}</h3>}
                    <div className="video-embed-frame">
                      <iframe
                        src={embed}
                        title={block.title || "Video berita"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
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
            } else if (block.type === "social") {
              const info = detectSocialPlatform(block.url);
              if (info.safeUrl) {
                node = (
                  <div className="article-embed-card-wrap">
                    <a
                      href={info.safeUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="article-resource-card"
                    >
                      <span className="article-resource-icon">
                        <IconShare size={17} />
                      </span>
                      <span className="article-resource-copy">
                        <strong>{block.title || info.label}</strong>
                        <span>{block.caption || info.safeUrl}</span>
                      </span>
                      <IconArrowUpRight size={16} />
                    </a>
                  </div>
                );
              }
            } else if (block.type === "audio") {
              const audioUrl = previewUrls?.[block.id] || block.url;
              if (audioUrl) {
                node = (
                  <div className="audio-player-bar">
                    <IconVolume size={16} />
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <strong style={{ display: "block", fontSize: 13 }}>{block.title || "Rekaman Audio"}</strong>
                      {block.caption && <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{block.caption}</span>}
                    </div>
                    <audio
                      controls
                      preload="none"
                      src={resolvePublicMediaUrl(audioUrl)}
                      style={{ width: "100%", height: 34 }}
                    />
                  </div>
                );
              }
            } else if (block.type === "related") {
              if (block.relatedSlugs && block.relatedSlugs.length > 0) {
                const itemBySlug = new Map(
                  (block.relatedItems ?? []).map((item) => [item.slug, item]),
                );
                node = (
                  <aside
                    className="editorial-callout editorial-related-box"
                    data-tone="info"
                    aria-label={block.title || "Baca Juga"}
                  >
                    <h3 className="editorial-callout-title">{block.title || "Baca Juga"}</h3>
                    <ul className="editorial-related-list">
                      {block.relatedSlugs.map((slug) => {
                        const meta = itemBySlug.get(slug);
                        const label =
                          meta?.title?.trim() ||
                          slug.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
                        return (
                          <li key={slug} className="editorial-related-item">
                            <Link href={`/berita/${slug}`} className="editorial-related-link">
                              <span>{label}</span>
                              <IconArrowUpRight size={14} className="editorial-related-arrow" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </aside>
                );
              }
            } else if (block.type === "poll" && block.pollId) {
              node = <PollBlockWidget pollId={block.pollId} />;
            } else if (block.type === "pdf") {
              const pdfUrl = previewUrls?.[block.id] || block.url;
              if (pdfUrl) {
                node = (
                  <div className="article-embed-card-wrap">
                    <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="article-resource-card">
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
            } else if (block.type === "link" && block.url) {
              node = (
                <div className="article-embed-card-wrap">
                  <a href={block.url} target="_blank" rel="noopener noreferrer" className="article-resource-card">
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
            } else if (block.type === "contact") {
              const digits = block.content.replace(/[^\d]/g, "");
              if (digits) {
                const waUrl = `https://wa.me/${digits}${block.caption ? `?text=${encodeURIComponent(block.caption)}` : ""}`;
                node = (
                  <div className="article-embed-card-wrap">
                    <a href={waUrl} target="_blank" rel="noopener noreferrer" className="article-wa-card">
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
            }

            if (!node) return null;
            return (
              <Fragment key={block.id}>
                {node}
                {showMidAd && <AdSlotBanner campaign={inArticleAd} />}
              </Fragment>
            );
          })}
        </div>

        {quoteModal && (
          <QuoteCardModal
            quote={quoteModal.quote}
            source={quoteModal.source}
            articleTitle={articleTitle}
            onClose={() => setQuoteModal(null)}
          />
        )}
      </>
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
          return <h2 key={index} id={id}>{text}</h2>;
        }
        if (block.startsWith("### ")) return <h3 key={index}>{block.slice(4).trim()}</h3>;
        if (block.startsWith("> ")) {
          const quote = block.split(/\r?\n/).map((line) => line.replace(/^>\s?/, "")).join(" ");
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
