"use client";

import type { Article, CategoryItem, EditorAccount, ExpertColumnistItem } from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import {
  IconGlobe,
  IconLayers,
  IconLayout,
  IconMegaphone,
  IconUser,
} from "@/components/Icons";
import { AdsMonetizationView } from "./AdsMonetizationView";
import { ExpertsManagerView } from "./ExpertsManagerView";
import { HomepageBuilderView } from "./HomepageBuilderView";
import { PagesMenusView } from "./PagesMenusView";
import { RubricsTopicsView } from "./RubricsTopicsView";
import { SegmentedControl, type SegmentedOption } from "./StudioPrimitives";
import { getAllowedPortalViews, type PortalSubView } from "./studioNavigation";

interface PortalHubViewProps {
  currentUser: EditorAccount;
  articles: Article[];
  users: EditorAccount[];
  categories: CategoryItem[];
  experts: ExpertColumnistItem[];
  activeView: PortalSubView;
  initialEditPageSlug?: string;
  onChangeView: (view: PortalSubView) => void;
  onClearEditPageSlug?: () => void;
  onCategoriesChange: (next: CategoryItem[]) => void;
  onExpertsChange: (next: ExpertColumnistItem[]) => void;
  onRefreshUsers: () => Promise<void>;
  onWriteForExpert: (expertId: string) => void;
  onPreviewArticle: (articleId: string) => void;
}

export function PortalHubView({
  currentUser,
  articles,
  users,
  categories,
  experts,
  activeView,
  initialEditPageSlug,
  onChangeView,
  onClearEditPageSlug,
  onCategoriesChange,
  onExpertsChange,
  onRefreshUsers,
  onWriteForExpert,
  onPreviewArticle,
}: PortalHubViewProps) {
  const perms = getPermissions(currentUser);
  const allowed = getAllowedPortalViews(perms);
  const effectiveView = allowed.includes(activeView) ? activeView : allowed[0] ?? "home";

  const options: Array<SegmentedOption<PortalSubView>> = [];
  if (allowed.includes("home")) {
    options.push({ id: "home", label: "Beranda", icon: <IconLayout size={13} /> });
  }
  if (allowed.includes("rubrics")) {
    options.push({ id: "rubrics", label: "Rubrik", icon: <IconLayers size={13} /> });
  }
  if (allowed.includes("experts")) {
    options.push({
      id: "experts",
      label: "Pakar",
      icon: <IconUser size={13} />,
      count: experts.filter((e) => e.active).length || undefined,
    });
  }
  if (allowed.includes("pages")) {
    options.push({ id: "pages", label: "Halaman", icon: <IconGlobe size={13} /> });
  }
  if (allowed.includes("ads")) {
    options.push({ id: "ads", label: "Iklan", icon: <IconMegaphone size={13} /> });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {options.length > 1 && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <SegmentedControl
            ariaLabel="Kelola portal"
            value={effectiveView}
            onChange={onChangeView}
            options={options}
          />
        </div>
      )}

      {effectiveView === "home" && perms.canManageHomepage && (
        <HomepageBuilderView
          articles={articles}
          categories={categories}
          onPreviewArticle={onPreviewArticle}
        />
      )}

      {effectiveView === "rubrics" && perms.canManageRubrics && (
        <RubricsTopicsView
          categories={categories}
          onCategoriesChange={onCategoriesChange}
          articles={articles}
          users={users}
          hideLocationsTab
        />
      )}

      {effectiveView === "experts" && perms.canManageExperts && (
        <ExpertsManagerView
          currentUser={currentUser}
          experts={experts}
          users={users}
          onExpertsChange={onExpertsChange}
          onRefreshUsers={onRefreshUsers}
          onWriteForExpert={onWriteForExpert}
        />
      )}

      {effectiveView === "pages" && perms.canManagePages && (
        <PagesMenusView
          categories={categories}
          lockedTab="pages"
          initialEditSlug={initialEditPageSlug}
          onConsumedInitialEditSlug={onClearEditPageSlug}
        />
      )}

      {effectiveView === "ads" && perms.canManageAds && (
        <AdsMonetizationView categories={categories} />
      )}
    </div>
  );
}
