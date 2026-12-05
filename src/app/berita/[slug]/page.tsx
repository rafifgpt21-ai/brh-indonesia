import { ArticleDetailView } from "@/components/ArticleDetailView";

export default async function ArticlePage(props: PageProps<"/berita/[slug]">) {
  const { slug } = await props.params;
  return <ArticleDetailView slug={slug} />;
}
