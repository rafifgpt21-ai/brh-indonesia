import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // Ensure Open Graph & Twitter tags always render synchronously inside <head>
  // for WhatsApp, Facebook (Facebot / facebookexternalhit / meta-externalhit),
  // Telegram, LINE, X, and all link-preview scrapers.
  htmlLimitedBots: /.*/,
  serverExternalPackages: ["sharp", "libheif-js"],
  images: {
    formats: ["image/avif", "image/webp"],
    // 31 days cache + compact breakpoints to minimize Vercel Image Optimization usage
    minimumCacheTTL: 2678400,
    deviceSizes: [640, 828, 1080, 1280],
    imageSizes: [64, 128, 256, 384],
  },
  experimental: {
    staleTimes: {
      dynamic: 120,
      static: 600,
    },
  },
  async redirects() {
    return [
      // Legacy homepage query redirects handled at CDN routing layer (0 Proxy/Function invocations)
      {
        source: "/",
        has: [{ type: "query", key: "q", value: "(?<q>.+)" }],
        destination: "/cari?q=:q",
        permanent: false,
      },
      {
        source: "/",
        has: [{ type: "query", key: "kategori", value: "(?<kategori>(?!Semua$).+)" }],
        destination: "/rubrik/:kategori",
        permanent: false,
      },
      // Legacy admin/login aliases (0 Proxy invocations)
      {
        source: "/login",
        destination: "/redaksi/masuk",
        permanent: false,
      },
      {
        source: "/admin/login",
        destination: "/redaksi/masuk",
        permanent: false,
      },
      {
        source: "/admin",
        destination: "/redaksi",
        permanent: false,
      },
      {
        source: "/admin/:path*",
        destination: "/redaksi",
        permanent: false,
      },
      // Canonical static ISR pagination redirects (?page=N -> /hal/N) so listing routes stay 100% CDN-cached
      {
        source: "/rubrik/:slug",
        has: [{ type: "query", key: "page", value: "(?<page>[2-9]|[1-9]\\d+)" }],
        destination: "/rubrik/:slug/hal/:page",
        permanent: true,
      },
      {
        source: "/kolom",
        has: [{ type: "query", key: "page", value: "(?<page>[2-9]|[1-9]\\d+)" }],
        destination: "/kolom/hal/:page",
        permanent: true,
      },
      {
        source: "/kolom/:slug",
        has: [{ type: "query", key: "page", value: "(?<page>[2-9]|[1-9]\\d+)" }],
        destination: "/kolom/:slug/hal/:page",
        permanent: true,
      },
      {
        source: "/topik/:slug",
        has: [{ type: "query", key: "page", value: "(?<page>[2-9]|[1-9]\\d+)" }],
        destination: "/topik/:slug/hal/:page",
        permanent: true,
      },
      {
        source: "/penulis/:username",
        has: [{ type: "query", key: "page", value: "(?<page>[2-9]|[1-9]\\d+)" }],
        destination: "/penulis/:username/hal/:page",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/brand/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/icon.png",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
