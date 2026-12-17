import { Suspense } from "react";
import type { Metadata } from "next";
import { IndeksArchiveClient } from "@/components/PortalInteractiveArchive";
import { FeedContentSkeleton } from "@/components/RouteSkeletons";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Indeks Berita",
    description:
      "Arsip kronologis seluruh berita BRH Indonesia berdasarkan tanggal, rubrik, dan format.",
    pathname: "/indeks",
  });
}

export default async function IndeksPage() {
  const [categories, initialData] = await Promise.all([
    getCategoriesServer(true),
    getPaginatedArticlesServer({ page: 1, pageSize: 14 }),
  ]);

  return (
    <Suspense fallback={<FeedContentSkeleton variant="indeks" />}>
      <IndeksArchiveClient categories={categories} initialData={initialData} />
    </Suspense>
  );
}
