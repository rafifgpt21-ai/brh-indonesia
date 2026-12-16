import type { Metadata } from "next";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import { getArticleBySlugServer } from "@/lib/public-data";
import { getActiveAdSlotsServer, getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 30;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/live/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const { article } = await getArticleBySlugServer(slug, false);
  if (!article) return { title: "Liputan Langsung Tidak Ditemukan" };
  return {
    title: `LIVE: ${article.title}`,
    description: article.summary,
  };
}

export default async function LiveBlogPage(props: PageProps<"/live/[slug]">) {
  const { slug } = await props.params;
  const [settings, { article, related, liveEntries, reactions }] = await Promise.all([
    getSiteSettingsServer(),
    getArticleBySlugServer(slug, false),
  ]);
  const ads = article ? await getActiveAdSlotsServer(article.category) : {};

  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");
  const liveJsonLd = article
    ? {
        "@context": "https://schema.org",
        "@type": "LiveBlogPosting",
        headline: article.title,
        description: article.summary,
        coverageStartTime: article.publishedAt ?? article.createdAt,
        dateModified: article.updatedAt,
        liveBlogUpdate: liveEntries.slice(0, 15).map((e) => ({
          "@type": "BlogPosting",
          headline: e.title || article.title,
          articleBody: e.content,
          datePublished: e.createdAt,
          author: settings.features.showArticleAuthor
            ? { "@type": "Person", name: e.author?.name ?? "Tim Liputan BRH" }
            : { "@type": "Organization", name: "Tim Liputan BRH" },
        })),
        publisher: { "@type": "Organization", name: settings.brand.siteName, url: baseUrl },
      }
    : null;

  return (
    <>
      {liveJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(liveJsonLd) }}
        />
      )}
      <ArticleDetailView
        article={article}
        relatedArticles={related}
        liveEntries={liveEntries}
        reactions={reactions}
        ads={ads}
        settings={settings}
      />
    </>
  );
}
