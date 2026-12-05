import type { Metadata } from "next";
import { Inter, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { NewsroomProvider } from "@/lib/news-store";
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

export const metadata: Metadata = {
  title: {
    default: "BRH Indonesia — Portal Berita & Ruang Redaksi",
    template: "%s — BRH Indonesia",
  },
  description:
    "Portal berita nasional independen BRH Indonesia dengan ruang redaksi multi-akun.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${newsreader.variable} ${plusJakarta.variable}`}
    >
      <body>
        <NewsroomProvider>{children}</NewsroomProvider>
      </body>
    </html>
  );
}
