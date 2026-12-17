import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";

function loadEnvFile(filename) {
  const envPath = path.resolve(process.cwd(), filename);
  if (!existsSync(envPath)) return;
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env.production");
loadEnvFile(".env");

// Keep in sync with `src/lib/usage-indexes.ts` and `prisma/schema.prisma`.

const INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_publishedAt_idx" ON "Article"("status", "deletedAt", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_views_idx" ON "Article"("status", "deletedAt", "views")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_unpublishAt_idx" ON "Article"("status", "unpublishAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_category_publishedAt_idx" ON "Article"("status", "deletedAt", "category", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "Article_status_deletedAt_categoryId_publishedAt_idx" ON "Article"("status", "deletedAt", "categoryId", "publishedAt")`,
  `CREATE INDEX IF NOT EXISTS "ArticleComment_status_createdAt_idx" ON "ArticleComment"("status", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "ArticleAnalyticsDaily_dateKey_articleId_idx" ON "ArticleAnalyticsDaily"("dateKey", "articleId")`,
];

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;
  if (!url || !authToken) {
    console.error("TURSO_DATABASE_URL / TURSO_AUTH_TOKEN belum diatur.");
    process.exit(1);
  }

  const client = createClient({ url, authToken });
  await client.batch(INDEX_STATEMENTS, "write");
  console.log(`Berhasil memastikan ${INDEX_STATEMENTS.length} indeks optimisasi usage di Turso.`);
  client.close();
}

main().catch((err) => {
  console.error("Gagal menerapkan indeks optimisasi:", err);
  process.exit(1);
});
