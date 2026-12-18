import type { Article } from "../../../src/lib/news-types.js";
import type { BrhidClient } from "../client.js";
import { articleToSavePayload } from "./markdown-codec.js";

export interface FieldDiff {
  field: string;
  before: unknown;
  after: unknown;
}

const DIFF_FIELDS = [
  "title",
  "summary",
  "category",
  "format",
  "status",
  "slug",
  "location",
  "coverImage",
  "coverCaption",
  "coverCredit",
  "tags",
  "keyTakeaways",
  "seoTitle",
  "seoDescription",
  "aiDisclosure",
  "expertId",
  "scheduledAt",
  "isLead",
  "isBreaking",
  "isLiveBlog",
  "liveBlogStatus",
];

export function computeArticleDiff(
  remote: Article,
  nextPayload: Record<string, unknown>,
): { changed: boolean; fields: FieldDiff[]; blockCountBefore: number; blockCountAfter: number; blocksChanged: boolean } {
  const base = articleToSavePayload(remote);
  const fields: FieldDiff[] = [];

  for (const key of DIFF_FIELDS) {
    const a = base[key];
    const b = nextPayload[key];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
      fields.push({ field: key, before: a ?? null, after: b ?? null });
    }
  }

  const beforeBlocks = Array.isArray(base.blocks) ? base.blocks : [];
  const afterBlocks = Array.isArray(nextPayload.blocks) ? nextPayload.blocks : [];
  const stripIds = (arr: unknown[]) =>
    arr.map((item) => {
      if (!item || typeof item !== "object") return item;
      const { id: _id, ...rest } = item as Record<string, unknown>;
      void _id;
      return rest;
    });
  const blocksChanged = JSON.stringify(stripIds(beforeBlocks)) !== JSON.stringify(stripIds(afterBlocks));

  return {
    changed: fields.length > 0 || blocksChanged,
    fields,
    blockCountBefore: beforeBlocks.length,
    blockCountAfter: afterBlocks.length,
    blocksChanged,
  };
}

export async function withArticleLock<T>(
  client: BrhidClient,
  articleId: string,
  options: { forceLock?: boolean; skipLock?: boolean },
  fn: () => Promise<T>,
): Promise<T> {
  if (options.skipLock) {
    return fn();
  }

  let acquired = false;
  try {
    await client.request(`/api/articles/${encodeURIComponent(articleId)}`, {
      method: "PATCH",
      body: { lockAction: options.forceLock ? "force_lock" : "lock" },
    });
    acquired = true;
    return await fn();
  } finally {
    if (acquired) {
      await client
        .request(`/api/articles/${encodeURIComponent(articleId)}`, {
          method: "PATCH",
          body: { lockAction: "unlock" },
        })
        .catch(() => {});
    }
  }
}
