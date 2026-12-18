import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth";
import { hasTokenScope } from "@/lib/permissions";
import { getIntegrationSettingsServer, getSiteSettingsServer } from "@/lib/site-config";

const copilotSchema = z.object({
  task: z.enum(["takeaways", "headlines", "tags", "eyd_check", "summary"]),
  title: z.string().default(""),
  summary: z.string().default(""),
  plainText: z.string().default(""),
  category: z.string().default("Nasional"),
});

// Common Indonesian journalistic typo/EYD rules for fast offline/builtin checking
const EYD_RULES: Array<{ wrong: RegExp; right: string; note: string }> = [
  { wrong: /\bdi\s+mana\b/gi, right: "di mana (hindari sebagai kata hubung, gunakan 'tempat'/'yang')", note: "Gaya bahasa jurnalistik" },
  { wrong: /\bsekedar\b/gi, right: "sekadar", note: "Baku KBBI" },
  { wrong: /\bpraktek\b/gi, right: "praktik", note: "Baku KBBI" },
  { wrong: /\bresiko\b/gi, right: "risiko", note: "Baku KBBI" },
  { wrong: /\baktifitas\b/gi, right: "aktivitas", note: "Baku KBBI" },
  { wrong: /\banalisa\b/gi, right: "analisis", note: "Baku KBBI" },
  { wrong: /\bsistim\b/gi, right: "sistem", note: "Baku KBBI" },
  { wrong: /\bkwalitas\b/gi, right: "kualitas", note: "Baku KBBI" },
  { wrong: /\bstandart\b/gi, right: "standar", note: "Baku KBBI" },
  { wrong: /\bdetil\b/gi, right: "detail", note: "Baku KBBI" },
  { wrong: /\bkarna\b/gi, right: "karena", note: "Baku KBBI" },
  { wrong: /\bmerubah\b/gi, right: "mengubah", note: "Baku KBBI" },
  { wrong: /\bdi\s+katakan\b/gi, right: "dikatakan", note: "Imbuhan pasif 'di-' dirangkai" },
  { wrong: /\bdi\s+lakukan\b/gi, right: "dilakukan", note: "Imbuhan pasif 'di-' dirangkai" },
];

const STOPWORDS = new Set([
  "yang", "dan", "dari", "untuk", "dengan", "pada", "dalam", "akan", "oleh", "atau",
  "tidak", "telah", "para", "juga", "lebih", "saat", "bahwa", "sebagai", "tersebut",
  "tahun", "hari", "bisa", "dapat", "hanya", "masih", "mulai", "antara", "seperti",
  "menjadi", "secara", "melalui", "hingga", "karena", "namun", "tetapi", "sudah",
  "belum", "agar", "sementara", "indonesia", "pemerintah", "jakarta", "warga",
]);

function runBuiltinCopilot(data: z.infer<typeof copilotSchema>) {
  const sentences = data.plainText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30);

  if (data.task === "takeaways") {
    const picks = sentences.slice(0, 3).map((s) => (s.length > 155 ? `${s.slice(0, 152).trim()}...` : s));
    return {
      provider: "builtin",
      items:
        picks.length > 0
          ? picks
          : [data.summary || "Tambahkan minimal 2 paragraf isi berita untuk menghasilkan 3 poin intisari otomatis."],
    };
  }

  if (data.task === "summary") {
    const first = sentences[0] || data.title;
    const summary = first.length > 195 ? `${first.slice(0, 192).trim()}...` : first;
    return { provider: "builtin", text: summary };
  }

  if (data.task === "headlines") {
    const base = data.title.trim() || sentences[0]?.slice(0, 75) || "Laporan Terbaru BRH Indonesia";
    const short = base.length > 68 ? `${base.slice(0, 65).trim()}...` : base;
    return {
      provider: "builtin",
      items: [
        short,
        `${data.category}: ${short}`,
        `Fakta Utama di Balik ${short.replace(/^(Fakta Utama|Mengapa|Di Balik)\s+/i, "")}`,
      ],
    };
  }

  if (data.task === "tags") {
    const freq = new Map<string, number>();
    const words = `${data.title} ${data.summary} ${data.plainText}`
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/);
    for (const raw of words) {
      const w = raw.toLowerCase();
      if (w.length < 4 || STOPWORDS.has(w) || /^\d+$/.test(w)) continue;
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
    const top = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));
    return { provider: "builtin", items: top };
  }

  // eyd_check
  const full = `${data.title}\n${data.summary}\n${data.plainText}`;
  const findings: string[] = [];
  for (const rule of EYD_RULES) {
    const m = full.match(rule.wrong);
    if (m) {
      findings.push(`"${m[0]}" → disarankan "${rule.right}" (${rule.note}).`);
    }
  }
  const longSentences = sentences.filter((s) => s.split(/\s+/).length > 32).length;
  if (longSentences > 0) {
    findings.push(`Ditemukan ${longSentences} kalimat panjang (> 32 kata). Pertimbangkan memecah menjadi 2 kalimat agar lebih nyaman dibaca di HP.`);
  }
  if (data.title.length > 95) {
    findings.push("Judul melebihi 95 karakter; pertimbangkan judul lebih ringkas agar tidak terpotong di Google & WhatsApp.");
  }
  if (findings.length === 0) {
    findings.push("Tidak ditemukan kata tidak baku umum. Struktur kalimat sudah ringkas dan nyaman dibaca.");
  }
  return { provider: "builtin", items: findings };
}

async function runExternalAi(
  data: z.infer<typeof copilotSchema>,
  provider: "gemini" | "openai",
  apiKey: string,
  model: string,
): Promise<{ provider: string; items?: string[]; text?: string } | null> {
  const promptMap: Record<typeof data.task, string> = {
    takeaways: `Buat tepat 3 poin intisari berita bahasa Indonesia yang faktual, netral, dan masing-masing maksimal 22 kata. Jawab sebagai JSON array of strings saja. Judul: ${data.title}\nIsi: ${data.plainText.slice(0, 3500)}`,
    headlines: `Sarankan 3 alternatif judul berita bahasa Indonesia yang kuat, faktual, tidak clickbait, dan optimal untuk Google Discover (55-80 karakter). Jawab sebagai JSON array of strings saja. Judul saat ini: ${data.title}\nRingkasan: ${data.summary}`,
    tags: `Sarankan 5 topik/tag berita bahasa Indonesia yang relevan (1-3 kata per tag). Jawab sebagai JSON array of strings saja. Judul: ${data.title}\nIsi: ${data.plainText.slice(0, 2000)}`,
    eyd_check: `Periksa ejaan KBBI/EYD V, typo, dan keterbacaan naskah berita bahasa Indonesia ini. Berikan maksimal 5 catatan perbaikan singkat sebagai JSON array of strings saja. Naskah: ${data.title}\n${data.summary}\n${data.plainText.slice(0, 3500)}`,
    summary: `Buat 1 kalimat ringkasan berita bahasa Indonesia yang padat dan lugas (120-180 karakter). Jawab teks ringkasan saja. Judul: ${data.title}\nIsi: ${data.plainText.slice(0, 3000)}`,
  };
  const prompt = promptMap[data.task];

  try {
    let rawText = "";
    if (provider === "gemini") {
      const m = model || "gemini-2.5-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        },
      );
      if (!res.ok) return null;
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else {
      const m = model || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: m,
          messages: [
            { role: "system", content: "Kamu adalah editor bahasa Indonesia profesional di meja redaksi berita." },
            { role: "user", content: prompt },
          ],
          temperature: 0.4,
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content ?? "";
    }

    const cleaned = rawText.replace(/^```json\s*|\s*```$/g, "").trim();
    if (data.task === "summary") {
      return { provider, text: cleaned.slice(0, 260) };
    }
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      return {
        provider,
        items: parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 6),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ ok: false, error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  if (!hasTokenScope(session.account, "copilot:use")) {
    return NextResponse.json({ ok: false, error: "Token tidak memiliki izin menggunakan Asisten AI (copilot:use)." }, { status: 403 });
  }

  const settings = await getSiteSettingsServer();
  if (!settings.features.aiCopilotEnabled) {
    return NextResponse.json({ ok: false, error: "Asisten AI Redaksi sedang dinonaktifkan di Pengaturan Situs." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Data tidak valid." }, { status: 400 });
  }
  const parsed = copilotSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Permintaan asisten tidak valid." }, { status: 400 });

  const integrations = await getIntegrationSettingsServer(false);
  if (
    (integrations.aiProvider === "gemini" || integrations.aiProvider === "openai") &&
    integrations.aiApiKey
  ) {
    const ext = await runExternalAi(
      parsed.data,
      integrations.aiProvider,
      integrations.aiApiKey,
      integrations.aiModel,
    );
    if (ext) {
      return NextResponse.json({ ok: true, ...ext });
    }
  }

  const fallback = runBuiltinCopilot(parsed.data);
  return NextResponse.json({ ok: true, ...fallback });
}
