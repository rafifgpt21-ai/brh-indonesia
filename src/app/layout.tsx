import type { Metadata } from "next";
import { Inter, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { InstantNavigationProvider } from "@/components/InstantNavigationProvider";
import {
  buildOgImageDescriptor,
  buildSiteOgImagePath,
  cleanMetaText,
} from "@/lib/og-metadata";
import { getSiteSettingsServer } from "@/lib/site-config";
import { resolveSiteBaseUrl, toAbsoluteSiteUrl } from "@/lib/site-url";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ui",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-editorial",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-brand",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const siteName = settings.brand.siteName || "BRH Indonesia";
  const defaultTitle =
    settings.seo.defaultTitle || `${siteName} — Portal Berita Independen & Terverifikasi`;
  const defaultDescription = cleanMetaText(settings.seo.defaultDescription, 220);
  const siteOg = buildSiteOgImagePath(settings);
  const ogImage = buildOgImageDescriptor({
    baseUrl,
    imagePath: siteOg.imagePath,
    version: siteOg.version,
    alt: defaultTitle,
  });

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: defaultTitle,
      template: settings.seo.titleTemplate || `%s — ${siteName}`,
    },
    description: defaultDescription,
    robots: settings.seo.allowSearchIndexing
      ? { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1 } }
      : { index: false, follow: false },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName,
      url: baseUrl,
      title: defaultTitle,
      description: defaultDescription,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description: defaultDescription,
      images: [{ url: ogImage.url, alt: ogImage.alt }],
    },
    alternates: {
      canonical: baseUrl,
      types: {
        "application/rss+xml": `${baseUrl}/rss.xml`,
      },
    },
    verification: {
      google: settings.seo.googleVerification || undefined,
      other: settings.seo.bingVerification
        ? { "msvalidate.01": settings.seo.bingVerification }
        : undefined,
    },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const settings = await getSiteSettingsServer();
  const baseUrl = resolveSiteBaseUrl(settings.seo.siteUrl);
  const accent = settings.brand.accentColor || "#bf091c";

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    name: settings.brand.siteName,
    url: baseUrl,
    logo: settings.brand.logoUrl
      ? toAbsoluteSiteUrl(settings.brand.logoUrl, baseUrl)
      : `${baseUrl}/icon.png`,
    description: settings.seo.defaultDescription,
    publishingPrinciples: `${baseUrl}/pedoman-media-siber`,
    correctionsPolicy: `${baseUrl}/hak-jawab`,
    ethicsPolicy: `${baseUrl}/kode-etik`,
    masthead: `${baseUrl}/redaksi-kami`,
  };

  return (
    <html
      lang="id"
      className={`${inter.variable} ${newsreader.variable} ${plusJakarta.variable}`}
      style={
        accent !== "#bf091c"
          ? ({ "--accent-primary": accent, "--accent-text": accent } as React.CSSProperties)
          : undefined
      }
    >
      <head>
        <meta name="robots" content="max-image-preview:large" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
      </head>
      <body>
        <InstantNavigationProvider>{children}</InstantNavigationProvider>
      </body>
    </html>
  );
}
