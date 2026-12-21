import type { UserRole } from '../types';

export type ManualTabId =
  | 'umum'
  | 'ADMIN'
  | 'KOORDINATOR'
  | 'PETUGAS'
  | 'status'
  | 'bantuan';

export interface ManualStepGroup {
  id: string;
  title: string;
  menu?: string;
  summary: string;
  steps: string[];
  note?: string;
}

export interface ManualRoleSection {
  id: ManualTabId;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  groups: ManualStepGroup[];
}

export interface WorkflowStage {
  step: number;
  title: string;
  actor: string;
  detail: string;
}

export interface AccessMatrixRow {
  menu: string;
  admin: string;
  koordinator: string;
  petugas: string;
}

export interface StatusDictionaryGroup {
  title: string;
  items: Array<{ code: string; meaning: string }>;
}

export interface TroubleshootingItem {
  issue: string;
  solution: string;
}

export const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    step: 1,
    title: 'Persiapan Master Data',
    actor: 'Admin / Koordinator',
    detail: 'Lengkapi Armada & Jenis Bus, Rute, Renop, Media, Matriks Media, Agency, Sales, Depo/Pool, dan referensi checklist.',
  },
  {
    step: 2,
    title: 'Order & Cek Kuota',
    actor: 'Admin / Koordinator',
    detail: 'Buat order baru (BRD-YYYY-NNNN) atau impor Excel/CSV, cek kuota Renop, lalu tetapkan nomor body bus.',
  },
  {
    step: 3,
    title: 'Penjadwalan Tugas',
    actor: 'Admin / Koordinator',
    detail: 'Buat tugas PEMASANGAN atau PELEPASAN lengkap dengan petugas, depo/pool, dan tanggal jadwal.',
  },
  {
    step: 4,
    title: 'Eksekusi Lapangan & BA',
    actor: 'Petugas Lapangan',
    detail: 'Jalankan 4 langkah: Foto → Checklist → Tanda Tangan → Kirim BA (tetap bisa offline via Antrean Unggah).',
  },
  {
    step: 5,
    title: 'Persetujuan BA',
    actor: 'Admin / Koordinator',
    detail: 'Setujui BA pemasangan agar masa tayang AKTIF, atau Minta Revisi jika foto/data belum lengkap.',
  },
  {
    step: 6,
    title: 'Impor & Verifikasi Tayang',
    actor: 'Admin / Koordinator',
    detail: 'Unggah Dispatch/Realisasi, hitung ulang tayang, verifikasi anomali, dan pantau Matriks Harian.',
  },
  {
    step: 7,
    title: 'Keputusan & Pelepasan',
    actor: 'Koordinator → Petugas',
    detail: 'Ambil keputusan Perpanjang, Ganti Bus, atau Stop. Setelah BA Pelepasan disetujui seluruhnya, Order otomatis SELESAI.',
  },
  {
    step: 8,
    title: 'Laporan & Audit',
    actor: 'Admin / Koordinator',
    detail: 'Unduh 7 format laporan operasional (Excel/PDF) dan pantau jejak perubahan melalui Audit Log.',
  },
];

export const ACCESS_MATRIX: AccessMatrixRow[] = [
  { menu: 'Beranda', admin: 'Ya (Lengkap)', koordinator: 'Ya (Lengkap)', petugas: 'Ya (KPI Lapangan)' },
  { menu: 'Master Data', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Order', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Ketersediaan', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Tugas & Jadwal / Tugas Saya', admin: 'Semua', koordinator: 'Semua', petugas: 'Tugas Sendiri' },
  { menu: 'Antrean Unggah', admin: 'Ya', koordinator: 'Tidak', petugas: 'Ya' },
  { menu: 'Persetujuan BA', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Verifikasi Tayang', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Laporan (7 Format)', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Audit Log', admin: 'Ya', koordinator: 'Ya', petugas: 'Tidak' },
  { menu: 'Pengguna', admin: 'Ya', koordinator: 'Tidak', petugas: 'Tidak' },
  { menu: 'Setelan', admin: 'Ya', koordinator: 'Tidak', petugas: 'Tidak' },
  { menu: 'Panduan', admin: 'Ya', koordinator: 'Ya', petugas: 'Ya' },
];

export const MANUAL_SECTIONS: ManualRoleSection[] = [
  {
    id: 'umum',
    title: 'Panduan Dasar Semua Role',
    shortTitle: 'Dasar & Alur',
    description: 'Langkah awal instalasi PWA, login, keamanan PIN, sesi persisten, dan bekerja saat sinyal lemah.',
    badge: 'Semua Role',
    groups: [
      {
        id: 'umum-pwa',
        title: 'Instalasi Aplikasi (PWA)',
        summary: 'Pasang aplikasi di layar utama HP atau desktop agar lebih cepat dibuka dan ramah offline.',
        steps: [
          'Buka tautan aplikasi menggunakan Chrome (Android/Desktop) atau Safari (iPhone/iPad).',
          'Klik tombol Instal Aplikasi di sidebar/drawer atau pilih menu Add to Home Screen / Tambahkan ke Layar Utama pada browser.',
          'Buka aplikasi dari ikon layar utama; data master dan tugas terakhir tetap tersimpan dalam cache perangkat.',
        ],
      },
      {
        id: 'umum-login',
        title: 'Login, Sesi Persisten & Keamanan PIN',
        summary: 'Cara masuk dan aturan perlindungan akun pada aplikasi.',
        steps: [
          'Masukkan Username dan PIN 6 digit, lalu tekan tombol masuk.',
          'Sesi tersimpan otomatis selama 12 jam sehingga browser yang di-refresh tidak akan mengeluarkan Anda.',
          'Jika salah memasukkan PIN 5 kali berturut-turut, akun terkunci otomatis selama 15 menit.',
          'Untuk pengguna baru atau setelah Reset PIN oleh Admin, wajib mengganti PIN sementara sebelum membuka aplikasi.',
        ],
      },
      {
        id: 'umum-akun',
        title: 'Ganti PIN Mandiri, Muat Ulang & Keluar',
        summary: 'Pengaturan sesi harian yang tersedia pada sidebar desktop maupun drawer HP.',
        steps: [
          'Desktop: gunakan tombol PIN atau Keluar pada bagian kiri bawah sidebar.',
          'Mobile: ketuk ikon menu (≡) di kiri atas, lalu pilih Ganti PIN atau Keluar.',
          'Tekan tombol Muat Ulang di kanan atas kapan saja untuk menarik data terbaru dari server.',
          'Saat offline, aplikasi menampilkan peringatan kuning dan tetap memakai cache lokal. Untuk Admin dan Petugas, foto serta BA tersimpan aman di Antrean Unggah.',
        ],
      },
    ],
  },
  {
    id: 'ADMIN',
    title: 'Manual Book Role: Admin',
    shortTitle: 'Admin',
    description: 'Mengelola akun pengguna, reset PIN, parameter sistem, kode backend Apps Script, master data, dan seluruh operasional.',
    badge: 'ADMIN',
    groups: [
      {
        id: 'admin-pengguna',
        title: 'Manajemen Akun & Reset PIN',
        menu: 'Pengguna',
        summary: 'Membuat, memperbarui, menonaktifkan akun, dan mereset PIN pengguna.',
        steps: [
          'Buka menu Pengguna lalu klik Tambah Pengguna.',
          'Isi Nama, Username, Peran (Admin, Koordinator, atau Petugas Lapangan), NIK, dan Bidang, lalu simpan.',
          'Untuk memperbarui data/peran akun, klik ikon pensil pada baris pengguna.',
          'Untuk mereset PIN yang lupa/terkunci, klik ikon Reset PIN lalu konfirmasi. Sampaikan PIN sementara acak ke pengguna; sistem memaksa ganti PIN saat login berikutnya.',
          'Gunakan tombol Nonaktifkan untuk mencabut akses pengguna tanpa menghapus histori transaksi lama.',
        ],
      },
      {
        id: 'admin-setelan',
        title: 'Parameter Operasional & Sinkronisasi Backend',
        menu: 'Setelan',
        summary: 'Mengatur batas peringatan tayang, prefix order, kompresi foto/PDF, dan menyalin Code.gs.',
        steps: [
          'Buka menu Setelan untuk menyesuaikan parameter: ambang_peringatan (%), prefix_order (contoh BRD), foto_maks_kb (400), foto_batas_keras_kb (1000), pdf_target_kb (750), daftar_sisi (pisah titik koma), dan catatan_standar (4 butir BA).',
          'Klik Simpan Setelan agar parameter baru berlaku.',
          'Bila ada pembaruan backend Google Apps Script, klik Salin Code.gs lalu lakukan Deploy → Manage deployments → Edit → New version → Deploy (gunakan URL /exec yang sama).',
        ],
      },
      {
        id: 'admin-master',
        title: 'Kelola Master Data & Impor 4 Kolom Armada',
        menu: 'Master Data',
        summary: 'Menjaga 14 tab referensi termasuk Armada & Jenis Bus, Renop, Media, Agency, dan Sales.',
        steps: [
          'Tab utama Armada & Jenis Bus menampilkan No Body, Tipe Bus, Jenis Bus, dan Operator.',
          'Saat tambah/edit armada atau impor Excel 4 kolom (nomor_body, tipe_bus, jenis_bus, operator), referensi yang belum ada otomatis dibuat sistem (format lama 2 kolom tetap didukung).',
          'Gunakan tombol impor pada tab Rute, Renop, Jenis Bus (Ref), Agency / Mitra, dan Sales sesuai template Excel yang disediakan.',
          'Atur tab Media (termasuk penanda Eksklusif dan kategori kustom) serta Matriks Media agar slot ketersediaan akurat.',
        ],
        note: 'Data master yang masih dipakai Order, Baris Order (termasuk media_ids), atau Unit Media tidak bisa dihapus permanen. Gunakan tombol Nonaktifkan.',
      },
      {
        id: 'admin-operasional',
        title: 'Monitoring Operasional & Bantuan Antrean',
        menu: 'Order · BA · Tayang · Antrean Unggah',
        summary: 'Admin dapat menjalankan seluruh fungsi Koordinator sekaligus membantu memantau Antrean Unggah.',
        steps: [
          'Ikuti langkah proses bisnis harian Order, Ketersediaan, Tugas & Jadwal, Persetujuan BA, Verifikasi Tayang, Laporan, dan Audit Log pada tab Koordinator.',
          'Buka menu Antrean Unggah jika diperlukan untuk memeriksa status item offline (Menunggu, Gagal, Selesai) dan membantu kirim ulang.',
        ],
      },
    ],
  },
  {
    id: 'KOORDINATOR',
    title: 'Manual Book Role: Koordinator',
    shortTitle: 'Koordinator',
    description: 'Menjalankan siklus bisnis harian mulai dari master data, order, kuota, jadwal, persetujuan BA, tayang, hingga laporan.',
    badge: 'KOORDINATOR',
    groups: [
      {
        id: 'koor-beranda',
        title: 'Memantau KPI & Peringatan Operasional',
        menu: 'Beranda',
        summary: 'Ringkasan seluruh armada, order berjalan, BA menunggu, progres tayang, dan alert keputusan.',
        steps: [
          'Periksa kartu ringkasan KPI pada Beranda di awal hari kerja.',
          'Tindak lanjuti BA yang masih menunggu persetujuan serta unit yang telah mencapai target atau melewati ambang peringatan.',
        ],
      },
      {
        id: 'koor-master',
        title: 'Memelihara Master Data & Kuota Renop',
        menu: 'Master Data',
        summary: 'Pastikan data Armada & Jenis Bus, Rute, Renop, Matriks Media, Agency, dan Sales selalu mutakhir.',
        steps: [
          'Buka Master Data dan pilih tab sesuai data yang akan diperbarui (14 tab tersedia).',
          'Pastikan setiap armada memiliki pasangan Tipe Bus, Jenis Bus, dan Operator yang benar pada tab Armada & Jenis Bus.',
          'Perbarui kuota pada tab Renop; sistem memberi peringatan jika kuota baru lebih kecil dari jumlah unit bus yang sedang terisi.',
          'Atur ketersediaan media pada tab Matriks Media (bisa default per Tipe Bus atau override per Jenis Bus).',
        ],
      },
      {
        id: 'koor-order',
        title: 'Membuat Order Baru & Impor Data Order',
        menu: 'Order',
        summary: 'Mencatat kontrak iklan baru secara manual (wizard 3 langkah) atau impor massal Excel/CSV.',
        steps: [
          'Wizard Langkah 1 (Info Order): pilih Agency / Mitra, Sales, Tanggal Order, dan catatan opsional. Nomor order otomatis berformat BRD-YYYY-NNNN.',
          'Wizard Langkah 2 (Baris Order): isi Brand, Rute, Tipe Bus, Media, Jumlah Unit, Tanggal Awal & Akhir, Pola Hari (Hari Kerja / Setiap Hari), dan Target Tayang. Gunakan Tambah Baris Order atau Duplikat jika kombinasi berbeda.',
          'Wizard Langkah 3 (Pilih Nomor Body): pilih bus yang tersedia dan tidak bentrok media eksklusif, lalu simpan order.',
          'Impor Excel/CSV: buka Impor Data Order Aktif, gunakan kolom template (no_order, tanggal_order, agency, sales, sales_nik, sales_telepon, brand, rute, tipe_bus, jenis_bus, nomor_body, media, tanggal_awal, tanggal_akhir, pola_hari, catatan), periksa validasi tanggal & kuota, lalu klik Impor.',
        ],
        note: 'Order kosong otomatis diberi nomor urut tertinggi agar tidak pernah duplikat. Impor berjalan per batch 50 baris.',
      },
      {
        id: 'koor-ketersediaan',
        title: 'Mengecek Sisa Kuota Media',
        menu: 'Ketersediaan',
        summary: 'Cek slot tersedia sebelum menyepakati penempatan unit baru dengan Agency atau Sales.',
        steps: [
          'Buka menu Ketersediaan.',
          'Filter berdasarkan Rute, Tipe Bus, atau Media untuk melihat Total Renop, Terisi, dan Sisa Tersedia.',
        ],
      },
      {
        id: 'koor-tugas',
        title: 'Penjadwalan, Jadwal Ulang, Ganti Bus & Kunjungan Gagal',
        menu: 'Tugas & Jadwal',
        summary: 'Mengatur pekerjaan pemasangan atau pelepasan bagi petugas lapangan.',
        steps: [
          'Buat tugas baru dengan memilih jenis (PEMASANGAN atau PELEPASAN), unit/armada, Petugas Lapangan, Depo / Pool, dan tanggal jadwal.',
          'Gunakan tombol Jadwal Ulang jika jadwal berubah; wajib pilih alasan kategori Jadwal dan catatan.',
          'Gunakan tombol Ganti Bus untuk menukar bus sebelum masa tayang aktif; wajib pilih alasan Ganti Bus.',
          'Bila petugas terkendala di depo dan bus tidak dapat dikerjakan, klik Kunjungan Gagal, isi alasan & catatan, lalu Simpan Kunjungan Gagal.',
        ],
      },
      {
        id: 'koor-ba',
        title: 'Meninjau & Menyetujui Berita Acara',
        menu: 'Persetujuan BA',
        summary: 'Validasi dokumentasi lapangan sebelum mengaktifkan atau mengakhiri masa tayang unit.',
        steps: [
          'Gunakan filter tab: Menunggu, Perlu Revisi, Disetujui, atau Semua.',
          'Periksa foto Before/After/Kondisi, checklist kerusakan & catatan, tanda tangan 3 pihak, serta file PDF BA.',
          'Klik Setujui BA → Ya, Setujui BA jika valid. Pada Pemasangan unit berubah AKTIF; pada Pelepasan unit berubah DILEPAS dan Order otomatis SELESAI jika seluruh unit sudah DILEPAS/DIGANTI.',
          'Klik Minta Revisi jika perlu perbaikan; wajib pilih alasan Revisi BA dan tulis catatan koreksi untuk petugas.',
        ],
        note: 'BA yang sudah berstatus DISETUJUI terkunci dan tidak dapat disetujui atau dikirim ulang.',
      },
      {
        id: 'koor-tayang',
        title: 'Verifikasi Tayang & Keputusan Unit',
        menu: 'Verifikasi Tayang',
        summary: 'Kelola 4 tab berurutan: Impor & Hitung, Verifikasi, Matriks Harian, dan Monitoring & Keputusan.',
        steps: [
          'Tab Impor & Hitung: unggah file Dispatch dan/atau Realisasi harian lalu klik Hitung Ulang Tayang.',
          'Tab Verifikasi: klik Setujui Semua Normal untuk baris valid, lalu tinjau manual baris anomali (Setujui atau Tahan dengan alasan Tahan Tayang). Unit yang memenuhi target atau melewati tanggal akhir hitung otomatis masuk MENUNGGU_KEPUTUSAN.',
          'Tab Matriks Harian: tinjau kalender tayang bulanan tiap unit untuk melihat pola hari kosong/anomali.',
          'Tab Monitoring & Keputusan: pilih Perpanjang (tambah target hari), Ganti Bus (pindahkan sisa target ke armada baru tanpa bentrok eksklusif), atau Stop (akhiri tayang untuk lanjut pelepasan). Semua keputusan wajib mencantumkan alasan.',
        ],
      },
      {
        id: 'koor-laporan',
        title: 'Unduh 7 Format Laporan & Cek Audit Log',
        menu: 'Laporan · Audit Log',
        summary: 'Ekspor laporan Excel/PDF dan lacak riwayat perubahan sistem.',
        steps: [
          'Pilih salah satu dari 7 format di menu Laporan: (1) Laporan Tayang Agency per Order, (2) Rincian Harian Tayang, (3) Rekap Bulanan Tayang, (4) Okupansi Media & Kuota Renop, (5) Arsip Berita Acara, (6) Daftar Anomali & Tahan Tayang, (7) Evaluasi per Operator.',
          'Sesuaikan filter Order, Operator, Bulan, atau rentang tanggal.',
          'Klik Unduh Excel (.xlsx, aman dari injeksi formula) atau Unduh PDF (.pdf).',
          'Buka menu Audit Log bila perlu memeriksa siapa mengubah data apa, nilai lama vs baru, waktu, dan alasannya.',
        ],
      },
    ],
  },
  {
    id: 'PETUGAS',
    title: 'Manual Book Role: Petugas Lapangan',
    shortTitle: 'Petugas Lapangan',
    description: 'Panduan ringkas ramah HP untuk mengerjakan tugas pemasangan/pelepasan, foto, checklist, tanda tangan, BA, dan mode offline.',
    badge: 'PETUGAS',
    groups: [
      {
        id: 'ptg-beranda',
        title: 'Memahami Beranda Khusus Lapangan',
        menu: 'Beranda',
        summary: 'Beranda Anda hanya menampilkan KPI dan akses cepat sesuai tugas lapangan.',
        steps: [
          'Pantau 4 KPI utama: Tugas Aktif, Tugas Terlambat, Revisi & Menunggu BA, dan Tugas Selesai.',
          'Buka langsung pekerjaan dari daftar Tugas Aktif Anda atau tombol Akses Cepat ke Tugas Saya dan Antrean Unggah.',
          'Perhatikan panel Antrean Unggah Offline jika masih ada foto atau BA yang menunggu sinyal.',
        ],
      },
      {
        id: 'ptg-tugas',
        title: 'Memilih & Memprioritaskan Tugas',
        menu: 'Tugas Saya',
        summary: 'Anda hanya melihat tugas yang ditugaskan langsung kepada akun Anda.',
        steps: [
          'Buka menu Tugas Saya dari sidebar atau tab bawah HP.',
          'Prioritaskan tugas berstatus PERLU REVISI (baca catatan koreksi Koordinator) dan tugas yang terlambat.',
          'Ketuk kartu tugas untuk membuka alur Eksekusi Tugas 4 langkah.',
        ],
      },
      {
        id: 'ptg-wizard-1',
        title: 'Langkah 1: Pengambilan Foto',
        menu: 'Eksekusi Tugas · Foto',
        summary: 'Dokumentasi otomatis dikompresi dan diberi stempel waktu, depo, serta nomor body.',
        steps: [
          'Ambil foto Before (Hal. 3): untuk Full Body ambil 3 sisi (Kanan, Belakang, Kiri); untuk media non-full body ambil area yang sesuai.',
          'Ambil foto After (Hal. 3) pada sisi/area yang sama setelah pengerjaan selesai.',
          'Tambahkan foto Kondisi Bus #1–#3 (Hal. 2) bila ada temuan dan Foto Proses (Hal. 2) bila diperlukan.',
          'Jika foto terlanjur masuk slot yang salah, gunakan pilihan pindah/remap slot langsung pada kartu foto.',
        ],
      },
      {
        id: 'ptg-wizard-2',
        title: 'Langkah 2: Mengisi Checklist',
        menu: 'Eksekusi Tugas · Checklist',
        summary: 'Lengkapi data pelaksanaan, temuan kerusakan, dan identitas pihak terkait.',
        steps: [
          'Pastikan tanggal, waktu mulai, waktu selesai, dan depo/pool sudah sesuai.',
          'Catat temuan pada Checklist Kerusakan (sisi, jenis kerusakan, keterangan).',
          'Isi Checklist Note dengan pilihan YA, TIDAK, atau NA beserta catatan tambahan bila perlu.',
          'Masukkan nama & bidang perwakilan Mitra/Agency serta nama & NIK petugas K3.',
        ],
      },
      {
        id: 'ptg-wizard-3',
        title: 'Langkah 3: Tanda Tangan Digital (TTD)',
        menu: 'Eksekusi Tugas · TTD',
        summary: 'Ambil tanda tangan ketiga pihak langsung pada layar perangkat.',
        steps: [
          'Tanda tangani kolom Petugas Lapangan.',
          'Minta tanda tangan Perwakilan Mitra / Agency dan Petugas K3.',
          'Gunakan tombol bersihkan bila tanda tangan perlu diulang.',
        ],
      },
      {
        id: 'ptg-wizard-4',
        title: 'Langkah 4: Kirim BA & Menangani Revisi',
        menu: 'Eksekusi Tugas · Kirim BA',
        summary: 'Kirim Berita Acara ke Koordinator/Admin baik saat online maupun offline.',
        steps: [
          'Periksa ringkasan foto, checklist, dan tanda tangan pada pratinjau BA.',
          'Klik Kirim BA. Saat online data langsung masuk dengan status BA_DIKIRIM; saat offline tersimpan di Antrean Unggah.',
          'Jika BA dikembalikan berstatus PERLU REVISI, perbaiki bagian yang diminta Koordinator lalu kirim ulang dari langkah Kirim BA.',
        ],
      },
      {
        id: 'ptg-antrean',
        title: 'Mengelola Antrean Unggah Offline',
        menu: 'Antrean Unggah',
        summary: 'Aman dari kehilangan foto/BA dan bebas duplikasi di Drive maupun Sheets.',
        steps: [
          'Buka menu Antrean Unggah untuk melihat jumlah item Menunggu, Gagal, dan Selesai.',
          'Saat perangkat kembali online, sistem mengirim ulang otomatis. Anda juga dapat menekan tombol kirim ulang secara manual.',
          'Pengiriman menggunakan client_id unik sehingga foto/BA tidak pernah tersimpan ganda.',
          'Klik Bersihkan Selesai untuk merapikan daftar setelah semua terkirim.',
        ],
        note: 'Pada HP bersama, draf dan foto lokal dipisahkan berdasarkan pemilik akun (owner_id). Foto yang belum terkirim tidak akan terhapus saat logout.',
      },
    ],
  },
];

export const STATUS_DICTIONARY: StatusDictionaryGroup[] = [
  {
    title: 'Status Unit Media',
    items: [
      { code: 'DIJADWALKAN_PASANG', meaning: 'Unit masuk order/jadwal dan menunggu pemasangan.' },
      { code: 'MENUNGGU_PERSETUJUAN', meaning: 'BA pemasangan sudah dikirim, menunggu tinjauan Admin/Koordinator.' },
      { code: 'AKTIF', meaning: 'BA pemasangan disetujui; masa tayang sedang berjalan.' },
      { code: 'MENUNGGU_KEPUTUSAN', meaning: 'Target tercapai atau lewat tanggal akhir hitung; perlu Perpanjang / Ganti Bus / Stop.' },
      { code: 'MENUNGGU_PELEPASAN', meaning: 'Diputuskan berhenti/diganti, menunggu penjadwalan tugas pelepasan.' },
      { code: 'DIJADWALKAN_LEPAS', meaning: 'Tugas pelepasan telah dijadwalkan ke petugas.' },
      { code: 'DILEPAS', meaning: 'BA pelepasan disetujui; unit selesai.' },
      { code: 'DIGANTI', meaning: 'Unit telah dipindahkan ke armada pengganti.' },
    ],
  },
  {
    title: 'Status Tugas & Berita Acara',
    items: [
      { code: 'DIJADWALKAN', meaning: 'Tugas baru dibuat dan terjadwal.' },
      { code: 'BERLANGSUNG', meaning: 'Tugas sedang dikerjakan di lapangan.' },
      { code: 'SELESAI_LAPANGAN', meaning: 'Pekerjaan lapangan selesai, BA sedang disiapkan.' },
      { code: 'BA_DIKIRIM', meaning: 'BA terkirim dan menunggu persetujuan.' },
      { code: 'PERLU_REVISI', meaning: 'BA dikembalikan untuk diperbaiki oleh petugas.' },
      { code: 'DISETUJUI', meaning: 'BA sah disetujui dan terkunci.' },
      { code: 'DIBATALKAN', meaning: 'Tugas dibatalkan.' },
    ],
  },
  {
    title: 'Status Tayang Harian & Anomali',
    items: [
      { code: 'DRAFT / TERVERIFIKASI / DITAHAN', meaning: 'Status verifikasi baris tayang harian (belum dicek, sah, atau ditahan dengan alasan).' },
      { code: 'NORMAL', meaning: 'Bus muncul sesuai rute order pada data operasional.' },
      { code: 'TIDAK_MUNCUL', meaning: 'Bus tidak tercatat beroperasi pada tanggal tersebut.' },
      { code: 'RUTE_BERBEDA', meaning: 'Bus beroperasi di rute yang berbeda dari order.' },
      { code: 'HANYA_REALISASI', meaning: 'Hanya tercatat pada data realisasi tanpa pasangan dispatch.' },
    ],
  },
];

export const TROUBLESHOOTING_ITEMS: TroubleshootingItem[] = [
  {
    issue: 'Akun terkunci saat login',
    solution: 'Tunggu 15 menit setelah 5 kali salah PIN, atau minta Admin melakukan Reset PIN dari menu Pengguna.',
  },
  {
    issue: 'Refresh browser kembali ke halaman login',
    solution: 'Pastikan tidak menekan Keluar, tidak memakai mode Incognito, dan sesi belum melewati batas 12 jam.',
  },
  {
    issue: 'Foto atau BA tidak terkirim di area depo',
    solution: 'Tidak perlu mengulang input. Buka menu Antrean Unggah saat sinyal kembali stabil lalu kirim ulang antrean.',
  },
  {
    issue: 'Data Master Data tidak dapat dihapus permanen',
    solution: 'Data tersebut masih terhubung dengan Order, Baris Order, atau Unit Media. Gunakan tombol Nonaktifkan.',
  },
  {
    issue: 'Tidak bisa menambah order pada rute tertentu',
    solution: 'Periksa sisa kuota di menu Ketersediaan dan pastikan Matriks Media mendukung media tersebut pada tipe bus terkait.',
  },
  {
    issue: 'Tampilan aplikasi terasa lama / belum diperbarui',
    solution: 'Tekan tombol Muat Ulang di kanan atas, atau tutup lalu buka ulang aplikasi agar cache versi terbaru aktif.',
  },
];

export function getAllowedManualTabs(role: UserRole): ManualTabId[] {
  if (role === 'PETUGAS') {
    return ['PETUGAS', 'umum', 'status', 'bantuan'];
  }
  if (role === 'KOORDINATOR') {
    return ['KOORDINATOR', 'PETUGAS', 'umum', 'status', 'bantuan'];
  }
  return ['ADMIN', 'KOORDINATOR', 'PETUGAS', 'umum', 'status', 'bantuan'];
}
