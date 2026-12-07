import type { Metadata } from "next";
import { PortalChrome } from "@/components/PortalChrome";
import { PublicSubmissionForm } from "@/components/PublicSubmissionForm";
import { getCurrentSession } from "@/lib/auth";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hak Jawab & Permintaan Koreksi",
  description: "Formulir layanan Hak Jawab dan Koreksi gratis sesuai UU Pers No. 40/1999 dan Pedoman Media Siber Dewan Pers.",
};

export default async function HakJawabPage() {
  const [session, settings, categories, navItems, trendingTags] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
  ]);

  return (
    <PortalChrome
      settings={settings}
      categories={categories}
      navItems={navItems}
      trendingTags={trendingTags}
      isAuthenticated={Boolean(session)}
    >
      <div className="page-wrap portal-page-wrap">
        <div className="portal-page-header">
          <h1 className="headline-lead" style={{ margin: "0 0 8px", fontSize: "clamp(26px, 3vw, 36px)" }}>
            Hak Jawab &amp; Permintaan Koreksi
          </h1>
          <p className="lead-deck" style={{ margin: 0, maxWidth: 820 }}>
            Layanan gratis sesuai UU Pers No. 40/1999 dan Pedoman Media Siber Dewan Pers. Setiap ralat dan hak jawab ditautkan langsung pada berita terkait.
          </p>
        </div>
        <PublicSubmissionForm
          defaultType="RIGHT_OF_REPLY"
          allowedTypes={[
            { value: "RIGHT_OF_REPLY", label: "Hak Jawab (Klarifikasi Pihak Terkait)" },
            { value: "CORRECTION", label: "Permintaan Koreksi / Ralat Fakta" },
          ]}
        />
      </div>
    </PortalChrome>
  );
}
