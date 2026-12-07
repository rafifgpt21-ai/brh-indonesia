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
  title: "Kirim Laporan Warga & Kontak Redaksi",
  description: "Saluran informasi publik (Tip Line), pengajuan iklan, dan kontak resmi redaksi BRH Indonesia.",
};

export default async function KirimLaporanPage() {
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
            Kirim Laporan Warga &amp; Kontak
          </h1>
          <p className="lead-deck" style={{ margin: 0, maxWidth: 820 }}>
            Kirim informasi peristiwa, usulan liputan, atau pertanyaan kerja sama ke redaksi. Identitas pelapor dilindungi sesuai Kode Etik Jurnalistik.
          </p>
        </div>
        <PublicSubmissionForm
          defaultType="TIP_LINE"
          allowedTypes={[
            { value: "TIP_LINE", label: "Laporan Warga / Informasi Liputan (Tip Line)" },
            { value: "ADVERTISING", label: "Pemasangan Iklan & Kerja Sama Media" },
            { value: "GENERAL", label: "Pertanyaan Umum Redaksi" },
          ]}
        />
      </div>
    </PortalChrome>
  );
}
