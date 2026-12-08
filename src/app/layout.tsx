import type { Metadata } from "next";
import { Inter, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { InstantNavigationProvider } from "@/components/InstantNavigationProvider";
import { getSiteSettingsServer } from "@/lib/site-config";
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
  const baseUrl = settings.seo.siteUrl || "https://brh.id";
  const ogImage = settings.seo.defaultOgImage?.startsWith("http")
    ? settings.seo.defaultOgImage
    : `${baseUrl.replace(/\/+$/, "")}${settings.seo.defaultOgImage || "/api/media/placeholders/jakarta-transit.jpg"}`;

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: settings.seo.defaultTitle || `${settings.brand.siteName} — Portal Berita`,
      template: settings.seo.titleTemplate || `%s — ${settings.brand.siteName}`,
    },
    description: settings.seo.defaultDescription,
    robots: settings.seo.allowSearchIndexing
      ? { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1 } }
      : { index: false, follow: false },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: settings.brand.siteName,
      title: settings.seo.defaultTitle,
      description: settings.seo.defaultDescription,
      images: [{ url: ogImage, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: settings.seo.defaultTitle,
      description: settings.seo.defaultDescription,
      images: [ogImage],
    },
    alternates: {
      types: {
        "application/rss+xml": `${baseUrl.replace(/\/+$/, "")}/rss.xml`,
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
  const baseUrl = (settings.seo.siteUrl || "https://brh.id").replace(/\/+$/, "");
  const accent = settings.brand.accentColor || "#bf091c";

  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    name: settings.brand.siteName,
    url: baseUrl,
    logo: settings.brand.logoUrl || `${baseUrl}/icon.png`,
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
