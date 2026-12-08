"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandWordmark } from "@/components/BrandWordmark";
import { useInstantNavigation } from "@/components/InstantNavigationProvider";
import { SmartLink as Link } from "@/components/SmartLink";
import {
  IconAlertCircle,
  IconArrowLeft,
  IconEye,
  IconEyeOff,
  IconLock,
  IconUser,
} from "@/components/Icons";

interface LoginFormProps {
  nextPath?: string;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const router = useRouter();
  const { startNavigation } = useInstantNavigation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeNext =
    nextPath && nextPath.startsWith("/redaksi") && !nextPath.startsWith("/redaksi/masuk")
      ? nextPath
      : "/redaksi";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError("Masukkan username/email dan kata sandi Anda.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          remember,
          totpCode: totpCode.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; requiresTotp?: boolean };

      if (!res.ok || !data.ok) {
        if (data.requiresTotp) setRequiresTotp(true);
        setError(data.error ?? "Gagal masuk. Periksa kembali kredensial Anda.");
        setLoading(false);
        return;
      }

      startNavigation(safeNext);
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError("Koneksi terganggu. Coba lagi.");
      setLoading(false);
    }
  };

  return (
    <div className="rdx-auth-stage">
      <header className="rdx-auth-topbar">
        <BrandWordmark href="/" suffix="Redaksi" />
        <Link href="/" className="rdx-btn rdx-btn-ghost rdx-btn-sm">
          <IconArrowLeft size={14} />
          <span>Portal</span>
        </Link>
      </header>

      <main className="rdx-auth-main">
        <div className="rdx-auth-card">
          <div className="rdx-auth-head">
            <h1 className="rdx-auth-title">Masuk Ruang Redaksi</h1>
            <p className="rdx-auth-sub">Gunakan username atau email akun redaksi Anda.</p>
          </div>

          <div className="rdx-auth-body">
            {error && (
              <div className="rdx-banner" data-tone="danger" role="alert">
                <IconAlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="rdx-field">
                <label htmlFor="login-identifier" className="rdx-label">
                  Username atau Email
                </label>
                <div className="rdx-input-wrap">
                  <span className="rdx-input-lead">
                    <IconUser size={15} />
                  </span>
                  <input
                    id="login-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    className="rdx-input rdx-input-lg rdx-input-has-lead"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="nama@brh.id"
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="rdx-field">
                <label htmlFor="login-password" className="rdx-label">
                  Kata Sandi
                </label>
                <div className="rdx-input-wrap">
                  <span className="rdx-input-lead">
                    <IconLock size={15} />
                  </span>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    className="rdx-input rdx-input-lg rdx-input-has-lead rdx-input-has-trail"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-sm rdx-input-trail"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    tabIndex={-1}
                  >
                    {showPassword ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                  </button>
                </div>
              </div>

              {requiresTotp && (
                <div className="rdx-field">
                  <label htmlFor="login-totp" className="rdx-label">
                    Kode Verifikasi 2 Langkah (6 Digit Authenticator)
                  </label>
                  <input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    maxLength={6}
                    className="rdx-input rdx-input-lg tabular"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                    placeholder="123456"
                    disabled={loading}
                  />
                </div>
              )}

              <label className="rdx-switch-row" style={{ paddingBlock: 2 }}>
                <span className="rdx-switch-label" style={{ fontSize: 12, color: "var(--st-text-secondary)" }}>
                  Tetap masuk 30 hari
                </span>
                <span className="rdx-switch">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    disabled={loading}
                  />
                  <span className="rdx-switch-track">
                    <span className="rdx-switch-thumb" />
                  </span>
                </span>
              </label>

              <button
                type="submit"
                className="rdx-btn rdx-btn-primary rdx-btn-lg"
                style={{ width: "100%" }}
                disabled={loading}
              >
                {loading ? "Memverifikasi..." : "Masuk"}
              </button>
            </form>
          </div>

          <div className="rdx-auth-foot">
            Belum punya akun? Hubungi Master Admin atau Pemimpin Redaksi untuk aktivasi akses.
          </div>
        </div>
      </main>
    </div>
  );
}
