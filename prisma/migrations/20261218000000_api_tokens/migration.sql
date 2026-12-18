-- CreateTable
CREATE TABLE IF NOT EXISTS "ApiToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "preset" TEXT,
    "scopesJson" TEXT NOT NULL DEFAULT '[]',
    "isAgent" BOOLEAN NOT NULL DEFAULT true,
    "agentName" TEXT,
    "expiresAt" DATETIME,
    "lastUsedAt" DATETIME,
    "revokedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ApiToken_accountId_revokedAt_idx" ON "ApiToken"("accountId", "revokedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ApiToken_expiresAt_idx" ON "ApiToken"("expiresAt");
