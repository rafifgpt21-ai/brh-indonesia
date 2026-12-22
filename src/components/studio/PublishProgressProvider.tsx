"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { SmartLink as Link } from "@/components/SmartLink";
import type { Article } from "@/lib/news-types";
import {
  IconAlertCircle,
  IconArrowUpRight,
  IconCheckCircle,
  IconClose,
  IconRotateCcw,
  IconUpload,
} from "@/components/Icons";
import { invalidateStudioCache } from "./studioDataCache";

export type PublishStage = "uploading" | "saving";

export interface PublishProgressUpdate {
  stage: PublishStage;
  detail?: string;
  progress?: number;
}

export interface PublishResult {
  ok: boolean;
  error?: string;
  article?: Article;
}

type PublishTask = (
  report: (update: PublishStage | PublishProgressUpdate) => void,
) => Promise<PublishResult>;

interface PublishJob {
  title: string;
  actionLabel: string;
  successMessage?: string;
  status: PublishStage | "success" | "error";
  detail?: string;
  progress: number;
  error?: string;
  article?: Article;
  canOpenArticle?: boolean;
}

export interface StudioNotice {
  id: number;
  message: string;
  tone?: "neutral" | "success" | "danger" | "warning";
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
}

interface StartPublishOptions {
  title: string;
  actionLabel: string;
  successMessage?: string;
  initialStage?: PublishStage;
  initialDetail?: string;
  task: PublishTask;
  onSuccess?: (article: Article) => void;
  onOpenArticle?: (articleId: string) => void;
}

interface PublishProgressContextValue {
  isPublishing: boolean;
  startPublish: (options: StartPublishOptions) => boolean;
  notify: (notice: Omit<StudioNotice, "id">) => void;
}

const PublishProgressContext = createContext<PublishProgressContextValue | null>(null);

export function usePublishProgress() {
  const ctx = useContext(PublishProgressContext);
  if (!ctx) {
    throw new Error("usePublishProgress harus dipanggil di dalam PublishProgressProvider.");
  }
  return ctx;
}

export function PublishProgressProvider({ children }: { children: React.ReactNode }) {
  const activeRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const noticeSeqRef = useRef(1);
  const lastOptionsRef = useRef<StartPublishOptions | null>(null);
  const [job, setJob] = useState<PublishJob | null>(null);
  const [notice, setNotice] = useState<StudioNotice | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  const clearDismissTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearNoticeTimer = useCallback(() => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
  }, []);

  const notify = useCallback(
    (next: Omit<StudioNotice, "id">) => {
      clearNoticeTimer();
      const id = noticeSeqRef.current++;
      setNotice({ ...next, id });
    },
    [clearNoticeTimer],
  );

  // Start notice auto-dismiss timer ONLY while the pill is actually visible (!job)
  useEffect(() => {
    if (!notice || job) return;
    clearNoticeTimer();
    const id = notice.id;
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((cur) => (cur?.id === id ? null : cur));
    }, notice.tone === "danger" ? 6500 : 4800);
    return () => clearNoticeTimer();
  }, [notice, job, clearNoticeTimer]);

  const jobStatus = job?.status;

  useEffect(() => {
    if (!jobStatus || jobStatus === "success" || jobStatus === "error") return;

    const interval = window.setInterval(() => {
      setJob((current) => {
        if (!current || current.status === "success" || current.status === "error") {
          return current;
        }
        const ceiling = current.status === "uploading" ? 68 : 94;
        if (current.progress >= ceiling) return current;
        const remaining = ceiling - current.progress;
        return {
          ...current,
          progress: Math.min(ceiling, current.progress + Math.max(0.8, remaining * 0.12)),
        };
      });
    }, 300);

    return () => window.clearInterval(interval);
  }, [jobStatus]);

  useEffect(
    () => () => {
      clearDismissTimer();
      clearNoticeTimer();
    },
    [clearDismissTimer, clearNoticeTimer],
  );

  const runJob = useCallback(
    (options: StartPublishOptions): boolean => {
      if (activeRef.current) return false;

      lastOptionsRef.current = options;
      activeRef.current = true;
      setIsPublishing(true);
      clearDismissTimer();

      const startStage = options.initialStage ?? "uploading";
      setJob({
        title: options.title,
        actionLabel: options.actionLabel,
        successMessage: options.successMessage,
        status: startStage,
        detail: options.initialDetail,
        progress: startStage === "saving" ? 48 : 12,
        canOpenArticle: Boolean(options.onOpenArticle),
      });

      const report = (update: PublishStage | PublishProgressUpdate) => {
        const normalized: PublishProgressUpdate =
          typeof update === "string" ? { stage: update } : update;

        setJob((current) => {
          if (!current) return current;
          const floor =
            normalized.progress !== undefined
              ? normalized.progress
              : normalized.stage === "saving"
                ? 74
                : current.progress;
          return {
            ...current,
            status: normalized.stage,
            detail: normalized.detail ?? current.detail,
            progress: Math.min(96, Math.max(current.progress, floor)),
          };
        });
      };

      void options
        .task(report)
        .then((result) => {
          activeRef.current = false;
          setIsPublishing(false);

          if (!result.ok || !result.article) {
            setJob((current) =>
              current
                ? {
                    ...current,
                    status: "error",
                    progress: 100,
                    error: result.error ?? "Proses gagal. Silakan coba lagi.",
                  }
                : current,
            );
            return;
          }

          invalidateStudioCache("media:", true);
          options.onSuccess?.(result.article);
          setJob((current) =>
            current
              ? {
                  ...current,
                  status: "success",
                  progress: 100,
                  article: result.article,
                }
              : current,
          );

          timerRef.current = window.setTimeout(() => {
            setJob(null);
          }, 5500);
        })
        .catch((err: unknown) => {
          activeRef.current = false;
          setIsPublishing(false);
          setJob((current) =>
            current
              ? {
                  ...current,
                  status: "error",
                  progress: 100,
                  error: err instanceof Error ? err.message : "Terjadi kesalahan jaringan.",
                }
              : current,
          );
        });

      return true;
    },
    [clearDismissTimer],
  );

  const retryLastJob = useCallback(() => {
    const prev = lastOptionsRef.current;
    if (!prev || activeRef.current) return;
    runJob(prev);
  }, [runJob]);

  const settled = job?.status === "success" || job?.status === "error";
  const isSuccess = job?.status === "success";
  const isError = job?.status === "error";

  const statusHeading = !job
    ? ""
    : isSuccess
      ? `${job.actionLabel} selesai`
      : isError
        ? `${job.actionLabel} gagal`
        : job.detail || (job.status === "uploading" ? "Mengunggah media..." : "Menyimpan naskah...");

  const defaultSuccessCopy =
    job?.article?.status === "PUBLISHED"
      ? "Berita tayang dan siap dibaca di portal."
      : job?.article?.status === "IN_REVIEW"
        ? "Naskah masuk ke antrean review redaksi."
        : job?.article?.status === "SCHEDULED"
          ? "Berita dijadwalkan untuk tayang otomatis."
          : job?.article?.status === "ARCHIVED"
            ? "Naskah dipindahkan ke arsip."
            : "Draf tersimpan dan siap dilanjutkan kapan saja.";

  return (
    <PublishProgressContext.Provider value={{ isPublishing, startPublish: runJob, notify }}>
      {children}

      {/* Floating Dynamic Pill Notice (Apple-inspired calm feedback) */}
      {notice && !job && (
        <aside
          className="rdx-toast-pill"
          data-tone={notice.tone ?? "neutral"}
          role={notice.tone === "danger" ? "alert" : "status"}
          aria-live="polite"
        >
          <span className="rdx-toast-pill-icon" aria-hidden="true">
            {notice.tone === "danger" ? (
              <IconAlertCircle size={15} />
            ) : (
              <IconCheckCircle size={15} />
            )}
          </span>
          <span className="rdx-toast-pill-text">{notice.message}</span>
          {notice.actionLabel && notice.href ? (
            <Link
              href={notice.href}
              target="_blank"
              className="rdx-toast-pill-action"
              onClick={() => setNotice(null)}
            >
              <span>{notice.actionLabel}</span>
              <IconArrowUpRight size={12} />
            </Link>
          ) : notice.actionLabel && notice.onAction ? (
            <button
              type="button"
              className="rdx-toast-pill-action"
              onClick={() => {
                const fn = notice.onAction;
                setNotice(null);
                fn?.();
              }}
            >
              {notice.actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            className="rdx-toast-pill-close"
            aria-label="Tutup notifikasi"
            onClick={() => {
              clearNoticeTimer();
              setNotice(null);
            }}
          >
            <IconClose size={13} />
          </button>
        </aside>
      )}

      {/* Upload / Save / Publish Background Progress Toast */}
      {job && (
        <aside
          className="rdx-toast"
          role={isError ? "alert" : "status"}
          aria-live="polite"
          aria-label="Status penyimpanan naskah"
        >
          <div className="rdx-toast-body">
            <div
              className="rdx-toast-icon"
              data-state={isSuccess ? "success" : isError ? "error" : "busy"}
            >
              {isSuccess ? (
                <IconCheckCircle size={16} />
              ) : isError ? (
                <IconAlertCircle size={16} />
              ) : (
                <IconUpload size={16} />
              )}
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div className="rdx-toast-state" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span>{statusHeading}</span>
                    {!settled && (
                      <span className="tabular" style={{ fontSize: 11, color: "var(--st-text-muted)", fontWeight: 500 }}>
                        {Math.round(job.progress)}%
                      </span>
                    )}
                  </div>
                  <div className="rdx-toast-title">{job.title}</div>
                </div>
                {settled && (
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-ghost rdx-btn-icon rdx-btn-xs"
                    aria-label="Tutup notifikasi"
                    onClick={() => {
                      clearDismissTimer();
                      setJob(null);
                    }}
                  >
                    <IconClose size={13} />
                  </button>
                )}
              </div>

              <p
                className="rdx-toast-desc"
                style={{ color: isError ? "var(--st-danger)" : undefined }}
              >
                {isSuccess
                  ? (job.successMessage || defaultSuccessCopy)
                  : isError
                    ? job.error
                    : "Proses berjalan di latar belakang — Anda dapat melanjutkan pekerjaan lain."}
              </p>

              {isError && (
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    onClick={retryLastJob}
                  >
                    <IconRotateCcw size={13} />
                    <span>Coba Lagi</span>
                  </button>
                </div>
              )}

              {isSuccess && job.article && (
                <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {job.article.status === "PUBLISHED" ? (
                    <Link
                      href={`/berita/${job.article.slug}`}
                      target="_blank"
                      className="rdx-btn rdx-btn-raised rdx-btn-sm"
                    >
                      <span>Buka di Portal</span>
                      <IconArrowUpRight size={13} />
                    </Link>
                  ) : job.canOpenArticle ? (
                    <button
                      type="button"
                      className="rdx-btn rdx-btn-raised rdx-btn-sm"
                      onClick={() => {
                        const targetId = job.article?.id;
                        const opener = lastOptionsRef.current?.onOpenArticle;
                        clearDismissTimer();
                        setJob(null);
                        if (targetId && opener) opener(targetId);
                      }}
                    >
                      <span>Buka Naskah</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className="rdx-toast-track" aria-hidden="true">
            <div
              className="rdx-toast-fill"
              data-state={isError ? "error" : isSuccess ? "success" : "busy"}
              style={{ width: `${job.progress}%` }}
            />
          </div>
        </aside>
      )}
    </PublishProgressContext.Provider>
  );
}
