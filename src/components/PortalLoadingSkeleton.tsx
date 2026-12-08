export function PortalPageSkeleton() {
  return (
    <div className="portal-shell" aria-busy="true" aria-label="Memuat halaman">
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div className="portal-skel" style={{ width: 152, height: 28, borderRadius: 8 }} />
          <div className="portal-nav-desktop" style={{ display: "flex", gap: 8 }}>
            {[68, 76, 72, 84, 66].map((w, i) => (
              <div key={i} className="portal-skel" style={{ width: w, height: 32, borderRadius: 999 }} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <div className="portal-skel" style={{ width: 72, height: 36, borderRadius: 999 }} />
            <div className="portal-skel" style={{ width: 88, height: 36, borderRadius: 999 }} />
          </div>
        </div>
      </header>

      <main className="page-wrap portal-page-wrap" style={{ flex: 1 }}>
        <div style={{ display: "grid", gap: 14, paddingBottom: 24, borderBottom: "1px solid var(--seam)" }}>
          <div className="portal-skel" style={{ width: "36%", maxWidth: 260, height: 32, borderRadius: 10 }} />
          <div className="portal-skel" style={{ width: "62%", maxWidth: 520, height: 18, borderRadius: 8 }} />
        </div>

        <div className="index-grid-2" style={{ marginTop: 22 }}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 16, paddingBlock: 14, borderBottom: "1px solid var(--seam)" }}>
              <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
                <div className="portal-skel" style={{ width: 110, height: 14, borderRadius: 6 }} />
                <div className="portal-skel" style={{ width: "92%", height: 22, borderRadius: 8 }} />
                <div className="portal-skel" style={{ width: "78%", height: 16, borderRadius: 6 }} />
              </div>
              <div className="portal-skel" style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 12 }} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export function ArticlePageSkeleton() {
  return (
    <div className="portal-shell" aria-busy="true" aria-label="Memuat berita">
      <header className="portal-header">
        <div className="page-wrap portal-header-inner">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="portal-skel" style={{ width: 86, height: 32, borderRadius: 999 }} />
            <div className="portal-skel" style={{ width: 132, height: 26, borderRadius: 8 }} />
          </div>
          <div className="portal-skel" style={{ width: 92, height: 34, borderRadius: 999 }} />
        </div>
      </header>

      <main className="page-wrap article-canvas" style={{ flex: 1 }}>
        <div className="article-layout">
          <div className="article-measure" style={{ display: "grid", gap: 16 }}>
            <div className="portal-skel" style={{ width: 220, height: 16, borderRadius: 6 }} />
            <div className="portal-skel" style={{ width: "94%", height: 40, borderRadius: 10 }} />
            <div className="portal-skel" style={{ width: "78%", height: 40, borderRadius: 10 }} />
            <div className="portal-skel" style={{ width: "86%", height: 22, borderRadius: 8 }} />
            <div className="portal-skel" style={{ width: "100%", aspectRatio: "16 / 9", borderRadius: 20, marginTop: 8 }} />
            <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
              <div className="portal-skel" style={{ width: "100%", height: 18, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "96%", height: 18, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "88%", height: 18, borderRadius: 6 }} />
              <div className="portal-skel" style={{ width: "92%", height: 18, borderRadius: 6 }} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
