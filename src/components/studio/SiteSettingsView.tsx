"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type {
  BrandSettings,
  CompanySettings,
  FeatureFlagsSettings,
  IntegrationSettings,
  SeoSettings,
  SiteSettingsBundle,
  UrlRedirectItem,
} from "@/lib/news-types";
import { IMAGE_FILE_ACCEPT, compressImage, formatFileSize } from "@/lib/image-compression";
import {
  IconDownload,
  IconImage,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconUpload,
} from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { MediaPickerModal } from "./MediaLibraryView";
import { usePublishProgress } from "./PublishProgressProvider";
import { SegmentedControl, StudioSheet, TactileSwitch } from "./StudioPrimitives";
import { StudioFormSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache, invalidateStudioCache } from "./studioDataCache";

interface SystemHealth {
  databaseConnected: boolean;
  r2Connected: boolean;
  articleCount: number;
  mediaCount: number;
  mediaBytes: number;
}

export type SiteSettingsSubTab = "brand" | "company" | "seo" | "features" | "integrations" | "system";

export function SiteSettingsView({
  mode,
  lockedSubTab,
  onFeaturesSaved,
}: {
  mode?: "site";
  lockedSubTab?: SiteSettingsSubTab;
  onFeaturesSaved?: (next: FeatureFlagsSettings) => void;
} = {}) {
  const { notify } = usePublishProgress();
  const [subTab, setSubTab] = useState<SiteSettingsSubTab>(lockedSubTab ?? "brand");
  const activeTab: SiteSettingsSubTab = lockedSubTab ?? subTab;
  const [brand, setBrand] = useState<BrandSettings | null>(null);
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [seo, setSeo] = useState<SeoSettings | null>(null);
  const [features, setFeatures] = useState<FeatureFlagsSettings | null>(null);
  const [integrations, setIntegrations] = useState<Partial<IntegrationSettings>>({});
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [redirects, setRedirects] = useState<UrlRedirectItem[]>([]);
  const [fromPath, setFromPath] = useState("");
  const [toPath, setToPath] = useState("");
  const [redirectNote, setRedirectNote] = useState("");
  const [redirectSheetOpen, setRedirectSheetOpen] = useState(false);
  const [ogPickerOpen, setOgPickerOpen] = useState(false);
  const [ogUploading, setOgUploading] = useState(false);
  const currentOrigin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const ogFileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const handleUploadOgImage = async (file: File) => {
    setOgUploading(true);
    setMsg(null);
    try {
      const compressed = await compressImage(file, "thumbnail");
      const form = new FormData();
      form.append("file", compressed.file);
      form.append("kind", "banner");
      form.append("originalSize", String(compressed.originalBytes));
      if (compressed.width > 0) form.append("width", String(compressed.width));
      if (compressed.height > 0) form.append("height", String(compressed.height));
      if (compressed.clientOptimized) form.append("clientOptimized", "1");
      form.append("folder", "Brand");
      form.append("caption", "Thumbnail Bagikan Situs");
      const res = await fetch("/api/media/upload", { method: "POST", body: form });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        size?: number;
        savedPercent?: number;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.url) {
        setMsg({ type: "error", text: data.error ?? "Gagal mengunggah thumbnail bagikan." });
        return;
      }
      setSeo((prev) => (prev ? { ...prev, defaultOgImage: data.url! } : prev));
      const sizeSummary = data.size ? ` (${formatFileSize(data.size)} WebP)` : "";
      notify({
        tone: "success",
        message: `Thumbnail diunggah${sizeSummary} — klik Simpan Pengaturan Google untuk menerapkan`,
      });
    } catch (err) {
      setMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memproses gambar.",
      });
    } finally {
      setOgUploading(false);
    }
  };

  type SettingsPayload = { ok?: boolean; settings?: SiteSettingsBundle; health?: SystemHealth };

  const applySettings = useCallback((sRes: SettingsPayload) => {
    if (sRes.ok && sRes.settings) {
      const s = sRes.settings;
      setBrand(s.brand);
      setCompany(s.company);
      setSeo(s.seo);
      setFeatures(s.features);
      setIntegrations(s.integrations ?? {});
      if (sRes.health) setHealth(sRes.health);
    }
  }, []);

  const loadAll = useCallback(async (force = false) => {
    const cachedSettings = !force ? getStudioCache<SettingsPayload>("settings:studio") : null;
    if (cachedSettings) applySettings(cachedSettings.data);

    const tasks: Array<Promise<unknown>> = [];
    if (!cachedSettings?.fresh || force) {
      tasks.push(
        fetchStudioCached<SettingsPayload>(
          "settings:studio",
          async () => {
            const res = await fetch("/api/settings?scope=studio");
            return (await res.json()) as SettingsPayload;
          },
          { force },
        )
          .then(applySettings)
          .catch(() => {}),
      );
    }

    if (activeTab === "seo") {
      const cachedRedir = !force ? getStudioCache<UrlRedirectItem[]>("settings:redirects") : null;
      if (cachedRedir) setRedirects(cachedRedir.data);
      if (!cachedRedir?.fresh || force) {
        tasks.push(
          fetchStudioCached<UrlRedirectItem[]>(
            "settings:redirects",
            async () => {
              const r = await fetch("/api/redirects").then((res) => res.json()).catch(() => ({}));
              return Array.isArray(r.redirects) ? (r.redirects as UrlRedirectItem[]) : [];
            },
            { force },
          )
            .then(setRedirects)
            .catch(() => {}),
        );
      }
    }

    await Promise.all(tasks);
  }, [activeTab, applySettings]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  const saveGroup = async (group: "brand" | "company" | "seo" | "features" | "integrations", value: unknown) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group, value }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; settings?: SiteSettingsBundle };
      if (!res.ok || !data.ok) {
        setMsg({ type: "error", text: data.error ?? "Gagal menyimpan pengaturan." });
        return;
      }
      if (group === "features" && data.settings?.features) {
        onFeaturesSaved?.(data.settings.features);
      }
      invalidateStudioCache("settings:", true);
      await loadAll(true);
      notify({ tone: "success", message: "Pengaturan disimpan & langsung aktif" });
    } finally {
      setBusy(false);
    }
  };

  const addRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/redirects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromPath, toPath, statusCode: 301, note: redirectNote }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ type: "error", text: data.error ?? "Gagal menambah pengalihan tautan." });
        return;
      }
      setFromPath("");
      setToPath("");
      setRedirectNote("");
      setRedirectSheetOpen(false);
      invalidateStudioCache("settings:", true);
      await loadAll(true);
      notify({ tone: "success", message: "Pengalihan tautan 301 disimpan" });
    } finally {
      setBusy(false);
    }
  };

  const refreshCache = async () => {
    setBusy(true);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ group: "cache_refresh" }),
      });
      notify({ tone: "success", message: "Cache portal disegarkan" });
    } finally {
      setBusy(false);
    }
  };

  if (!brand || !company || !seo || !features) {
    return <StudioFormSkeleton cards={2} />;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {!lockedSubTab && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <SegmentedControl
            ariaLabel="Bagian pengaturan situs"
            value={activeTab}
            onChange={setSubTab}
            options={
              mode === "site"
                ? [
                    { id: "brand", label: "Identitas & Brand" },
                    { id: "company", label: "Perusahaan Pers" },
                  ]
                : [
                    { id: "brand", label: "Identitas" },
                    { id: "company", label: "Perusahaan Pers" },
                    { id: "seo", label: "Indeks Google" },
                    { id: "features", label: "Sakelar Fitur" },
                    { id: "integrations", label: "Integrasi" },
                    { id: "system", label: "Sistem" },
                  ]
            }
          />
        </div>
      )}

      <div className={lockedSubTab ? "" : "rdx-os-pane rdx-scroll"} style={lockedSubTab ? { display: "flex", flexDirection: "column", gap: 14 } : undefined}>
        {msg && (
          <div className="rdx-banner" data-tone={msg.type === "error" ? "danger" : "success"}>
            <span style={{ flex: 1 }}>{msg.text}</span>
            <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-xs" onClick={() => setMsg(null)}>Tutup</button>
          </div>
        )}

        {activeTab === "brand" && (
          <div className="rdx-os-card">
            <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Identitas Media &amp; Tampilan</h2></div>
            <div className="rdx-os-card-body">
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Nama Media</span>
                  <input className="rdx-input" value={brand.siteName} onChange={(e) => setBrand({ ...brand, siteName: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Zona Waktu Redaksi</span>
                  <TactileSelect
                    value={brand.timezone}
                    ariaLabel="Zona Waktu Redaksi"
                    searchPlaceholder="Cari zona waktu..."
                    onChange={(val) =>
                      setBrand({
                        ...brand,
                        timezone: val as BrandSettings["timezone"],
                      })
                    }
                    options={[
                      { value: "WIB", label: "WIB (GMT+7)" },
                      { value: "WITA", label: "WITA (GMT+8)" },
                      { value: "WIT", label: "WIT (GMT+9)" },
                    ]}
                  />
                </label>
              </div>
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Slogan / Tagline</span>
                  <input className="rdx-input" value={brand.tagline} onChange={(e) => setBrand({ ...brand, tagline: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Catatan Footer</span>
                  <input className="rdx-input" value={brand.footerNote} onChange={(e) => setBrand({ ...brand, footerNote: e.target.value })} />
                </label>
              </div>
              <label className="rdx-field">
                <span className="rdx-label">Warna Aksen Brand (Bawaan BRH Crimson #bf091c)</span>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="color" value={brand.accentColor} onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })} style={{ width: 44, height: 34 }} />
                  <input className="rdx-input" value={brand.accentColor} onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })} style={{ maxWidth: 140 }} />
                  <button type="button" className="rdx-btn rdx-btn-ghost rdx-btn-sm" onClick={() => setBrand({ ...brand, accentColor: "#bf091c" })}>
                    Reset Crimson
                  </button>
                </div>
              </label>
              <div className="rdx-form-actions">
                <button type="button" className="rdx-btn rdx-btn-primary" disabled={busy} onClick={() => void saveGroup("brand", brand)}>
                  Simpan Identitas
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "company" && (
          <div className="rdx-os-card">
            <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Identitas Perusahaan Pers (Box Redaksi)</h2></div>
            <div className="rdx-os-card-body">
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Nama Badan Hukum (PT / Yayasan / Koperasi)</span>
                  <input className="rdx-input" value={company.legalEntity} onChange={(e) => setCompany({ ...company, legalEntity: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Status Verifikasi Dewan Pers</span>
                  <input className="rdx-input" value={company.dewanPersStatus} onChange={(e) => setCompany({ ...company, dewanPersStatus: e.target.value })} />
                </label>
              </div>
              <label className="rdx-field">
                <span className="rdx-label">Alamat Lengkap Kantor Redaksi</span>
                <textarea className="rdx-textarea" rows={2} value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })} />
              </label>
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Telepon Kantor</span>
                  <input className="rdx-input" value={company.phone} onChange={(e) => setCompany({ ...company, phone: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">WhatsApp Hotline Redaksi</span>
                  <input className="rdx-input" value={company.whatsapp} onChange={(e) => setCompany({ ...company, whatsapp: e.target.value })} />
                </label>
              </div>
              <div className="rdx-os-grid-3">
                <label className="rdx-field">
                  <span className="rdx-label">Email Redaksi</span>
                  <input className="rdx-input" value={company.editorialEmail} onChange={(e) => setCompany({ ...company, editorialEmail: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Email Hak Jawab</span>
                  <input className="rdx-input" value={company.complaintsEmail} onChange={(e) => setCompany({ ...company, complaintsEmail: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Email Iklan</span>
                  <input className="rdx-input" value={company.advertisingEmail} onChange={(e) => setCompany({ ...company, advertisingEmail: e.target.value })} />
                </label>
              </div>
              <div className="rdx-form-actions">
                <button type="button" className="rdx-btn rdx-btn-primary" disabled={busy} onClick={() => void saveGroup("company", company)}>
                  Simpan Info Perusahaan
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "seo" && (
          <>
            <div className="rdx-os-card">
              <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Tampilan di Google &amp; Perayapan</h2></div>
              <div className="rdx-os-card-body">
                <div className="rdx-os-grid-2">
                  <label className="rdx-field">
                    <span className="rdx-label">Domain Resmi Situs</span>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input
                        className="rdx-input"
                        style={{ flex: 1, minWidth: 0 }}
                        value={seo.siteUrl}
                        onChange={(e) => setSeo({ ...seo, siteUrl: e.target.value })}
                        placeholder="https://brhindonesia.com"
                      />
                      {currentOrigin &&
                        seo.siteUrl.replace(/\/+$/, "") !== currentOrigin && (
                          <button
                            type="button"
                            className="rdx-btn rdx-btn-raised rdx-btn-sm"
                            onClick={() => setSeo({ ...seo, siteUrl: currentOrigin })}
                          >
                            Pakai domain ini
                          </button>
                        )}
                    </div>
                  </label>
                  <label className="rdx-field">
                    <span className="rdx-label">Kode Verifikasi Google Search Console</span>
                    <input className="rdx-input" value={seo.googleVerification} onChange={(e) => setSeo({ ...seo, googleVerification: e.target.value })} placeholder="Tempel kode meta google-site-verification..." />
                  </label>
                </div>
                <label className="rdx-field">
                  <span className="rdx-label">Judul Utama di Google</span>
                  <input className="rdx-input" value={seo.defaultTitle} onChange={(e) => setSeo({ ...seo, defaultTitle: e.target.value })} />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Deskripsi Utama di Google &amp; WhatsApp</span>
                  <textarea className="rdx-textarea" rows={2} value={seo.defaultDescription} onChange={(e) => setSeo({ ...seo, defaultDescription: e.target.value })} />
                </label>

                <div className="rdx-field">
                  <span className="rdx-label">Thumbnail Bagikan Situs (WhatsApp &amp; Facebook · 1200×630)</span>
                  <input
                    ref={ogFileInputRef}
                    type="file"
                    accept={IMAGE_FILE_ACCEPT}
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleUploadOgImage(file);
                      e.currentTarget.value = "";
                    }}
                  />
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 14,
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 260,
                        flex: "0 0 auto",
                        aspectRatio: "1200 / 630",
                        borderRadius: 10,
                        overflow: "hidden",
                        border: "1px solid var(--st-seam-strong)",
                        background: "var(--st-panel)",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={
                          seo.defaultOgImage &&
                          seo.defaultOgImage !== "/api/media/placeholders/jakarta-transit.jpg"
                            ? seo.defaultOgImage
                            : `/og/site?v=og-v3-${encodeURIComponent(
                                `${brand.siteName}|${brand.tagline}|${brand.accentColor}|${seo.siteUrl}`,
                              )}`
                        }
                        alt="Pratinjau thumbnail bagikan situs"
                        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                      />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: "1 1 220px", minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, color: "var(--st-text-secondary)", lineHeight: "18px" }}>
                        {seo.defaultOgImage &&
                        seo.defaultOgImage !== "/api/media/placeholders/jakarta-transit.jpg"
                          ? "Memakai gambar kustom (otomatis dikonversi ke JPEG 1200×630 ramah WhatsApp & Facebook)."
                          : "Memakai kartu editorial BRH Indonesia otomatis saat tautan beranda dibagikan."}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-raised rdx-btn-sm"
                          disabled={ogUploading}
                          onClick={() => ogFileInputRef.current?.click()}
                        >
                          <IconUpload size={13} />
                          <span>{ogUploading ? "Mengunggah..." : "Unggah Gambar"}</span>
                        </button>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-raised rdx-btn-sm"
                          disabled={ogUploading}
                          onClick={() => setOgPickerOpen(true)}
                        >
                          <IconImage size={13} />
                          <span>Galeri Media</span>
                        </button>
                        {seo.defaultOgImage &&
                          seo.defaultOgImage !== "/api/media/placeholders/jakarta-transit.jpg" && (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                              onClick={() => setSeo({ ...seo, defaultOgImage: "" })}
                            >
                              Kartu Otomatis
                            </button>
                          )}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="rdx-os-grid-2">
                  <TactileSwitch
                    label="Izinkan indeksasi mesin pencari"
                    description="Tampilkan portal di hasil pencarian Google & Bing."
                    checked={seo.allowSearchIndexing}
                    onChange={(v) => setSeo({ ...seo, allowSearchIndexing: v })}
                  />
                  <TactileSwitch
                    label="Izinkan bot pelatihan AI"
                    description="Mengatur akses GPTBot dan CCBot di robots.txt."
                    checked={seo.allowAiCrawlers}
                    onChange={(v) => setSeo({ ...seo, allowAiCrawlers: v })}
                  />
                </div>
                <div className="rdx-form-actions">
                  <button type="button" className="rdx-btn rdx-btn-primary" disabled={busy} onClick={() => void saveGroup("seo", seo)}>
                    Simpan Pengaturan Google
                  </button>
                </div>
              </div>
            </div>

            <div className="rdx-col-head" style={{ marginTop: 4 }}>
              <div>
                <h2 className="rdx-col-title">
                  Pengalihan Tautan 301 <span className="rdx-col-count tabular">({redirects.length})</span>
                </h2>
              </div>
              <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={() => setRedirectSheetOpen(true)}>
                <IconPlus size={14} />
                <span>Pengalihan</span>
              </button>
            </div>

            <div className="rdx-col-surface">
              {redirects.length === 0 ? (
                <div className="rdx-col-empty">
                  <div className="rdx-col-empty-title">Belum ada pengalihan tautan</div>
                  <div className="rdx-col-empty-sub">
                    Pengalihan 301 dibuat otomatis saat alamat berita atau rubrik diubah, atau tambahkan manual bila perlu.
                  </div>
                </div>
              ) : (
                redirects.map((r) => (
                  <div key={r.id} className="rdx-col-row">
                    <div className="rdx-col-row-main">
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 13 }}>
                        <code style={{ fontWeight: 600 }}>{r.fromPath}</code>
                        <span style={{ color: "var(--st-text-muted)" }}>→</span>
                        <code>{r.toPath}</code>
                        {r.isAutoGenerated && <span className="rdx-os-badge">Otomatis</span>}
                      </div>
                      <div className="rdx-col-row-meta tabular">
                        Dipakai {r.hitCount}x{r.note ? ` · ${r.note}` : ""}
                      </div>
                    </div>
                    <div className="rdx-col-row-actions">
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                        aria-label="Hapus pengalihan"
                        onClick={async () => {
                          await fetch(`/api/redirects?id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
                          invalidateStudioCache("settings:", true);
      await loadAll(true);
                        }}
                      >
                        <IconTrash size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === "features" && (
          <div className="rdx-os-card">
            <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Sakelar Fitur Portal</h2></div>
            <div className="rdx-os-card-body">
              <div className="rdx-os-grid-2">
                {(
                  [
                    { key: "showArticleAuthor", label: "Tampilkan Penulis Artikel", desc: "Tampilkan nama penulis, editor, dan kotak profil saat berita dibaca." },
                    { key: "showArticleTakeaways", label: "Intisari 30 Detik", desc: "Tampilkan kotak poin ringkasan di sisi kanan halaman baca artikel." },
                    { key: "readerThemeToggle", label: "Mode Baca Gelap & Sepia", desc: "Izinkan pembaca mengganti tema halaman baca." },
                    { key: "audioTts", label: "Mode Dengar Berita (Audio & TTS)", desc: "Tampilkan pemutar suara di halaman artikel." },
                    { key: "commentsEnabled", label: "Komentar Pembaca", desc: "Aktifkan ruang tanggapan di bawah berita." },
                    { key: "commentsAutoApprove", label: "Tayangkan Komentar Langsung", desc: "Lewati antrean moderasi untuk komentar baru." },
                    { key: "reactionsEnabled", label: "Reaksi Pembaca", desc: "Tombol Informatif, Penting, dan Menggugah." },
                    { key: "newsletterEnabled", label: "Langganan Buletin", desc: "Tampilkan kotak pendaftaran buletin harian." },
                    { key: "adsEnabled", label: "Slot Iklan & Sponsor", desc: "Tayangkan kampanye iklan aktif di portal." },
                    { key: "supporterEnabled", label: "Dukungan Pembaca (BRH Supporter)", desc: "Tampilkan kotak dukungan sukarela di artikel." },
                    { key: "aiCopilotEnabled", label: "Asisten AI Redaksi", desc: "Tampilkan bantuan ringkasan & ejaan di editor." },
                    { key: "maintenanceMode", label: "Mode Pemeliharaan", desc: "Tutup sementara portal publik; tim redaksi tetap bisa masuk." },
                  ] as const
                ).map((item) => (
                  <TactileSwitch
                    key={item.key}
                    label={item.label}
                    description={item.desc}
                    checked={Boolean(features[item.key])}
                    onChange={(v) => setFeatures({ ...features, [item.key]: v })}
                  />
                ))}
              </div>
              {features.supporterEnabled && (
                <label className="rdx-field">
                  <span className="rdx-label">Tautan Pembayaran Dukungan Pembaca (QRIS / Midtrans / Xendit)</span>
                  <input className="rdx-input" value={features.supporterPaymentUrl} onChange={(e) => setFeatures({ ...features, supporterPaymentUrl: e.target.value })} placeholder="https://..." />
                </label>
              )}
              {features.maintenanceMode && (
                <label className="rdx-field">
                  <span className="rdx-label">Pesan Halaman Pemeliharaan</span>
                  <input className="rdx-input" value={features.maintenanceMessage} onChange={(e) => setFeatures({ ...features, maintenanceMessage: e.target.value })} />
                </label>
              )}
              <div className="rdx-form-actions">
                <button type="button" className="rdx-btn rdx-btn-primary" disabled={busy} onClick={() => void saveGroup("features", features)}>
                  Simpan Sakelar Fitur
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "integrations" && (
          <div className="rdx-os-card">
            <div className="rdx-os-card-head"><h2 className="rdx-os-card-title">Integrasi Pihak Ketiga (Enkripsi AES-256)</h2></div>
            <div className="rdx-os-card-body">
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Penyedia Asisten AI Redaksi</span>
                  <TactileSelect
                    value={integrations.aiProvider ?? "builtin"}
                    ariaLabel="Penyedia Asisten AI Redaksi"
                    searchPlaceholder="Cari penyedia AI..."
                    onChange={(val) =>
                      setIntegrations({
                        ...integrations,
                        aiProvider: val as IntegrationSettings["aiProvider"],
                      })
                    }
                    options={[
                      {
                        value: "builtin",
                        label: "Bawaan Lokal (Gratis Tanpa Kunci API)",
                      },
                      { value: "gemini", label: "Google Gemini API" },
                      { value: "openai", label: "OpenAI API" },
                    ]}
                  />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">API Key AI (Opsional)</span>
                  <input className="rdx-input" value={integrations.aiApiKey ?? ""} onChange={(e) => setIntegrations({ ...integrations, aiApiKey: e.target.value })} placeholder="Tempel kunci API..." />
                </label>
              </div>
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Resend API Key (Kirim Buletin Email)</span>
                  <input className="rdx-input" value={integrations.resendApiKey ?? ""} onChange={(e) => setIntegrations({ ...integrations, resendApiKey: e.target.value })} placeholder="re_..." />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">Email Pengirim Buletin</span>
                  <input className="rdx-input" value={integrations.newsletterFromEmail ?? ""} onChange={(e) => setIntegrations({ ...integrations, newsletterFromEmail: e.target.value })} placeholder="buletin@brh.id" />
                </label>
              </div>
              <div className="rdx-os-grid-2">
                <label className="rdx-field">
                  <span className="rdx-label">Telegram Bot Token (Auto-Share Berita)</span>
                  <input className="rdx-input" value={integrations.telegramBotToken ?? ""} onChange={(e) => setIntegrations({ ...integrations, telegramBotToken: e.target.value })} placeholder="123456:ABC..." />
                </label>
                <label className="rdx-field">
                  <span className="rdx-label">ID Saluran Telegram (contoh: @brhindonesia)</span>
                  <input className="rdx-input" value={integrations.telegramChannelId ?? ""} onChange={(e) => setIntegrations({ ...integrations, telegramChannelId: e.target.value })} />
                </label>
              </div>
              <label className="rdx-field">
                <span className="rdx-label">Webhook Publikasi (Slack / Discord / Zapier / Make)</span>
                <input className="rdx-input" value={integrations.webhookPublishUrl ?? ""} onChange={(e) => setIntegrations({ ...integrations, webhookPublishUrl: e.target.value })} placeholder="https://..." />
              </label>
              <div className="rdx-form-actions">
                <button type="button" className="rdx-btn rdx-btn-primary" disabled={busy} onClick={() => void saveGroup("integrations", integrations)}>
                  Simpan Integrasi
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "system" && (
          <>
            <div className="rdx-slot-grid">
              <div className="rdx-slot-card">
                <span className="rdx-hint">Database Turso Cloud</span>
                <strong style={{ fontSize: 15, color: health?.databaseConnected ? "var(--st-success)" : "var(--st-danger)" }}>
                  {health?.databaseConnected ? "Terhubung" : "Belum Terhubung"}
                </strong>
              </div>
              <div className="rdx-slot-card">
                <span className="rdx-hint">Penyimpanan Cloudflare R2</span>
                <strong style={{ fontSize: 15, color: health?.r2Connected ? "var(--st-success)" : "var(--st-warning)" }}>
                  {health?.r2Connected ? "Terhubung" : "Fallback Lokal"}
                </strong>
              </div>
              <div className="rdx-slot-card">
                <span className="rdx-hint">Total Berita</span>
                <strong className="tabular" style={{ fontSize: 18 }}>
                  {health?.articleCount ?? 0}
                </strong>
              </div>
              <div className="rdx-slot-card">
                <span className="rdx-hint">Aset Media</span>
                <strong className="tabular" style={{ fontSize: 15 }}>
                  {health?.mediaCount ?? 0} berkas ({formatFileSize(health?.mediaBytes ?? 0)})
                </strong>
              </div>
            </div>

            <div className="rdx-col-head" style={{ marginTop: 4 }}>
              <h2 className="rdx-col-title">Pemeliharaan &amp; Cadangan</h2>
            </div>

            <div className="rdx-col-surface">
              <div className="rdx-col-row">
                <div className="rdx-col-row-main">
                  <div className="rdx-col-row-title">Segarkan Cache Portal</div>
                  <div className="rdx-col-row-meta">Memperbarui tampilan halaman beranda dan rubrik publik seketika.</div>
                </div>
                <div className="rdx-col-row-actions">
                  <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" disabled={busy} onClick={() => void refreshCache()}>
                    <IconRefresh size={13} />
                    <span>Segarkan</span>
                  </button>
                </div>
              </div>

              <div className="rdx-col-row">
                <div className="rdx-col-row-main">
                  <div className="rdx-col-row-title">Periksa Berita Terjadwal</div>
                  <div className="rdx-col-row-meta">Terbitkan naskah terjadwal yang waktunya sudah tiba sekarang juga.</div>
                </div>
                <div className="rdx-col-row-actions">
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    disabled={busy}
                    onClick={async () => {
                      const res = await fetch("/api/cron/publish-tick", { method: "POST" });
                      const d = (await res.json()) as { publishedScheduled?: number };
                      notify({
                        tone: "success",
                        message: `Pemeriksaan selesai (${d.publishedScheduled ?? 0} berita terjadwal diterbitkan)`,
                      });
                    }}
                  >
                    <span>Jalankan</span>
                  </button>
                </div>
              </div>

              <div className="rdx-col-row">
                <div className="rdx-col-row-main">
                  <div className="rdx-col-row-title">Unduh Cadangan Data Situs (JSON)</div>
                  <div className="rdx-col-row-meta">Ekspor seluruh pengaturan, rubrik, menu, dan metadata redaksi untuk arsip.</div>
                </div>
                <div className="rdx-col-row-actions">
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-primary rdx-btn-sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await fetch("/api/settings?action=export");
                        if (!res.ok) {
                          setMsg({ type: "error", text: "Gagal mengunduh cadangan data." });
                          return;
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `cadangan-brh-${new Date().toISOString().slice(0, 10)}.json`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                        notify({ tone: "success", message: "Berkas cadangan JSON berhasil diunduh" });
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <IconDownload size={13} />
                    <span>Unduh JSON</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <StudioSheet
        open={redirectSheetOpen}
        onClose={() => setRedirectSheetOpen(false)}
        title="Tambah Pengalihan 301"
        subtitle="Arahkan alamat tautan lama ke tujuan baru secara permanen."
        width="sm"
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setRedirectSheetOpen(false)}>
              Batal
            </button>
            <button type="submit" form="rdx-redirect-form" className="rdx-btn rdx-btn-primary" disabled={busy || !fromPath.trim() || !toPath.trim()}>
              Simpan Pengalihan
            </button>
          </>
        }
      >
        <form id="rdx-redirect-form" onSubmit={addRedirect} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="rdx-field">
            <span className="rdx-label">Tautan Lama *</span>
            <input className="rdx-input" required value={fromPath} onChange={(e) => setFromPath(e.target.value)} placeholder="/berita/judul-lama" />
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Tautan Tujuan *</span>
            <input className="rdx-input" required value={toPath} onChange={(e) => setToPath(e.target.value)} placeholder="/berita/judul-baru" />
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Catatan (Opsional)</span>
            <input className="rdx-input" value={redirectNote} onChange={(e) => setRedirectNote(e.target.value)} placeholder="Alasan pengalihan..." />
          </label>
        </form>
      </StudioSheet>
      <MediaPickerModal
        open={ogPickerOpen}
        onClose={() => setOgPickerOpen(false)}
        onSelect={(asset) => {
          setSeo((prev) => (prev ? { ...prev, defaultOgImage: asset.url } : prev));
          setOgPickerOpen(false);
        }}
      />
    </div>
  );
}
