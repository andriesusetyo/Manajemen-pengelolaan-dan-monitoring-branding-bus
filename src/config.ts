// Konfigurasi aplikasi utama.
// Biarkan API_URL kosong untuk menjalankan Mode Demo (data contoh di memori).
// Isi dengan URL Web App Google Apps Script setelah deploy (contoh: "https://script.google.com/macros/s/XXXX/exec").
export const API_URL = 'https://script.google.com/macros/s/AKfycbw_hL1tIDleLmLzbiTlWaoQkSy0lShuHmsEihZiVT3KSRylTE4kO0ayaH2vnfD7YZYY3g/exec';

export const APP_META = {
  fullName: 'Manajemen Pengelolaan dan Monitoring Branding Busa',
  shortName: 'Branding Armada',
  organization: 'Transjakarta — Layanan Bisnis',
  stageLabel: 'Tahap 1 · Fondasi & Master Data',
  appLogoUrl: '/app-logo.png',
  baLogoUrl: '/tj-ba-logo.png',
  // Sumber asli di public/assets/aistudio/ tetap dipertahankan untuk resolusi tinggi Berita Acara
  baLogoSourceUrl: '/assets/aistudio/lg-65df344690108-Transjakarta_86194b25.webp',
  appLogoSourceUrl: '/assets/aistudio/1796828465090_9c43780f.png',
};

export const IS_DEMO_MODE = !API_URL.trim();

export const SECURITY_RULES = {
  pinLength: 6,
  maxFailedLogin: 5,
  lockoutMinutes: 15,
  sessionHours: 12,
};

export const DRIVE_FOLDERS = {
  fotoRoot: 'Foto',
  baRoot: 'BA',
};
