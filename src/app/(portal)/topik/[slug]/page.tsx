import type { Metadata } from "next";
import { TopicDossierListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getTagBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/topik/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [tag, settings] = await Promise.all([
    getTagBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!tag) return { title: "Topik Tidak Ditemukan" };
  const title = `Topik #${tag.name}`;
  const description = tag.description || `Kumpulan liputan terbaru terkait topik ${tag.name}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/topik/${tag.slug}`,
    imagePath: `/og/section/topik/${encodeURIComponent(tag.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([tag.name, tag.description]),
  });
}

export default async function TopicDossierPage(props: PageProps<"/topik/[slug]">) {
  const { slug } = await props.params;
  return <TopicDossierListingView slug={slug} page={1} />;
}
