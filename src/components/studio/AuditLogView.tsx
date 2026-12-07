"use client";

import { useEffect, useState } from "react";
import type { AuditLogItem } from "@/lib/news-types";
import { formatShortDateWib } from "@/lib/format";

export function AuditLogView() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    void fetch(`/api/audit?entityType=${encodeURIComponent(filter)}`)
      .then((r) => r.json())
      .then((d: { ok?: boolean; logs?: AuditLogItem[] }) => {
        if (d.ok && Array.isArray(d.logs)) setLogs(d.logs);
      })
      .catch(() => {});
  }, [filter]);

  return (
    <div className="rdx-os-pane rdx-scroll">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <strong style={{ fontSize: 14 }}>Jejak Aktivitas Permanen Ruang Redaksi</strong>
        <select className="rdx-select" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="ALL">Semua Aktivitas</option>
          <option value="Article">Berita &amp; Naskah</option>
          <option value="Category">Rubrik</option>
          <option value="HomepageLayout">Tata Letak Beranda</option>
          <option value="SiteSetting">Pengaturan Situs</option>
          <option value="EditorAccount">Akun &amp; Keamanan</option>
          <option value="AdCampaign">Iklan &amp; Sponsor</option>
        </select>
      </div>

      <div className="rdx-os-card">
        {logs.length === 0 ? (
          <div className="rdx-os-card-body" style={{ color: "var(--st-text-muted)" }}>
            Belum ada catatan aktivitas yang tersimpan.
          </div>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="rdx-os-row">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{log.summary}</div>
                <div style={{ fontSize: 12, color: "var(--st-text-muted)" }}>
                  {log.actorName} · {log.action} · {formatShortDateWib(log.createdAt)}
                  {log.ipAddress ? ` · IP ${log.ipAddress}` : ""}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
