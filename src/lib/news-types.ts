export type EditorRole = "CHIEF_EDITOR" | "MANAGING_EDITOR" | "REPORTER";

export type ArticleStatus = "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "ARCHIVED";

export type ArticleFormat = "STANDARD" | "BRIEF" | "DEEP_DIVE" | "OPINION";

export type NewsCategory =
  | "Nasional"
  | "Ekonomi"
  | "Teknologi"
  | "Kota & Daerah"
  | "Global"
  | "Investigasi"
  | "Opini";

export const NEWS_CATEGORIES: NewsCategory[] = [
  "Nasional",
  "Ekonomi",
  "Teknologi",
  "Kota & Daerah",
  "Global",
  "Investigasi",
  "Opini",
];

export const ROLE_LABELS: Record<EditorRole, string> = {
  CHIEF_EDITOR: "Pemimpin Redaksi",
  MANAGING_EDITOR: "Redaktur Pelaksana",
  REPORTER: "Reporter",
};

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Menunggu Review",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

export const FORMAT_LABELS: Record<ArticleFormat, string> = {
  STANDARD: "Berita",
  BRIEF: "Kilas",
  DEEP_DIVE: "Mendalam",
  OPINION: "Opini",
};

export interface EditorAccount {
  id: string;
  name: string;
  email: string;
  role: EditorRole;
  desk: string;
  jobTitle: string;
  active: boolean;
  createdAt: string;
}

export interface EditorialNote {
  id: string;
  articleId: string;
  authorId: string;
  message: string;
  createdAt: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  format: ArticleFormat;
  status: ArticleStatus;
  isLead: boolean;
  isBreaking: boolean;
  coverImage: string;
  coverCaption: string;
  coverCredit: string;
  tags: string[];
  location: string;
  readMinutes: number;
  views: number;
  authorId: string;
  reviewedById: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaPreset {
  id: string;
  label: string;
  src: string;
  caption: string;
  credit: string;
}

export interface BriefingPoint {
  id: string;
  time: string;
  text: string;
  articleSlug: string;
}
