import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import {
  deleteUploadedMediaUrls,
  storeUploadedMedia,
  type UploadKind,
} from "@/lib/media-storage";
import { getPermissions } from "@/lib/permissions";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const PDF_TYPE = "application/pdf";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (compressed images are typically < 300 KB)
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB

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
    rawKind === "cover" || rawKind === "image" || rawKind === "pdf" || rawKind === "avatar"
      ? rawKind
      : "image";

  const perms = getPermissions(session.account);
  if (kind !== "avatar" && !perms.canUploadMedia) {
    return NextResponse.json(
      { ok: false, error: "Akun Anda tidak memiliki izin mengunggah media." },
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

    return NextResponse.json({
      ok: true,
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

  try {
    const body = (await request.json()) as { urls?: unknown };
    const urls = Array.isArray(body.urls)
      ? body.urls.filter((u): u is string => typeof u === "string")
      : [];
    if (urls.length > 0) {
      await deleteUploadedMediaUrls(urls);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Gagal membersihkan berkas." }, { status: 400 });
  }
}
