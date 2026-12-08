"use client";

import { useState } from "react";
import { TactileSelect } from "./TactileSelect";

export function PublicSubmissionForm({
  defaultType,
  allowedTypes,
}: {
  defaultType: "RIGHT_OF_REPLY" | "CORRECTION" | "TIP_LINE" | "ADVERTISING" | "GENERAL";
  allowedTypes: Array<{ value: "RIGHT_OF_REPLY" | "CORRECTION" | "TIP_LINE" | "ADVERTISING" | "GENERAL"; label: string }>;
}) {
  const [type, setType] = useState(defaultType);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [articleUrl, setArticleUrl] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          organization: organization.trim() || null,
          articleUrl: articleUrl.trim() || null,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Gagal mengirim formulir.");
        return;
      }
      setDone(true);
    } catch {
      setError("Koneksi gagal. Silakan coba lagi.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="portal-status-box" data-tone="success" style={{ padding: 20 }}>
        <strong style={{ display: "block", fontSize: 16, marginBottom: 6 }}>
          Kiriman Anda Telah Diterima Meja Redaksi
        </strong>
        <p style={{ margin: "0 0 14px", fontSize: 14, color: "var(--text-secondary)" }}>
          Tim redaksi kami akan meninjau pengajuan Anda secepatnya dan menghubungi melalui email/telepon yang tercantum.
        </p>
        <button type="button" className="btn-raised" onClick={() => { setDone(false); setSubject(""); setMessage(""); }}>
          Kirim Pesan Lainnya
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      {error && (
        <div className="portal-status-box" data-tone="danger" role="alert">
          {error}
        </div>
      )}

      {allowedTypes.length > 1 && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Jenis Pengajuan</strong>
          <TactileSelect
            value={type}
            onChange={(val) => setType(val as typeof type)}
            ariaLabel="Jenis Pengajuan"
            searchPlaceholder="Cari jenis pengajuan..."
            options={allowedTypes.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
          />
        </label>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Nama Lengkap *</strong>
          <input type="text" required className="well-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Anda" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Email Aktif *</strong>
          <input type="email" required className="well-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
        </label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Nomor Telepon / WhatsApp</strong>
          <input type="tel" className="well-input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812xxxxxxxx" />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Instansi / Organisasi (Opsional)</strong>
          <input type="text" className="well-input" value={organization} onChange={(e) => setOrganization(e.target.value)} placeholder="Nama lembaga / perusahaan" />
        </label>
      </div>

      {(type === "RIGHT_OF_REPLY" || type === "CORRECTION") && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
          <strong>Tautan Berita yang Dimaksud</strong>
          <input
            type="url"
            className="well-input"
            value={articleUrl}
            onChange={(e) => setArticleUrl(e.target.value)}
            placeholder="https://brh.id/berita/..."
          />
        </label>
      )}

      <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
        <strong>Perihal / Judul Singkat *</strong>
        <input type="text" required className="well-input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ringkasan singkat pengajuan Anda" />
      </label>

      <label style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 13 }}>
        <strong>Uraian Lengkap *</strong>
        <textarea
          required
          rows={6}
          className="well-textarea"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Sertakan fakta, koreksi, atau keterangan klarifikasi secara jelas..."
        />
      </label>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "Mengirim..." : "Kirim ke Redaksi"}
        </button>
      </div>
    </form>
  );
}
