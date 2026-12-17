import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { KolomIndexListingView, parseStaticPageParam } from "@/components/PortalListingViews";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata(props: PageProps<"/kolom/hal/[page]">): Promise<Metadata> {
  const { page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: page ? `Kolom Pakar — Halaman ${page}` : "Kolom Pakar",
    description:
      "Analisis, opini, dan pandangan mendalam dari para pakar, akademisi, dan praktisi di BRH Indonesia.",
    pathname: page && page > 1 ? `/kolom/hal/${page}` : "/kolom",
  });
}

export default async function KolomPakarPaginatedPage(props: PageProps<"/kolom/hal/[page]">) {
  const { page: rawPage } = await props.params;
  const page = parseStaticPageParam(rawPage);
  if (!page) notFound();
  if (page === 1) permanentRedirect("/kolom");
  return <KolomIndexListingView page={page} />;
}
