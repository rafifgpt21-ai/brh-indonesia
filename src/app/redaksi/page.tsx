import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { getPermissions } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { serializeAccount, serializeArticle } from "@/lib/serializers";
import { NewsroomStudio } from "@/components/studio/NewsroomStudio";
import type { ContactOption } from "@/lib/news-types";

export const metadata: Metadata = {
  title: "Ruang Redaksi",
  description: "Workspace editorial multi-akun BRH Indonesia.",
};

export const dynamic = "force-dynamic";

const AUTHOR_SELECT = {
  id: true,
  name: true,
  desk: true,
  jobTitle: true,
  avatarUrl: true,
  bio: true,
} as const;

export default async function RedaksiPage(props: PageProps<"/redaksi">) {
  const sp = await props.searchParams;
  const edit = typeof sp.edit === "string" ? sp.edit : undefined;
  const tab = typeof sp.tab === "string" ? sp.tab : undefined;

  const session = await getCurrentSession();
  if (!session) {
    const nextTarget = edit ? `/redaksi?edit=${encodeURIComponent(edit)}` : "/redaksi";
    redirect(`/redaksi/masuk?next=${encodeURIComponent(nextTarget)}`);
  }

  if (!hasDatabaseConfig()) {
    redirect("/redaksi/masuk");
  }

  const prisma = getPrisma();
  const now = new Date();
  const perms = getPermissions(session.account);

  const [articleRows, userRows] = await Promise.all([
    prisma.article.findMany({
      include: {
        author: { select: AUTHOR_SELECT },
        reviewedBy: { select: AUTHOR_SELECT },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.editorAccount.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        _count: {
          select: {
            authoredArticles: true,
            sessions: { where: { expiresAt: { gt: now } } },
          },
        },
      },
    }),
  ]);

  const articles = articleRows.map(serializeArticle);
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

  const initialSection =
    tab === "team" || tab === "account" || tab === "review" || tab === "published" || tab === "mine" || tab === "archived"
      ? tab
      : undefined;

  return (
    <NewsroomStudio
      initialUser={session.account}
      initialArticles={articles}
      initialUsers={users}
      initialContacts={contacts}
      initialEditId={edit}
      initialSection={initialSection}
    />
  );
}
