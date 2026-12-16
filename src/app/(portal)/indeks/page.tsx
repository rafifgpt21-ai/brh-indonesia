import type { Metadata } from "next";
import { ArticleFeedGrid, PaginationNav } from "@/components/ArticleListCard";
import { IndeksFilterForm } from "@/components/PortalFilterForm";
import { buildPortalPageMetadata } from "@/lib/og-metadata";
import { getPaginatedArticlesServer } from "@/lib/public-data";
import { getCategoriesServer, getSiteSettingsServer } from "@/lib/site-config";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettingsServer();
  return buildPortalPageMetadata({
    settings,
    title: "Indeks Berita",
    description:
      "Arsip kronologis seluruh berita BRH Indonesia berdasarkan tanggal, rubrik, dan format.",
    pathname: "/indeks",
  });
}

export default async function IndeksPage(props: PageProps<"/indeks">) {
  const sp = await props.searchParams;
  const page = Number(sp.page ?? "1") || 1;
  const categorySlug = typeof sp.rubrik === "string" ? sp.rubrik : "";
  const format = typeof sp.format === "string" ? sp.format : "";
  const dateFrom = typeof sp.dari === "string" ? sp.dari : "";
  const dateTo = typeof sp.sampai === "string" ? sp.sampai : "";

  const [categories, pageData] = await Promise.all([
    getCategoriesServer(true),
    getPaginatedArticlesServer({
      page,
      pageSize: 14,
      categorySlug: categorySlug || undefined,
      format: format || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }),
  ]);

  const buildHref = (p: number) => {
    const params = new URLSearchParams();
    if (categorySlug) params.set("rubrik", categorySlug);
    if (format) params.set("format", format);
    if (dateFrom) params.set("dari", dateFrom);
    if (dateTo) params.set("sampai", dateTo);
    params.set("page", String(p));
    return `/indeks?${params.toString()}`;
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
        <span className="meta-line tabular">{pageData.total} berita</span>
      </div>

      <IndeksFilterForm
        key={`${categorySlug}|${format}|${dateFrom}|${dateTo}`}
        categories={categories}
        initialCategorySlug={categorySlug}
        initialFormat={format}
        initialDateFrom={dateFrom}
        initialDateTo={dateTo}
      />

      <ArticleFeedGrid articles={pageData.articles} layoutMode="BROADSHEET" />
      <PaginationNav page={pageData.page} totalPages={pageData.totalPages} buildHref={buildHref} />
    </div>
  );
}
