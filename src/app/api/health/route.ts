import { HeadBucketCommand } from "@aws-sdk/client-s3";
import { NextResponse, type NextRequest } from "next/server";
import { formatLongDateTimeWib } from "@/lib/format";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import { getR2, hasR2Config } from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const deep = request.nextUrl.searchParams.get("deep") === "1";
  const now = new Date();
  const databaseConfigured = hasDatabaseConfig();
  const r2Configured = hasR2Config();

  let databaseConnected = false;
  if (databaseConfigured) {
    try {
      const prisma = getPrisma();
      await Promise.race([
        prisma.$queryRawUnsafe("SELECT 1"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("DB timeout")), 3500)),
      ]);
      databaseConnected = true;
    } catch {
      databaseConnected = false;
    }
  }

  let r2Connected = r2Configured;
  if (deep && r2Configured) {
    try {
      const { client, bucket } = getR2();
      await Promise.race([
        client.send(new HeadBucketCommand({ Bucket: bucket })),
        new Promise((_, reject) => setTimeout(() => reject(new Error("R2 timeout")), 3500)),
      ]);
      r2Connected = true;
    } catch {
      r2Connected = false;
    }
  }

  return NextResponse.json(
    {
      ok: databaseConfigured ? databaseConnected : true,
      version: "0.1.0",
      databaseConfigured,
      databaseConnected,
      r2Configured,
      r2Connected,
      serverTimeUtc: now.toISOString(),
      serverTimeWib: formatLongDateTimeWib(now.toISOString()),
    },
    {
      status: databaseConfigured && !databaseConnected ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
