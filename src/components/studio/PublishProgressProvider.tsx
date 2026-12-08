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
  IconUpload,
} from "@/components/Icons";

export type PublishStage = "uploading" | "saving";

export interface PublishResult {
  ok: boolean;
  error?: string;
  article?: Article;
}

type PublishTask = (setStage: (stage: PublishStage) => void) => Promise<PublishResult>;

interface PublishJob {
  title: string;
  actionLabel: string;
  status: PublishStage | "success" | "error";
  progress: number;
  error?: string;
  article?: Article;
}

export interface StudioNotice {
  id: number;
  message: string;
  tone?: "neutral" | "success" | "danger" | "warning";
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
}

interface PublishProgressContextValue {
  isPublishing: boolean;
  startPublish: (options: {
    title: string;
    actionLabel: string;
    task: PublishTask;
    onSuccess?: (article: Article) => void;
  }) => boolean;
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
        const ceiling = current.status === "uploading" ? 68 : 92;
        if (current.progress >= ceiling) return current;
        const remaining = ceiling - current.progress;
        return {
          ...current,
          progress: Math.min(ceiling, current.progress + Math.max(0.8, remaining * 0.1)),
        };
      });
    }, 350);

    return () => window.clearInterval(interval);
  }, [jobStatus]);

  useEffect(
    () => () => {
      clearDismissTimer();
      clearNoticeTimer();
    },
    [clearDismissTimer, clearNoticeTimer],
  );

  const startPublish = useCallback<PublishProgressContextValue["startPublish"]>(
    ({ title, actionLabel, task, onSuccess }) => {
      if (activeRef.current) return false;

      activeRef.current = true;
      setIsPublishing(true);
      clearDismissTimer();
      setJob({
        title,
        actionLabel,
        status: "uploading",
        progress: 10,
      });

      const setStage = (stage: PublishStage) => {
        setJob((current) =>
          current
            ? {
                ...current,
                status: stage,
                progress: stage === "saving" ? Math.max(current.progress, 72) : current.progress,
              }
            : current,
        );
      };

      void task(setStage)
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

          onSuccess?.(result.article);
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
          }, 6000);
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

  const settled = job?.status === "success" || job?.status === "error";
  const isSuccess = job?.status === "success";
  const isError = job?.status === "error";

  return (
    <PublishProgressContext.Provider value={{ isPublishing, startPublish, notify }}>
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

      {/* Upload / Publish Progress Toast */}
      {job && (
        <aside
          className="rdx-toast"
          role="status"
          aria-live="polite"
          aria-label="Status publikasi"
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
                  <div className="rdx-toast-state">
                    {isSuccess
                      ? `${job.actionLabel} selesai`
                      : isError
                        ? `${job.actionLabel} gagal`
                        : job.status === "uploading"
                          ? "Mengunggah media..."
                          : "Menyimpan naskah..."}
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
                  ? "Naskah tersimpan dan siap dibaca."
                  : isError
                    ? job.error
                    : "Anda dapat melanjutkan pekerjaan lain."}
              </p>

              {isSuccess && job.article?.status === "PUBLISHED" && (
                <div style={{ marginTop: 8 }}>
                  <Link
                    href={`/berita/${job.article.slug}`}
                    target="_blank"
                    className="rdx-btn rdx-btn-raised rdx-btn-sm"
                  >
                    <span>Buka di Portal</span>
                    <IconArrowUpRight size={13} />
                  </Link>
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
