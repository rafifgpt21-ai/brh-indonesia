import type { Metadata } from "next";
import { ReaderHubClient } from "@/components/ReaderHubClient";
import { getPublishedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer } from "@/lib/site-config";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Daftar Baca Tersimpan",
  description: "Berita yang Anda simpan untuk dibaca kembali kapan saja, termasuk saat luring.",
};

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
