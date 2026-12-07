import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";

export const CACHE_TAGS = {
  ARTICLES: "brhid:articles",
  CATEGORIES: "brhid:categories",
  TAGS: "brhid:tags",
  SERIES: "brhid:series",
  HOMEPAGE: "brhid:homepage",
  NAVIGATION: "brhid:navigation",
  PAGES: "brhid:pages",
  SETTINGS: "brhid:settings",
  ADS: "brhid:ads",
  REDIRECTS: "brhid:redirects",
} as const;

export function invalidateCacheTags(tags: string[], paths: string[] = []): void {
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 });
    } catch {
      // Ignore outside request context
    }
  }
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Ignore outside request context
    }
  }
}

export function invalidateAllPortalCache(): void {
  invalidateCacheTags(Object.values(CACHE_TAGS), ["/", "/indeks", "/cari", "/redaksi-kami"]);
}
