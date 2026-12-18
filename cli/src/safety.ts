import { CliError, EXIT_CODE } from "./errors.js";
import type { SafetyMode } from "./presets.js";

const SAFETY_RANK: Record<SafetyMode, number> = {
  safe: 1,
  editorial: 2,
  full: 3,
};

export interface SafetyCheckOptions {
  currentMode: SafetyMode;
  minMode: SafetyMode;
  actionLabel: string;
  impactDescription?: string;
  requiresConfirm?: "confirm" | "confirm-id";
  confirmFlag?: boolean;
  confirmIdFlag?: string;
  targetId?: string;
  dryRun?: boolean;
}

export function assertSafety(opts: SafetyCheckOptions): { dryRun: boolean } {
  if (opts.dryRun) {
    return { dryRun: true };
  }

  if (SAFETY_RANK[opts.currentMode] < SAFETY_RANK[opts.minMode]) {
    throw new CliError({
      code: "SAFETY_MODE_BLOCKED",
      exitCode: EXIT_CODE.SAFETY,
      message: `Aksi "${opts.actionLabel}" diblokir karena profil aktif memakai mode "${opts.currentMode}" (memerlukan minimal mode "${opts.minMode}").`,
      hint: `Jalankan dengan --dry-run untuk simulasi, atau gunakan --safety ${opts.minMode} / ubah BRHID_SAFETY_MODE=${opts.minMode} jika memang diizinkan.`,
      details: {
        currentMode: opts.currentMode,
        requiredMode: opts.minMode,
      },
    });
  }

  if (opts.requiresConfirm === "confirm-id") {
    const expected = opts.targetId ?? "<id>";
    if (!opts.confirmIdFlag || opts.confirmIdFlag !== opts.targetId) {
      throw new CliError({
        code: "CONFIRMATION_REQUIRED",
        exitCode: EXIT_CODE.SAFETY,
        message: `Aksi destruktif "${opts.actionLabel}" memerlukan konfirmasi ID eksplisit.${opts.impactDescription ? ` ${opts.impactDescription}` : ""}`,
        hint: `Tambahkan flag --confirm-id "${expected}" untuk melanjutkan (atau --dry-run untuk simulasi).`,
        details: { requiredFlag: `--confirm-id ${expected}` },
      });
    }
  } else if (opts.requiresConfirm === "confirm" && !opts.confirmFlag) {
    throw new CliError({
      code: "CONFIRMATION_REQUIRED",
      exitCode: EXIT_CODE.SAFETY,
      message: `Aksi "${opts.actionLabel}" memerlukan --confirm.${opts.impactDescription ? ` ${opts.impactDescription}` : ""}`,
      hint: "Jalankan dengan --dry-run untuk melihat dampaknya, lalu tambahkan --confirm untuk mengeksekusi.",
      details: { requiredFlag: "--confirm" },
    });
  }

  return { dryRun: false };
}
