import "server-only";

import dns from "node:dns";
import net from "node:net";
import { S3Client } from "@aws-sdk/client-s3";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore in runtimes where DNS ordering cannot be configured
}

try {
  if (typeof net.setDefaultAutoSelectFamily === "function") {
    net.setDefaultAutoSelectFamily(false);
  }
} catch {
  // Ignore in runtimes where autoSelectFamily cannot be configured
}

let storage: { client: S3Client; bucket: string } | undefined;

export function hasR2Config(): boolean {
  const {
    R2_ENDPOINT: endpoint,
    R2_BUCKET_NAME: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;

  return Boolean(endpoint && bucket && accessKeyId && secretAccessKey);
}

export function getR2() {
  if (storage) return storage;

  const {
    R2_ENDPOINT: endpoint,
    R2_BUCKET_NAME: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Set R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY to use R2.",
    );
  }

  storage = {
    bucket,
    client: new S3Client({
      endpoint,
      region: "auto",
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: { accessKeyId, secretAccessKey },
    }),
  };

  return storage;
}
