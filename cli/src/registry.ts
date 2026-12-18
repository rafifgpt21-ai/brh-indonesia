import type { ZodType } from "zod";
import { z } from "zod";
import type { BrhidClient } from "./client.js";
import type { SafetyMode, TokenScope } from "./presets.js";

export type RiskLevel = "read" | "low" | "medium" | "high" | "destructive";

export interface CommandDescriptor {
  /** Dot-separated canonical name, e.g. "article.list" */
  name: string;
  /** CLI invocation path, e.g. "article list" */
  cliPath: string;
  /** Short Indonesian description */
  description: string;
  category: string;
  risk: RiskLevel;
  minSafetyMode: SafetyMode;
  requiredScopes: TokenScope[];
  requiresConfirm?: "confirm" | "confirm-id";
  inputSchema: ZodType;
  examples?: string[];
  execute?: (input: Record<string, unknown>, client: BrhidClient, ctx: { dryRun: boolean; confirm: boolean; confirmId?: string }) => Promise<unknown>;
}

const REGISTRY: CommandDescriptor[] = [];

export function registerDescriptor(desc: CommandDescriptor): void {
  const existingIdx = REGISTRY.findIndex((d) => d.name === desc.name);
  if (existingIdx >= 0) {
    REGISTRY[existingIdx] = desc;
  } else {
    REGISTRY.push(desc);
  }
}

export function listDescriptors(): CommandDescriptor[] {
  return [...REGISTRY];
}

export function findDescriptor(query: string): CommandDescriptor | undefined {
  const norm = query.trim().toLowerCase().replace(/\s+/g, ".").replace(/_/g, ".");
  return REGISTRY.find(
    (d) =>
      d.name.toLowerCase() === norm ||
      d.cliPath.toLowerCase() === query.trim().toLowerCase() ||
      d.name.replace(/\./g, "_") === query.trim().toLowerCase(),
  );
}

export function descriptorToJsonSchema(desc: CommandDescriptor): Record<string, unknown> {
  try {
    return z.toJSONSchema(desc.inputSchema) as Record<string, unknown>;
  } catch {
    return { type: "object", properties: {} };
  }
}
