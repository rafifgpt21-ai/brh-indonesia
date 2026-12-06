import { PortalView } from "@/components/PortalView";
import { getCurrentSession } from "@/lib/auth";
import {
  buildBriefingFromArticles,
  getPublishedArticlesServer,
} from "@/lib/public-data";

export const dynamic = "force-dynamic";

export default async function HomePage(props: PageProps<"/">) {
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const kategori = typeof sp.kategori === "string" ? sp.kategori : "Semua";

  const [articles, session] = await Promise.all([
    getPublishedArticlesServer(),
    getCurrentSession(),
  ]);

  const briefing = buildBriefingFromArticles(articles);

  return (
    <PortalView
      articles={articles}
      briefing={briefing}
      isAuthenticated={Boolean(session)}
      initialQuery={q}
      initialCategory={kategori}
    />
  );
}
