import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import {
  deleteUploadedMediaUrls,
  storeUploadedMedia,
  type UploadKind,
} from "@/lib/media-storage";
import { getPermissions, hasTokenScope } from "@/lib/permissions";
import { getPrisma, hasDatabaseConfig } from "@/lib/prisma";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const AUDIO_TYPES = new Set(["audio/mpeg", "audio/mp3", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm"]);
const PDF_TYPE = "application/pdf";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

export async function POST(request: Request) {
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
    if (file.type !== PDF_TYPE) {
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
    if (!IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { ok: false, error: "Format gambar harus JPEG, PNG, WebP, atau AVIF." },
        { status: 400 },
      );
    }
    const maxBytes = kind === "avatar" ? MAX_AVATAR_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      return NextResponse.json(
        { ok: false, error: `Ukuran gambar maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.` },
        { status: 400 },
      );
    }
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const stored = await storeUploadedMedia({
      buffer,
      contentType: file.type,
      kind,
      originalName: file.name,
    });

    // Automatically index into Central Media Library (DAM)
    let assetId: string | undefined;
    if (hasDatabaseConfig() && kind !== "avatar") {
      try {
        const prisma = getPrisma();
        const width = Number(formData.get("width")) || null;
        const height = Number(formData.get("height")) || null;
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
      contentType: stored.contentType,
    });
  } catch (error) {
    console.error("Media upload error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal mengunggah berkas ke penyimpanan media." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Tidak terautentikasi." }, { status: 401 });
  }
  if (!hasTokenScope(session.account, "media:delete")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menghapus media (media:delete)." }, { status: 403 });
  }

  try {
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
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal membersihkan berkas." }, { status: 400 });
  }
}
