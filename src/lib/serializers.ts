import "server-only";

import { parseBlocksJson } from "./article-blocks";
import { slugify } from "./format";
import type {
  AdCampaignItem,
  AdSlotItem,
  ApiTokenItem,
  Article,
  ArticleCoAuthorItem,
  ArticleCorrectionItem,
  ArticleFormat,
  ArticleRevisionItem,
  ArticleStatus,
  AuditLogItem,
  AuthorSummary,
  CategoryItem,
  CommentItem,
  EditorAccount,
  EditorRole,
  EditorialAssignmentItem,
  EditorialNote,
  ExpertClearanceMode,
  ExpertColumnistItem,
  ExpertSummary,
  HeadlineExperimentItem,
  HomepageLayoutData,
  HomepagePreset,
  HomepageSection,
  LiveBlogEntryItem,
  MediaAssetItem,
  NavigationItemData,
  NewsletterCampaignItem,
  PollItem,
  PollOptionData,
  PublicSubmissionItem,
  SpecialSeriesItem,
  StaticPageItem,
  TagItem,
  UrlRedirectItem,
} from "./news-types";
import { parseAllowedCategories, parseCustomPermissions } from "./permissions";
import { parseTokenScopes } from "./token-scopes";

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
  showInMasthead?: boolean;
  mastheadOrder?: number;
  ukwLevel?: string | null;
  ukwNumber?: string | null;
  totpEnabled?: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  expertClearances?: Array<{ expertId: string }>;
  _count?: {
    authoredArticles?: number;
    sessions?: number;
  };
}

interface RawExpert {
  id: string;
  slug: string;
  name: string;
  title: string;
  organization: string;
  expertise: string;
  avatarUrl: string | null;
  bio: string;
  clearanceMode?: string;
  active?: boolean;
  sortOrder?: number;
  createdAt?: Date;
  updatedAt?: Date;
  clearances?: Array<{
    editorId: string;
    editor?: {
      id: string;
      name: string;
      username: string;
      role: string;
      avatarUrl: string | null;
    } | null;
  }>;
  _count?: {
    articles?: number;
  };
}

interface RawAuthor {
  id: string;
  name: string;
  username?: string;
  desk: string;
  jobTitle: string;
  avatarUrl: string | null;
  bio: string | null;
  ukwLevel?: string | null;
}

interface RawCoAuthor {
  id: string;
  accountId: string;
  role: string;
  account?: RawAuthor | null;
}

interface RawCorrection {
  id: string;
  articleId: string;
  type: string;
  summary: string;
  linkedArticleId: string | null;
  createdAt: Date;
  linkedArticle?: { slug: string; title: string } | null;
  createdBy?: { name: string } | null;
}

interface RawArticle {
  id: string;
  slug: string;
  title: string;
  summary: string;
  content?: string;
  blocksJson?: string;
  category: string;
  categoryId?: string | null;
  categoryRef?: { slug: string; name: string } | null;
  format: string;
  status: string;
  isLead: boolean;
  isBreaking: boolean;
  coverImage: string | null;
  coverCaption: string | null;
  coverCredit: string | null;
  coverFocalX?: number;
  coverFocalY?: number;
  tagsJson: string;
  location: string;
  readMinutes: number;
  views: number;
  authorId: string;
  expertId?: string | null;
  reviewedById?: string | null;
  publishedAt: Date | null;
  scheduledAt?: Date | null;
  unpublishAt?: Date | null;
  deletedAt?: Date | null;
  isLiveBlog?: boolean;
  liveBlogStatus?: string;
  keyTakeawaysJson?: string;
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
  accessLevel?: string;
  lockedById?: string | null;
  lockedBy?: { name: string } | null;
  lockedAt?: Date | null;
  allowComments?: boolean;
  retractionReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
  author?: RawAuthor | null;
  expert?: RawExpert | null;
  reviewedBy?: RawAuthor | null;
  coAuthors?: RawCoAuthor[];
  corrections?: RawCorrection[];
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
    username: raw.username,
    desk: raw.desk,
    jobTitle: raw.jobTitle,
    avatarUrl: raw.avatarUrl ?? null,
    bio: raw.bio ?? null,
    ukwLevel: raw.ukwLevel ?? null,
  };
}

export function serializeExpertSummary(raw: RawExpert | null | undefined): ExpertSummary | null {
  if (!raw) return null;
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    title: raw.title ?? "",
    organization: raw.organization ?? "",
    expertise: raw.expertise ?? "",
    avatarUrl: raw.avatarUrl ?? null,
    bio: raw.bio ?? "",
    clearanceMode:
      raw.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED",
    active: raw.active ?? true,
  };
}

export function serializeExpertColumnist(raw: RawExpert): ExpertColumnistItem {
  const mode: ExpertClearanceMode =
    raw.clearanceMode === "ALL_CLEARED" ? "ALL_CLEARED" : "RESTRICTED";
  const clearedEditorIds = (raw.clearances ?? []).map((c) => c.editorId);
  const clearedEditors = (raw.clearances ?? [])
    .map((c) => c.editor)
    .filter((e): e is NonNullable<typeof e> => Boolean(e))
    .map((e) => ({
      id: e.id,
      name: e.name,
      username: e.username,
      role: e.role as EditorRole,
      avatarUrl: e.avatarUrl ?? null,
    }));

  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    title: raw.title ?? "",
    organization: raw.organization ?? "",
    expertise: raw.expertise ?? "",
    avatarUrl: raw.avatarUrl ?? null,
    bio: raw.bio ?? "",
    clearanceMode: mode,
    active: raw.active ?? true,
    sortOrder: raw.sortOrder ?? 100,
    articleCount: raw._count?.articles ?? 0,
    clearedEditorIds,
    clearedEditors,
    createdAt: raw.createdAt ? raw.createdAt.toISOString() : new Date().toISOString(),
    updatedAt: raw.updatedAt ? raw.updatedAt.toISOString() : new Date().toISOString(),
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
    clearedExpertIds: raw.expertClearances
      ? raw.expertClearances.map((c) => c.expertId)
      : undefined,
    showInMasthead: raw.showInMasthead ?? true,
    mastheadOrder: raw.mastheadOrder ?? 100,
    ukwLevel: raw.ukwLevel ?? null,
    ukwNumber: raw.ukwNumber ?? null,
    totpEnabled: raw.totpEnabled ?? false,
    lastLoginAt: raw.lastLoginAt ? raw.lastLoginAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
    articleCount: raw._count?.authoredArticles,
    activeSessionCount: raw._count?.sessions,
  };
}

function safeParseStringArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return parsed.filter((t): t is string => typeof t === "string" && t.trim().length > 0);
    }
  } catch {
    // Ignore
  }
  return [];
}

export function serializeArticle(raw: RawArticle): Article {
  const tags = safeParseStringArray(raw.tagsJson);
  const keyTakeaways = safeParseStringArray(raw.keyTakeawaysJson);
  const categoryName = raw.categoryRef?.name || raw.category || "Nasional";
  const categorySlug = raw.categoryRef?.slug || slugify(categoryName) || "nasional";

  const coAuthors: ArticleCoAuthorItem[] | undefined = raw.coAuthors?.map((c) => ({
    id: c.id,
    accountId: c.accountId,
    role: c.role as ArticleCoAuthorItem["role"],
    account: serializeAuthorSummary(c.account),
  }));

  const corrections: ArticleCorrectionItem[] | undefined = raw.corrections?.map((c) => ({
    id: c.id,
    articleId: c.articleId,
    type: c.type as ArticleCorrectionItem["type"],
    summary: c.summary,
    linkedArticleId: c.linkedArticleId,
    linkedArticleSlug: c.linkedArticle?.slug ?? null,
    linkedArticleTitle: c.linkedArticle?.title ?? null,
    createdByName: c.createdBy?.name ?? null,
    createdAt: c.createdAt.toISOString(),
  }));

  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    summary: raw.summary,
    content: raw.content ?? "",
    blocks:
      raw.blocksJson !== undefined || raw.content !== undefined
        ? parseBlocksJson(raw.blocksJson ?? "[]", raw.content ?? "")
        : [],
    bodyLoaded: raw.blocksJson !== undefined || raw.content !== undefined,
    category: categoryName,
    categoryId: raw.categoryId ?? null,
    categorySlug,
    format: raw.format as ArticleFormat,
    status: raw.status as ArticleStatus,
    isLead: raw.isLead,
    isBreaking: raw.isBreaking,
    coverImage: raw.expertId && !raw.coverImage ? "" : normalizeCoverImageUrl(raw.coverImage),
    coverCaption: raw.coverCaption ?? "",
    coverCredit: raw.coverCredit ?? "BRH Indonesia",
    coverFocalX: raw.coverFocalX ?? 50,
    coverFocalY: raw.coverFocalY ?? 50,
    tags,
    location: raw.location || "Jakarta",
    readMinutes: raw.readMinutes || 1,
    views: raw.views || 0,
    authorId: raw.authorId,
    author: serializeAuthorSummary(raw.author),
    expertId: raw.expertId ?? null,
    expert: serializeExpertSummary(raw.expert),
    reviewedById: raw.reviewedById ?? null,
    reviewedBy: serializeAuthorSummary(raw.reviewedBy) ?? null,
    coAuthors,
    corrections,
    publishedAt: raw.publishedAt ? raw.publishedAt.toISOString() : null,
    scheduledAt: raw.scheduledAt ? raw.scheduledAt.toISOString() : null,
    unpublishAt: raw.unpublishAt ? raw.unpublishAt.toISOString() : null,
    deletedAt: raw.deletedAt ? raw.deletedAt.toISOString() : null,
    isLiveBlog: raw.isLiveBlog ?? false,
    liveBlogStatus: (raw.liveBlogStatus === "ENDED" ? "ENDED" : "LIVE"),
    keyTakeaways,
    audioUrl: raw.audioUrl ?? null,
    audioDurationSec: raw.audioDurationSec ?? null,
    aiDisclosure: raw.aiDisclosure ?? null,
    seoTitle: raw.seoTitle ?? null,
    seoDescription: raw.seoDescription ?? null,
    ogImage: raw.ogImage ?? null,
    canonicalUrl: raw.canonicalUrl ?? null,
    noIndex: raw.noIndex ?? false,
    headlineVariantB: raw.headlineVariantB ?? null,
    isSponsored: raw.isSponsored ?? false,
    sponsorName: raw.sponsorName ?? null,
    sponsorUrl: raw.sponsorUrl ?? null,
    accessLevel: (raw.accessLevel === "REGISTERED" || raw.accessLevel === "SUPPORTER" ? raw.accessLevel : "FREE"),
    lockedById: raw.lockedById ?? null,
    lockedByName: raw.lockedBy?.name ?? null,
    lockedAt: raw.lockedAt ? raw.lockedAt.toISOString() : null,
    allowComments: raw.allowComments ?? true,
    retractionReason: raw.retractionReason ?? null,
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

export function serializeCategory(raw: {
  id: string;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
  coverImage: string | null;
  layoutMode: string;
  parentId: string | null;
  leadEditorId: string | null;
  showInNav: boolean;
  sortOrder: number;
  active: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  leadEditor?: { name: string } | null;
  _count?: { articles?: number };
}): CategoryItem {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    description: raw.description,
    accentColor: raw.accentColor || "#bf091c",
    coverImage: raw.coverImage,
    layoutMode: raw.layoutMode === "LIST" || raw.layoutMode === "GALLERY" ? raw.layoutMode : "BROADSHEET",
    parentId: raw.parentId,
    leadEditorId: raw.leadEditorId,
    leadEditorName: raw.leadEditor?.name ?? null,
    showInNav: raw.showInNav,
    sortOrder: raw.sortOrder,
    active: raw.active,
    seoTitle: raw.seoTitle,
    seoDescription: raw.seoDescription,
    articleCount: raw._count?.articles ?? 0,
  };
}

export function serializeTag(raw: {
  id: string;
  slug: string;
  name: string;
  description: string;
  bannerImage: string | null;
  isTrending: boolean;
  sortOrder: number;
  _count?: { articles?: number };
}): TagItem {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    description: raw.description,
    bannerImage: raw.bannerImage,
    isTrending: raw.isTrending,
    sortOrder: raw.sortOrder,
    articleCount: raw._count?.articles ?? 0,
  };
}

export function serializeSpecialSeries(raw: {
  id: string;
  slug: string;
  title: string;
  summary: string;
  coverImage: string | null;
  accentColor: string;
  showOnHome: boolean;
  active: boolean;
  _count?: { articles?: number };
  articles?: Array<{
    id: string;
    articleId: string;
    sortOrder: number;
    chapterLabel: string | null;
    article?: RawArticle;
  }>;
}): SpecialSeriesItem {
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    summary: raw.summary,
    coverImage: raw.coverImage,
    accentColor: raw.accentColor,
    showOnHome: raw.showOnHome,
    active: raw.active,
    articleCount: raw._count?.articles ?? raw.articles?.length ?? 0,
    articles: raw.articles?.map((a) => ({
      id: a.id,
      articleId: a.articleId,
      sortOrder: a.sortOrder,
      chapterLabel: a.chapterLabel,
      article: a.article ? serializeArticle(a.article) : undefined,
    })),
  };
}

export function serializeMediaAsset(raw: {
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
  licenseType: string;
  licenseExpiresAt: Date | null;
  folder: string;
  createdAt: Date;
  uploadedBy?: { name: string } | null;
}): MediaAssetItem {
  return {
    id: raw.id,
    r2Key: raw.r2Key,
    url: raw.url,
    originalName: raw.originalName,
    mimeType: raw.mimeType,
    kind: raw.kind,
    width: raw.width,
    height: raw.height,
    sizeBytes: raw.sizeBytes,
    focalX: raw.focalX,
    focalY: raw.focalY,
    altText: raw.altText,
    caption: raw.caption,
    credit: raw.credit,
    licenseType: (["ORIGINAL", "AGENCY", "CONTRIBUTOR", "PUBLIC_DOMAIN"].includes(raw.licenseType)
      ? raw.licenseType
      : "ORIGINAL") as MediaAssetItem["licenseType"],
    licenseExpiresAt: raw.licenseExpiresAt ? raw.licenseExpiresAt.toISOString() : null,
    folder: raw.folder,
    uploadedByName: raw.uploadedBy?.name ?? null,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeHomepageLayout(raw: {
  id: string;
  name: string;
  status: string;
  preset: string;
  sectionsJson: string;
  breakingConfigJson: string;
  announcementConfigJson: string;
  publishedBy?: { name: string } | null;
  publishedAt: Date | null;
  updatedAt: Date;
}): HomepageLayoutData {
  let sections: HomepageSection[] = [];
  let breakingConfig = { enabled: true, mode: "AUTO" as const, customText: "", customHref: "", expiresAt: null as string | null };
  let announcementConfig = { enabled: false, text: "", href: "", tone: "neutral" as const, expiresAt: null as string | null };
  try {
    const parsed = JSON.parse(raw.sectionsJson);
    if (Array.isArray(parsed)) sections = parsed as HomepageSection[];
  } catch {}
  try {
    const parsed = JSON.parse(raw.breakingConfigJson);
    if (parsed && typeof parsed === "object") breakingConfig = { ...breakingConfig, ...parsed };
  } catch {}
  try {
    const parsed = JSON.parse(raw.announcementConfigJson);
    if (parsed && typeof parsed === "object") announcementConfig = { ...announcementConfig, ...parsed };
  } catch {}

  return {
    id: raw.id,
    name: raw.name,
    status: (raw.status === "PUBLISHED" || raw.status === "HISTORY" ? raw.status : "DRAFT"),
    preset: (["BROADSHEET", "BREAKING", "SPECIAL", "WEEKEND"].includes(raw.preset)
      ? raw.preset
      : "BROADSHEET") as HomepagePreset,
    sections,
    breakingConfig,
    announcementConfig,
    publishedByName: raw.publishedBy?.name ?? null,
    publishedAt: raw.publishedAt ? raw.publishedAt.toISOString() : null,
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export function serializeNavigationItem(raw: {
  id: string;
  menuLocation: string;
  label: string;
  href: string;
  targetType: string;
  targetSlug: string | null;
  parentId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
}): NavigationItemData {
  return {
    id: raw.id,
    menuLocation: raw.menuLocation as NavigationItemData["menuLocation"],
    label: raw.label,
    href: raw.href,
    targetType: raw.targetType as NavigationItemData["targetType"],
    targetSlug: raw.targetSlug,
    parentId: raw.parentId,
    sortOrder: raw.sortOrder,
    openInNewTab: raw.openInNewTab,
    active: raw.active,
  };
}

export function serializeStaticPage(raw: {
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
  updatedAt: Date;
}): StaticPageItem {
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    summary: raw.summary,
    contentHtml: raw.contentHtml,
    seoTitle: raw.seoTitle,
    seoDescription: raw.seoDescription,
    showInFooter: raw.showInFooter,
    published: raw.published,
    isSystem: raw.isSystem,
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export function serializeRedirect(raw: {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  hitCount: number;
  isAutoGenerated: boolean;
  note: string;
  createdAt: Date;
}): UrlRedirectItem {
  return {
    id: raw.id,
    fromPath: raw.fromPath,
    toPath: raw.toPath,
    statusCode: raw.statusCode,
    hitCount: raw.hitCount,
    isAutoGenerated: raw.isAutoGenerated,
    note: raw.note,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeRevision(raw: {
  id: string;
  articleId: string;
  versionNumber: number;
  title: string;
  summary: string;
  blocksJson?: string | null;
  category: string;
  status: string;
  changeNote: string | null;
  editor?: { name: string } | null;
  createdAt: Date;
}): ArticleRevisionItem {
  return {
    id: raw.id,
    articleId: raw.articleId,
    versionNumber: raw.versionNumber,
    title: raw.title,
    summary: raw.summary,
    blocks: raw.blocksJson ? parseBlocksJson(raw.blocksJson) : [],
    category: raw.category,
    status: raw.status,
    changeNote: raw.changeNote,
    editorName: raw.editor?.name ?? null,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeLiveEntry(raw: {
  id: string;
  articleId: string;
  authorId: string;
  title: string;
  content: string;
  blocksJson: string;
  status: string;
  isPinned: boolean;
  createdAt: Date;
  updatedAt: Date;
  author?: RawAuthor | null;
}): LiveBlogEntryItem {
  return {
    id: raw.id,
    articleId: raw.articleId,
    authorId: raw.authorId,
    author: serializeAuthorSummary(raw.author),
    title: raw.title,
    content: raw.content,
    blocks: parseBlocksJson(raw.blocksJson),
    status: raw.status === "PENDING" ? "PENDING" : "PUBLISHED",
    isPinned: raw.isPinned,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export function serializeComment(raw: {
  id: string;
  articleId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  status: string;
  parentId: string | null;
  createdAt: Date;
  article?: { title: string; slug: string } | null;
}): CommentItem {
  return {
    id: raw.id,
    articleId: raw.articleId,
    articleTitle: raw.article?.title,
    articleSlug: raw.article?.slug,
    authorName: raw.authorName,
    authorEmail: raw.authorEmail,
    body: raw.body,
    status: raw.status as CommentItem["status"],
    parentId: raw.parentId,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializePoll(
  raw: {
    id: string;
    question: string;
    optionsJson: string;
    active: boolean;
    closesAt: Date | null;
    createdAt: Date;
    votes?: Array<{ optionId: string }>;
  },
  userVotedOptionId?: string | null,
): PollItem {
  let baseOptions: Array<{ id: string; label: string }> = [];
  try {
    const parsed = JSON.parse(raw.optionsJson);
    if (Array.isArray(parsed)) {
      baseOptions = parsed.filter(
        (o): o is { id: string; label: string } =>
          Boolean(o && typeof o.id === "string" && typeof o.label === "string"),
      );
    }
  } catch {}
  const voteCounts = new Map<string, number>();
  for (const v of raw.votes ?? []) {
    voteCounts.set(v.optionId, (voteCounts.get(v.optionId) ?? 0) + 1);
  }
  const options: PollOptionData[] = baseOptions.map((o) => ({
    id: o.id,
    label: o.label,
    votes: voteCounts.get(o.id) ?? 0,
  }));
  const totalVotes = (raw.votes ?? []).length;

  return {
    id: raw.id,
    question: raw.question,
    options,
    totalVotes,
    active: raw.active,
    closesAt: raw.closesAt ? raw.closesAt.toISOString() : null,
    userVotedOptionId: userVotedOptionId ?? null,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeSubmission(raw: {
  id: string;
  type: string;
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  subject: string;
  message: string;
  articleUrl: string | null;
  attachmentUrl: string | null;
  status: string;
  assignedToId: string | null;
  assignedTo?: { name: string } | null;
  resolutionNote: string | null;
  createdAt: Date;
}): PublicSubmissionItem {
  return {
    id: raw.id,
    type: raw.type as PublicSubmissionItem["type"],
    name: raw.name,
    email: raw.email,
    phone: raw.phone,
    organization: raw.organization,
    subject: raw.subject,
    message: raw.message,
    articleUrl: raw.articleUrl,
    attachmentUrl: raw.attachmentUrl,
    status: raw.status as PublicSubmissionItem["status"],
    assignedToId: raw.assignedToId,
    assignedToName: raw.assignedTo?.name ?? null,
    resolutionNote: raw.resolutionNote,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeNewsletterCampaign(raw: {
  id: string;
  subject: string;
  previewText: string;
  introHtml: string;
  articleIdsJson: string;
  channel: string;
  status: string;
  scheduledAt: Date | null;
  sentAt: Date | null;
  recipientCount: number;
  createdAt: Date;
}): NewsletterCampaignItem {
  return {
    id: raw.id,
    subject: raw.subject,
    previewText: raw.previewText,
    introHtml: raw.introHtml,
    articleIds: safeParseStringArray(raw.articleIdsJson),
    channel: raw.channel,
    status: raw.status as NewsletterCampaignItem["status"],
    scheduledAt: raw.scheduledAt ? raw.scheduledAt.toISOString() : null,
    sentAt: raw.sentAt ? raw.sentAt.toISOString() : null,
    recipientCount: raw.recipientCount,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeAdCampaign(raw: {
  id: string;
  slotId: string;
  slot?: { code: string; name: string } | null;
  name: string;
  advertiser: string;
  kind: string;
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
  targetUrl: string | null;
  altText: string;
  programmaticUnitId: string | null;
  targetCategoriesJson: string;
  startAt: Date | null;
  endAt: Date | null;
  active: boolean;
  impressions: number;
  clicks: number;
  createdAt: Date;
}): AdCampaignItem {
  return {
    id: raw.id,
    slotId: raw.slotId,
    slotCode: raw.slot?.code,
    slotName: raw.slot?.name,
    name: raw.name,
    advertiser: raw.advertiser,
    kind: raw.kind as AdCampaignItem["kind"],
    desktopImageUrl: raw.desktopImageUrl,
    mobileImageUrl: raw.mobileImageUrl,
    targetUrl: raw.targetUrl,
    altText: raw.altText,
    programmaticUnitId: raw.programmaticUnitId,
    targetCategories: safeParseStringArray(raw.targetCategoriesJson),
    startAt: raw.startAt ? raw.startAt.toISOString() : null,
    endAt: raw.endAt ? raw.endAt.toISOString() : null,
    active: raw.active,
    impressions: raw.impressions,
    clicks: raw.clicks,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeAdSlot(raw: {
  id: string;
  code: string;
  name: string;
  placement: string;
  afterParagraph: number;
  enabledDesktop: boolean;
  enabledMobile: boolean;
  active: boolean;
  campaigns?: Parameters<typeof serializeAdCampaign>[0][];
}): AdSlotItem {
  return {
    id: raw.id,
    code: raw.code,
    name: raw.name,
    placement: raw.placement as AdSlotItem["placement"],
    afterParagraph: raw.afterParagraph,
    enabledDesktop: raw.enabledDesktop,
    enabledMobile: raw.enabledMobile,
    active: raw.active,
    campaigns: raw.campaigns?.map(serializeAdCampaign),
  };
}

export function serializeAssignment(raw: {
  id: string;
  title: string;
  brief: string;
  category: string;
  status: string;
  priority: string;
  dueDate: Date | null;
  assigneeId: string | null;
  assignee?: { name: string } | null;
  createdBy?: { name: string } | null;
  linkedArticleId: string | null;
  linkedArticle?: { title: string } | null;
  createdAt: Date;
}): EditorialAssignmentItem {
  return {
    id: raw.id,
    title: raw.title,
    brief: raw.brief,
    category: raw.category,
    status: raw.status as EditorialAssignmentItem["status"],
    priority: raw.priority as EditorialAssignmentItem["priority"],
    dueDate: raw.dueDate ? raw.dueDate.toISOString() : null,
    assigneeId: raw.assigneeId,
    assigneeName: raw.assignee?.name ?? null,
    createdByName: raw.createdBy?.name ?? null,
    linkedArticleId: raw.linkedArticleId,
    linkedArticleTitle: raw.linkedArticle?.title ?? null,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeApiToken(raw: {
  id: string;
  name: string;
  prefix: string;
  accountId: string;
  preset: string | null;
  scopesJson: string;
  isAgent: boolean;
  agentName: string | null;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  account?: { id: string; name: string; username: string; role: string } | null;
}): ApiTokenItem {
  const now = Date.now();
  const status: ApiTokenItem["status"] = raw.revokedAt
    ? "REVOKED"
    : raw.expiresAt && raw.expiresAt.getTime() <= now
      ? "EXPIRED"
      : "ACTIVE";

  return {
    id: raw.id,
    name: raw.name,
    prefix: raw.prefix,
    accountId: raw.accountId,
    accountName: raw.account?.name ?? "Tidak diketahui",
    accountUsername: raw.account?.username ?? "",
    accountRole: (raw.account?.role ?? "REPORTER") as EditorRole,
    preset: raw.preset ?? null,
    scopes: parseTokenScopes(raw.scopesJson),
    isAgent: raw.isAgent,
    agentName: raw.agentName ?? null,
    expiresAt: raw.expiresAt ? raw.expiresAt.toISOString() : null,
    lastUsedAt: raw.lastUsedAt ? raw.lastUsedAt.toISOString() : null,
    revokedAt: raw.revokedAt ? raw.revokedAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
    status,
  };
}

export function serializeAuditLog(raw: {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  detailJson?: string | null;
  ipAddress: string | null;
  createdAt: Date;
}): AuditLogItem {
  let detail: Record<string, unknown> | undefined;
  if (raw.detailJson) {
    try {
      const parsed = JSON.parse(raw.detailJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        detail = parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return {
    id: raw.id,
    actorId: raw.actorId,
    actorName: raw.actorName,
    action: raw.action,
    entityType: raw.entityType,
    entityId: raw.entityId,
    summary: raw.summary,
    ...(detail && Object.keys(detail).length > 0 ? { detail } : {}),
    ipAddress: raw.ipAddress,
    createdAt: raw.createdAt.toISOString(),
  };
}

export function serializeExperiment(raw: {
  id: string;
  articleId: string;
  variantA: string;
  variantB: string;
  impressionsA: number;
  clicksA: number;
  impressionsB: number;
  clicksB: number;
  status: string;
  winner: string | null;
  startedAt: Date;
  endedAt: Date | null;
  article?: { title: string; slug: string } | null;
}): HeadlineExperimentItem {
  return {
    id: raw.id,
    articleId: raw.articleId,
    articleTitle: raw.article?.title,
    articleSlug: raw.article?.slug,
    variantA: raw.variantA,
    variantB: raw.variantB,
    impressionsA: raw.impressionsA,
    clicksA: raw.clicksA,
    impressionsB: raw.impressionsB,
    clicksB: raw.clicksB,
    status: raw.status === "COMPLETED" ? "COMPLETED" : "RUNNING",
    winner: raw.winner,
    startedAt: raw.startedAt.toISOString(),
    endedAt: raw.endedAt ? raw.endedAt.toISOString() : null,
  };
}
