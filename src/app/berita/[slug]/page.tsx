import type { Metadata } from "next";
import { permanentRedirect, redirect } from "next/navigation";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import { getCurrentSession } from "@/lib/auth";
import { canEditArticle } from "@/lib/permissions";
import { getArticleBySlugServer } from "@/lib/public-data";
import {
  getActiveAdSlotsServer,
  getSiteSettingsServer,
  lookupUrlRedirectServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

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
  const rawImg = article.ogImage || article.coverImage;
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
  const [session, settings] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
  ]);
  const { article, related, liveEntries, reactions } = await getArticleBySlugServer(
    slug,
    Boolean(session),
  );

  // Automatic 301/302 redirect lookup if article slug was moved!
  if (!article) {
    const redir = await lookupUrlRedirectServer(`/berita/${slug}`);
    if (redir) {
      if (redir.statusCode === 301) permanentRedirect(redir.toPath);
      redirect(redir.toPath);
    }
  }

  const ads = article ? await getActiveAdSlotsServer(article.category) : {};
  const editable = Boolean(article && session) && canEditArticle(session!.account, article!);

  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");
  const imageUrl = article
    ? article.coverImage.startsWith("http")
      ? article.coverImage
      : `${baseUrl}${article.coverImage}`
    : "";

  const newsArticleJsonLd = article
    ? {
        "@context": "https://schema.org",
        "@type": article.isLiveBlog ? "LiveBlogPosting" : "NewsArticle",
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": `${baseUrl}/berita/${article.slug}`,
        },
        headline: article.title.slice(0, 110),
        description: article.summary,
        image: [imageUrl],
        datePublished: article.publishedAt ?? article.createdAt,
        dateModified: article.updatedAt,
        articleSection: article.category,
        keywords: article.tags.join(", "),
        isAccessibleForFree: article.accessLevel === "FREE",
        author: {
          "@type": "Person",
          name: article.author?.name ?? "Redaksi BRH Indonesia",
          url: article.author?.username ? `${baseUrl}/penulis/${article.author.username}` : `${baseUrl}/redaksi-kami`,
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
        editable={editable}
        isAuthenticated={Boolean(session)}
      />
    </>
  );
}
