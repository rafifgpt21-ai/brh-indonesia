import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SafetyMode } from "./presets.js";

export interface CliProfile {
  baseUrl: string;
  token?: string;
  cookie?: string;
  safetyMode?: SafetyMode;
  production?: boolean;
  defaultAiDisclosure?: string;
  agentName?: string;
  preset?: string;
  accountName?: string;
  updatedAt?: string;
}

export interface CliConfigFile {
  version: 1;
  activeProfile?: string;
  profiles: Record<string, CliProfile>;
}

export interface ResolvedConfig {
  profileName: string;
  baseUrl: string;
  token?: string;
  cookie?: string;
  safetyMode: SafetyMode;
  production: boolean;
  defaultAiDisclosure?: string;
  agentName?: string;
  source: "env" | "profile" | "flag" | "default";
}

export interface GlobalFlagOverrides {
  profile?: string;
  baseUrl?: string;
  token?: string;
  safetyMode?: SafetyMode;
  agentName?: string;
}

export function getConfigDir(): string {
  if (process.env.BRHID_CONFIG_DIR?.trim()) {
    return path.resolve(process.env.BRHID_CONFIG_DIR.trim());
  }
  if (process.env.XDG_CONFIG_HOME?.trim()) {
    return path.join(process.env.XDG_CONFIG_HOME.trim(), "brhid");
  }
  return path.join(os.homedir(), ".config", "brhid");
}

export function getConfigPath(): string {
  return path.join(getConfigDir(), "config.json");
}

export function loadConfigFile(): CliConfigFile {
  const filePath = getConfigPath();
  if (!existsSync(filePath)) {
    return { version: 1, profiles: {} };
  }
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<CliConfigFile>;
    return {
      version: 1,
      activeProfile: typeof parsed.activeProfile === "string" ? parsed.activeProfile : undefined,
      profiles:
        parsed.profiles && typeof parsed.profiles === "object" && !Array.isArray(parsed.profiles)
          ? (parsed.profiles as Record<string, CliProfile>)
          : {},
    };
  } catch {
    return { version: 1, profiles: {} };
  }
}

export function saveConfigFile(config: CliConfigFile): void {
  const dir = getConfigDir();
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const filePath = getConfigPath();
  writeFileSync(filePath, `${JSON.stringify(config, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(filePath, 0o600);
  } catch {
    // Windows ignores POSIX chmod bits; user profile directory is already user-scoped
  }
}

export function normalizeBaseUrl(raw: string): string {
  let trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed =
      trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1")
        ? `http://${trimmed}`
        : `https://${trimmed}`;
  }
  return trimmed.replace(/\/+$/, "");
}

function parseSafetyMode(raw: string | undefined): SafetyMode | undefined {
  if (raw === "safe" || raw === "editorial" || raw === "full") return raw;
  return undefined;
}

export function isProductionUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (
      u.hostname !== "localhost" &&
      u.hostname !== "127.0.0.1" &&
      !u.hostname.endsWith(".local") &&
      !u.hostname.startsWith("staging.")
    );
  } catch {
    return false;
  }
}

export function resolveConfig(flags: GlobalFlagOverrides = {}): ResolvedConfig {
  const file = loadConfigFile();
  const envProfile = process.env.BRHID_PROFILE?.trim();
  const chosenName = flags.profile?.trim() || envProfile || file.activeProfile;
  const profile = chosenName ? file.profiles[chosenName] : undefined;

  const envUrl = process.env.BRHID_BASE_URL?.trim();
  const envToken = process.env.BRHID_API_TOKEN?.trim();
  const envCookie = process.env.BRHID_SESSION_COOKIE?.trim();
  const envSafety = parseSafetyMode(process.env.BRHID_SAFETY_MODE?.trim());
  const envAgent = process.env.BRHID_AGENT_NAME?.trim();

  const baseUrl = normalizeBaseUrl(
    flags.baseUrl?.trim() || envUrl || profile?.baseUrl || "http://localhost:3000",
  );
  const token = flags.token?.trim() || envToken || profile?.token;
  const cookie = !token ? envCookie || profile?.cookie : undefined;
  const safetyMode: SafetyMode =
    flags.safetyMode || envSafety || profile?.safetyMode || "safe";
  const production = profile?.production ?? isProductionUrl(baseUrl);

  const source: ResolvedConfig["source"] =
    flags.baseUrl || flags.token
      ? "flag"
      : envUrl || envToken
        ? "env"
        : profile
          ? "profile"
          : "default";

  return {
    profileName: chosenName || (source === "env" ? "env" : "default"),
    baseUrl,
    token,
    cookie,
    safetyMode,
    production,
    defaultAiDisclosure: profile?.defaultAiDisclosure,
    agentName: flags.agentName?.trim() || envAgent || profile?.agentName,
    source,
  };
}

export function upsertProfile(name: string, patch: CliProfile, setActive = true): CliConfigFile {
  const file = loadConfigFile();
  file.profiles[name] = {
    ...file.profiles[name],
    ...patch,
    baseUrl: normalizeBaseUrl(patch.baseUrl),
    updatedAt: new Date().toISOString(),
  };
  if (setActive || !file.activeProfile) {
    file.activeProfile = name;
  }
  saveConfigFile(file);
  return file;
}

export function removeProfile(name: string): { removed: boolean; config: CliConfigFile } {
  const file = loadConfigFile();
  if (!file.profiles[name]) return { removed: false, config: file };
  delete file.profiles[name];
  if (file.activeProfile === name) {
    file.activeProfile = Object.keys(file.profiles)[0];
  }
  saveConfigFile(file);
  return { removed: true, config: file };
}

export function setActiveProfile(name: string): { ok: boolean; config: CliConfigFile } {
  const file = loadConfigFile();
  if (!file.profiles[name]) return { ok: false, config: file };
  file.activeProfile = name;
  saveConfigFile(file);
  return { ok: true, config: file };
}
