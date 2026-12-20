import { API_URL, IS_DEMO_MODE } from '../config';
import type { ApiResponse } from '../types';
import { demoDispatch } from './demoStore';

// Token sesi disimpan di memori JavaScript agar tidak terekspos di localStorage.
let memoryToken = '';

export function setSessionToken(token: string) {
  memoryToken = token;
}

export function getSessionToken(): string {
  return memoryToken;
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
