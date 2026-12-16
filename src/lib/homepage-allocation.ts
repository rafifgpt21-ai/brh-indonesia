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
  dockWireInIndexRail: boolean;
  broadsheetWire: Article[];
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

  // 3. Resolve Hero and primary Indeks Berita zones before final rail allocations.
  const firstHeroZonePre = activeSections
    .map((s) => zoneById.get(s.id))
    .find((z): z is AllocatedHomepageZone => Boolean(z && z.sec.type === "BROADSHEET_HERO"));
  const leadId = firstHeroZonePre?.lead?.id;
  const heroIds = new Set<string>();
  if (firstHeroZonePre?.lead) heroIds.add(firstHeroZonePre.lead.id);
  for (const f of firstHeroZonePre?.features ?? []) heroIds.add(f.id);

  const firstIndexZonePre = activeSections
    .map((s) => zoneById.get(s.id))
    .find((z): z is AllocatedHomepageZone =>
      Boolean(z && z.sec.type === "INDEX_FEED" && z.items && z.items.length > 0),
    );
  const firstIndexItemIds = new Set((firstIndexZonePre?.items ?? []).map((a) => a.id));

  // If EXPERT_COLUMN was deferred (small or expert-heavy catalog), allocate it now
  // preferring items not already shown beside it in Hero, with fallback so it never collapses.
  if (!reserveExpertBeforeIndex) {
    for (const sec of activeSections) {
      if (sec.type !== "EXPERT_COLUMN") continue;
      const baseLimit = Math.max(1, sec.limit || 5);

      zoneById.set(
        sec.id,
        allocateExpertSection(sec, {
          excludeIds: heroIds,
          maxItems: Math.min(baseLimit, 5),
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

  // Kolom Pakar renders prominently in broadsheet-rail directly below Terpopuler.
  let activeVerticalExpert: { title: string; items: Article[] } | null = null;
  if (dedicatedExpertZone && dedicatedExpertZone.items) {
    activeVerticalExpert = {
      title: dedicatedExpertZone.sec.title || "Kolom Pakar",
      items: dedicatedExpertZone.items,
    };
  } else if (!hasExpertSectionInLayout && expertColumns.length > 0) {
    const fallbackLimit = 5;
    const preferred = expertColumns.filter((a) => !heroIds.has(a.id));
    const items = (preferred.length >= fallbackLimit ? preferred : [...preferred, ...expertColumns])
      .filter((a, idx, arr) => arr.findIndex((x) => x.id === a.id) === idx)
      .slice(0, fallbackLimit);
    if (items.length > 0) {
      activeVerticalExpert = { title: "Kolom Pakar", items };
    }
  }

  const railExpertColumns = activeVerticalExpert?.items ?? [];
  const railExpertTitle = activeVerticalExpert?.title || "Kolom Pakar";
  const railExpertIds = new Set(railExpertColumns.map((a) => a.id));

  // Terpopuler (top of broadsheet-rail): prefer stories not already in Hero or Kolom Pakar
  // directly below it, then top up to 5 from highest-view stories (avoiding Lead).
  const byPopularity = [...publishedArticles].sort((a, b) => b.views - a.views);
  const popularArticles: Article[] = [];
  const seenPopular = new Set<string>();
  const pushPopular = (list: Article[]) => {
    for (const a of list) {
      if (popularArticles.length >= 5) break;
      if (!seenPopular.has(a.id)) {
        popularArticles.push(a);
        seenPopular.add(a.id);
      }
    }
  };

  pushPopular(byPopularity.filter((a) => !heroIds.has(a.id) && !railExpertIds.has(a.id)));
  pushPopular(byPopularity.filter((a) => a.id !== leadId && !railExpertIds.has(a.id)));
  pushPopular(byPopularity.filter((a) => a.id !== leadId));
  pushPopular(byPopularity);

  // Terkini (latest chronological wire): docked in the lower right rail beside Indeks Berita
  // (or falls back to broadsheet-rail if Indeks Berita is absent), preserving newest-first order.
  const wireTarget = 5;
  const wirePickedIds = new Set<string>();
  const pickWire = (predicate: (a: Article) => boolean) => {
    for (const a of publishedArticles) {
      if (wirePickedIds.size >= wireTarget) break;
      if (!wirePickedIds.has(a.id) && predicate(a)) {
        wirePickedIds.add(a.id);
      }
    }
  };

  if (firstIndexZoneId) {
    pickWire((a) => !firstIndexItemIds.has(a.id) && !heroIds.has(a.id) && !railExpertIds.has(a.id));
    pickWire((a) => !firstIndexItemIds.has(a.id) && !heroIds.has(a.id));
    pickWire((a) => !firstIndexItemIds.has(a.id));
    pickWire(() => true);
  } else {
    pickWire((a) => !heroIds.has(a.id) && !railExpertIds.has(a.id) && !seenPopular.has(a.id));
    pickWire((a) => !heroIds.has(a.id) && !railExpertIds.has(a.id));
    pickWire((a) => !heroIds.has(a.id));
    pickWire(() => true);
  }

  const latestWire = publishedArticles.filter((a) => wirePickedIds.has(a.id));
  const dockWireInIndexRail = Boolean(latestWire.length > 0 && firstIndexZoneId);
  const broadsheetWire = dockWireInIndexRail ? [] : latestWire;

  return {
    renderedZones,
    activeVerticalExpert,
    firstIndexZoneId,
    dockWireInIndexRail,
    broadsheetWire,
    railExpertColumns,
    railExpertTitle,
    leadId,
    latestWire,
    popularArticles,
  };
}
