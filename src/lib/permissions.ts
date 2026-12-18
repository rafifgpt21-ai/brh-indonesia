import {
  NEWS_CATEGORIES,
  type Article,
  type EditorAccount,
  type EditorPermissions,
  type EditorRole,
  type ExpertColumnistItem,
  type ExpertSummary,
} from "./news-types";
import {
  intersectPermissionsWithScopes,
  type TokenScope,
} from "./token-scopes";

export type { EditorPermissions };
export { intersectPermissionsWithScopes };

export function hasTokenScope(
  account: Pick<EditorAccount, "tokenScopes"> | undefined | null,
  scope: TokenScope,
): boolean {
  if (!account?.tokenScopes) return true;
  return account.tokenScopes.includes(scope);
}

export function hasAnyTokenScope(
  account: Pick<EditorAccount, "tokenScopes"> | undefined | null,
  scopes: readonly TokenScope[],
): boolean {
  if (!account?.tokenScopes) return true;
  const set = new Set(account.tokenScopes);
  return scopes.some((s) => set.has(s));
}

export const ROLE_RANK: Record<EditorRole, number> = {
  SUPER_ADMIN: 8,
  CHIEF_EDITOR: 7,
  MANAGING_EDITOR: 6,
  DESK_EDITOR: 5,
  AD_MANAGER: 4,
  COMMUNITY_MOD: 3,
  REPORTER: 2,
  CONTRIBUTOR: 1,
};

const ALL_FALSE: EditorPermissions = {
  canManageAccounts: false,
  canEditAnyArticle: false,
  canPublish: false,
  canArchive: false,
  canSetPlacement: false,
  canDeleteArticle: false,
  canAssignAuthor: false,
  canWriteExpertColumn: false,
  canManageExperts: false,
  canUploadMedia: false,
  canManageRubrics: false,
  canManageHomepage: false,
  canManagePages: false,
  canManageAds: false,
  canDistribute: false,
  canModerateCommunity: false,
  canViewAnalytics: false,
  canManageSettings: false,
  canViewAuditLog: false,
};

const ALL_TRUE: EditorPermissions = {
  canManageAccounts: true,
  canEditAnyArticle: true,
  canPublish: true,
  canArchive: true,
  canSetPlacement: true,
  canDeleteArticle: true,
  canAssignAuthor: true,
  canWriteExpertColumn: true,
  canManageExperts: true,
  canUploadMedia: true,
  canManageRubrics: true,
  canManageHomepage: true,
  canManagePages: true,
  canManageAds: true,
  canDistribute: true,
  canModerateCommunity: true,
  canViewAnalytics: true,
  canManageSettings: true,
  canViewAuditLog: true,
};

export function getRoleDefaultPermissions(role: EditorRole): EditorPermissions {
  switch (role) {
    case "SUPER_ADMIN":
      return { ...ALL_TRUE };
    case "CHIEF_EDITOR":
      return {
        ...ALL_TRUE,
        canManageSettings: true,
      };
    case "MANAGING_EDITOR":
      return {
        ...ALL_FALSE,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canSetPlacement: true,
        canAssignAuthor: true,
        canWriteExpertColumn: true,
        canUploadMedia: true,
        canManageRubrics: true,
        canManageHomepage: true,
        canManagePages: true,
        canDistribute: true,
        canModerateCommunity: true,
        canViewAnalytics: true,
      };
    case "DESK_EDITOR":
      return {
        ...ALL_FALSE,
        canEditAnyArticle: true,
        canPublish: true,
        canArchive: true,
        canAssignAuthor: true,
        canUploadMedia: true,
        canViewAnalytics: true,
      };
    case "AD_MANAGER":
      return {
        ...ALL_FALSE,
        canUploadMedia: true,
        canManageAds: true,
        canViewAnalytics: true,
      };
    case "COMMUNITY_MOD":
      return {
        ...ALL_FALSE,
        canModerateCommunity: true,
        canViewAnalytics: true,
      };
    case "REPORTER":
      return {
        ...ALL_FALSE,
        canUploadMedia: true,
      };
    case "CONTRIBUTOR":
      return {
        ...ALL_FALSE,
        canUploadMedia: true,
      };
  }
}

export function getPermissions(
  account:
    | Pick<EditorAccount, "role" | "active" | "customPermissions" | "tokenScopes">
    | undefined
    | null,
): EditorPermissions {
  if (!account || !account.active) {
    return { ...ALL_FALSE };
  }

  let result: EditorPermissions;
  if (account.role === "SUPER_ADMIN") {
    result = { ...ALL_TRUE };
  } else {
    const defaults = getRoleDefaultPermissions(account.role);
    const overrides = account.customPermissions;
    if (!overrides) {
      result = defaults;
    } else {
      result = { ...defaults };
      for (const key of Object.keys(ALL_FALSE) as Array<keyof EditorPermissions>) {
        if (typeof overrides[key] === "boolean") {
          result[key] = overrides[key]!;
        }
      }
    }
  }

  if (account.tokenScopes) {
    return intersectPermissionsWithScopes(result, account.tokenScopes);
  }
  return result;
}

export function getAllowedCategories(
  account: Pick<EditorAccount, "role" | "allowedCategories"> | undefined | null,
  availableCategories: string[] = NEWS_CATEGORIES,
): string[] {
  const pool = availableCategories.length > 0 ? availableCategories : NEWS_CATEGORIES;
  if (!account || account.role === "SUPER_ADMIN" || account.role === "CHIEF_EDITOR") {
    return [...pool];
  }
  if (!account.allowedCategories || account.allowedCategories.length === 0) {
    return [...pool];
  }
  const valid = account.allowedCategories.filter((cat) => pool.includes(cat));
  return valid.length > 0 ? valid : [...pool];
}

export function canUseCategory(
  account: Pick<EditorAccount, "role" | "allowedCategories"> | undefined | null,
  category: string,
  availableCategories?: string[],
): boolean {
  if (!account || account.role === "SUPER_ADMIN" || account.role === "CHIEF_EDITOR") {
    return true;
  }
  if (!account.allowedCategories || account.allowedCategories.length === 0) {
    return true;
  }
  return getAllowedCategories(account, availableCategories).includes(category);
}

export function hasExpertClearance(
  account:
    | Pick<EditorAccount, "id" | "role" | "active" | "customPermissions" | "clearedExpertIds" | "tokenScopes">
    | undefined
    | null,
  expert: {
    id: string;
    clearanceMode?: string | null;
    clearedEditorIds?: string[] | null;
  } | undefined | null,
): boolean {
  if (!account || !account.active || !expert) return false;
  if (account.role === "SUPER_ADMIN") return true;

  const isExplicitlyCleared =
    Boolean(account.clearedExpertIds?.includes(expert.id)) ||
    Boolean(expert.clearedEditorIds?.includes(account.id));

  const mode = expert.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED";
  if (mode === "RESTRICTED") {
    return isExplicitlyCleared;
  }

  const perms = getPermissions(account);
  return perms.canWriteExpertColumn || isExplicitlyCleared;
}

export function getClearedExperts<
  T extends Pick<ExpertColumnistItem, "id" | "clearanceMode" | "active"> & {
    clearedEditorIds?: string[];
  },
>(
  account: Pick<EditorAccount, "id" | "role" | "active" | "customPermissions" | "clearedExpertIds"> | undefined | null,
  experts: T[],
  activeOnly = true,
): T[] {
  if (!account || !account.active) return [];
  return experts.filter((exp) => {
    if (activeOnly && !exp.active) return false;
    return hasExpertClearance(account, exp);
  });
}

export function canEditArticle(
  account:
    | Pick<EditorAccount, "id" | "role" | "active" | "customPermissions" | "clearedExpertIds" | "tokenScopes">
    | undefined
    | null,
  article: Pick<Article, "authorId" | "status"> & {
    expertId?: string | null;
    expert?: Pick<ExpertSummary, "id" | "clearanceMode"> | null;
  },
): boolean {
  if (!account || !account.active) return false;
  if (
    account.tokenScopes &&
    !hasAnyTokenScope(account, [
      "articles:write_draft",
      "articles:submit_review",
      "articles:publish",
      "articles:archive",
      "articles:corrections",
      "articles:revisions",
    ])
  ) {
    return false;
  }
  if (article.expertId) {
    const cleared = hasExpertClearance(account, {
      id: article.expertId,
      clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
    });
    if (!cleared) return false;
  }
  const perms = getPermissions(account);
  if (perms.canEditAnyArticle) return true;
  return (
    article.authorId === account.id &&
    article.status !== "PUBLISHED" &&
    article.status !== "ARCHIVED" &&
    article.status !== "RETRACTED"
  );
}

export function canDeleteSpecificArticle(
  account:
    | Pick<EditorAccount, "id" | "role" | "active" | "customPermissions" | "clearedExpertIds" | "tokenScopes">
    | undefined
    | null,
  article: Pick<Article, "authorId" | "status"> & {
    expertId?: string | null;
    expert?: Pick<ExpertSummary, "id" | "clearanceMode"> | null;
  },
): boolean {
  if (!account || !account.active) return false;
  if (
    account.tokenScopes &&
    !hasAnyTokenScope(account, ["articles:delete_trash", "articles:delete_permanent"])
  ) {
    return false;
  }
  if (article.expertId) {
    const cleared = hasExpertClearance(account, {
      id: article.expertId,
      clearanceMode: article.expert?.clearanceMode ?? "RESTRICTED",
    });
    if (!cleared) return false;
  }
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
  return (ROLE_RANK[actor.role] ?? 0) >= (ROLE_RANK[target.role] ?? 0);
}

export function parseCustomPermissions(raw: string | null | undefined): Partial<EditorPermissions> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Partial<EditorPermissions> = {};
    for (const k of Object.keys(ALL_FALSE) as Array<keyof EditorPermissions>) {
      if (typeof parsed[k] === "boolean") {
        out[k] = parsed[k];
      }
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function parseAllowedCategories(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  } catch {
    return [];
  }
}
