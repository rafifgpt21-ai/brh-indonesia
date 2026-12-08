import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { EXPERT_PUBLIC_SELECT, promoteDueScheduledArticles } from "@/lib/public-data";
import {
  serializeAccount,
  serializeArticle,
  serializeCategory,
  serializeExpertColumnist,
} from "@/lib/serializers";
import { NewsroomStudio } from "@/components/studio/NewsroomStudio";
import { resolveStudioRoute } from "@/components/studio/studioNavigation";
import type { ContactOption } from "@/lib/news-types";

export const metadata: Metadata = {
  title: "Ruang Redaksi",
  description: "Workspace editorial multi-akun BRH Indonesia.",
};

export const dynamic = "force-dynamic";

const AUTHOR_SELECT = {
  id: true,
  name: true,
  username: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
  ukwLevel: true,
} as const;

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

  // Promote any due scheduled articles before rendering the studio
  await promoteDueScheduledArticles(true).catch(() => {});

  const prisma = getPrisma();
  const now = new Date();
  const perms = getPermissions(session.account);

  const [articleRows, userRows, categoryRows, expertRows] = await Promise.all([
    prisma.article.findMany({
      include: {
        author: { select: AUTHOR_SELECT },
        expert: { select: EXPERT_PUBLIC_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
        categoryRef: { select: { slug: true, name: true } },
        lockedBy: { select: { name: true } },
        corrections: {
          orderBy: { createdAt: "desc" },
          include: {
            createdBy: { select: { name: true } },
            linkedArticle: { select: { slug: true, title: true } },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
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

  const articles = articleRows.map(serializeArticle);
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

  const resolved = resolveStudioRoute(sp, session.account);

  return (
    <NewsroomStudio
      initialUser={session.account}
      initialArticles={articles}
      initialUsers={users}
      initialContacts={contacts}
      initialCategories={categories}
      initialExperts={experts}
      initialRoute={resolved.route}
      initialWasLegacyAlias={resolved.wasLegacyAlias}
      initialFallbackNotice={resolved.fallbackNotice}
    />
  );
}
