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
    title: "Daftar Baca Tersimpan",
    description: "Berita yang Anda simpan untuk dibaca kembali kapan saja, termasuk saat luring.",
    pathname: "/tersimpan",
  });
}

export default async function TersimpanPage() {
  const [categories, articles] = await Promise.all([
    getCategoriesServer(true),
    getPublishedArticlesServer(24),
  ]);

  return (
    <div className="page-wrap portal-page-wrap">
      <ReaderHubClient mode="saved" categories={categories} recentArticles={articles} />
    </div>
  );
}
