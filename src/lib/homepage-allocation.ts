import type { Article, HomepageSection } from "./news-types";

export interface AllocatedHomepageZone {
  sec: HomepageSection;
  lead?: Article;
  features?: Article[];
  deepDive?: Article;
  opinion?: Article;
  items?: Article[];
}

export interface HomepageAllocationResult {
  renderedZones: AllocatedHomepageZone[];
  activeVerticalExpert: { title: string; items: Article[] } | null;
  firstIndexZoneId: string | null;
  dockExpertInIndexRail: boolean;
  railExpertColumns: Article[];
  railExpertTitle: string;
  leadId: string | undefined;
  latestWire: Article[];
  popularArticles: Article[];
}

function isPinExpired(sec: HomepageSection, nowMs: number): boolean {
  if (!sec.pinExpiresAt) return false;
  const ts = new Date(sec.pinExpiresAt).getTime();
  return !Number.isNaN(ts) && ts <= nowMs;
}

function resolvePinnedArticles(
  sec: HomepageSection,
  articleById: Map<string, Article>,
  nowMs: number,
): Article[] {
  if (isPinExpired(sec, nowMs)) return [];
  return sec.pinnedArticleIds
    .map((id) => articleById.get(id))
    .filter((a): a is Article => Boolean(a));
}

function matchesSectionFilter(sec: HomepageSection, article: Article): boolean {
  if (sec.categorySlug && article.categorySlug !== sec.categorySlug) return false;
  if (sec.format && article.format !== sec.format) return false;
  return true;
}

/**
 * Computes balanced, deduplicated homepage zone allocations that scale cleanly
 * from large mixed-rubric catalogs down to small or opinion/expert-heavy editions
 * (preventing empty trio slots, starving wire lists, or lopsided columns).
 */
export function allocateHomepageContent(params: {
  publishedArticles: Article[];
  expertColumns: Article[];
  sections: HomepageSection[];
  nowMs?: number;
}): HomepageAllocationResult {
  const { publishedArticles, expertColumns, sections } = params;
  const nowMs = params.nowMs ?? Date.now();

  const articleById = new Map(publishedArticles.map((a) => [a.id, a]));
  const expertById = new Map(expertColumns.map((a) => [a.id, a]));
  const activeSections = sections.filter((s) => s.enabled);

  const usedIds = new Set<string>();
  const zoneById = new Map<string, AllocatedHomepageZone>();

  // 1. Allocate BROADSHEET_HERO first so lead + trio always get top priority.
  for (const sec of activeSections) {
    if (sec.type !== "BROADSHEET_HERO") continue;

    const pinned = resolvePinnedArticles(sec, articleById, nowMs);
    const pool = publishedArticles.filter((a) => {
      if (sec.deduplicate && usedIds.has(a.id)) return false;
      return matchesSectionFilter(sec, a);
    });

    const lead =
      pinned[0] ??
      pool.find((a) => a.isLead) ??
      pool.find((a) => !a.expertId) ??
      pool[0];
    if (lead) usedIds.add(lead.id);

    const featureTarget = Math.max(0, Math.min(3, (sec.limit || 4) - 1));
    const features: Article[] = [];
    const pushFeature = (art: Article) => {
      if (features.length >= featureTarget || usedIds.has(art.id)) return;
      features.push(art);
      usedIds.add(art.id);
    };

    // Pinned secondary slots first
    for (const p of pinned.slice(1)) {
      pushFeature(p);
    }
    // Tier 1: regular non-opinion, non-expert news (keeps standard broadsheet mix when available)
    if (sec.sourceMode !== "MANUAL") {
      for (const a of pool) {
        if (features.length >= featureTarget) break;
        if (a.format !== "OPINION" && !a.expertId) pushFeature(a);
      }
      // Tier 2: non-expert opinion articles
      for (const a of pool) {
        if (features.length >= featureTarget) break;
        if (!a.expertId) pushFeature(a);
      }
      // Tier 3: any remaining published articles (including expert columns) so the trio never collapses empty
      for (const a of pool) {
        if (features.length >= featureTarget) break;
        pushFeature(a);
      }
    }

    zoneById.set(sec.id, { sec, lead, features });
  }

  // Decide whether EXPERT_COLUMN should reserve IDs ahead of Spotlight & Indeks Berita.
  // When plenty of non-expert stories remain (>= 4), reserving expert columns keeps
  // Indeks Berita (left) and Kolom Pakar (right) 100% distinct. When the catalog is small
  // or mostly expert columns, deferring expert allocation prevents starving Spotlight & Indeks.
  const remainingNonExpertCount = publishedArticles.filter(
    (a) => !usedIds.has(a.id) && !a.expertId,
  ).length;
  const remainingTotalCount = publishedArticles.filter((a) => !usedIds.has(a.id)).length;
  const reserveExpertBeforeIndex = remainingNonExpertCount >= 4 || remainingTotalCount >= 10;

  const allocateExpertSection = (
    sec: HomepageSection,
    opts: { excludeIds: Set<string>; maxItems: number; markUsed: boolean },
  ): AllocatedHomepageZone => {
    const limit = Math.max(1, opts.maxItems);
    const pinnedIds = isPinExpired(sec, nowMs) ? [] : sec.pinnedArticleIds;
    const items: Article[] = [];

    for (const id of pinnedIds) {
      if (items.length >= limit) break;
      const found = expertById.get(id) ?? articleById.get(id);
      if (found && found.expertId && !items.some((x) => x.id === found.id)) {
        items.push(found);
      }
    }

    if (sec.sourceMode !== "MANUAL") {
      // Pass 1: expert articles not already shown in excluded set
      for (const a of expertColumns) {
        if (items.length >= limit) break;
        if (!opts.excludeIds.has(a.id) && !items.some((x) => x.id === a.id)) {
          items.push(a);
        }
      }
      // Pass 2: fallback to remaining expert articles if pass 1 came up short
      for (const a of expertColumns) {
        if (items.length >= limit) break;
        if (!items.some((x) => x.id === a.id)) {
          items.push(a);
        }
      }
    }

    if (opts.markUsed && sec.deduplicate) {
      for (const it of items) usedIds.add(it.id);
    }

    return { sec, items };
  };

  // 2. Allocate remaining sections in configured order.
  for (const sec of activeSections) {
    if (sec.type === "BROADSHEET_HERO") continue;

    if (sec.type === "EXPERT_COLUMN") {
      if (reserveExpertBeforeIndex) {
        zoneById.set(
          sec.id,
          allocateExpertSection(sec, {
            excludeIds: sec.deduplicate ? usedIds : new Set<string>(),
            maxItems: sec.limit || 5,
            markUsed: true,
          }),
        );
      }
      continue;
    }

    const pinned = resolvePinnedArticles(sec, articleById, nowMs);
    const pool = publishedArticles.filter((a) => {
      if (sec.deduplicate && usedIds.has(a.id)) return false;
      return matchesSectionFilter(sec, a);
    });

    if (sec.type === "SPOTLIGHT_DEEP_OPINION") {
      const deepDive =
        pinned.find((a) => a.format === "DEEP_DIVE") ??
        pool.find((a) => a.format === "DEEP_DIVE");
      if (deepDive) usedIds.add(deepDive.id);

      const opinion =
        pinned.find(
          (a) => !usedIds.has(a.id) && (a.format === "OPINION" || a.category === "Opini"),
        ) ??
        pool.find(
          (a) => !usedIds.has(a.id) && (a.format === "OPINION" || a.category === "Opini"),
        );
      if (opinion) usedIds.add(opinion.id);

      zoneById.set(sec.id, { sec, deepDive, opinion });
      continue;
    }

    const items: Article[] = [];
    for (const p of pinned) {
      if (!usedIds.has(p.id) || !sec.deduplicate) {
        items.push(p);
        if (sec.deduplicate) usedIds.add(p.id);
      }
    }
    if (sec.sourceMode !== "MANUAL") {
      for (const a of pool) {
        if (items.length >= sec.limit) break;
        if (!items.some((x) => x.id === a.id)) {
          items.push(a);
          if (sec.deduplicate) usedIds.add(a.id);
        }
      }
    }
    zoneById.set(sec.id, { sec, items });
  }

  // 3. If EXPERT_COLUMN was deferred (small or expert-heavy catalog), allocate it now
  //    avoiding side-by-side duplicates with the primary Indeks Berita feed and matching its visual height.
  const firstIndexZonePre = activeSections
    .map((s) => zoneById.get(s.id))
    .find((z): z is AllocatedHomepageZone =>
      Boolean(z && z.sec.type === "INDEX_FEED" && z.items && z.items.length > 0),
    );
  const firstIndexItemIds = new Set((firstIndexZonePre?.items ?? []).map((a) => a.id));

  if (!reserveExpertBeforeIndex) {
    for (const sec of activeSections) {
      if (sec.type !== "EXPERT_COLUMN") continue;
      const baseLimit = Math.max(1, sec.limit || 5);
      const balancedLimit =
        firstIndexZonePre?.items && firstIndexZonePre.items.length > 0
          ? Math.min(baseLimit, Math.max(2, firstIndexZonePre.items.length))
          : Math.min(baseLimit, 4);

      zoneById.set(
        sec.id,
        allocateExpertSection(sec, {
          excludeIds: firstIndexItemIds.size > 0 ? firstIndexItemIds : usedIds,
          maxItems: balancedLimit,
          markUsed: false,
        }),
      );
    }
  }

  const renderedZones = activeSections
    .map((s) => zoneById.get(s.id))
    .filter((z): z is AllocatedHomepageZone => Boolean(z));

  const hasExpertSectionInLayout = sections.some((s) => s.type === "EXPERT_COLUMN");
  const dedicatedExpertZone =
    renderedZones.find(
      (z) => z.sec.type === "EXPERT_COLUMN" && z.items && z.items.length > 0,
    ) ?? null;

  const firstIndexZoneId = firstIndexZonePre?.sec.id ?? null;

  // Kolom Pakar always renders vertically on the right side:
  // docked beside Indeks Berita when present, otherwise inside broadsheet-rail.
  let activeVerticalExpert: { title: string; items: Article[] } | null = null;
  if (dedicatedExpertZone && dedicatedExpertZone.items) {
    activeVerticalExpert = {
      title: dedicatedExpertZone.sec.title || "Kolom Pakar",
      items: dedicatedExpertZone.items,
    };
  } else if (!hasExpertSectionInLayout && expertColumns.length > 0) {
    const fallbackLimit =
      firstIndexZonePre?.items && !reserveExpertBeforeIndex
        ? Math.min(5, Math.max(2, firstIndexZonePre.items.length))
        : 5;
    const preferred = expertColumns.filter((a) => !firstIndexItemIds.has(a.id));
    const items = (preferred.length >= fallbackLimit ? preferred : [...preferred, ...expertColumns])
      .filter((a, idx, arr) => arr.findIndex((x) => x.id === a.id) === idx)
      .slice(0, fallbackLimit);
    if (items.length > 0) {
      activeVerticalExpert = { title: "Kolom Pakar", items };
    }
  }

  const firstHeroZone = renderedZones.find((z) => z.sec.type === "BROADSHEET_HERO");
  const leadId = firstHeroZone?.lead?.id;
  const heroIds = new Set<string>();
  if (firstHeroZone?.lead) heroIds.add(firstHeroZone.lead.id);
  for (const f of firstHeroZone?.features ?? []) heroIds.add(f.id);

  const dockExpertInIndexRail = Boolean(activeVerticalExpert && firstIndexZoneId);

  // Only fall back to broadsheet-rail when Indeks Berita is absent AND there are expert items
  // not already filling the hero, so broadsheet-rail never becomes taller than the hero with duplicates.
  const railExpertColumns =
    !dockExpertInIndexRail && activeVerticalExpert
      ? activeVerticalExpert.items.filter((a) => !heroIds.has(a.id))
      : [];
  const railExpertTitle = activeVerticalExpert?.title || "Kolom Pakar";
  const railExpertIds = new Set(railExpertColumns.map((a) => a.id));
  const allShownExpertIds = new Set(
    (dockExpertInIndexRail ? activeVerticalExpert?.items ?? [] : railExpertColumns).map(
      (a) => a.id,
    ),
  );

  // Terkini (latest wire): avoid Hero + same-rail Expert Columns; also avoid docked Expert Columns
  // when enough other articles exist to fill all 5 slots.
  const wireTarget = 5;
  const wireStrict = publishedArticles.filter(
    (a) => !heroIds.has(a.id) && !railExpertIds.has(a.id) && !allShownExpertIds.has(a.id),
  );
  const latestWire =
    wireStrict.length >= wireTarget
      ? wireStrict.slice(0, wireTarget)
      : publishedArticles
          .filter((a) => !heroIds.has(a.id) && !railExpertIds.has(a.id))
          .slice(0, wireTarget);
  const wireIds = new Set(latestWire.map((a) => a.id));

  // Terpopuler: prefer non-duplicated articles, then top up to 5 from highest-view stories (excluding Lead).
  const byPopularity = [...publishedArticles].sort((a, b) => b.views - a.views);
  const popularStrict = byPopularity.filter(
    (a) =>
      !heroIds.has(a.id) &&
      !wireIds.has(a.id) &&
      !railExpertIds.has(a.id) &&
      !allShownExpertIds.has(a.id),
  );

  const popularArticles: Article[] = [];
  const seenPopular = new Set<string>();
  for (const a of popularStrict) {
    if (popularArticles.length >= 5) break;
    popularArticles.push(a);
    seenPopular.add(a.id);
  }
  for (const a of byPopularity) {
    if (popularArticles.length >= 5) break;
    if (a.id !== leadId && !seenPopular.has(a.id)) {
      popularArticles.push(a);
      seenPopular.add(a.id);
    }
  }

  return {
    renderedZones,
    activeVerticalExpert,
    firstIndexZoneId,
    dockExpertInIndexRail,
    railExpertColumns,
    railExpertTitle,
    leadId,
    latestWire,
    popularArticles,
  };
}
