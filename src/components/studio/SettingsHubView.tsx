"use client";

import type {
  Article,
  CategoryItem,
  EditorAccount,
  ExpertColumnistItem,
  FeatureFlagsSettings,
} from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import {
  IconGlobe,
  IconHistory,
  IconKey,
  IconMenu,
  IconRefresh,
  IconSettings,
  IconSliders,
  IconSparkles,
  IconTag,
  IconUser,
  IconUsers,
} from "@/components/Icons";
import { AgentTokensView } from "./AgentTokensView";
import { AuditLogView } from "./AuditLogView";
import { DistributionView } from "./DistributionView";
import { MyAccountView } from "./MyAccountView";
import { PagesMenusView } from "./PagesMenusView";
import { RubricsTopicsView } from "./RubricsTopicsView";
import { SiteSettingsView } from "./SiteSettingsView";
import { SegmentedControl, type SegmentedOption } from "./StudioPrimitives";
import { TeamAccountsView } from "./TeamAccountsView";
import {
  getAllowedAdvancedPanels,
  getAllowedPreferencesViews,
  type AdvancedPanelId,
  type PreferencesSubView,
} from "./studioNavigation";

interface SettingsHubViewProps {
  currentUser: EditorAccount;
  users: EditorAccount[];
  articles: Article[];
  categories: CategoryItem[];
  experts: ExpertColumnistItem[];
  activeView: PreferencesSubView;
  activePanel?: AdvancedPanelId;
  onChangeView: (view: PreferencesSubView, panel?: AdvancedPanelId) => void;
  onUsersChange: (next: EditorAccount[]) => void;
  onCategoriesChange: (next: CategoryItem[]) => void;
  onRefreshCurrentUser: () => Promise<void>;
  onRefreshExperts: () => Promise<void>;
  onAccountUpdated: (updated: EditorAccount) => void;
  onLogout: () => Promise<void>;
  onOpenPortalPages: () => void;
  onFeaturesSaved?: (next: FeatureFlagsSettings) => void;
}

const ADVANCED_LABELS: Record<
  AdvancedPanelId,
  { label: string; icon: React.ReactNode }
> = {
  menus: { label: "Menu Situs", icon: <IconMenu size={14} /> },
  locations: { label: "Daftar Kota", icon: <IconTag size={14} /> },
  seo: { label: "Indeks Google & 301", icon: <IconGlobe size={14} /> },
  features: { label: "Sakelar Fitur", icon: <IconSliders size={14} /> },
  integrations: { label: "Integrasi & API", icon: <IconKey size={14} /> },
  tokens: { label: "Asisten AI & CLI", icon: <IconSparkles size={14} /> },
  feeds: { label: "Umpan & API Publik", icon: <IconGlobe size={14} /> },
  system: { label: "Cadangan & Sistem", icon: <IconRefresh size={14} /> },
  audit: { label: "Jejak Audit", icon: <IconHistory size={14} /> },
};

export function SettingsHubView({
  currentUser,
  users,
  articles,
  categories,
  experts,
  activeView,
  activePanel,
  onChangeView,
  onUsersChange,
  onCategoriesChange,
  onRefreshCurrentUser,
  onRefreshExperts,
  onAccountUpdated,
  onLogout,
  onOpenPortalPages,
  onFeaturesSaved,
}: SettingsHubViewProps) {
  const perms = getPermissions(currentUser);
  const allowedViews = getAllowedPreferencesViews(perms);
  const allowedPanels = getAllowedAdvancedPanels(perms);

  const effectiveView = allowedViews.includes(activeView)
    ? activeView
    : allowedViews[0] ?? "account";
  const effectivePanel =
    activePanel && allowedPanels.includes(activePanel)
      ? activePanel
      : allowedPanels[0];

  const options: Array<SegmentedOption<PreferencesSubView>> = [
    { id: "account", label: "Akun", icon: <IconUser size={13} /> },
    { id: "team", label: "Tim", icon: <IconUsers size={13} /> },
  ];
  if (allowedViews.includes("site")) {
    options.push({ id: "site", label: "Situs", icon: <IconSettings size={13} /> });
  }
  if (allowedViews.includes("advanced")) {
    options.push({ id: "advanced", label: "Lanjutan", icon: <IconSliders size={13} /> });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
        <SegmentedControl
          ariaLabel="Bagian pengaturan"
          value={effectiveView}
          onChange={(next) =>
            onChangeView(next, next === "advanced" ? effectivePanel : undefined)
          }
          options={options}
        />
      </div>

      {effectiveView === "account" && (
        <MyAccountView
          account={currentUser}
          onAccountUpdated={onAccountUpdated}
          onLogout={onLogout}
        />
      )}

      {effectiveView === "team" && (
        <TeamAccountsView
          currentUser={currentUser}
          users={users}
          categories={categories}
          experts={experts}
          onUsersChange={onUsersChange}
          onRefreshCurrentUser={onRefreshCurrentUser}
          onRefreshExperts={onRefreshExperts}
        />
      )}

      {effectiveView === "site" && perms.canManageSettings && (
        <SiteSettingsView mode="site" />
      )}

      {effectiveView === "advanced" && effectivePanel && (
        <div className="rdx-os-pane rdx-scroll">
          <div className="rdx-settings-grid">
            <nav className="rdx-settings-rail" aria-label="Pengaturan lanjutan">
              {allowedPanels.map((panelId) => {
                const meta = ADVANCED_LABELS[panelId];
                return (
                  <button
                    key={panelId}
                    type="button"
                    className="rdx-settings-nav-btn"
                    data-active={effectivePanel === panelId ? "true" : undefined}
                    onClick={() => onChangeView("advanced", panelId)}
                  >
                    {meta.icon}
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </nav>

            <div style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
              {effectivePanel === "menus" && perms.canManagePages && (
                <PagesMenusView
                  categories={categories}
                  lockedTab="menus"
                  onOpenPages={onOpenPortalPages}
                />
              )}
              {effectivePanel === "locations" && perms.canManageRubrics && (
                <RubricsTopicsView
                  categories={categories}
                  onCategoriesChange={onCategoriesChange}
                  articles={articles}
                  users={users}
                  onlyLocations
                />
              )}
              {effectivePanel === "seo" && perms.canManageSettings && (
                <SiteSettingsView lockedSubTab="seo" />
              )}
              {effectivePanel === "features" && perms.canManageSettings && (
                <SiteSettingsView lockedSubTab="features" onFeaturesSaved={onFeaturesSaved} />
              )}
              {effectivePanel === "integrations" && perms.canManageSettings && (
                <SiteSettingsView lockedSubTab="integrations" />
              )}
              {effectivePanel === "tokens" && perms.canManageAccounts && (
                <AgentTokensView currentUser={currentUser} users={users} />
              )}
              {effectivePanel === "feeds" &&
                (perms.canDistribute || perms.canManageSettings) && (
                  <DistributionView articles={articles} onlyFeeds />
                )}
              {effectivePanel === "system" && perms.canManageSettings && (
                <SiteSettingsView lockedSubTab="system" />
              )}
              {effectivePanel === "audit" && perms.canViewAuditLog && <AuditLogView />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
