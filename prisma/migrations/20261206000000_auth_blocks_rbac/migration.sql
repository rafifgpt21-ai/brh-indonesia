-- AlterTable: EditorAccount auth, profile, granular RBAC
ALTER TABLE "EditorAccount" ADD COLUMN "username" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EditorAccount" ADD COLUMN "passwordHash" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EditorAccount" ADD COLUMN "phone" TEXT;
ALTER TABLE "EditorAccount" ADD COLUMN "avatarUrl" TEXT;
ALTER TABLE "EditorAccount" ADD COLUMN "bio" TEXT;
ALTER TABLE "EditorAccount" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EditorAccount" ADD COLUMN "permissionsJson" TEXT;
ALTER TABLE "EditorAccount" ADD COLUMN "allowedCategoriesJson" TEXT;
ALTER TABLE "EditorAccount" ADD COLUMN "lastLoginAt" DATETIME;

-- AlterTable: Article modular blocks storage
ALTER TABLE "Article" ADD COLUMN "blocksJson" TEXT NOT NULL DEFAULT '[]';

-- CreateTable: EditorSession
CREATE TABLE "EditorSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "expiresAt" DATETIME NOT NULL,
    "lastUsedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EditorSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "EditorAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable: LoginRateLimit
CREATE TABLE "LoginRateLimit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "identifier" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "EditorAccount_username_key" ON "EditorAccount"("username");

-- CreateIndex
CREATE UNIQUE INDEX "EditorSession_tokenHash_key" ON "EditorSession"("tokenHash");

-- CreateIndex
CREATE INDEX "EditorSession_accountId_expiresAt_idx" ON "EditorSession"("accountId", "expiresAt");

-- CreateIndex
CREATE INDEX "EditorSession_expiresAt_idx" ON "EditorSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "LoginRateLimit_identifier_key" ON "LoginRateLimit"("identifier");

-- CreateIndex
CREATE INDEX "LoginRateLimit_expiresAt_idx" ON "LoginRateLimit"("expiresAt");
