import {
  NEWS_CATEGORIES,
  type Article,
  type EditorAccount,
  type EditorPermissions,
  type EditorRole,
  type NewsCategory,
} from "./news-types";

export type { EditorPermissions };

export const ROLE_RANK: Record<EditorRole, number> = {
  SUPER_ADMIN: 5,
  CHIEF_EDITOR: 4,
  MANAGING_EDITOR: 3,
  REPORTER: 2,
  CONTRIBUTOR: 1,
};

export function getRoleDefaultPermissions(role: EditorRole): EditorPermissions {
  switch (role) {
    case "SUPER_ADMIN":
      return {
        canManageAccounts: true,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canSetPlacement: true,
        canDeleteArticle: true,
        canAssignAuthor: true,
        canUploadMedia: true,
      };
    case "CHIEF_EDITOR":
      return {
        canManageAccounts: true,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canSetPlacement: true,
        canDeleteArticle: true,
        canAssignAuthor: true,
        canUploadMedia: true,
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
        canUploadMedia: true,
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
        canUploadMedia: true,
      };
    case "CONTRIBUTOR":
      return {
        canManageAccounts: false,
        canEditAnyArticle: false,
        canPublish: false,
        canArchive: false,
        canSetPlacement: false,
        canDeleteArticle: false,
        canAssignAuthor: false,
        canUploadMedia: true,
      };
  }
}

export function getPermissions(
  account: Pick<EditorAccount, "role" | "active" | "customPermissions"> | undefined | null,
): EditorPermissions {
  if (!account || !account.active) {
    return {
      canManageAccounts: false,
      canEditAnyArticle: false,
      canPublish: false,
      canArchive: false,
      canSetPlacement: false,
      canDeleteArticle: false,
      canAssignAuthor: false,
      canUploadMedia: false,
    };
  }

  // SUPER_ADMIN always holds full unrestricted permissions
  if (account.role === "SUPER_ADMIN") {
    return getRoleDefaultPermissions("SUPER_ADMIN");
  }

  const defaults = getRoleDefaultPermissions(account.role);
  const overrides = account.customPermissions;
  if (!overrides) return defaults;

  return {
    canManageAccounts: overrides.canManageAccounts ?? defaults.canManageAccounts,
    canEditAnyArticle: overrides.canEditAnyArticle ?? defaults.canEditAnyArticle,
    canPublish: overrides.canPublish ?? defaults.canPublish,
    canArchive: overrides.canArchive ?? defaults.canArchive,
    canSetPlacement: overrides.canSetPlacement ?? defaults.canSetPlacement,
    canDeleteArticle: overrides.canDeleteArticle ?? defaults.canDeleteArticle,
    canAssignAuthor: overrides.canAssignAuthor ?? defaults.canAssignAuthor,
    canUploadMedia: overrides.canUploadMedia ?? defaults.canUploadMedia,
  };
}

export function getAllowedCategories(
  account: Pick<EditorAccount, "role" | "allowedCategories"> | undefined | null,
): NewsCategory[] {
  if (!account || account.role === "SUPER_ADMIN") {
    return [...NEWS_CATEGORIES];
  }
  if (!account.allowedCategories || account.allowedCategories.length === 0) {
    return [...NEWS_CATEGORIES];
  }
  const valid = account.allowedCategories.filter((cat): cat is NewsCategory =>
    NEWS_CATEGORIES.includes(cat),
  );
  return valid.length > 0 ? valid : [...NEWS_CATEGORIES];
}

export function canUseCategory(
  account: Pick<EditorAccount, "role" | "allowedCategories"> | undefined | null,
  category: NewsCategory,
): boolean {
  return getAllowedCategories(account).includes(category);
}

export function canEditArticle(
  account: Pick<EditorAccount, "id" | "role" | "active" | "customPermissions"> | undefined | null,
  article: Pick<Article, "authorId" | "status">,
): boolean {
  if (!account || !account.active) return false;
  const perms = getPermissions(account);
  if (perms.canEditAnyArticle) return true;
  return (
    article.authorId === account.id &&
    article.status !== "PUBLISHED" &&
    article.status !== "ARCHIVED"
  );
}

export function canDeleteSpecificArticle(
  account: Pick<EditorAccount, "id" | "role" | "active" | "customPermissions"> | undefined | null,
  article: Pick<Article, "authorId" | "status">,
): boolean {
  if (!account || !account.active) return false;
  const perms = getPermissions(account);
  if (perms.canDeleteArticle) return true;
  return article.authorId === account.id && article.status === "DRAFT";
}

export function canManageTargetAccount(
  actor: Pick<EditorAccount, "id" | "role" | "active" | "customPermissions"> | undefined | null,
  target: Pick<EditorAccount, "id" | "role">,
): boolean {
  if (!actor || !actor.active) return false;
  const perms = getPermissions(actor);
  if (!perms.canManageAccounts) return false;
  if (actor.role === "SUPER_ADMIN") return true;
  if (target.role === "SUPER_ADMIN") return false;
  return ROLE_RANK[actor.role] >= ROLE_RANK[target.role];
}

export function parseCustomPermissions(raw: string | null | undefined): Partial<EditorPermissions> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Partial<EditorPermissions> = {};
    const keys: Array<keyof EditorPermissions> = [
      "canManageAccounts",
      "canEditAnyArticle",
      "canPublish",
      "canArchive",
      "canSetPlacement",
      "canDeleteArticle",
      "canAssignAuthor",
      "canUploadMedia",
    ];
    for (const k of keys) {
      if (typeof parsed[k] === "boolean") {
        out[k] = parsed[k];
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function parseAllowedCategories(raw: string | null | undefined): NewsCategory[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NewsCategory =>
        typeof item === "string" && NEWS_CATEGORIES.includes(item as NewsCategory),
    );
  } catch {
    return [];
  }
}
