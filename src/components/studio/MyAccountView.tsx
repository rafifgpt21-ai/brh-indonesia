"use client";

import { useEffect, useState } from "react";
import {
  NEWS_CATEGORIES,
  PERMISSION_LIST,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type EditorAccount,
  type SessionInfo,
} from "@/lib/news-types";
import { getAllowedCategories, getPermissions } from "@/lib/permissions";
import { formatShortDateWib, getInitials } from "@/lib/format";
import { compressImage, formatFileSize } from "@/lib/image-compression";
import {
  IconAlertCircle,
  IconCheckCircle,
  IconEye,
  IconEyeOff,
  IconImage,
  IconKey,
  IconLogOut,
  IconMonitor,
  IconShield,
  IconSmartphone,
  IconTrash,
  IconUser,
} from "@/components/Icons";

interface MyAccountViewProps {
  account: EditorAccount;
  onAccountUpdated: (updated: EditorAccount) => void;
  onLogout: () => Promise<void>;
}

function describeUserAgent(ua: string | null): { label: string; isMobile: boolean } {
  if (!ua) return { label: "Perangkat tidak dikenali", isMobile: false };
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Google Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";

  let os = "Desktop";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  return { label: `${browser} · ${os}`, isMobile };
}

function passwordStrengthLabel(pw: string): { score: number; text: string; tone: string } {
  if (!pw) return { score: 0, text: "", tone: "var(--st-text-muted)" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 2) return { score, text: "Lemah", tone: "var(--st-danger)" };
  if (score === 3) return { score, text: "Cukup", tone: "var(--st-warning)" };
  return { score, text: "Kuat", tone: "var(--st-success)" };
}

export function MyAccountView({
  account,
  onAccountUpdated,
  onLogout,
}: MyAccountViewProps) {
  const [name, setName] = useState(account.name);
  const [username, setUsername] = useState(account.username);
  const [email, setEmail] = useState(account.email);
  const [phone, setPhone] = useState(account.phone ?? "");
  const [desk, setDesk] = useState(account.desk);
  const [jobTitle, setJobTitle] = useState(account.jobTitle);
  const [bio, setBio] = useState(account.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(account.avatarUrl ?? "");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarInfo, setAvatarInfo] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null);

  const perms = getPermissions(account);
  const allowedDesks = getAllowedCategories(account);
  const pwStrength = passwordStrengthLabel(newPassword);

  useEffect(() => {
    let active = true;
    fetch("/api/account/sessions")
      .then((res) => res.json())
      .then((data: { ok?: boolean; sessions?: SessionInfo[] }) => {
        if (active && data.ok && Array.isArray(data.sessions)) {
          setSessions(data.sessions);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSessionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setAvatarUploading(true);
    setProfileMsg(null);
    setAvatarInfo(null);
    try {
      const compressed = await compressImage(file, "avatar");
      const formData = new FormData();
      formData.append("file", compressed.file);
      formData.append("kind", "avatar");

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string };
      if (!res.ok || !data.ok || !data.url) {
        setProfileMsg({ type: "error", text: data.error ?? "Gagal mengunggah foto." });
        return;
      }
      setAvatarUrl(data.url);
      setAvatarInfo(
        `${formatFileSize(compressed.originalBytes)} → ${formatFileSize(compressed.finalBytes)}`,
      );
    } catch (err) {
      setProfileMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal memproses foto.",
      });
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);

    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          username,
          email,
          phone: phone || null,
          desk,
          jobTitle,
          bio: bio || null,
          avatarUrl: avatarUrl || null,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        account?: EditorAccount;
      };
      if (!res.ok || !data.ok || !data.account) {
        setProfileMsg({ type: "error", text: data.error ?? "Gagal menyimpan profil." });
        return;
      }
      onAccountUpdated(data.account);
      setProfileMsg({ type: "ok", text: "Profil diperbarui." });
    } catch {
      setProfileMsg({ type: "error", text: "Koneksi gagal. Coba lagi." });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    setPwMsg(null);

    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
          revokeOthers,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        revokedCount?: number;
        account?: EditorAccount;
      };
      if (!res.ok || !data.ok || !data.account) {
        setPwMsg({ type: "error", text: data.error ?? "Gagal mengubah kata sandi." });
        return;
      }
      onAccountUpdated(data.account);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg({
        type: "ok",
        text:
          data.revokedCount && data.revokedCount > 0
            ? `Kata sandi diperbarui (${data.revokedCount} sesi lain dikeluarkan).`
            : "Kata sandi diperbarui.",
      });
      const sessRes = await fetch("/api/account/sessions");
      const sessData = (await sessRes.json()) as { ok?: boolean; sessions?: SessionInfo[] };
      if (sessData.ok && Array.isArray(sessData.sessions)) {
        setSessions(sessData.sessions);
      }
    } catch {
      setPwMsg({ type: "error", text: "Gagal menghubungi server." });
    } finally {
      setPwSaving(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    setSessionBusyId(id);
    try {
      const res = await fetch(`/api/account/sessions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; sessions?: SessionInfo[] };
      if (data.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } finally {
      setSessionBusyId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setSessionBusyId("all");
    try {
      const res = await fetch("/api/account/sessions?allOthers=true", {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; sessions?: SessionInfo[] };
      if (data.ok && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } finally {
      setSessionBusyId(null);
    }
  };

  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="rdx-account-scroll rdx-scroll">
      <div className="rdx-account-container">
        {account.mustChangePassword && (
          <div className="rdx-banner" data-tone="warning" role="alert">
            <IconAlertCircle size={15} />
            <span>
              Kata sandi Anda masih sementara. Perbarui di bagian <strong>Kata Sandi</strong> di bawah.
            </span>
          </div>
        )}

        <div className="rdx-account-grid">
          <div className="rdx-account-col">
            {/* Profile Card */}
            <section className="rdx-card">
              <div className="rdx-card-head">
                <h2 className="rdx-card-title">
                  <IconUser size={16} />
                  <span>Profil &amp; Identitas</span>
                </h2>
                <span className="rdx-pill">{ROLE_LABELS[account.role]}</span>
              </div>

              <div className="rdx-card-body">
                {profileMsg && (
                  <div
                    className="rdx-banner"
                    data-tone={profileMsg.type === "error" ? "danger" : "success"}
                    role={profileMsg.type === "error" ? "alert" : "status"}
                  >
                    {profileMsg.type === "error" ? (
                      <IconAlertCircle size={15} />
                    ) : (
                      <IconCheckCircle size={15} />
                    )}
                    <span>{profileMsg.text}</span>
                  </div>
                )}

                <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <span className="rdx-avatar rdx-avatar-lg">
                      {avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={avatarUrl} alt={name} />
                      ) : (
                        getInitials(name || account.name)
                      )}
                    </span>

                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <label className="rdx-btn rdx-btn-raised rdx-btn-sm" style={{ cursor: "pointer" }}>
                          <IconImage size={14} />
                          <span>{avatarUploading ? "Mengunggah..." : avatarUrl ? "Ganti Foto" : "Unggah Foto"}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/avif"
                            className="sr-only"
                            disabled={avatarUploading}
                            onChange={(e) => {
                              void handleAvatarUpload(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {avatarUrl && (
                          <button
                            type="button"
                            className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                            onClick={() => {
                              setAvatarUrl("");
                              setAvatarInfo(null);
                            }}
                          >
                            <IconTrash size={14} />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                      <span className="rdx-hint tabular">
                        {avatarInfo ?? "Tampil pada byline artikel dan daftar tim."}
                      </span>
                    </div>
                  </div>

                  <div className="rdx-grid-2">
                    <div className="rdx-field">
                      <label htmlFor="me-name" className="rdx-label">
                        Nama Lengkap
                      </label>
                      <input
                        id="me-name"
                        type="text"
                        className="rdx-input"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="rdx-field">
                      <label htmlFor="me-username" className="rdx-label">
                        Username Login
                      </label>
                      <input
                        id="me-username"
                        type="text"
                        className="rdx-input"
                        required
                        value={username}
                        onChange={(e) =>
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))
                        }
                      />
                    </div>
                  </div>

                  <div className="rdx-grid-2">
                    <div className="rdx-field">
                      <label htmlFor="me-email" className="rdx-label">
                        Email Login
                      </label>
                      <input
                        id="me-email"
                        type="email"
                        className="rdx-input"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="rdx-field">
                      <label htmlFor="me-phone" className="rdx-label">
                        Nomor WhatsApp
                      </label>
                      <input
                        id="me-phone"
                        type="tel"
                        className="rdx-input"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="6281234567890"
                      />
                    </div>
                  </div>

                  <div className="rdx-grid-2">
                    <div className="rdx-field">
                      <label htmlFor="me-desk" className="rdx-label">
                        Desk Utama
                      </label>
                      <input
                        id="me-desk"
                        type="text"
                        className="rdx-input"
                        required
                        list="me-desk-options"
                        value={desk}
                        onChange={(e) => setDesk(e.target.value)}
                      />
                      <datalist id="me-desk-options">
                        <option value="Redaksi Utama" />
                        {NEWS_CATEGORIES.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                    </div>
                    <div className="rdx-field">
                      <label htmlFor="me-job" className="rdx-label">
                        Jabatan / Byline
                      </label>
                      <input
                        id="me-job"
                        type="text"
                        className="rdx-input"
                        required
                        value={jobTitle}
                        onChange={(e) => setJobTitle(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="rdx-field">
                    <div className="rdx-field-head">
                      <label htmlFor="me-bio" className="rdx-label">
                        Bio Penulis
                      </label>
                      <span className="rdx-hint tabular">{bio.length}/320</span>
                    </div>
                    <textarea
                      id="me-bio"
                      rows={3}
                      maxLength={320}
                      className="rdx-textarea"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Profil singkat penulis..."
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="rdx-btn rdx-btn-primary" disabled={profileSaving}>
                      {profileSaving ? "Menyimpan..." : "Simpan Profil"}
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* Password Card */}
            <section className="rdx-card">
              <div className="rdx-card-head">
                <h2 className="rdx-card-title">
                  <IconKey size={16} />
                  <span>Kata Sandi</span>
                </h2>
                <button
                  type="button"
                  className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                  onClick={() => setShowPw((prev) => !prev)}
                >
                  {showPw ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                  <span>{showPw ? "Sembunyikan" : "Tampilkan"}</span>
                </button>
              </div>

              <div className="rdx-card-body">
                {pwMsg && (
                  <div
                    className="rdx-banner"
                    data-tone={pwMsg.type === "error" ? "danger" : "success"}
                    role={pwMsg.type === "error" ? "alert" : "status"}
                  >
                    {pwMsg.type === "error" ? (
                      <IconAlertCircle size={15} />
                    ) : (
                      <IconCheckCircle size={15} />
                    )}
                    <span>{pwMsg.text}</span>
                  </div>
                )}

                <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="rdx-field">
                    <label htmlFor="pw-current" className="rdx-label">
                      Kata Sandi Saat Ini
                    </label>
                    <input
                      id="pw-current"
                      type={showPw ? "text" : "password"}
                      autoComplete="current-password"
                      className="rdx-input"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Kata sandi saat ini"
                    />
                  </div>

                  <div className="rdx-grid-2">
                    <div className="rdx-field">
                      <div className="rdx-field-head">
                        <label htmlFor="pw-new" className="rdx-label">
                          Kata Sandi Baru
                        </label>
                        {pwStrength.text && (
                          <span style={{ fontSize: 11, fontWeight: 600, color: pwStrength.tone }}>
                            {pwStrength.text}
                          </span>
                        )}
                      </div>
                      <input
                        id="pw-new"
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        className="rdx-input"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimal 8 karakter"
                      />
                    </div>

                    <div className="rdx-field">
                      <label htmlFor="pw-confirm" className="rdx-label">
                        Konfirmasi Kata Sandi
                      </label>
                      <input
                        id="pw-confirm"
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        className="rdx-input"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang"
                      />
                    </div>
                  </div>

                  <label className="rdx-switch-row">
                    <span className="rdx-switch-label" style={{ fontSize: 12, color: "var(--st-text-secondary)" }}>
                      Keluarkan semua sesi perangkat lain
                    </span>
                    <span className="rdx-switch">
                      <input
                        type="checkbox"
                        checked={revokeOthers}
                        onChange={(e) => setRevokeOthers(e.target.checked)}
                      />
                      <span className="rdx-switch-track">
                        <span className="rdx-switch-thumb" />
                      </span>
                    </span>
                  </label>

                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button type="submit" className="rdx-btn rdx-btn-raised" disabled={pwSaving}>
                      {pwSaving ? "Memperbarui..." : "Perbarui Kata Sandi"}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          </div>

          <div className="rdx-account-col">
            {/* Access Summary */}
            <section className="rdx-card">
              <div className="rdx-card-head">
                <h2 className="rdx-card-title">
                  <IconShield size={16} />
                  <span>Hak Akses</span>
                </h2>
              </div>

              <div className="rdx-card-body">
                <div className="rdx-inset-box">
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{ROLE_LABELS[account.role]}</div>
                  <p className="rdx-hint" style={{ margin: "3px 0 0" }}>
                    {ROLE_DESCRIPTIONS[account.role]}
                  </p>
                  <div style={{ marginTop: 8, fontSize: 12, color: "var(--st-text-secondary)" }}>
                    <strong>Rubrik:</strong>{" "}
                    {allowedDesks.length === NEWS_CATEGORIES.length
                      ? "Semua rubrik"
                      : allowedDesks.join(", ")}
                  </div>
                </div>

                <div className="rdx-perm-summary">
                  {PERMISSION_LIST.map((item) => {
                    const enabled = perms[item.key];
                    return (
                      <div key={item.key} className="rdx-perm-chip" data-enabled={enabled ? "true" : "false"}>
                        <span
                          className="rdx-dot"
                          style={{ background: enabled ? "var(--st-success)" : "var(--st-text-disabled)" }}
                        />
                        <span>{item.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Sessions */}
            <section className="rdx-card">
              <div className="rdx-card-head">
                <h2 className="rdx-card-title">
                  <IconMonitor size={16} />
                  <span>Perangkat Aktif</span>
                </h2>
                {otherSessionCount > 0 && (
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                    disabled={sessionBusyId !== null}
                    onClick={handleRevokeAllOthers}
                  >
                    Keluarkan lainnya ({otherSessionCount})
                  </button>
                )}
              </div>

              <div className="rdx-card-body">
                {sessionsLoading ? (
                  <p className="rdx-hint" style={{ margin: 0 }}>Memuat perangkat...</p>
                ) : sessions.length === 0 ? (
                  <p className="rdx-hint" style={{ margin: 0 }}>Tidak ada sesi tercatat.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {sessions.map((sess) => {
                      const device = describeUserAgent(sess.userAgent);
                      return (
                        <div key={sess.id} className="rdx-session-item">
                          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                            <span className="rdx-avatar" aria-hidden="true">
                              {device.isMobile ? <IconSmartphone size={14} /> : <IconMonitor size={14} />}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span>{device.label}</span>
                                {sess.isCurrent && (
                                  <span className="rdx-pill" data-tone="selection">Perangkat ini</span>
                                )}
                              </div>
                              <div className="rdx-hint tabular">
                                {formatShortDateWib(sess.lastUsedAt)}
                                {sess.ipAddress ? ` · ${sess.ipAddress}` : ""}
                              </div>
                            </div>
                          </div>

                          {sess.isCurrent ? (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                              onClick={onLogout}
                            >
                              <IconLogOut size={14} />
                              <span>Keluar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="rdx-btn rdx-btn-danger rdx-btn-sm"
                              disabled={sessionBusyId === sess.id}
                              onClick={() => handleRevokeSession(sess.id)}
                            >
                              {sessionBusyId === sess.id ? "..." : "Cabut"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
