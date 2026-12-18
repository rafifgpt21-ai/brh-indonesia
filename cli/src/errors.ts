export const EXIT_CODE = {
  OK: 0,
  INTERNAL: 1,
  VALIDATION: 2,
  AUTH: 3,
  FORBIDDEN: 4,
  NOT_FOUND: 5,
  CONFLICT: 6,
  TRANSIENT: 7,
  SAFETY: 8,
} as const;

export type ExitCode = (typeof EXIT_CODE)[keyof typeof EXIT_CODE];

export class CliError extends Error {
  readonly code: string;
  readonly exitCode: ExitCode;
  readonly httpStatus?: number;
  readonly retryable: boolean;
  readonly hint?: string;
  readonly issues?: unknown[];
  readonly details?: Record<string, unknown>;

  constructor(options: {
    code: string;
    message: string;
    exitCode: ExitCode;
    httpStatus?: number;
    retryable?: boolean;
    hint?: string;
    issues?: unknown[];
    details?: Record<string, unknown>;
  }) {
    super(options.message);
    this.name = "CliError";
    this.code = options.code;
    this.exitCode = options.exitCode;
    this.httpStatus = options.httpStatus;
    this.retryable = options.retryable ?? false;
    this.hint = options.hint;
    this.issues = options.issues;
    this.details = options.details;
  }
}

export function httpStatusToCliError(
  status: number,
  body: Record<string, unknown> | null,
  fallbackMessage?: string,
): CliError {
  const serverMessage =
    (typeof body?.error === "string" && body.error.trim()) ||
    (typeof body?.message === "string" && body.message.trim()) ||
    fallbackMessage ||
    `Server mengembalikan status HTTP ${status}.`;

  if (status === 400 || status === 422) {
    return new CliError({
      code: "VALIDATION_ERROR",
      httpStatus: status,
      exitCode: EXIT_CODE.VALIDATION,
      message: serverMessage,
      retryable: false,
      hint: "Periksa kembali argumen atau isi payload yang dikirim.",
    });
  }
  if (status === 401) {
    return new CliError({
      code: "UNAUTHORIZED",
      httpStatus: status,
      exitCode: EXIT_CODE.AUTH,
      message: serverMessage,
      retryable: false,
      hint: "Kunci akses atau sesi tidak valid/kedaluwarsa. Jalankan `brhid init` atau perbarui BRHID_API_TOKEN.",
    });
  }
  if (status === 403) {
    return new CliError({
      code: "FORBIDDEN",
      httpStatus: status,
      exitCode: EXIT_CODE.FORBIDDEN,
      message: serverMessage,
      retryable: false,
      hint: "Akun atau kunci akses ini tidak memiliki izin untuk aksi tersebut. Jalankan `brhid capabilities` untuk mengecek izin aktif.",
    });
  }
  if (status === 404) {
    return new CliError({
      code: "NOT_FOUND",
      httpStatus: status,
      exitCode: EXIT_CODE.NOT_FOUND,
      message: serverMessage,
      retryable: false,
      hint: "Periksa ulang ID atau slug melalui perintah `list`.",
    });
  }
  if (status === 423) {
    const lockedBy = typeof body?.lockedBy === "string" ? body.lockedBy : undefined;
    return new CliError({
      code: "ARTICLE_LOCKED",
      httpStatus: status,
      exitCode: EXIT_CODE.CONFLICT,
      message: serverMessage,
      retryable: true,
      hint: "Tunggu hingga kunci sunting dilepas (maks. 10 menit tidak aktif) atau gunakan --force-lock jika diizinkan.",
      details: lockedBy ? { lockedBy } : undefined,
    });
  }
  if (status === 409) {
    return new CliError({
      code: "CONFLICT",
      httpStatus: status,
      exitCode: EXIT_CODE.CONFLICT,
      message: serverMessage,
      retryable: false,
      hint: "Tarik versi terbaru (`brhid article pull`) atau gunakan nilai yang tidak bentrok.",
      details:
        typeof body?.currentUpdatedAt === "string"
          ? { currentUpdatedAt: body.currentUpdatedAt }
          : undefined,
    });
  }
  if (status === 429 || status >= 500) {
    return new CliError({
      code: status === 429 ? "RATE_LIMITED" : "SERVER_ERROR",
      httpStatus: status,
      exitCode: EXIT_CODE.TRANSIENT,
      message: serverMessage,
      retryable: true,
      hint: "Kendala sementara. Coba ulangi beberapa saat lagi.",
    });
  }
  return new CliError({
    code: "HTTP_ERROR",
    httpStatus: status,
    exitCode: EXIT_CODE.INTERNAL,
    message: serverMessage,
    retryable: false,
  });
}
