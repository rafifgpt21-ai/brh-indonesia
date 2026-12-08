import type { Metadata } from "next";
import { PublicSubmissionForm } from "@/components/PublicSubmissionForm";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Kirim Laporan Warga & Kontak Redaksi",
  description: "Saluran informasi publik (Tip Line), pengajuan iklan, dan kontak resmi redaksi BRH Indonesia.",
};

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
