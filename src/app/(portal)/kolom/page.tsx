import type { Metadata } from "next";
import { KolomIndexListingView } from "@/components/PortalListingViews";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Kolom Pakar",
    description:
      "Analisis, opini, dan pandangan mendalam dari para pakar, akademisi, dan praktisi di BRH Indonesia.",
    pathname: "/kolom",
  });
}

export default async function KolomPakarIndexPage() {
  return <KolomIndexListingView page={1} />;
}
