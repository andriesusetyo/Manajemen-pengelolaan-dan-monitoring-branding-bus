# Manual Book Penggunaan Aplikasi Branding Armada

**Nama Aplikasi:** Manajemen Pengelolaan dan Monitoring Branding Bus (*Branding Armada*)  
**Instansi:** Transjakarta — Layanan Bisnis  
**Peran Pengguna:** Admin, Koordinator, dan Petugas Lapangan

---

## 1. Gambaran Umum & Alur Bisnis Utama

Aplikasi **Branding Armada** digunakan untuk mengelola seluruh siklus branding bus dari perencanaan kuota hingga pelaporan tayang ke agency/mitra.

```text
1. Persiapan Master Data (Admin / Koordinator)
   └─ Operator, Tipe Bus, Armada & Jenis Bus, Rute, Renop, Media, Matriks Media, Agency, Sales, Depo/Pool, Alasan, Kerusakan, Checklist Note
                ↓
2. Pembuatan / Impor Order & Cek Ketersediaan (Admin / Koordinator)
   └─ Order baru (BRD-YYYY-NNNN) atau Impor Excel/CSV → Pilih nomor body armada
                ↓
3. Penjadwalan Tugas Pemasangan (Admin / Koordinator)
   └─ Tugas diberikan ke Petugas Lapangan & Depo/Pool
                ↓
4. Eksekusi Lapangan & Pengiriman BA Pemasangan (Petugas Lapangan)
   └─ 4 Langkah: Foto → Checklist → TTD → Kirim BA (mendukung offline via Antrean Unggah)
                ↓
5. Persetujuan Berita Acara Pemasangan (Admin / Koordinator)
   └─ Setujui BA (masa tayang AKTIF) atau Minta Revisi (kembali ke Petugas)
                ↓
6. Impor & Verifikasi Tayang Harian (Admin / Koordinator)
   └─ Impor Dispatch & Realisasi → Hitung Ulang → Verifikasi → Matriks Harian
                ↓
7. Keputusan Tayang & Pelepasan (Admin / Koordinator → Petugas)
   └─ Perpanjang / Ganti Bus / Stop → Jadwal Pelepasan → BA Pelepasan → Order SELESAI
                ↓
8. Pelaporan & Audit (Admin / Koordinator)
   └─ 7 Format Laporan (Excel & PDF) + Audit Log kronologis
```

---

## 2. Matriks Hak Akses Menu per Role

| Menu / Modul | Admin | Koordinator | Petugas Lapangan |
|---|:---:|:---:|:---:|
| **Beranda** | Ya (Lengkap) | Ya (Lengkap) | Ya (KPI Lapangan Saja) |
| **Master Data** | Ya | Ya | Tidak |
| **Order** | Ya | Ya | Tidak |
| **Ketersediaan** | Ya | Ya | Tidak |
| **Tugas & Jadwal** (*Tugas Saya*) | Ya (Semua) | Ya (Semua) | Ya (Hanya Tugas Milik Sendiri) |
| **Antrean Unggah** | Ya | Tidak | Ya |
| **Persetujuan BA** | Ya | Ya | Tidak |
| **Verifikasi Tayang** | Ya | Ya | Tidak |
| **Laporan (7 Format)** | Ya | Ya | Tidak |
| **Audit Log** | Ya | Ya | Tidak |
| **Pengguna** | Ya | Tidak | Tidak |
| **Setelan** | Ya | Tidak | Tidak |
| **Panduan** | Ya | Ya | Ya |

> **Catatan Privasi Data:** Akun **Petugas Lapangan** hanya dapat melihat tugas yang ditugaskan kepadanya, order/unit yang berkaitan dengan tugas tersebut, serta nama agency tanpa nomor telepon maupun alamat. Data Sales dan seluruh pengguna lain disembunyikan.

---

## 3. Panduan Dasar (Berlaku untuk Semua Role)

### 3.1 Instalasi Aplikasi di HP / Desktop (PWA)
1. Buka URL aplikasi di browser **Chrome** (Android/Desktop) atau **Safari** (iPhone/iPad).
2. Klik tombol **Instal Aplikasi** di sidebar/drawer (atau menu browser *Add to Home Screen* / *Tambahkan ke Layar Utama*).
3. Aplikasi dapat dibuka langsung seperti aplikasi native dan mendukung penyimpanan cache lokal saat sinyal lemah.

### 3.2 Login & Sesi Persisten
1. Masukkan **Username** dan **PIN 6 digit**, lalu tekan tombol masuk.
2. Sesi login tersimpan otomatis di perangkat sehingga **browser yang di-refresh tidak akan mengeluarkan Anda**, selama sesi masih berlaku (**12 jam** sejak login).
3. **Aturan Keamanan Login:** Jika salah memasukkan PIN sebanyak **5 kali berturut-turut**, akun akan terkunci otomatis selama **15 menit**.

### 3.3 Wajib Ganti PIN Awal
- Pengguna baru atau pengguna yang baru di-**Reset PIN** oleh Admin akan otomatis diminta mengganti PIN saat pertama kali login.
- Masukkan PIN lama (sementara), buat PIN baru 6 digit yang mudah diingat namun aman, lalu konfirmasi ulang.

### 3.4 Ganti PIN Mandiri & Keluar (Logout)
- **Desktop:** Klik tombol **PIN** atau **Keluar** di bagian kiri bawah sidebar.
- **Mobile:** Buka ikon menu (`≡`) di kiri atas, lalu pilih **Ganti PIN** atau **Keluar**.
- Klik tombol **Muat Ulang** di pojok kanan atas kapan saja untuk menarik data terbaru dari server.

### 3.5 Bekerja Saat Offline
- Bila perangkat kehilangan sinyal, banner peringatan **Sedang offline** akan muncul di bagian atas layar dan aplikasi menampilkan cache lokal terakhir.
- Khusus **Petugas Lapangan** dan **Admin**, foto serta BA yang dikirim saat offline otomatis masuk ke **Antrean Unggah** dan akan terkirim otomatis saat sinyal kembali.

---

## 4. Manual Book Role: ADMIN

Admin bertanggung jawab penuh atas tata kelola sistem, keamanan akun, parameter operasional, dan seluruh proses bisnis operasional.

### 4.1 Manajemen Akun (`Pengguna`)
1. Buka menu **Pengguna**.
2. **Tambah Pengguna Baru:**
   - Klik **Tambah Pengguna**.
   - Isi **Nama**, **Username**, **Peran** (`Admin`, `Koordinator`, atau `Petugas Lapangan`), **NIK**, dan **Bidang**.
   - Simpan; sistem membuat PIN awal dan menandai akun wajib ganti PIN saat login pertama.
3. **Edit Pengguna:** Klik ikon pensil pada baris akun untuk memperbarui data atau peran.
4. **Reset PIN:**
   - Klik ikon **Reset PIN** pada akun pengguna.
   - Konfirmasi pada dialog **Reset PIN Pengguna?**.
   - Sistem membuat PIN sementara acak baru; sampaikan ke pengguna terkait. Pengguna wajib menggantinya saat login berikutnya.
5. **Nonaktifkan / Aktifkan Akun:** Gunakan tombol **Nonaktifkan** untuk mencabut akses tanpa menghapus riwayat data pengguna.

### 4.2 Parameter & Konfigurasi (`Setelan`)
1. Buka menu **Setelan**.
2. Sesuaikan parameter operasional yang diperlukan:
   - `ambang_peringatan` — Ambang peringatan (%) dari target tayang atau rentang waktu untuk memicu status perlu keputusan.
   - `prefix_order` — Awalan nomor order (contoh `BRD` menghasilkan `BRD-2026-0001`).
   - `foto_maks_kb` — Target kompresi foto lapangan berstempel (default `400` KB).
   - `foto_batas_keras_kb` — Batas maksimum foto yang boleh diunggah (default `1000` KB).
   - `pdf_target_kb` — Target ukuran PDF Berita Acara (default `750` KB).
   - `daftar_sisi` — Daftar sisi checklist, dipisahkan tanda titik koma (`;`), contoh: `Kanan; Belakang; Kiri`.
   - `catatan_standar` — 4 butir standar pada bagian Catatan/Informasi Lain BA, dipisahkan tanda titik koma (`;`).
3. Klik **Simpan Setelan**.
4. Bila ada pembaruan file backend, gunakan tombol **Salin Code.gs** untuk menyalin skrip terbaru ke Google Apps Script lalu lakukan **Deploy → Manage deployments → Edit → New version → Deploy**.

### 4.3 Pengelolaan Master Data & Impor Massal (`Master Data`)
Admin (dan Koordinator) mengelola **14 tab master data**:
1. **Armada & Jenis Bus** *(tab utama, mendukung impor)* — berisi **No Body**, **Tipe Bus**, **Jenis Bus**, dan **Operator**.
   - Saat menambah/edit armada atau mengimpor Excel, jika referensi `Tipe Bus`, `Operator`, atau `Jenis Bus` belum ada, sistem akan **otomatis membuatnya** (sesuai kombinasi Tipe + Operator + Jenis).
   - Format impor Excel/CSV 4 kolom: `nomor_body`, `tipe_bus`, `jenis_bus`, `operator` (tetap kompatibel dengan format lama 2 kolom `nomor_body`, `jenis_bus`).
2. **Rute** *(mendukung impor)* — kode rute, nama rute, dan jenis layanan.
3. **Renop** *(mendukung impor)* — kuota armada per kombinasi Rute dan Jenis Bus. Sistem memberi peringatan apabila nilai Renop baru lebih kecil dari jumlah bus yang sedang terisi media.
4. **Operator**, **Tipe Bus**, **Jenis Bus (Ref)** *(mendukung impor)* — referensi struktur armada.
5. **Media** — jenis media iklan (kategori bawaan `Full Body`, `Interior`, `Audio / Video`, atau kategori kustom) dan penanda media **Eksklusif** (mencegah bentrok pada bus yang sama).
6. **Matriks Media** — aturan media apa saja yang tersedia per Tipe Bus (dan override per Jenis Bus).
7. **Agency / Mitra** *(mendukung impor)* — data agency/mitra, PIC, telepon, alamat.
8. **Sales** *(mendukung impor)* — nama, NIK (unik jika diisi), dan telepon.
9. **Depo / Pool**, **Alasan**, **Kerusakan**, **Checklist Note** — referensi jadwal lapangan, berita acara, serta kategori alasan (`Jadwal`, `Ganti Bus`, `Tahan Tayang`, `Stop`, `Perpanjang`, `Revisi BA`, `Lainnya`).

> **Aturan Hapus Permanen:** Data master yang masih dipakai di Order, Baris Order (termasuk `media_ids`), atau Unit Media tidak dapat dihapus permanen; gunakan fitur **Nonaktifkan** agar histori tetap aman.

### 4.4 Operasional Harian & Monitoring
Admin memiliki seluruh akses operasional **Koordinator** (Order, Ketersediaan, Tugas & Jadwal, Persetujuan BA, Verifikasi Tayang, Laporan, Audit Log — lihat **Bagian 5**) sekaligus akses ke **Antrean Unggah** (lihat **Bagian 6.4**) untuk membantu memeriksa/mengirim ulang unggahan bila diperlukan.

---

## 5. Manual Book Role: KOORDINATOR

Koordinator menjalankan dan mengawasi seluruh siklus bisnis harian dari persiapan data, order, jadwal, persetujuan BA, verifikasi tayang, hingga pelaporan.

### 5.1 Memantau Ringkasan Operasional (`Beranda`)
- Periksa KPI utama armada, order berjalan, tugas lapangan, BA menunggu persetujuan, progres tayang, dan peringatan unit yang memerlukan keputusan.

### 5.2 Mengelola Master Data (`Master Data`)
- Sama seperti panduan pada **Bagian 4.3**. Pastikan **Armada & Jenis Bus**, **Rute**, **Renop**, **Matriks Media**, **Agency / Mitra**, dan **Sales** selalu mutakhir sebelum membuat order.

### 5.3 Membuat & Mengimpor Order (`Order`)
#### A. Buat Order Baru (Wizard 3 Langkah)
1. Buka menu **Order**, lalu klik tombol buat order baru.
2. **Langkah 1 — Info Order:** Pilih **Agency / Mitra**, **Sales**, **Tanggal Order**, dan **Catatan Order (Opsional)**. Nomor order otomatis dibuat berurutan dengan format `BRD-YYYY-NNNN` saat disimpan.
3. **Langkah 2 — Baris Order:**
   - Isi **Brand**, **Rute**, **Tipe Bus**, pilih satu atau lebih **Media**, **Jumlah Unit**, **Tanggal Awal & Akhir**, **Pola Hari** (`Hari Kerja` / `Setiap Hari`), dan **Target Tayang** (kosongkan jika mengikuti periode tanggal).
   - Sistem menampilkan sisa kuota Renop secara langsung dan memperingatkan jika jumlah unit melebihi kuota.
   - Klik **Tambah Baris Order** atau **Duplikat** bila dalam satu order terdapat kombinasi rute/media berbeda.
4. **Langkah 3 — Pilih Nomor Body & Simpan:** Pilih nomor body armada sesuai ketersediaan dan pastikan tidak bentrok dengan media eksklusif yang sedang aktif. Simpan order.

#### B. Impor Data Order Aktif (Excel / CSV)
1. Di menu **Order**, buka fitur **Impor Data Order Aktif (Excel / CSV)**.
2. Unduh template dengan kolom:
   `no_order`, `tanggal_order`, `agency`, `sales`, `sales_nik`, `sales_telepon`, `brand`, `rute`, `tipe_bus`, `jenis_bus`, `nomor_body`, `media`, `tanggal_awal`, `tanggal_akhir`, `pola_hari`, `catatan`.
3. Unggah file Excel/CSV; periksa ringkasan **Baris Siap Impor** dan perbaiki baris yang gagal validasi (misalnya tanggal akhir lebih awal dari tanggal awal).
4. Klik **Impor ... Baris**. Data akan dikirim per batch (50 baris per gelombang). Master referensi yang belum ada dapat dibuat otomatis, dan penomoran order kosong otomatis memakai nomor urut tertinggi.

### 5.4 Mengecek Kuota & Slot (`Ketersediaan`)
1. Buka menu **Ketersediaan**.
2. Filter berdasarkan rute, tipe bus, atau media untuk melihat perbandingan **Total Renop**, **Terisi**, dan **Sisa Tersedia**.
3. Gunakan menu ini sebelum menjanjikan slot tayang kepada Agency atau Sales.

### 5.5 Mengelola Tugas & Jadwal Lapangan (`Tugas & Jadwal`)
1. **Buat Tugas Pemasangan / Pelepasan:**
   - Pilih jenis tugas (**PEMASANGAN** atau **PELEPASAN**), unit/armada terkait, **Petugas Lapangan**, **Depo / Pool**, dan **Tanggal Jadwal**.
2. **Jadwal Ulang Tugas:**
   - Klik **Jadwal Ulang** pada tugas yang belum selesai.
   - Isi tanggal baru, pilih **Alasan** (kategori `Jadwal`), dan catatan. Histori tersimpan di riwayat jadwal.
3. **Ganti Bus (Pra-Aktif):**
   - Jika bus belum bisa dipasang sebelum tayang aktif, klik **Ganti Bus**, pilih armada pengganti yang memenuhi syarat, dan wajib isi alasan (`Ganti Bus`).
4. **Catat Kunjungan Gagal:**
   - Bila petugas datang ke depo tetapi bus tidak tersedia/berkendala, klik **Kunjungan Gagal**, pilih alasan dan catatan, lalu klik **Simpan Kunjungan Gagal**. Data ini otomatis masuk ke laporan **Evaluasi per Operator**.

### 5.6 Meninjau & Menyetujui Berita Acara (`Persetujuan BA`)
1. Buka menu **Persetujuan BA**.
2. Gunakan tab filter: **Menunggu**, **Perlu Revisi**, **Disetujui**, dan **Semua**.
3. Buka detail BA untuk memeriksa:
   - Kelengkapan foto (Before, After, Kondisi Bus/Proses),
   - Hasil checklist kerusakan & checklist note,
   - Tanda tangan Petugas, Mitra, dan K3, serta
   - Dokumen PDF Berita Acara.
4. Ambil keputusan:
   - **Setujui BA → Ya, Setujui BA:**
     - Pada BA **Pemasangan**, status unit otomatis berubah menjadi **AKTIF** dan tanggal mulai tayang ditetapkan.
     - Pada BA **Pelepasan**, status unit berubah menjadi **DILEPAS**; jika seluruh unit dalam order sudah **DILEPAS** atau **DIGANTI**, status **Order** otomatis berubah menjadi **SELESAI**.
     - BA yang sudah berstatus **Disetujui** terkunci dan tidak dapat disetujui atau dikirim ulang.
   - **Minta Revisi:**
     - Wajib memilih alasan (kategori `Revisi BA`) dan menuliskan catatan koreksi yang jelas.
     - Status tugas dan BA kembali ke **Perlu Revisi** agar diperbaiki oleh Petugas Lapangan.

### 5.7 Verifikasi Tayang & Pengambilan Keputusan (`Verifikasi Tayang`)
Menu ini memiliki 4 tab berurutan:

1. **Tab `Impor & Hitung`:**
   - Unggah file **Dispatch** dan/atau **Realisasi** harian (Excel/CSV).
   - Klik **Hitung Ulang Tayang**. Pencocokan dilakukan di browser sehingga penyimpanan tetap hemat, lalu hasil `TayangHarian` disimpan sekaligus ke server.
2. **Tab `Verifikasi`:**
   - Tinjau daftar hasil tayang berstatus `DRAFT`.
   - Gunakan **Setujui Semua Normal** untuk menyetujui baris tanpa anomali secara massal.
   - Untuk baris beranomali (`TIDAK_MUNCUL`, `RUTE_BERBEDA`, `HANYA_REALISASI`), periksa satu per satu lalu **Setujui** atau **Tahan** beserta alasan (kategori `Tahan Tayang`).
   - Saat verifikasi memenuhi target tayang atau melewati tanggal akhir hitung, unit otomatis berpindah ke status **MENUNGGU_KEPUTUSAN**.
3. **Tab `Matriks Harian`:**
   - Pantau visual kalender/matriks tayang per unit per hari dalam bulan berjalan untuk mendeteksi pola hari kosong atau anomali.
4. **Tab `Monitoring & Keputusan`:**
   - Tinjau unit yang telah melewati ambang peringatan (`ambang_peringatan`%) atau selesai target.
   - Setiap keputusan wajib mencantumkan alasan:
     - **Perpanjang:** Tambah target hari tayang dan isi alasan (`Perpanjang`), lalu **Simpan Perpanjangan**.
     - **Ganti Bus:** Pindahkan sisa target tayang ke armada pengganti (sistem memeriksa agar tidak bentrok dengan media eksklusif yang sedang aktif pada armada baru).
     - **Stop:** Tentukan tanggal berhenti dan alasan (`Stop`) untuk mengakhiri tayang unit dan melanjutkan ke proses pelepasan.

### 5.8 Mengunduh Laporan (`Laporan`)
1. Buka menu **Laporan**.
2. Pilih salah satu dari **7 Format Laporan Operasional**:
   1. **Laporan Tayang Agency per Order** *(Kategori: Agency)* — ringkasan capaian tayang per bus/brand dilengkapi lampiran foto Before–After.
   2. **Rincian Harian Tayang** *(Internal)* — detail harian tiap unit (sumber data, trip, durasi jadwal, anomali, status verifikasi).
   3. **Rekap Bulanan Tayang** *(Internal)* — akumulasi hari terverifikasi, ditahan, dan tidak muncul dalam bulan terpilih.
   4. **Okupansi Media & Kuota Renop** *(Internal)* — perbandingan kuota Renop, unit terisi, dan sisa slot per rute/tipe/media.
   5. **Arsip Berita Acara** *(Internal)* — daftar lengkap BA pemasangan & pelepasan beserta status, depo, mitra, dan jumlah foto.
   6. **Daftar Anomali & Tahan Tayang** *(Internal)* — seluruh baris beranomali atau ditahan beserta alasan dan catatan.
   7. **Evaluasi per Operator** *(Operator)* — rekap kunjungan gagal, penggantian bus aktif, hari tidak muncul, dan rute berbeda.
3. Atur filter (Order, Operator, Bulan, atau rentang tanggal sesuai laporan).
4. Klik **Unduh Excel** (`.xlsx`, sudah aman dari injeksi formula) atau **Unduh PDF** (`.pdf`).

### 5.9 Meninjau Jejak Perubahan (`Audit Log`)
- Buka menu **Audit Log** untuk memeriksa riwayat perubahan data, nilai lama vs nilai baru, alasan, pelaku, dan waktu perubahan secara kronologis.

---

## 6. Manual Book Role: PETUGAS LAPANGAN

Tampilan **Petugas Lapangan** dirancang ringkas dan ramah layar HP agar fokus pada pekerjaan lapangan, dokumentasi foto, berita acara, dan kondisi sinyal di depo.

### 6.1 Beranda Khusus Lapangan (`Beranda`)
Beranda Petugas hanya menampilkan informasi sesuai proses bisnis lapangan:
- **4 Kartu KPI:**
  - **Tugas Aktif** — jumlah tugas yang sedang harus dikerjakan.
  - **Tugas Terlambat** — tugas aktif yang melewati tanggal jadwal.
  - **Revisi & Menunggu BA** — rincian tugas yang perlu revisi dan BA yang sedang menunggu persetujuan.
  - **Tugas Selesai** — tugas yang BA-nya sudah disetujui.
- **Daftar Tugas Aktif Anda** untuk langsung membuka eksekusi tugas.
- **Status Antrean Unggah Offline** bila ada foto/BA yang belum terkirim.
- **Akses Cepat Lapangan:** tombol langsung ke **Tugas Saya** dan **Antrean Unggah**.

### 6.2 Melihat Daftar Tugas (`Tugas Saya`)
1. Buka menu **Tugas Saya** (sidebar desktop atau tab navigasi bawah HP).
2. Lihat daftar tugas **PEMASANGAN** maupun **PELEPASAN** yang ditugaskan kepada Anda beserta nomor body, brand, rute, media, depo/pool, dan tanggal jadwal.
3. Prioritaskan tugas yang berstatus **PERLU REVISI** (baca catatan penolakan dari Koordinator) dan tugas **terlambat**.
4. Ketuk tugas untuk membuka layar **Eksekusi Tugas** (4 langkah berurutan).

### 6.3 Menjalankan Eksekusi Tugas & Kirim BA (Wizard 4 Langkah)

#### Langkah 1: `Foto` (Dokumentasi Lapangan)
1. Ambil foto langsung dari kamera atau pilih dari galeri sesuai slot yang disediakan:
   - **Before (Hal. 3):** Untuk media *Full Body*, ambil 3 sisi (`Kanan`, `Belakang`, `Kiri`). Untuk media non-full body (mis. *Interior*), ambil foto sesuai area yang tertera.
   - **After (Hal. 3):** Ambil sisi/area yang sama setelah pemasangan atau pelepasan selesai.
   - **Kondisi Bus #1–#3 (Hal. 2):** Dokumentasi kondisi bus / temuan kerusakan.
   - **Foto Proses (Hal. 2):** Dokumentasi proses pengerjaan (opsional/sesuai kebutuhan).
2. Foto otomatis dikompresi di perangkat dan diberi stempel informasi (waktu, depo, nomor body).
3. Jika sebuah foto masuk ke slot yang salah, gunakan pilihan **pindah/remap slot** langsung pada foto tersebut.

#### Langkah 2: `Checklist`
1. Pastikan **tanggal**, **waktu mulai**, **waktu selesai**, dan **depo/pool** sudah sesuai.
2. Lengkapi **Checklist Kerusakan** (sisi, jenis kerusakan, keterangan bila ada temuan).
3. Lengkapi **Checklist Note** (pilih **YA**, **TIDAK**, atau **NA** beserta catatan bila perlu).
4. Isi identitas **Mitra / Agency** (nama & bidang) dan **K3** (nama & NIK).

#### Langkah 3: `TTD` (Tanda Tangan Digital)
1. Minta tanda tangan langsung di layar untuk 3 pihak:
   - **Petugas Lapangan**
   - **Perwakilan Mitra / Agency**
   - **Petugas K3**
2. Gunakan tombol bersihkan bila tanda tangan perlu diulang.

#### Langkah 4: `Kirim BA`
1. Tinjau ringkasan dokumentasi foto, checklist, dan tanda tangan serta pratinjau dokumen BA.
2. Klik **Kirim BA**.
   - **Saat online:** Foto, data BA, dan PDF langsung dikirim ke server; status tugas berubah menjadi **BA_DIKIRIM**.
   - **Saat offline:** Data dan foto disimpan aman di perangkat dan masuk ke **Antrean Unggah** tanpa hilang.

> **Jika BA Diminta Revisi:** Buka tugas berstatus **PERLU REVISI**, baca alasan penolakan dari Koordinator, perbaiki foto/checklist/TTD yang diminta, lalu kirim ulang di langkah **Kirim BA**.

### 6.4 Memantau & Mengirim Ulang Data Offline (`Antrean Unggah`)
1. Buka menu **Antrean Unggah**.
2. Pantau 3 penghitung: **Menunggu**, **Gagal**, dan **Selesai**.
3. Saat perangkat kembali terhubung internet, aplikasi akan mencoba mengirim antrean secara otomatis. Anda juga dapat menekan tombol kirim ulang secara manual.
4. Pengiriman bersifat aman (idempoten berbasis `client_id`), sehingga foto atau BA **tidak akan tersimpan ganda** di Drive maupun Sheets.
5. Setelah terkirim, klik **Bersihkan Selesai** untuk merapikan daftar antrean.

> **Keamanan Draf Perangkat Bersama:** Draf dan foto lokal di perangkat ditandai dengan ID pemilik akun (`owner_id`), sehingga draf tidak akan tertukar antar akun petugas apabila memakai HP yang sama. Foto yang belum terkirim **tidak akan terhapus** saat logout.

---

## 7. Kamus Status Penting

### 7.1 Status Unit Media
| Status | Arti |
|---|---|
| `DIJADWALKAN_PASANG` | Unit sudah masuk order/jadwal dan menunggu pemasangan |
| `MENUNGGU_PERSETUJUAN` | BA pemasangan sudah dikirim petugas, menunggu verifikasi Koordinator/Admin |
| `AKTIF` | BA pemasangan disetujui; masa tayang sedang berjalan |
| `MENUNGGU_KEPUTUSAN` | Target tayang tercapai atau melewati tanggal akhir hitung; perlu keputusan Perpanjang / Ganti Bus / Stop |
| `MENUNGGU_PELEPASAN` | Diputuskan berhenti/ganti bus, menunggu jadwal tugas pelepasan |
| `DIJADWALKAN_LEPAS` | Tugas pelepasan sudah dijadwalkan ke petugas |
| `DILEPAS` | BA pelepasan telah disetujui; unit selesai |
| `DIGANTI` | Unit telah diganti ke armada lain melalui proses Ganti Bus |

### 7.2 Status Tugas & Berita Acara
| Status | Arti |
|---|---|
| `DIJADWALKAN` | Tugas baru dibuat dan terjadwal |
| `BERLANGSUNG` | Tugas sedang dikerjakan petugas di lapangan |
| `SELESAI_LAPANGAN` | Pekerjaan lapangan selesai, BA sedang disiapkan |
| `BA_DIKIRIM` | BA sudah dikirim dan menunggu tinjauan Admin/Koordinator |
| `PERLU_REVISI` | BA dikembalikan untuk diperbaiki oleh petugas |
| `DISETUJUI` | BA disetujui dan terkunci (tidak dapat dikirim ulang) |
| `DIBATALKAN` | Tugas dibatalkan |

### 7.3 Status Tayang Harian & Anomali
- **Status:** `DRAFT` (baru dihitung, belum diverifikasi), `TERVERIFIKASI` (sah dihitung tayang), `DITAHAN` (ditahan dengan alasan).
- **Anomali:** `NORMAL`, `TIDAK_MUNCUL`, `RUTE_BERBEDA`, `HANYA_REALISASI`.

---

## 8. Panduan Kendala Umum (Troubleshooting)

| Kendala | Solusi |
|---|---|
| **Akun terkunci saat login** | Tunggu 15 menit setelah 5 kali salah PIN, atau minta **Admin** melakukan **Reset PIN**. |
| **Refresh browser kembali ke login** | Pastikan tidak menekan *Keluar*, tidak memakai mode Incognito, dan sesi belum melewati 12 jam. |
| **Foto/BA tidak terkirim di area depo** | Tidak perlu mengulang dari awal. Buka **Antrean Unggah** saat sinyal sudah stabil, lalu kirim ulang antrean. |
| **Tidak bisa menghapus data Master Data** | Data masih terhubung dengan Order/Baris Order/Unit Media. Gunakan tombol **Nonaktifkan**. |
| **Tidak bisa menambah order di rute tertentu** | Periksa sisa kuota di menu **Ketersediaan** dan pastikan **Matriks Media** mendukung jenis media pada tipe bus tersebut. |
| **Tampilan web terasa lama / belum berubah setelah update** | Tekan tombol **Muat Ulang** di kanan atas, atau tutup dan buka ulang aplikasi agar cache versi terbaru aktif. |
