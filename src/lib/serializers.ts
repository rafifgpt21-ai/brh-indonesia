import "server-only";

import { parseBlocksJson } from "./article-blocks";
import {
  NEWS_CATEGORIES,
  type Article,
  type ArticleFormat,
  type ArticleStatus,
  type AuthorSummary,
  type EditorAccount,
  type EditorRole,
  type EditorialNote,
  type NewsCategory,
} from "./news-types";
import { parseAllowedCategories, parseCustomPermissions } from "./permissions";

interface RawAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  bio: string | null;
  role: string;
  desk: string;
  jobTitle: string;
  active: boolean;
  mustChangePassword: boolean;
  permissionsJson: string | null;
  allowedCategoriesJson: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  _count?: {
    authoredArticles?: number;
    sessions?: number;
  };
}

interface RawAuthor {
  id: string;
  name: string;
  desk: string;
  jobTitle: string;
  avatarUrl: string | null;
  bio: string | null;
}

interface RawArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  blocksJson: string;
  category: string;
  format: string;
  status: string;
  isLead: boolean;
  isBreaking: boolean;
  coverImage: string | null;
  coverCaption: string | null;
  coverCredit: string | null;
  tagsJson: string;
  location: string;
  readMinutes: number;
  views: number;
  authorId: string;
  reviewedById: string | null;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  author?: RawAuthor | null;
  reviewedBy?: RawAuthor | null;
}

interface RawNote {
  id: string;
  articleId: string;
  authorId: string;
  message: string;
  createdAt: Date;
  author?: RawAuthor | null;
}

export function normalizeCoverImageUrl(src: string | null | undefined): string {
  if (!src) return "/api/media/placeholders/jakarta-transit.jpg";
  if (src.startsWith("/images/news/")) {
    return `/api/media/placeholders/${src.slice("/images/news/".length)}`;
  }
  return src;
}

export function serializeAuthorSummary(raw: RawAuthor | null | undefined): AuthorSummary | undefined {
  if (!raw) return undefined;
  return {
    id: raw.id,
    name: raw.name,
    desk: raw.desk,
    jobTitle: raw.jobTitle,
    avatarUrl: raw.avatarUrl ?? null,
    bio: raw.bio ?? null,
  };
}

export function serializeAccount(raw: RawAccount): EditorAccount {
  return {
    id: raw.id,
    name: raw.name,
    username: raw.username,
    email: raw.email,
    phone: raw.phone ?? null,
    avatarUrl: raw.avatarUrl ?? null,
    bio: raw.bio ?? null,
    role: raw.role as EditorRole,
    desk: raw.desk,
    jobTitle: raw.jobTitle,
    active: raw.active,
    mustChangePassword: raw.mustChangePassword,
    customPermissions: parseCustomPermissions(raw.permissionsJson),
    allowedCategories: parseAllowedCategories(raw.allowedCategoriesJson),
    lastLoginAt: raw.lastLoginAt ? raw.lastLoginAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
    articleCount: raw._count?.authoredArticles,
    activeSessionCount: raw._count?.sessions,
  };
}

export function serializeArticle(raw: RawArticle): Article {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(raw.tagsJson);
    if (Array.isArray(parsed)) {
      tags = parsed.filter((t): t is string => typeof t === "string" && t.trim().length > 0);
    }
  } catch {
    tags = [];
  }

  const category: NewsCategory = NEWS_CATEGORIES.includes(raw.category as NewsCategory)
    ? (raw.category as NewsCategory)
    : "Nasional";

  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    summary: raw.summary,
    content: raw.content,
    blocks: parseBlocksJson(raw.blocksJson, raw.content),
    category,
    format: raw.format as ArticleFormat,
    status: raw.status as ArticleStatus,
    isLead: raw.isLead,
    isBreaking: raw.isBreaking,
    coverImage: normalizeCoverImageUrl(raw.coverImage),
    coverCaption: raw.coverCaption ?? "",
    coverCredit: raw.coverCredit ?? "BRH Indonesia",
    tags,
    location: raw.location || "Jakarta",
    readMinutes: raw.readMinutes || 1,
    views: raw.views || 0,
    authorId: raw.authorId,
    author: serializeAuthorSummary(raw.author),
    reviewedById: raw.reviewedById,
    reviewedBy: serializeAuthorSummary(raw.reviewedBy) ?? null,
    publishedAt: raw.publishedAt ? raw.publishedAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export function serializeNote(raw: RawNote): EditorialNote {
  return {
    id: raw.id,
    articleId: raw.articleId,
    authorId: raw.authorId,
    author: serializeAuthorSummary(raw.author),
    message: raw.message,
    createdAt: raw.createdAt.toISOString(),
  };
}
