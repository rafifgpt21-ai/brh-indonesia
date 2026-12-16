import type { Metadata } from "next";
import { permanentRedirect, redirect } from "next/navigation";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import { getArticleBySlugServer } from "@/lib/public-data";
import {
  getActiveAdSlotsServer,
  getSiteSettingsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const revalidate = 300;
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

  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");
  const title = article.seoTitle || article.title;
  const description = article.seoDescription || article.summary;
  const rawImg =
    article.ogImage ||
    article.coverImage ||
    article.expert?.avatarUrl ||
    settings.seo.defaultOgImage;
  const imageUrl = rawImg.startsWith("http") ? rawImg : `${baseUrl}${rawImg}`;

  return {
    title,
    description,
    robots: article.noIndex ? { index: false, follow: false } : { index: true, follow: true },
    alternates: {
      canonical: article.canonicalUrl || `${baseUrl}/berita/${article.slug}`,
    },
    openGraph: {
      type: "article",
      title,
      description,
      url: `${baseUrl}/berita/${article.slug}`,
      publishedTime: article.publishedAt ?? undefined,
      modifiedTime: article.updatedAt,
      section: article.category,
      tags: article.tags,
      images: [{ url: imageUrl, width: 1200, height: 675, alt: article.coverCaption || title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function ArticlePage(props: PageProps<"/berita/[slug]">) {
  const { slug } = await props.params;
  const [settings, { article, related, liveEntries, reactions }] = await Promise.all([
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

  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");
  const rawDisplayImg =
    article?.coverImage || article?.expert?.avatarUrl || settings.seo.defaultOgImage;
  const imageUrl = article
    ? rawDisplayImg.startsWith("http")
      ? rawDisplayImg
      : `${baseUrl}${rawDisplayImg}`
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
            url: settings.brand.logoUrl || `${baseUrl}/icon.png`,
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
        ads={ads}
        settings={settings}
      />
    </>
  );
}
