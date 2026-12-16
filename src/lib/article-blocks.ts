import type {
  ArticleBlock,
  ArticleBlockType,
  ChartDataPoint,
  GallerySlideItem,
  RelatedArticleRef,
  TimelineEntryItem,
} from "./news-types";

export const ALL_BLOCK_TYPES: ArticleBlockType[] = [
  "text",
  "image",
  "quote",
  "callout",
  "video",
  "pdf",
  "link",
  "contact",
  "gallery",
  "comparison",
  "chart",
  "timeline",
  "social",
  "audio",
  "related",
  "poll",
];

export function createBlockId(): string {
  return `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createEmptyBlock(type: ArticleBlockType): ArticleBlock {
  switch (type) {
    case "callout":
      return {
        id: createBlockId(),
        type: "callout",
        title: "Poin Penting",
        content: "",
        tone: "neutral",
      };
    case "quote":
      return {
        id: createBlockId(),
        type: "quote",
        content: "",
        title: "",
        caption: "",
      };
    case "gallery":
      return {
        id: createBlockId(),
        type: "gallery",
        title: "Galeri Foto Liputan",
        content: "",
        items: [],
      };
    case "comparison":
      return {
        id: createBlockId(),
        type: "comparison",
        title: "Perbandingan Sebelum & Sesudah",
        content: "",
        url: "",
        secondaryUrl: "",
        caption: "Sebelum",
        secondaryCaption: "Sesudah",
        credit: "BRH Indonesia",
      };
    case "chart":
      return {
        id: createBlockId(),
        type: "chart",
        title: "Grafik Data",
        content: "",
        caption: "Sumber: Data Redaksi BRH Indonesia",
        chartType: "bar",
        chartUnit: "%",
        chartData: [
          { label: "2024", value: 45 },
          { label: "2025", value: 62 },
          { label: "2026", value: 78 },
        ],
      };
    case "timeline":
      return {
        id: createBlockId(),
        type: "timeline",
        title: "Linimasa Peristiwa",
        content: "",
        timeline: [
          { date: "Tahap 1", title: "Awal Peristiwa", description: "Ringkasan kronologi pertama." },
        ],
      };
    case "social":
      return {
        id: createBlockId(),
        type: "social",
        title: "Unggahan Media Sosial",
        url: "",
        caption: "",
        content: "",
        platform: "x",
      };
    case "audio":
      return {
        id: createBlockId(),
        type: "audio",
        title: "Rekaman Suara / Podcast",
        url: "",
        caption: "",
        credit: "BRH Indonesia",
        content: "",
      };
    case "related":
      return {
        id: createBlockId(),
        type: "related",
        title: "Baca Juga",
        content: "",
        relatedSlugs: [],
        relatedItems: [],
      };
    case "poll":
      return {
        id: createBlockId(),
        type: "poll",
        title: "Jajak Pendapat Pembaca",
        content: "",
        pollId: "",
      };
    default:
      return {
        id: createBlockId(),
        type,
        content: "",
        url: "",
        title: "",
        caption: "",
        credit: "",
      };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h1|h2|h3|h4|li|blockquote|div)>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "h2",
  "h3",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "code",
  "hr",
]);

function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:") {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function sanitizeRichHtml(input: string): string {
  if (!input) return "";

  const withoutDangerousBlocks = input
    .replace(/<\s*(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  return withoutDangerousBlocks.replace(/<\/?([a-zA-Z0-9]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return "";
    }

    const isClosing = full.startsWith("</");
    if (isClosing) {
      return tag === "br" || tag === "hr" ? "" : `</${tag}>`;
    }

    if (tag === "br" || tag === "hr") {
      return `<${tag} />`;
    }

    const safeAttrs: string[] = [];

    if (tag === "a") {
      const hrefMatch = String(rawAttrs).match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "";
      const safeHref = sanitizeHref(rawHref);
      if (safeHref) {
        safeAttrs.push(`href="${escapeHtml(safeHref)}"`);
        if (safeHref.startsWith("http://") || safeHref.startsWith("https://")) {
          safeAttrs.push('target="_blank"');
          safeAttrs.push('rel="noopener noreferrer nofollow"');
        }
      }
    }

    if (tag === "p" || tag === "h2" || tag === "h3") {
      const styleMatch = String(rawAttrs).match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const styleVal = styleMatch?.[1] ?? styleMatch?.[2] ?? "";
      const alignMatch = styleVal.match(/text-align\s*:\s*(left|center|right|justify)/i);
      if (alignMatch) {
        safeAttrs.push(`style="text-align: ${alignMatch[1].toLowerCase()}"`);
      }
    }

    return safeAttrs.length > 0 ? `<${tag} ${safeAttrs.join(" ")}>` : `<${tag}>`;
  });
}

export function markdownToBlocks(markdown: string): ArticleBlock[] {
  const chunks = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((c) => c.trim())
    .filter(Boolean);

  if (chunks.length === 0) return [];

  const blocks: ArticleBlock[] = [];
  let htmlBuffer: string[] = [];

  const flushHtml = () => {
    if (htmlBuffer.length === 0) return;
    blocks.push({
      id: createBlockId(),
      type: "text",
      content: htmlBuffer.join(""),
    });
    htmlBuffer = [];
  };

  for (const chunk of chunks) {
    if (chunk.startsWith("## ")) {
      htmlBuffer.push(`<h2>${escapeHtml(chunk.slice(3).trim())}</h2>`);
      continue;
    }

    if (chunk.startsWith("### ")) {
      htmlBuffer.push(`<h3>${escapeHtml(chunk.slice(4).trim())}</h3>`);
      continue;
    }

    if (chunk.startsWith("> ")) {
      flushHtml();
      const quoteText = chunk
        .split(/\r?\n/)
        .map((line) => line.replace(/^>\s?/, "").trim())
        .join(" ")
        .replace(/^["""]|["""]$/g, "");
      blocks.push({
        id: createBlockId(),
        type: "quote",
        content: quoteText,
        title: "",
        caption: "",
      });
      continue;
    }

    const lines = chunk.split(/\r?\n/).map((line) => line.trim());
    if (lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) {
      const items = lines.map((line) => `<li>${escapeHtml(line.slice(2).trim())}</li>`).join("");
      htmlBuffer.push(`<ul>${items}</ul>`);
      continue;
    }

    htmlBuffer.push(`<p>${escapeHtml(chunk).replace(/\r?\n/g, "<br />")}</p>`);
  }

  flushHtml();
  return blocks;
}

function parseGalleryItems(raw: unknown): GallerySlideItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    .map((i) => ({
      url: typeof i.url === "string" ? i.url : "",
      caption: typeof i.caption === "string" ? i.caption : undefined,
      credit: typeof i.credit === "string" ? i.credit : undefined,
    }))
    .filter((i) => i.url.trim().length > 0);
}

function parseTimelineItems(raw: unknown): TimelineEntryItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    .map((i) => ({
      date: typeof i.date === "string" ? i.date : "",
      title: typeof i.title === "string" ? i.title : "",
      description: typeof i.description === "string" ? i.description : "",
    }));
}

function parseChartData(raw: unknown): ChartDataPoint[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    .map((i) => ({
      label: typeof i.label === "string" ? i.label : "",
      value: typeof i.value === "number" ? i.value : Number(i.value) || 0,
    }));
}

function parseRelatedItems(raw: unknown): RelatedArticleRef[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const parsed = raw
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === "object"))
    .map((i) => ({
      slug: typeof i.slug === "string" ? i.slug.trim() : "",
      title: typeof i.title === "string" ? i.title.trim() : "",
      category: typeof i.category === "string" && i.category.trim() ? i.category.trim() : undefined,
      coverImage: typeof i.coverImage === "string" && i.coverImage.trim() ? i.coverImage.trim() : undefined,
      publishedAt:
        typeof i.publishedAt === "string" && i.publishedAt.trim()
          ? i.publishedAt.trim()
          : i.publishedAt === null
            ? null
            : undefined,
    }))
    .filter((i) => i.slug.length > 0 && i.title.length > 0);
  return parsed.length > 0 ? parsed : undefined;
}

export function parseBlocksJson(
  blocksJson: string | null | undefined,
  fallbackMarkdown?: string,
): ArticleBlock[] {
  if (blocksJson) {
    try {
      const parsed = JSON.parse(blocksJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            id: typeof item.id === "string" && item.id ? item.id : createBlockId(),
            type: (
              ALL_BLOCK_TYPES.includes(String(item.type) as ArticleBlockType)
                ? String(item.type)
                : "text"
            ) as ArticleBlockType,
            content: typeof item.content === "string" ? item.content : "",
            url: typeof item.url === "string" ? item.url : undefined,
            secondaryUrl: typeof item.secondaryUrl === "string" ? item.secondaryUrl : undefined,
            title: typeof item.title === "string" ? item.title : undefined,
            caption: typeof item.caption === "string" ? item.caption : undefined,
            secondaryCaption: typeof item.secondaryCaption === "string" ? item.secondaryCaption : undefined,
            credit: typeof item.credit === "string" ? item.credit : undefined,
            tone:
              item.tone === "accent" || item.tone === "info" || item.tone === "neutral"
                ? item.tone
                : undefined,
            focalX: typeof item.focalX === "number" ? item.focalX : undefined,
            focalY: typeof item.focalY === "number" ? item.focalY : undefined,
            items: parseGalleryItems(item.items),
            timeline: parseTimelineItems(item.timeline),
            chartType:
              item.chartType === "bar" || item.chartType === "line" || item.chartType === "table"
                ? item.chartType
                : undefined,
            chartUnit: typeof item.chartUnit === "string" ? item.chartUnit : undefined,
            chartData: parseChartData(item.chartData),
            relatedSlugs: Array.isArray(item.relatedSlugs)
              ? item.relatedSlugs.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              : undefined,
            relatedItems: parseRelatedItems(item.relatedItems),
            pollId: typeof item.pollId === "string" ? item.pollId : undefined,
            platform:
              item.platform === "x" ||
              item.platform === "instagram" ||
              item.platform === "tiktok" ||
              item.platform === "threads" ||
              item.platform === "other"
                ? item.platform
                : undefined,
          }));
      }
    } catch {
      // Fall through
    }
  }

  if (fallbackMarkdown && fallbackMarkdown.trim()) {
    return markdownToBlocks(fallbackMarkdown);
  }

  return [];
}

export function blocksToPlainText(blocks: ArticleBlock[]): string {
  const parts: string[] = [];

  for (const block of blocks) {
    if (block.type === "text") {
      const text = stripHtml(block.content);
      if (text) parts.push(text);
    } else if (block.type === "quote") {
      const quote = block.content.trim();
      if (quote) {
        parts.push(`"${quote}"${block.title ? ` — ${block.title}` : ""}`);
      }
    } else if (block.type === "callout") {
      const body = stripHtml(block.content);
      const heading = block.title?.trim();
      if (heading || body) {
        parts.push([heading, body].filter(Boolean).join("\n"));
      }
    } else if (block.type === "timeline" && block.timeline?.length) {
      parts.push(
        block.timeline
          .map((t) => `${t.date}: ${t.title} — ${t.description}`)
          .join("\n"),
      );
    } else if (block.type === "chart" && block.chartData?.length) {
      parts.push(
        [
          block.title,
          ...block.chartData.map((d) => `${d.label}: ${d.value}${block.chartUnit ?? ""}`),
        ]
          .filter(Boolean)
          .join("\n"),
      );
    } else if (
      block.type === "image" ||
      block.type === "video" ||
      block.type === "pdf" ||
      block.type === "link" ||
      block.type === "audio" ||
      block.type === "comparison"
    ) {
      const meta = [block.title?.trim(), block.caption?.trim()].filter(Boolean).join(" — ");
      if (meta) parts.push(meta);
    }
  }

  return parts.join("\n\n").trim();
}

export function getArticleStats(blocks: ArticleBlock[], fallbackText = "") {
  const plain = blocks.length > 0 ? blocksToPlainText(blocks) : fallbackText;
  const trimmed = plain.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const chars = trimmed.length;
  const readMinutes = Math.max(1, Math.ceil(words / 210));
  return {
    blockCount: blocks.length,
    words,
    chars,
    readMinutes,
  };
}

export function getVideoEmbedUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const value = rawUrl.trim();
  if (!value) return null;

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname === "/watch") {
        const v = parsed.searchParams.get("v");
        return v ? `https://www.youtube.com/embed/${encodeURIComponent(v)}` : null;
      }
      if (parsed.pathname.startsWith("/shorts/") || parsed.pathname.startsWith("/live/") || parsed.pathname.startsWith("/embed/")) {
        const id = parsed.pathname.split("/")[2];
        return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
      }
    }

    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }

    if (host === "vimeo.com") {
      const id = parsed.pathname.slice(1).split("/")[0];
      if (id && /^\d+$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function detectSocialPlatform(rawUrl?: string | null): {
  platform: "x" | "instagram" | "tiktok" | "threads" | "other";
  label: string;
  safeUrl: string | null;
} {
  if (!rawUrl) return { platform: "other", label: "Media Sosial", safeUrl: null };
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return { platform: "other", label: "Media Sosial", safeUrl: null };
    }
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "x.com" || host === "twitter.com") {
      return { platform: "x", label: "Unggahan X (Twitter)", safeUrl: u.toString() };
    }
    if (host === "instagram.com" || host.endsWith(".instagram.com")) {
      return { platform: "instagram", label: "Unggahan Instagram", safeUrl: u.toString() };
    }
    if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
      return { platform: "tiktok", label: "Video TikTok", safeUrl: u.toString() };
    }
    if (host === "threads.net" || host === "threads.com") {
      return { platform: "threads", label: "Unggahan Threads", safeUrl: u.toString() };
    }
    return { platform: "other", label: host, safeUrl: u.toString() };
  } catch {
    return { platform: "other", label: "Media Sosial", safeUrl: null };
  }
}

export interface ArticleTemplate {
  id: string;
  label: string;
  description: string;
  format: "STANDARD" | "BRIEF" | "DEEP_DIVE" | "OPINION" | "ANALYSIS" | "SPONSORED";
  blocks: () => ArticleBlock[];
}

export const ARTICLE_TEMPLATES: ArticleTemplate[] = [
  {
    id: "quick-news",
    label: "Berita Cepat (5W+1H)",
    description: "Teras berita padat, konteks, kutipan narasumber, dan penutup.",
    format: "STANDARD",
    blocks: () => [
      {
        id: createBlockId(),
        type: "text",
        content:
          "<p><strong>JAKARTA — </strong>Tulis teras berita (apa, siapa, kapan, di mana, mengapa) dalam 1–2 paragraf singkat dan lugas.</p><h2>Latar Belakang & Dampak</h2><p>Uraikan data lapangan atau dampak kebijakan bagi publik secara jelas.</p>",
      },
      {
        id: createBlockId(),
        type: "quote",
        content: "Masukkan pernyataan paling kuat dari narasumber utama di sini.",
        title: "Nama Narasumber",
        caption: "Jabatan / Instansi",
      },
      {
        id: createBlockId(),
        type: "text",
        content: "<p>Tutup dengan langkah lanjutan, jadwal implementasi, atau tanggapan pihak terkait.</p>",
      },
    ],
  },
  {
    id: "photo-story",
    label: "Laporan Foto",
    description: "Narasi singkat dipadukan balok foto lapangan beresolusi optimal.",
    format: "STANDARD",
    blocks: () => [
      {
        id: createBlockId(),
        type: "text",
        content: "<p>Pengantar singkat suasana liputan dan konteks peristiwa di lapangan.</p>",
      },
      {
        id: createBlockId(),
        type: "image",
        content: "",
        url: "",
        title: "Momen Utama Liputan",
        caption: "Keterangan foto, lokasi, dan waktu pengambilan gambar.",
        credit: "BRH Indonesia",
      },
      {
        id: createBlockId(),
        type: "text",
        content: "<p>Cerita lanjutan di balik foto dan suara warga atau narasumber di lokasi.</p>",
      },
    ],
  },
  {
    id: "deep-dive",
    label: "Liputan Mendalam",
    description: "Kotak fakta kunci, grafik data, kronologi linimasa, kutipan, dan rujukan.",
    format: "DEEP_DIVE",
    blocks: () => [
      {
        id: createBlockId(),
        type: "callout",
        title: "Fakta Kunci",
        content: "<ul><li>Temuan utama pertama dengan angka terverifikasi.</li><li>Dampak langsung bagi publik atau sektor terkait.</li><li>Status kebijakan atau tindak lanjut terbaru.</li></ul>",
        tone: "accent",
      },
      {
        id: createBlockId(),
        type: "text",
        content:
          "<p>Buka laporan mendalam dengan adegan atau data kunci yang menggambarkan skala persoalan.</p><h2>Temuan di Lapangan</h2><p>Jabarkan bukti dokumen, wawancara, dan perbandingan data secara runtut.</p>",
      },
      {
        id: createBlockId(),
        type: "chart",
        title: "Perbandingan Data Utama",
        content: "",
        caption: "Sumber: Penelusuran Data BRH Indonesia",
        chartType: "bar",
        chartUnit: "%",
        chartData: [
          { label: "2024", value: 42 },
          { label: "2025", value: 58 },
          { label: "2026", value: 74 },
        ],
      },
      {
        id: createBlockId(),
        type: "quote",
        content: "Kutipan analisis ahli atau kesaksian kunci.",
        title: "Nama Analis / Narasumber",
        caption: "Lembaga / Keahlian",
      },
      {
        id: createBlockId(),
        type: "link",
        content: "",
        title: "Dokumen / Data Rujukan Resmi",
        url: "",
        caption: "Catatan singkat mengenai sumber data yang dikutip.",
      },
    ],
  },
  {
    id: "blank",
    label: "Mulai Kosong",
    description: "Satu balok teks bersih siap tulis bebas.",
    format: "STANDARD",
    blocks: () => [createEmptyBlock("text")],
  },
];
