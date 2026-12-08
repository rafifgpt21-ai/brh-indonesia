import type { Metadata } from "next";
import { PortalChrome } from "@/components/PortalChrome";
import { ReaderHubClient } from "@/components/ReaderHubClient";
import { getPublishedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Untuk Anda",
  description: "Berita pilihan berdasarkan rubrik dan topik yang Anda ikuti di BRH Indonesia.",
};

export default async function UntukAndaPage() {
  const [settings, categories, navItems, trendingTags, articles] = await Promise.all([
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getPublishedArticlesServer(30),
  ]);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
    >
      <div className="page-wrap portal-page-wrap">
        <ReaderHubClient mode="foryou" categories={categories} recentArticles={articles} />
      </div>
    </PortalChrome>
  );
}
