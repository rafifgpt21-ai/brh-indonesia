import type { Metadata } from "next";
import { PortalChrome } from "@/components/PortalChrome";
import { ReaderHubClient } from "@/components/ReaderHubClient";
import { getCurrentSession } from "@/lib/auth";
import { getPublishedArticlesServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Daftar Baca Tersimpan",
  description: "Berita yang Anda simpan untuk dibaca kembali kapan saja, termasuk saat luring.",
};

export default async function TersimpanPage() {
  const [session, settings, categories, navItems, trendingTags, articles] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getPublishedArticlesServer(24),
  ]);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <ReaderHubClient mode="saved" categories={categories} recentArticles={articles} />
      </div>
    </PortalChrome>
  );
}
