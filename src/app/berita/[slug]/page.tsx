import type { Metadata } from "next";
import { ArticleDetailView } from "@/components/ArticleDetailView";
import { getCurrentSession } from "@/lib/auth";
import { canEditArticle } from "@/lib/permissions";
import { getArticleBySlugServer } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/berita/[slug]">,
): Promise<Metadata> {
  const { slug } = await props.params;
  const { article } = await getArticleBySlugServer(slug, false);
  if (!article) {
    return { title: "Artikel Tidak Ditemukan" };
  }
  return {
    title: article.title,
    description: article.summary,
  };
}

export default async function ArticlePage(props: PageProps<"/berita/[slug]">) {
  const { slug } = await props.params;
  const session = await getCurrentSession();
  const { article, related } = await getArticleBySlugServer(slug, Boolean(session));

  const editable =
    Boolean(article && session) &&
    canEditArticle(session!.account, article!);

  return (
    <ArticleDetailView
      article={article}
      relatedArticles={related}
      editable={editable}
      isAuthenticated={Boolean(session)}
    />
  );
}
