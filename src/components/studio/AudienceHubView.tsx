"use client";

import type { Article, EditorAccount } from "@/lib/news-types";
import { getPermissions } from "@/lib/permissions";
import {
  IconBarChart,
  IconInbox,
  IconMessageCircle,
  IconSend,
} from "@/components/Icons";
import { AnalyticsView } from "./AnalyticsView";
import { CommunityInboxView } from "./CommunityInboxView";
import { DistributionView } from "./DistributionView";
import { SegmentedControl, type SegmentedOption } from "./StudioPrimitives";
import { getAllowedReadersViews, type ReadersSubView } from "./studioNavigation";

interface AudienceHubViewProps {
  currentUser: EditorAccount;
  articles: Article[];
  activeView: ReadersSubView;
  onChangeView: (view: ReadersSubView) => void;
  onPreviewArticle: (articleId: string) => void;
  onPreviewArticleBySlug: (slug: string) => void;
  onOpenAgenda: () => void;
}

export function AudienceHubView({
  currentUser,
  articles,
  activeView,
  onChangeView,
  onPreviewArticle,
  onPreviewArticleBySlug,
  onOpenAgenda,
}: AudienceHubViewProps) {
  const perms = getPermissions(currentUser);
  const allowed = getAllowedReadersViews(perms);
  const effectiveView = allowed.includes(activeView) ? activeView : allowed[0] ?? "stats";

  const options: Array<SegmentedOption<ReadersSubView>> = [];
  if (allowed.includes("inbox")) {
    options.push({ id: "inbox", label: "Aduan", icon: <IconInbox size={13} /> });
  }
  if (allowed.includes("comments")) {
    options.push({ id: "comments", label: "Komentar", icon: <IconMessageCircle size={13} /> });
  }
  if (allowed.includes("polls")) {
    options.push({ id: "polls", label: "Jajak Pendapat" });
  }
  if (allowed.includes("distribution")) {
    options.push({ id: "distribution", label: "Kirim", icon: <IconSend size={13} /> });
  }
  if (allowed.includes("stats")) {
    options.push({ id: "stats", label: "Statistik", icon: <IconBarChart size={13} /> });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {options.length > 1 && (
        <div className="rdx-filter-bar" style={{ paddingBlock: 10 }}>
          <SegmentedControl
            ariaLabel="Ruang pembaca"
            value={effectiveView}
            onChange={onChangeView}
            options={options}
          />
        </div>
      )}

      {(effectiveView === "inbox" || effectiveView === "comments" || effectiveView === "polls") &&
        perms.canModerateCommunity && (
          <CommunityInboxView
            key={effectiveView}
            lockedTab={effectiveView}
            onOpenAgenda={onOpenAgenda}
            onPreviewArticleBySlug={onPreviewArticleBySlug}
          />
        )}

      {effectiveView === "distribution" && perms.canDistribute && (
        <DistributionView articles={articles} hideFeedsTab />
      )}

      {effectiveView === "stats" && perms.canViewAnalytics && (
        <AnalyticsView canPublish={perms.canPublish} onPreviewArticle={onPreviewArticle} />
      )}
    </div>
  );
}
