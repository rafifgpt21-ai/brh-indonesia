import type { Command } from "commander";
import { BrhidClient } from "./client.js";
import { resolveConfig, type GlobalFlagOverrides, type ResolvedConfig } from "./config.js";
import { emitError, emitSuccess, type OutputFormat } from "./output.js";
import type { SafetyMode } from "./presets.js";

export interface GlobalCliOptions {
  profile?: string;
  baseUrl?: string;
  token?: string;
  safety?: SafetyMode;
  agent?: string;
  format?: OutputFormat;
  json?: boolean;
  fields?: string;
  compact?: boolean;
  quiet?: boolean;
  dryRun?: boolean;
  confirm?: boolean;
  confirmId?: string;
}

export interface RunContext {
  config: ResolvedConfig;
  client: BrhidClient;
  global: GlobalCliOptions;
  warnings: string[];
  dryRun: boolean;
  confirm: boolean;
  confirmId?: string;
}

export function readGlobalOptions(cmd: Command): GlobalCliOptions {
  const opts = cmd.optsWithGlobals() as GlobalCliOptions;
  return opts;
}

export function buildContext(cmd: Command, overrides?: Partial<GlobalFlagOverrides>): RunContext {
  const global = readGlobalOptions(cmd);
  const config = resolveConfig({
    profile: overrides?.profile ?? global.profile,
    baseUrl: overrides?.baseUrl ?? global.baseUrl,
    token: overrides?.token ?? global.token,
    safetyMode: overrides?.safetyMode ?? global.safety,
    agentName: overrides?.agentName ?? global.agent,
  });
  return {
    config,
    client: new BrhidClient(config),
    global,
    warnings: [],
    dryRun: Boolean(global.dryRun),
    confirm: Boolean(global.confirm),
    confirmId: global.confirmId,
  };
}

export async function runAction(
  cmd: Command,
  commandName: string,
  handler: (ctx: RunContext) => Promise<unknown>,
  options?: { allowRawToken?: boolean; formatOverride?: OutputFormat },
): Promise<void> {
  const startedAt = Date.now();
  const ctx = buildContext(cmd);
  try {
    const result = await handler(ctx);
    emitSuccess(
      result,
      {
        command: commandName,
        format: options?.formatOverride ?? ctx.global.format,
        json: ctx.global.json,
        fields: ctx.global.fields,
        compact: ctx.global.compact,
        quiet: ctx.global.quiet,
        profile: ctx.config.profileName,
        dryRun: ctx.dryRun,
        startedAt,
        warnings: ctx.warnings,
      },
      { allowRawToken: options?.allowRawToken },
    );
  } catch (err) {
    const code = emitError(err, {
      command: commandName,
      format: ctx.global.format,
      json: ctx.global.json,
      compact: ctx.global.compact,
      profile: ctx.config.profileName,
      startedAt,
    });
    process.exitCode = code;
  }
}
