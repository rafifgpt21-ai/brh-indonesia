"use client";

/**
 * Matte Tactile Loading Skeletons for Ruang Redaksi internal tabs,
 * dynamically loaded chunks, Preview Drawer body, and Article Composer.
 */

export function StudioListSkeleton({
  rows = 5,
  compact = false,
}: {
  rows?: number;
  compact?: boolean;
}) {
  return (
    <div className="rdx-col-surface" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rdx-col-row"
          style={compact ? { padding: "10px 14px" } : undefined}
        >
          <div className="rdx-col-row-main" style={{ gap: 7 }}>
            <div className="rdx-skel" style={{ width: `${56 + (i % 3) * 14}%`, height: 14 }} />
            <div className="rdx-skel" style={{ width: `${34 + (i % 2) * 18}%`, height: 11 }} />
          </div>
          <div className="rdx-skel" style={{ width: 74, height: 28, borderRadius: 8, flexShrink: 0 }} />
        </div>
      ))}
    </div>
  );
}

export function StudioMediaGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="rdx-skel-grid" aria-busy="true" aria-label="Memuat galeri media">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rdx-skel-card" style={{ padding: 10, gap: 8 }}>
          <div className="rdx-skel" style={{ width: "100%", aspectRatio: "16 / 10", borderRadius: 8 }} />
          <div className="rdx-skel" style={{ width: "78%", height: 13 }} />
          <div className="rdx-skel" style={{ width: "48%", height: 11 }} />
        </div>
      ))}
    </div>
  );
}

export function StudioAnalyticsSkeleton() {
  return (
    <div className="rdx-os-pane rdx-scroll" aria-busy="true" aria-label="Memuat statistik pembaca">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <div className="rdx-skel" style={{ width: 210, height: 34, borderRadius: 999 }} />
        <div className="rdx-skel" style={{ width: 118, height: 32, borderRadius: 8 }} />
      </div>

      <div className="rdx-skel-stat-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rdx-skel-card">
            <div className="rdx-skel" style={{ width: 96, height: 12 }} />
            <div className="rdx-skel" style={{ width: 84, height: 28, borderRadius: 8 }} />
            <div className="rdx-skel" style={{ width: 120, height: 11 }} />
          </div>
        ))}
      </div>

      <StudioListSkeleton rows={5} />
    </div>
  );
}

export function StudioFormSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="rdx-os-pane rdx-scroll" aria-busy="true" aria-label="Memuat pengaturan">
      {Array.from({ length: cards }).map((_, i) => (
        <div key={i} className="rdx-skel-card" style={{ gap: 14 }}>
          <div className="rdx-skel" style={{ width: 180, height: 16 }} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            <div className="rdx-skel" style={{ height: 38, borderRadius: 10 }} />
            <div className="rdx-skel" style={{ height: 38, borderRadius: 10 }} />
          </div>
          <div className="rdx-skel" style={{ height: 38, borderRadius: 10 }} />
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <div className="rdx-skel" style={{ width: 110, height: 34, borderRadius: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StudioArticleBodySkeleton() {
  return (
    <div
      style={{ display: "grid", gap: 12, paddingBlock: 10 }}
      aria-busy="true"
      aria-label="Memuat isi naskah"
    >
      <div className="rdx-skel" style={{ width: "96%", height: 16 }} />
      <div className="rdx-skel" style={{ width: "92%", height: 16 }} />
      <div className="rdx-skel" style={{ width: "86%", height: 16 }} />
      <div className="rdx-skel" style={{ width: "68%", height: 16 }} />
      <div className="rdx-skel" style={{ width: "94%", height: 16, marginTop: 6 }} />
      <div className="rdx-skel" style={{ width: "88%", height: 16 }} />
      <div className="rdx-skel" style={{ width: "74%", height: 16 }} />
    </div>
  );
}

export function StudioComposerSkeleton() {
  return (
    <div className="rdx-main" aria-busy="true" aria-label="Membuka editor naskah">
      <header className="rdx-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="rdx-skel" style={{ width: 78, height: 30, borderRadius: 8 }} />
          <div className="rdx-skel" style={{ width: 124, height: 16 }} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="rdx-skel" style={{ width: 92, height: 32, borderRadius: 8 }} />
          <div className="rdx-skel" style={{ width: 96, height: 32, borderRadius: 8 }} />
        </div>
      </header>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", flex: 1, minHeight: 0, background: "var(--st-paper)" }}>
        <div style={{ padding: "28px clamp(18px, 4vw, 56px)", maxWidth: 860, width: "100%", margin: "0 auto", display: "grid", gap: 16, alignContent: "start" }}>
          <div className="rdx-skel" style={{ width: "88%", height: 38, borderRadius: 10 }} />
          <div className="rdx-skel" style={{ width: "74%", height: 22, borderRadius: 8 }} />
          <div className="rdx-skel" style={{ width: "100%", height: 36, borderRadius: 10, marginTop: 8 }} />
          <StudioArticleBodySkeleton />
        </div>
      </div>
    </div>
  );
}

export function StudioViewSkeleton({
  kind = "hub",
}: {
  kind?: "hub" | "list" | "grid" | "stats" | "form";
}) {
  if (kind === "stats") return <StudioAnalyticsSkeleton />;
  if (kind === "form") return <StudioFormSkeleton />;
  if (kind === "grid") {
    return (
      <div className="rdx-os-pane rdx-scroll">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <div className="rdx-skel" style={{ width: 220, height: 34, borderRadius: 10 }} />
          <div className="rdx-skel" style={{ width: 112, height: 34, borderRadius: 10 }} />
        </div>
        <StudioMediaGridSkeleton />
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {kind === "hub" && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <div className="rdx-skel" style={{ width: 260, height: 34, borderRadius: 999 }} />
        </div>
      )}
      <div className="rdx-os-pane rdx-scroll">
        <StudioListSkeleton rows={5} />
      </div>
    </div>
  );
}
