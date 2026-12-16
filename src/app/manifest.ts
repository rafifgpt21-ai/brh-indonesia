import type { MetadataRoute } from "next";
import { getSiteSettingsServer } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const settings = await getSiteSettingsServer();
  return {
    name: settings.brand.siteName || "BRH Indonesia",
    short_name: settings.brand.siteName?.slice(0, 12) || "BRH ID",
    description:
      settings.brand.tagline ||
      "Jejaring Media, Analisis & Perspektif. Membaca Peristiwa, Memahami Dunia.",
    start_url: "/",
    display: "standalone",
    background_color: "#e8edf2",
    theme_color: settings.brand.accentColor || "#bf091c",
    lang: "id",
    icons: [
      {
        src: "/icon.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
