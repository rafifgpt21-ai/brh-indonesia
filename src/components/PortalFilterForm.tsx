"use client";

import { useState } from "react";
import { FORMAT_LABELS, type CategoryItem } from "@/lib/news-types";
import { useInstantNavigation } from "./InstantNavigationProvider";
import { SmartLink } from "./SmartLink";
import { TactileDatePicker } from "./TactileDatePicker";
import { TactileSelect } from "./TactileSelect";

export function IndeksFilterForm({
  categories,
  initialCategorySlug,
  initialFormat,
  initialDateFrom,
  initialDateTo,
}: {
  categories: CategoryItem[];
  initialCategorySlug: string;
  initialFormat: string;
  initialDateFrom: string;
  initialDateTo: string;
}) {
  const { navigateInstant } = useInstantNavigation();
  const [categorySlug, setCategorySlug] = useState(initialCategorySlug);
  const [format, setFormat] = useState(initialFormat);
  const [dateFrom, setDateFrom] = useState(initialDateFrom);
  const [dateTo, setDateTo] = useState(initialDateTo);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (categorySlug) params.set("rubrik", categorySlug);
    if (format) params.set("format", format);
    if (dateFrom) params.set("dari", dateFrom);
    if (dateTo) params.set("sampai", dateTo);
    const qs = params.toString();
    navigateInstant(qs ? `/indeks?${qs}` : "/indeks");
  };

  const hasFilters = Boolean(
    initialCategorySlug || initialFormat || initialDateFrom || initialDateTo,
  );

  return (
    <form
      onSubmit={handleSubmit}
      className="portal-filter-bar"
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        gap: 10,
      }}
    >
      <TactileSelect
        name="rubrik"
        value={categorySlug}
        onChange={setCategorySlug}
        ariaLabel="Pilih rubrik"
        searchPlaceholder="Cari rubrik..."
        options={[
          { value: "", label: "Semua Rubrik" },
          ...categories.map((c) => ({ value: c.slug, label: c.name })),
        ]}
      />

      <TactileSelect
        name="format"
        value={format}
        onChange={setFormat}
        ariaLabel="Pilih jenis"
        searchPlaceholder="Cari jenis berita..."
        options={[
          { value: "", label: "Semua Jenis" },
          ...Object.entries(FORMAT_LABELS).map(([k, label]) => ({
            value: k,
            label,
          })),
        ]}
      />

      <TactileDatePicker
        name="dari"
        value={dateFrom}
        onChange={setDateFrom}
        placeholder="Dari tanggal"
        ariaLabel="Dari tanggal"
      />
      <TactileDatePicker
        name="sampai"
        value={dateTo}
        onChange={setDateTo}
        placeholder="Sampai tanggal"
        ariaLabel="Sampai tanggal"
      />

      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="btn-primary" style={{ flex: 1 }}>
          Terapkan
        </button>
        {hasFilters && (
          <SmartLink href="/indeks" className="btn-ghost">
            Reset
          </SmartLink>
        )}
      </div>
    </form>
  );
}

export function SearchFilterForm({
  categories,
  initialQuery,
  initialCategorySlug,
}: {
  categories: CategoryItem[];
  initialQuery: string;
  initialCategorySlug: string;
}) {
  const { navigateInstant } = useInstantNavigation();
  const [query, setQuery] = useState(initialQuery);
  const [categorySlug, setCategorySlug] = useState(initialCategorySlug);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    const trimmed = query.trim();
    if (trimmed) params.set("q", trimmed);
    if (categorySlug) params.set("rubrik", categorySlug);
    const qs = params.toString();
    navigateInstant(qs ? `/cari?${qs}` : "/cari");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="portal-filter-bar"
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      <input
        type="search"
        name="q"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="well-input"
        style={{ flex: "1 1 260px" }}
        placeholder="Ketik judul, topik, tokoh, kota, atau penulis..."
        aria-label="Kata kunci pencarian"
      />
      <TactileSelect
        name="rubrik"
        value={categorySlug}
        onChange={setCategorySlug}
        ariaLabel="Pilih rubrik"
        searchPlaceholder="Cari rubrik..."
        style={{ width: "auto", minWidth: 180 }}
        options={[
          { value: "", label: "Semua Rubrik" },
          ...categories.map((c) => ({ value: c.slug, label: c.name })),
        ]}
      />
      <button type="submit" className="btn-primary">
        Cari
      </button>
    </form>
  );
}
