"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdCampaignItem, AdSlotItem, CategoryItem } from "@/lib/news-types";
import { formatCount } from "@/lib/format";
import { IconPlus, IconTrash } from "@/components/Icons";
import { MediaPickerModal } from "./MediaLibraryView";
import { usePublishProgress } from "./PublishProgressProvider";
import { StudioSheet, TactileSwitch } from "./StudioPrimitives";

export function AdsMonetizationView({ categories }: { categories: CategoryItem[] }) {
  const { notify } = usePublishProgress();
  const [slots, setSlots] = useState<AdSlotItem[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaignItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Campaign sheet form
  const [slotId, setSlotId] = useState("");
  const [name, setName] = useState("");
  const [advertiser, setAdvertiser] = useState("");
  const [kind, setKind] = useState<AdCampaignItem["kind"]>("DIRECT_BANNER");
  const [desktopImageUrl, setDesktopImageUrl] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [programmaticUnitId, setProgrammaticUnitId] = useState("");
  const [targetCategories, setTargetCategories] = useState<string[]>([]);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");

  const loadData = useCallback(async () => {
    const res = await fetch("/api/ads");
    const data = (await res.json()) as { ok?: boolean; slots?: AdSlotItem[]; campaigns?: AdCampaignItem[] };
    if (data.ok) {
      if (Array.isArray(data.slots)) {
        setSlots(data.slots);
        if (!slotId && data.slots[0]) setSlotId(data.slots[0].id);
      }
      if (Array.isArray(data.campaigns)) setCampaigns(data.campaigns);
    }
  }, [slotId]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const toggleSlot = async (slot: AdSlotItem, patch: Partial<AdSlotItem>) => {
    await fetch("/api/ads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update_slot", id: slot.id, ...patch }),
    });
    await loadData();
  };

  const createCampaign = async () => {
    if (!name.trim() || !slotId) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await fetch("/api/ads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_campaign",
          slotId,
          name: name.trim(),
          advertiser: advertiser.trim(),
          kind,
          desktopImageUrl: desktopImageUrl.trim() || null,
          mobileImageUrl: desktopImageUrl.trim() || null,
          targetUrl: targetUrl.trim() || null,
          programmaticUnitId: programmaticUnitId.trim() || null,
          targetCategories,
          startAt: startAt || null,
          endAt: endAt || null,
          active: true,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrMsg(data.error ?? "Gagal membuat kampanye iklan.");
        return;
      }
      setName("");
      setAdvertiser("");
      setDesktopImageUrl("");
      setTargetUrl("");
      setProgrammaticUnitId("");
      setTargetCategories([]);
      setSheetOpen(false);
      await loadData();
      notify({ tone: "success", message: "Kampanye iklan diaktifkan" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rdx-os-pane rdx-scroll">
      {/* 1. Compact Zero-CLS Placement Slots */}
      <section>
        <div className="rdx-section-head">
          <h2 className="rdx-section-title">Slot Penempatan</h2>
        </div>
        <div className="rdx-slot-grid">
          {slots.map((slot) => (
            <div key={slot.id} className="rdx-slot-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13, display: "block" }}>{slot.name}</strong>
                  <span className="rdx-hint">{slot.code}</span>
                </div>
                <TactileSwitch
                  checked={slot.active}
                  onChange={(v) => void toggleSlot(slot, { active: v })}
                />
              </div>
              {slot.placement === "IN_ARTICLE" && (
                <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "var(--st-text-muted)" }}>
                  <span>Paragraf ke-{slot.afterParagraph}</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    style={{ width: 96 }}
                    value={slot.afterParagraph}
                    onChange={(e) => void toggleSlot(slot, { afterParagraph: Number(e.target.value) })}
                  />
                </label>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 2. Full-Width Campaigns Collection */}
      <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="rdx-col-head">
          <h2 className="rdx-section-title">Kampanye ({campaigns.length})</h2>
          <button
            type="button"
            className="rdx-btn rdx-btn-primary rdx-btn-sm"
            onClick={() => {
              setErrMsg(null);
              setSheetOpen(true);
            }}
          >
            <IconPlus size={14} />
            <span>Kampanye Baru</span>
          </button>
        </div>

        <div className="rdx-col-surface">
          {campaigns.length === 0 ? (
            <div className="rdx-col-empty">
              <span>Belum ada kampanye iklan.</span>
              <button
                type="button"
                className="rdx-btn rdx-btn-raised rdx-btn-sm"
                onClick={() => setSheetOpen(true)}
              >
                <IconPlus size={14} />
                <span>Buat Kampanye</span>
              </button>
            </div>
          ) : (
            campaigns.map((c) => {
              const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : "0.00";
              return (
                <div key={c.id} className="rdx-col-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15 }}>{c.name}</strong>
                      {c.advertiser && <span className="rdx-hint">· {c.advertiser}</span>}
                      <span className="rdx-pill">{c.slotName}</span>
                    </div>
                    <div className="rdx-story-row-meta tabular" style={{ marginTop: 2 }}>
                      <span>{formatCount(c.impressions)} tayang</span>
                      <span>·</span>
                      <span>{formatCount(c.clicks)} klik</span>
                      <span>·</span>
                      <span>CTR {ctr}%</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-danger-ghost rdx-btn-icon rdx-btn-sm"
                    aria-label={`Hapus ${c.name}`}
                    onClick={async () => {
                      await fetch(`/api/ads?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
                      await loadData();
                    }}
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* SLIDE-OVER SHEET: CREATE CAMPAIGN */}
      <StudioSheet
        open={sheetOpen}
        title="Kampanye Iklan Baru"
        onClose={() => !busy && setSheetOpen(false)}
        footer={
          <>
            <button type="button" className="rdx-btn rdx-btn-ghost" onClick={() => setSheetOpen(false)}>
              Batal
            </button>
            <button
              type="button"
              className="rdx-btn rdx-btn-primary"
              disabled={busy || !name.trim() || !slotId}
              onClick={() => void createCampaign()}
            >
              {busy ? "Menyimpan..." : "Aktifkan Kampanye"}
            </button>
          </>
        }
      >
        {errMsg && <div className="rdx-banner" data-tone="danger">{errMsg}</div>}
        <label className="rdx-field">
          <span className="rdx-label">Slot Penempatan</span>
          <select className="rdx-select" value={slotId} onChange={(e) => setSlotId(e.target.value)}>
            {slots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="rdx-os-grid-2">
          <label className="rdx-field">
            <span className="rdx-label">Nama Kampanye *</span>
            <input className="rdx-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Promo Q4..." />
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Pengiklan</span>
            <input className="rdx-input" value={advertiser} onChange={(e) => setAdvertiser(e.target.value)} placeholder="Nama mitra..." />
          </label>
        </div>
        <label className="rdx-field">
          <span className="rdx-label">Format Iklan</span>
          <select className="rdx-select" value={kind} onChange={(e) => setKind(e.target.value as AdCampaignItem["kind"])}>
            <option value="DIRECT_BANNER">Banner Gambar</option>
            <option value="NATIVE_SPONSOR">Kartu Sponsor Native</option>
            <option value="PROGRAMMATIC_ID">Unit Google AdSense / GAM</option>
          </select>
        </label>
        {kind === "PROGRAMMATIC_ID" ? (
          <input
            className="rdx-input"
            value={programmaticUnitId}
            onChange={(e) => setProgrammaticUnitId(e.target.value)}
            placeholder="ID Unit AdSense / GAM"
          />
        ) : (
          <>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="rdx-input"
                style={{ flex: 1 }}
                value={desktopImageUrl}
                onChange={(e) => setDesktopImageUrl(e.target.value)}
                placeholder="URL gambar banner"
              />
              <button type="button" className="rdx-btn rdx-btn-raised rdx-btn-sm" onClick={() => setPickerOpen(true)}>
                Galeri
              </button>
            </div>
            <input
              className="rdx-input"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="Tautan tujuan (https://...)"
            />
          </>
        )}
        <div className="rdx-os-grid-2">
          <label className="rdx-field">
            <span className="rdx-label">Mulai</span>
            <input type="date" className="rdx-input" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </label>
          <label className="rdx-field">
            <span className="rdx-label">Berakhir</span>
            <input type="date" className="rdx-input" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </label>
        </div>
        <div>
          <span className="rdx-label" style={{ display: "block", marginBottom: 6 }}>
            Target Rubrik (kosongkan untuk semua)
          </span>
          <div className="rdx-choice-grid">
            {categories.map((c) => {
              const sel = targetCategories.includes(c.name);
              return (
                <button
                  key={c.id}
                  type="button"
                  className="rdx-choice-chip"
                  data-selected={sel ? "true" : undefined}
                  onClick={() =>
                    setTargetCategories((prev) =>
                      sel ? prev.filter((x) => x !== c.name) : [...prev, c.name],
                    )
                  }
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>
      </StudioSheet>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(asset) => {
          setDesktopImageUrl(asset.url);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
