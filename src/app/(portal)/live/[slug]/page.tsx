import type { Metadata } from "next";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import {
  buildOgImageDescriptor,
  buildOgVersionTag,
  cleanMetaText,
} from "@/lib/og-metadata";
import { getArticleBySlugServer } from "@/lib/public-data";
import { getActiveAdSlotsServer, getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const revalidate = 300;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/live/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [{ article }, settings] = await Promise.all([
    getArticleBySlugServer(slug, false),
    getSiteSettingsServer(),
  ]);
  if (!article) return { title: "Liputan Langsung Tidak Ditemukan" };

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const siteName = settings.brand.siteName || "BRH Indonesia";
  const title = cleanMetaText(`LIVE: ${article.seoTitle || article.title}`, 120);
  const description = cleanMetaText(
    article.seoDescription || article.summary || settings.seo.defaultDescription,
    220,
  );
  const liveUrl = `${baseUrl}/live/${article.slug}`;
  const ogVersion = buildOgVersionTag([
    article.updatedAt,
    article.ogImage,
    article.coverImage,
  ]);
  const ogImage = buildOgImageDescriptor({
    baseUrl,
    imagePath: `/og/article/${encodeURIComponent(article.slug)}`,
    version: ogVersion,
    alt: article.coverCaption || title,
  });

  return {
    title,
    description,
    alternates: { canonical: liveUrl },
    openGraph: {
      type: "article",
      locale: "id_ID",
      siteName,
      title,
      description,
      url: liveUrl,
      publishedTime: article.publishedAt ?? undefined,
      modifiedTime: article.updatedAt,
      section: article.category,
      tags: article.tags,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: ogImage.url, alt: ogImage.alt }],
    },
  };
}

export default async function LiveBlogPage(props: PageProps<"/live/[slug]">) {
  const { slug } = await props.params;
  const [settings, { article, related, liveEntries, reactions, commentCount }] = await Promise.all([
    getSiteSettingsServer(),
    getArticleBySlugServer(slug, false),
  ]);
  const ads = article ? await getActiveAdSlotsServer(article.category) : {};

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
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
        initialCommentCount={commentCount}
        ads={ads}
        settings={settings}
      />
    </>
  );
}
