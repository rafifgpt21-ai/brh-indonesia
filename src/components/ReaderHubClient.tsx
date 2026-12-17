"use client";

import { useEffect, useState } from "react";
import { SmartLink as Link } from "./SmartLink";
import type { Article, CategoryItem, ReaderAccountItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { IconBookmark, IconCheck, IconTrash, IconUser } from "./Icons";

interface LocalBookmark {
  id: string;
  slug: string;
  title: string;
  category: string;
  savedAt: string;
}

export function ReaderHubClient({
  mode,
  categories,
  recentArticles,
}: {
  mode: "saved" | "foryou";
  categories: CategoryItem[];
  recentArticles: Article[];
}) {
  const [reader, setReader] = useState<ReaderAccountItem | null>(null);
  const [bookmarks, setBookmarks] = useState<LocalBookmark[]>([]);
  const [followedCats, setFollowedCats] = useState<string[]>([]);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const rawBm = window.localStorage.getItem("brhid_bookmarks");
        if (rawBm) setBookmarks(JSON.parse(rawBm) as LocalBookmark[]);
        const rawFollow = window.localStorage.getItem("brhid_followed_cats");
        if (rawFollow) setFollowedCats(JSON.parse(rawFollow) as string[]);
      } catch {}
    });

    const hasReaderHint =
      typeof document !== "undefined" &&
      document.cookie.split(";").some((c) => c.trim().startsWith("brhid_reader=1"));

    if (hasReaderHint) {
      void fetch("/api/reader/auth")
        .then((r) => r.json())
        .then((d: { ok?: boolean; reader?: ReaderAccountItem | null; follows?: Array<{ targetType: string; targetKey: string }> }) => {
          if (!active) return;
          if (d.ok && d.reader) {
            setReader(d.reader);
            if (Array.isArray(d.follows)) {
              const catKeys = d.follows.filter((f) => f.targetType === "CATEGORY").map((f) => f.targetKey);
              if (catKeys.length > 0) setFollowedCats(catKeys);
            }
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  const toggleFollowCategory = (catName: string) => {
    const next = followedCats.includes(catName)
      ? followedCats.filter((c) => c !== catName)
      : [...followedCats, catName];
    setFollowedCats(next);
    try {
      window.localStorage.setItem("brhid_followed_cats", JSON.stringify(next));
    } catch {}
    if (reader) {
      void fetch("/api/reader/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "follow", targetType: "CATEGORY", targetKey: catName }),
      }).catch(() => {});
    }
  };

  const removeBookmark = (id: string) => {
    const next = bookmarks.filter((b) => b.id !== id);
    setBookmarks(next);
    try {
      window.localStorage.setItem("brhid_bookmarks", JSON.stringify(next));
    } catch {}
    if (reader) {
      void fetch("/api/reader/library", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "bookmark", articleId: id }),
      }).catch(() => {});
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthMsg(null);
    try {
      const res = await fetch("/api/reader/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          authTab === "register"
            ? { action: "register", name: name.trim(), email: email.trim(), password }
            : { action: "login", email: email.trim(), password },
        ),
      });
      const data = (await res.json()) as { ok?: boolean; reader?: ReaderAccountItem; error?: string };
      if (!res.ok || !data.ok) {
        setAuthMsg(data.error ?? "Gagal memproses akun pembaca.");
        return;
      }
      setReader(data.reader ?? null);
      setPassword("");
      setAuthMsg("Berhasil masuk sebagai pembaca. Preferensi Anda kini tersinkron.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/reader/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setReader(null);
  };

  const personalizedArticles =
    followedCats.length > 0
      ? recentArticles.filter((a) => followedCats.includes(a.category))
      : recentArticles;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div
        className="portal-page-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 0 }}
      >
        <h1 className="headline-lead" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
          {mode === "saved" ? "Daftar Baca" : "Untuk Anda"}
        </h1>
        <div className="segmented">
          <Link href="/tersimpan" className="segmented-item" data-active={mode === "saved" ? "true" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <IconBookmark size={13} />
            <span>Tersimpan ({bookmarks.length})</span>
          </Link>
          <Link href="/untuk-anda" className="segmented-item" data-active={mode === "foryou" ? "true" : undefined} style={{ display: "inline-flex", alignItems: "center" }}>
            <span>Pilihan Rubrik</span>
          </Link>
        </div>
      </div>

      <div className="reader-hub-layout">
        <div style={{ minWidth: 0 }}>
          {mode === "saved" ? (
            <section>
              {bookmarks.length === 0 ? (
                <div style={{ paddingBlock: 40, textAlign: "center" }}>
                  <p style={{ margin: "0 0 14px", color: "var(--text-muted)" }}>
                    Belum ada berita tersimpan. Simpan artikel favorit untuk dibaca lagi kapan saja.
                  </p>
                  <Link href="/" className="btn-raised">Jelajahi Berita</Link>
                </div>
              ) : (
                <div className="portal-list-stack">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="portal-soft-card"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <span className="desk-tag">{bm.category}</span>
                        <Link href={`/berita/${bm.slug}`} className="editorial-link" style={{ display: "block", fontWeight: 600, fontSize: 17, marginTop: 4 }}>
                          <span className="headline-row" style={{ fontSize: 18 }}>{bm.title}</span>
                        </Link>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          Disimpan {formatShortDateWib(bm.savedAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost btn-icon"
                        onClick={() => removeBookmark(bm.id)}
                        aria-label="Hapus dari daftar baca"
                      >
                        <IconTrash size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section>
              <div style={{ paddingBottom: 18, marginBottom: 18, borderBottom: "1px solid var(--seam)" }}>
                <strong style={{ display: "block", fontSize: 12.5, marginBottom: 10, color: "var(--text-secondary)" }}>
                  Rubrik Favorit ({followedCats.length} dipilih)
                </strong>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {categories.map((cat) => {
                    const active = followedCats.includes(cat.name);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={active ? "btn-primary btn-compact" : "btn-raised btn-compact"}
                        onClick={() => toggleFollowCategory(cat.name)}
                        aria-pressed={active}
                      >
                        {active && <IconCheck size={13} />}
                        <span>{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="portal-list-stack">
                {personalizedArticles.slice(0, 15).map((art) => (
                  <Link
                    key={art.id}
                    href={`/berita/${art.slug}`}
                    className="portal-soft-card editorial-link"
                    style={{ display: "block" }}
                  >
                    <div className="meta-line">
                      <span className="desk-tag">{art.category}</span>
                      <span className="meta-dot">·</span>
                      <span>{formatShortDateWib(art.publishedAt)}</span>
                    </div>
                    <h2 className="headline-row" style={{ margin: "6px 0 4px" }}>{art.title}</h2>
                    <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>{art.summary}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Concentric Matte Reader Account Panel (R=25px, pad=12px, border=1px -> field r=12px) */}
        <aside className="reader-account-card">
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 4px 0" }}>
            <IconUser size={16} />
            <strong style={{ fontSize: 14 }}>Akun Pembaca</strong>
          </div>
          {reader ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, padding: "0 4px 4px" }}>
              <div>
                <div style={{ fontWeight: 600 }}>{reader.name}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{reader.email}</div>
              </div>
              <button type="button" className="btn-raised btn-compact" onClick={() => void handleLogout()}>
                Keluar
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="segmented" style={{ alignSelf: "flex-start" }}>
                <button
                  type="button"
                  className="segmented-item"
                  data-active={authTab === "login" ? "true" : undefined}
                  onClick={() => setAuthTab("login")}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  className="segmented-item"
                  data-active={authTab === "register" ? "true" : undefined}
                  onClick={() => setAuthTab("register")}
                >
                  Daftar Baru
                </button>
              </div>
              {authTab === "register" && (
                <input
                  type="text"
                  required
                  className="well-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap Anda"
                />
              )}
              <input
                type="email"
                required
                className="well-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Alamat email"
              />
              <input
                type="password"
                required
                minLength={6}
                className="well-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi (minimal 6 karakter)"
              />
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="submit" className="btn-primary" disabled={busy}>
                  {busy ? "Memproses..." : authTab === "register" ? "Buat Akun" : "Masuk"}
                </button>
              </div>
              {authMsg && <div style={{ fontSize: 12.5, color: "var(--text-secondary)", paddingInline: 4 }}>{authMsg}</div>}
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
