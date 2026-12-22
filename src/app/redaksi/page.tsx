import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import {
  ARTICLE_PUBLIC_INCLUDE,
  STUDIO_ARTICLE_LIST_SELECT,
  promoteDueScheduledArticles,
} from "@/lib/public-data";
import {
  serializeAccount,
  serializeArticle,
  serializeCategory,
  serializeExpertColumnist,
} from "@/lib/serializers";
import { getSiteSettingsServer } from "@/lib/site-config";
import { loadRedaksiWorkspaceFast } from "@/lib/studio-fast-queries";
import { NewsroomStudio } from "@/components/studio/NewsroomStudio";
import { resolveStudioRoute } from "@/components/studio/studioNavigation";
import type { ContactOption } from "@/lib/news-types";

export const metadata: Metadata = {
  title: "Ruang Redaksi",
  description: "Workspace editorial multi-akun BRH Indonesia.",
};

export const dynamic = "force-dynamic";

export default async function RedaksiPage(props: PageProps<"/redaksi">) {
  const sp = await props.searchParams;

  const session = await getCurrentSession();
  if (!session) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (typeof v === "string" && v.trim()) qs.set(k, v.trim());
    }
    const nextTarget = qs.toString() ? `/redaksi?${qs.toString()}` : "/redaksi";
    redirect(`/redaksi/masuk?next=${encodeURIComponent(nextTarget)}`);
  }

  if (!hasDatabaseConfig()) {
    redirect("/redaksi/masuk");
  }

  const perms = getPermissions(session.account);
  const resolved = resolveStudioRoute(sp, session.account);
  const directBodyArticleId = resolved.route.edit ?? resolved.route.story ?? null;

  // Run scheduled promotion check (throttled 5 min), cached site settings, and
  // single-RTT libSQL workspace batch in parallel instead of 33+ serialized Prisma queries.
  const [, siteSettings, fastWorkspace] = await Promise.all([
    promoteDueScheduledArticles(false).catch(() => {}),
    getSiteSettingsServer(),
    loadRedaksiWorkspaceFast({
      directBodyArticleId,
      sessionAccount: session.account,
      perms,
    }).catch(() => null),
  ]);

  if (fastWorkspace) {
    return (
      <NewsroomStudio
        initialUser={session.account}
        initialArticles={fastWorkspace.articles}
        initialUsers={fastWorkspace.users}
        initialContacts={fastWorkspace.contacts}
        initialCategories={fastWorkspace.categories}
        initialExperts={fastWorkspace.experts}
        initialShowArticleTakeaways={siteSettings.features.showArticleTakeaways === true}
        initialRoute={resolved.route}
        initialWasLegacyAlias={resolved.wasLegacyAlias}
        initialFallbackNotice={resolved.fallbackNotice}
        initialDirectArticleId={fastWorkspace.directArticleId}
        initialDirectNotes={fastWorkspace.directNotes}
        initialDirectRevisions={fastWorkspace.directRevisions}
      />
    );
  }

  // Fallback to Prisma if libSQL direct batch is unavailable
  const prisma = getPrisma();
  const now = new Date();
  const [articleRows, directArticleRow, userRows, categoryRows, expertRows] = await Promise.all([
    prisma.article.findMany({
      select: STUDIO_ARTICLE_LIST_SELECT,
      orderBy: { updatedAt: "desc" },
      take: 250,
    }),
    directBodyArticleId
      ? prisma.article.findUnique({
          where: { id: directBodyArticleId },
          include: {
            ...ARTICLE_PUBLIC_INCLUDE,
            lockedBy: { select: { name: true } },
          },
        })
      : Promise.resolve(null),
    prisma.editorAccount.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        expertClearances: { select: { expertId: true } },
        _count: {
          select: {
            authoredArticles: true,
            sessions: { where: { expiresAt: { gt: now } } },
          },
        },
      },
    }),
    prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        leadEditor: { select: { name: true } },
        _count: { select: { articles: true } },
      },
    }),
    prisma.expertColumnist.findMany({
      orderBy: [{ active: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
      include: {
        clearances: {
          include: {
            editor: {
              select: { id: true, name: true, username: true, role: true, avatarUrl: true },
            },
          },
        },
        _count: {
          select: { articles: { where: { deletedAt: null } } },
        },
      },
    }),
  ]);

  const directSerialized = directArticleRow ? serializeArticle(directArticleRow) : null;
  const articles = articleRows.map((row) =>
    directSerialized && row.id === directSerialized.id ? directSerialized : serializeArticle(row),
  );
  if (directSerialized && !articles.some((a) => a.id === directSerialized.id)) {
    articles.unshift(directSerialized);
  }
  const categories = categoryRows.map(serializeCategory);
  const experts = expertRows.map((row) => {
    const serialized = serializeExpertColumnist(row);
    if (!perms.canManageExperts) {
      const selfCleared = serialized.clearedEditorIds.includes(session.account.id);
      return {
        ...serialized,
        clearedEditorIds: selfCleared ? [session.account.id] : [],
        clearedEditors: undefined,
      };
    }
    return serialized;
  });
  const users = userRows.map((row) => {
    const serialized = serializeAccount(row);
    if (!perms.canManageAccounts && row.id !== session.account.id) {
      return {
        ...serialized,
        activeSessionCount: undefined,
        mustChangePassword: false,
      };
    }
    return serialized;
  });

  const contacts: ContactOption[] = userRows
    .filter((u) => u.active && Boolean(u.phone?.trim()))
    .map((u) => ({
      id: u.id,
      name: u.name,
      phone: u.phone!.trim(),
      jobTitle: u.jobTitle,
    }));

  return (
    <NewsroomStudio
      initialUser={session.account}
      initialArticles={articles}
      initialUsers={users}
      initialContacts={contacts}
      initialCategories={categories}
      initialExperts={experts}
      initialShowArticleTakeaways={siteSettings.features.showArticleTakeaways === true}
      initialRoute={resolved.route}
      initialWasLegacyAlias={resolved.wasLegacyAlias}
      initialFallbackNotice={resolved.fallbackNotice}
    />
  );
}
