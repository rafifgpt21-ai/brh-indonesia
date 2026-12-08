const MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const MONTHS_FULL_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAYS_ID = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatTimeWib(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${pad2(wib.getUTCHours())}:${pad2(wib.getUTCMinutes())}`;
}

export function formatShortDateWib(iso: string | null): string {
  if (!iso) return "Belum terbit";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${wib.getUTCDate()} ${MONTHS_ID[wib.getUTCMonth()]} ${wib.getUTCFullYear()}, ${pad2(wib.getUTCHours())}:${pad2(wib.getUTCMinutes())} WIB`;
}

export function formatEditionDateWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Edisi Hari Ini";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${DAYS_ID[wib.getUTCDay()]}, ${wib.getUTCDate()} ${MONTHS_ID[wib.getUTCMonth()]} ${wib.getUTCFullYear()}`;
}

export function formatLongDateTimeWib(iso: string | null): string {
  if (!iso) return "Belum terbit";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return `${DAYS_ID[wib.getUTCDay()]}, ${wib.getUTCDate()} ${MONTHS_FULL_ID[wib.getUTCMonth()]} ${wib.getUTCFullYear()} ${pad2(wib.getUTCHours())}:${pad2(wib.getUTCMinutes())} WIB`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function estimateReadMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
