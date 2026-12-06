export type EditorRole =
  | "SUPER_ADMIN"
  | "CHIEF_EDITOR"
  | "MANAGING_EDITOR"
  | "REPORTER"
  | "CONTRIBUTOR";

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

export const EDITOR_ROLES: EditorRole[] = [
  "SUPER_ADMIN",
  "CHIEF_EDITOR",
  "MANAGING_EDITOR",
  "REPORTER",
  "CONTRIBUTOR",
];

export const ROLE_LABELS: Record<EditorRole, string> = {
  SUPER_ADMIN: "Master Admin",
  CHIEF_EDITOR: "Pemimpin Redaksi",
  MANAGING_EDITOR: "Redaktur Pelaksana",
  REPORTER: "Reporter",
  CONTRIBUTOR: "Kontributor",
};

export const ROLE_DESCRIPTIONS: Record<EditorRole, string> = {
  SUPER_ADMIN: "Kontrol penuh sistem, kelola semua akun, izin akses, dan publikasi.",
  CHIEF_EDITOR: "Kelola tim redaksi non-master, sunting & terbitkan semua berita.",
  MANAGING_EDITOR: "Tinjau antrean, sunting semua naskah, terbitkan, dan atur headline.",
  REPORTER: "Tulis dan sunting naskah sendiri, lalu kirim ke meja review redaksi.",
  CONTRIBUTOR: "Kirim naskah draf untuk peninjauan; ideal untuk penulis lepas / desk khusus.",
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

export interface EditorPermissions {
  canManageAccounts: boolean;
  canEditAnyArticle: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canSetPlacement: boolean;
  canDeleteArticle: boolean;
  canAssignAuthor: boolean;
  canUploadMedia: boolean;
}

export type PermissionKey = keyof EditorPermissions;

export const PERMISSION_LIST: Array<{
  key: PermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: "canPublish",
    label: "Terbitkan Berita",
    description: "Langsung menayangkan berita ke portal publik dan menyetujui antrean review.",
  },
  {
    key: "canEditAnyArticle",
    label: "Sunting Semua Naskah",
    description: "Membuka dan menyunting artikel yang ditulis oleh anggota tim lainnya.",
  },
  {
    key: "canSetPlacement",
    label: "Atur Headline & Kilas",
    description: "Menentukan Berita Utama (Headline) dan pita Berita Kilas di beranda.",
  },
  {
    key: "canArchive",
    label: "Arsipkan Berita",
    description: "Menarik berita tayang ke arsip atau memulihkannya kembali.",
  },
  {
    key: "canAssignAuthor",
    label: "Atur Atribusi Penulis",
    description: "Mengubah nama penulis / byline pada naskah berita.",
  },
  {
    key: "canDeleteArticle",
    label: "Hapus Naskah Permanen",
    description: "Menghapus naskah beserta lampiran medianya secara permanen.",
  },
  {
    key: "canUploadMedia",
    label: "Unggah Media (R2)",
    description: "Mengunggah foto sampul, gambar konten, dan dokumen PDF ke penyimpanan.",
  },
  {
    key: "canManageAccounts",
    label: "Kelola Pengguna & Akses",
    description: "Menambah akun tim baru, mengatur peran, izin khusus, dan reset sandi.",
  },
];

export type ArticleBlockType =
  | "text"
  | "image"
  | "quote"
  | "callout"
  | "video"
  | "pdf"
  | "link"
  | "contact";

export interface ArticleBlock {
  id: string;
  type: ArticleBlockType;
  content: string;
  url?: string;
  title?: string;
  caption?: string;
  credit?: string;
  tone?: "neutral" | "accent" | "info";
}

export interface AuthorSummary {
  id: string;
  name: string;
  desk: string;
  jobTitle: string;
  avatarUrl: string | null;
  bio: string | null;
}

export interface EditorAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  bio: string | null;
  role: EditorRole;
  desk: string;
  jobTitle: string;
  active: boolean;
  mustChangePassword: boolean;
  customPermissions: Partial<EditorPermissions> | null;
  allowedCategories: NewsCategory[];
  lastLoginAt: string | null;
  createdAt: string;
  articleCount?: number;
  activeSessionCount?: number;
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface EditorialNote {
  id: string;
  articleId: string;
  authorId: string;
  author?: AuthorSummary;
  message: string;
  createdAt: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  blocks: ArticleBlock[];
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
  author?: AuthorSummary;
  reviewedById: string | null;
  reviewedBy?: AuthorSummary | null;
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

export interface ContactOption {
  id: string;
  name: string;
  phone: string;
  jobTitle: string;
}
