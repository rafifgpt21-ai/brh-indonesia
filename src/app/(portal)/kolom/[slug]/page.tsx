import type { Metadata } from "next";
import { ExpertProfileListingView } from "@/components/PortalListingViews";
import { buildOgVersionTag, buildPortalPageMetadata } from "@/lib/og-metadata";
import { getExpertBySlugServer } from "@/lib/public-data";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/kolom/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const [expert, settings] = await Promise.all([
    getExpertBySlugServer(slug),
    getSiteSettingsServer(),
  ]);
  if (!expert) return { title: "Pakar Tidak Ditemukan" };
  const title = `${expert.name} — Kolom Pakar`;
  const description =
    expert.bio ||
    `Kumpulan tulisan dan analisis ${expert.name}${expert.title ? ` (${expert.title})` : ""} di Kolom Pakar ${settings.brand.siteName}.`;
  return buildPortalPageMetadata({
    settings,
    title,
    description,
    pathname: `/kolom/${expert.slug}`,
    type: "profile",
    imagePath: `/og/section/kolom/${encodeURIComponent(expert.slug)}`,
    imageAlt: title,
    imageVersion: buildOgVersionTag([expert.name, expert.title, expert.avatarUrl]),
  });
}

export default async function ExpertProfilePage(props: PageProps<"/kolom/[slug]">) {
  const { slug } = await props.params;
  return <ExpertProfileListingView slug={slug} page={1} />;
}
