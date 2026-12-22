import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { MAX_SERVER_IMAGE_BYTES } from "@/lib/image-formats";
import {
  deleteUploadedMediaUrls,
  storeUploadedMedia,
  type UploadKind,
} from "@/lib/media-storage";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";
import {
  ImageOptimizationError,
  optimizeImageForWeb,
  type ImageUploadKind,
} from "@/lib/server-image-optimizer";

export const runtime = "nodejs";

const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm"]);
const PDF_TYPE = "application/pdf";

const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    return await handleUploadPost(request);
  } catch (error) {
    if (error instanceof ImageOptimizationError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    console.error("Unhandled media upload error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memproses unggahan media di server. Silakan coba lagi." },
      { status: 500 },
    );
  }
}

async function handleUploadPost(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal membaca berkas unggahan." }, { status: 400 });
  }

  const rawKind = String(formData.get("kind") ?? "image");
  const kind: UploadKind =
    rawKind === "cover" ||
    rawKind === "image" ||
    rawKind === "pdf" ||
    rawKind === "avatar" ||
    rawKind === "audio" ||
    rawKind === "banner"
      ? rawKind
      : "image";

  const perms = getPermissions(session.account);
  if ((kind !== "avatar" && !perms.canUploadMedia) || !hasTokenScope(session.account, "media:upload")) {
    return NextResponse.json(
      { ok: false, error: "Akun atau token Anda tidak memiliki izin mengunggah media." },
      { status: 403 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Berkas tidak ditemukan." }, { status: 400 });
  }

  if (kind === "pdf") {
    if (file.type !== PDF_TYPE && !file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ ok: false, error: "Hanya berkas PDF yang diperbolehkan." }, { status: 400 });
    }
    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ ok: false, error: "Ukuran PDF maksimal 20 MB." }, { status: 400 });
    }
  } else if (kind === "audio") {
    if (!AUDIO_TYPES.has(file.type)) {
      return NextResponse.json({ ok: false, error: "Format audio harus MP3, M4A, WAV, OGG, atau WebM." }, { status: 400 });
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ ok: false, error: "Ukuran audio maksimal 25 MB." }, { status: 400 });
    }
  } else {
    if (file.size <= 0) {
      return NextResponse.json({ ok: false, error: "Berkas gambar kosong." }, { status: 400 });
    }
    if (file.size > MAX_SERVER_IMAGE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: `Ukuran berkas gambar maksimal ${Math.round(MAX_SERVER_IMAGE_BYTES / (1024 * 1024))} MB.`,
        },
        { status: 400 },
      );
    }
  }

  try {
    const rawBuffer = Buffer.from(await file.arrayBuffer());
    let finalBuffer: Buffer = rawBuffer;
    let finalContentType = kind === "pdf" ? PDF_TYPE : file.type;
    let width = Number(formData.get("width")) || null;
    let height = Number(formData.get("height")) || null;
    let originalSize = Number(formData.get("originalSize")) || rawBuffer.byteLength;
    let sourceFormat: string | undefined;
    let animated = false;

    if (kind !== "pdf" && kind !== "audio") {
      const clientOptimized = formData.get("clientOptimized") === "1";
      const optimized = await optimizeImageForWeb({
        buffer: rawBuffer,
        kind: kind as ImageUploadKind,
        originalName: file.name,
        mimeType: file.type,
        clientOptimized,
      });

      finalBuffer = optimized.buffer;
      finalContentType = optimized.contentType;
      width = optimized.width;
      height = optimized.height;
      sourceFormat = optimized.sourceFormat;
      animated = optimized.animated;
      if (!originalSize || originalSize < rawBuffer.byteLength) {
        originalSize = rawBuffer.byteLength;
      }
    }

    const stored = await storeUploadedMedia({
      buffer: finalBuffer,
      contentType: finalContentType,
      kind,
      originalName: file.name,
    });

    const savedPercent =
      originalSize > 0
        ? Math.max(0, Math.round((1 - stored.size / originalSize) * 100))
        : 0;

    // Automatically index into Central Media Library (DAM)
    let assetId: string | undefined;
    if (hasDatabaseConfig() && kind !== "avatar") {
      try {
        const prisma = getPrisma();
        const folder = String(formData.get("folder") ?? "Umum").trim() || "Umum";
        const caption = String(formData.get("caption") ?? "").trim();
        const credit = String(formData.get("credit") ?? "BRH Indonesia").trim() || "BRH Indonesia";
        const asset = await prisma.mediaAsset.create({
          data: {
            r2Key: stored.key,
            url: stored.url,
            originalName: file.name,
            mimeType: stored.contentType,
            kind,
            width,
            height,
            sizeBytes: stored.size,
            caption,
            altText: caption || file.name.replace(/\.[^.]+$/, ""),
            credit,
            folder,
            uploadedById: session.account.id,
          },
        });
        assetId = asset.id;
      } catch {
        // Non-blocking
      }
    }

    return NextResponse.json({
      ok: true,
      assetId,
      url: stored.url,
      key: stored.key,
      size: stored.size,
      originalSize,
      savedPercent,
      width,
      height,
      contentType: stored.contentType,
      sourceFormat,
      animated,
    });
  } catch (error) {
    if (error instanceof ImageOptimizationError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    console.error("Media upload error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal mengunggah berkas ke penyimpanan media." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "Tidak terautentikasi." }, { status: 401 });
    }
    if (!hasTokenScope(session.account, "media:delete")) {
      return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menghapus media (media:delete)." }, { status: 403 });
    }

    const body = (await request.json()) as { urls?: unknown };
    const urls = Array.isArray(body.urls)
      ? body.urls.filter((u): u is string => typeof u === "string")
      : [];
    if (urls.length > 0) {
      await deleteUploadedMediaUrls(urls);
      if (hasDatabaseConfig()) {
        const prisma = getPrisma();
        await prisma.mediaAsset.deleteMany({ where: { url: { in: urls } } }).catch(() => {});
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Media delete error:", error);
    return NextResponse.json({ ok: false, error: "Gagal membersihkan berkas." }, { status: 400 });
  }
}
