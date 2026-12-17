import type { Metadata } from "next";
import { permanentRedirect, redirect } from "next/navigation";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import {
  buildOgImageDescriptor,
  buildOgVersionTag,
  cleanMetaText,
} from "@/lib/og-metadata";
import { getArticleBySlugServer } from "@/lib/public-data";
import {
  getActiveAdSlotsServer,
  getSiteSettingsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "@/lib/site-url";

export const revalidate = 86400;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(
  props: PageProps<"/berita/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const [{ article }, settings] = await Promise.all([
    getArticleBySlugServer(slug, false),
    getSiteSettingsServer(),
  ]);
  if (!article) {
    return { title: "Artikel Tidak Ditemukan" };
  }

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const siteName = settings.brand.siteName || "BRH Indonesia";
  const title = cleanMetaText(article.seoTitle || article.title, 120);
  const description = cleanMetaText(
    article.seoDescription || article.summary || settings.seo.defaultDescription,
    220,
  );
  const articleUrl = `${baseUrl}/berita/${article.slug}`;
  const ogVersion = buildOgVersionTag([
    article.updatedAt,
    article.ogImage,
    article.coverImage,
    article.expert?.avatarUrl,
    String(article.coverFocalX ?? ""),
    String(article.coverFocalY ?? ""),
  ]);
  const ogImage = buildOgImageDescriptor({
    baseUrl,
    imagePath: `/og/article/${encodeURIComponent(article.slug)}`,
    version: ogVersion,
    alt: article.coverCaption || title,
  });

  const authorNames = article.expert
    ? [article.expert.name]
    : settings.features.showArticleAuthor && article.author?.name
      ? [article.author.name]
      : [siteName];

  return {
    title,
    description,
    robots: article.noIndex ? { index: false, follow: false } : { index: true, follow: true },
    alternates: {
      canonical: article.canonicalUrl || articleUrl,
    },
    openGraph: {
      type: "article",
      locale: "id_ID",
      siteName,
      title,
      description,
      url: articleUrl,
      publishedTime: article.publishedAt ?? undefined,
      modifiedTime: article.updatedAt,
      section: article.expert ? "Kolom Pakar" : article.category,
      authors: authorNames,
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

export default async function ArticlePage(props: PageProps<"/berita/[slug]">) {
  const { slug } = await props.params;
  const [settings, { article, related, liveEntries, reactions, commentCount }] = await Promise.all([
    getSiteSettingsServer(),
    getArticleBySlugServer(slug, false),
  ]);

  // Automatic 301/302 redirect lookup if article slug was moved!
  if (!article) {
    const redir = await lookupUrlRedirectServer(`/berita/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
  }

  const ads = article ? await getActiveAdSlotsServer(article.category) : {};

  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const ogVersion = article
    ? buildOgVersionTag([
        article.updatedAt,
        article.ogImage,
        article.coverImage,
        article.expert?.avatarUrl,
      ])
    : "";
  const imageUrl = article
    ? `${baseUrl}/og/article/${encodeURIComponent(article.slug)}?v=${ogVersion}`
    : "";

  const newsArticleJsonLd = article
    ? {
        "@context": "https://schema.org",
        "@type": article.isLiveBlog
          ? "LiveBlogPosting"
          : article.expert
            ? "OpinionNewsArticle"
            : "NewsArticle",
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": `${baseUrl}/berita/${article.slug}`,
        },
        headline: article.title.slice(0, 110),
        description: article.summary,
        image: [imageUrl],
        datePublished: article.publishedAt ?? article.createdAt,
        dateModified: article.updatedAt,
        articleSection: article.expert ? "Kolom Pakar" : article.category,
        keywords: article.tags.join(", "),
        isAccessibleForFree: article.accessLevel === "FREE",
        author: article.expert
          ? {
              "@type": "Person",
              name: article.expert.name,
              url: `${baseUrl}/kolom/${article.expert.slug}`,
              ...(article.expert.title ? { jobTitle: article.expert.title } : {}),
            }
          : settings.features.showArticleAuthor
            ? {
                "@type": "Person",
                name: article.author?.name ?? "Redaksi BRH Indonesia",
                url: article.author?.username
                  ? `${baseUrl}/penulis/${article.author.username}`
                  : `${baseUrl}/redaksi-kami`,
              }
            : {
                "@type": "Organization",
                name: settings.brand.siteName,
                url: `${baseUrl}/redaksi-kami`,
              },
        publisher: {
          "@type": "NewsMediaOrganization",
          name: settings.brand.siteName,
          logo: {
            "@type": "ImageObject",
            url: settings.brand.logoUrl
              ? toAbsoluteSiteUrl(settings.brand.logoUrl, baseUrl)
              : `${baseUrl}/icon.png`,
          },
        },
      }
    : null;

  return (
    <>
      {newsArticleJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(newsArticleJsonLd) }}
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
