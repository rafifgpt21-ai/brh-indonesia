import type { Metadata } from "next";
import { ReaderHubClient } from "@/components/ReaderHubClient";
import { getPublishedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer } from "@/lib/site-config";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Untuk Anda",
  description: "Berita pilihan berdasarkan rubrik dan topik yang Anda ikuti di BRH Indonesia.",
};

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
