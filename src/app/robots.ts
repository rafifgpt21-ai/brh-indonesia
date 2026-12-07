import type { MetadataRoute } from "next";
import { getSiteSettingsServer } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSiteSettingsServer();
  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");

  if (!settings.seo.allowSearchIndexing) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }

  const rules: MetadataRoute.Robots["rules"] = [
    {
      userAgent: "*",
      allow: "/",
      disallow: ["/redaksi", "/redaksi/", "/api/"],
    },
  ];

  if (!settings.seo.allowAiCrawlers) {
    rules.push(
      { userAgent: "GPTBot", disallow: "/" },
      { userAgent: "CCBot", disallow: "/" },
      { userAgent: "ClaudeBot", disallow: "/" },
      { userAgent: "Google-Extended", disallow: "/" },
      { userAgent: "Bytespider", disallow: "/" },
    );
  }

  return {
    rules,
    sitemap: [`${baseUrl}/sitemap.xml`, `${baseUrl}/news-sitemap.xml`],
  };
}
