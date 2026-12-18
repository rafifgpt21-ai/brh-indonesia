import { z } from "zod";
import { BrhidClient } from "../client.js";
import type { ResolvedConfig } from "../config.js";
import { CliError } from "../errors.js";
import { redactSecrets } from "../output.js";
import { descriptorToJsonSchema, listDescriptors, type CommandDescriptor } from "../registry.js";

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

function sendMessage(payload: Record<string, unknown>): void {
  const line = redactSecrets(JSON.stringify({ jsonrpc: "2.0", ...payload }));
  process.stdout.write(`${line}\n`);
}

function toolNameOf(desc: CommandDescriptor): string {
  return `brhid_${desc.name.replace(/[.-]/g, "_")}`;
}

function buildToolDefinition(desc: CommandDescriptor) {
  const baseSchema = descriptorToJsonSchema(desc);
  const properties = {
    ...((baseSchema.properties as Record<string, unknown> | undefined) ?? {}),
  };
  if (desc.risk !== "read") {
    properties.dryRun = { type: "boolean", description: "Jika true, simulasi tanpa mengubah data server." };
  }
  if (desc.requiresConfirm === "confirm") {
    properties.confirm = { type: "boolean", description: "Wajib true untuk mengeksekusi aksi berisiko ini." };
  }
  if (desc.requiresConfirm === "confirm-id") {
    properties.confirmId = { type: "string", description: "Wajib berisi ID target persis untuk konfirmasi hapus permanen." };
  }
  return {
    name: toolNameOf(desc),
    description: `[${desc.risk.toUpperCase()} · min:${desc.minSafetyMode}] ${desc.description}`,
    inputSchema: {
      type: "object",
      properties,
      ...(Array.isArray(baseSchema.required) && baseSchema.required.length > 0
        ? { required: baseSchema.required }
        : {}),
    },
  };
}

export async function startMcpServer(config: ResolvedConfig): Promise<void> {
  const client = new BrhidClient(config);
  const executableDescriptors = listDescriptors().filter((d) => typeof d.execute === "function");
  const toolMap = new Map<string, CommandDescriptor>();
  for (const desc of executableDescriptors) {
    toolMap.set(toolNameOf(desc), desc);
  }

  const handleRequest = async (msg: JsonRpcRequest) => {
    const id = msg.id ?? null;
    const isNotification = msg.id === undefined;

    try {
      if (msg.method === "initialize") {
        if (!isNotification) {
          sendMessage({
            id,
            result: {
              protocolVersion: "2024-11-05",
              capabilities: { tools: {} },
              serverInfo: {
                name: "brhid-mcp",
                version: "0.1.0",
              },
            },
          });
        }
        return;
      }

      if (msg.method === "notifications/initialized" || msg.method === "notifications/cancelled") {
        return;
      }

      if (msg.method === "ping") {
        if (!isNotification) sendMessage({ id, result: {} });
        return;
      }

      if (msg.method === "tools/list") {
        if (!isNotification) {
          sendMessage({
            id,
            result: {
              tools: executableDescriptors.map(buildToolDefinition),
            },
          });
        }
        return;
      }

      if (msg.method === "tools/call") {
        const params = msg.params ?? {};
        const name = String(params.name ?? "");
        const rawArgs = (params.arguments ?? {}) as Record<string, unknown>;
        const desc = toolMap.get(name);
        if (!desc || !desc.execute) {
          if (!isNotification) {
            sendMessage({
              id,
              error: { code: -32601, message: `Tool "${name}" tidak ditemukan.` },
            });
          }
          return;
        }

        const dryRun = Boolean(rawArgs.dryRun);
        const confirm = Boolean(rawArgs.confirm);
        const confirmId = typeof rawArgs.confirmId === "string" ? rawArgs.confirmId : undefined;
        const cleanArgs = { ...rawArgs };
        delete cleanArgs.dryRun;
        delete cleanArgs.confirm;
        delete cleanArgs.confirmId;

        const parsed = (desc.inputSchema as z.ZodType).safeParse(cleanArgs);
        if (!parsed.success) {
          if (!isNotification) {
            sendMessage({
              id,
              result: {
                isError: true,
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(
                      {
                        ok: false,
                        error: {
                          code: "VALIDATION_ERROR",
                          message: parsed.error.issues[0]?.message ?? "Argumen tidak valid.",
                          issues: parsed.error.issues,
                        },
                      },
                      null,
                      2,
                    ),
                  },
                ],
              },
            });
          }
          return;
        }

        const data = await desc.execute(parsed.data as Record<string, unknown>, client, {
          dryRun,
          confirm,
          confirmId,
        });

        if (!isNotification) {
          sendMessage({
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: redactSecrets(JSON.stringify({ ok: true, data }, null, 2)),
                },
              ],
            },
          });
        }
        return;
      }

      if (!isNotification) {
        sendMessage({
          id,
          error: { code: -32601, message: `Metode "${msg.method}" tidak didukung.` },
        });
      }
    } catch (err) {
      if (isNotification) return;
      const cliErr = err instanceof CliError ? err : null;
      sendMessage({
        id,
        result: {
          isError: true,
          content: [
            {
              type: "text",
              text: redactSecrets(
                JSON.stringify(
                  {
                    ok: false,
                    error: {
                      code: cliErr?.code ?? "INTERNAL_ERROR",
                      ...(cliErr?.httpStatus ? { httpStatus: cliErr.httpStatus } : {}),
                      message: err instanceof Error ? err.message : String(err),
                      ...(cliErr?.hint ? { hint: cliErr.hint } : {}),
                    },
                  },
                  null,
                  2,
                ),
              ),
            },
          ],
        },
      });
    }
  };

  let buffer = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk: string) => {
    buffer += chunk;

    while (buffer.length > 0) {
      // Support optional Content-Length header framing
      if (buffer.startsWith("Content-Length:")) {
        const sepIdx = buffer.indexOf("\r\n\r\n");
        if (sepIdx === -1) break;
        const header = buffer.slice(0, sepIdx);
        const match = header.match(/Content-Length:\s*(\d+)/i);
        if (!match) {
          buffer = buffer.slice(sepIdx + 4);
          continue;
        }
        const len = Number(match[1]);
        const start = sepIdx + 4;
        if (Buffer.byteLength(buffer.slice(start), "utf8") < len) break;
        const body = Buffer.from(buffer.slice(start), "utf8").subarray(0, len).toString("utf8");
        buffer = Buffer.from(buffer.slice(start), "utf8").subarray(len).toString("utf8");
        try {
          void handleRequest(JSON.parse(body) as JsonRpcRequest);
        } catch {
          // Ignore malformed frame
        }
        continue;
      }

      const nlIdx = buffer.indexOf("\n");
      if (nlIdx === -1) break;
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line) continue;
      try {
        void handleRequest(JSON.parse(line) as JsonRpcRequest);
      } catch {
        // Ignore malformed JSON line
      }
    }
  });

  process.stderr.write(
    `[brhid-mcp] Siap (stdio) · ${executableDescriptors.length} tools · server: ${config.baseUrl} · mode: ${config.safetyMode}\n`,
  );

  await new Promise<void>((resolve) => {
    process.stdin.on("end", () => resolve());
    process.stdin.on("close", () => resolve());
  });
  process.exit(0);
}
