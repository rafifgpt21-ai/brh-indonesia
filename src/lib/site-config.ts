import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { CACHE_TAGS } from "./cache-tags";
import { decryptSecret, maskSecret } from "./crypto-utils";
import {
  NEWS_CATEGORIES,
  type AdCampaignItem,
  type AdSlotItem,
  type BrandSettings,
  type CategoryItem,
  type CompanySettings,
  type FeatureFlagsSettings,
  type HomepageLayoutData,
  type HomepageSection,
  type IntegrationSettings,
  type NavigationItemData,
  type SeoSettings,
  type SiteSettingsBundle,
  type SpecialSeriesItem,
  type StaticPageItem,
  type TagItem,
} from "./news-types";
import { getPrisma, hasDatabaseConfig } from "./prisma";
import {
  serializeAdSlot,
  serializeCategory,
  serializeHomepageLayout,
  serializeNavigationItem,
  serializeSpecialSeries,
  serializeStaticPage,
  serializeTag,
} from "./serializers";
import { DEFAULT_ABOUT_PAGE } from "./default-about-page";
import { slugify } from "./format";

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  siteName: "BRH Indonesia",
  tagline: "Jejaring Media, Analisis & Perspektif · Membaca Peristiwa, Memahami Dunia.",
  logoUrl: "",
  logoDarkUrl: "",
  faviconUrl: "",
  accentColor: "#bf091c",
  timezone: "WIB",
  footerNote: "BRH Indonesia · Membaca Peristiwa, Memahami Dunia.",
};

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  legalEntity: "PT Berita Rakyat Harapan Indonesia",
  address: "Jl. Kebon Sirih Raya No. 42, Jakarta Pusat 10340, Indonesia",
  phone: "+62 21 5000 1234",
  whatsapp: "6281100000000",
  editorialEmail: "redaksi@brh.id",
  complaintsEmail: "hakjawab@brh.id",
  advertisingEmail: "iklan@brh.id",
  dewanPersStatus: "Standar Pedoman Media Siber Dewan Pers",
  dewanPersCertUrl: "",
  socialX: "",
  socialInstagram: "",
  socialFacebook: "",
  socialYoutube: "",
  socialTiktok: "",
  socialTelegram: "",
  socialWhatsappChannel: "",
};

export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  titleTemplate: "%s — BRH Indonesia",
  defaultTitle: "BRH Indonesia — Jejaring Media, Analisis & Perspektif",
  defaultDescription:
    "Jejaring Media, Analisis & Perspektif. Membaca Peristiwa, Memahami Dunia — berita strategis, analisis mendalam, wawancara eksklusif, dan perspektif kredibel.",
  defaultOgImage: "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://brhindonesia.com",
  googleVerification: "",
  bingVerification: "",
  allowSearchIndexing: true,
  allowAiCrawlers: false,
  customRobotsRules: "",
};

export const DEFAULT_FEATURE_FLAGS: FeatureFlagsSettings = {
  showArticleAuthor: false,
  showArticleTakeaways: false,
  readerThemeToggle: true,
  audioTts: true,
  commentsEnabled: true,
  commentsAutoApprove: false,
  reactionsEnabled: true,
  readerAccountsEnabled: true,
  newsletterEnabled: true,
  webPushEnabled: true,
  adsEnabled: false,
  supporterEnabled: false,
  supporterTitle: "Dukung Jurnalisme Independen BRH Indonesia",
  supporterDescription:
    "Kontribusi pembaca membantu kami menjaga liputan mendalam bebas tekanan.",
  supporterPaymentUrl: "",
  aiCopilotEnabled: true,
  maintenanceMode: false,
  maintenanceMessage:
    "BRH Indonesia sedang melakukan pembaruan sistem singkat. Kami akan segera kembali.",
};

export const DEFAULT_INTEGRATIONS: IntegrationSettings = {
  ga4MeasurementId: "",
  plausibleDomain: "",
  adsensePublisherId: "",
  resendApiKey: "",
  newsletterFromEmail: "buletin@brh.id",
  telegramBotToken: "",
  telegramChannelId: "",
  webhookPublishUrl: "",
  aiProvider: "builtin",
  aiApiKey: "",
  aiModel: "gemini-2.5-flash",
  vapidPublicKey: "",
  vapidPrivateKey: "",
  cronSecret: "",
};

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSection[] = [
  {
    id: "sec-broadsheet",
    type: "BROADSHEET_HERO",
    title: "Berita Utama & Pilihan",
    enabled: true,
    sourceMode: "HYBRID",
    categorySlug: "",
    format: "",
    limit: 4,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: true,
  },
  {
    id: "sec-special",
    type: "SPECIAL_SERIES_BANNER",
    title: "Liputan Khusus",
    enabled: true,
    sourceMode: "AUTO",
    categorySlug: "",
    format: "",
    limit: 1,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: false,
  },
  {
    id: "sec-expert-column",
    type: "EXPERT_COLUMN",
    title: "Kolom Pakar",
    enabled: true,
    sourceMode: "AUTO",
    categorySlug: "",
    format: "",
    limit: 5,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: true,
  },
  {
    id: "sec-spotlight",
    type: "SPOTLIGHT_DEEP_OPINION",
    title: "Laporan Mendalam & Kolom Opini",
    enabled: true,
    sourceMode: "AUTO",
    categorySlug: "",
    format: "",
    limit: 2,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: true,
  },
  {
    id: "sec-index",
    type: "INDEX_FEED",
    title: "Indeks Berita",
    enabled: true,
    sourceMode: "AUTO",
    categorySlug: "",
    format: "",
    limit: 8,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: true,
  },
  {
    id: "sec-briefing",
    type: "DAILY_BRIEFING",
    title: "Ringkasan Hari Ini",
    enabled: true,
    sourceMode: "AUTO",
    categorySlug: "",
    format: "",
    limit: 4,
    pinnedArticleIds: [],
    pinExpiresAt: null,
    deduplicate: false,
  },
];

function parseJsonObject<T extends object>(raw: string | undefined, fallback: T): T {
  if (!raw) return { ...fallback };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { ...fallback, ...parsed };
    }
  } catch {}
  return { ...fallback };
}

const loadSiteSettingsCached = unstable_cache(
  async (): Promise<SiteSettingsBundle> => {
    if (!hasDatabaseConfig()) {
      return {
        brand: DEFAULT_BRAND_SETTINGS,
        company: DEFAULT_COMPANY_SETTINGS,
        seo: DEFAULT_SEO_SETTINGS,
        features: DEFAULT_FEATURE_FLAGS,
      };
    }
    try {
      const prisma = getPrisma();
      const rows = await prisma.siteSetting.findMany({
        where: { isSecret: false },
      });
      const map = new Map(rows.map((r) => [r.key, r.valueJson]));
      return {
        brand: parseJsonObject(map.get("brand"), DEFAULT_BRAND_SETTINGS),
        company: parseJsonObject(map.get("company"), DEFAULT_COMPANY_SETTINGS),
        seo: parseJsonObject(map.get("seo"), DEFAULT_SEO_SETTINGS),
        features: parseJsonObject(map.get("features"), DEFAULT_FEATURE_FLAGS),
      };
    } catch {
      return {
        brand: DEFAULT_BRAND_SETTINGS,
        company: DEFAULT_COMPANY_SETTINGS,
        seo: DEFAULT_SEO_SETTINGS,
        features: DEFAULT_FEATURE_FLAGS,
      };
    }
  },
  ["site-settings-public"],
  { revalidate: 86400, tags: [CACHE_TAGS.SETTINGS] },
);

export const getSiteSettingsServer = cache(async (): Promise<SiteSettingsBundle> => {
  return loadSiteSettingsCached();
});

export async function getIntegrationSettingsServer(masked = false): Promise<IntegrationSettings> {
  if (!hasDatabaseConfig()) return { ...DEFAULT_INTEGRATIONS };
  try {
    const prisma = getPrisma();
    const row = await prisma.siteSetting.findUnique({ where: { key: "integrations" } });
    if (!row) return { ...DEFAULT_INTEGRATIONS };
    const raw = parseJsonObject(row.valueJson, DEFAULT_INTEGRATIONS);
    const secretKeys: Array<keyof IntegrationSettings> = [
      "resendApiKey",
      "telegramBotToken",
      "aiApiKey",
      "vapidPrivateKey",
      "cronSecret",
    ];
    const resolved = { ...raw };
    for (const key of secretKeys) {
      const plain = decryptSecret(String(raw[key] || ""));
      resolved[key] = (masked ? maskSecret(plain) : plain) as never;
    }
    return resolved;
  } catch {
    return { ...DEFAULT_INTEGRATIONS };
  }
}

const loadCategoriesCached = unstable_cache(
  async (): Promise<CategoryItem[]> => {
    if (!hasDatabaseConfig()) {
      return NEWS_CATEGORIES.map((name, i) => ({
        id: `cat-${slugify(name)}`,
        slug: slugify(name),
        name,
        description: "",
        accentColor: "#bf091c",
        coverImage: null,
        layoutMode: "BROADSHEET",
        parentId: null,
        leadEditorId: null,
        showInNav: true,
        sortOrder: i + 1,
        active: true,
        seoTitle: null,
        seoDescription: null,
        articleCount: 0,
      }));
    }
    try {
      const prisma = getPrisma();
      const rows = await prisma.category.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          leadEditor: { select: { name: true } },
          _count: { select: { articles: true } },
        },
      });
      if (rows.length === 0) {
        return NEWS_CATEGORIES.map((name, i) => ({
          id: `cat-${slugify(name)}`,
          slug: slugify(name),
          name,
          description: "",
          accentColor: "#bf091c",
          coverImage: null,
          layoutMode: "BROADSHEET",
          parentId: null,
          leadEditorId: null,
          showInNav: true,
          sortOrder: i + 1,
          active: true,
          seoTitle: null,
          seoDescription: null,
          articleCount: 0,
        }));
      }
      return rows.map(serializeCategory);
    } catch {
      return [];
    }
  },
  ["categories-all"],
  { revalidate: 86400, tags: [CACHE_TAGS.CATEGORIES] },
);

export const getCategoriesServer = cache(async (activeOnly = true): Promise<CategoryItem[]> => {
  const all = await loadCategoriesCached();
  return activeOnly ? all.filter((c) => c.active) : all;
});

const loadNavigationCached = unstable_cache(
  async (): Promise<NavigationItemData[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const rows = await prisma.navigationItem.findMany({
        where: { active: true },
        orderBy: [{ menuLocation: "asc" }, { sortOrder: "asc" }],
      });
      return rows.map(serializeNavigationItem);
    } catch {
      return [];
    }
  },
  ["navigation-active"],
  { revalidate: 86400, tags: [CACHE_TAGS.NAVIGATION] },
);

export const getNavigationServer = cache(async (): Promise<NavigationItemData[]> => {
  return loadNavigationCached();
});

const loadHomepageLayoutCached = unstable_cache(
  async (): Promise<HomepageLayoutData> => {
    const fallback: HomepageLayoutData = {
      id: "home-layout-default",
      name: "Edisi Harian Standar",
      status: "PUBLISHED",
      preset: "BROADSHEET",
      sections: DEFAULT_HOMEPAGE_SECTIONS,
      breakingConfig: { enabled: true, mode: "AUTO", customText: "", customHref: "", expiresAt: null },
      announcementConfig: { enabled: false, text: "", href: "", tone: "neutral", expiresAt: null },
      publishedAt: null,
      updatedAt: new Date().toISOString(),
    };
    if (!hasDatabaseConfig()) return fallback;
    try {
      const prisma = getPrisma();
      const row = await prisma.homepageLayout.findFirst({
        where: { status: "PUBLISHED" },
        orderBy: { publishedAt: "desc" },
        include: { publishedBy: { select: { name: true } } },
      });
      return row ? serializeHomepageLayout(row) : fallback;
    } catch {
      return fallback;
    }
  },
  ["homepage-layout-published"],
  { revalidate: 86400, tags: [CACHE_TAGS.HOMEPAGE] },
);

export const getPublishedHomepageLayoutServer = cache(async (): Promise<HomepageLayoutData> => {
  return loadHomepageLayoutCached();
});

const loadTrendingTagsCached = unstable_cache(
  async (): Promise<TagItem[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const rows = await prisma.tag.findMany({
        where: { isTrending: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        take: 6,
        include: { _count: { select: { articles: true } } },
      });
      return rows.map(serializeTag);
    } catch {
      return [];
    }
  },
  ["tags-trending"],
  { revalidate: 86400, tags: [CACHE_TAGS.TAGS] },
);

export const getTrendingTagsServer = cache(async (): Promise<TagItem[]> => {
  return loadTrendingTagsCached();
});

const loadActiveSeriesCached = unstable_cache(
  async (): Promise<SpecialSeriesItem[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const rows = await prisma.specialSeries.findMany({
        where: { active: true, showOnHome: true },
        orderBy: { updatedAt: "desc" },
        take: 3,
        include: { _count: { select: { articles: true } } },
      });
      return rows.map(serializeSpecialSeries);
    } catch {
      return [];
    }
  },
  ["series-home"],
  { revalidate: 3600, tags: [CACHE_TAGS.SERIES] },
);

export const getHomeSpecialSeriesServer = cache(async (): Promise<SpecialSeriesItem[]> => {
  return loadActiveSeriesCached();
});

const loadActiveAdsCached = unstable_cache(
  async (): Promise<AdSlotItem[]> => {
    if (!hasDatabaseConfig()) return [];
    try {
      const prisma = getPrisma();
      const slots = await prisma.adSlot.findMany({
        where: { active: true },
        include: {
          campaigns: {
            where: { active: true },
            orderBy: { createdAt: "desc" },
          },
        },
      });
      return slots.map(serializeAdSlot);
    } catch {
      return [];
    }
  },
  ["ads-active"],
  { revalidate: 3600, tags: [CACHE_TAGS.ADS] },
);

export const getActiveAdSlotsServer = cache(
  async (categoryName?: string): Promise<Record<string, AdCampaignItem | null>> => {
    const settings = await getSiteSettingsServer();
    if (!settings.features.adsEnabled) return {};
    const slots = await loadActiveAdsCached();
    const nowMs = Date.now();
    const out: Record<string, AdCampaignItem | null> = {};
    for (const slot of slots) {
      const match = (slot.campaigns ?? []).find((c) => {
        if (c.startAt && Date.parse(c.startAt) > nowMs) return false;
        if (c.endAt && Date.parse(c.endAt) < nowMs) return false;
        if (c.targetCategories.length === 0) return true;
        if (!categoryName) return true;
        return c.targetCategories.includes(categoryName);
      });
      out[slot.code] = match ?? null;
    }
    return out;
  },
);

const loadStaticPageBySlugCached = unstable_cache(
  async (slug: string): Promise<StaticPageItem | null> => {
    if (!hasDatabaseConfig()) {
      return slug === "tentang" ? DEFAULT_ABOUT_PAGE : null;
    }
    try {
      const prisma = getPrisma();
      const row = await prisma.staticPage.findUnique({ where: { slug } });
      if (!row || !row.published) return null;
      return serializeStaticPage(row);
    } catch {
      return slug === "tentang" ? DEFAULT_ABOUT_PAGE : null;
    }
  },
  ["static-page-by-slug"],
  { revalidate: 86400, tags: [CACHE_TAGS.PAGES] },
);

export const getStaticPageBySlugServer = cache(async (slug: string): Promise<StaticPageItem | null> => {
  return loadStaticPageBySlugCached(slug);
});

const loadUrlRedirectsMapCached = unstable_cache(
  async (): Promise<Record<string, { toPath: string; statusCode: number }>> => {
    if (!hasDatabaseConfig()) return {};
    try {
      const prisma = getPrisma();
      const rows = await prisma.urlRedirect.findMany({
        select: { fromPath: true, toPath: true, statusCode: true },
        take: 1000,
      });
      const map: Record<string, { toPath: string; statusCode: number }> = {};
      for (const r of rows) {
        map[r.fromPath] = { toPath: r.toPath, statusCode: r.statusCode };
      }
      return map;
    } catch {
      return {};
    }
  },
  ["url-redirects-map"],
  { revalidate: 86400, tags: [CACHE_TAGS.REDIRECTS] },
);

/** Zero-DB-query redirect lookup backed by 24h tagged cache (prevents 404 bot scans from hitting Turso). */
export const lookupUrlRedirectServer = cache(
  async (
    pathname: string,
  ): Promise<{
    toPath: string;
    statusCode: number;
  } | null> => {
    if (!hasDatabaseConfig()) return null;
    const clean = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
    const map = await loadUrlRedirectsMapCached();
    return map[clean] ?? null;
  },
);
