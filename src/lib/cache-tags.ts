import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  ARTICLES: "brhid:articles",
  EXPERTS: "brhid:experts",
  CATEGORIES: "brhid:categories",
  TAGS: "brhid:tags",
  SERIES: "brhid:series",
  HOMEPAGE: "brhid:homepage",
  NAVIGATION: "brhid:navigation",
  PAGES: "brhid:pages",
  SETTINGS: "brhid:settings",
  ADS: "brhid:ads",
  REDIRECTS: "brhid:redirects",
  COMMENTS: "brhid:comments",
  POLLS: "brhid:polls",
} as const;

export function invalidateCacheTags(tags: string[], paths: string[] = []): void {
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside request context
    }
  }
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  for (const p of uniquePaths) {
    try {
      if (p.includes("[")) {
        revalidatePath(p, "page");
      } else {
        revalidatePath(p);
      }
    } catch {
      // Ignore outside request context
    }
  }
}

export function invalidateAllPortalCache(): void {
  invalidateCacheTags(Object.values(CACHE_TAGS), [
    "/",
    "/indeks",
    "/kolom",
    "/cari",
    "/redaksi-kami",
    "/tersimpan",
    "/untuk-anda",
    "/sitemap.xml",
    "/rss.xml",
    "/news-sitemap.xml",
    "/robots.txt",
    "/manifest.webmanifest",
  ]);
}
