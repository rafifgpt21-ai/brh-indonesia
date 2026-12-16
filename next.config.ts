import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // Ensure Open Graph & Twitter tags always render synchronously inside <head>
  // for WhatsApp, Facebook (Facebot / facebookexternalhit / meta-externalhit),
  // Telegram, LINE, X, and all link-preview scrapers.
  htmlLimitedBots: /.*/,
  serverExternalPackages: ["sharp"],
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 3600,
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
};

export default nextConfig;
