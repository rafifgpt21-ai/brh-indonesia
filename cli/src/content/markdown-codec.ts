import matter from "gray-matter";
import {
  ALL_BLOCK_TYPES,
  blocksToPlainText,
  createBlockId,
  sanitizeRichHtml,
  stripHtml,
} from "../../../src/lib/article-blocks.js";
import type {
  Article,
  ArticleBlock,
  ArticleBlockType,
  ArticleFormat,
  ArticleStatus,
  ChartDataPoint,
  TimelineEntryItem,
} from "../../../src/lib/news-types.js";

export { ALL_BLOCK_TYPES, blocksToPlainText };

export interface ParsedArticleDocument {
  frontmatter: Record<string, unknown>;
  blocks: ArticleBlock[];
  plainText: string;
  bodyMarkdown: string;
}

const VALID_BLOCK_SET = new Set<string>(ALL_BLOCK_TYPES);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inlineMarkdownToHtml(text: string): string {
  let out = escapeHtml(text);
  // Links [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => {
    const cleanUrl = String(url).replace(/&amp;/g, "&");
    return `<a href="${escapeHtml(cleanUrl)}">${label}</a>`;
  });
  // Inline code
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Bold **text**
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic *text*
  out = out.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
  // Strikethrough ~~text~~
  out = out.replace(/~~([^~]+)~~/g, "<s>$1</s>");
  return out;
}

function markdownChunkToHtml(markdown: string): string {
  const chunks = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);
  const parts: string[] = [];

  for (const chunk of chunks) {
    if (chunk === "---" || chunk === "***") {
      parts.push("<hr />");
      continue;
    }
    if (chunk.startsWith("## ")) {
      parts.push(`<h2>${inlineMarkdownToHtml(chunk.slice(3).trim())}</h2>`);
      continue;
    }
    if (chunk.startsWith("### ")) {
      parts.push(`<h3>${inlineMarkdownToHtml(chunk.slice(4).trim())}</h3>`);
      continue;
    }
    const lines = chunk.split(/\r?\n/).map((l) => l.trim());
    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      parts.push(`<ul>${lines.map((l) => `<li>${inlineMarkdownToHtml(l.replace(/^[-*]\s+/, ""))}</li>`).join("")}</ul>`);
      continue;
    }
    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      parts.push(`<ol>${lines.map((l) => `<li>${inlineMarkdownToHtml(l.replace(/^\d+\.\s+/, ""))}</li>`).join("")}</ol>`);
      continue;
    }
    parts.push(`<p>${lines.map(inlineMarkdownToHtml).join("<br />")}</p>`);
  }

  return sanitizeRichHtml(parts.join(""));
}

function htmlToMarkdown(html: string): string {
  if (!html.trim()) return "";
  let out = html.trim();
  out = out.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_m, c) => `\n\n## ${inlineHtmlToMd(c)}\n\n`);
  out = out.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, (_m, c) => `\n\n### ${inlineHtmlToMd(c)}\n\n`);
  out = out.replace(/<hr\s*\/?>/gi, "\n\n---\n\n");
  out = out.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_m, inner) => {
    const items = Array.from(String(inner).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)).map(
      (m) => `- ${inlineHtmlToMd(m[1])}`,
    );
    return `\n\n${items.join("\n")}\n\n`;
  });
  out = out.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner) => {
    const items = Array.from(String(inner).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)).map(
      (m, i) => `${i + 1}. ${inlineHtmlToMd(m[1])}`,
    );
    return `\n\n${items.join("\n")}\n\n`;
  });
  out = out.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, c) => {
    const text = inlineHtmlToMd(c.replace(/<\/?p[^>]*>/gi, ""));
    return `\n\n> ${text}\n\n`;
  });
  out = out.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (_m, c) => `\n\n${inlineHtmlToMd(c)}\n\n`);
  out = out.replace(/<[^>]+>/g, "");
  return decodeEntities(out).replace(/\n{3,}/g, "\n\n").trim();
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function inlineHtmlToMd(html: string): string {
  let out = String(html);
  out = out.replace(/<br\s*\/?>/gi, "\n");
  out = out.replace(/<a[^>]*href=(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi, (_m, h1, h2, label) => {
    const href = decodeEntities(h1 ?? h2 ?? "");
    return `[${inlineHtmlToMd(label)}](${href})`;
  });
  out = out.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, c) => `**${inlineHtmlToMd(c)}**`);
  out = out.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, c) => `*${inlineHtmlToMd(c)}*`);
  out = out.replace(/<(s|strike)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, c) => `~~${inlineHtmlToMd(c)}~~`);
  out = out.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_m, c) => `\`${decodeEntities(String(c))}\``);
  out = out.replace(/<[^>]+>/g, "");
  return decodeEntities(out).trim();
}

function parseDirectiveAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const trimmed = raw.trim();
  if (!trimmed) return attrs;
  const re = /([a-zA-Z0-9_-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s}]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(trimmed)) !== null) {
    const key = match[1];
    const val = (match[2] ?? match[3] ?? match[4] ?? "").replace(/\\"/g, '"').replace(/\\'/g, "'");
    attrs[key] = val;
  }
  return attrs;
}

function serializeDirectiveAttrs(attrs: Record<string, string | number | undefined>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === "") continue;
    if (typeof v === "number") {
      parts.push(`${k}="${v}"`);
    } else {
      parts.push(`${k}="${v.replace(/"/g, '\\"')}"`);
    }
  }
  return parts.length > 0 ? `{${parts.join(" ")}}` : "";
}

function buildDirectiveBlock(type: ArticleBlockType, attrs: Record<string, string>, inner: string): ArticleBlock {
  const id = attrs.id || createBlockId();
  const body = inner.trim();

  if (body.startsWith("{") && body.endsWith("}") && type !== "text") {
    try {
      const parsed = JSON.parse(body) as Partial<ArticleBlock>;
      if (parsed && typeof parsed === "object") {
        return {
          ...parsed,
          id: typeof parsed.id === "string" && parsed.id ? parsed.id : id,
          type,
          content: typeof parsed.content === "string" ? parsed.content : "",
        };
      }
    } catch {
      // Fall through to structured syntax
    }
  }

  switch (type) {
    case "callout":
      return {
        id,
        type: "callout",
        title: attrs.title || "",
        tone: attrs.tone === "accent" || attrs.tone === "info" ? attrs.tone : "neutral",
        content: markdownChunkToHtml(body),
      };
    case "quote":
      return {
        id,
        type: "quote",
        title: attrs.title || "",
        caption: attrs.caption || "",
        content: body,
      };
    case "chart": {
      const chartData: ChartDataPoint[] = body
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean)
        .map((line) => {
          const idx = line.lastIndexOf(":");
          if (idx <= 0) return null;
          const label = line.slice(0, idx).trim();
          const value = Number(line.slice(idx + 1).trim());
          return label && Number.isFinite(value) ? { label, value } : null;
        })
        .filter((x): x is ChartDataPoint => x !== null);
      return {
        id,
        type: "chart",
        title: attrs.title || "",
        caption: attrs.caption || "",
        chartType: attrs.type === "line" || attrs.type === "table" ? attrs.type : "bar",
        chartUnit: attrs.unit ?? "",
        chartData,
        content: "",
      };
    }
    case "timeline": {
      const timeline: TimelineEntryItem[] = body
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean)
        .map((line) => {
          const [date = "", title = "", ...rest] = line.split("|").map((s) => s.trim());
          return { date, title, description: rest.join(" | ") };
        })
        .filter((t) => t.date || t.title);
      return {
        id,
        type: "timeline",
        title: attrs.title || "",
        timeline,
        content: "",
      };
    }
    case "related": {
      const relatedSlugs = body
        .split(/\r?\n/)
        .map((line) => line.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean);
      return {
        id,
        type: "related",
        title: attrs.title || "Baca Juga",
        relatedSlugs,
        content: "",
      };
    }
    case "image":
      return {
        id,
        type: "image",
        url: attrs.url || body,
        title: attrs.title || undefined,
        caption: attrs.caption || undefined,
        credit: attrs.credit || undefined,
        focalX: attrs.focalX ? Number(attrs.focalX) : undefined,
        focalY: attrs.focalY ? Number(attrs.focalY) : undefined,
        content: "",
      };
    case "comparison":
      return {
        id,
        type: "comparison",
        title: attrs.title || undefined,
        url: attrs.url || "",
        secondaryUrl: attrs.secondaryUrl || "",
        caption: attrs.caption || undefined,
        secondaryCaption: attrs.secondaryCaption || undefined,
        credit: attrs.credit || undefined,
        content: "",
      };
    case "gallery": {
      const items = body
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean)
        .map((l) => {
          const [url = "", caption = "", credit = ""] = l.split("|").map((s) => s.trim());
          return {
            url,
            ...(caption ? { caption } : {}),
            ...(credit ? { credit } : {}),
          };
        })
        .filter((i) => i.url.length > 0);
      return {
        id,
        type: "gallery",
        title: attrs.title || undefined,
        items,
        content: "",
      };
    }
    case "poll":
      return {
        id,
        type: "poll",
        title: attrs.title || undefined,
        pollId: attrs.pollId || attrs.id || body,
        content: "",
      };
    case "social":
      return {
        id,
        type: "social",
        title: attrs.title || undefined,
        url: attrs.url || body,
        caption: attrs.caption || undefined,
        platform:
          attrs.platform === "x" ||
          attrs.platform === "instagram" ||
          attrs.platform === "tiktok" ||
          attrs.platform === "threads"
            ? attrs.platform
            : "other",
        content: "",
      };
    case "video":
    case "pdf":
    case "link":
    case "audio":
    case "contact":
      return {
        id,
        type,
        url: attrs.url || undefined,
        title: attrs.title || undefined,
        caption: attrs.caption || undefined,
        credit: attrs.credit || undefined,
        content: body,
      };
    default:
      return {
        id,
        type: "text",
        content: markdownChunkToHtml(body),
      };
  }
}

export function parseArticleMarkdown(raw: string): ParsedArticleDocument {
  const parsed = matter(raw);
  const bodyMarkdown = parsed.content.trim();
  const lines = bodyMarkdown.split(/\r?\n/);

  const blocks: ArticleBlock[] = [];
  let textLines: string[] = [];

  const flushText = () => {
    const joined = textLines.join("\n").trim();
    textLines = [];
    if (!joined) return;
    // Split standalone > blockquotes out as quote blocks while preserving paragraphs/headings/lists
    const chunks = joined.split(/\r?\n\s*\r?\n/);
    let htmlBuf: string[] = [];
    const flushBuf = () => {
      if (htmlBuf.length === 0) return;
      blocks.push({
        id: createBlockId(),
        type: "text",
        content: markdownChunkToHtml(htmlBuf.join("\n\n")),
      });
      htmlBuf = [];
    };
    for (const chunk of chunks) {
      const c = chunk.trim();
      if (!c) continue;
      const cLines = c.split(/\r?\n/);
      if (cLines.every((l) => l.trim().startsWith(">"))) {
        flushBuf();
        const quote = cLines
          .map((l) => l.trim().replace(/^>\s?/, ""))
          .join(" ")
          .replace(/^["""]|["""]$/g, "");
        blocks.push({
          id: createBlockId(),
          type: "quote",
          content: quote,
          title: "",
          caption: "",
        });
      } else {
        htmlBuf.push(c);
      }
    }
    flushBuf();
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const openMatch = line.match(/^:::([a-zA-Z0-9_-]+)(?:\{([^}]*)\})?\s*$/);
    if (openMatch) {
      const directiveName = openMatch[1].toLowerCase();
      const rawAttrs = openMatch[2] ?? "";
      const innerLines: string[] = [];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        if (lines[j].trim() === ":::") {
          closed = true;
          break;
        }
        innerLines.push(lines[j]);
        j += 1;
      }

      if (closed && VALID_BLOCK_SET.has(directiveName)) {
        flushText();
        const attrs = parseDirectiveAttrs(rawAttrs);
        blocks.push(
          buildDirectiveBlock(directiveName as ArticleBlockType, attrs, innerLines.join("\n")),
        );
        i = j + 1;
        continue;
      }
    }
    textLines.push(line);
    i += 1;
  }
  flushText();

  const plainText = blocksToPlainText(blocks) || stripHtml(bodyMarkdown);
  return {
    frontmatter: (parsed.data ?? {}) as Record<string, unknown>,
    blocks,
    plainText,
    bodyMarkdown,
  };
}

function blockToMarkdown(block: ArticleBlock): string {
  switch (block.type) {
    case "text":
      return htmlToMarkdown(block.content);
    case "callout": {
      const attrs = serializeDirectiveAttrs({
        tone: block.tone ?? "neutral",
        title: block.title,
      });
      return `:::callout${attrs}\n${htmlToMarkdown(block.content)}\n:::`;
    }
    case "quote": {
      const attrs = serializeDirectiveAttrs({
        title: block.title,
        caption: block.caption,
      });
      return `:::quote${attrs}\n${block.content.trim()}\n:::`;
    }
    case "chart": {
      const attrs = serializeDirectiveAttrs({
        type: block.chartType ?? "bar",
        unit: block.chartUnit,
        title: block.title,
        caption: block.caption,
      });
      const rows = (block.chartData ?? []).map((d) => `${d.label}: ${d.value}`).join("\n");
      return `:::chart${attrs}\n${rows}\n:::`;
    }
    case "timeline": {
      const attrs = serializeDirectiveAttrs({ title: block.title });
      const rows = (block.timeline ?? [])
        .map((t) => `- ${t.date} | ${t.title} | ${t.description}`)
        .join("\n");
      return `:::timeline${attrs}\n${rows}\n:::`;
    }
    case "related": {
      const attrs = serializeDirectiveAttrs({ title: block.title });
      const slugs =
        block.relatedSlugs && block.relatedSlugs.length > 0
          ? block.relatedSlugs
          : (block.relatedItems ?? []).map((r) => r.slug);
      return `:::related${attrs}\n${slugs.map((s) => `- ${s}`).join("\n")}\n:::`;
    }
    case "image": {
      const attrs = serializeDirectiveAttrs({
        url: block.url,
        title: block.title,
        caption: block.caption,
        credit: block.credit,
        focalX: block.focalX,
        focalY: block.focalY,
      });
      return `:::image${attrs}\n:::`;
    }
    case "comparison": {
      const attrs = serializeDirectiveAttrs({
        title: block.title,
        url: block.url,
        secondaryUrl: block.secondaryUrl,
        caption: block.caption,
        secondaryCaption: block.secondaryCaption,
        credit: block.credit,
      });
      return `:::comparison${attrs}\n:::`;
    }
    case "gallery": {
      const attrs = serializeDirectiveAttrs({ title: block.title });
      const rows = (block.items ?? [])
        .map((i) => `- ${[i.url, i.caption ?? "", i.credit ?? ""].join(" | ").replace(/( \| )+$/, "")}`)
        .join("\n");
      return `:::gallery${attrs}\n${rows}\n:::`;
    }
    case "poll": {
      const attrs = serializeDirectiveAttrs({
        pollId: block.pollId,
        title: block.title,
      });
      return `:::poll${attrs}\n:::`;
    }
    case "social": {
      const attrs = serializeDirectiveAttrs({
        platform: block.platform,
        url: block.url,
        title: block.title,
        caption: block.caption,
      });
      return `:::social${attrs}\n:::`;
    }
    case "video":
    case "pdf":
    case "link":
    case "audio":
    case "contact": {
      const attrs = serializeDirectiveAttrs({
        url: block.url,
        title: block.title,
        caption: block.caption,
        credit: block.credit,
      });
      const inner = block.content.trim();
      return inner ? `:::${block.type}${attrs}\n${inner}\n:::` : `:::${block.type}${attrs}\n:::`;
    }
    default:
      return `:::${block.type}\n${JSON.stringify(block, null, 2)}\n:::`;
  }
}

export function articleToMarkdown(article: Article): string {
  const fm: Record<string, unknown> = {
    id: article.id,
    slug: article.slug,
    updatedAt: article.updatedAt,
    title: article.title,
    summary: article.summary,
    category: article.category,
    format: article.format,
    status: article.status,
    location: article.location,
    tags: article.tags ?? [],
  };
  if (article.coverImage) fm.coverImage = article.coverImage;
  if (article.coverCaption) fm.coverCaption = article.coverCaption;
  if (article.coverCredit) fm.coverCredit = article.coverCredit;
  if (article.coverFocalX !== undefined && article.coverFocalX !== 50) fm.coverFocalX = article.coverFocalX;
  if (article.coverFocalY !== undefined && article.coverFocalY !== 50) fm.coverFocalY = article.coverFocalY;
  if (article.expertId) fm.expertId = article.expertId;
  if (article.keyTakeaways && article.keyTakeaways.length > 0) fm.keyTakeaways = article.keyTakeaways;
  if (article.seoTitle) fm.seoTitle = article.seoTitle;
  if (article.seoDescription) fm.seoDescription = article.seoDescription;
  if (article.ogImage) fm.ogImage = article.ogImage;
  if (article.canonicalUrl) fm.canonicalUrl = article.canonicalUrl;
  if (article.aiDisclosure) fm.aiDisclosure = article.aiDisclosure;
  if (article.scheduledAt) fm.scheduledAt = article.scheduledAt;
  if (article.unpublishAt) fm.unpublishAt = article.unpublishAt;
  if (article.isLiveBlog) {
    fm.isLiveBlog = true;
    fm.liveBlogStatus = article.liveBlogStatus ?? "LIVE";
  }
  if (article.isLead) fm.isLead = true;
  if (article.isBreaking) fm.isBreaking = true;
  if (article.isSponsored) {
    fm.isSponsored = true;
    if (article.sponsorName) fm.sponsorName = article.sponsorName;
    if (article.sponsorUrl) fm.sponsorUrl = article.sponsorUrl;
  }
  if (article.headlineVariantB) fm.headlineVariantB = article.headlineVariantB;
  if (article.audioUrl) fm.audioUrl = article.audioUrl;
  if (article.accessLevel && article.accessLevel !== "FREE") fm.accessLevel = article.accessLevel;
  if (article.allowComments === false) fm.allowComments = false;
  if (article.noIndex) fm.noIndex = true;

  const body = (article.blocks ?? [])
    .map(blockToMarkdown)
    .filter((s) => s.trim().length > 0)
    .join("\n\n");

  return matter.stringify(body ? `${body}\n` : "", fm);
}

export function articleToSavePayload(
  article: Article,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    category: article.category,
    format: article.format as ArticleFormat,
    status: article.status as ArticleStatus,
    blocks: article.blocks ?? [],
    content: article.content ?? "",
    isLead: article.isLead,
    isBreaking: article.isBreaking,
    coverImage: article.coverImage ?? "",
    coverCaption: article.coverCaption ?? "",
    coverCredit: article.coverCredit ?? "",
    coverFocalX: article.coverFocalX ?? 50,
    coverFocalY: article.coverFocalY ?? 50,
    tags: article.tags ?? [],
    location: article.location ?? "Jakarta",
    authorId: article.authorId,
    expertId: article.expertId ?? null,
    publishedAt: article.publishedAt ?? null,
    scheduledAt: article.scheduledAt ?? null,
    unpublishAt: article.unpublishAt ?? null,
    isLiveBlog: article.isLiveBlog ?? false,
    liveBlogStatus: article.liveBlogStatus ?? "LIVE",
    keyTakeaways: article.keyTakeaways ?? [],
    audioUrl: article.audioUrl ?? null,
    audioDurationSec: article.audioDurationSec ?? null,
    aiDisclosure: article.aiDisclosure ?? null,
    seoTitle: article.seoTitle ?? null,
    seoDescription: article.seoDescription ?? null,
    ogImage: article.ogImage ?? null,
    canonicalUrl: article.canonicalUrl ?? null,
    noIndex: article.noIndex ?? false,
    headlineVariantB: article.headlineVariantB ?? null,
    isSponsored: article.isSponsored ?? false,
    sponsorName: article.sponsorName ?? null,
    sponsorUrl: article.sponsorUrl ?? null,
    accessLevel: article.accessLevel ?? "FREE",
    allowComments: article.allowComments ?? true,
    retractionReason: article.retractionReason ?? null,
    expectedUpdatedAt: article.updatedAt,
    ...overrides,
  };
}

export function validateParsedArticle(doc: ParsedArticleDocument): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const fm = doc.frontmatter;
  const errors: string[] = [];
  const warnings: string[] = [];

  const title = typeof fm.title === "string" ? fm.title.trim() : "";
  const summary = typeof fm.summary === "string" ? fm.summary.trim() : "";
  const category = typeof fm.category === "string" ? fm.category.trim() : "";
  const status = typeof fm.status === "string" ? fm.status.trim() : "DRAFT";

  if (title.length < 8) errors.push("Judul (`title`) minimal 8 karakter.");
  if (title.length > 220) errors.push("Judul (`title`) maksimal 220 karakter.");
  if (title.length > 95) warnings.push("Judul > 95 karakter; bisa terpotong di Google/WhatsApp.");

  if (summary.length < 12) errors.push("Ringkasan (`summary`) minimal 12 karakter.");
  if (summary.length > 500) errors.push("Ringkasan (`summary`) maksimal 500 karakter.");

  if (category.length < 2) errors.push("Rubrik (`category`) wajib diisi.");

  if (status !== "DRAFT" && doc.blocks.length === 0 && doc.plainText.length < 24 && !fm.isLiveBlog) {
    errors.push("Tambahkan minimal 1 blok isi berita sebelum mengirim/menerbitkan.");
  }

  for (const [idx, blk] of doc.blocks.entries()) {
    if (!VALID_BLOCK_SET.has(blk.type)) {
      errors.push(`Blok #${idx + 1} memiliki tipe tidak dikenal: "${blk.type}".`);
    }
    if (blk.type === "image" && !blk.url) {
      warnings.push(`Blok gambar #${idx + 1} belum memiliki URL.`);
    }
    if (blk.type === "chart" && (!blk.chartData || blk.chartData.length === 0)) {
      warnings.push(`Blok grafik #${idx + 1} belum memiliki data.`);
    }
  }

  if (Array.isArray(fm.tags) && fm.tags.length > 10) {
    errors.push("Maksimal 10 tag per artikel.");
  }

  return { valid: errors.length === 0, errors, warnings };
}
