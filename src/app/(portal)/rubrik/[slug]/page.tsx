import type { Metadata } from "next";
import { RubricListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getCategoryBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/rubrik/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [{ category }, settings] = await Promise.all([
    getCategoryBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!category) return { title: "Rubrik Tidak Ditemukan" };
  const title = category.seoTitle || `Rubrik ${category.name}`;
  const description =
    category.seoDescription ||
    category.description ||
    `Berita terbaru rubrik ${category.name} di ${settings.brand.siteName}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/rubrik/${category.slug}`,
    imagePath: `/og/section/rubrik/${encodeURIComponent(category.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([
      category.name,
      category.description,
      category.coverImage,
      category.accentColor,
    ]),
    alternates: { types: { "application/rss+xml": `/rubrik/${category.slug}/rss.xml` } },
  });
}

export default async function RubricPage(props: PageProps<"/rubrik/[slug]">) {
  const { slug } = await props.params;
  return <RubricListingView slug={slug} page={1} />;
}
