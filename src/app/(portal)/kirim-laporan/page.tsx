import type { Metadata } from "next";
import { PublicSubmissionForm } from "@/components/PublicSubmissionForm";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 86400;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Kirim Laporan Warga & Kontak Redaksi",
    description:
      "Saluran informasi publik (Tip Line), pengajuan iklan, dan kontak resmi redaksi BRH Indonesia.",
    pathname: "/kirim-laporan",
  });
}

export default function KirimLaporanPage() {
  return (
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
  );
}
