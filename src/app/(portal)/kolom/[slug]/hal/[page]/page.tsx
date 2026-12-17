import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ExpertProfileListingView, parseStaticPageParam } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getExpertBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/kolom/[slug]/hal/[page]">): Promise<Metadata> {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  const [expert, settings] = await Promise.all([
    getExpertBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!expert || !page) return { title: "Pakar Tidak Ditemukan" };
  const title = `${expert.name} — Kolom Pakar (Halaman ${page})`;
  const description =
    expert.bio ||
    `Kumpulan tulisan dan analisis ${expert.name}${expert.title ? ` (${expert.title})` : ""} di Kolom Pakar ${settings.brand.siteName}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: page > 1 ? `/kolom/${expert.slug}/hal/${page}` : `/kolom/${expert.slug}`,
    type: "profile",
    imagePath: `/og/section/kolom/${encodeURIComponent(expert.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([expert.name, expert.title, expert.avatarUrl]),
  });
}

export default async function ExpertProfilePaginatedPage(
  props: PageProps<"/kolom/[slug]/hal/[page]">,
) {
  const { slug, page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  if (!page) notFound();
  if (page === 1) permanentRedirect(`/kolom/${slug}`);
  return <ExpertProfileListingView slug={slug} page={page} />;
}
