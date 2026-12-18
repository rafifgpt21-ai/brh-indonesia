"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ROLE_LABELS,
  type ApiTokenItem,
  type EditorAccount,
  type EditorRole,
} from "@/lib/news-types";
import { canManageTargetAccount } from "@/lib/permissions";
import { formatShortDateWib } from "@/lib/format";
import {
  TOKEN_PRESETS,
  TOKEN_PRESET_LIST,
  TOKEN_SCOPE_GROUPS,
  isValidTokenPreset,
  type SafetyMode,
  type TokenPresetId,
  type TokenScope,
} from "@/lib/token-scopes";
import {
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconKey,
  IconPlus,
  IconShield,
  IconTrash,
} from "@/components/Icons";
import { TactileSelect } from "@/components/TactileSelect";
import { SegmentedControl, StudioSheet } from "./StudioPrimitives";
import { StudioListSkeleton } from "./StudioSkeletons";
import {
  fetchStudioCached,
  getStudioCache,
  invalidateStudioCache,
  setStudioCache,
} from "./studioDataCache";

const CACHE_KEY = "tokens:list";

type SetupTab = "terminal" | "mcp" | "env" | "raw";
type OsTab = "windows" | "unix";

interface CreatedTokenResult {
  token: ApiTokenItem;
  rawToken: string;
  safetyMode: SafetyMode;
}

const SAFETY_LABELS: Record<SafetyMode, string> = {
  safe: "Mode Aman (draf & review)",
  editorial: "Mode Redaksi (wajib konfirmasi)",
  full: "Mode Penuh (wajib konfirmasi)",
};

const EXPIRY_OPTIONS = [
  { value: "", label: "Tidak terbatas" },
  { value: "30", label: "30 hari" },
  { value: "90", label: "90 hari" },
  { value: "365", label: "1 tahun" },
];

function detectDefaultOs(): OsTab {
  if (typeof navigator === "undefined") return "unix";
  return /win/i.test(navigator.userAgent) ? "windows" : "unix";
}

function getCurrentOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "https://brh.id";
}

function presetLabel(preset: string | null): string {
  if (preset && isValidTokenPreset(preset)) return TOKEN_PRESETS[preset].label;
  return "Kustom";
}

function CodeCopyBlock({
  code,
  copyLabel = "Salin",
}: {
  code: string;
  copyLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback selection for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="rdx-code-well">
      <pre className="rdx-code-pre rdx-scroll">
        <code>{code}</code>
      </pre>
      <button
        type="button"
        className={copied ? "rdx-btn rdx-btn-primary rdx-btn-xs" : "rdx-btn rdx-btn-raised rdx-btn-xs"}
        onClick={() => void handleCopy()}
        style={{ flexShrink: 0 }}
      >
        {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
        <span>{copied ? "Tersalin" : copyLabel}</span>
      </button>
    </div>
  );
}

export function AgentTokensView({
  currentUser,
  users,
}: {
  currentUser: EditorAccount;
  users: EditorAccount[];
}) {
  const [tokens, setTokens] = useState<ApiTokenItem[]>(
    () => getStudioCache<ApiTokenItem[]>(CACHE_KEY)?.data ?? [],
  );
  const [loading, setLoading] = useState<boolean>(() => !getStudioCache(CACHE_KEY));
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"active" | "all">("active");
  const [showGuide, setShowGuide] = useState(false);

  // Create & onboarding wizard sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<TokenPresetId | "custom">("reporter");
  const [selectedScopes, setSelectedScopes] = useState<TokenScope[]>([
    ...TOKEN_PRESETS.reporter.scopes,
  ]);
  const [accountId, setAccountId] = useState(currentUser.id);
  const [expiresInDays, setExpiresInDays] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedTokenResult | null>(null);

  // Onboarding snippet tabs
  const [setupTab, setSetupTab] = useState<SetupTab>("terminal");
  const [osTab, setOsTab] = useState<OsTab>(() => detectDefaultOs());
  const [alreadyInstalled, setAlreadyInstalled] = useState(false);

  // Inline 2-step revoke/delete confirmation
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cached = getStudioCache<ApiTokenItem[]>(CACHE_KEY);
    if (cached?.fresh) return;

    void fetchStudioCached<ApiTokenItem[]>(CACHE_KEY, async () => {
      const res = await fetch("/api/tokens");
      const data = (await res.json()) as { ok?: boolean; tokens?: ApiTokenItem[]; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Gagal memuat daftar kunci akses.");
      }
      return Array.isArray(data.tokens) ? data.tokens : [];
    })
      .then((list) => {
        if (active) {
          setTokens(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Gagal memuat daftar kunci akses.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const assignableAccounts = useMemo(() => {
    const pool = users.length > 0 ? users : [currentUser];
    return pool.filter(
      (u) =>
        u.active &&
        (u.id === currentUser.id ||
          canManageTargetAccount(currentUser, { id: u.id, role: u.role as EditorRole })),
    );
  }, [users, currentUser]);

  const activeCount = useMemo(
    () => tokens.filter((t) => t.status === "ACTIVE").length,
    [tokens],
  );

  const visibleTokens = useMemo(
    () => (filter === "active" ? tokens.filter((t) => t.status === "ACTIVE") : tokens),
    [tokens, filter],
  );

  const origin = getCurrentOrigin();
  const defaultProfileName =
    origin.includes("localhost") || origin.includes("127.0.0.1") ? "local" : "prod";

  const openCreateSheet = () => {
    setName("");
    setPreset("reporter");
    setSelectedScopes([...TOKEN_PRESETS.reporter.scopes]);
    setAccountId(currentUser.id);
    setExpiresInDays("");
    setShowAdvanced(false);
    setFormError(null);
    setCreated(null);
    setSetupTab("terminal");
    setAlreadyInstalled(false);
    setSheetOpen(true);
  };

  const handleSelectPreset = (nextPreset: TokenPresetId) => {
    setPreset(nextPreset);
    setSelectedScopes([...TOKEN_PRESETS[nextPreset].scopes]);
  };

  const handleToggleScope = (scope: TokenScope) => {
    setPreset("custom");
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setFormError("Isi nama kunci minimal 2 karakter (mis. Asisten Reporter).");
      return;
    }
    if (selectedScopes.length === 0) {
      setFormError("Pilih minimal satu izin.");
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          accountId,
          preset,
          scopes: preset === "custom" ? selectedScopes : undefined,
          isAgent: true,
          expiresInDays: expiresInDays ? Number(expiresInDays) : null,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: ApiTokenItem;
        rawToken?: string;
        safetyMode?: SafetyMode;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token || !data.rawToken) {
        setFormError(data.error ?? "Gagal membuat kunci akses.");
        return;
      }

      const nextList = [data.token, ...tokens];
      setTokens(nextList);
      setStudioCache(CACHE_KEY, nextList);
      setCreated({
        token: data.token,
        rawToken: data.rawToken,
        safetyMode: data.safetyMode ?? "safe",
      });
    } catch {
      setFormError("Tidak dapat menghubungi server. Periksa koneksi Anda.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeOrDelete = async (item: ApiTokenItem) => {
    const permanent = item.status !== "ACTIVE";
    setBusyId(item.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/tokens/${encodeURIComponent(item.id)}${permanent ? "?permanent=1" : ""}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Gagal memperbarui status kunci.");
        return;
      }
      const nextList = permanent
        ? tokens.filter((t) => t.id !== item.id)
        : tokens.map((t) =>
            t.id === item.id
              ? { ...t, status: "REVOKED" as const, revokedAt: new Date().toISOString() }
              : t,
          );
      setTokens(nextList);
      invalidateStudioCache(CACHE_KEY);
      setStudioCache(CACHE_KEY, nextList);
      setConfirmId(null);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setBusyId(null);
    }
  };

  const shouldShowGuide = showGuide || (!loading && activeCount === 0);

  const terminalSnippet = useMemo(() => {
    if (!created) return "";
    const initArgs = `init --url "${origin}" --token "${created.rawToken}" --profile "${defaultProfileName}" --safety "${created.safetyMode}"`;
    if (osTab === "windows") {
      return alreadyInstalled
        ? `node cli/dist/brhid.mjs ${initArgs}`
        : `npm.cmd run cli:setup; node cli/dist/brhid.mjs ${initArgs}`;
    }
    return alreadyInstalled
      ? `brhid ${initArgs}`
      : `npm run cli:setup && brhid ${initArgs}`;
  }, [created, origin, defaultProfileName, osTab, alreadyInstalled]);

  const envSnippet = useMemo(() => {
    if (!created) return "";
    return [
      `BRHID_BASE_URL="${origin}"`,
      `BRHID_API_TOKEN="${created.rawToken}"`,
      `BRHID_SAFETY_MODE="${created.safetyMode}"`,
    ].join("\n");
  }, [created, origin]);

  const mcpSnippet = useMemo(() => {
    if (!created) return "";
    return JSON.stringify(
      {
        mcpServers: {
          brhid: {
            command: "node",
            args: [
              osTab === "windows"
                ? "C:\\lokasi\\brhid-web-2\\cli\\dist\\brhid.mjs"
                : "/lokasi/brhid-web-2/cli/dist/brhid.mjs",
              "mcp",
              "serve",
            ],
            env: {
              BRHID_BASE_URL: origin,
              BRHID_API_TOKEN: created.rawToken,
              BRHID_SAFETY_MODE: created.safetyMode,
            },
          },
        },
      },
      null,
      2,
    );
  }, [created, origin, osTab]);

  return (
    <div className="rdx-os-pane rdx-scroll">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <strong style={{ fontSize: 14 }}>Asisten AI &amp; CLI</strong>
          <div className="rdx-hint">
            Hubungkan asisten AI (Claude, Codex, Cursor, T3 Code) atau terminal ke Ruang Redaksi dengan batas izin yang aman.
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {activeCount > 0 && (
            <button
              type="button"
              className="rdx-btn rdx-btn-ghost rdx-btn-sm"
              onClick={() => setShowGuide((v) => !v)}
            >
              <span>{showGuide ? "Tutup Panduan" : "Cara Setup"}</span>
            </button>
          )}
          <button
            type="button"
            className="rdx-btn rdx-btn-primary rdx-btn-sm"
            onClick={openCreateSheet}
          >
            <IconPlus size={14} />
            <span>Buat Kunci Akses</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rdx-banner" data-tone="danger">
          {error}
        </div>
      )}

      {shouldShowGuide && (
        <section className="rdx-os-card" aria-label="Panduan cepat setup CLI">
          <div className="rdx-os-card-head">
            <h3 className="rdx-os-card-title">Cara Pasang dalam 3 Langkah (&lt; 1 Menit)</h3>
            <span className="rdx-pill" data-tone="selection">
              Tanpa edit file
            </span>
          </div>
          <div className="rdx-os-card-body">
            <div className="rdx-step-strip">
              <div className="rdx-step-item">
                <span className="rdx-step-num tabular">1</span>
                <div>
                  <div className="rdx-step-title">Buat kunci akses</div>
                  <div className="rdx-hint">
                    Klik <strong>Buat Kunci Akses</strong>, beri nama, lalu pilih <strong>Reporter AI</strong> agar aman (hanya bisa buat draf).
                  </div>
                </div>
              </div>
              <div className="rdx-step-item">
                <span className="rdx-step-num tabular">2</span>
                <div>
                  <div className="rdx-step-title">Salin &amp; tempel 1 perintah</div>
                  <div className="rdx-hint">
                    Setelah kunci muncul, klik <strong>Salin Perintah</strong>, tempel di Terminal folder proyek, lalu tekan Enter.
                  </div>
                </div>
              </div>
              <div className="rdx-step-item">
                <span className="rdx-step-num tabular">3</span>
                <div>
                  <div className="rdx-step-title">Otomatis siap dipakai</div>
                  <div className="rdx-hint">
                    Koneksi database, media, dan izin langsung dicek. Anda dapat mencabut kunci kapan saja di halaman ini.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <SegmentedControl
          ariaLabel="Filter kunci akses"
          value={filter}
          onChange={setFilter}
          options={[
            { id: "active", label: "Aktif", count: activeCount },
            { id: "all", label: "Semua", count: tokens.length },
          ]}
        />
      </div>

      {loading && tokens.length === 0 ? (
        <StudioListSkeleton rows={3} />
      ) : (
        <div className="rdx-os-card">
          {visibleTokens.length === 0 ? (
            <div
              className="rdx-os-card-body"
              style={{ alignItems: "flex-start", gap: 10, padding: "20px 18px" }}
            >
              <div style={{ color: "var(--st-text-muted)" }}>
                {filter === "active"
                  ? "Belum ada kunci akses yang aktif."
                  : "Belum ada kunci akses yang pernah dibuat."}
              </div>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                onClick={openCreateSheet}
              >
                <IconKey size={13} />
                <span>Buat Kunci Pertama</span>
              </button>
            </div>
          ) : (
            visibleTokens.map((item) => {
              const isConfirming = confirmId === item.id;
              const isBusy = busyId === item.id;
              const statusTone =
                item.status === "ACTIVE"
                  ? "published"
                  : item.status === "EXPIRED"
                    ? "review"
                    : "archived";
              const statusText =
                item.status === "ACTIVE"
                  ? "Aktif"
                  : item.status === "EXPIRED"
                    ? "Kedaluwarsa"
                    : "Dicabut";

              return (
                <div key={item.id} className="rdx-os-row" style={{ flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 13 }}>{item.name}</strong>
                      <span className="rdx-pill">{presetLabel(item.preset)}</span>
                      <span className="rdx-status" data-tone={statusTone}>
                        <span className="rdx-dot" aria-hidden="true" />
                        <span>{statusText}</span>
                      </span>
                    </div>
                    <div className="rdx-hint" style={{ marginTop: 3 }}>
                      <code style={{ fontSize: 11 }}>{item.prefix}••••</code>
                      <span> · </span>
                      <span>{item.accountName}</span>
                      <span> · </span>
                      <span>{item.scopes.length} izin</span>
                      <span> · </span>
                      <span>
                        {item.lastUsedAt
                          ? `Terakhir dipakai ${formatShortDateWib(item.lastUsedAt)}`
                          : "Belum pernah dipakai"}
                      </span>
                      {item.expiresAt && (
                        <>
                          <span> · </span>
                          <span>Berlaku s.d. {formatShortDateWib(item.expiresAt)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-danger rdx-btn-xs"
                          disabled={isBusy}
                          onClick={() => void handleRevokeOrDelete(item)}
                        >
                          {isBusy
                            ? "Memproses..."
                            : item.status === "ACTIVE"
                              ? "Yakin Cabut"
                              : "Yakin Hapus"}
                        </button>
                        <button
                          type="button"
                          className="rdx-btn rdx-btn-ghost rdx-btn-xs"
                          disabled={isBusy}
                          onClick={() => setConfirmId(null)}
                        >
                          Batal
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="rdx-btn rdx-btn-danger-ghost rdx-btn-xs"
                        onClick={() => setConfirmId(item.id)}
                      >
                        {item.status === "ACTIVE" ? (
                          <span>Cabut</span>
                        ) : (
                          <>
                            <IconTrash size={12} />
                            <span>Hapus</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <StudioSheet
        open={sheetOpen}
        width="lg"
        title={created ? "Kunci Siap Dipakai" : "Buat Kunci Akses Baru"}
        subtitle={
          created
            ? `${created.token.name} · ${presetLabel(created.token.preset)}`
            : "Pilih tugas asisten — izin aman diatur otomatis."
        }
        onClose={() => {
          setSheetOpen(false);
          setCreated(null);
        }}
        footer={
          created ? (
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              onClick={() => {
                setSheetOpen(false);
                setCreated(null);
              }}
            >
              <IconCheck size={14} />
              <span>Sudah Disalin, Selesai</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost"
                disabled={submitting}
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="rdx-btn rdx-btn-primary"
                disabled={submitting}
                onClick={() => void handleCreate()}
              >
                <IconKey size={14} />
                <span>{submitting ? "Membuat..." : "Buat Kunci Akses"}</span>
              </button>
            </>
          )
        }
      >
        {created ? (
          <>
            <div className="rdx-banner" data-tone="warning">
              <IconShield size={15} style={{ flexShrink: 0 }} />
              <span>
                <strong>Simpan sekarang.</strong> Demi keamanan, kunci ini hanya ditampilkan satu kali dan tidak bisa dilihat lagi setelah panel ditutup.
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="rdx-pill" data-tone="selection">
                {SAFETY_LABELS[created.safetyMode]}
              </span>
              <span className="rdx-pill">{created.token.scopes.length} izin aktif</span>
              <span className="rdx-pill">Akun: {created.token.accountName}</span>
            </div>

            <SegmentedControl
              ariaLabel="Pilih cara pemasangan"
              value={setupTab}
              onChange={setSetupTab}
              options={[
                { id: "terminal", label: "1. Terminal (Termudah)" },
                { id: "mcp", label: "2. Aplikasi AI (MCP)" },
                { id: "env", label: "3. File .env" },
                { id: "raw", label: "4. Kunci Saja" },
              ]}
            />

            {setupTab === "terminal" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <SegmentedControl
                    ariaLabel="Sistem operasi"
                    value={osTab}
                    onChange={setOsTab}
                    options={[
                      { id: "windows", label: "Windows" },
                      { id: "unix", label: "Mac / Linux" },
                    ]}
                  />
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 12,
                      color: "var(--st-text-secondary)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={alreadyInstalled}
                      onChange={(e) => setAlreadyInstalled(e.target.checked)}
                    />
                    <span>CLI sudah pernah dipasang</span>
                  </label>
                </div>

                <div className="rdx-hint">
                  Buka <strong>Terminal</strong> di dalam folder proyek <code>brhid-web-2</code>, klik tombol <strong>Salin Perintah</strong>, tempel, lalu tekan <strong>Enter</strong>.
                </div>

                <CodeCopyBlock code={terminalSnippet} copyLabel="Salin Perintah" />

                <div className="rdx-hint">
                  {osTab === "windows"
                    ? "Tips Windows: perintah ini memakai npm.cmd & node langsung agar tidak terhalang izin skrip PowerShell. Setelah selesai, ketik .\\brhid.cmd --help."
                    : "Setelah selesai, cukup ketik brhid --help atau brhid article list --limit 5."}
                </div>
              </div>
            )}

            {setupTab === "mcp" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <SegmentedControl
                  ariaLabel="Format path OS"
                  value={osTab}
                  onChange={setOsTab}
                  options={[
                    { id: "windows", label: "Windows" },
                    { id: "unix", label: "Mac / Linux" },
                  ]}
                />
                <div className="rdx-hint">
                  Untuk <strong>Claude Desktop</strong>, <strong>Cursor</strong>, atau <strong>T3 Code</strong>. Pastikan <code>{osTab === "windows" ? "npm.cmd run cli:setup" : "npm run cli:setup"}</code> sudah dijalankan sekali, lalu ganti <code>{osTab === "windows" ? "C:\\lokasi\\brhid-web-2" : "/lokasi/brhid-web-2"}</code> dengan lokasi folder proyek Anda.
                </div>
                <CodeCopyBlock code={mcpSnippet} copyLabel="Salin JSON" />
              </div>
            )}

            {setupTab === "env" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="rdx-hint">
                  Untuk server otomatisasi, GitHub Actions, atau sandbox AI agent (tanpa perlu menjalankan <code>brhid init</code>).
                </div>
                <CodeCopyBlock code={envSnippet} copyLabel="Salin .env" />
              </div>
            )}

            {setupTab === "raw" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="rdx-hint">
                  Gunakan jika Anda ingin menempelkan kunci langsung saat menjalankan <code>brhid init</code> secara interaktif.
                </div>
                <CodeCopyBlock code={created.rawToken} copyLabel="Salin Kunci" />
              </div>
            )}
          </>
        ) : (
          <>
            {formError && (
              <div className="rdx-banner" data-tone="danger">
                {formError}
              </div>
            )}

            <div className="rdx-field">
              <label className="rdx-label" htmlFor="token-name-input">
                Nama Asisten atau Perangkat
              </label>
              <input
                id="token-name-input"
                type="text"
                className="rdx-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mis. Asisten Reporter Laptop Budi"
                maxLength={100}
                autoFocus
              />
            </div>

            <div className="rdx-field">
              <span className="rdx-label">Boleh melakukan apa?</span>
              <div className="rdx-preset-grid" role="radiogroup" aria-label="Pilih preset tugas">
                {TOKEN_PRESET_LIST.map((p) => {
                  const selected = preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="rdx-preset-card"
                      data-selected={selected ? "true" : undefined}
                      onClick={() => handleSelectPreset(p.id)}
                    >
                      <div className="rdx-preset-head">
                        <strong>{p.label}</strong>
                        {p.recommended && (
                          <span className="rdx-pill" data-tone="selection">
                            Disarankan
                          </span>
                        )}
                      </div>
                      <div className="rdx-preset-desc">{p.summary}</div>
                      <div className="rdx-preset-limit">{p.cannotDo}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                borderTop: "1px solid var(--st-seam)",
                paddingTop: 10,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <button
                type="button"
                className="rdx-btn rdx-btn-ghost rdx-btn-sm"
                style={{ alignSelf: "flex-start" }}
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced((v) => !v)}
              >
                <IconChevronDown
                  size={14}
                  style={{
                    transform: showAdvanced ? "rotate(180deg)" : "none",
                    transition: "transform var(--st-ease)",
                  }}
                />
                <span>
                  Pengaturan tambahan (opsional · {selectedScopes.length} izin)
                </span>
              </button>

              {showAdvanced && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                      gap: 12,
                    }}
                  >
                    <div className="rdx-field">
                      <label className="rdx-label">Berlaku sampai</label>
                      <TactileSelect
                        value={expiresInDays}
                        onChange={setExpiresInDays}
                        searchable={false}
                        ariaLabel="Masa berlaku kunci"
                        options={EXPIRY_OPTIONS}
                      />
                    </div>

                    {assignableAccounts.length > 1 && (
                      <div className="rdx-field">
                        <label className="rdx-label">Atas nama akun</label>
                        <TactileSelect
                          value={accountId}
                          onChange={setAccountId}
                          ariaLabel="Akun pemilik kunci"
                          searchPlaceholder="Cari akun..."
                          options={assignableAccounts.map((u) => ({
                            value: u.id,
                            label: u.name,
                            description: `${ROLE_LABELS[u.role]} (@${u.username})`,
                          }))}
                        />
                      </div>
                    )}
                  </div>

                  <div className="rdx-field">
                    <div className="rdx-field-head">
                      <span className="rdx-label">Atur izin satu per satu</span>
                      <span className="rdx-hint">
                        Izin efektif tetap tidak bisa melebihi peran akun pemilik.
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {TOKEN_SCOPE_GROUPS.map((group) => (
                        <div
                          key={group.label}
                          style={{
                            padding: "10px 12px",
                            borderRadius: "var(--st-r-md)",
                            background: "var(--st-panel)",
                            border: "1px solid var(--st-seam)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <strong style={{ fontSize: 12, color: "var(--st-text-secondary)" }}>
                            {group.label}
                          </strong>
                          {group.items.map((item) => (
                            <label
                              key={item.scope}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                                fontSize: 12,
                                cursor: "pointer",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={selectedScopes.includes(item.scope)}
                                onChange={() => handleToggleScope(item.scope)}
                              />
                              <span>{item.label}</span>
                            </label>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </StudioSheet>
    </div>
  );
}
