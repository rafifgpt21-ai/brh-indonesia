"use client";

import { useState } from "react";
import { useNewsroom } from "@/lib/news-store";
import {
  NEWS_CATEGORIES,
  ROLE_LABELS,
  type EditorRole,
} from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import { getInitials } from "@/lib/format";
import {
  IconAlertCircle,
  IconCheck,
  IconClose,
  IconPlus,
} from "@/components/Icons";

export function TeamAccountsView() {
  const {
    accounts,
    articles,
    activeAccount,
    switchAccount,
    createAccount,
    updateAccountRole,
    toggleAccountActive,
  } = useNewsroom();

  const perms = getPermissions(activeAccount);
  const [modalOpen, setModalOpen] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<EditorRole>("REPORTER");
  const [desk, setDesk] = useState<string>(NEWS_CATEGORIES[0]);
  const [jobTitle, setJobTitle] = useState("Reporter");
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createAccount({ name, email, role, desk, jobTitle });
    if (!res.ok) {
      setFormError(res.error ?? "Gagal membuat akun editor.");
      return;
    }
    setName("");
    setEmail("");
    setRole("REPORTER");
    setDesk(NEWS_CATEGORIES[0]);
    setJobTitle("Reporter");
    setFormError(null);
    setModalOpen(false);
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      <div className="studio-filter-row">
        <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
          Pilih &ldquo;Gunakan&rdquo; untuk berpindah sesi dan menguji izin akses tiap peran.
        </span>

        <button
          type="button"
          className="btn-primary"
          disabled={!perms.canManageAccounts}
          title={
            perms.canManageAccounts
              ? "Tambah akun editor baru"
              : "Hanya Pemimpin Redaksi yang dapat menambah akun"
          }
          onClick={() => {
            setFormError(null);
            setModalOpen(true);
          }}
        >
          <IconPlus size={15} />
          <span>Tambah Editor</span>
        </button>
      </div>

      {errorBanner && (
        <div style={{ padding: "12px 24px 0" }}>
          <div className="inline-banner inline-banner-danger" role="alert">
            <IconAlertCircle size={15} />
            <span>{errorBanner}</span>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Editor</th>
              <th>Peran</th>
              <th style={{ textAlign: "right" }}>Naskah</th>
              <th>Status</th>
              <th style={{ textAlign: "right" }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((acc) => {
              const count = articles.filter((art) => art.authorId === acc.id).length;
              const isCurrent = acc.id === activeAccount.id;

              return (
                <tr
                  key={acc.id}
                  style={isCurrent ? { background: "var(--selection-soft)" } : undefined}
                >
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span className="avatar-badge" aria-hidden="true">
                        {getInitials(acc.name)}
                      </span>
                      <div>
                        <div style={{ fontWeight: 500 }}>
                          {acc.name}
                          {isCurrent && (
                            <span
                              style={{
                                marginLeft: 8,
                                fontSize: 11,
                                color: "var(--selection)",
                              }}
                            >
                              Aktif
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {acc.desk} · {acc.email}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td>
                    {perms.canManageAccounts ? (
                      <select
                        className="well-select"
                        style={{ maxWidth: 184, height: 30 }}
                        aria-label={`Ubah peran ${acc.name}`}
                        value={acc.role}
                        onChange={(e) => {
                          const res = updateAccountRole(
                            acc.id,
                            e.target.value as EditorRole,
                          );
                          setErrorBanner(res.ok ? null : (res.error ?? null));
                        }}
                      >
                        {(Object.keys(ROLE_LABELS) as EditorRole[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{ROLE_LABELS[acc.role]}</span>
                    )}
                  </td>

                  <td className="tabular" style={{ textAlign: "right", fontWeight: 500 }}>
                    {count}
                  </td>

                  <td>
                    <span
                      className={`status-inline ${acc.active ? "status-published" : "status-archived"}`}
                    >
                      <span className="status-dot" aria-hidden="true" />
                      <span>{acc.active ? "Aktif" : "Nonaktif"}</span>
                    </span>
                  </td>

                  <td>
                    <div className="row-actions">
                      {!isCurrent && acc.active && (
                        <button
                          type="button"
                          className="btn-raised btn-compact"
                          onClick={() => {
                            switchAccount(acc.id);
                            setErrorBanner(null);
                          }}
                        >
                          <IconCheck size={13} />
                          <span>Gunakan</span>
                        </button>
                      )}
                      {perms.canManageAccounts && !isCurrent && (
                        <button
                          type="button"
                          className="btn-ghost btn-compact"
                          onClick={() => {
                            const res = toggleAccountActive(acc.id);
                            setErrorBanner(res.ok ? null : (res.error ?? null));
                          }}
                        >
                          {acc.active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-add-editor-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 id="modal-add-editor-title" className="modal-title">
                Tambah Akun Editor
              </h2>
              <button
                type="button"
                className="btn-ghost btn-icon"
                aria-label="Tutup dialog"
                onClick={() => setModalOpen(false)}
              >
                <IconClose size={16} />
              </button>
            </div>

            <form onSubmit={handleCreate}>
              <div className="modal-body">
                {formError && (
                  <div className="inline-banner inline-banner-danger" role="alert">
                    <IconAlertCircle size={15} />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="field-group">
                  <label htmlFor="acc-name" className="field-label">
                    Nama Lengkap
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    className="well-input"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dimas Wijaya"
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-email" className="field-label">
                    Email Redaksi
                  </label>
                  <input
                    id="acc-email"
                    type="email"
                    className="well-input"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dimas.wijaya@brh.id"
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-role" className="field-label">
                    Peran Akses
                  </label>
                  <select
                    id="acc-role"
                    className="well-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as EditorRole)}
                  >
                    <option value="REPORTER">Reporter (draf &amp; kirim review)</option>
                    <option value="MANAGING_EDITOR">
                      Redaktur Pelaksana (sunting semua &amp; terbitkan)
                    </option>
                    <option value="CHIEF_EDITOR">
                      Pemimpin Redaksi (akses penuh &amp; kelola akun)
                    </option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="acc-desk" className="field-label">
                    Desk Utama
                  </label>
                  <select
                    id="acc-desk"
                    className="well-select"
                    value={desk}
                    onChange={(e) => setDesk(e.target.value)}
                  >
                    {NEWS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="acc-title" className="field-label">
                    Jabatan
                  </label>
                  <input
                    id="acc-title"
                    type="text"
                    className="well-input"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="Reporter Desk Nasional"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn-primary">
                  Simpan Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
