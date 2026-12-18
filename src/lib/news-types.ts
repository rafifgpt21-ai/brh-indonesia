export type EditorRole =
  | "SUPER_ADMIN"
  | "CHIEF_EDITOR"
  | "MANAGING_EDITOR"
  | "DESK_EDITOR"
  | "REPORTER"
  | "CONTRIBUTOR"
  | "AD_MANAGER"
  | "COMMUNITY_MOD";

export type ArticleStatus =
  | "DRAFT"
  | "IN_REVIEW"
  | "SCHEDULED"
  | "PUBLISHED"
  | "ARCHIVED"
  | "RETRACTED";

export type ArticleFormat =
  | "STANDARD"
  | "BRIEF"
  | "DEEP_DIVE"
  | "OPINION"
  | "ANALYSIS"
  | "SPONSORED";

/** Dynamic rubric name (seeded with default 7 rubrics, extensible in Ruang Rubrikasi without developer) */
export type NewsCategory = string;

export const NEWS_CATEGORIES: string[] = [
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
  "DESK_EDITOR",
  "REPORTER",
  "CONTRIBUTOR",
  "AD_MANAGER",
  "COMMUNITY_MOD",
];

export const ROLE_LABELS: Record<EditorRole, string> = {
  SUPER_ADMIN: "Master Admin",
  CHIEF_EDITOR: "Pemimpin Redaksi",
  MANAGING_EDITOR: "Redaktur Pelaksana",
  DESK_EDITOR: "Redaktur Rubrik",
  REPORTER: "Reporter",
  CONTRIBUTOR: "Kontributor",
  AD_MANAGER: "Pengelola Iklan",
  COMMUNITY_MOD: "Moderator Komunitas",
};

export const ROLE_DESCRIPTIONS: Record<EditorRole, string> = {
  SUPER_ADMIN: "Kontrol penuh seluruh sistem, pengaturan situs, keamanan, tim, dan publikasi.",
  CHIEF_EDITOR: "Kelola tim redaksi non-master, rubrik, tata letak beranda, dan seluruh berita.",
  MANAGING_EDITOR: "Tinjau antrean, sunting semua naskah, terbitkan, atur beranda, dan kalender.",
  DESK_EDITOR: "Tinjau dan terbitkan berita khusus pada rubrik yang menjadi tanggung jawabnya.",
  REPORTER: "Tulis naskah, kirim laporan langsung (live blog), dan ajukan ke meja review.",
  CONTRIBUTOR: "Kirim naskah draf untuk peninjauan; ideal untuk penulis lepas atau kolumnis.",
  AD_MANAGER: "Kelola ruang iklan, kampanye sponsor, dan laporan performa iklan tanpa menyentuh naskah.",
  COMMUNITY_MOD: "Tangani kotak masuk hak jawab, aduan, laporan warga, komentar, dan jajak pendapat.",
};

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  DRAFT: "Draf",
  IN_REVIEW: "Menunggu Review",
  SCHEDULED: "Dijadwalkan",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
  RETRACTED: "Dicabut",
};

export const FORMAT_LABELS: Record<ArticleFormat, string> = {
  STANDARD: "Berita",
  BRIEF: "Kilas",
  DEEP_DIVE: "Mendalam",
  OPINION: "Opini",
  ANALYSIS: "Analisis",
  SPONSORED: "Advertorial",
};

export interface EditorPermissions {
  canManageAccounts: boolean;
  canEditAnyArticle: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canSetPlacement: boolean;
  canDeleteArticle: boolean;
  canAssignAuthor: boolean;
  canWriteExpertColumn: boolean;
  canManageExperts: boolean;
  canUploadMedia: boolean;
  canManageRubrics: boolean;
  canManageHomepage: boolean;
  canManagePages: boolean;
  canManageAds: boolean;
  canDistribute: boolean;
  canModerateCommunity: boolean;
  canViewAnalytics: boolean;
  canManageSettings: boolean;
  canViewAuditLog: boolean;
}

export type PermissionKey = keyof EditorPermissions;

export const PERMISSION_LIST: Array<{
  key: PermissionKey;
  label: string;
  description: string;
}> = [
  {
    key: "canPublish",
    label: "Terbitkan & Jadwalkan Berita",
    description: "Menayangkan berita ke portal, menjadwalkan terbit, dan menyetujui review.",
  },
  {
    key: "canEditAnyArticle",
    label: "Sunting Semua Naskah",
    description: "Membuka, menyunting, dan mengelola ralat naskah milik seluruh tim.",
  },
  {
    key: "canSetPlacement",
    label: "Atur Headline & Kilas",
    description: "Menentukan Berita Utama (Headline) dan pita Berita Kilas di beranda.",
  },
  {
    key: "canArchive",
    label: "Arsipkan & Cabut Berita",
    description: "Menarik berita tayang ke arsip, memulihkan, atau mencatat pencabutan resmi.",
  },
  {
    key: "canAssignAuthor",
    label: "Atur Atribusi Penulis",
    description: "Mengubah penulis utama, ko-penulis, fotografer, dan pemeriksa fakta.",
  },
  {
    key: "canWriteExpertColumn",
    label: "Tulis Artikel Kolom Pakar",
    description: "Membuat dan menyunting artikel atas nama pakar yang terbuka bagi editor berizin.",
  },
  {
    key: "canManageExperts",
    label: "Kelola Profil & Clearance Pakar",
    description: "Menambah profil pakar dan membatasi editor mana yang punya clearance untuk menulis atas nama pakar.",
  },
  {
    key: "canDeleteArticle",
    label: "Hapus Naskah Permanen",
    description: "Memindahkan ke sampah dan menghapus naskah secara permanen.",
  },
  {
    key: "canUploadMedia",
    label: "Kelola & Unggah Media",
    description: "Mengunggah foto, PDF, audio ke Galeri Media serta mengatur titik fokus.",
  },
  {
    key: "canManageRubrics",
    label: "Kelola Rubrik, Topik & Liputan Khusus",
    description: "Menambah/mengubah rubrik, sub-rubrik, gabung tag, dan seri liputan khusus.",
  },
  {
    key: "canManageHomepage",
    label: "Atur Tata Letak Beranda",
    description: "Mengubah preset beranda, urutan zona, pin headline, dan pita pengumuman.",
  },
  {
    key: "canManagePages",
    label: "Kelola Halaman & Menu Situs",
    description: "Mengatur menu navigasi atas/footer, halaman statis, dan Box Redaksi.",
  },
  {
    key: "canDistribute",
    label: "Kirim Buletin & Notifikasi Kilas",
    description: "Menyusun buletin email, mengirim push notification, dan siaran kanal.",
  },
  {
    key: "canManageAds",
    label: "Kelola Ruang Iklan & Sponsor",
    description: "Mengatur slot iklan, kampanye banner, dan melihat laporan klik/tayang.",
  },
  {
    key: "canModerateCommunity",
    label: "Moderasi Komunitas & Aduan",
    description: "Menindaklanjuti Hak Jawab, laporan warga, komentar pembaca, dan polling.",
  },
  {
    key: "canViewAnalytics",
    label: "Lihat Analitik Redaksi",
    description: "Melihat performa baca, tingkat selesai baca, dan hasil uji judul.",
  },
  {
    key: "canManageAccounts",
    label: "Kelola Pengguna & Akses",
    description: "Menambah akun tim baru, mengatur peran, izin khusus, dan reset sandi.",
  },
  {
    key: "canManageSettings",
    label: "Pengaturan Situs & Sakelar Fitur",
    description: "Mengubah identitas brand, SEO global, pengalihan tautan, dan integrasi.",
  },
  {
    key: "canViewAuditLog",
    label: "Lihat Jejak Audit",
    description: "Melihat riwayat seluruh aktivitas perubahan penting di Ruang Redaksi.",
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
  | "contact"
  | "gallery"
  | "comparison"
  | "chart"
  | "timeline"
  | "social"
  | "audio"
  | "related"
  | "poll";

export interface GallerySlideItem {
  url: string;
  caption?: string;
  credit?: string;
}

export interface TimelineEntryItem {
  date: string;
  title: string;
  description: string;
}

export interface ChartDataPoint {
  label: string;
  value: number;
}

export interface RelatedArticleRef {
  slug: string;
  title: string;
  category?: string;
  coverImage?: string;
  publishedAt?: string | null;
}

export interface ArticleBlock {
  id: string;
  type: ArticleBlockType;
  content: string;
  url?: string;
  secondaryUrl?: string;
  title?: string;
  caption?: string;
  secondaryCaption?: string;
  credit?: string;
  tone?: "neutral" | "accent" | "info";
  focalX?: number;
  focalY?: number;
  /** Structured payload for rich blocks (gallery, chart, timeline, related, poll, social) */
  items?: GallerySlideItem[];
  timeline?: TimelineEntryItem[];
  chartType?: "bar" | "line" | "table";
  chartUnit?: string;
  chartData?: ChartDataPoint[];
  relatedSlugs?: string[];
  relatedItems?: RelatedArticleRef[];
  pollId?: string;
  platform?: "x" | "instagram" | "tiktok" | "threads" | "other";
}

export type ExpertClearanceMode = "RESTRICTED" | "ALL_CLEARED";

export interface ExpertSummary {
  id: string;
  slug: string;
  name: string;
  title: string;
  organization: string;
  expertise: string;
  avatarUrl: string | null;
  bio: string;
  clearanceMode?: ExpertClearanceMode;
  active?: boolean;
}

export interface ExpertColumnistItem extends ExpertSummary {
  clearanceMode: ExpertClearanceMode;
  active: boolean;
  sortOrder: number;
  articleCount: number;
  clearedEditorIds: string[];
  clearedEditors?: Array<{
    id: string;
    name: string;
    username: string;
    role: EditorRole;
    avatarUrl: string | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface AuthorSummary {
  id: string;
  name: string;
  username?: string;
  desk: string;
  jobTitle: string;
  avatarUrl: string | null;
  bio: string | null;
  ukwLevel?: string | null;
}

export interface ArticleCoAuthorItem {
  id: string;
  accountId: string;
  role: "CO_AUTHOR" | "REPORTER" | "PHOTOGRAPHER" | "FACT_CHECKER";
  account?: AuthorSummary;
}

export interface ArticleCorrectionItem {
  id: string;
  articleId: string;
  type: "UPDATE" | "CORRECTION" | "RIGHT_OF_REPLY";
  summary: string;
  linkedArticleId: string | null;
  linkedArticleSlug?: string | null;
  linkedArticleTitle?: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface ArticleRevisionItem {
  id: string;
  articleId: string;
  versionNumber: number;
  title: string;
  summary: string;
  blocks: ArticleBlock[];
  category: string;
  status: string;
  changeNote: string | null;
  editorName: string | null;
  createdAt: string;
}

export interface LiveBlogEntryItem {
  id: string;
  articleId: string;
  authorId: string;
  author?: AuthorSummary;
  title: string;
  content: string;
  blocks: ArticleBlock[];
  status: "PENDING" | "PUBLISHED";
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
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
  allowedCategories: string[];
  clearedExpertIds?: string[];
  showInMasthead?: boolean;
  mastheadOrder?: number;
  ukwLevel?: string | null;
  ukwNumber?: string | null;
  totpEnabled?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  articleCount?: number;
  activeSessionCount?: number;
  /** Populated strictly server-side when authenticated via a scoped Bearer ApiToken */
  tokenScopes?: string[];
}

export interface ApiTokenItem {
  id: string;
  name: string;
  prefix: string;
  accountId: string;
  accountName: string;
  accountUsername: string;
  accountRole: EditorRole;
  preset: string | null;
  scopes: string[];
  isAgent: boolean;
  agentName: string | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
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
  /** False when loaded via lightweight list select (omits content/blocksJson until opened in preview/composer) */
  bodyLoaded?: boolean;
  category: string;
  categoryId?: string | null;
  categorySlug?: string;
  format: ArticleFormat;
  status: ArticleStatus;
  isLead: boolean;
  isBreaking: boolean;
  coverImage: string;
  coverCaption: string;
  coverCredit: string;
  coverFocalX?: number;
  coverFocalY?: number;
  tags: string[];
  location: string;
  readMinutes: number;
  views: number;
  authorId: string;
  author?: AuthorSummary;
  expertId?: string | null;
  expert?: ExpertSummary | null;
  reviewedById: string | null;
  reviewedBy?: AuthorSummary | null;
  coAuthors?: ArticleCoAuthorItem[];
  corrections?: ArticleCorrectionItem[];
  publishedAt: string | null;
  scheduledAt?: string | null;
  unpublishAt?: string | null;
  deletedAt?: string | null;
  isLiveBlog?: boolean;
  liveBlogStatus?: "LIVE" | "ENDED";
  keyTakeaways?: string[];
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  aiDisclosure?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  ogImage?: string | null;
  canonicalUrl?: string | null;
  noIndex?: boolean;
  headlineVariantB?: string | null;
  isSponsored?: boolean;
  sponsorName?: string | null;
  sponsorUrl?: string | null;
  accessLevel?: "FREE" | "REGISTERED" | "SUPPORTER";
  lockedById?: string | null;
  lockedByName?: string | null;
  lockedAt?: string | null;
  allowComments?: boolean;
  retractionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
  coverImage: string | null;
  layoutMode: "BROADSHEET" | "LIST" | "GALLERY";
  parentId: string | null;
  leadEditorId: string | null;
  leadEditorName?: string | null;
  showInNav: boolean;
  sortOrder: number;
  active: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  articleCount?: number;
}

export interface TagItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  bannerImage: string | null;
  isTrending: boolean;
  sortOrder: number;
  articleCount?: number;
}

export interface SpecialSeriesItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  coverImage: string | null;
  accentColor: string;
  showOnHome: boolean;
  active: boolean;
  articleCount?: number;
  articles?: Array<{
    id: string;
    articleId: string;
    sortOrder: number;
    chapterLabel: string | null;
    article?: Article;
  }>;
}

export interface LocationItem {
  id: string;
  name: string;
  province: string;
  sortOrder: number;
}

export interface MediaAssetItem {
  id: string;
  r2Key: string;
  url: string;
  originalName: string;
  mimeType: string;
  kind: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  focalX: number;
  focalY: number;
  altText: string;
  caption: string;
  credit: string;
  licenseType: "ORIGINAL" | "AGENCY" | "CONTRIBUTOR" | "PUBLIC_DOMAIN";
  licenseExpiresAt: string | null;
  folder: string;
  uploadedByName?: string | null;
  usageCount?: number;
  usedInArticles?: Array<{
    id: string;
    slug: string;
    title: string;
    status: ArticleStatus;
    category: string;
  }>;
  createdAt: string;
}

export interface BrandSettings {
  siteName: string;
  tagline: string;
  logoUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  accentColor: string;
  timezone: "WIB" | "WITA" | "WIT";
  footerNote: string;
}

export interface CompanySettings {
  legalEntity: string;
  address: string;
  phone: string;
  whatsapp: string;
  editorialEmail: string;
  complaintsEmail: string;
  advertisingEmail: string;
  dewanPersStatus: string;
  dewanPersCertUrl: string;
  socialX: string;
  socialInstagram: string;
  socialFacebook: string;
  socialYoutube: string;
  socialTiktok: string;
  socialTelegram: string;
  socialWhatsappChannel: string;
}

export interface SeoSettings {
  titleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  defaultOgImage: string;
  siteUrl: string;
  googleVerification: string;
  bingVerification: string;
  allowSearchIndexing: boolean;
  allowAiCrawlers: boolean;
  customRobotsRules: string;
}

export interface FeatureFlagsSettings {
  showArticleAuthor: boolean;
  showArticleTakeaways: boolean;
  readerThemeToggle: boolean;
  audioTts: boolean;
  commentsEnabled: boolean;
  commentsAutoApprove: boolean;
  reactionsEnabled: boolean;
  readerAccountsEnabled: boolean;
  newsletterEnabled: boolean;
  webPushEnabled: boolean;
  adsEnabled: boolean;
  supporterEnabled: boolean;
  supporterTitle: string;
  supporterDescription: string;
  supporterPaymentUrl: string;
  aiCopilotEnabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export interface IntegrationSettings {
  ga4MeasurementId: string;
  plausibleDomain: string;
  adsensePublisherId: string;
  resendApiKey: string;
  newsletterFromEmail: string;
  telegramBotToken: string;
  telegramChannelId: string;
  webhookPublishUrl: string;
  aiProvider: "builtin" | "gemini" | "openai";
  aiApiKey: string;
  aiModel: string;
  vapidPublicKey: string;
  vapidPrivateKey: string;
  cronSecret: string;
}

export interface SiteSettingsBundle {
  brand: BrandSettings;
  company: CompanySettings;
  seo: SeoSettings;
  features: FeatureFlagsSettings;
  integrations?: Partial<IntegrationSettings>;
}

export type HomepagePreset = "BROADSHEET" | "BREAKING" | "SPECIAL" | "WEEKEND";

export type HomepageSectionType =
  | "BROADSHEET_HERO"
  | "SPECIAL_SERIES_BANNER"
  | "SPOTLIGHT_DEEP_OPINION"
  | "EXPERT_COLUMN"
  | "CATEGORY_CLUSTER"
  | "LIVE_BLOG_STRIP"
  | "INDEX_FEED"
  | "DAILY_BRIEFING"
  | "NEWSLETTER_BAND"
  | "AD_BANNER";

export interface HomepageSection {
  id: string;
  type: HomepageSectionType;
  title: string;
  enabled: boolean;
  sourceMode: "AUTO" | "MANUAL" | "HYBRID";
  categorySlug: string;
  format: string;
  limit: number;
  pinnedArticleIds: string[];
  pinExpiresAt: string | null;
  deduplicate: boolean;
}

export interface BreakingConfig {
  enabled: boolean;
  mode: "AUTO" | "CUSTOM";
  customText: string;
  customHref: string;
  expiresAt: string | null;
}

export interface AnnouncementConfig {
  enabled: boolean;
  text: string;
  href: string;
  tone: "neutral" | "accent" | "info";
  expiresAt: string | null;
}

export interface HomepageLayoutData {
  id: string;
  name: string;
  status: "DRAFT" | "PUBLISHED" | "HISTORY";
  preset: HomepagePreset;
  sections: HomepageSection[];
  breakingConfig: BreakingConfig;
  announcementConfig: AnnouncementConfig;
  publishedByName?: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export interface NavigationItemData {
  id: string;
  menuLocation: "HEADER" | "FOOTER_RUBRIK" | "FOOTER_INFO" | "FOOTER_LAYANAN";
  label: string;
  href: string;
  targetType: "CATEGORY" | "SERIES" | "PAGE" | "EXTERNAL" | "ROUTE";
  targetSlug: string | null;
  parentId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
}

export interface StaticPageItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
  showInFooter: boolean;
  published: boolean;
  isSystem: boolean;
  updatedAt: string;
}

export interface UrlRedirectItem {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  hitCount: number;
  isAutoGenerated: boolean;
  note: string;
  createdAt: string;
}

export interface ArticleTemplateItem {
  id: string;
  name: string;
  description: string;
  format: ArticleFormat;
  blocks: ArticleBlock[];
  isDefault: boolean;
}

export interface ReaderAccountItem {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  isSupporter: boolean;
  supporterUntil: string | null;
  preferences: {
    theme?: "light" | "dark" | "sepia";
    textScale?: "sm" | "md" | "lg";
  };
}

export interface CommentItem {
  id: string;
  articleId: string;
  articleTitle?: string;
  articleSlug?: string;
  authorName: string;
  authorEmail?: string;
  body: string;
  status: "PENDING" | "APPROVED" | "HIDDEN" | "SPAM";
  parentId: string | null;
  createdAt: string;
}

export interface PollOptionData {
  id: string;
  label: string;
  votes?: number;
}

export interface PollItem {
  id: string;
  question: string;
  options: PollOptionData[];
  totalVotes: number;
  active: boolean;
  closesAt: string | null;
  userVotedOptionId?: string | null;
  createdAt: string;
}

export interface PublicSubmissionItem {
  id: string;
  type: "RIGHT_OF_REPLY" | "CORRECTION" | "TIP_LINE" | "ADVERTISING" | "GENERAL";
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  subject: string;
  message: string;
  articleUrl: string | null;
  attachmentUrl: string | null;
  status: "NEW" | "IN_REVIEW" | "RESOLVED" | "ARCHIVED";
  assignedToId: string | null;
  assignedToName?: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface NewsletterCampaignItem {
  id: string;
  subject: string;
  previewText: string;
  introHtml: string;
  articleIds: string[];
  channel: string;
  status: "DRAFT" | "SCHEDULED" | "SENT";
  scheduledAt: string | null;
  sentAt: string | null;
  recipientCount: number;
  createdAt: string;
}

export interface AdSlotItem {
  id: string;
  code: string;
  name: string;
  placement: "HEADER_TOP" | "SIDEBAR_RAIL" | "IN_ARTICLE" | "ARTICLE_BOTTOM" | "INDEX_NATIVE";
  afterParagraph: number;
  enabledDesktop: boolean;
  enabledMobile: boolean;
  active: boolean;
  campaigns?: AdCampaignItem[];
}

export interface AdCampaignItem {
  id: string;
  slotId: string;
  slotCode?: string;
  slotName?: string;
  name: string;
  advertiser: string;
  kind: "DIRECT_BANNER" | "PROGRAMMATIC_ID" | "NATIVE_SPONSOR";
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
  targetUrl: string | null;
  altText: string;
  programmaticUnitId: string | null;
  targetCategories: string[];
  startAt: string | null;
  endAt: string | null;
  active: boolean;
  impressions: number;
  clicks: number;
  createdAt: string;
}

export interface EditorialAssignmentItem {
  id: string;
  title: string;
  brief: string;
  category: string;
  status: "PITCH" | "ASSIGNED" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  dueDate: string | null;
  assigneeId: string | null;
  assigneeName?: string | null;
  createdByName?: string | null;
  linkedArticleId: string | null;
  linkedArticleTitle?: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  detail?: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface HeadlineExperimentItem {
  id: string;
  articleId: string;
  articleTitle?: string;
  articleSlug?: string;
  variantA: string;
  variantB: string;
  impressionsA: number;
  clicksA: number;
  impressionsB: number;
  clicksB: number;
  status: "RUNNING" | "COMPLETED";
  winner: string | null;
  startedAt: string;
  endedAt: string | null;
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
