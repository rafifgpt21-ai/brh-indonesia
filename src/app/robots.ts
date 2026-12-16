import type { MetadataRoute } from "next";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);

  if (!settings.seo.allowSearchIndexing) {
    return {
      rules: [
        {
          userAgent: "*",
          allow: ["/og/", "/api/media/"],
          disallow: "/",
        },
      ],
    };
  }

  const rules: MetadataRoute.Robots["rules"] = [
    {
      userAgent: "*",
      allow: ["/", "/og/", "/api/media/"],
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
