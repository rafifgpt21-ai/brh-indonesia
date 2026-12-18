"use client";

import { useEffect, useState } from "react";
import type { AuditLogItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";
import { TactileSelect } from "@/components/TactileSelect";
import { StudioListSkeleton } from "./StudioSkeletons";
import { fetchStudioCached, getStudioCache } from "./studioDataCache";

export function AuditLogView() {
  const [filter, setFilter] = useState("ALL");
  const [logs, setLogs] = useState<AuditLogItem[]>(
    () => getStudioCache<AuditLogItem[]>("audit:ALL")?.data ?? [],
  );
  const [loading, setLoading] = useState<boolean>(() => !getStudioCache("audit:ALL"));

  useEffect(() => {
    let active = true;
    const cacheKey = `audit:${filter}`;
    const cached = getStudioCache<AuditLogItem[]>(cacheKey);
    const id = window.setTimeout(() => {
      if (cached) {
        setLogs(cached.data);
        setLoading(false);
        if (cached.fresh) return;
      } else {
        setLoading(true);
      }
      void fetchStudioCached<AuditLogItem[]>(cacheKey, async () => {
        const r = await fetch(`/api/audit?entityType=${encodeURIComponent(filter)}`);
        const d = (await r.json()) as { ok?: boolean; logs?: AuditLogItem[] };
        return d.ok && Array.isArray(d.logs) ? d.logs : [];
      })
        .then((list) => {
          if (active) setLogs(list);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(id);
    };
  }, [filter]);

  return (
    <div className="rdx-os-pane rdx-scroll">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <strong style={{ fontSize: 14 }}>Jejak Aktivitas Permanen Ruang Redaksi</strong>
        <TactileSelect
          value={filter}
          onChange={(val) => setFilter(val)}
          ariaLabel="Filter jenis aktivitas"
          searchPlaceholder="Cari jenis aktivitas..."
          align="end"
          style={{ width: 200 }}
          options={[
            { value: "ALL", label: "Semua Aktivitas" },
            { value: "Article", label: "Berita & Naskah" },
            { value: "Category", label: "Rubrik" },
            { value: "HomepageLayout", label: "Tata Letak Beranda" },
            { value: "SiteSetting", label: "Pengaturan Situs" },
            { value: "EditorAccount", label: "Akun & Keamanan" },
            { value: "ApiToken", label: "Kunci AI & CLI" },
            { value: "AdCampaign", label: "Iklan & Sponsor" },
          ]}
        />
      </div>

      {loading && logs.length === 0 ? (
        <StudioListSkeleton rows={6} />
      ) : (
        <div className="rdx-os-card">
          {logs.length === 0 ? (
            <div className="rdx-os-card-body" style={{ color: "var(--st-text-muted)" }}>
              Belum ada catatan aktivitas yang tersimpan.
            </div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="rdx-os-row">
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 600 }}>{log.summary}</span>
                    {log.detail?.via === "cli" && (
                      <span className="rdx-pill" data-tone="selection">
                        CLI{typeof log.detail.agentName === "string" && log.detail.agentName ? ` · ${log.detail.agentName}` : ""}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--st-text-muted)" }}>
                    {log.actorName} · {log.action} · {formatShortDateWib(log.createdAt)}
                    {log.ipAddress ? ` · IP ${log.ipAddress}` : ""}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
