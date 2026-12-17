import type { Metadata } from "next";
import { ReaderHubClient } from "@/components/ReaderHubClient";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getPublishedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Untuk Anda",
    description: "Berita pilihan berdasarkan rubrik dan topik yang Anda ikuti di BRH Indonesia.",
    pathname: "/untuk-anda",
  });
}

export default async function UntukAndaPage() {
  const [categories, articles] = await Promise.all([
    getCategoriesServer(true),
    getPublishedArticlesServer(30),
  ]);

  return (
    <div className="page-wrap portal-page-wrap">
      <ReaderHubClient mode="foryou" categories={categories} recentArticles={articles} />
    </div>
  );
}
