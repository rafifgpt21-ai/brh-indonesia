import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { parseStaticPageParam, RubricListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getCategoryBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/rubrik/[slug]/hal/[page]">): Promise<Metadata> {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  const [{ category }, settings] = await Promise.all([
    getCategoryBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!category || !page) return { title: "Rubrik Tidak Ditemukan" };
  const baseTitle = category.seoTitle || `Rubrik ${category.name}`;
  const title = `${baseTitle} — Halaman ${page}`;
  const description =
    category.seoDescription ||
    category.description ||
    `Berita terbaru rubrik ${category.name} di ${settings.brand.siteName}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: page > 1 ? `/rubrik/${category.slug}/hal/${page}` : `/rubrik/${category.slug}`,
    imagePath: `/og/section/rubrik/${encodeURIComponent(category.slug)}`,
    imageAlt: baseTitle,
    imageVersion: buildOgVersionTag([
      category.name,
      category.description,
      category.coverImage,
      category.accentColor,
    ]),
  });
}

export default async function RubricPaginatedPage(props: PageProps<"/rubrik/[slug]/hal/[page]">) {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  if (!page) notFound();
  if (page === 1) permanentRedirect(`/rubrik/${slug}`);
  return <RubricListingView slug={slug} page={page} />;
}
