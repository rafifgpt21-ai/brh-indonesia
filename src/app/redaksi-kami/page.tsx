import type { Metadata } from "next";
import Link from "next/link";
import { PortalChrome } from "@/components/PortalChrome";
import { getCurrentSession } from "@/lib/auth";
import { getInitials } from "@/lib/format";
import { ROLE_LABELS, type EditorRole } from "@/lib/news-types";
import { getMastheadTeamServer } from "@/lib/public-data";
import {
  getCategoriesServer,
  getNavigationServer,
  getSiteSettingsServer,
  getTrendingTagsServer,
} from "@/lib/site-config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Susunan Redaksi (Box Redaksi)",
  description: "Identitas badan hukum, alamat kantor, penanggung jawab, dan susunan tim redaksi BRH Indonesia sesuai standar Dewan Pers.",
};

export default async function MastheadPage() {
  const [session, settings, categories, navItems, trendingTags, team] = await Promise.all([
    getCurrentSession(),
    getSiteSettingsServer(),
    getCategoriesServer(true),
    getNavigationServer(),
    getTrendingTagsServer(),
    getMastheadTeamServer(),
  ]);

  const { company, brand } = settings;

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
          <span className="desk-tag">Transparansi Media Siber · Dewan Pers</span>
          <h1 className="headline-lead" style={{ margin: "6px 0 16px", fontSize: "clamp(26px, 3vw, 36px)" }}>
            Susunan Redaksi {brand.siteName}
          </h1>

          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 16,
              paddingTop: 16,
              borderTop: "1px solid var(--seam)",
              fontSize: 13,
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)" }}>
                Badan Hukum Perusahaan Pers
              </div>
              <strong style={{ display: "block", fontSize: 15, marginTop: 4 }}>{company.legalEntity}</strong>
              <p style={{ margin: "6px 0 0", color: "var(--text-secondary)" }}>{company.address}</p>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)" }}>
                Kontak Resmi &amp; Pengaduan
              </div>
              <p style={{ margin: "4px 0 0", color: "var(--text-secondary)" }}>
                Telepon: {company.phone}<br />
                Email Redaksi: <a href={`mailto:${company.editorialEmail}`}>{company.editorialEmail}</a><br />
                Hak Jawab / Koreksi: <a href={`mailto:${company.complaintsEmail}`}>{company.complaintsEmail}</a><br />
                Iklan &amp; Kerja Sama: <a href={`mailto:${company.advertisingEmail}`}>{company.advertisingEmail}</a>
              </p>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--text-muted)" }}>
                Status Standar Dewan Pers
              </div>
              <p style={{ margin: "4px 0 10px", color: "var(--text-secondary)" }}>{company.dewanPersStatus}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link href="/pedoman-media-siber" className="btn-raised btn-compact">Pedoman Media Siber</Link>
                <Link href="/hak-jawab" className="btn-raised btn-compact">Ajukan Hak Jawab</Link>
              </div>
            </div>
          </section>
        </div>

        <h2 className="section-heading">Tim Redaksi Aktif ({team.length})</h2>
        <div className="masthead-grid">
          {team.map((member) => (
            <Link key={member.id} href={`/penulis/${member.username}`} className="masthead-card">
              {member.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={member.avatarUrl}
                  alt={member.name}
                  style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                />
              ) : (
                <span className="avatar-badge" style={{ width: 44, height: 44, fontSize: 14, flexShrink: 0 }}>
                  {getInitials(member.name)}
                </span>
              )}
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: "block", fontSize: 15 }}>{member.name}</strong>
                <div style={{ fontSize: 12, color: "var(--accent-text)", fontWeight: 600 }}>
                  {member.jobTitle}
                </div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                  {ROLE_LABELS[member.role as EditorRole] ?? member.role} · Desk {member.desk}
                </div>
                {member.ukwLevel && (
                  <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>
                    UKW {member.ukwLevel}
                    {member.ukwNumber ? ` · No. ${member.ukwNumber}` : ""}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </PortalChrome>
  );
}
