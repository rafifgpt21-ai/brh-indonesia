import { readFileSync } from "node:fs";
import { CliError, EXIT_CODE } from "./errors.js";

export function readTextInput(filePath?: string): string {
  if (!filePath || filePath === "-") {
    if (process.stdin.isTTY) {
      throw new CliError({
        code: "MISSING_INPUT",
        exitCode: EXIT_CODE.VALIDATION,
        message: "Tidak ada input yang diberikan (berikan path file atau kirim via stdin).",
      });
    }
    return readFileSync(0, "utf8");
  }
  try {
    return readFileSync(filePath, "utf8");
  } catch (err) {
    throw new CliError({
      code: "FILE_READ_ERROR",
      exitCode: EXIT_CODE.VALIDATION,
      message: `Gagal membaca file "${filePath}": ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

export function readJsonInput<T = Record<string, unknown>>(filePath?: string): T {
  const raw = readTextInput(filePath);
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new CliError({
      code: "INVALID_JSON",
      exitCode: EXIT_CODE.VALIDATION,
      message: `Isi JSON tidak valid${filePath ? ` pada "${filePath}"` : ""}: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

export function parseBoolFlag(raw: string | boolean | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === "boolean") return raw;
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes") return true;
  if (v === "false" || v === "0" || v === "no") return false;
  throw new CliError({
    code: "INVALID_BOOLEAN",
    exitCode: EXIT_CODE.VALIDATION,
    message: `Nilai boolean tidak valid: "${raw}". Gunakan true atau false.`,
  });
}

export function parseCsv(raw?: string): string[] | undefined {
  if (raw === undefined) return undefined;
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
