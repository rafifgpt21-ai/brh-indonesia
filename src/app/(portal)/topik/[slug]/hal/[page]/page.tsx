import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { parseStaticPageParam, TopicDossierListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getTagBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/topik/[slug]/hal/[page]">): Promise<Metadata> {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  const [tag, settings] = await Promise.all([
    getTagBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!tag || !page) return { title: "Topik Tidak Ditemukan" };
  const title = `Topik #${tag.name} — Halaman ${page}`;
  const description = tag.description || `Kumpulan liputan terbaru terkait topik ${tag.name}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: page > 1 ? `/topik/${tag.slug}/hal/${page}` : `/topik/${tag.slug}`,
    imagePath: `/og/section/topik/${encodeURIComponent(tag.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([tag.name, tag.description]),
  });
}

export default async function TopicDossierPaginatedPage(
  props: PageProps<"/topik/[slug]/hal/[page]">,
) {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  if (!page) notFound();
  if (page === 1) permanentRedirect(`/topik/${slug}`);
  return <TopicDossierListingView slug={slug} page={page} />;
}
