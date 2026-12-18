import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALL_TOKEN_SCOPES,
  TOKEN_PRESETS,
  intersectPermissionsWithScopes,
  resolveDefaultSafetyMode,
} from "../../src/lib/token-scopes.ts";

const ALL_TRUE = {
  canManageAccounts: true,
  canEditAnyArticle: true,
  canPublish: true,
  canArchive: true,
  canSetPlacement: true,
  canDeleteArticle: true,
  canAssignAuthor: true,
  canWriteExpertColumn: true,
  canManageExperts: true,
  canUploadMedia: true,
  canManageRubrics: true,
  canManageHomepage: true,
  canManagePages: true,
  canManageAds: true,
  canDistribute: true,
  canModerateCommunity: true,
  canViewAnalytics: true,
  canManageSettings: true,
  canViewAuditLog: true,
};

describe("Token scopes & RBAC intersection", () => {
  it("restricts SUPER_ADMIN permissions down to analyst (read-only) scopes", () => {
    const effective = intersectPermissionsWithScopes(ALL_TRUE, TOKEN_PRESETS.analyst.scopes);
    assert.equal(effective.canViewAnalytics, true);
    assert.equal(effective.canViewAuditLog, true);
    assert.equal(effective.canPublish, false);
    assert.equal(effective.canEditAnyArticle, false);
    assert.equal(effective.canDeleteArticle, false);
    assert.equal(effective.canManageSettings, false);
    assert.equal(effective.canManageAccounts, false);
    assert.equal(effective.canUploadMedia, false);
  });

  it("restricts SUPER_ADMIN reporter preset from publishing or changing settings", () => {
    const effective = intersectPermissionsWithScopes(ALL_TRUE, TOKEN_PRESETS.reporter.scopes);
    assert.equal(effective.canUploadMedia, true);
    assert.equal(effective.canPublish, false);
    assert.equal(effective.canDeleteArticle, false);
    assert.equal(effective.canManageSettings, false);
    assert.equal(effective.canDistribute, false);
  });

  it("never elevates a low-privilege account even with admin scopes", () => {
    const reporterBase = { ...ALL_TRUE };
    for (const k of Object.keys(reporterBase)) reporterBase[k] = false;
    reporterBase.canUploadMedia = true;

    const effective = intersectPermissionsWithScopes(reporterBase, [...ALL_TOKEN_SCOPES]);
    assert.equal(effective.canUploadMedia, true);
    assert.equal(effective.canPublish, false);
    assert.equal(effective.canManageSettings, false);
    assert.equal(effective.canManageAccounts, false);
  });

  it("resolves default safety mode from preset and custom scopes", () => {
    assert.equal(resolveDefaultSafetyMode("reporter"), "safe");
    assert.equal(resolveDefaultSafetyMode("analyst"), "safe");
    assert.equal(resolveDefaultSafetyMode("editor"), "editorial");
    assert.equal(resolveDefaultSafetyMode("moderator"), "editorial");
    assert.equal(resolveDefaultSafetyMode("admin"), "full");
    assert.equal(resolveDefaultSafetyMode("custom", ["studio:read", "articles:publish"]), "editorial");
    assert.equal(resolveDefaultSafetyMode("custom", ["studio:read", "settings:write"]), "full");
    assert.equal(resolveDefaultSafetyMode("custom", ["studio:read"]), "safe");
  });
});
