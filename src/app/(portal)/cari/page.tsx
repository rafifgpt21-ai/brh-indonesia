import { Suspense } from "react";
import type { Metadata } from "next";
import { SearchArchiveClient } from "@/components/PortalInteractiveArchive";
import { FeedContentSkeleton } from "@/components/RouteSkeletons";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Cari Berita",
    description: "Pencarian cepat seluruh arsip berita BRH Indonesia.",
    pathname: "/cari",
  });
}

export default async function SearchPage() {
  const [categories, initialData] = await Promise.all([
    getCategoriesServer(true),
    getPaginatedArticlesServer({ page: 1, pageSize: 12 }),
  ]);

  return (
    <Suspense fallback={<FeedContentSkeleton variant="search" />}>
      <SearchArchiveClient categories={categories} initialData={initialData} />
    </Suspense>
  );
}
