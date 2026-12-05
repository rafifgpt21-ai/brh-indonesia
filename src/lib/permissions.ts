import type { Article, EditorAccount } from "./news-types";

export interface EditorPermissions {
  canManageAccounts: boolean;
  canEditAnyArticle: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canSetPlacement: boolean;
  canDeleteArticle: boolean;
  canAssignAuthor: boolean;
}

export function getPermissions(account: EditorAccount | undefined): EditorPermissions {
  if (!account || !account.active) {
    return {
      canManageAccounts: false,
      canEditAnyArticle: false,
      canPublish: false,
      canArchive: false,
      canSetPlacement: false,
      canDeleteArticle: false,
      canAssignAuthor: false,
    };
  }

  switch (account.role) {
    case "CHIEF_EDITOR":
      return {
        canManageAccounts: true,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canSetPlacement: true,
        canDeleteArticle: true,
        canAssignAuthor: true,
      };
    case "MANAGING_EDITOR":
      return {
        canManageAccounts: false,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canSetPlacement: true,
        canDeleteArticle: false,
        canAssignAuthor: true,
      };
    case "REPORTER":
      return {
        canManageAccounts: false,
        canEditAnyArticle: false,
        canPublish: false,
        canArchive: false,
        canSetPlacement: false,
        canDeleteArticle: false,
        canAssignAuthor: false,
      };
  }
}

export function canEditArticle(account: EditorAccount | undefined, article: Article): boolean {
  if (!account || !account.active) return false;
  if (account.role === "CHIEF_EDITOR" || account.role === "MANAGING_EDITOR") {
    return true;
  }
  return article.authorId === account.id && article.status !== "PUBLISHED" && article.status !== "ARCHIVED";
}

export function canDeleteSpecificArticle(account: EditorAccount | undefined, article: Article): boolean {
  if (!account || !account.active) return false;
  if (account.role === "CHIEF_EDITOR") return true;
  if (account.role === "REPORTER") {
    return article.authorId === account.id && article.status === "DRAFT";
  }
  return false;
}
