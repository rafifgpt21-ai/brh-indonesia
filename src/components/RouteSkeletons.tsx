/**
 * Unified Route-Matched Matte Loading Skeletons (Server + Client compatible).
 *
 * Content-only skeletons (`*ContentSkeleton` / `RouteContentSkeleton`) render inside
 * the persistent `(portal)/layout.tsx` `<PortalChrome>` so the sticky top navigation bar
 * NEVER unloads or flickers during portal navigations.
 *
 * Full-page skeletons (`RouteSkeletonByKind`) include the shell header/sidebar and are
 * used exclusively for cross-shell transitions (Portal <-> Ruang Redaksi / Login).
 */

export type RouteSkeletonKind =
  | "home"
  | "article"
  | "live"
  | "feed"
  | "indeks"
  | "search"
  | "kolom"
  | "profile"
  | "series"
  | "reader-hub"
  | "form"
  | "masthead"
  | "static-page"
  | "redaksi"
  | "redaksi-auth";

export type RouteSurface = "portal" | "redaksi" | "redaksi-auth";

export function resolveRouteSurface(pathname: string): RouteSurface {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (clean === "/redaksi/masuk" || clean === "/login" || clean === "/admin/login") {
    return "redaksi-auth";
  }
  if (
    clean === "/redaksi" ||
    clean.startsWith("/redaksi/") ||
    clean === "/admin" ||
    clean.startsWith("/admin/")
  ) {
    return "redaksi";
  }
  return "portal";
}

export function resolveRouteSkeletonKind(pathname: string): RouteSkeletonKind {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (clean === "/") return "home";
  if (clean === "/redaksi/masuk" || clean === "/login" || clean === "/admin/login") {
    return "redaksi-auth";
  }
  if (
    clean === "/redaksi" ||
    clean.startsWith("/redaksi/") ||
    clean === "/admin" ||
    clean.startsWith("/admin/")
  ) {
    return "redaksi";
  }
  if (clean.startsWith("/berita/")) return "article";
  if (clean.startsWith("/live/")) return "live";
  if (clean === "/indeks") return "indeks";
  if (clean === "/cari") return "search";
  if (clean === "/kolom" || clean.startsWith("/kolom/hal/")) return "kolom";
  if (clean.startsWith("/kolom/") || clean.startsWith("/penulis/")) return "profile";
  if (clean.startsWith("/liputan-khusus/")) return "series";
  if (clean === "/tersimpan" || clean === "/untuk-anda") return "reader-hub";
  if (clean === "/buletin" || clean === "/hak-jawab" || clean === "/kirim-laporan") {
    return "form";
  }
  if (clean === "/redaksi-kami") return "masthead";
  if (clean.startsWith("/rubrik/") || clean.startsWith("/topik/")) return "feed";

  return "static-page";
}

function PortalHeaderSkeleton() {
  return (
    <header className="portal-header">
      <div className="page-wrap portal-header-inner">
        <div className="portal-skel" style={{ width: 152, height: 28, borderRadius: 8 }} />
        <div className="portal-nav-desktop" style={{ display: "flex", gap: 8 }}>
          {[66, 78, 72, 82, 68, 74].map((w, i) => (
            <div key={i} className="portal-skel" style={{ width: w, height: 34, borderRadius: 999 }} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div className="portal-skel" style={{ width: 76, height: 36, borderRadius: 999 }} />
          <div className="portal-skel" style={{ width: 88, height: 36, borderRadius: 999 }} />
        </div>
      </div>
    </header>
  );
}

/* ==========================================================================
   Content-Only Portal Skeletons (Mounted INSIDE Persistent PortalChrome)
   ========================================================================== */

/** 1. Homepage Broadsheet Content Skeleton (/) */
export function HomeContentSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat beranda">
      <section className="zone-broadsheet">
        <div className="broadsheet-shell">
          <div className="broadsheet-main">
            <div className="broadsheet-lead">
              <div className="lead-header-stack">
                <div
                  className="portal-skel"
                  style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 22 }}
                />
                <div className="lead-text-col" style={{ gap: 12 }}>
                  <div className="portal-skel" style={{ width: 170, height: 14, borderRadius: 6 }} />
                  <div className="portal-skel" style={{ width: "96%", height: 36, borderRadius: 10 }} />
                  <div className="portal-skel" style={{ width: "82%", height: 36, borderRadius: 10 }} />
                  <div className="portal-skel" style={{ width: "92%", height: 18, borderRadius: 6 }} />
                  <div className="portal-skel" style={{ width: "74%", height: 18, borderRadius: 6 }} />
                  <div className="portal-skel" style={{ width: 120, height: 14, borderRadius: 6, marginTop: 4 }} />
                </div>
              </div>
            </div>

            <div className="broadsheet-trio">
              {[0, 1, 2].map((i) => (
                <div key={i} className="trio-cell">
                  <div className="feature-item">
                    <div
                      className="portal-skel"
                      style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 18 }}
                    />
                    <div className="portal-skel" style={{ width: 120, height: 13, borderRadius: 6 }} />
                    <div className="portal-skel" style={{ width: "94%", height: 22, borderRadius: 8 }} />
                    <div className="portal-skel" style={{ width: "78%", height: 22, borderRadius: 8 }} />
                    <div className="portal-skel" style={{ width: "86%", height: 14, borderRadius: 6 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="broadsheet-rail">
            <div className="rail-section">
              <div className="rail-band">
                <div className="portal-skel" style={{ width: 92, height: 14, borderRadius: 6 }} />
              </div>
              <div style={{ display: "grid", gap: 14 }}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "28px 1fr",
                      gap: 10,
                      paddingBottom: 12,
                      borderBottom: i < 4 ? "1px solid var(--seam)" : undefined,
                    }}
                  >
                    <div className="portal-skel" style={{ width: 22, height: 20, borderRadius: 6 }} />
                    <div style={{ display: "grid", gap: 6 }}>
                      <div className="portal-skel" style={{ width: "94%", height: 16, borderRadius: 6 }} />
                      <div className="portal-skel" style={{ width: "54%", height: 13, borderRadius: 6 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rail-section kolom-rail-section">
              <div className="kolom-rail-head">
                <div style={{ display: "grid", gap: 7 }}>
                  <div className="portal-skel" style={{ width: 128, height: 22, borderRadius: 8 }} />
                  <div className="portal-skel" style={{ width: 46, height: 4, borderRadius: 999 }} />
                </div>
                <div className="portal-skel" style={{ width: 58, height: 16, borderRadius: 6 }} />
              </div>
              <div style={{ display: "grid", gap: 0 }}>
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 16,
                      paddingBlock: i === 0 ? "4px 16px" : "16px",
                      borderTop: i > 0 ? "1px solid var(--seam)" : undefined,
                    }}
                  >
                    <div
                      className="portal-skel"
                      style={{ width: 76, height: 76, borderRadius: "50%", flexShrink: 0 }}
                    />
                    <div style={{ display: "grid", gap: 8, flex: 1, minWidth: 0 }}>
                      <div className="portal-skel" style={{ width: "78%", height: 15, borderRadius: 6 }} />
                      <div className="portal-skel" style={{ width: "96%", height: 20, borderRadius: 7 }} />
                      <div className="portal-skel" style={{ width: "72%", height: 20, borderRadius: 7 }} />
                      <div className="portal-skel" style={{ width: "60%", height: 13, borderRadius: 6 }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}

/** 2. Article & Live Blog Content Skeleton (/berita/[slug], /live/[slug]) */
export function ArticleContentSkeleton({ live = false }: { live?: boolean }) {
  return (
    <div
      className="page-wrap article-canvas"
      aria-busy="true"
      aria-label={live ? "Memuat liputan langsung" : "Memuat berita"}
    >
      <div className="article-layout">
        <div className="article-measure" style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {live && (
              <div className="portal-skel" style={{ width: 122, height: 22, borderRadius: 999 }} />
            )}
            <div className="portal-skel" style={{ width: 200, height: 16, borderRadius: 6 }} />
          </div>
          <div className="portal-skel" style={{ width: "96%", height: 40, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: "76%", height: 40, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: "88%", height: 20, borderRadius: 8 }} />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              paddingBlock: 12,
              borderTop: "1px solid var(--seam)",
              borderBottom: "1px solid var(--seam)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div className="portal-skel" style={{ width: 32, height: 32, borderRadius: "50%" }} />
              <div className="portal-skel" style={{ width: 180, height: 15, borderRadius: 6 }} />
            </div>
            <div className="portal-skel" style={{ width: 132, height: 32, borderRadius: 999 }} />
          </div>

          {live ? (
            <div style={{ display: "grid", gap: 12, marginTop: 4 }}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{
                    padding: 16,
                    borderRadius: 16,
                    border: "1px solid var(--seam)",
                    background: "var(--surface-panel)",
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <div className="portal-skel" style={{ width: 140, height: 14, borderRadius: 6 }} />
                  <div className="portal-skel" style={{ width: "84%", height: 20, borderRadius: 8 }} />
                  <div className="portal-skel" style={{ width: "96%", height: 15, borderRadius: 6 }} />
                  <div className="portal-skel" style={{ width: "72%", height: 15, borderRadius: 6 }} />
                </div>
              ))}
            </div>
          ) : (
            <>
              <div
                className="portal-skel"
                style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 22, marginTop: 4 }}
              />
              <div style={{ display: "grid", gap: 12, marginTop: 8 }}>
                <div className="portal-skel" style={{ width: "100%", height: 18, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: "96%", height: 18, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: "92%", height: 18, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: "86%", height: 18, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: "94%", height: 18, borderRadius: 6 }} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** 3. Feed / Rubric / Indeks / Cari / Topik Content Skeleton */
export function FeedContentSkeleton({
  variant = "rubric",
}: {
  variant?: "rubric" | "indeks" | "search" | "topic";
}) {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat daftar berita">
      <div
        className="portal-page-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div style={{ display: "grid", gap: 10, flex: "1 1 260px" }}>
          <div
            className="portal-skel"
            style={{ width: "42%", maxWidth: 260, height: 34, borderRadius: 10 }}
          />
          {variant !== "indeks" && variant !== "search" && (
            <div
              className="portal-skel"
              style={{ width: "68%", maxWidth: 520, height: 16, borderRadius: 6 }}
            />
          )}
        </div>
        <div className="portal-skel" style={{ width: 92, height: 18, borderRadius: 6 }} />
      </div>

      {variant === "indeks" && (
        <div
          className="portal-filter-bar"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 10,
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="portal-skel" style={{ height: 40, borderRadius: 10 }} />
          ))}
        </div>
      )}

      {variant === "search" && (
        <div className="portal-filter-bar" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <div className="portal-skel" style={{ flex: "1 1 260px", height: 42, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: 180, height: 42, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: 76, height: 42, borderRadius: 10 }} />
        </div>
      )}

      <div
        className={variant === "search" ? "portal-list-stack" : "index-grid-2"}
        style={{ marginTop: 18 }}
      >
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) 140px",
              gap: 16,
              paddingBlock: 14,
              borderBottom: "1px solid var(--seam)",
            }}
          >
            <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
              <div className="portal-skel" style={{ width: 120, height: 13, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "92%", height: 22, borderRadius: 8 }} />
              <div className="portal-skel" style={{ width: "78%", height: 15, borderRadius: 6 }} />
            </div>
            <div
              className="portal-skel"
              style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 12 }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** 4. Kolom Pakar Index Content Skeleton (/kolom) */
export function KolomContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat Kolom Pakar">
      <div
        className="portal-page-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 14 }}
      >
        <div style={{ display: "grid", gap: 10, flex: 1 }}>
          <div className="portal-skel" style={{ width: 210, height: 34, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: "62%", maxWidth: 500, height: 16, borderRadius: 6 }} />
        </div>
        <div className="portal-skel" style={{ width: 82, height: 16, borderRadius: 6 }} />
      </div>

      <div
        style={{
          display: "flex",
          gap: 12,
          overflow: "hidden",
          marginTop: 18,
          paddingBottom: 18,
          borderBottom: "1px solid var(--seam)",
        }}
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 14px",
              borderRadius: 16,
              border: "1px solid var(--seam)",
              minWidth: 230,
            }}
          >
            <div className="portal-skel" style={{ width: 48, height: 48, borderRadius: "50%", flexShrink: 0 }} />
            <div style={{ display: "grid", gap: 6, flex: 1 }}>
              <div className="portal-skel" style={{ width: "82%", height: 15, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "64%", height: 12, borderRadius: 6 }} />
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gap: 0, marginTop: 8 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 16,
              paddingBlock: 18,
              borderBottom: "1px solid var(--seam)",
              alignItems: "flex-start",
            }}
          >
            <div className="portal-skel" style={{ width: 58, height: 58, borderRadius: "50%", flexShrink: 0 }} />
            <div style={{ display: "grid", gap: 9, flex: 1, minWidth: 0 }}>
              <div className="portal-skel" style={{ width: 170, height: 14, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "86%", height: 22, borderRadius: 8 }} />
              <div className="portal-skel" style={{ width: "72%", height: 15, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: 130, height: 12, borderRadius: 6 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 5. Expert / Author Profile Content Skeleton */
export function ProfileContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat profil">
      <div
        className="portal-page-header"
        style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}
      >
        <div className="portal-skel" style={{ width: 76, height: 76, borderRadius: "50%", flexShrink: 0 }} />
        <div style={{ display: "grid", gap: 10, flex: 1, minWidth: 220 }}>
          <div className="portal-skel" style={{ width: 110, height: 14, borderRadius: 6 }} />
          <div className="portal-skel" style={{ width: "44%", maxWidth: 280, height: 30, borderRadius: 8 }} />
          <div className="portal-skel" style={{ width: "68%", maxWidth: 460, height: 15, borderRadius: 6 }} />
          <div className="portal-skel" style={{ width: "76%", maxWidth: 560, height: 15, borderRadius: 6 }} />
        </div>
      </div>

      <div className="index-grid-2" style={{ marginTop: 22 }}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gap: 10,
              paddingBlock: 16,
              borderBottom: "1px solid var(--seam)",
            }}
          >
            <div className="portal-skel" style={{ width: 140, height: 13, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "92%", height: 22, borderRadius: 8 }} />
            <div className="portal-skel" style={{ width: "78%", height: 15, borderRadius: 6 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** 6. Special Series Content Skeleton */
export function SeriesContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat liputan khusus">
      <div className="portal-page-header" style={{ display: "grid", gap: 12 }}>
        <div className="portal-skel" style={{ width: 160, height: 14, borderRadius: 6 }} />
        <div className="portal-skel" style={{ width: "72%", maxWidth: 620, height: 38, borderRadius: 10 }} />
        <div className="portal-skel" style={{ width: "86%", maxWidth: 680, height: 18, borderRadius: 6 }} />
      </div>
      <div
        className="portal-skel"
        style={{ width: "100%", height: 320, borderRadius: 22, marginBlock: 22 }}
      />
      <div style={{ display: "grid", gap: 16 }}>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) 156px",
              gap: 16,
              paddingBlock: 14,
              borderBottom: "1px solid var(--seam)",
            }}
          >
            <div style={{ display: "grid", gap: 10 }}>
              <div className="portal-skel" style={{ width: 130, height: 14, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "88%", height: 22, borderRadius: 8 }} />
              <div className="portal-skel" style={{ width: "74%", height: 15, borderRadius: 6 }} />
            </div>
            <div
              className="portal-skel"
              style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 12 }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** 7. Reader Hub Content Skeleton (/tersimpan, /untuk-anda) */
export function ReaderHubContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat daftar baca">
      <div
        className="portal-page-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
      >
        <div className="portal-skel" style={{ width: 180, height: 34, borderRadius: 10 }} />
        <div className="portal-skel" style={{ width: 220, height: 38, borderRadius: 999 }} />
      </div>

      <div className="reader-hub-layout" style={{ marginTop: 22 }}>
        <div style={{ display: "grid", gap: 12 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="portal-soft-card" style={{ display: "grid", gap: 10, padding: 18 }}>
              <div className="portal-skel" style={{ width: 110, height: 13, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "86%", height: 20, borderRadius: 8 }} />
              <div className="portal-skel" style={{ width: "68%", height: 14, borderRadius: 6 }} />
            </div>
          ))}
        </div>

        <aside className="reader-account-card" style={{ gap: 12 }}>
          <div className="portal-skel" style={{ width: 130, height: 18, borderRadius: 6 }} />
          <div className="portal-skel" style={{ width: "100%", height: 40, borderRadius: 12 }} />
          <div className="portal-skel" style={{ width: "100%", height: 40, borderRadius: 12 }} />
          <div className="portal-skel" style={{ width: 96, height: 38, borderRadius: 10, justifySelf: "end" }} />
        </aside>
      </div>
    </div>
  );
}

/** 8. Public Form Content Skeleton (/buletin, /hak-jawab, /kirim-laporan) */
export function FormContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat formulir">
      <div className="portal-page-header" style={{ display: "grid", gap: 10 }}>
        <div className="portal-skel" style={{ width: "44%", maxWidth: 340, height: 34, borderRadius: 10 }} />
        <div className="portal-skel" style={{ width: "78%", maxWidth: 680, height: 18, borderRadius: 6 }} />
      </div>

      <div style={{ maxWidth: 720, display: "grid", gap: 14, marginTop: 22 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <div className="portal-skel" style={{ height: 42, borderRadius: 10 }} />
          <div className="portal-skel" style={{ height: 42, borderRadius: 10 }} />
        </div>
        <div className="portal-skel" style={{ height: 42, borderRadius: 10 }} />
        <div className="portal-skel" style={{ height: 140, borderRadius: 12 }} />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div className="portal-skel" style={{ width: 140, height: 40, borderRadius: 10 }} />
        </div>
      </div>
    </div>
  );
}

/** 9. Masthead / Redaksi Kami Content Skeleton */
export function MastheadContentSkeleton() {
  return (
    <div className="page-wrap portal-page-wrap" aria-busy="true" aria-label="Memuat susunan redaksi">
      <div className="portal-page-header" style={{ display: "grid", gap: 12 }}>
        <div className="portal-skel" style={{ width: 220, height: 14, borderRadius: 6 }} />
        <div className="portal-skel" style={{ width: "48%", maxWidth: 360, height: 34, borderRadius: 10 }} />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 16,
            paddingTop: 16,
            borderTop: "1px solid var(--seam)",
          }}
        >
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "grid", gap: 8 }}>
              <div className="portal-skel" style={{ width: 130, height: 12, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "86%", height: 16, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "92%", height: 14, borderRadius: 6 }} />
            </div>
          ))}
        </div>
      </div>

      <div className="masthead-grid" style={{ marginTop: 22 }}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="masthead-card">
            <div className="portal-skel" style={{ width: 44, height: 44, borderRadius: "50%", flexShrink: 0 }} />
            <div style={{ display: "grid", gap: 7, flex: 1 }}>
              <div className="portal-skel" style={{ width: "74%", height: 16, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "58%", height: 13, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "68%", height: 12, borderRadius: 6 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 10. Static Institutional Page Content Skeleton (/[slug]) */
export function StaticArticleContentSkeleton() {
  return (
    <div className="page-wrap article-canvas" aria-busy="true" aria-label="Memuat halaman">
      <div className="article-layout">
        <div className="article-measure" style={{ display: "grid", gap: 16 }}>
          <div className="portal-skel" style={{ width: 150, height: 14, borderRadius: 6 }} />
          <div className="portal-skel" style={{ width: "78%", height: 38, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: "88%", height: 20, borderRadius: 8 }} />
          <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
            <div className="portal-skel" style={{ width: "100%", height: 17, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "96%", height: 17, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "92%", height: 17, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "84%", height: 17, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "90%", height: 17, borderRadius: 6 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Content-only dispatcher for Portal routes (preserves persistent top navigation bar!) */
export function RouteContentSkeleton({ kind }: { kind: RouteSkeletonKind }) {
  switch (kind) {
    case "home":
      return <HomeContentSkeleton />;
    case "article":
      return <ArticleContentSkeleton />;
    case "live":
      return <ArticleContentSkeleton live />;
    case "indeks":
      return <FeedContentSkeleton variant="indeks" />;
    case "search":
      return <FeedContentSkeleton variant="search" />;
    case "kolom":
      return <KolomContentSkeleton />;
    case "profile":
      return <ProfileContentSkeleton />;
    case "series":
      return <SeriesContentSkeleton />;
    case "reader-hub":
      return <ReaderHubContentSkeleton />;
    case "form":
      return <FormContentSkeleton />;
    case "masthead":
      return <MastheadContentSkeleton />;
    case "static-page":
      return <StaticArticleContentSkeleton />;
    case "feed":
    default:
      return <FeedContentSkeleton variant="rubric" />;
  }
}

/* ==========================================================================
   Full-Viewport Skeletons (Used ONLY on Cross-Shell Transitions & Root Fallback)
   ========================================================================== */

function withPortalShell(content: React.ReactNode) {
  return (
    <div className="portal-shell">
      <PortalHeaderSkeleton />
      <main style={{ flex: 1 }}>{content}</main>
    </div>
  );
}

export function HomePageSkeleton() {
  return withPortalShell(<HomeContentSkeleton />);
}

export function ArticlePageSkeleton({ live = false }: { live?: boolean }) {
  return withPortalShell(<ArticleContentSkeleton live={live} />);
}

export function FeedPageSkeleton({
  variant = "rubric",
}: {
  variant?: "rubric" | "indeks" | "search" | "topic";
}) {
  return withPortalShell(<FeedContentSkeleton variant={variant} />);
}

export function KolomIndexSkeleton() {
  return withPortalShell(<KolomContentSkeleton />);
}

export function ProfilePageSkeleton() {
  return withPortalShell(<ProfileContentSkeleton />);
}

export function SeriesPageSkeleton() {
  return withPortalShell(<SeriesContentSkeleton />);
}

export function ReaderHubSkeleton() {
  return withPortalShell(<ReaderHubContentSkeleton />);
}

export function FormPageSkeleton() {
  return withPortalShell(<FormContentSkeleton />);
}

export function MastheadPageSkeleton() {
  return withPortalShell(<MastheadContentSkeleton />);
}

export function StaticArticleSkeleton() {
  return withPortalShell(<StaticArticleContentSkeleton />);
}

/** 11. Ruang Redaksi Full App-Shell Skeleton (/redaksi) — works before redaksi.css loads */
export function RedaksiShellSkeleton() {
  return (
    <div className="rdx-skel-shell" aria-busy="true" aria-label="Memuat Ruang Redaksi">
      <aside className="rdx-skel-sidebar" aria-hidden="true">
        <div className="rdx-skel-sidebar-head">
          <div className="rdx-skel-block" style={{ width: 118, height: 22 }} />
          <div className="rdx-skel-block" style={{ width: 28, height: 28 }} />
        </div>
        <div style={{ padding: "10px 10px 4px" }}>
          <div className="rdx-skel-block" style={{ width: "100%", height: 34, borderRadius: 10 }} />
        </div>
        <div className="rdx-skel-sidebar-nav">
          {[96, 86, 78, 72, 92].map((w, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 10,
                background: i === 0 ? "#ffffff" : "transparent",
              }}
            >
              <div className="rdx-skel-block" style={{ width: 16, height: 16, borderRadius: 4 }} />
              <div className="rdx-skel-block" style={{ width: w, height: 13 }} />
            </div>
          ))}
        </div>
        <div className="rdx-skel-sidebar-foot">
          <div className="rdx-skel-block" style={{ width: "100%", height: 34, borderRadius: 10 }} />
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 2px" }}>
            <div className="rdx-skel-block" style={{ width: 30, height: 30, borderRadius: "50%" }} />
            <div style={{ display: "grid", gap: 5, flex: 1 }}>
              <div className="rdx-skel-block" style={{ width: "78%", height: 12 }} />
              <div className="rdx-skel-block" style={{ width: "54%", height: 10 }} />
            </div>
          </div>
        </div>
      </aside>

      <div className="rdx-skel-main">
        <header className="rdx-skel-topbar">
          <div className="rdx-skel-block" style={{ width: 112, height: 20 }} />
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <div className="rdx-skel-block" style={{ width: 72, height: 30, borderRadius: 8 }} />
          </div>
        </header>

        <div className="rdx-skel-filterbar">
          <div className="rdx-skel-block" style={{ width: 176, height: 34, borderRadius: 999 }} />
          <div className="rdx-skel-block" style={{ width: 114, height: 34, borderRadius: 10 }} />
        </div>

        <div className="rdx-skel-pane">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
            <div style={{ display: "grid", gap: 8 }}>
              <div className="rdx-skel-block" style={{ width: 180, height: 26, borderRadius: 8 }} />
              <div className="rdx-skel-block" style={{ width: 300, maxWidth: "80vw", height: 14 }} />
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <div className="rdx-skel-block" style={{ width: 106, height: 32, borderRadius: 999 }} />
              <div className="rdx-skel-block" style={{ width: 92, height: 32, borderRadius: 999 }} />
            </div>
          </div>

          <div className="rdx-skel-surface">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="rdx-skel-row">
                <div
                  className="rdx-skel-block"
                  style={{ width: 58, height: 42, borderRadius: 8, flexShrink: 0 }}
                />
                <div style={{ display: "grid", gap: 7, flex: 1, minWidth: 0 }}>
                  <div className="rdx-skel-block" style={{ width: `${72 + (i % 3) * 8}%`, height: 15 }} />
                  <div className="rdx-skel-block" style={{ width: `${46 + (i % 2) * 14}%`, height: 12 }} />
                </div>
                <div className="rdx-skel-block" style={{ width: 72, height: 28, borderRadius: 8, flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </div>

        <nav className="rdx-skel-bottomnav" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} style={{ display: "grid", justifyItems: "center", gap: 4 }}>
              <div className="rdx-skel-block" style={{ width: 20, height: 20, borderRadius: 6 }} />
              <div className="rdx-skel-block" style={{ width: 38, height: 9 }} />
            </div>
          ))}
        </nav>
      </div>
    </div>
  );
}

/** 12. Ruang Redaksi Login Card Skeleton (/redaksi/masuk) */
export function RedaksiAuthSkeleton() {
  return (
    <div className="rdx-skel-auth" aria-busy="true" aria-label="Memuat halaman masuk redaksi">
      <header className="rdx-skel-topbar">
        <div className="rdx-skel-block" style={{ width: 140, height: 22 }} />
        <div className="rdx-skel-block" style={{ width: 72, height: 30, borderRadius: 8 }} />
      </header>
      <main className="rdx-skel-auth-main">
        <div className="rdx-skel-auth-card">
          <div style={{ padding: "22px 22px 16px", borderBottom: "1px solid rgb(15 23 42 / 9%)", display: "grid", gap: 8 }}>
            <div className="rdx-skel-block" style={{ width: 190, height: 22, borderRadius: 8 }} />
            <div className="rdx-skel-block" style={{ width: 260, height: 14 }} />
          </div>
          <div style={{ padding: 22, display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gap: 6 }}>
              <div className="rdx-skel-block" style={{ width: 118, height: 12 }} />
              <div className="rdx-skel-block" style={{ width: "100%", height: 42, borderRadius: 10 }} />
            </div>
            <div style={{ display: "grid", gap: 6 }}>
              <div className="rdx-skel-block" style={{ width: 84, height: 12 }} />
              <div className="rdx-skel-block" style={{ width: "100%", height: 42, borderRadius: 10 }} />
            </div>
            <div className="rdx-skel-block" style={{ width: "100%", height: 42, borderRadius: 10, marginTop: 6 }} />
          </div>
        </div>
      </main>
    </div>
  );
}

export function RouteSkeletonByKind({ kind }: { kind: RouteSkeletonKind }) {
  if (kind === "redaksi") return <RedaksiShellSkeleton />;
  if (kind === "redaksi-auth") return <RedaksiAuthSkeleton />;
  return withPortalShell(<RouteContentSkeleton kind={kind} />);
}
