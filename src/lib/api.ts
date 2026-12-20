import { API_URL, IS_DEMO_MODE } from '../config';
import type { ApiResponse, UserProfile } from '../types';
import { demoDispatch } from './demoStore';

const SESSION_TOKEN_KEY = 'tj_branding_session_token';
const SESSION_USER_KEY = 'tj_branding_session_user';

function safeGetStorage(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function safeSetStorage(key: string, value: string) {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Abaikan jika penyimpanan browser dibatasi (mis. mode privat ketat)
  }
}

// Token sesi disimpan di localStorage (dan disinkronkan ke memori) agar tetap login saat refresh / buka ulang aplikasi.
let memoryToken = safeGetStorage(SESSION_TOKEN_KEY);

export function setSessionToken(token: string) {
  memoryToken = token;
  safeSetStorage(SESSION_TOKEN_KEY, token);
}

export function getSessionToken(): string {
  return memoryToken;
}

export function setStoredUser(user: UserProfile | null) {
  if (!user) {
    safeSetStorage(SESSION_USER_KEY, '');
    return;
  }
  const safeUser: UserProfile = {
    id: user.id,
    username: user.username,
    nama: user.nama,
    peran: user.peran,
    nik: user.nik,
    bidang: user.bidang,
    aktif: user.aktif,
    wajib_ganti_pin: user.wajib_ganti_pin,
    gagal_login: user.gagal_login,
    terkunci_sampai: user.terkunci_sampai,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
  safeSetStorage(SESSION_USER_KEY, JSON.stringify(safeUser));
}

export function getStoredUser(): UserProfile | null {
  const raw = safeGetStorage(SESSION_USER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed || !parsed.id || !parsed.username || !parsed.peran) return null;
    return parsed as UserProfile;
  } catch {
    return null;
  }
}

export function clearSession() {
  memoryToken = '';
  safeSetStorage(SESSION_TOKEN_KEY, '');
  safeSetStorage(SESSION_USER_KEY, '');
}

/**
 * Memanggil backend Google Apps Script via POST text/plain (menghindari CORS preflight).
 * Bila API_URL di config.ts kosong, otomatis dialihkan ke Mode Demo di memori.
 */
export async function apiCall<T>(
  action: string,
  payload: Record<string, unknown> = {},
  tokenOverride?: string
): Promise<ApiResponse<T>> {
  const token = tokenOverride !== undefined ? tokenOverride : memoryToken;

  if (IS_DEMO_MODE) {
    return demoDispatch<T>(action, token, payload);
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
      body: JSON.stringify({ action, token, payload }),
      cache: 'no-store',
    });

    if (!response.ok) {
      return {
        ok: false,
        data: null,
        error: `Gagal menghubungi server (HTTP ${response.status}).`,
      };
    }

    const parsed = (await response.json()) as ApiResponse<T>;
    return parsed;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Koneksi jaringan bermasalah.';
    return {
      ok: false,
      data: null,
      error: navigator.onLine
        ? `Tidak dapat terhubung ke server Apps Script: ${message}`
        : 'Anda sedang offline. Periksa koneksi internet Anda.',
    };
  }
}
