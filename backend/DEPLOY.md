# Panduan Deploy Backend Google Apps Script (5 Langkah)

1. **Buat Google Sheets baru** di Google Drive akun kerja Anda (misal beri nama `DB Branding Armada Transjakarta`).
2. **Buka Apps Script Editor**: dari Google Sheets, klik menu **Extensions > Apps Script**, hapus isi file `Code.gs` bawaan, lalu salin seluruh isi file `backend/Code.gs` ke dalamnya dan simpan (**Ctrl+S / Cmd+S**).
3. **Jalankan `setupSpreadsheet()`**: pada dropdown fungsi di toolbar Apps Script, pilih `setupSpreadsheet` lalu klik **Run**. Berikan izin akses Google Sheets & Google Drive saat diminta. Setelah selesai, buka tab **Execution Log** untuk mencatat **username `admin`** dan **PIN awal 6 digit acak** (wajib diganti saat login pertama).
4. **Deploy sebagai Web App**: klik **Deploy > New deployment**, pilih jenis **Web app**. Atur **Execute as: Me** dan **Who has access: Anyone** (keamanan data dijaga oleh autentikasi username/PIN + token sesi di tab `Sesi`). Klik **Deploy**, lalu salin URL Web App yang berakhiran `/exec`.
5. **Hubungkan ke Frontend**: buka file `src/config.ts`, tempel URL Web App tersebut ke konstanta `API_URL`, lalu build ulang (`npm run build`) dan deploy frontend PWA Anda. Selama `API_URL` masih kosong, aplikasi berjalan otomatis dalam **Mode Demo**.
