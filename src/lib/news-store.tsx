"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import type {
  Article,
  ArticleFormat,
  ArticleStatus,
  EditorAccount,
  EditorRole,
  EditorialNote,
  NewsCategory,
} from "./news-types";
import {
  SEED_ACCOUNTS,
  SEED_ARTICLES,
  SEED_BRIEFING,
  SEED_NOTES,
} from "./seed-data";
import {
  canDeleteSpecificArticle,
  canEditArticle,
  getPermissions,
} from "./permissions";
import { estimateReadMinutes, slugify } from "./format";

const STORAGE_KEY = "brhid.newsroom.prototype.v1";

interface PersistedState {
  articles: Article[];
  accounts: EditorAccount[];
  notes: EditorialNote[];
  activeAccountId: string;
}

export interface ArticleInput {
  id?: string;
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
  authorId: string;
}

export interface NewAccountInput {
  name: string;
  email: string;
  role: EditorRole;
  desk: string;
  jobTitle: string;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface NewsroomContextValue {
  articles: Article[];
  accounts: EditorAccount[];
  notes: EditorialNote[];
  briefing: typeof SEED_BRIEFING;
  activeAccount: EditorAccount;
  switchAccount: (accountId: string) => void;
  getAccountById: (accountId: string | null) => EditorAccount | undefined;
  saveArticle: (input: ArticleInput) => ActionResult<Article>;
  transitionStatus: (articleId: string, nextStatus: ArticleStatus) => ActionResult<Article>;
  deleteArticle: (articleId: string) => ActionResult;
  addNote: (articleId: string, message: string) => ActionResult<EditorialNote>;
  createAccount: (input: NewAccountInput) => ActionResult<EditorAccount>;
  updateAccountRole: (accountId: string, role: EditorRole) => ActionResult;
  toggleAccountActive: (accountId: string) => ActionResult;
  resetPrototypeData: () => void;
}

const SERVER_SNAPSHOT: PersistedState = {
  articles: SEED_ARTICLES,
  accounts: SEED_ACCOUNTS,
  notes: SEED_NOTES,
  activeAccountId: SEED_ACCOUNTS[0].id,
};

let clientState: PersistedState | null = null;
const listeners = new Set<() => void>();

function normalizeCoverImage(src: string): string {
  if (src.startsWith("/images/news/")) {
    return `/api/media/placeholders/${src.slice("/images/news/".length)}`;
  }
  return src;
}

function readFromStorage(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SERVER_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (
      !Array.isArray(parsed.articles) ||
      !Array.isArray(parsed.accounts) ||
      parsed.accounts.length === 0
    ) {
      return SERVER_SNAPSHOT;
    }
    const activeAccountId =
      typeof parsed.activeAccountId === "string" &&
      parsed.accounts.some((acc) => acc.id === parsed.activeAccountId)
        ? parsed.activeAccountId
        : parsed.accounts[0].id;
    return {
      articles: parsed.articles.map((item) => ({
        ...item,
        coverImage:
          typeof item.coverImage === "string"
            ? normalizeCoverImage(item.coverImage)
            : "/api/media/placeholders/jakarta-transit.jpg",
      })),
      accounts: parsed.accounts,
      notes: Array.isArray(parsed.notes) ? parsed.notes : SEED_NOTES,
      activeAccountId,
    };
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function getClientSnapshot(): PersistedState {
  if (clientState === null) {
    clientState = readFromStorage();
  }
  return clientState;
}

function getServerSnapshot(): PersistedState {
  return SERVER_SNAPSHOT;
}

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function updateStore(updater: (prev: PersistedState) => PersistedState) {
  const current = getClientSnapshot();
  const next = updater(current);
  if (next === current) return;
  clientState = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in prototype mode
  }
  emitChange();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      clientState = readFromStorage();
      emitChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const NewsroomContext = createContext<NewsroomContextValue | null>(null);

export function NewsroomProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const activeAccount = useMemo(() => {
    return (
      state.accounts.find((acc) => acc.id === state.activeAccountId) ??
      state.accounts[0]
    );
  }, [state.accounts, state.activeAccountId]);

  const getAccountById = useCallback(
    (accountId: string | null) => {
      if (!accountId) return undefined;
      return state.accounts.find((acc) => acc.id === accountId);
    },
    [state.accounts],
  );

  const switchAccount = useCallback((accountId: string) => {
    updateStore((prev) => {
      const target = prev.accounts.find((acc) => acc.id === accountId && acc.active);
      if (!target) return prev;
      return { ...prev, activeAccountId: target.id };
    });
  }, []);

  const saveArticle = useCallback(
    (input: ArticleInput): ActionResult<Article> => {
      const perms = getPermissions(activeAccount);
      const title = input.title.trim();
      const summary = input.summary.trim();
      const content = input.content.trim();

      if (title.length < 8) {
        return { ok: false, error: "Judul berita minimal 8 karakter." };
      }
      if (summary.length < 12) {
        return { ok: false, error: "Ringkasan berita minimal 12 karakter." };
      }
      if (content.length < 24) {
        return { ok: false, error: "Isi berita minimal 24 karakter." };
      }

      const existing = input.id
        ? state.articles.find((item) => item.id === input.id)
        : undefined;

      if (existing && !canEditArticle(activeAccount, existing)) {
        return {
          ok: false,
          error: "Akun Anda tidak memiliki izin menyunting naskah ini.",
        };
      }

      let nextStatus = input.status;
      if ((nextStatus === "PUBLISHED" || nextStatus === "ARCHIVED") && !perms.canPublish) {
        nextStatus = "IN_REVIEW";
      }

      const now = new Date().toISOString();
      const baseSlug = slugify(title) || `berita-${Date.now()}`;
      const isSlugTaken = (candidate: string) =>
        state.articles.some((a) => a.slug === candidate && a.id !== existing?.id);

      let slug = existing?.slug ?? baseSlug;
      if (!existing) {
        let suffix = 2;
        while (isSlugTaken(slug)) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }
      }

      const resolvedAuthorId = perms.canAssignAuthor
        ? input.authorId || activeAccount.id
        : existing?.authorId ?? activeAccount.id;

      const resolvedIsLead = perms.canSetPlacement
        ? input.isLead && nextStatus === "PUBLISHED"
        : existing?.isLead ?? false;

      const resolvedIsBreaking = perms.canSetPlacement
        ? input.isBreaking && nextStatus === "PUBLISHED"
        : existing?.isBreaking ?? false;

      const saved: Article = {
        id: existing?.id ?? `art-${Date.now()}`,
        slug,
        title,
        summary,
        content,
        category: input.category,
        format: input.format,
        status: nextStatus,
        isLead: resolvedIsLead,
        isBreaking: resolvedIsBreaking,
        coverImage: input.coverImage || "/api/media/placeholders/jakarta-transit.jpg",
        coverCaption: input.coverCaption.trim() || title,
        coverCredit: input.coverCredit.trim() || "BRH Indonesia",
        tags: input.tags.filter(Boolean).slice(0, 6),
        location: input.location.trim() || "Jakarta",
        readMinutes: estimateReadMinutes(content),
        views: existing?.views ?? 0,
        authorId: resolvedAuthorId,
        reviewedById:
          nextStatus === "PUBLISHED"
            ? activeAccount.id
            : existing?.reviewedById ?? null,
        publishedAt:
          nextStatus === "PUBLISHED"
            ? existing?.publishedAt ?? now
            : existing?.publishedAt ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      updateStore((prev) => {
        const cleaned = prev.articles.map((item) => {
          if (item.id === saved.id) return saved;
          return {
            ...item,
            isLead: saved.isLead ? false : item.isLead,
            isBreaking: saved.isBreaking ? false : item.isBreaking,
          };
        });
        const articles = existing ? cleaned : [saved, ...cleaned];
        return { ...prev, articles };
      });

      return { ok: true, data: saved };
    },
    [activeAccount, state.articles],
  );

  const transitionStatus = useCallback(
    (articleId: string, nextStatus: ArticleStatus): ActionResult<Article> => {
      const target = state.articles.find((item) => item.id === articleId);
      if (!target) return { ok: false, error: "Artikel tidak ditemukan." };

      const perms = getPermissions(activeAccount);
      if (nextStatus === "PUBLISHED" && !perms.canPublish) {
        return {
          ok: false,
          error: "Hanya Redaktur Pelaksana atau Pemimpin Redaksi yang dapat menerbitkan berita.",
        };
      }
      if (nextStatus === "ARCHIVED" && !perms.canArchive) {
        return {
          ok: false,
          error: "Hanya Redaktur Pelaksana atau Pemimpin Redaksi yang dapat mengarsipkan berita.",
        };
      }
      if (!canEditArticle(activeAccount, target) && !perms.canPublish) {
        return {
          ok: false,
          error: "Akun Anda tidak memiliki izin mengubah status naskah ini.",
        };
      }

      const now = new Date().toISOString();
      const updated: Article = {
        ...target,
        status: nextStatus,
        isLead: nextStatus === "PUBLISHED" ? target.isLead : false,
        isBreaking: nextStatus === "PUBLISHED" ? target.isBreaking : false,
        reviewedById: nextStatus === "PUBLISHED" ? activeAccount.id : target.reviewedById,
        publishedAt: nextStatus === "PUBLISHED" ? target.publishedAt ?? now : target.publishedAt,
        updatedAt: now,
      };

      updateStore((prev) => ({
        ...prev,
        articles: prev.articles.map((item) => (item.id === articleId ? updated : item)),
      }));

      return { ok: true, data: updated };
    },
    [activeAccount, state.articles],
  );

  const deleteArticle = useCallback(
    (articleId: string): ActionResult => {
      const target = state.articles.find((item) => item.id === articleId);
      if (!target) return { ok: false, error: "Artikel tidak ditemukan." };
      if (!canDeleteSpecificArticle(activeAccount, target)) {
        return {
          ok: false,
          error: "Anda hanya dapat menghapus draf milik sendiri atau memiliki peran Pemimpin Redaksi.",
        };
      }
      updateStore((prev) => ({
        ...prev,
        articles: prev.articles.filter((item) => item.id !== articleId),
        notes: prev.notes.filter((note) => note.articleId !== articleId),
      }));
      return { ok: true };
    },
    [activeAccount, state.articles],
  );

  const addNote = useCallback(
    (articleId: string, message: string): ActionResult<EditorialNote> => {
      const trimmed = message.trim();
      if (!trimmed) return { ok: false, error: "Catatan tidak boleh kosong." };
      const note: EditorialNote = {
        id: `note-${Date.now()}`,
        articleId,
        authorId: activeAccount.id,
        message: trimmed,
        createdAt: new Date().toISOString(),
      };
      updateStore((prev) => ({
        ...prev,
        notes: [...prev.notes, note],
      }));
      return { ok: true, data: note };
    },
    [activeAccount.id],
  );

  const createAccount = useCallback(
    (input: NewAccountInput): ActionResult<EditorAccount> => {
      const perms = getPermissions(activeAccount);
      if (!perms.canManageAccounts) {
        return {
          ok: false,
          error: "Hanya Pemimpin Redaksi yang dapat menambahkan akun editor.",
        };
      }

      const name = input.name.trim();
      const email = input.email.trim().toLowerCase();
      if (name.length < 3) {
        return { ok: false, error: "Nama editor minimal 3 karakter." };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: "Masukkan alamat email yang valid." };
      }
      if (state.accounts.some((acc) => acc.email.toLowerCase() === email)) {
        return { ok: false, error: "Email tersebut sudah terdaftar pada akun lain." };
      }

      const created: EditorAccount = {
        id: `ed-${Date.now()}`,
        name,
        email,
        role: input.role,
        desk: input.desk.trim() || "Nasional",
        jobTitle: input.jobTitle.trim() || "Editor Desk",
        active: true,
        createdAt: new Date().toISOString(),
      };

      updateStore((prev) => ({
        ...prev,
        accounts: [...prev.accounts, created],
      }));

      return { ok: true, data: created };
    },
    [activeAccount, state.accounts],
  );

  const updateAccountRole = useCallback(
    (accountId: string, role: EditorRole): ActionResult => {
      if (!getPermissions(activeAccount).canManageAccounts) {
        return { ok: false, error: "Hanya Pemimpin Redaksi yang dapat mengubah peran." };
      }
      if (accountId === activeAccount.id && role !== "CHIEF_EDITOR") {
        const otherChief = state.accounts.some(
          (acc) => acc.id !== accountId && acc.role === "CHIEF_EDITOR" && acc.active,
        );
        if (!otherChief) {
          return {
            ok: false,
            error: "Harus ada minimal satu Pemimpin Redaksi yang aktif.",
          };
        }
      }
      updateStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === accountId ? { ...acc, role } : acc,
        ),
      }));
      return { ok: true };
    },
    [activeAccount, state.accounts],
  );

  const toggleAccountActive = useCallback(
    (accountId: string): ActionResult => {
      if (!getPermissions(activeAccount).canManageAccounts) {
        return { ok: false, error: "Hanya Pemimpin Redaksi yang dapat mengubah status akun." };
      }
      if (accountId === activeAccount.id) {
        return { ok: false, error: "Tidak dapat menonaktifkan akun yang sedang Anda gunakan." };
      }
      updateStore((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === accountId ? { ...acc, active: !acc.active } : acc,
        ),
      }));
      return { ok: true };
    },
    [activeAccount],
  );

  const resetPrototypeData = useCallback(() => {
    clientState = SERVER_SNAPSHOT;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    emitChange();
  }, []);

  const value = useMemo<NewsroomContextValue>(
    () => ({
      articles: state.articles,
      accounts: state.accounts,
      notes: state.notes,
      briefing: SEED_BRIEFING,
      activeAccount,
      switchAccount,
      getAccountById,
      saveArticle,
      transitionStatus,
      deleteArticle,
      addNote,
      createAccount,
      updateAccountRole,
      toggleAccountActive,
      resetPrototypeData,
    }),
    [
      state.articles,
      state.accounts,
      state.notes,
      activeAccount,
      switchAccount,
      getAccountById,
      saveArticle,
      transitionStatus,
      deleteArticle,
      addNote,
      createAccount,
      updateAccountRole,
      toggleAccountActive,
      resetPrototypeData,
    ],
  );

  return <NewsroomContext.Provider value={value}>{children}</NewsroomContext.Provider>;
}

export function useNewsroom() {
  const ctx = useContext(NewsroomContext);
  if (!ctx) {
    throw new Error("useNewsroom harus dipanggil di dalam NewsroomProvider.");
  }
  return ctx;
}
