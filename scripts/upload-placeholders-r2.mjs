import dns from "node:dns";
import { existsSync, readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

dns.setDefaultResultOrder("ipv4first");

const PLACEHOLDERS_DIR = path.resolve(process.cwd(), "public/images/news");
const R2_PREFIX = "placeholders";

const CONTENT_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;

  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    const rawValue = line.slice(eqIndex + 1).trim();
    const value = rawValue.replace(/^["']|["']$/g, "");
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function uploadWithRetry(client, input, attempts = 4) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await client.send(new PutObjectCommand(input));
      return;
    } catch (error) {
      lastError = error;
      if (attempt === attempts) break;
      const delayMs = attempt * 1000;
      console.warn(
        `Retrying ${input.Key} (attempt ${attempt + 1}/${attempts}) after error: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function main() {
  loadEnvLocal();

  const {
    R2_ENDPOINT: endpoint,
    R2_BUCKET_NAME: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = process.env;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Lengkapi R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, dan R2_SECRET_ACCESS_KEY di .env.local.",
    );
  }

  if (!existsSync(PLACEHOLDERS_DIR)) {
    throw new Error(`Direktori placeholder tidak ditemukan: ${PLACEHOLDERS_DIR}`);
  }

  const entries = await readdir(PLACEHOLDERS_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => path.extname(name).toLowerCase() in CONTENT_TYPES)
    .sort();

  if (files.length === 0) {
    console.log("Tidak ada berkas gambar di public/images/news.");
    return;
  }

  const client = new S3Client({
    endpoint,
    region: "auto",
    maxAttempts: 5,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    credentials: { accessKeyId, secretAccessKey },
  });

  for (const filename of files) {
    const filePath = path.join(PLACEHOLDERS_DIR, filename);
    const body = await readFile(filePath);
    const ext = path.extname(filename).toLowerCase();
    const key = `${R2_PREFIX}/${filename}`;

    await uploadWithRetry(client, {
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentLength: body.byteLength,
      ContentType: CONTENT_TYPES[ext],
      CacheControl: "public, max-age=86400",
    });

    console.log(`Uploaded ${key} (${body.byteLength} bytes)`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
