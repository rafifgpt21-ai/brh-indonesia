import { CliError } from "./errors.js";

export type OutputFormat = "json" | "jsonl" | "table" | "markdown" | "raw";

export interface OutputOptions {
  format?: OutputFormat;
  json?: boolean;
  fields?: string;
  compact?: boolean;
  quiet?: boolean;
  profile?: string;
  dryRun?: boolean;
  command: string;
  startedAt: number;
  warnings?: string[];
}

const SECRET_PATTERNS: Array<{ re: RegExp; replace: string }> = [
  { re: /\bbrhid_sk_[A-Za-z0-9_-]{8,}\b/g, replace: "brhid_sk_••••" },
  { re: /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi, replace: "Bearer ••••" },
  { re: /\bbrhid_session=[^;\s]+/gi, replace: "brhid_session=••••" },
];

export function redactSecrets(input: string): string {
  let out = input;
  for (const { re, replace } of SECRET_PATTERNS) {
    out = out.replace(re, replace);
  }
  return out;
}

export function maskToken(token: string | undefined | null): string {
  if (!token) return "";
  if (token.startsWith("brhid_sk_") && token.length > 14) {
    return `${token.slice(0, 14)}••••`;
  }
  return "••••";
}

export function resolveOutputFormat(opts: Pick<OutputOptions, "format" | "json">): OutputFormat {
  if (opts.json) return "json";
  if (opts.format) return opts.format;
  return process.stdout.isTTY ? "table" : "json";
}

function getNestedValue(obj: Record<string, unknown>, pathExpr: string): unknown {
  const parts = pathExpr.split(".");
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === "object" && !Array.isArray(cur)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function projectFields(data: unknown, fieldsCsv?: string): unknown {
  if (!fieldsCsv || !fieldsCsv.trim()) return data;
  const fields = fieldsCsv
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
  if (fields.length === 0) return data;

  const pickOne = (item: unknown): unknown => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const record = item as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      out[f] = getNestedValue(record, f);
    }
    return out;
  };

  if (Array.isArray(data)) return data.map(pickOne);
  if (data && typeof data === "object") {
    const rec = data as Record<string, unknown>;
    // Auto-project common list wrapper keys (articles, items, assets, assignments, etc.)
    const listKeys = Object.keys(rec).filter((k) => Array.isArray(rec[k]));
    if (listKeys.length === 1 && listKeys[0] !== "warnings") {
      const k = listKeys[0];
      return { ...rec, [k]: (rec[k] as unknown[]).map(pickOne) };
    }
    return pickOne(rec);
  }
  return data;
}

function extractRows(data: unknown): Array<Record<string, unknown>> | null {
  if (Array.isArray(data)) {
    return data.every((x) => x && typeof x === "object" && !Array.isArray(x))
      ? (data as Array<Record<string, unknown>>)
      : null;
  }
  if (data && typeof data === "object") {
    const rec = data as Record<string, unknown>;
    const arrayKey = Object.keys(rec).find((k) => Array.isArray(rec[k]));
    if (arrayKey) {
      const arr = rec[arrayKey] as unknown[];
      if (arr.every((x) => x && typeof x === "object" && !Array.isArray(x))) {
        return arr as Array<Record<string, unknown>>;
      }
    }
  }
  return null;
}

function stringifyCell(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "string") return val.length > 56 ? `${val.slice(0, 53)}...` : val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (Array.isArray(val)) return `${val.length} item`;
  if (typeof val === "object") {
    const rec = val as Record<string, unknown>;
    if (typeof rec.name === "string") return rec.name;
    if (typeof rec.title === "string") return rec.title;
    return JSON.stringify(val).slice(0, 48);
  }
  return String(val);
}

function renderTable(data: unknown): string {
  const rows = extractRows(data);
  if (rows) {
    if (rows.length === 0) return "(kosong)";
    const allKeys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    const cols = allKeys.slice(0, 7);
    const widths = cols.map((c) =>
      Math.max(c.length, ...rows.map((r) => stringifyCell(r[c]).length)),
    );
    const header = cols.map((c, i) => c.padEnd(widths[i])).join("  ");
    const sep = widths.map((w) => "-".repeat(w)).join("  ");
    const body = rows.map((r) =>
      cols.map((c, i) => stringifyCell(r[c]).padEnd(widths[i])).join("  "),
    );
    return [header, sep, ...body].join("\n");
  }

  if (data && typeof data === "object" && !Array.isArray(data)) {
    const rec = data as Record<string, unknown>;
    const entries = Object.entries(rec);
    if (entries.length === 0) return "(kosong)";
    const keyW = Math.min(28, Math.max(...entries.map(([k]) => k.length)));
    return entries
      .map(([k, v]) => {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          return `${k}:\n${JSON.stringify(v, null, 2)
            .split("\n")
            .map((l) => `  ${l}`)
            .join("\n")}`;
        }
        return `${k.padEnd(keyW)} : ${stringifyCell(v)}`;
      })
      .join("\n");
  }

  return String(data ?? "");
}

export function emitSuccess(data: unknown, opts: OutputOptions, options?: { allowRawToken?: boolean }): void {
  if (opts.quiet) return;
  const format = resolveOutputFormat(opts);
  const projected = projectFields(data, opts.fields);
  const sanitize = (s: string) => (options?.allowRawToken ? s : redactSecrets(s));

  if (format === "raw" || format === "markdown") {
    const text = typeof projected === "string" ? projected : JSON.stringify(projected, null, 2);
    process.stdout.write(`${sanitize(text)}\n`);
    return;
  }

  if (format === "jsonl") {
    const rows = extractRows(projected) ?? [projected];
    for (const row of rows) {
      process.stdout.write(`${sanitize(JSON.stringify(row))}\n`);
    }
    return;
  }

  if (format === "json") {
    const envelope = {
      ok: true,
      command: opts.command,
      data: projected,
      meta: {
        profile: opts.profile ?? "env",
        dryRun: Boolean(opts.dryRun),
        durationMs: Math.max(0, Date.now() - opts.startedAt),
        warnings: opts.warnings ?? [],
      },
    };
    const json = opts.compact ? JSON.stringify(envelope) : JSON.stringify(envelope, null, 2);
    process.stdout.write(`${sanitize(json)}\n`);
    return;
  }

  // Table (human TTY)
  if (opts.dryRun) {
    process.stderr.write("[dry-run] Simulasi — tidak ada perubahan yang dikirim ke server.\n");
  }
  process.stdout.write(`${sanitize(renderTable(projected))}\n`);
  if (opts.warnings && opts.warnings.length > 0) {
    for (const w of opts.warnings) {
      process.stderr.write(`Peringatan: ${w}\n`);
    }
  }
}

export function emitError(err: unknown, opts: OutputOptions): number {
  const cliErr =
    err instanceof CliError
      ? err
      : new CliError({
          code: "INTERNAL_ERROR",
          exitCode: 1,
          message: err instanceof Error ? err.message : String(err),
        });

  const format = resolveOutputFormat(opts);
  const safeMessage = redactSecrets(cliErr.message);
  const safeHint = cliErr.hint ? redactSecrets(cliErr.hint) : undefined;

  if (format === "json" || format === "jsonl") {
    const envelope = {
      ok: false,
      command: opts.command,
      error: {
        code: cliErr.code,
        ...(cliErr.httpStatus !== undefined ? { httpStatus: cliErr.httpStatus } : {}),
        message: safeMessage,
        retryable: cliErr.retryable,
        ...(safeHint ? { hint: safeHint } : {}),
        ...(cliErr.issues ? { issues: cliErr.issues } : {}),
        ...(cliErr.details ? { details: cliErr.details } : {}),
      },
      meta: {
        profile: opts.profile ?? "env",
        durationMs: Math.max(0, Date.now() - opts.startedAt),
      },
    };
    process.stdout.write(`${JSON.stringify(envelope, null, opts.compact ? 0 : 2)}\n`);
  } else {
    process.stderr.write(`Error [${cliErr.code}]: ${safeMessage}\n`);
    if (safeHint) {
      process.stderr.write(`Saran: ${safeHint}\n`);
    }
  }

  return cliErr.exitCode;
}
