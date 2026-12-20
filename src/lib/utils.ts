/** Normalisasi nomor body: huruf besar tanpa spasi, tanda hubung, dan titik. */
export function normalizeNomorBody(value: string): string {
  return String(value || '')
    .toUpperCase()
    .replace(/[\s.\-]/g, '');
}

/** Generate UUID aman di browser. */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/** Format ISO tanggal/waktu ke format Indonesia (WIB). */
export function formatTanggalID(iso: string, withTime = false): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
  if (!withTime) return datePart;
  const timePart = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
  return `${datePart}, ${timePart} WIB`;
}

/** Hash SHA-256 hex untuk simulasi autentikasi aman di Mode Demo. */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const buffer = await crypto.subtle.digest('SHA-256', encoder.encode(input));
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministik hanya bila Web Crypto tidak tersedia (non-HTTPS lokal lama)
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** Netralkan awalan formula Excel agar file ekspor aman dari formula injection. */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

export function classNames(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const MEDIA_KATEGORI_LABEL: Record<string, string> = {
  FULL_BODY: 'Full Body',
  INTERIOR: 'Interior',
  AUDIO_VIDEO: 'Audio / Video',
};

export const DEFAULT_MEDIA_KATEGORIS = ['FULL_BODY', 'INTERIOR', 'AUDIO_VIDEO'] as const;

export function formatMediaKategori(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '-';
  if (MEDIA_KATEGORI_LABEL[raw]) return MEDIA_KATEGORI_LABEL[raw];
  const upper = raw.toUpperCase();
  if (MEDIA_KATEGORI_LABEL[upper]) return MEDIA_KATEGORI_LABEL[upper];
  // Jika tersimpan sebagai KODE_HURUF_BESAR, tampilkan menjadi Title Case yang rapi
  if (/^[A-Z0-9_]+$/.test(raw)) {
    return raw
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' ');
  }
  return raw;
}

export const ALASAN_KATEGORI_LABEL: Record<string, string> = {
  JADWAL: 'Jadwal',
  GANTI_BUS: 'Ganti Bus',
  TAHAN_TAYANG: 'Tahan Tayang',
  STOP: 'Stop',
  PERPANJANG: 'Perpanjang',
  REVISI_BA: 'Revisi BA',
  LAINNYA: 'Lainnya',
};

export const PERAN_LABEL: Record<string, string> = {
  ADMIN: 'Admin',
  KOORDINATOR: 'Koordinator',
  PETUGAS: 'Petugas Lapangan',
};
