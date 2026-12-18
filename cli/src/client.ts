import type { ResolvedConfig } from "./config.js";
import { CliError, EXIT_CODE, httpStatusToCliError } from "./errors.js";

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  formData?: FormData;
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  rawResponse?: boolean;
  skipAuth?: boolean;
}

export class BrhidClient {
  readonly config: ResolvedConfig;

  constructor(config: ResolvedConfig) {
    this.config = config;
  }

  buildUrl(pathname: string, query?: RequestOptions["query"]): string {
    const base = this.config.baseUrl.replace(/\/+$/, "");
    const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
    const url = new URL(`${base}${cleanPath}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }
    return url.toString();
  }

  async request<T = Record<string, unknown>>(
    pathname: string,
    opts: RequestOptions = {},
  ): Promise<T> {
    const method = opts.method ?? "GET";
    const url = this.buildUrl(pathname, opts.query);
    const timeoutMs = opts.timeoutMs ?? 25_000;
    const maxRetries = opts.retries ?? (method === "GET" ? 2 : 0);

    const headers: Record<string, string> = {
      Accept: opts.rawResponse ? "*/*" : "application/json",
      "User-Agent": "brhid-cli/0.1.0",
      ...(opts.headers ?? {}),
    };

    if (this.config.agentName) {
      headers["X-BRHID-Agent"] = this.config.agentName;
    }

    if (!opts.skipAuth) {
      if (this.config.token) {
        headers.Authorization = `Bearer ${this.config.token}`;
      } else if (this.config.cookie) {
        headers.Cookie = this.config.cookie;
      }
    }

    let bodyInit: BodyInit | undefined;
    if (opts.formData) {
      bodyInit = opts.formData;
    } else if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      bodyInit = JSON.stringify(opts.body);
    }

    let attempt = 0;
    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const res = await fetch(url, {
          method,
          headers,
          body: bodyInit,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 350 * 2 ** (attempt - 1)));
          continue;
        }

        if (opts.rawResponse) {
          const text = await res.text();
          if (!res.ok) {
            let parsed: Record<string, unknown> | null = null;
            try {
              parsed = JSON.parse(text) as Record<string, unknown>;
            } catch {
              // ignore
            }
            throw httpStatusToCliError(res.status, parsed);
          }
          return text as unknown as T;
        }

        const text = await res.text();
        let parsed: Record<string, unknown> | null = null;
        if (text.trim()) {
          try {
            parsed = JSON.parse(text) as Record<string, unknown>;
          } catch {
            parsed = null;
          }
        }

        if (!res.ok) {
          throw httpStatusToCliError(res.status, parsed);
        }

        return (parsed ?? {}) as T;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof CliError) throw err;

        if (attempt < maxRetries) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 350 * 2 ** (attempt - 1)));
          continue;
        }

        const isAbort = err instanceof Error && err.name === "AbortError";
        throw new CliError({
          code: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
          exitCode: EXIT_CODE.TRANSIENT,
          message: isAbort
            ? `Permintaan ke ${this.config.baseUrl} melebihi batas waktu (${Math.round(timeoutMs / 1000)} detik).`
            : `Tidak dapat terhubung ke server ${this.config.baseUrl}.`,
          retryable: true,
          hint: this.config.baseUrl.includes("localhost")
            ? "Pastikan server lokal sudah berjalan (`npm run dev` atau `npm.cmd run dev`)."
            : "Periksa koneksi internet dan pastikan alamat server benar.",
        });
      }
    }
  }

  /** Login helper that extracts the Set-Cookie brhid_session token for dev/wizard use */
  async loginWithCookie(payload: {
    identifier: string;
    password: string;
    totpCode?: string;
    remember?: boolean;
  }): Promise<{ account: Record<string, unknown>; sessionCookie?: string; requiresTotp?: boolean }> {
    const url = this.buildUrl("/api/auth/login");
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "brhid-cli/0.1.0",
      },
      body: JSON.stringify({ ...payload, remember: payload.remember ?? true }),
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      if (parsed?.requiresTotp) {
        return { account: {}, requiresTotp: true };
      }
      throw httpStatusToCliError(res.status, parsed);
    }

    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (res.headers.get("set-cookie")?.split(/,(?=\s*[A-Za-z0-9_-]+=)/) ?? []);

    const sessionCookie = setCookies
      .map((c) => c.split(";")[0]?.trim())
      .find((c) => c?.startsWith("brhid_session="));

    return {
      account: (parsed?.account ?? {}) as Record<string, unknown>,
      sessionCookie,
    };
  }
}
