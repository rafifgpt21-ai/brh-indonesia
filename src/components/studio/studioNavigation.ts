import type { EditorAccount, EditorPermissions } from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";

export type StudioTab = "today" | "stories" | "portal" | "media" | "readers" | "preferences";

export type StoriesStatusFilter =
  | "all"
  | "review"
  | "scheduled"
  | "published"
  | "archived"
  | "trash";

export type PortalSubView = "home" | "rubrics" | "experts" | "pages" | "ads";
export type ReadersSubView = "inbox" | "comments" | "polls" | "distribution" | "stats";
export type PreferencesSubView = "account" | "team" | "site" | "advanced";
export type AdvancedPanelId =
  | "menus"
  | "locations"
  | "seo"
  | "features"
  | "integrations"
  | "tokens"
  | "feeds"
  | "system"
  | "audit";

export interface StudioRoute {
  tab: StudioTab;
  view?: string;
  status?: StoriesStatusFilter;
  scope?: "all" | "mine";
  panel?: AdvancedPanelId;
  page?: string;
  story?: string;
  edit?: string;
}

export interface ResolvedStudioRoute {
  route: StudioRoute;
  wasLegacyAlias: boolean;
  fallbackNotice?: string;
}

export function getAllowedPortalViews(perms: EditorPermissions): PortalSubView[] {
  const views: PortalSubView[] = [];
  if (perms.canManageHomepage) views.push("home");
  if (perms.canManageRubrics) views.push("rubrics");
  if (perms.canManageExperts) views.push("experts");
  if (perms.canManagePages) views.push("pages");
  if (perms.canManageAds) views.push("ads");
  return views;
}

export function getAllowedReadersViews(perms: EditorPermissions): ReadersSubView[] {
  const views: ReadersSubView[] = [];
  if (perms.canModerateCommunity) views.push("inbox", "comments", "polls");
  if (perms.canDistribute) views.push("distribution");
  if (perms.canViewAnalytics) views.push("stats");
  return views;
}

export function getAllowedAdvancedPanels(perms: EditorPermissions): AdvancedPanelId[] {
  const panels: AdvancedPanelId[] = [];
  if (perms.canManagePages) panels.push("menus");
  if (perms.canManageRubrics) panels.push("locations");
  if (perms.canManageSettings) panels.push("seo", "features", "integrations");
  if (perms.canManageAccounts) panels.push("tokens");
  if (perms.canDistribute || perms.canManageSettings) panels.push("feeds");
  if (perms.canManageSettings) panels.push("system");
  if (perms.canViewAuditLog) panels.push("audit");
  return panels;
}

export function getAllowedPreferencesViews(perms: EditorPermissions): PreferencesSubView[] {
  const views: PreferencesSubView[] = ["account", "team"];
  if (perms.canManageSettings) views.push("site");
  if (getAllowedAdvancedPanels(perms).length > 0) views.push("advanced");
  return views;
}

const LEGACY_TAB_MAP: Record<string, Partial<StudioRoute>> = {
  dashboard: { tab: "today" },
  calendar: { tab: "today", view: "agenda" },
  all: { tab: "stories", status: "all", scope: "all" },
  review: { tab: "stories", status: "review", scope: "all" },
  scheduled: { tab: "stories", status: "scheduled", scope: "all" },
  published: { tab: "stories", status: "published", scope: "all" },
  mine: { tab: "stories", status: "all", scope: "mine" },
  archived: { tab: "stories", status: "archived", scope: "all" },
  trash: { tab: "stories", status: "trash", scope: "all" },
  live: { tab: "stories", view: "live" },
  kolom: { tab: "stories", view: "experts" },
  homepage: { tab: "portal", view: "home" },
  rubrics: { tab: "portal", view: "rubrics" },
  experts: { tab: "portal", view: "experts" },
  pakar: { tab: "portal", view: "experts" },
  ads: { tab: "portal", view: "ads" },
  media: { tab: "media" },
  community: { tab: "readers", view: "inbox" },
  distribution: { tab: "readers", view: "distribution" },
  analytics: { tab: "readers", view: "stats" },
  account: { tab: "preferences", view: "account" },
  team: { tab: "preferences", view: "team" },
  settings: { tab: "preferences", view: "site" },
  pages: { tab: "preferences", view: "advanced", panel: "menus" },
  audit: { tab: "preferences", view: "advanced", panel: "audit" },
  tokens: { tab: "preferences", view: "advanced", panel: "tokens" },
  cli: { tab: "preferences", view: "advanced", panel: "tokens" },
};

const VALID_TABS = new Set<StudioTab>([
  "today",
  "stories",
  "portal",
  "media",
  "readers",
  "preferences",
]);

const VALID_STATUSES = new Set<StoriesStatusFilter>([
  "all",
  "review",
  "scheduled",
  "published",
  "archived",
  "trash",
]);

const VALID_PANELS = new Set<AdvancedPanelId>([
  "menus",
  "locations",
  "seo",
  "features",
  "integrations",
  "tokens",
  "feeds",
  "system",
  "audit",
]);

export function resolveStudioRoute(
  params: Record<string, string | string[] | undefined>,
  account: EditorAccount,
): ResolvedStudioRoute {
  const perms = getPermissions(account);
  const readStr = (key: string): string | undefined => {
    const v = params[key];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };

  const rawTab = readStr("tab");
  const rawView = readStr("view");
  const rawStatus = readStr("status");
  const rawScope = readStr("scope");
  const rawPanel = readStr("panel");
  const page = readStr("page");
  const story = readStr("story");
  const edit = readStr("edit");

  let wasLegacyAlias = false;
  let route: StudioRoute = {
    tab: account.mustChangePassword ? "preferences" : "today",
    view: account.mustChangePassword ? "account" : undefined,
    story,
    edit,
  };

  if (rawTab) {
    if (VALID_TABS.has(rawTab as StudioTab)) {
      route = {
        tab: rawTab as StudioTab,
        view: rawView,
        status:
          rawStatus && VALID_STATUSES.has(rawStatus as StoriesStatusFilter)
            ? (rawStatus as StoriesStatusFilter)
            : undefined,
        scope: rawScope === "mine" ? "mine" : undefined,
        panel:
          rawPanel && VALID_PANELS.has(rawPanel as AdvancedPanelId)
            ? (rawPanel as AdvancedPanelId)
            : undefined,
        page,
        story,
        edit,
      };
    } else if (rawTab in LEGACY_TAB_MAP) {
      wasLegacyAlias = true;
      const mapped = LEGACY_TAB_MAP[rawTab];
      route = {
        tab: mapped.tab ?? "today",
        view: mapped.view ?? rawView,
        status: mapped.status,
        scope: mapped.scope,
        panel: mapped.panel,
        story,
        edit,
      };
    }
  }

  let fallbackNotice: string | undefined;

  // Enforce permission boundaries cleanly & redirect to nearest permitted space
  if (route.tab === "portal") {
    const allowed = getAllowedPortalViews(perms);
    if (allowed.length === 0) {
      route = { tab: "today", story, edit };
      fallbackNotice = "Ruang Portal hanya tersedia untuk peran yang mengelola tampilan atau iklan.";
    } else if (!route.view || !allowed.includes(route.view as PortalSubView)) {
      route.view = allowed[0];
    }
  } else if (route.tab === "media") {
    if (!perms.canUploadMedia) {
      route = { tab: "stories", story, edit };
      fallbackNotice = "Galeri Media memerlukan izin unggah media.";
    }
  } else if (route.tab === "readers") {
    const allowed = getAllowedReadersViews(perms);
    if (allowed.length === 0) {
      route = { tab: "today", story, edit };
      fallbackNotice = "Ruang Pembaca memerlukan izin moderasi, distribusi, atau statistik.";
    } else if (!route.view || !allowed.includes(route.view as ReadersSubView)) {
      route.view = allowed[0];
    }
  } else if (route.tab === "preferences") {
    const allowedViews = getAllowedPreferencesViews(perms);
    const desired = (route.view as PreferencesSubView | undefined) ?? "account";
    if (!allowedViews.includes(desired)) {
      route.view = allowedViews[0] ?? "account";
      route.panel = undefined;
      fallbackNotice = "Bagian pengaturan tersebut hanya untuk peran dengan izin khusus.";
    } else {
      route.view = desired;
      if (desired === "advanced") {
        const allowedPanels = getAllowedAdvancedPanels(perms);
        if (!route.panel || !allowedPanels.includes(route.panel)) {
          route.panel = allowedPanels[0];
        }
      }
    }
  } else if (route.tab === "stories") {
    if (route.view !== "live" && route.view !== "experts") {
      route.view = undefined;
      if (!route.status) route.status = "all";
    }
  } else if (route.tab === "today") {
    if (route.view !== "agenda") route.view = undefined;
  }

  return { route, wasLegacyAlias, fallbackNotice };
}

export function routeToQueryString(route: StudioRoute): string {
  const qs = new URLSearchParams();
  qs.set("tab", route.tab);
  if (route.view) qs.set("view", route.view);
  if (route.tab === "stories" && route.view !== "live" && route.view !== "experts") {
    if (route.status && route.status !== "all") qs.set("status", route.status);
    if (route.scope === "mine") qs.set("scope", "mine");
  }
  if (route.tab === "preferences" && route.view === "advanced" && route.panel) {
    qs.set("panel", route.panel);
  }
  if (route.tab === "portal" && route.view === "pages" && route.page) {
    qs.set("page", route.page);
  }
  if (route.story) qs.set("story", route.story);
  if (route.edit) qs.set("edit", route.edit);
  return `?${qs.toString()}`;
}

export interface NavSlot {
  id: string;
  label: string;
  icon: "today" | "stories" | "portal" | "media" | "readers" | "agenda" | "live" | "ads" | "inbox" | "comments" | "preferences";
  target: StudioRoute;
  isActive: (route: StudioRoute) => boolean;
  badgeCount?: number;
}

export function getDesktopNavItems(
  account: EditorAccount,
  counts: { review: number; live: number },
): NavSlot[] {
  const perms = getPermissions(account);
  const items: NavSlot[] = [
    {
      id: "today",
      label: "Hari Ini",
      icon: "today",
      target: { tab: "today" },
      isActive: (r) => r.tab === "today",
    },
    {
      id: "stories",
      label: "Naskah",
      icon: "stories",
      target: { tab: "stories", status: "all" },
      isActive: (r) => r.tab === "stories",
      badgeCount: counts.review > 0 ? counts.review : undefined,
    },
  ];

  const portalViews = getAllowedPortalViews(perms);
  if (portalViews.length > 0) {
    items.push({
      id: "portal",
      label: "Portal",
      icon: "portal",
      target: { tab: "portal", view: portalViews[0] },
      isActive: (r) => r.tab === "portal",
    });
  }

  if (perms.canUploadMedia) {
    items.push({
      id: "media",
      label: "Media",
      icon: "media",
      target: { tab: "media" },
      isActive: (r) => r.tab === "media",
    });
  }

  const readerViews = getAllowedReadersViews(perms);
  if (readerViews.length > 0) {
    items.push({
      id: "readers",
      label: "Pembaca",
      icon: "readers",
      target: { tab: "readers", view: readerViews[0] },
      isActive: (r) => r.tab === "readers",
    });
  }

  return items;
}

/**
 * Role-tailored 5-slot mobile bottom navigation — ZERO cramped 14-tile "Lainnya" drawer!
 * Adapts cleanly to custom permission overrides as well.
 */
export function getMobileBottomNavItems(
  account: EditorAccount,
  counts: { review: number; live: number },
): NavSlot[] {
  const perms = getPermissions(account);
  const portalViews = getAllowedPortalViews(perms);
  const readerViews = getAllowedReadersViews(perms);

  const todaySlot: NavSlot = {
    id: "m-today",
    label: "Hari Ini",
    icon: "today",
    target: { tab: "today" },
    isActive: (r) => r.tab === "today" && r.view !== "agenda",
  };

  const storiesSlot: NavSlot = {
    id: "m-stories",
    label: "Naskah",
    icon: "stories",
    target: { tab: "stories", status: "all" },
    isActive: (r) => r.tab === "stories" && r.view !== "live",
    badgeCount: counts.review > 0 ? counts.review : undefined,
  };

  const agendaSlot: NavSlot = {
    id: "m-agenda",
    label: "Agenda",
    icon: "agenda",
    target: { tab: "today", view: "agenda" },
    isActive: (r) => r.tab === "today" && r.view === "agenda",
  };

  const mediaSlot: NavSlot = {
    id: "m-media",
    label: "Media",
    icon: "media",
    target: { tab: "media" },
    isActive: (r) => r.tab === "media",
  };

  const liveSlot: NavSlot = {
    id: "m-live",
    label: "Liputan",
    icon: "live",
    target: { tab: "stories", view: "live" },
    isActive: (r) => r.tab === "stories" && r.view === "live",
    badgeCount: counts.live > 0 ? counts.live : undefined,
  };

  const portalSlot: NavSlot = {
    id: "m-portal",
    label: portalViews.length === 1 && portalViews[0] === "ads" ? "Iklan" : "Portal",
    icon: portalViews.length === 1 && portalViews[0] === "ads" ? "ads" : "portal",
    target: { tab: "portal", view: portalViews[0] ?? "home" },
    isActive: (r) => r.tab === "portal",
  };

  const readersSlot: NavSlot = {
    id: "m-readers",
    label: "Pembaca",
    icon: "readers",
    target: {
      tab: "readers",
      view:
        account.role === "COMMUNITY_MOD" && readerViews.includes("stats")
          ? "stats"
          : readerViews[0] ?? "stats",
    },
    isActive: (r) =>
      r.tab === "readers" &&
      !(account.role === "COMMUNITY_MOD" && (r.view === "inbox" || r.view === "comments")),
  };

  // Community Moderator: Hari Ini · Naskah · Aduan · Komentar · (Portal / Media / Statistik)
  if (account.role === "COMMUNITY_MOD" && perms.canModerateCommunity) {
    const slots: NavSlot[] = [
      todaySlot,
      storiesSlot,
      {
        id: "m-inbox",
        label: "Aduan",
        icon: "inbox",
        target: { tab: "readers", view: "inbox" },
        isActive: (r) => r.tab === "readers" && r.view === "inbox",
      },
      {
        id: "m-comments",
        label: "Komentar",
        icon: "comments",
        target: { tab: "readers", view: "comments" },
        isActive: (r) => r.tab === "readers" && r.view === "comments",
      },
    ];
    if (portalViews.length > 0) {
      slots.push(portalSlot);
    } else if (perms.canUploadMedia) {
      slots.push(mediaSlot);
    } else if (readerViews.includes("stats")) {
      slots.push({
        id: "m-stats",
        label: "Statistik",
        icon: "readers",
        target: { tab: "readers", view: "stats" },
        isActive: (r) => r.tab === "readers" && r.view === "stats",
      });
    } else if (readerViews.includes("polls")) {
      slots.push({
        id: "m-polls",
        label: "Polling",
        icon: "readers",
        target: { tab: "readers", view: "polls" },
        isActive: (r) => r.tab === "readers" && r.view === "polls",
      });
    }
    return slots.slice(0, 5);
  }

  // Full leadership / Super Admin / Ad Manager (has Portal + Readers + Media)
  if (portalViews.length > 0 && readerViews.length > 0 && perms.canUploadMedia) {
    return [todaySlot, storiesSlot, portalSlot, mediaSlot, readersSlot];
  }

  // Desk Editor (Readers + Media, no Portal): Hari Ini · Naskah · Agenda · Media · Pembaca
  if (readerViews.length > 0 && perms.canUploadMedia && portalViews.length === 0) {
    return [todaySlot, storiesSlot, agendaSlot, mediaSlot, readersSlot];
  }

  // Reporter / Contributor: Hari Ini · Naskah · Agenda · Media · Liputan
  const dynamic: NavSlot[] = [todaySlot, storiesSlot, agendaSlot];
  if (perms.canUploadMedia) dynamic.push(mediaSlot);
  if (portalViews.length > 0 && dynamic.length < 5) dynamic.push(portalSlot);
  if (readerViews.length > 0 && dynamic.length < 5) dynamic.push(readersSlot);
  if (dynamic.length < 5) dynamic.push(liveSlot);
  return dynamic.slice(0, 5);
}
