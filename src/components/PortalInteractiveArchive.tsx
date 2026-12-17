"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArticleFeedGrid, PaginationNav } from "./ArticleListCard";
import { IndeksFilterForm, SearchFilterForm } from "./PortalFilterForm";
import type { Article, CategoryItem } from "@/lib/news-types";

export interface ArchivePageData {
  articles: Article[];
  total: number;
  page: number;
  totalPages: number;
}

const FEED_CACHE_TTL_MS = 5 * 60_000;
const MAX_FEED_CACHE_ENTRIES = 60;
const feedCache = new Map<string, { at: number; data: ArchivePageData }>();
const inflightFeed = new Map<string, Promise<ArchivePageData>>();

async function fetchArchiveFeedCached(queryString: string): Promise<ArchivePageData> {
  const now = Date.now();
  const cached = feedCache.get(queryString);
  if (cached && now - cached.at < FEED_CACHE_TTL_MS) {
    return cached.data;
  }

  const pending = inflightFeed.get(queryString);
  if (pending) return pending;

  const req = fetch(`/api/public/feed?${queryString}`)
    .then(async (res) => {
      if (!res.ok) throw new Error("feed_error");
      const json = (await res.json()) as {
        page?: number;
        totalPages?: number;
        total?: number;
        articles?: Article[];
      };
      const data: ArchivePageData = {
        articles: Array.isArray(json.articles) ? json.articles : [],
        total: typeof json.total === "number" ? json.total : 0,
        page: typeof json.page === "number" ? json.page : 1,
        totalPages: typeof json.totalPages === "number" ? json.totalPages : 1,
      };
      if (feedCache.size >= MAX_FEED_CACHE_ENTRIES) {
        const oldest = feedCache.keys().next().value;
        if (oldest !== undefined) feedCache.delete(oldest);
      }
      feedCache.set(queryString, { at: Date.now(), data });
      return data;
    })
    .finally(() => {
      inflightFeed.delete(queryString);
    });

  inflightFeed.set(queryString, req);
  return req;
}

function FeedGridLoadingSkeleton({ list = false }: { list?: boolean }) {
  return (
    <div
      className={list ? "portal-list-stack" : "index-grid-2"}
      style={{ marginTop: 18 }}
      aria-busy="true"
      aria-label="Memuat hasil berita"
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
  );
}

export function IndeksArchiveClient({
  categories,
  initialData,
}: {
  categories: CategoryItem[];
  initialData: ArchivePageData;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const categorySlug = sp.get("rubrik") ?? "";
  const format = sp.get("format") ?? "";
  const dateFrom = sp.get("dari") ?? "";
  const dateTo = sp.get("sampai") ?? "";

  const isDefaultView = !categorySlug && !format && !dateFrom && !dateTo && page === 1;

  const qs = (() => {
    if (isDefaultView) return "";
    const params = new URLSearchParams();
    params.set("limit", "14");
    params.set("page", String(page));
    if (categorySlug) params.set("rubrik", categorySlug);
    if (format) params.set("format", format);
    if (dateFrom) params.set("dari", dateFrom);
    if (dateTo) params.set("sampai", dateTo);
    return params.toString();
  })();

  const [fetched, setFetched] = useState<{ qs: string; data: ArchivePageData } | null>(null);

  useEffect(() => {
    if (!qs) return;
    let active = true;
    void fetchArchiveFeedCached(qs)
      .then((data) => {
        if (active) setFetched({ qs, data });
      })
      .catch(() => {
        if (active) setFetched({ qs, data: { articles: [], total: 0, page, totalPages: 1 } });
      });
    return () => {
      active = false;
    };
  }, [qs, page]);

  const loading = Boolean(qs) && fetched?.qs !== qs;
  const pageData = isDefaultView
    ? initialData
    : fetched?.qs === qs
      ? fetched.data
      : initialData;

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (categorySlug) params.set("rubrik", categorySlug);
    if (format) params.set("format", format);
    if (dateFrom) params.set("dari", dateFrom);
    if (dateTo) params.set("sampai", dateTo);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/indeks?${s}` : "/indeks";
  };

  return (
    <div className="page-wrap portal-page-wrap">
      <div
        className="portal-page-header"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}
      >
        <h1 className="headline-lead" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
          Indeks Berita
        </h1>
        <span className="meta-line tabular">
          {loading ? "…" : `${pageData.total} berita`}
        </span>
      </div>

      <IndeksFilterForm
        key={`${categorySlug}|${format}|${dateFrom}|${dateTo}`}
        categories={categories}
        initialCategorySlug={categorySlug}
        initialFormat={format}
        initialDateFrom={dateFrom}
        initialDateTo={dateTo}
        onNavigate={(href) => router.push(href, { scroll: false })}
      />

      {loading ? (
        <FeedGridLoadingSkeleton />
      ) : (
        <>
          <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
          <PaginationNav
            page={pageData.page}
            totalPages={pageData.totalPages}
            buildHref={buildHref}
            noInstantSkeleton
          />
        </>
      )}
    </div>
  );
}

export function SearchArchiveClient({
  categories,
  initialData,
}: {
  categories: CategoryItem[];
  initialData: ArchivePageData;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const q = (sp.get("q") ?? "").trim();
  const categorySlug = sp.get("rubrik") ?? "";
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);

  const isDefaultView = !q && !categorySlug && page === 1;

  const qs = (() => {
    if (isDefaultView) return "";
    const params = new URLSearchParams();
    params.set("limit", "12");
    params.set("page", String(page));
    if (q) params.set("q", q);
    if (categorySlug) params.set("rubrik", categorySlug);
    return params.toString();
  })();

  const [fetched, setFetched] = useState<{ qs: string; data: ArchivePageData } | null>(null);

  useEffect(() => {
    if (!qs) return;
    let active = true;
    void fetchArchiveFeedCached(qs)
      .then((data) => {
        if (active) setFetched({ qs, data });
      })
      .catch(() => {
        if (active) setFetched({ qs, data: { articles: [], total: 0, page, totalPages: 1 } });
      });
    return () => {
      active = false;
    };
  }, [qs, page]);

  const loading = Boolean(qs) && fetched?.qs !== qs;
  const pageData = isDefaultView
    ? initialData
    : fetched?.qs === qs
      ? fetched.data
      : initialData;

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (categorySlug) params.set("rubrik", categorySlug);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/cari?${s}` : "/cari";
  };

  return (
    <div className="page-wrap portal-page-wrap">
      <div className="portal-page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <h1 className="headline-lead" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 34px)" }}>
          Pencarian Berita
        </h1>
        <span className="meta-line tabular">
          <strong>{loading ? "…" : pageData.total}</strong> hasil{q ? ` untuk "${q}"` : ""}
        </span>
      </div>

      <SearchFilterForm
        key={`${q}|${categorySlug}`}
        categories={categories}
        initialQuery={q}
        initialCategorySlug={categorySlug}
        onNavigate={(href) => router.push(href, { scroll: false })}
      />

      {loading ? (
        <FeedGridLoadingSkeleton list />
      ) : (
        <>
          <ArticleFeedGrid articles={pageData.articles} layoutMode="LIST" />
          <PaginationNav
            page={pageData.page}
            totalPages={pageData.totalPages}
            buildHref={buildHref}
            noInstantSkeleton
          />
        </>
      )}
    </div>
  );
}
