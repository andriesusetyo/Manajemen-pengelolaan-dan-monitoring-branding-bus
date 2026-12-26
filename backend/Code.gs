/**
 * Backend Google Apps Script Web App
 * Aplikasi: Manajemen Pengelolaan dan Monitoring Branding Bus — Transjakarta
 *
 * Cara deploy: lihat panduan 5 langkah di backend/DEPLOY.md.
 * Jalankan fungsi setupSpreadsheet() satu kali dari editor Apps Script
 * untuk membuat seluruh tab, header, data awal, folder Drive, dan akun admin awal.
 */

var BASE_FIELDS = ['id', 'created_at', 'updated_at', 'created_by', 'aktif'];
var CACHE_CHUNK_LIMIT = 90000; // batas aman di bawah 100 KB per key CacheService
var CACHE_TTL_SECONDS = 21600; // 6 jam
var SESSION_HOURS = 12;
var MAX_FAILED_LOGIN = 5;
var LOCKOUT_MINUTES = 15;

// Definisi skema lengkap seluruh tab (Master & Transaksi)
var SCHEMAS = {
  Operator: BASE_FIELDS.concat(['nama']),
  TipeBus: BASE_FIELDS.concat(['nama']),
  JenisBus: BASE_FIELDS.concat(['label', 'tipe_bus_id', 'operator_id']),
  Armada: BASE_FIELDS.concat(['nomor_body', 'nomor_body_norm', 'jenis_bus_id', 'tipe_bus_id', 'operator_id']),
  Rute: BASE_FIELDS.concat(['kode_rute', 'nama_rute', 'layanan']),
  Renop: BASE_FIELDS.concat(['rute_id', 'jenis_bus_id', 'jumlah', 'tipe_bus_id', 'operator_id']),
  Media: BASE_FIELDS.concat(['kategori', 'nama', 'eksklusif']),
  MatriksMedia: BASE_FIELDS.concat(['tipe_bus_id', 'jenis_bus_id', 'media_id', 'tersedia', 'operator_id']),
  Agency: BASE_FIELDS.concat(['nama', 'pic', 'telepon', 'alamat']),
  Sales: BASE_FIELDS.concat(['nama', 'nik', 'telepon']),
  DepoPool: BASE_FIELDS.concat(['nama']),
  AlasanPerubahan: BASE_FIELDS.concat(['nama', 'kategori']),
  JenisKerusakan: BASE_FIELDS.concat(['nama']),
  ChecklistNote: BASE_FIELDS.concat(['teks', 'urutan']),
  Pengguna: BASE_FIELDS.concat([
    'nama', 'username', 'pin_hash', 'salt', 'peran',
    'nik', 'bidang', 'gagal_login', 'terkunci_sampai', 'wajib_ganti_pin'
  ]),
  Sesi: BASE_FIELDS.concat(['token', 'pengguna_id', 'berlaku_sampai']),
  Setelan: BASE_FIELDS.concat(['kunci', 'nilai']),

  // Tab Transaksi (disiapkan sejak Tahap 1 agar skema konsisten; sales_id dan jenis_bus_id di akhir agar kolom lama tidak bergeser)
  Order: BASE_FIELDS.concat(['no_order', 'tanggal_order', 'agency_id', 'pic_mitra', 'catatan', 'status', 'sales_id']),
  BarisOrder: BASE_FIELDS.concat([
    'order_id', 'brand', 'rute_id', 'tipe_bus_id', 'media_ids',
    'jumlah_unit', 'tanggal_awal', 'tanggal_akhir', 'pola_hari', 'target_tayang', 'jenis_bus_id', 'operator_id'
  ]),
  UnitMedia: BASE_FIELDS.concat([
    'baris_order_id', 'armada_id', 'media_id', 'status', 'target_tayang',
    'tanggal_mulai_tayang', 'tanggal_akhir_hitung', 'induk_unit_id', 'status_nobody'
  ]),
  Tugas: BASE_FIELDS.concat([
    'jenis', 'baris_order_id', 'armada_id', 'petugas_id', 'tanggal_jadwal', 'depo_pool_id', 'status'
  ]),
  RiwayatJadwal: BASE_FIELDS.concat(['tugas_id', 'tanggal_lama', 'tanggal_baru', 'alasan_id', 'catatan']),
  KunjunganGagal: BASE_FIELDS.concat(['tugas_id', 'tanggal', 'alasan_id', 'catatan']),
  Foto: BASE_FIELDS.concat([
    'tugas_id', 'kategori', 'sisi', 'drive_file_id', 'url', 'waktu_ambil', 'depo_pool', 'ukuran_kb', 'client_id'
  ]),
  BeritaAcara: BASE_FIELDS.concat([
    'tugas_id', 'jenis', 'tanggal', 'waktu_mulai', 'waktu_selesai', 'depo_pool',
    'checklist_kerusakan', 'checklist_note', 'nama_mitra', 'bidang_mitra',
    'nama_k3', 'nik_k3', 'ttd_petugas_url', 'ttd_mitra_url', 'ttd_k3_url',
    'pdf_url', 'status', 'alasan_penolakan', 'disetujui_oleh', 'tanggal_persetujuan'
  ]),
  UnggahanTayang: BASE_FIELDS.concat([
    'jenis', 'nama_file', 'tanggal_min', 'tanggal_maks', 'baris_asli', 'baris_disimpan'
  ]),
  DataDispatch: BASE_FIELDS.concat([
    'kunci_unik', 'kode_do', 'kode_trip', 'tanggal', 'nomor_body_norm',
    'kode_rute', 'jadwal_mulai', 'jadwal_selesai', 'unggahan_id'
  ]),
  DataRealisasi: BASE_FIELDS.concat([
    'tanggal', 'nomor_body_norm', 'kode_rute', 'kode_kontrak_renops', 'layanan', 'unggahan_id'
  ]),
  TayangHarian: BASE_FIELDS.concat([
    'unit_media_id', 'tanggal', 'sumber', 'jumlah_trip', 'durasi_menit', 'rute_lain',
    'anomali', 'status', 'alasan_id', 'catatan', 'diverifikasi_oleh', 'tanggal_verifikasi'
  ]),
  Perpanjangan: BASE_FIELDS.concat(['unit_media_id', 'tambahan', 'target_lama', 'target_baru', 'alasan_id', 'catatan']),
  KeputusanStop: BASE_FIELDS.concat(['unit_media_id', 'tanggal_keputusan', 'alasan_id', 'catatan']),
  Penggantian: BASE_FIELDS.concat(['unit_lama_id', 'unit_baru_id', 'tanggal_penggantian', 'sisa_dipindah', 'alasan_id', 'catatan']),
  AuditLog: BASE_FIELDS.concat(['waktu', 'pengguna', 'entitas', 'record_id', 'aksi', 'nilai_lama', 'nilai_baru', 'alasan'])
};

var MASTER_ENTITIES = [
  'Operator', 'TipeBus', 'JenisBus', 'Armada', 'Rute', 'Renop',
  'Media', 'MatriksMedia', 'Agency', 'Sales', 'DepoPool', 'AlasanPerubahan',
  'JenisKerusakan', 'ChecklistNote'
];

// Referensi untuk validasi hapus permanen
var REFERENCE_MAP = {
  Operator: [
    { sheet: 'Armada', field: 'operator_id' },
    { sheet: 'Renop', field: 'operator_id' },
    { sheet: 'MatriksMedia', field: 'operator_id' },
    { sheet: 'BarisOrder', field: 'operator_id' }
  ],
  TipeBus: [
    { sheet: 'Armada', field: 'tipe_bus_id' },
    { sheet: 'Renop', field: 'tipe_bus_id' },
    { sheet: 'MatriksMedia', field: 'tipe_bus_id' },
    { sheet: 'BarisOrder', field: 'tipe_bus_id' }
  ],
  JenisBus: [
    { sheet: 'Armada', field: 'jenis_bus_id' },
    { sheet: 'Renop', field: 'jenis_bus_id' },
    { sheet: 'MatriksMedia', field: 'jenis_bus_id' }
  ],
  Armada: [
    { sheet: 'UnitMedia', field: 'armada_id' },
    { sheet: 'Tugas', field: 'armada_id' }
  ],
  Rute: [
    { sheet: 'Renop', field: 'rute_id' },
    { sheet: 'BarisOrder', field: 'rute_id' }
  ],
  Media: [
    { sheet: 'MatriksMedia', field: 'media_id' },
    { sheet: 'UnitMedia', field: 'media_id' }
  ],
  Agency: [{ sheet: 'Order', field: 'agency_id' }],
  Sales: [{ sheet: 'Order', field: 'sales_id' }],
  DepoPool: [{ sheet: 'Tugas', field: 'depo_pool_id' }],
  AlasanPerubahan: [
    { sheet: 'RiwayatJadwal', field: 'alasan_id' },
    { sheet: 'KunjunganGagal', field: 'alasan_id' },
    { sheet: 'TayangHarian', field: 'alasan_id' },
    { sheet: 'Perpanjangan', field: 'alasan_id' },
    { sheet: 'KeputusanStop', field: 'alasan_id' },
    { sheet: 'Penggantian', field: 'alasan_id' }
  ],
  Pengguna: [{ sheet: 'Tugas', field: 'petugas_id' }]
};

// =========================================================================
// HTTP ENTRYPOINTS
// =========================================================================

function doGet() {
  return jsonResponse({ ok: true, data: { service: 'Branding Armada API', status: 'ready' }, error: null });
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = String(body.action || '').trim();
    var token = String(body.token || '').trim();
    var payload = body.payload || {};

    if (!action) {
      return jsonResponse({ ok: false, data: null, error: 'Action tidak boleh kosong.' });
    }

    // Endpoint publik
    if (action === 'ping') {
      return jsonResponse({ ok: true, data: { waktu: nowIso() }, error: null });
    }
    if (action === 'login') {
      return jsonResponse(handleLogin(payload));
    }

    // Autentikasi wajib untuk semua action selain ping/login
    var auth = verifySession(token);
    if (!auth) {
      return jsonResponse({ ok: false, data: null, error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    }

    var user = auth.user;

    // Jika wajib ganti PIN, batasi akses hanya ke endpoint yang diizinkan
    if (toBool(user.wajib_ganti_pin) && ['logout', 'me', 'changePin'].indexOf(action) === -1) {
      return jsonResponse({ ok: false, data: null, error: 'WAJIB_GANTI_PIN: Anda harus mengganti PIN awal terlebih dahulu.' });
    }

    var result;
    switch (action) {
      case 'logout':
        result = handleLogout(token, user);
        break;
      case 'me':
        result = { ok: true, data: sanitizeUser(user), error: null };
        break;
      case 'changePin':
        result = handleChangePin(user, payload);
        break;
      case 'bootstrap':
        result = handleBootstrap(user);
        break;
      case 'listMaster':
        result = handleListMaster(user, payload);
        break;
      case 'saveMaster':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleSaveMaster(user, payload);
        break;
      case 'setMasterActive':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleSetMasterActive(user, payload);
        break;
      case 'deleteMasterPermanent':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleDeleteMasterPermanent(user, payload);
        break;
      case 'saveMatriksMediaBatch':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleSaveMatriksMediaBatch(user, payload);
        break;
      case 'importMaster':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleImportMaster(user, payload);
        break;
      case 'listUsers':
        requireRoles(user, ['ADMIN']);
        result = { ok: true, data: readSheet('Pengguna').map(sanitizeUser), error: null };
        break;
      case 'saveUser':
        requireRoles(user, ['ADMIN']);
        result = handleSaveUser(user, payload);
        break;
      case 'resetUserPin':
        requireRoles(user, ['ADMIN']);
        result = handleResetUserPin(user, payload);
        break;
      case 'unlockUser':
        requireRoles(user, ['ADMIN']);
        result = handleUnlockUser(user, payload);
        break;
      case 'setUserActive':
        requireRoles(user, ['ADMIN']);
        result = handleSetUserActive(user, payload);
        break;
      case 'saveSetelan':
        requireRoles(user, ['ADMIN']);
        result = handleSaveSetelan(user, payload);
        break;
      case 'listAuditLog':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleListAuditLog(payload);
        break;
      case 'createOrder':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleCreateOrder(user, payload);
        break;
      case 'importOrdersBatch':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleImportOrdersBatch(user, payload);
        break;
      case 'assignUnitMedia':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleAssignUnitMedia(user, payload);
        break;
      case 'createTugas':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleCreateTugas(user, payload);
        break;
      case 'rescheduleTugas':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleRescheduleTugas(user, payload);
        break;
      case 'replacePreActiveBus':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleReplacePreActiveBus(user, payload);
        break;
      case 'recordKunjunganGagal':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleRecordKunjunganGagal(user, payload);
        break;
      case 'cancelTugas':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleCancelTugas(user, payload);
        break;
      case 'cancelOrder':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleCancelOrder(user, payload);
        break;
      case 'startTugas':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleStartTugas(user, payload);
        break;
      case 'uploadFoto':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleUploadFoto(user, payload);
        break;
      case 'uploadTandaTangan':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleUploadTandaTangan(user, payload);
        break;
      case 'submitBeritaAcara':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleSubmitBeritaAcara(user, payload);
        break;
      case 'unlockBeritaAcaraDraft':
        requireRoles(user, ['ADMIN', 'KOORDINATOR', 'PETUGAS']);
        result = handleUnlockBeritaAcaraDraft(user, payload);
        break;
      case 'approveBeritaAcara':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleApproveBeritaAcara(user, payload);
        break;
      case 'rejectBeritaAcara':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleRejectBeritaAcara(user, payload);
        break;
      case 'importDispatchChunk':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleImportDispatchChunk(user, payload);
        break;
      case 'importRealisasiChunk':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleImportRealisasiChunk(user, payload);
        break;
      case 'recalculateTayang':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleRecalculateTayang(user, payload);
        break;
      case 'saveTayangHasilBatch':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleSaveTayangHasilBatch(user, payload);
        break;
      case 'verifyTayangBatch':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleVerifyTayangBatch(user, payload);
        break;
      case 'holdTayang':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleHoldTayang(user, payload);
        break;
      case 'unholdTayang':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleUnholdTayang(user, payload);
        break;
      case 'extendUnitMedia':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleExtendUnitMedia(user, payload);
        break;
      case 'stopUnitMedia':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleStopUnitMedia(user, payload);
        break;
      case 'replaceActiveUnitMedia':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleReplaceActiveUnitMedia(user, payload);
        break;
      case 'replaceBrandUnitMedia':
        requireRoles(user, ['ADMIN', 'KOORDINATOR']);
        result = handleReplaceBrandUnitMedia(user, payload);
        break;
      default:
        result = { ok: false, data: null, error: 'Action tidak dikenal: ' + action };
    }

    return jsonResponse(result);
  } catch (err) {
    return jsonResponse({
      ok: false,
      data: null,
      error: err && err.message ? err.message : 'Terjadi kesalahan pada server.'
    });
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// =========================================================================
// SETUP SPREADSHEET (JALANKAN SEKALI)
// =========================================================================

function setupSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Skrip ini harus terhubung ke Google Sheets (Extensions > Apps Script).');
  }

  // 1. Buat semua tab & sinkronkan header baru dengan aman tanpa menghapus data lama
  var sheetNames = Object.keys(SCHEMAS);
  for (var i = 0; i < sheetNames.length; i++) {
    ensureSheetAndHeaders(sheetNames[i]);
  }

  var systemUser = 'SYSTEM_SETUP';
  var now = nowIso();

  // 2. Data awal Setelan
  if (readSheetRaw('Setelan').length === 0) {
    var defaultSetelan = [
      ['ambang_peringatan', '75'],
      ['prefix_order', 'BRD'],
      ['foto_maks_kb', '400'],
      ['foto_batas_keras_kb', '1000'],
      ['pdf_target_kb', '750'],
      ['daftar_sisi', 'Kanan; Belakang; Kiri'],
      ['catatan_standar', 'Petugas wajib mematuhi prokes dan peraturan operasional Transjakarta.;Harap diperhatikan agar tidak merusak fasilitas Transjakarta (Bus / Halte).;Apabila terjadi kerusakan pada fasilitas Transjakarta akibat kelalaian Mitra menjadi tanggung jawab Mitra.;Sampah hasil pekerjaan menjadi tanggung jawab Mitra untuk membersihkannya kembali.'],
      ['drive_foto_root_id', ''],
      ['drive_ba_root_id', '']
    ];
    appendRows('Setelan', defaultSetelan.map(function (kv) {
      return buildBaseRecord(systemUser, now, { kunci: kv[0], nilai: kv[1] });
    }));
  }

  // 3. Data awal Media
  if (readSheetRaw('Media').length === 0) {
    var defaultMedia = [
      { kategori: 'FULL_BODY', nama: 'Full Body', eksklusif: true },
      { kategori: 'INTERIOR', nama: 'Interior Pembatas', eksklusif: false },
      { kategori: 'INTERIOR', nama: 'Interior Bangku', eksklusif: false },
      { kategori: 'AUDIO_VIDEO', nama: 'Voice Announcer', eksklusif: false },
      { kategori: 'AUDIO_VIDEO', nama: 'Videotron Dalam', eksklusif: false },
      { kategori: 'AUDIO_VIDEO', nama: 'Videotron Luar', eksklusif: false }
    ];
    appendRows('Media', defaultMedia.map(function (m) {
      return buildBaseRecord(systemUser, now, m);
    }));
  }

  // 4. Data awal AlasanPerubahan
  if (readSheetRaw('AlasanPerubahan').length === 0) {
    var defaultAlasan = [
      { kategori: 'JADWAL', nama: 'Permintaan sales / klien' },
      { kategori: 'JADWAL', nama: 'Bus tidak berada di depo/pool' },
      { kategori: 'JADWAL', nama: 'Bus sedang perawatan / trouble' },
      { kategori: 'JADWAL', nama: 'Waktu kerja tidak mencukupi' },
      { kategori: 'GANTI_BUS', nama: 'Bus trouble / kecelakaan' },
      { kategori: 'GANTI_BUS', nama: 'Perubahan penugasan dari operator' },
      { kategori: 'TAHAN_TAYANG', nama: 'Stiker rusak / terkelupas' },
      { kategori: 'TAHAN_TAYANG', nama: 'Data rute tidak sesuai kontrak' },
      { kategori: 'STOP', nama: 'Kontrak berakhir sesuai permintaan klien' },
      { kategori: 'STOP', nama: 'Bus ditarik sementara oleh operator' },
      { kategori: 'PERPANJANG', nama: 'Perpanjangan masa tayang dari klien' },
      { kategori: 'PERPANJANG', nama: 'Kompensasi hari tidak tayang' },
      { kategori: 'REVISI_BA', nama: 'Foto kurang jelas / tidak sesuai sisi' },
      { kategori: 'REVISI_BA', nama: 'Checklist atau catatan belum lengkap' },
      { kategori: 'REVISI_BA', nama: 'Perbaikan data berita acara' },
      { kategori: 'LAINNYA', nama: 'Alasan operasional lainnya' }
    ];
    appendRows('AlasanPerubahan', defaultAlasan.map(function (a) {
      return buildBaseRecord(systemUser, now, a);
    }));
  }

  // 5. Data awal JenisKerusakan
  if (readSheetRaw('JenisKerusakan').length === 0) {
    var defaultKerusakan = ['Cat baret', 'Cat ngelupas', 'Cat retak', 'Cat gompal', 'Penyok', 'Kaca pecah', 'Lainnya'];
    appendRows('JenisKerusakan', defaultKerusakan.map(function (nama) {
      return buildBaseRecord(systemUser, now, { nama: nama });
    }));
  }

  // 6. Data awal ChecklistNote
  if (readSheetRaw('ChecklistNote').length === 0) {
    var defaultNotes = [
      'No body, call center dan sticker blind spot terpasang',
      'Camera serta running text dipastikan tidak tertutup materi sticker',
      'Super grafis terpasang',
      'Materi sticker terpasang sesuai mock up'
    ];
    appendRows('ChecklistNote', defaultNotes.map(function (teks, idx) {
      return buildBaseRecord(systemUser, now, { teks: teks, urutan: idx + 1 });
    }));
  }

  // 6b. Backfill aman tipe_bus_id & operator_id dari relasi JenisBus lama (tanpa menghapus data)
  backfillTipeAndOperatorFromLegacyJenis();

  // 7. Pastikan root folder Drive /Foto dan /BA ada dan simpan ID-nya di Setelan
  ensureDriveRootFolders();

  // 8. Buat akun admin awal dengan PIN acak jika belum ada pengguna
  var users = readSheetRaw('Pengguna');
  if (users.length === 0) {
    var randomPin = generateRandomPin();
    var salt = Utilities.getUuid();
    var pinHash = hashPin(randomPin, salt);
    appendRows('Pengguna', [
      buildBaseRecord(systemUser, now, {
        nama: 'Administrator Utama',
        username: 'admin',
        pin_hash: pinHash,
        salt: salt,
        peran: 'ADMIN',
        nik: '000001',
        bidang: 'Layanan Bisnis',
        gagal_login: 0,
        terkunci_sampai: '',
        wajib_ganti_pin: true
      })
    ]);
    Logger.log('====================================================');
    Logger.log('AKUN ADMIN AWAL BERHASIL DIBUAT');
    Logger.log('Username : admin');
    Logger.log('PIN Awal : ' + randomPin);
    Logger.log('PENTING  : Segera login dan ganti PIN awal ini.');
    Logger.log('====================================================');
  } else {
    Logger.log('Setup selesai. Akun pengguna sudah ada; admin baru tidak dibuat ulang.');
  }

  clearAllEntityCaches();
}

// =========================================================================
// AUTENTIKASI & SESI
// =========================================================================

function handleLogin(payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var pin = String(payload.pin || '').trim();

  if (!username || !/^\d{6}$/.test(pin)) {
    return { ok: false, data: null, error: 'Username dan PIN 6 digit angka wajib diisi.' };
  }

  return withScriptLock(function () {
    var users = readSheet('Pengguna');
    var idx = -1;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].username || '').toLowerCase() === username) {
        idx = i;
        break;
      }
    }

    if (idx === -1 || !toBool(users[idx].aktif)) {
      return { ok: false, data: null, error: 'Username atau PIN tidak sesuai.' };
    }

    var u = users[idx];
    var nowMs = new Date().getTime();
    if (u.terkunci_sampai) {
      var lockUntilMs = new Date(u.terkunci_sampai).getTime();
      if (!isNaN(lockUntilMs) && lockUntilMs > nowMs) {
        var sisaMenit = Math.ceil((lockUntilMs - nowMs) / 60000);
        return {
          ok: false,
          data: null,
          error: 'Akun terkunci sementara karena 5 kali salah PIN. Coba lagi dalam ' + sisaMenit + ' menit.'
        };
      }
    }

    var computed = hashPin(pin, String(u.salt || ''));
    if (computed !== String(u.pin_hash || '')) {
      var gagal = Number(u.gagal_login || 0) + 1;
      var update = { gagal_login: gagal, updated_at: nowIso() };
      var errMsg = 'Username atau PIN tidak sesuai. Percobaan ke-' + gagal + ' dari ' + MAX_FAILED_LOGIN + '.';
      if (gagal >= MAX_FAILED_LOGIN) {
        var lockUntil = new Date(nowMs + LOCKOUT_MINUTES * 60000).toISOString();
        update.terkunci_sampai = lockUntil;
        update.gagal_login = 0;
        errMsg = 'Salah PIN 5 kali. Akun dikunci selama ' + LOCKOUT_MINUTES + ' menit.';
      }
      updateRowById('Pengguna', u.id, update);
      invalidateEntityCache('Pengguna');
      return { ok: false, data: null, error: errMsg };
    }

    // Login berhasil: reset penghitung gagal & buat sesi baru di tab Sesi
    updateRowById('Pengguna', u.id, { gagal_login: 0, terkunci_sampai: '', updated_at: nowIso() });
    invalidateEntityCache('Pengguna');

    var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    var berlakuSampai = new Date(nowMs + SESSION_HOURS * 3600000).toISOString();
    appendRows('Sesi', [
      buildBaseRecord(u.id, nowIso(), {
        token: token,
        pengguna_id: u.id,
        berlaku_sampai: berlakuSampai
      })
    ]);

    var cacheObj = {
      pengguna_id: u.id,
      berlaku_sampai: berlakuSampai
    };
    CacheService.getScriptCache().put('SESI_' + token, JSON.stringify(cacheObj), CACHE_TTL_SECONDS);

    writeAudit(u.username, 'Sesi', u.id, 'LOGIN', '', 'Login berhasil', 'Autentikasi');

    return {
      ok: true,
      data: {
        token: token,
        berlaku_sampai: berlakuSampai,
        user: sanitizeUser(u)
      },
      error: null
    };
  });
}

function handleLogout(token, user) {
  return withScriptLock(function () {
    CacheService.getScriptCache().remove('SESI_' + token);
    var sessions = readSheetRaw('Sesi');
    for (var i = 0; i < sessions.length; i++) {
      if (sessions[i].token === token && toBool(sessions[i].aktif)) {
        updateRowById('Sesi', sessions[i].id, { aktif: false, updated_at: nowIso() });
        break;
      }
    }
    writeAudit(user.username, 'Sesi', user.id, 'LOGOUT', '', 'Logout', 'Autentikasi');
    return { ok: true, data: { logged_out: true }, error: null };
  });
}

function verifySession(token) {
  if (!token) return null;
  var nowMs = new Date().getTime();
  var cache = CacheService.getScriptCache();
  var cachedRaw = cache.get('SESI_' + token);
  var sessionInfo = null;

  if (cachedRaw) {
    try {
      sessionInfo = JSON.parse(cachedRaw);
    } catch (e) {
      sessionInfo = null;
    }
  }

  // Fallback ke tab Sesi pada Google Sheets sebagai sumber kebenaran
  if (!sessionInfo) {
    var rows = readSheetRaw('Sesi');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].token === token && toBool(rows[i].aktif)) {
        sessionInfo = {
          pengguna_id: rows[i].pengguna_id,
          berlaku_sampai: rows[i].berlaku_sampai
        };
        cache.put('SESI_' + token, JSON.stringify(sessionInfo), CACHE_TTL_SECONDS);
        break;
      }
    }
  }

  if (!sessionInfo) return null;
  var expMs = new Date(sessionInfo.berlaku_sampai).getTime();
  if (isNaN(expMs) || expMs < nowMs) {
    cache.remove('SESI_' + token);
    return null;
  }

  var users = readSheet('Pengguna');
  for (var j = 0; j < users.length; j++) {
    if (users[j].id === sessionInfo.pengguna_id && toBool(users[j].aktif)) {
      return { user: users[j], berlaku_sampai: sessionInfo.berlaku_sampai };
    }
  }
  return null;
}

function handleChangePin(user, payload) {
  var pinLama = String(payload.pin_lama || '').trim();
  var pinBaru = String(payload.pin_baru || '').trim();
  if (!/^\d{6}$/.test(pinBaru)) {
    return { ok: false, data: null, error: 'PIN baru harus 6 digit angka.' };
  }
  if (hashPin(pinLama, String(user.salt || '')) !== String(user.pin_hash || '')) {
    return { ok: false, data: null, error: 'PIN lama tidak sesuai.' };
  }
  if (pinLama === pinBaru) {
    return { ok: false, data: null, error: 'PIN baru harus berbeda dari PIN lama.' };
  }

  return withScriptLock(function () {
    var newSalt = Utilities.getUuid();
    var newHash = hashPin(pinBaru, newSalt);
    updateRowById('Pengguna', user.id, {
      salt: newSalt,
      pin_hash: newHash,
      wajib_ganti_pin: false,
      updated_at: nowIso()
    });
    invalidateEntityCache('Pengguna');
    writeAudit(user.username, 'Pengguna', user.id, 'GANTI_PIN', '', 'PIN diperbarui', 'Keamanan akun');
    var updated = getRowById('Pengguna', user.id);
    return { ok: true, data: sanitizeUser(updated), error: null };
  });
}

// =========================================================================
// BOOTSTRAP & MASTER DATA
// =========================================================================

function handleBootstrap(user) {
  var master = {};
  for (var i = 0; i < MASTER_ENTITIES.length; i++) {
    var name = MASTER_ENTITIES[i];
    master[name] = readSheet(name);
  }
  if (backfillTipeAndOperatorIfNeeded(master)) {
    master.Armada = readSheet('Armada');
    master.Renop = readSheet('Renop');
    master.MatriksMedia = readSheet('MatriksMedia');
  }
  var allTugas = readSheet('Tugas').filter(function (t) { return toBool(t.aktif); });
  var visibleTugas = user.peran === 'PETUGAS'
    ? allTugas.filter(function (t) { return !t.petugas_id || t.petugas_id === user.id; })
    : allTugas;
  var visibleIds = {};
  for (var k = 0; k < visibleTugas.length; k++) visibleIds[visibleTugas[k].id] = true;

  var allUsers = readSheet('Pengguna');
  var petugasList = user.peran === 'PETUGAS'
    ? [{ id: user.id, nama: user.nama, username: user.username, nik: user.nik, bidang: user.bidang }]
    : allUsers
        .filter(function (u) { return toBool(u.aktif) && (u.peran === 'PETUGAS' || u.peran === 'ADMIN'); })
        .map(function (u) {
          return { id: u.id, nama: u.nama, username: u.username, nik: u.nik, bidang: u.bidang };
        });

  var unggahanAll = readSheet('UnggahanTayang');
  var unggahanAktif = unggahanAll.filter(function (u) { return toBool(u.aktif); });
  var lastUploadDate = '';
  for (var m = 0; m < unggahanAll.length; m++) {
    var dt = String(unggahanAll[m].tanggal_maks || unggahanAll[m].created_at || '');
    if (dt > lastUploadDate) lastUploadDate = dt;
  }

  var isFieldOnly = user.peran === 'PETUGAS';
  var hasLegacyRaw = isFieldOnly ? false : hasLegacyRawDataRows();

  var visibleBarisIdSet = {};
  var visibleArmadaIdSet = {};
  if (isFieldOnly) {
    for (var vt = 0; vt < visibleTugas.length; vt++) {
      if (visibleTugas[vt].baris_order_id) visibleBarisIdSet[visibleTugas[vt].baris_order_id] = true;
      if (visibleTugas[vt].armada_id) visibleArmadaIdSet[visibleTugas[vt].armada_id] = true;
    }
  }

  var allBarisOrders = readSheet('BarisOrder').map(function (b) {
    var copy = {};
    var keys = Object.keys(b);
    for (var idx = 0; idx < keys.length; idx++) copy[keys[idx]] = b[keys[idx]];
    if (typeof copy.media_ids === 'string') {
      try {
        copy.media_ids = JSON.parse(copy.media_ids);
      } catch (e) {
        copy.media_ids = copy.media_ids ? copy.media_ids.split(',').map(function (s) { return s.trim(); }) : [];
      }
    }
    copy.target_tayang = normalizeTargetTayang(copy.target_tayang);
    return copy;
  });

  var barisOrders = isFieldOnly
    ? allBarisOrders.filter(function (b) { return !!visibleBarisIdSet[b.id]; })
    : allBarisOrders;

  var visibleOrderIdSet = {};
  if (isFieldOnly) {
    for (var vb = 0; vb < barisOrders.length; vb++) {
      if (barisOrders[vb].order_id) visibleOrderIdSet[barisOrders[vb].order_id] = true;
    }
  }

  var allOrders = readSheet('Order');
  var orders = isFieldOnly
    ? allOrders.filter(function (o) { return !!visibleOrderIdSet[o.id]; })
    : allOrders;

  var allUnitMedia = readSheet('UnitMedia').map(function (u) {
    var uCopy = {};
    var uKeys = Object.keys(u);
    for (var ui = 0; ui < uKeys.length; ui++) uCopy[uKeys[ui]] = u[uKeys[ui]];
    uCopy.target_tayang = normalizeTargetTayang(uCopy.target_tayang);
    return uCopy;
  });
  var unitMedia = isFieldOnly
    ? allUnitMedia.filter(function (u) { return !!visibleBarisIdSet[u.baris_order_id] && !!visibleArmadaIdSet[u.armada_id]; })
    : allUnitMedia;

  if (!isFieldOnly && backfillOrderStatusesIfNeeded(allOrders, allBarisOrders, allUnitMedia, user.username)) {
    allOrders = readSheet('Order');
    orders = allOrders;
  }

  if (isFieldOnly) {
    var visibleAgencyIdSet = {};
    for (var vo = 0; vo < orders.length; vo++) {
      if (orders[vo].agency_id) visibleAgencyIdSet[orders[vo].agency_id] = true;
    }
    master.Agency = (master.Agency || [])
      .filter(function (a) { return !!visibleAgencyIdSet[a.id]; })
      .map(function (a) {
        return {
          id: a.id, created_at: a.created_at, updated_at: a.updated_at,
          created_by: a.created_by, aktif: a.aktif,
          nama: a.nama, pic: a.pic, telepon: '', alamat: ''
        };
      });
    master.Sales = [];
  }

  var fotoRows = readSheet('Foto').filter(function (f) { return toBool(f.aktif) && visibleIds[f.tugas_id]; });
  var baRows = readSheet('BeritaAcara')
    .filter(function (b) { return toBool(b.aktif) && visibleIds[b.tugas_id]; })
    .map(function (b) {
      var copy = {};
      var keys = Object.keys(b);
      for (var bi = 0; bi < keys.length; bi++) copy[keys[bi]] = b[keys[bi]];
      copy.checklist_kerusakan = safeParseJsonArray(copy.checklist_kerusakan);
      copy.checklist_note = safeParseJsonArray(copy.checklist_note);
      return copy;
    });

  var data = {
    user: sanitizeUser(user),
    master: master,
    setelan: isFieldOnly
      ? readSheet('Setelan').filter(function (s) {
          return ['foto_maks_kb', 'foto_batas_keras_kb', 'pdf_target_kb', 'daftar_sisi', 'catatan_standar', 'prefix_order', 'ambang_peringatan'].indexOf(String(s.kunci || '')) !== -1;
        })
      : readSheet('Setelan'),
    orders: orders,
    barisOrders: barisOrders,
    unitMedia: unitMedia,
    tugas: visibleTugas,
    riwayatJadwal: readSheet('RiwayatJadwal').filter(function (r) { return visibleIds[r.tugas_id]; }),
    kunjunganGagal: readSheet('KunjunganGagal').filter(function (g) { return visibleIds[g.tugas_id]; }),
    foto: fotoRows,
    beritaAcara: baRows,
    unggahanTayang: isFieldOnly ? [] : unggahanAktif,
    dataDispatch: [],
    dataRealisasi: [],
    hasLegacyRawData: hasLegacyRaw,
    tayangHarian: isFieldOnly ? [] : readSheet('TayangHarian').filter(function (t) { return toBool(t.aktif); }),
    perpanjangan: isFieldOnly ? [] : readSheet('Perpanjangan').filter(function (p) { return toBool(p.aktif); }),
    keputusanStop: isFieldOnly ? [] : readSheet('KeputusanStop').filter(function (k) { return toBool(k.aktif); }),
    penggantian: isFieldOnly ? [] : readSheet('Penggantian').filter(function (g) { return toBool(g.aktif); }),
    petugasList: petugasList,
    lastUploadDate: isFieldOnly ? '' : lastUploadDate
  };
  if (user.peran === 'ADMIN') {
    data.pengguna = allUsers.map(sanitizeUser);
  }
  return { ok: true, data: data, error: null };
}

function hasLegacyRawDataRows() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('LEGACY_RAW_EXISTS');
  if (cached === '1') return true;
  if (cached === '0') return false;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var dSheet = ss.getSheetByName('DataDispatch');
  var rSheet = ss.getSheetByName('DataRealisasi');
  var exists = Boolean((dSheet && dSheet.getLastRow() > 1) || (rSheet && rSheet.getLastRow() > 1));
  cache.put('LEGACY_RAW_EXISTS', exists ? '1' : '0', CACHE_TTL_SECONDS);
  return exists;
}

// =========================================================================
// TAHAP 2: ORDER, UNIT MEDIA, TUGAS & PENJADWALAN
// =========================================================================

function handleCreateOrder(user, payload) {
  var agencyId = String(payload.agency_id || '').trim();
  var salesId = String(payload.sales_id || '').trim();
  var picMitra = String(payload.pic_mitra || '').trim();
  var tanggalOrder = String(payload.tanggal_order || nowIso().slice(0, 10));
  var catatan = String(payload.catatan || '').trim();
  var lines = payload.baris || [];
  if (!agencyId || lines.length === 0) {
    return { ok: false, data: null, error: 'Agency dan minimal satu baris order wajib diisi.' };
  }

  return withScriptLock(function () {
    var now = nowIso();
    if (salesId && !picMitra) {
      var salesRow = readSheetRaw('Sales').find(function (s) { return s.id === salesId; });
      if (salesRow) picMitra = String(salesRow.nama || '');
    }
    var prefix = getSetelanValue('prefix_order') || 'BRD';
    var year = tanggalOrder.slice(0, 4);
    var orders = readSheetRaw('Order');
    var noOrder = nextOrderNumber(orders, prefix, year);

    var tipeList = readSheetRaw('TipeBus');
    var opList = readSheetRaw('Operator');
    var tipeById = {};
    var opById = {};
    for (var ti = 0; ti < tipeList.length; ti++) tipeById[String(tipeList[ti].id || '')] = tipeList[ti];
    for (var oi = 0; oi < opList.length; oi++) opById[String(opList[oi].id || '')] = opList[oi];

    var validatedLines = [];
    for (var vi = 0; vi < lines.length; vi++) {
      var vln = lines[vi] || {};
      var vTipeId = String(vln.tipe_bus_id || '').trim();
      var vOpId = String(vln.operator_id || '').trim();
      if (!vTipeId || !tipeById[vTipeId]) {
        return { ok: false, data: null, error: 'Tipe bus wajib dipilih pada baris order #' + (vi + 1) + '.' };
      }
      if (!vOpId || !opById[vOpId]) {
        return { ok: false, data: null, error: 'Operator wajib dipilih pada baris order #' + (vi + 1) + '.' };
      }
      validatedLines.push({ raw: vln, tipe_bus_id: vTipeId, operator_id: vOpId });
    }

    var hasInitialUnits = lines.some(function (ln) {
      return Array.isArray(ln.armada_ids) && ln.armada_ids.length > 0 && Array.isArray(ln.media_ids) && ln.media_ids.length > 0;
    });
    var orderRec = buildBaseRecord(user.username, now, {
      no_order: noOrder,
      tanggal_order: tanggalOrder,
      agency_id: agencyId,
      sales_id: salesId,
      pic_mitra: picMitra,
      catatan: catatan,
      status: hasInitialUnits ? 'PROSES_PASANG' : 'PERSIAPAN'
    });
    appendRows('Order', [orderRec]);

    var newBaris = [];
    var newBarisResponse = [];
    var newUnits = [];

    for (var i = 0; i < validatedLines.length; i++) {
      var ln = validatedLines[i].raw;
      var mediaIds = Array.isArray(ln.media_ids) ? ln.media_ids : [];
      var targetVal = ln.target_tayang === '' || ln.target_tayang === null || ln.target_tayang === undefined ? '' : Number(ln.target_tayang);
      var boRec = buildBaseRecord(user.username, now, {
        order_id: orderRec.id,
        brand: String(ln.brand || '').trim(),
        rute_id: String(ln.rute_id || ''),
        tipe_bus_id: validatedLines[i].tipe_bus_id,
        operator_id: validatedLines[i].operator_id,
        jenis_bus_id: '',
        media_ids: JSON.stringify(mediaIds),
        jumlah_unit: Math.max(1, Number(ln.jumlah_unit || 1)),
        tanggal_awal: String(ln.tanggal_awal || ''),
        tanggal_akhir: String(ln.tanggal_akhir || ''),
        pola_hari: ln.pola_hari === 'HARI_KERJA' ? 'HARI_KERJA' : 'SETIAP_HARI',
        target_tayang: targetVal
      });
      newBaris.push(boRec);
      newBarisResponse.push({
        id: boRec.id, created_at: boRec.created_at, updated_at: boRec.updated_at,
        created_by: boRec.created_by, aktif: true, order_id: boRec.order_id,
        brand: boRec.brand, rute_id: boRec.rute_id, tipe_bus_id: boRec.tipe_bus_id,
        operator_id: boRec.operator_id,
        jenis_bus_id: '',
        media_ids: mediaIds, jumlah_unit: boRec.jumlah_unit, tanggal_awal: boRec.tanggal_awal,
        tanggal_akhir: boRec.tanggal_akhir, pola_hari: boRec.pola_hari,
        target_tayang: targetVal === '' ? null : Number(targetVal)
      });

      var armadas = Array.isArray(ln.armada_ids) ? ln.armada_ids : [];
      for (var a = 0; a < armadas.length; a++) {
        for (var m = 0; m < mediaIds.length; m++) {
          newUnits.push(buildBaseRecord(user.username, now, {
            baris_order_id: boRec.id,
            armada_id: String(armadas[a]),
            media_id: String(mediaIds[m]),
            status: 'DIJADWALKAN_PASANG',
            target_tayang: targetVal,
            tanggal_mulai_tayang: '',
            tanggal_akhir_hitung: '',
            induk_unit_id: '',
            status_nobody: 'DIUSULKAN'
          }));
        }
      }
    }

    appendRows('BarisOrder', newBaris);
    if (newUnits.length > 0) appendRows('UnitMedia', newUnits);
    invalidateEntityCache('Order');
    invalidateEntityCache('BarisOrder');
    invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'Order', orderRec.id, 'CREATE', '', noOrder + ' (' + newBaris.length + ' baris)', 'Buat order baru');

    return { ok: true, data: { order: orderRec, barisOrders: newBarisResponse, unitMedia: newUnits }, error: null };
  });
}

function handleAssignUnitMedia(user, payload) {
  var barisOrderId = String(payload.baris_order_id || '');
  var armadaIds = payload.armada_ids || [];
  if (!barisOrderId || armadaIds.length === 0) {
    return { ok: false, data: null, error: 'Baris order dan minimal satu nomor body wajib dipilih.' };
  }
  return withScriptLock(function () {
    var bo = getRowById('BarisOrder', barisOrderId);
    if (!bo) return { ok: false, data: null, error: 'Baris order tidak ditemukan.' };
    var parentOrd = bo.order_id ? getRowById('Order', bo.order_id) : null;
    if (parentOrd && !isOrderOpenStatus(parentOrd.status)) {
      return { ok: false, data: null, error: 'Tidak dapat menambah nomor body karena order sudah berstatus ' + parentOrd.status + '.' };
    }
    var mediaIds = [];
    try { mediaIds = JSON.parse(String(bo.media_ids || '[]')); } catch (e) { mediaIds = []; }
    var existing = readSheetRaw('UnitMedia');
    var now = nowIso();
    var created = [];
    for (var i = 0; i < armadaIds.length; i++) {
      for (var m = 0; m < mediaIds.length; m++) {
        var dup = existing.some(function (u) {
          return toBool(u.aktif) && u.baris_order_id === barisOrderId && u.armada_id === armadaIds[i] && u.media_id === mediaIds[m] && u.status !== 'DIGANTI' && u.status !== 'DILEPAS';
        });
        if (dup) continue;
        created.push(buildBaseRecord(user.username, now, {
          baris_order_id: barisOrderId,
          armada_id: String(armadaIds[i]),
          media_id: String(mediaIds[m]),
          status: 'DIJADWALKAN_PASANG',
          target_tayang: bo.target_tayang,
          tanggal_mulai_tayang: '',
          tanggal_akhir_hitung: '',
          induk_unit_id: '',
          status_nobody: 'DIUSULKAN'
        }));
      }
    }
    if (created.length > 0) {
      appendRows('UnitMedia', created);
      var mergedUnits = existing.concat(created);
      syncOrderStatusByBaris(barisOrderId, mergedUnits, now, user.username, 'Otomatis saat nomor body diusulkan');
    }
    invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'UnitMedia', barisOrderId, 'ASSIGN_BUS', '', armadaIds.length + ' bus diusulkan', 'Pemilihan nomor body');
    return { ok: true, data: created, error: null };
  });
}

function handleCreateTugas(user, payload) {
  var jenis = String(payload.jenis || 'PEMASANGAN').toUpperCase();
  var barisOrderId = String(payload.baris_order_id || '');
  var armadaId = String(payload.armada_id || '');
  var petugasId = String(payload.petugas_id || '').trim();
  var tanggalJadwal = String(payload.tanggal_jadwal || '');
  var depoPoolId = String(payload.depo_pool_id || '');
  if (!barisOrderId || !armadaId || !tanggalJadwal || !depoPoolId) {
    return { ok: false, data: null, error: 'Bus, tanggal jadwal, dan depo/pool wajib diisi.' };
  }
  return withScriptLock(function () {
    var boTask = getRowById('BarisOrder', barisOrderId);
    if (!boTask) return { ok: false, data: null, error: 'Baris order tidak ditemukan.' };
    var ordTask = boTask.order_id ? getRowById('Order', boTask.order_id) : null;
    if (ordTask && !isOrderOpenStatus(ordTask.status)) {
      return { ok: false, data: null, error: 'Tidak dapat menjadwalkan tugas karena order sudah berstatus ' + ordTask.status + '.' };
    }
    if (jenis === 'PELEPASAN') {
      var units = readSheetRaw('UnitMedia');
      var hasLepas = units.some(function (u) {
        return toBool(u.aktif) && u.baris_order_id === barisOrderId && u.armada_id === armadaId && u.status === 'DIJADWALKAN_LEPAS';
      });
      if (!hasLepas) {
        return { ok: false, data: null, error: 'Tidak ada UnitMedia berstatus DIJADWALKAN_LEPAS pada bus ini.' };
      }
    }
    var existing = readSheetRaw('Tugas');
    var dup = existing.some(function (t) {
      return toBool(t.aktif) && t.jenis === jenis && t.baris_order_id === barisOrderId && t.armada_id === armadaId && ['DISETUJUI', 'DIBATALKAN'].indexOf(t.status) === -1;
    });
    if (dup) {
      return { ok: false, data: null, error: 'Bus ini sudah memiliki tugas ' + jenis + ' aktif.' };
    }
    var rec = buildBaseRecord(user.username, nowIso(), {
      jenis: jenis, baris_order_id: barisOrderId, armada_id: armadaId,
      petugas_id: petugasId, tanggal_jadwal: tanggalJadwal, depo_pool_id: depoPoolId, status: 'DIJADWALKAN'
    });
    appendRows('Tugas', [rec]);
    invalidateEntityCache('Tugas');
    writeAudit(user.username, 'Tugas', rec.id, 'CREATE', '', jenis + ' · ' + tanggalJadwal, 'Penjadwalan tugas');
    return { ok: true, data: rec, error: null };
  });
}

function handleRescheduleTugas(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var tanggalBaru = String(payload.tanggal_baru || '');
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) return { ok: false, data: null, error: 'Alasan penjadwalan ulang wajib dipilih.' };
  if (!tanggalBaru) return { ok: false, data: null, error: 'Tanggal jadwal baru wajib diisi.' };

  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: 'Tugas berstatus ' + target.status + ' tidak dapat dijadwalkan ulang.' };
    }
    var tanggalLama = String(target.tanggal_jadwal || '');
    var patch = { tanggal_jadwal: tanggalBaru, status: 'DIJADWALKAN', updated_at: nowIso() };
    if (payload.depo_pool_id) patch.depo_pool_id = String(payload.depo_pool_id);
    if (payload.hasOwnProperty('petugas_id')) patch.petugas_id = String(payload.petugas_id || '').trim();
    updateRowById('Tugas', tugasId, patch);
    var riwayat = buildBaseRecord(user.username, nowIso(), {
      tugas_id: tugasId, tanggal_lama: tanggalLama, tanggal_baru: tanggalBaru, alasan_id: alasanId, catatan: catatan
    });
    appendRows('RiwayatJadwal', [riwayat]);
    invalidateEntityCache('Tugas');
    invalidateEntityCache('RiwayatJadwal');
    writeAudit(user.username, 'Tugas', tugasId, 'RESCHEDULE', tanggalLama, tanggalBaru, catatan || alasanId);
    return { ok: true, data: { tugas: getRowById('Tugas', tugasId), riwayat: riwayat }, error: null };
  });
}

function handleReplacePreActiveBus(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var newArmadaId = String(payload.armada_id_baru || '');
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) return { ok: false, data: null, error: 'Alasan penggantian bus (GANTI_BUS) wajib dipilih.' };

  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: 'Tugas berstatus ' + target.status + ' tidak dapat diganti bus.' };
    }
    if (!newArmadaId || newArmadaId === target.armada_id) {
      return { ok: false, data: null, error: 'Pilih nomor body pengganti yang berbeda.' };
    }
    var boTask = getRowById('BarisOrder', target.baris_order_id);
    if (boTask) {
      var ordTask = getRowById('Order', boTask.order_id);
      if (ordTask && !isOrderOpenStatus(ordTask.status)) {
        return { ok: false, data: null, error: 'Tidak dapat mengganti bus karena order sudah berstatus ' + ordTask.status + '.' };
      }
    }
    var units = readSheetRaw('UnitMedia');
    var praAktif = units.filter(function (u) {
      return toBool(u.aktif) && u.baris_order_id === target.baris_order_id && u.armada_id === target.armada_id && u.status === 'DIJADWALKAN_PASANG';
    });
    if (praAktif.length === 0) {
      return { ok: false, data: null, error: 'Hanya bus pra-aktif (DIJADWALKAN_PASANG) yang dapat diganti langsung.' };
    }
    var allTasks = readSheetRaw('Tugas');
    var dupTask = allTasks.some(function (t) {
      return toBool(t.aktif) &&
        t.id !== target.id &&
        t.baris_order_id === target.baris_order_id &&
        t.armada_id === newArmadaId &&
        t.jenis === target.jenis &&
        t.status !== 'DIBATALKAN' &&
        t.status !== 'DISETUJUI';
    });
    if (dupTask) {
      return { ok: false, data: null, error: 'Nomor body pengganti sudah memiliki tugas ' + target.jenis + ' aktif pada baris order ini.' };
    }
    var occupiedStatuses = ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN', 'AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'];
    for (var ci = 0; ci < praAktif.length; ci++) {
      var mediaRow = getRowById('Media', praAktif[ci].media_id);
      if (mediaRow && toBool(mediaRow.eksklusif)) {
        var hasConflict = units.some(function (u) {
          return toBool(u.aktif) &&
            u.armada_id === newArmadaId &&
            u.media_id === praAktif[ci].media_id &&
            occupiedStatuses.indexOf(u.status) !== -1;
        });
        if (hasConflict) {
          return { ok: false, data: null, error: 'Nomor body pengganti sudah memakai media eksklusif "' + mediaRow.nama + '" yang masih aktif.' };
        }
      }
    }
    var oldArmadaId = target.armada_id;
    var now = nowIso();
    updateRowById('Tugas', tugasId, { armada_id: newArmadaId, updated_at: now });
    for (var i = 0; i < praAktif.length; i++) {
      praAktif[i].armada_id = newArmadaId;
      praAktif[i].status_nobody = 'DIUSULKAN';
      praAktif[i].updated_at = now;
      updateRowById('UnitMedia', praAktif[i].id, { armada_id: newArmadaId, status_nobody: 'DIUSULKAN', updated_at: now });
    }
    invalidateEntityCache('Tugas');
    invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'Tugas', tugasId, 'GANTI_BUS_PRA_AKTIF', oldArmadaId, newArmadaId, catatan || alasanId);
    return { ok: true, data: { tugas: getRowById('Tugas', tugasId), unitMedia: praAktif }, error: null };
  });
}

function handleRecordKunjunganGagal(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var tanggal = String(payload.tanggal || nowIso().slice(0, 10));
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) return { ok: false, data: null, error: 'Alasan kunjungan gagal wajib dipilih.' };

  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (['DISETUJUI', 'DIBATALKAN', 'BA_DIKIRIM'].indexOf(String(target.status || '')) !== -1) {
      return { ok: false, data: null, error: 'Tugas berstatus ' + target.status + ' tidak dapat dicatat sebagai kunjungan gagal.' };
    }
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }
    var rec = buildBaseRecord(user.username, nowIso(), {
      tugas_id: tugasId, tanggal: tanggal, alasan_id: alasanId, catatan: catatan
    });
    appendRows('KunjunganGagal', [rec]);
    updateRowById('Tugas', tugasId, { status: 'DIJADWALKAN', updated_at: nowIso() });
    invalidateEntityCache('KunjunganGagal');
    invalidateEntityCache('Tugas');
    writeAudit(user.username, 'KunjunganGagal', rec.id, 'CREATE', '', tanggal, catatan || alasanId);
    return { ok: true, data: { tugas: getRowById('Tugas', tugasId), kunjunganGagal: rec }, error: null };
  });
}

function handleCancelTugas(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) return { ok: false, data: null, error: 'Alasan pembatalan wajib dipilih.' };
  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: 'Tugas berstatus ' + target.status + ' tidak dapat dibatalkan.' };
    }
    var now = nowIso();
    updateRowById('Tugas', tugasId, { status: 'DIBATALKAN', updated_at: now });
    invalidateEntityCache('Tugas');
    if (target.jenis === 'PEMASANGAN') {
      var allUnits = readSheetRaw('UnitMedia');
      var reverted = false;
      for (var i = 0; i < allUnits.length; i++) {
        var u = allUnits[i];
        if (toBool(u.aktif) && u.baris_order_id === target.baris_order_id && u.armada_id === target.armada_id && u.status === 'MENUNGGU_PERSETUJUAN') {
          u.status = 'DIJADWALKAN_PASANG';
          u.updated_at = now;
          updateRowById('UnitMedia', u.id, { status: 'DIJADWALKAN_PASANG', updated_at: now });
          reverted = true;
        }
      }
      if (reverted) {
        invalidateEntityCache('UnitMedia');
        syncOrderStatusByBaris(target.baris_order_id, allUnits, now, user.username, 'Pembatalan tugas pemasangan');
      }
    }
    writeAudit(user.username, 'Tugas', tugasId, 'CANCEL', String(target.status || ''), 'DIBATALKAN', catatan || alasanId);
    return { ok: true, data: getRowById('Tugas', tugasId), error: null };
  });
}

function handleCancelOrder(user, payload) {
  var orderId = String(payload.order_id || '').trim();
  var alasanId = String(payload.alasan_id || '').trim();
  var catatan = String(payload.catatan || '').trim();
  if (!orderId) return { ok: false, data: null, error: 'Order wajib ditentukan.' };
  if (!alasanId) return { ok: false, data: null, error: 'Alasan pembatalan wajib dipilih.' };

  return withScriptLock(function () {
    var order = getRowById('Order', orderId);
    if (!order || !toBool(order.aktif)) {
      return { ok: false, data: null, error: 'Order tidak ditemukan.' };
    }
    if (!isOrderOpenStatus(order.status)) {
      return { ok: false, data: null, error: 'Order berstatus ' + order.status + ' tidak dapat dibatalkan.' };
    }

    var allBos = readSheetRaw('BarisOrder');
    var boIdSet = {};
    for (var i = 0; i < allBos.length; i++) {
      if (toBool(allBos[i].aktif) && allBos[i].order_id === orderId) {
        boIdSet[allBos[i].id] = true;
      }
    }

    var allUnits = readSheetRaw('UnitMedia');
    var allTugas = readSheetRaw('Tugas');
    var installedStatuses = [
      'AKTIF',
      'MENUNGGU_KEPUTUSAN',
      'MENUNGGU_PELEPASAN',
      'DIJADWALKAN_LEPAS',
      'DILEPAS',
      'DIGANTI'
    ];

    var hasInstalledUnit = false;
    for (var u = 0; u < allUnits.length; u++) {
      if (!toBool(allUnits[u].aktif) || !boIdSet[allUnits[u].baris_order_id]) continue;
      if (installedStatuses.indexOf(String(allUnits[u].status || '')) !== -1) {
        hasInstalledUnit = true;
        break;
      }
    }

    var hasApprovedPasang = false;
    for (var t = 0; t < allTugas.length; t++) {
      if (!toBool(allTugas[t].aktif) || !boIdSet[allTugas[t].baris_order_id]) continue;
      if (String(allTugas[t].jenis || '') === 'PEMASANGAN' && String(allTugas[t].status || '') === 'DISETUJUI') {
        hasApprovedPasang = true;
        break;
      }
    }

    if (hasInstalledUnit || hasApprovedPasang) {
      return {
        ok: false,
        data: null,
        error: 'Order tidak dapat dibatalkan karena sudah ada unit terpasang/aktif atau BA pemasangan sudah disetujui. Gunakan menu Tayang → Stop → Pelepasan → BA Pelepasan.'
      };
    }

    var now = nowIso();
    var updatedUnits = [];
    var unitsChanged = false;
    for (var u2 = 0; u2 < allUnits.length; u2++) {
      var unitRow = allUnits[u2];
      if (!toBool(unitRow.aktif) || !boIdSet[unitRow.baris_order_id]) continue;
      if (String(unitRow.status || '') !== 'DIBATALKAN') {
        unitRow.status = 'DIBATALKAN';
        unitRow.updated_at = now;
        updatedUnits.push(unitRow);
        unitsChanged = true;
      }
    }

    var updatedTugas = [];
    var tugasChanged = false;
    for (var t2 = 0; t2 < allTugas.length; t2++) {
      var tugasRow = allTugas[t2];
      if (!toBool(tugasRow.aktif) || !boIdSet[tugasRow.baris_order_id]) continue;
      var tStatus = String(tugasRow.status || '');
      if (tStatus !== 'DISETUJUI' && tStatus !== 'DIBATALKAN') {
        tugasRow.status = 'DIBATALKAN';
        tugasRow.updated_at = now;
        updatedTugas.push(tugasRow);
        tugasChanged = true;
      }
    }

    updateRowById('Order', orderId, { status: 'DIBATALKAN', updated_at: now });
    if (unitsChanged) writeAllRows('UnitMedia', allUnits);
    if (tugasChanged) writeAllRows('Tugas', allTugas);

    invalidateEntityCache('Order');
    invalidateEntityCache('UnitMedia');
    invalidateEntityCache('Tugas');

    var alasanList = readSheetRaw('AlasanPerubahan');
    var alasanNama = alasanId;
    for (var a = 0; a < alasanList.length; a++) {
      if (alasanList[a].id === alasanId) {
        alasanNama = alasanList[a].nama || alasanId;
        break;
      }
    }
    var detailAlasan = alasanNama + (catatan ? ' · ' + catatan : '');
    writeAudit(user.username, 'Order', orderId, 'CANCEL', String(order.status || ''), 'DIBATALKAN', detailAlasan);
    SpreadsheetApp.flush();

    return {
      ok: true,
      data: {
        order: getRowById('Order', orderId),
        unitMedia: updatedUnits,
        tugas: updatedTugas
      },
      error: null
    };
  });
}

// =========================================================================
// TAHAP 3: EKSEKUSI LAPANGAN, FOTO DRIVE, TANDA TANGAN, & BERITA ACARA
// =========================================================================

function safeParseJsonArray(val) {
  if (Array.isArray(val)) return val;
  if (!val) return [];
  try {
    var parsed = JSON.parse(String(val));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveBase64ToDrive(kind, yearMonth, filename, dataUrlOrBase64, defaultMime, maxSizeKb) {
  var ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  var raw = String(dataUrlOrBase64 || '');
  var mimeType = defaultMime || 'application/octet-stream';
  var base64Part = raw;
  if (raw.indexOf('data:') === 0 && raw.indexOf(';base64,') !== -1) {
    var parts = raw.split(';base64,');
    mimeType = parts[0].replace('data:', '').trim().toLowerCase();
    base64Part = parts[1];
  } else {
    mimeType = String(mimeType).trim().toLowerCase();
  }
  if (ALLOWED_MIMES.indexOf(mimeType) === -1) {
    throw new Error('Tipe file tidak diizinkan: ' + mimeType);
  }
  var bytes = Utilities.base64Decode(base64Part);
  var sizeKb = Math.round(bytes.length / 1024);
  if (maxSizeKb && sizeKb > maxSizeKb) {
    throw new Error('Ukuran file (' + sizeKb + ' KB) melebihi batas keras ' + maxSizeKb + ' KB.');
  }
  var blob = Utilities.newBlob(bytes, mimeType, filename);
  var folder = getMonthlyFolder(kind, yearMonth);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { fileId: file.getId(), url: file.getUrl(), sizeKb: sizeKb };
}

function getOrderAndBodyNorm(tugas) {
  var bo = getRowById('BarisOrder', tugas.baris_order_id);
  var ord = bo ? getRowById('Order', bo.order_id) : null;
  var arm = getRowById('Armada', tugas.armada_id);
  var noOrder = ord ? String(ord.no_order || 'ORDER').replace(/[^A-Za-z0-9\-]/g, '') : 'ORDER';
  var bodyNorm = arm ? String(arm.nomor_body_norm || normalizeNomorBody(arm.nomor_body)) : 'BUS';
  return { noOrder: noOrder, bodyNorm: bodyNorm };
}

function sanitizeFileSegment(str) {
  return String(str || '').replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 40) || 'item';
}

function handleStartTugas(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }
    if (target.status === 'DIJADWALKAN' || target.status === 'PERLU_REVISI') {
      var oldStatus = target.status;
      updateRowById('Tugas', tugasId, { status: 'BERLANGSUNG', updated_at: nowIso() });
      invalidateEntityCache('Tugas');
      writeAudit(user.username, 'Tugas', tugasId, 'MULAI_TUGAS', oldStatus, 'BERLANGSUNG', 'Petugas memulai eksekusi lapangan');
    }
    return { ok: true, data: getRowById('Tugas', tugasId), error: null };
  });
}

function handleUploadFoto(user, payload) {
  var clientId = String(payload.client_id || Utilities.getUuid());
  var tugasId = String(payload.tugas_id || '');
  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }

    // Idempoten per client_id agar retry offline tidak pernah menduplikasi foto
    var existingRows = readSheetRaw('Foto');
    for (var i = 0; i < existingRows.length; i++) {
      if (toBool(existingRows[i].aktif) && existingRows[i].client_id === clientId) {
        return { ok: true, data: existingRows[i], error: null };
      }
    }

    var kategori = String(payload.kategori || 'SESUDAH').toUpperCase();
    var sisi = String(payload.sisi || 'Umum').trim();
    var waktuAmbil = String(payload.waktu_ambil || nowIso());
    var depoPool = String(payload.depo_pool || '').trim();
    var dataBase64 = String(payload.data_base64 || '');
    if (!dataBase64) return { ok: false, data: null, error: 'Data foto kosong.' };

    var maxHardKb = Number(getSetelanValue('foto_batas_keras_kb') || 1000);
    var estKb = Number(payload.ukuran_kb || 0);
    if (estKb > maxHardKb) {
      return { ok: false, data: null, error: 'Ukuran foto (' + estKb + ' KB) melebihi batas keras ' + maxHardKb + ' KB.' };
    }

    var meta = getOrderAndBodyNorm(target);
    var yearMonth = waktuAmbil.slice(0, 7) || nowIso().slice(0, 7);
    var filename = meta.noOrder + '_' + meta.bodyNorm + '_' + sanitizeFileSegment(kategori) + '_' + sanitizeFileSegment(clientId) + '.jpg';
    var saved = saveBase64ToDrive('Foto', yearMonth, filename, dataBase64, 'image/jpeg', maxHardKb);
    if (saved.sizeKb > maxHardKb) {
      return { ok: false, data: null, error: 'Ukuran file foto (' + saved.sizeKb + ' KB) melebihi batas keras ' + maxHardKb + ' KB.' };
    }

    var rec = buildBaseRecord(user.username, nowIso(), {
      tugas_id: tugasId,
      kategori: kategori,
      sisi: sisi,
      drive_file_id: saved.fileId,
      url: saved.url,
      waktu_ambil: waktuAmbil,
      depo_pool: depoPool,
      ukuran_kb: saved.sizeKb || estKb,
      client_id: clientId
    });
    appendRows('Foto', [rec]);
    invalidateEntityCache('Foto');
    writeAudit(user.username, 'Foto', rec.id, 'UPLOAD', '', kategori + ' · ' + sisi + ' (' + rec.ukuran_kb + ' KB)', 'Dokumentasi lapangan');
    return { ok: true, data: rec, error: null };
  });
}

function handleUploadTandaTangan(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var slot = sanitizeFileSegment(String(payload.slot || 'petugas').toLowerCase());
  var clientId = sanitizeFileSegment(String(payload.client_id || Utilities.getUuid()));
  var dataBase64 = String(payload.data_base64 || '');
  if (!dataBase64) return { ok: false, data: null, error: 'Data tanda tangan kosong.' };

  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak.' };
    }
    var yearMonth = nowIso().slice(0, 7);
    var filename = 'TTD_' + sanitizeFileSegment(tugasId) + '_' + slot + '_' + clientId + '.png';
    var saved = saveBase64ToDrive('BA', yearMonth, filename, dataBase64, 'image/png');
    return { ok: true, data: { tugas_id: tugasId, slot: slot, file_id: saved.fileId, url: saved.url }, error: null };
  });
}

function handleSubmitBeritaAcara(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  return withScriptLock(function () {
    var target = getRowById('Tugas', tugasId);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }

    var now = nowIso();
    var tanggal = String(payload.tanggal || now.slice(0, 10));
    var checklistKerusakan = safeParseJsonArray(payload.checklist_kerusakan);
    var checklistNote = safeParseJsonArray(payload.checklist_note);

    var ttdPetugasUrl = String(payload.ttd_petugas_url || '');
    var ttdMitraUrl = String(payload.ttd_mitra_url || '');
    var ttdK3Url = String(payload.ttd_k3_url || '');
    if (!ttdPetugasUrl || !ttdMitraUrl) {
      return { ok: false, data: null, error: 'Tanda tangan Petugas dan Mitra/Agency wajib diisi.' };
    }

    var meta = getOrderAndBodyNorm(target);
    var yearMonth = tanggal.slice(0, 7) || now.slice(0, 7);
    var clientId = sanitizeFileSegment(String(payload.client_id || Utilities.getUuid()));

    // Simpan TTD jika masih berupa data URL
    if (ttdPetugasUrl.indexOf('data:image/') === 0) {
      ttdPetugasUrl = saveBase64ToDrive('BA', yearMonth, 'TTD_' + meta.noOrder + '_' + meta.bodyNorm + '_petugas_' + clientId + '.png', ttdPetugasUrl, 'image/png').url;
    }
    if (ttdMitraUrl.indexOf('data:image/') === 0) {
      ttdMitraUrl = saveBase64ToDrive('BA', yearMonth, 'TTD_' + meta.noOrder + '_' + meta.bodyNorm + '_mitra_' + clientId + '.png', ttdMitraUrl, 'image/png').url;
    }
    if (ttdK3Url && ttdK3Url.indexOf('data:image/') === 0) {
      ttdK3Url = saveBase64ToDrive('BA', yearMonth, 'TTD_' + meta.noOrder + '_' + meta.bodyNorm + '_k3_' + clientId + '.png', ttdK3Url, 'image/png').url;
    }

    var pdfUrl = String(payload.pdf_url || '');
    var pdfBase64 = String(payload.pdf_base64 || '');
    if (pdfBase64) {
      var pdfName = 'BA_' + meta.noOrder + '_' + meta.bodyNorm + '_' + target.jenis + '_' + clientId + '.pdf';
      pdfUrl = saveBase64ToDrive('BA', yearMonth, pdfName, pdfBase64, 'application/pdf').url;
    }

    var existingList = readSheetRaw('BeritaAcara');
    var existing = null;
    for (var i = 0; i < existingList.length; i++) {
      if (toBool(existingList[i].aktif) && existingList[i].tugas_id === tugasId) {
        existing = existingList[i];
        break;
      }
    }
    if (existing && existing.status === 'DISETUJUI') {
      return { ok: false, data: null, error: 'Berita Acara ini sudah disetujui dan terkunci. Tidak dapat dikirim ulang.' };
    }

    var fields = {
      tugas_id: tugasId,
      jenis: target.jenis,
      tanggal: tanggal,
      waktu_mulai: String(payload.waktu_mulai || now),
      waktu_selesai: String(payload.waktu_selesai || now),
      depo_pool: String(payload.depo_pool || ''),
      checklist_kerusakan: JSON.stringify(checklistKerusakan),
      checklist_note: JSON.stringify(checklistNote),
      nama_mitra: String(payload.nama_mitra || '').trim(),
      bidang_mitra: String(payload.bidang_mitra || '').trim(),
      nama_k3: String(payload.nama_k3 || '').trim(),
      nik_k3: String(payload.nik_k3 || '').trim(),
      ttd_petugas_url: ttdPetugasUrl,
      ttd_mitra_url: ttdMitraUrl,
      ttd_k3_url: ttdK3Url,
      pdf_url: pdfUrl || (existing ? existing.pdf_url : ''),
      status: 'BA_DIKIRIM',
      alasan_penolakan: '',
      disetujui_oleh: existing ? existing.disetujui_oleh : '',
      tanggal_persetujuan: existing ? existing.tanggal_persetujuan : '',
      updated_at: now
    };

    var savedBa;
    if (existing) {
      updateRowById('BeritaAcara', existing.id, fields);
      savedBa = getRowById('BeritaAcara', existing.id);
    } else {
      savedBa = buildBaseRecord(user.username, now, fields);
      appendRows('BeritaAcara', [savedBa]);
    }

    updateRowById('Tugas', tugasId, { status: 'BA_DIKIRIM', updated_at: now });
    var updatedUnits = [];
    if (target.jenis === 'PEMASANGAN') {
      var allUnits = readSheetRaw('UnitMedia');
      for (var u = 0; u < allUnits.length; u++) {
        var um = allUnits[u];
        if (toBool(um.aktif) && um.baris_order_id === target.baris_order_id && um.armada_id === target.armada_id && um.status === 'DIJADWALKAN_PASANG') {
          updateRowById('UnitMedia', um.id, { status: 'MENUNGGU_PERSETUJUAN', updated_at: now });
          um.status = 'MENUNGGU_PERSETUJUAN';
          um.updated_at = now;
          updatedUnits.push(um);
        }
      }
    }

    var updatedOrder = null;
    if (target.jenis === 'PEMASANGAN' && updatedUnits.length > 0) {
      var refreshedAllUnits = readSheetRaw('UnitMedia');
      updatedOrder = syncOrderStatusByBaris(target.baris_order_id, refreshedAllUnits, now, user.username, 'BA pemasangan dikirim (menunggu persetujuan)');
    }

    invalidateEntityCache('BeritaAcara');
    invalidateEntityCache('Tugas');
    invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'BeritaAcara', savedBa.id, 'SUBMIT', '', target.jenis + ' · BA_DIKIRIM', 'Kirim Berita Acara lapangan');

    savedBa.checklist_kerusakan = checklistKerusakan;
    savedBa.checklist_note = checklistNote;
    return {
      ok: true,
      data: { beritaAcara: savedBa, tugas: getRowById('Tugas', tugasId), unitMedia: updatedUnits, order: updatedOrder },
      error: null
    };
  });
}

function handleUnlockBeritaAcaraDraft(user, payload) {
  var tugasId = String(payload.tugas_id || '');
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) {
    return { ok: false, data: null, error: 'Wajib memilih alasan revisi (REVISI_BA) sebelum membuka kunci tanda tangan.' };
  }
  return withScriptLock(function () {
    writeAudit(user.username, 'BeritaAcara', tugasId, 'UNLOCK_REVISI', 'TERKUNCI', 'TERBUKA', catatan || alasanId);
    return { ok: true, data: { unlocked: true }, error: null };
  });
}

function handleApproveBeritaAcara(user, payload) {
  var baId = String(payload.ba_id || '');
  var tglMulaiOverride = String(payload.tanggal_mulai_tayang || '').trim();
  return withScriptLock(function () {
    var ba = getRowById('BeritaAcara', baId);
    if (!ba) return { ok: false, data: null, error: 'Berita Acara tidak ditemukan.' };
    if (ba.status === 'DISETUJUI') {
      return { ok: false, data: null, error: 'Berita Acara ini sudah disetujui sebelumnya.' };
    }
    var target = getRowById('Tugas', ba.tugas_id);
    if (!target) return { ok: false, data: null, error: 'Tugas terkait tidak ditemukan.' };
    if (String(target.status || '') === 'DIBATALKAN') {
      return { ok: false, data: null, error: 'Tugas terkait telah dibatalkan sehingga Berita Acara tidak dapat disetujui.' };
    }

    var now = nowIso();
    var mulaiTayang = tglMulaiOverride || String(ba.tanggal || todayWIB());
    updateRowById('BeritaAcara', baId, {
      status: 'DISETUJUI',
      alasan_penolakan: '',
      disetujui_oleh: user.nama,
      tanggal_persetujuan: now,
      updated_at: now
    });
    updateRowById('Tugas', target.id, { status: 'DISETUJUI', updated_at: now });

    var allUnits = readSheetRaw('UnitMedia');
    var updatedUnits = [];
    var unitsChanged = false;
    for (var i = 0; i < allUnits.length; i++) {
      var um = allUnits[i];
      if (!toBool(um.aktif) || um.baris_order_id !== target.baris_order_id || um.armada_id !== target.armada_id) continue;
      if (target.jenis === 'PEMASANGAN' && ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN'].indexOf(um.status) !== -1) {
        um.status = 'AKTIF';
        um.status_nobody = 'TERKONFIRMASI';
        um.tanggal_mulai_tayang = mulaiTayang;
        um.updated_at = now;
        updatedUnits.push(um);
        unitsChanged = true;
      } else if (target.jenis === 'PELEPASAN' && um.status === 'DIJADWALKAN_LEPAS') {
        um.status = 'DILEPAS';
        um.updated_at = now;
        updatedUnits.push(um);
        unitsChanged = true;
      }
    }
    if (unitsChanged) {
      writeAllRows('UnitMedia', allUnits);
    }

    // Sinkronkan status Order secara otomatis (PROSES_PASANG/SIAP_TAYANG -> AKTIF_TAYANG, atau -> SELESAI saat seluruh unit selesai)
    var updatedOrder = null;
    if (unitsChanged) {
      var reasonText = target.jenis === 'PEMASANGAN'
        ? 'BA pemasangan disetujui'
        : 'BA pelepasan disetujui';
      updatedOrder = syncOrderStatusByBaris(target.baris_order_id, allUnits, now, user.username, reasonText);
    }

    invalidateEntityCache('BeritaAcara');
    invalidateEntityCache('Tugas');
    if (unitsChanged) invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'BeritaAcara', baId, 'APPROVE', 'BA_DIKIRIM', 'DISETUJUI (' + updatedUnits.length + ' UnitMedia)', 'Mulai tayang: ' + mulaiTayang);

    var refreshedBa = getRowById('BeritaAcara', baId);
    refreshedBa.checklist_kerusakan = safeParseJsonArray(refreshedBa.checklist_kerusakan);
    refreshedBa.checklist_note = safeParseJsonArray(refreshedBa.checklist_note);
    return {
      ok: true,
      data: {
        beritaAcara: refreshedBa,
        tugas: getRowById('Tugas', target.id),
        unitMedia: updatedUnits,
        order: updatedOrder
      },
      error: null
    };
  });
}

function handleRejectBeritaAcara(user, payload) {
  var baId = String(payload.ba_id || '');
  var alasanId = String(payload.alasan_id || '');
  var catatan = String(payload.catatan || '').trim();
  if (!alasanId) {
    return { ok: false, data: null, error: 'Wajib memilih alasan penolakan/revisi dari master alasan.' };
  }
  return withScriptLock(function () {
    var ba = getRowById('BeritaAcara', baId);
    if (!ba) return { ok: false, data: null, error: 'Berita Acara tidak ditemukan.' };
    if (ba.status === 'DISETUJUI') {
      return { ok: false, data: null, error: 'Berita Acara yang sudah disetujui tidak dapat dikembalikan ke revisi.' };
    }
    var target = getRowById('Tugas', ba.tugas_id);
    if (!target) return { ok: false, data: null, error: 'Tugas terkait tidak ditemukan.' };

    var alasanRow = getRowById('AlasanPerubahan', alasanId);
    var alasanNama = alasanRow ? alasanRow.nama : alasanId;
    var fullReason = alasanNama + (catatan ? ' · ' + catatan : '');
    var now = nowIso();
    var oldBaStatus = String(ba.status || 'BA_DIKIRIM');

    updateRowById('BeritaAcara', baId, { status: 'PERLU_REVISI', alasan_penolakan: fullReason, updated_at: now });
    updateRowById('Tugas', target.id, { status: 'PERLU_REVISI', updated_at: now });
    invalidateEntityCache('BeritaAcara');
    invalidateEntityCache('Tugas');

    var revertedUnits = [];
    var updatedOrder = null;
    if (target.jenis === 'PEMASANGAN') {
      var allUnits = readSheetRaw('UnitMedia');
      for (var ui = 0; ui < allUnits.length; ui++) {
        var u = allUnits[ui];
        if (toBool(u.aktif) && u.baris_order_id === target.baris_order_id && u.armada_id === target.armada_id && u.status === 'MENUNGGU_PERSETUJUAN') {
          u.status = 'DIJADWALKAN_PASANG';
          u.updated_at = now;
          updateRowById('UnitMedia', u.id, { status: 'DIJADWALKAN_PASANG', updated_at: now });
          revertedUnits.push(u);
        }
      }
      if (revertedUnits.length > 0) {
        invalidateEntityCache('UnitMedia');
        updatedOrder = syncOrderStatusByBaris(target.baris_order_id, allUnits, now, user.username, 'Revisi BA pemasangan');
      }
    }

    writeAudit(user.username, 'BeritaAcara', baId, 'REJECT', oldBaStatus, 'PERLU_REVISI', fullReason);

    var refreshedBa = getRowById('BeritaAcara', baId);
    refreshedBa.checklist_kerusakan = safeParseJsonArray(refreshedBa.checklist_kerusakan);
    refreshedBa.checklist_note = safeParseJsonArray(refreshedBa.checklist_note);
    return {
      ok: true,
      data: {
        beritaAcara: refreshedBa,
        tugas: getRowById('Tugas', target.id),
        unitMedia: revertedUnits,
        order: updatedOrder
      },
      error: null
    };
  });
}

function handleListMaster(user, payload) {
  var entity = String(payload.entity || '');
  if (MASTER_ENTITIES.indexOf(entity) === -1) {
    return { ok: false, data: null, error: 'Entitas tidak valid: ' + entity };
  }
  if (user.peran === 'PETUGAS' && ['Agency', 'Sales'].indexOf(entity) !== -1) {
    requireRoles(user, ['ADMIN', 'KOORDINATOR']);
  }
  var rows = readSheet(entity);
  var page = Number(payload.page || 0);
  var pageSize = Number(payload.pageSize || 0);
  if (page > 0 && pageSize > 0) {
    var start = (page - 1) * pageSize;
    return {
      ok: true,
      data: { items: rows.slice(start, start + pageSize), total: rows.length, page: page, pageSize: pageSize },
      error: null
    };
  }
  return { ok: true, data: rows, error: null };
}

function handleSaveMaster(user, payload) {
  var entity = String(payload.entity || '');
  var item = payload.item || {};
  if (MASTER_ENTITIES.indexOf(entity) === -1) {
    return { ok: false, data: null, error: 'Entitas tidak valid.' };
  }

  return withScriptLock(function () {
    var now = nowIso();
    var rows = readSheet(entity);

    // Validasi spesifik & normalisasi
    if (entity === 'Armada') {
      item.nomor_body = String(item.nomor_body || '').trim();
      item.nomor_body_norm = normalizeNomorBody(item.nomor_body);
      item.tipe_bus_id = String(item.tipe_bus_id || '').trim();
      item.operator_id = String(item.operator_id || '').trim();
      if (!item.nomor_body_norm || !item.tipe_bus_id || !item.operator_id) {
        return { ok: false, data: null, error: 'No Body, Tipe Bus, dan Operator wajib diisi.' };
      }
      var dupArmada = rows.some(function (r) {
        return r.id !== item.id && r.nomor_body_norm === item.nomor_body_norm;
      });
      if (dupArmada) {
        return { ok: false, data: null, error: 'Nomor body ' + item.nomor_body + ' sudah terdaftar.' };
      }
    } else if (entity === 'Rute') {
      item.kode_rute = String(item.kode_rute || '').trim().toUpperCase();
      if (!item.kode_rute || !item.nama_rute) {
        return { ok: false, data: null, error: 'Kode rute dan nama rute wajib diisi.' };
      }
      var dupRute = rows.some(function (r) {
        return r.id !== item.id && String(r.kode_rute || '').toUpperCase() === item.kode_rute;
      });
      if (dupRute) {
        return { ok: false, data: null, error: 'Kode rute ' + item.kode_rute + ' sudah ada.' };
      }
    } else if (entity === 'Renop') {
      item.jumlah = Number(item.jumlah || 0);
      item.rute_id = String(item.rute_id || '').trim();
      item.tipe_bus_id = String(item.tipe_bus_id || '').trim();
      item.operator_id = String(item.operator_id || '').trim();
      if (!item.rute_id || !item.tipe_bus_id || !item.operator_id || isNaN(item.jumlah) || item.jumlah < 0) {
        return { ok: false, data: null, error: 'Rute, Tipe Bus, Operator, dan jumlah valid wajib diisi.' };
      }
    } else if (entity === 'JenisBus') {
      item.label = String(item.label || '').trim();
      if (!item.label || !item.tipe_bus_id || !item.operator_id) {
        return { ok: false, data: null, error: 'Label Jenis Bus, Tipe Bus, dan Operator wajib diisi.' };
      }
      var dupJenis = rows.some(function (r) {
        return r.id !== item.id &&
          String(r.label || '').trim().toLowerCase() === item.label.toLowerCase() &&
          String(r.tipe_bus_id || '') === String(item.tipe_bus_id) &&
          String(r.operator_id || '') === String(item.operator_id);
      });
      if (dupJenis) {
        return { ok: false, data: null, error: 'Kombinasi Jenis Bus "' + item.label + '" sudah terdaftar.' };
      }
    } else if (entity === 'Operator' || entity === 'TipeBus' || entity === 'Agency') {
      item.nama = String(item.nama || '').trim();
      if (!item.nama) {
        return { ok: false, data: null, error: 'Nama ' + entity + ' wajib diisi.' };
      }
      var dupNama = rows.some(function (r) {
        return r.id !== item.id && String(r.nama || '').trim().toLowerCase() === item.nama.toLowerCase();
      });
      if (dupNama) {
        return { ok: false, data: null, error: entity + ' "' + item.nama + '" sudah terdaftar.' };
      }
    } else if (entity === 'Sales') {
      item.nama = String(item.nama || '').trim();
      item.nik = String(item.nik || '').trim();
      if (!item.nama) {
        return { ok: false, data: null, error: 'Nama Sales wajib diisi.' };
      }
      if (item.nik) {
        var dupNik = rows.some(function (r) {
          return r.id !== item.id && String(r.nik || '').trim().toLowerCase() === item.nik.toLowerCase();
        });
        if (dupNik) {
          return { ok: false, data: null, error: 'NIK Sales "' + item.nik + '" sudah terdaftar.' };
        }
      }
    } else if (entity === 'Media') {
      item.nama = String(item.nama || '').trim();
      item.kategori = String(item.kategori || '').trim();
      if (!item.nama || !item.kategori) {
        return { ok: false, data: null, error: 'Nama dan kategori media wajib diisi.' };
      }
      var dupMedia = rows.some(function (r) {
        return r.id !== item.id && String(r.nama || '').trim().toLowerCase() === item.nama.toLowerCase();
      });
      if (dupMedia) {
        return { ok: false, data: null, error: 'Media "' + item.nama + '" sudah terdaftar.' };
      }
    } else if (entity === 'ChecklistNote') {
      item.urutan = Number(item.urutan || rows.length + 1);
    }

    var allowedFields = SCHEMAS[entity].filter(function (f) { return BASE_FIELDS.indexOf(f) === -1; });
    var cleanData = {};
    for (var i = 0; i < allowedFields.length; i++) {
      var f = allowedFields[i];
      if (Object.prototype.hasOwnProperty.call(item, f)) cleanData[f] = item[f];
    }

    if (item.id) {
      var targetId = String(item.id).trim();
      var oldRow = getRowById(entity, targetId);
      if (!oldRow) {
        return { ok: false, data: null, error: 'Data tidak ditemukan.' };
      }
      cleanData.updated_at = now;
      var updatedOk = updateRowById(entity, targetId, cleanData);
      if (!updatedOk) {
        return { ok: false, data: null, error: 'Gagal memperbarui data pada spreadsheet (ID tidak cocok).' };
      }
      invalidateEntityCache(entity);
      var updated = getRowById(entity, targetId);
      if (!updated) {
        return { ok: false, data: null, error: 'Data setelah pembaruan tidak dapat dibaca kembali.' };
      }
      writeAudit(user.username, entity, targetId, 'UPDATE', JSON.stringify(oldRow), JSON.stringify(updated), payload.alasan || 'Perubahan master data');
      return { ok: true, data: updated, error: null };
    } else {
      var newRec = buildBaseRecord(user.username, now, cleanData);
      appendRows(entity, [newRec]);
      invalidateEntityCache(entity);
      writeAudit(user.username, entity, newRec.id, 'CREATE', '', JSON.stringify(newRec), payload.alasan || 'Tambah master data');
      return { ok: true, data: newRec, error: null };
    }
  });
}

function handleSetMasterActive(user, payload) {
  var entity = String(payload.entity || '');
  var id = String(payload.id || '');
  var aktif = !!payload.aktif;
  if (MASTER_ENTITIES.indexOf(entity) === -1 || !id) {
    return { ok: false, data: null, error: 'Parameter tidak valid.' };
  }
  return withScriptLock(function () {
    var oldRow = getRowById(entity, id);
    if (!oldRow) return { ok: false, data: null, error: 'Data tidak ditemukan.' };
    updateRowById(entity, id, { aktif: aktif, updated_at: nowIso() });
    invalidateEntityCache(entity);
    writeAudit(user.username, entity, id, aktif ? 'RESTORE' : 'DEACTIVATE', String(oldRow.aktif), String(aktif), payload.alasan || '');
    return { ok: true, data: getRowById(entity, id), error: null };
  });
}

function handleDeleteMasterPermanent(user, payload) {
  var entity = String(payload.entity || '');
  var id = String(payload.id || '');
  if (MASTER_ENTITIES.indexOf(entity) === -1 || !id) {
    return { ok: false, data: null, error: 'Parameter tidak valid.' };
  }

  return withScriptLock(function () {
    // Cek apakah sudah dipakai entitas lain di dalam lock agar konsisten
    var refs = REFERENCE_MAP[entity] || [];
    for (var i = 0; i < refs.length; i++) {
      var refRows = readSheetRaw(refs[i].sheet);
      var used = refRows.some(function (r) { return String(r[refs[i].field] || '') === id; });
      if (used) {
        return {
          ok: false,
          data: null,
          error: 'Data tidak dapat dihapus permanen karena sudah digunakan pada tabel ' + refs[i].sheet + '. Gunakan nonaktifkan.'
        };
      }
    }
    if (entity === 'Media') {
      var boRows = readSheetRaw('BarisOrder');
      var usedInBo = boRows.some(function (b) {
        var ids = safeParseJsonArray(b.media_ids);
        return ids.indexOf(id) !== -1;
      });
      if (usedInBo) {
        return {
          ok: false,
          data: null,
          error: 'Media tidak dapat dihapus permanen karena sudah digunakan pada tabel BarisOrder. Gunakan nonaktifkan.'
        };
      }
    }

    var oldRow = getRowById(entity, id);
    if (!oldRow) return { ok: false, data: null, error: 'Data tidak ditemukan.' };
    deleteRowById(entity, id);
    invalidateEntityCache(entity);
    writeAudit(user.username, entity, id, 'DELETE_PERMANENT', JSON.stringify(oldRow), '', payload.alasan || 'Hapus permanen data belum terpakai');
    return { ok: true, data: { deleted: id }, error: null };
  });
}

function handleSaveMatriksMediaBatch(user, payload) {
  var entries = payload.entries || []; // [{tipe_bus_id, operator_id, media_id, tersedia}]
  return withScriptLock(function () {
    var now = nowIso();
    var existing = readSheetRaw('MatriksMedia');
    var map = {};
    for (var i = 0; i < existing.length; i++) {
      var k = String(existing[i].tipe_bus_id || '').trim() + '|' + String(existing[i].operator_id || '').trim() + '|' + String(existing[i].media_id || '').trim();
      if (!map[k]) map[k] = [];
      map[k].push(existing[i]);
    }

    var toAppend = [];
    for (var j = 0; j < entries.length; j++) {
      var e = entries[j];
      var tbKey = String(e.tipe_bus_id || '').trim();
      var opKey = String(e.operator_id || '').trim();
      var mdKey = String(e.media_id || '').trim();
      var key = tbKey + '|' + opKey + '|' + mdKey;
      var matches = map[key];
      if (matches && matches.length > 0) {
        for (var mIdx = 0; mIdx < matches.length; mIdx++) {
          matches[mIdx].tipe_bus_id = tbKey;
          matches[mIdx].operator_id = opKey;
          matches[mIdx].media_id = mdKey;
          matches[mIdx].tersedia = !!e.tersedia;
          matches[mIdx].aktif = mIdx === matches.length - 1;
          matches[mIdx].updated_at = now;
        }
      } else {
        var createdRow = buildBaseRecord(user.username, now, {
          tipe_bus_id: tbKey,
          jenis_bus_id: '',
          operator_id: opKey,
          media_id: mdKey,
          tersedia: !!e.tersedia
        });
        toAppend.push(createdRow);
        map[key] = [createdRow];
      }
    }

    writeAllRows('MatriksMedia', existing.concat(toAppend));
    invalidateEntityCache('MatriksMedia');
    writeAudit(user.username, 'MatriksMedia', 'BATCH', 'UPDATE_BATCH', '', entries.length + ' baris', 'Perbarui matriks media');
    return { ok: true, data: readSheet('MatriksMedia'), error: null };
  });
}

function handleImportMaster(user, payload) {
  var entity = String(payload.entity || '');
  var rows = payload.rows || [];
  var replaceAll = !!payload.replaceAll;
  var supported = [
    'Operator', 'TipeBus', 'JenisBus', 'Armada', 'Rute', 'Renop',
    'Media', 'Agency', 'Sales', 'DepoPool', 'AlasanPerubahan',
    'JenisKerusakan', 'ChecklistNote'
  ];
  if (supported.indexOf(entity) === -1) {
    return { ok: false, data: null, error: 'Entitas "' + entity + '" tidak didukung untuk impor batch.' };
  }

  return withScriptLock(function () {
    var now = nowIso();
    if (entity === 'Renop' && replaceAll) {
      var skippedRenop = 0;
      var newRenop = [];
      for (var ri = 0; ri < rows.length; ri++) {
        var rItem = rows[ri] || {};
        var rRuteId = String(rItem.rute_id || '').trim();
        var rTipeId = String(rItem.tipe_bus_id || '').trim();
        var rOpId = String(rItem.operator_id || '').trim();
        if (!rRuteId || !rTipeId || !rOpId) {
          skippedRenop++;
          continue;
        }
        newRenop.push(buildBaseRecord(user.username, now, {
          rute_id: rRuteId,
          tipe_bus_id: rTipeId,
          operator_id: rOpId,
          jenis_bus_id: '',
          jumlah: Number(rItem.jumlah || 0)
        }));
      }
      if (rows.length > 0 && newRenop.length === 0) {
        return { ok: false, data: null, error: 'Semua baris Renop tidak valid; data lama tidak diubah.' };
      }
      writeAllRows('Renop', newRenop);
      invalidateEntityCache('Renop');
      writeAudit(user.username, 'Renop', 'IMPORT', 'REPLACE_ALL', '', newRenop.length + ' baris (lewat: ' + skippedRenop + ')', 'Impor Excel Renop');
      return { ok: true, data: { saved: newRenop.length, skipped: skippedRenop, rows: readSheet('Renop') }, error: null };
    }

    var existing = readSheetRaw(entity);
    var added = 0;
    var updated = 0;
    var skipped = 0;
    var allowedFields = SCHEMAS[entity].filter(function (f) { return BASE_FIELDS.indexOf(f) === -1; });
    var normText = function (v) {
      return String(v === undefined || v === null ? '' : v)
        .replace(/[\uFEFF\u200B-\u200D\u00A0]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    };

    for (var i = 0; i < rows.length; i++) {
      var src = rows[i];
      var match = null;
      if (entity === 'Armada') {
        var norm = normalizeNomorBody(src.nomor_body);
        if (!norm) { skipped++; continue; }
        src.nomor_body = normText(src.nomor_body);
        src.nomor_body_norm = norm;
        match = existing.find(function (x) { return x.nomor_body_norm === norm; });
      } else if (entity === 'Rute') {
        var kode = normText(src.kode_rute).toUpperCase();
        if (!kode) { skipped++; continue; }
        src.kode_rute = kode;
        src.nama_rute = normText(src.nama_rute);
        match = existing.find(function (x) { return normText(x.kode_rute).toUpperCase() === kode; });
      } else if (entity === 'JenisBus') {
        var lbl = normText(src.label);
        if (!lbl) { skipped++; continue; }
        src.label = lbl;
        match = existing.find(function (x) {
          return normText(x.label).toLowerCase() === lbl.toLowerCase() &&
            String(x.tipe_bus_id || '') === String(src.tipe_bus_id || '') &&
            String(x.operator_id || '') === String(src.operator_id || '');
        });
      } else if (entity === 'Sales') {
        var slName = normText(src.nama);
        var slNik = normText(src.nik).toLowerCase();
        if (!slName) { skipped++; continue; }
        src.nama = slName;
        match = existing.find(function (x) {
          var sameNik = slNik && normText(x.nik).toLowerCase() === slNik;
          var sameName = normText(x.nama).toLowerCase() === slName.toLowerCase();
          return sameNik || sameName;
        });
      } else if (entity === 'ChecklistNote') {
        var cnText = normText(src.teks);
        if (!cnText) { skipped++; continue; }
        src.teks = cnText;
        src.urutan = Number(src.urutan || existing.length + 1);
        match = existing.find(function (x) { return normText(x.teks).toLowerCase() === cnText.toLowerCase(); });
      } else if (entity === 'AlasanPerubahan') {
        var alName = normText(src.nama);
        var alKat = normText(src.kategori || 'LAINNYA').toUpperCase();
        if (!alName) { skipped++; continue; }
        src.nama = alName;
        src.kategori = alKat;
        match = existing.find(function (x) {
          return normText(x.nama).toLowerCase() === alName.toLowerCase() &&
            normText(x.kategori).toUpperCase() === alKat;
        });
      } else if (entity === 'Media') {
        var mdName = normText(src.nama);
        if (!mdName) { skipped++; continue; }
        src.nama = mdName;
        src.eksklusif = !!src.eksklusif;
        match = existing.find(function (x) { return normText(x.nama).toLowerCase() === mdName.toLowerCase(); });
      } else {
        // Operator, TipeBus, Agency, DepoPool, JenisKerusakan
        var genName = normText(src.nama);
        if (!genName) { skipped++; continue; }
        src.nama = genName;
        match = existing.find(function (x) { return normText(x.nama).toLowerCase() === genName.toLowerCase(); });
      }

      if (match) {
        for (var j = 0; j < allowedFields.length; j++) {
          var f = allowedFields[j];
          if (src.hasOwnProperty(f)) match[f] = src[f];
        }
        match.aktif = true;
        match.updated_at = now;
        updated++;
      } else {
        var clean = {};
        for (var k = 0; k < allowedFields.length; k++) {
          var fld = allowedFields[k];
          clean[fld] = src.hasOwnProperty(fld) ? src[fld] : '';
        }
        existing.push(buildBaseRecord(user.username, now, clean));
        added++;
      }
    }

    writeAllRows(entity, existing);
    invalidateEntityCache(entity);
    writeAudit(user.username, entity, 'IMPORT', 'IMPORT_BATCH', '', 'Tambah: ' + added + ', Update: ' + updated + ', Lewat: ' + skipped, 'Impor Excel');
    return { ok: true, data: { added: added, updated: updated, skipped: skipped, rows: readSheet(entity) }, error: null };
  });
}

function handleImportOrdersBatch(user, payload) {
  var rows = payload.rows || [];
  var autoCreateMaster = payload.autoCreateMaster !== false;
  if (!rows.length) {
    return { ok: false, data: null, error: 'Tidak ada baris order untuk diimpor.' };
  }

  return withScriptLock(function () {
    var now = nowIso();
    var agencies = readSheetRaw('Agency');
    var salesList = readSheetRaw('Sales');
    var rutes = readSheetRaw('Rute');
    var tipeList = readSheetRaw('TipeBus');
    var operatorList = readSheetRaw('Operator');
    var armadaList = readSheetRaw('Armada');
    var mediaList = readSheetRaw('Media');
    var orders = readSheetRaw('Order');
    var barisOrders = readSheetRaw('BarisOrder');
    var unitMedia = readSheetRaw('UnitMedia');

    var changed = {
      Agency: false, Sales: false, Rute: false, TipeBus: false,
      Operator: false, Armada: false, Media: false
    };
    var createdMasterCount = {
      Agency: 0, Sales: 0, Rute: 0, TipeBus: 0,
      Operator: 0, Armada: 0, Media: 0
    };

    var newOrders = [];
    var newBaris = [];
    var newUnits = [];
    var skipped = 0;

    function findOrCreateAgency(nama) {
      var clean = String(nama || '').trim();
      if (!clean) return null;
      var found = agencies.find(function (a) { return String(a.nama || '').trim().toLowerCase() === clean.toLowerCase(); });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Agency = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      var rec = buildBaseRecord(user.username, now, { nama: clean, pic: '', telepon: '', alamat: '' });
      agencies.push(rec);
      changed.Agency = true;
      createdMasterCount.Agency++;
      return rec;
    }

    function findOrCreateSales(nama, nik, telepon) {
      var clean = String(nama || '').trim();
      if (!clean) return null;
      var nikNorm = String(nik || '').trim().toLowerCase();
      var found = salesList.find(function (s) {
        var sameNik = nikNorm && String(s.nik || '').trim().toLowerCase() === nikNorm;
        var sameName = String(s.nama || '').trim().toLowerCase() === clean.toLowerCase();
        return sameNik || sameName;
      });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Sales = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      var rec = buildBaseRecord(user.username, now, {
        nama: clean,
        nik: String(nik || '').trim(),
        telepon: String(telepon || '').trim()
      });
      salesList.push(rec);
      changed.Sales = true;
      createdMasterCount.Sales++;
      return rec;
    }

    function findOrCreateRute(kodeRute, namaRute) {
      var kode = String(kodeRute || '').trim().toUpperCase();
      if (!kode) return null;
      var found = rutes.find(function (r) { return String(r.kode_rute || '').trim().toUpperCase() === kode; });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Rute = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      var rec = buildBaseRecord(user.username, now, {
        kode_rute: kode,
        nama_rute: String(namaRute || kode).trim(),
        layanan: 'BRT'
      });
      rutes.push(rec);
      changed.Rute = true;
      createdMasterCount.Rute++;
      return rec;
    }

    function findOrCreateTipe(namaTipe) {
      var clean = String(namaTipe || '').trim();
      if (!clean) return null;
      var found = tipeList.find(function (t) { return String(t.nama || '').trim().toLowerCase() === clean.toLowerCase(); });
      if (found) return found;
      if (!autoCreateMaster) return null;
      var rec = buildBaseRecord(user.username, now, { nama: clean });
      tipeList.push(rec);
      changed.TipeBus = true;
      createdMasterCount.TipeBus++;
      return rec;
    }

    function findOrCreateOperator(namaOp) {
      var clean = String(namaOp || '').trim();
      if (!clean) return null;
      var found = operatorList.find(function (o) { return String(o.nama || '').trim().toLowerCase() === clean.toLowerCase(); });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Operator = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      var rec = buildBaseRecord(user.username, now, { nama: clean });
      operatorList.push(rec);
      changed.Operator = true;
      createdMasterCount.Operator++;
      return rec;
    }

    function findOrCreateMedia(namaMedia, kategori) {
      var clean = String(namaMedia || '').trim();
      if (!clean) return null;
      var found = mediaList.find(function (m) { return String(m.nama || '').trim().toLowerCase() === clean.toLowerCase(); });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Media = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      var kat = String(kategori || 'EKSTERIOR').trim().toUpperCase() || 'EKSTERIOR';
      var rec = buildBaseRecord(user.username, now, {
        kategori: kat,
        nama: clean,
        eksklusif: clean.toLowerCase().indexOf('full body') !== -1
      });
      mediaList.push(rec);
      changed.Media = true;
      createdMasterCount.Media++;
      return rec;
    }

    function findOrCreateArmada(nomorBody, tipeBusId, operatorId) {
      var clean = String(nomorBody || '').trim();
      var norm = normalizeNomorBody(clean);
      if (!norm) return null;
      var found = armadaList.find(function (a) { return a.nomor_body_norm === norm; });
      if (found) {
        if (!toBool(found.aktif)) { found.aktif = true; found.updated_at = now; changed.Armada = true; }
        if (!String(found.tipe_bus_id || '').trim() && tipeBusId) { found.tipe_bus_id = tipeBusId; changed.Armada = true; }
        if (!String(found.operator_id || '').trim() && operatorId) { found.operator_id = operatorId; changed.Armada = true; }
        return found;
      }
      if (!autoCreateMaster || !tipeBusId || !operatorId) return null;
      var rec = buildBaseRecord(user.username, now, {
        nomor_body: clean,
        nomor_body_norm: norm,
        jenis_bus_id: '',
        tipe_bus_id: tipeBusId,
        operator_id: operatorId
      });
      armadaList.push(rec);
      changed.Armada = true;
      createdMasterCount.Armada++;
      return rec;
    }

    var orderByNo = {};
    for (var oi = 0; oi < orders.length; oi++) {
      var keyNo = String(orders[oi].no_order || '').trim().toUpperCase();
      if (keyNo) orderByNo[keyNo] = orders[oi];
    }

    var barisByKey = {};
    for (var bi = 0; bi < barisOrders.length; bi++) {
      var bOld = barisOrders[bi];
      var bKeyOld = [
        bOld.order_id,
        String(bOld.brand || '').trim().toLowerCase(),
        bOld.rute_id,
        bOld.tipe_bus_id,
        String(bOld.operator_id || '').trim(),
        String(bOld.tanggal_awal || '').slice(0, 10),
        String(bOld.tanggal_akhir || '').slice(0, 10)
      ].join('|');
      barisByKey[bKeyOld] = bOld;
    }

    var existingUnitKey = {};
    for (var ui = 0; ui < unitMedia.length; ui++) {
      var uOld = unitMedia[ui];
      if (!toBool(uOld.aktif)) continue;
      existingUnitKey[uOld.baris_order_id + '|' + uOld.armada_id + '|' + uOld.media_id] = true;
    }

    var prefix = getSetelanValue('prefix_order') || 'BRD';
    var orderGroupCounts = {};

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || {};
      var noOrder = String(r.no_order || '').trim().toUpperCase();
      var brand = String(r.brand || '').trim();
      var agencyNama = String(r.agency || '').trim();
      var salesNama = String(r.sales || '').trim();
      var salesNik = String(r.sales_nik || '').trim();
      var salesTelp = String(r.sales_telepon || '').trim();
      var kodeRute = String(r.rute || '').trim().toUpperCase();
      var tipeNama = String(r.tipe_bus || '').trim();
      var operatorNama = String(r.operator || '').trim();
      var nomorBody = String(r.nomor_body || '').trim();
      var mediaRaw = String(r.media || '').trim();
      var kategoriMedia = String(r.kategori_media || '').trim();
      var tglAwal = String(r.tanggal_awal || '').slice(0, 10);
      var tglAkhir = String(r.tanggal_akhir || '').slice(0, 10);
      var tglOrder = String(r.tanggal_order || tglAwal || now.slice(0, 10)).slice(0, 10);
      var polaHari = String(r.pola_hari || '').toUpperCase().indexOf('KERJA') !== -1 ? 'HARI_KERJA' : 'SETIAP_HARI';
      var catatan = String(r.catatan || '').trim();

      if (!brand || !agencyNama || !kodeRute || !tipeNama || !mediaRaw || !nomorBody || !tglAwal || !tglAkhir || tglAkhir < tglAwal) {
        skipped++;
        continue;
      }

      var ag = findOrCreateAgency(agencyNama);
      var sl = salesNama ? findOrCreateSales(salesNama, salesNik, salesTelp) : null;
      var rt = findOrCreateRute(kodeRute, String(r.nama_rute || kodeRute));
      var tp = findOrCreateTipe(tipeNama);
      var existingArmada = armadaList.find(function (a) { return a.nomor_body_norm === normalizeNomorBody(nomorBody); });
      var op = operatorNama
        ? findOrCreateOperator(operatorNama)
        : (existingArmada && existingArmada.operator_id ? operatorList.find(function (o) { return o.id === existingArmada.operator_id; }) : null);
      if (!ag || !rt || !tp || !op) { skipped++; continue; }

      var arm = findOrCreateArmada(nomorBody, tp.id, op.id);
      if (!arm) { skipped++; continue; }

      var mediaNames = mediaRaw.split(/[;,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
      var mediaIds = [];
      for (var mi = 0; mi < mediaNames.length; mi++) {
        var md = findOrCreateMedia(mediaNames[mi], kategoriMedia);
        if (md && mediaIds.indexOf(md.id) === -1) mediaIds.push(md.id);
      }
      if (mediaIds.length === 0) { skipped++; continue; }

      if (!noOrder) {
        var yr = tglOrder.slice(0, 4) || now.slice(0, 4);
        noOrder = nextOrderNumber(orders, prefix, yr);
      }

      var orderRec = orderByNo[noOrder];
      if (!orderRec) {
        orderRec = buildBaseRecord(user.username, now, {
          no_order: noOrder,
          tanggal_order: tglOrder,
          agency_id: ag.id,
          sales_id: sl ? sl.id : '',
          pic_mitra: sl ? sl.nama : salesNama,
          catatan: catatan || 'Impor data order aktif',
          status: 'PERSIAPAN'
        });
        orders.push(orderRec);
        newOrders.push(orderRec);
        orderByNo[noOrder] = orderRec;
      }

      var bKey = [orderRec.id, brand.toLowerCase(), rt.id, tp.id, op.id, tglAwal, tglAkhir].join('|');
      var boRec = barisByKey[bKey];
      if (!boRec) {
        boRec = buildBaseRecord(user.username, now, {
          order_id: orderRec.id,
          brand: brand,
          rute_id: rt.id,
          tipe_bus_id: tp.id,
          operator_id: op.id,
          jenis_bus_id: '',
          media_ids: JSON.stringify(mediaIds),
          jumlah_unit: 0,
          tanggal_awal: tglAwal,
          tanggal_akhir: tglAkhir,
          pola_hari: polaHari,
          target_tayang: ''
        });
        barisOrders.push(boRec);
        newBaris.push(boRec);
        barisByKey[bKey] = boRec;
      } else {
        var existingMedia = [];
        try { existingMedia = typeof boRec.media_ids === 'string' ? JSON.parse(boRec.media_ids) : (boRec.media_ids || []); } catch (e) { existingMedia = []; }
        var merged = false;
        for (var em = 0; em < mediaIds.length; em++) {
          if (existingMedia.indexOf(mediaIds[em]) === -1) {
            existingMedia.push(mediaIds[em]);
            merged = true;
          }
        }
        if (merged) boRec.media_ids = JSON.stringify(existingMedia);
      }

      if (!orderGroupCounts[boRec.id]) {
        orderGroupCounts[boRec.id] = {};
        for (var x = 0; x < unitMedia.length; x++) {
          if (toBool(unitMedia[x].aktif) && unitMedia[x].baris_order_id === boRec.id) {
            orderGroupCounts[boRec.id][unitMedia[x].armada_id] = true;
          }
        }
      }

      var addedForBus = false;
      for (var mj = 0; mj < mediaIds.length; mj++) {
        var mid = mediaIds[mj];
        var uk = boRec.id + '|' + arm.id + '|' + mid;
        if (existingUnitKey[uk]) continue;
        var umRec = buildBaseRecord(user.username, now, {
          baris_order_id: boRec.id,
          armada_id: arm.id,
          media_id: mid,
          status: 'AKTIF',
          target_tayang: '',
          tanggal_mulai_tayang: tglAwal,
          tanggal_akhir_hitung: tglAkhir,
          induk_unit_id: '',
          status_nobody: 'TERKONFIRMASI'
        });
        unitMedia.push(umRec);
        newUnits.push(umRec);
        existingUnitKey[uk] = true;
        orderGroupCounts[boRec.id][arm.id] = true;
        addedForBus = true;
      }
      if (!addedForBus) skipped++;
    }

    // Perbarui jumlah_unit aktual pada BarisOrder yang tersentuh
    var touchedBarisIds = Object.keys(orderGroupCounts);
    for (var ti = 0; ti < touchedBarisIds.length; ti++) {
      var bid = touchedBarisIds[ti];
      var cnt = Object.keys(orderGroupCounts[bid]).length;
      if (barisOrders) {
        var targetBo = barisOrders.find(function (b) { return b.id === bid; });
        if (targetBo && Number(targetBo.jumlah_unit || 0) !== cnt) {
          targetBo.jumlah_unit = Math.max(1, cnt);
          targetBo.updated_at = now;
        }
      }
    }

    if (changed.Agency) { writeAllRows('Agency', agencies); invalidateEntityCache('Agency'); }
    if (changed.Sales) { writeAllRows('Sales', salesList); invalidateEntityCache('Sales'); }
    if (changed.Rute) { writeAllRows('Rute', rutes); invalidateEntityCache('Rute'); }
    if (changed.TipeBus) { writeAllRows('TipeBus', tipeList); invalidateEntityCache('TipeBus'); }
    if (changed.Operator) { writeAllRows('Operator', operatorList); invalidateEntityCache('Operator'); }
    if (changed.Armada) { writeAllRows('Armada', armadaList); invalidateEntityCache('Armada'); }
    if (changed.Media) { writeAllRows('Media', mediaList); invalidateEntityCache('Media'); }

    // Sinkronkan status resmi untuk semua order yang terdampak impor
    var ordersStatusChanged = false;
    var unitsByBarisImport = {};
    for (var ui2 = 0; ui2 < unitMedia.length; ui2++) {
      var um2 = unitMedia[ui2];
      if (!toBool(um2.aktif)) continue;
      if (!unitsByBarisImport[um2.baris_order_id]) unitsByBarisImport[um2.baris_order_id] = [];
      unitsByBarisImport[um2.baris_order_id].push(um2);
    }
    for (var oi2 = 0; oi2 < orders.length; oi2++) {
      var o2 = orders[oi2];
      if (!toBool(o2.aktif) || !isOrderOpenStatus(o2.status)) continue;
      var oUnits = [];
      for (var bi2 = 0; bi2 < barisOrders.length; bi2++) {
        if (toBool(barisOrders[bi2].aktif) && barisOrders[bi2].order_id === o2.id) {
          var arr = unitsByBarisImport[barisOrders[bi2].id];
          if (arr && arr.length > 0) oUnits = oUnits.concat(arr);
        }
      }
      var nextSt = computeOrderStatusFromUnits(o2.status, oUnits);
      if (nextSt !== o2.status) {
        o2.status = nextSt;
        o2.updated_at = now;
        ordersStatusChanged = true;
      }
    }

    if (newOrders.length > 0 || ordersStatusChanged) { writeAllRows('Order', orders); invalidateEntityCache('Order'); }
    if (newBaris.length > 0 || touchedBarisIds.length > 0) { writeAllRows('BarisOrder', barisOrders); invalidateEntityCache('BarisOrder'); }
    if (newUnits.length > 0) { writeAllRows('UnitMedia', unitMedia); invalidateEntityCache('UnitMedia'); }

    writeAudit(
      user.username,
      'Order',
      'IMPORT',
      'IMPORT_ORDERS_BATCH',
      '',
      'Order: ' + newOrders.length + ', Baris: ' + newBaris.length + ', Unit: ' + newUnits.length + ', Skip: ' + skipped,
      'Impor order aktif'
    );

    var barisNormalized = barisOrders.map(function (b) {
      var copy = {};
      var keys = Object.keys(b);
      for (var bk = 0; bk < keys.length; bk++) copy[keys[bk]] = b[keys[bk]];
      if (typeof copy.media_ids === 'string') {
        try { copy.media_ids = JSON.parse(copy.media_ids); } catch (e) { copy.media_ids = []; }
      }
      copy.target_tayang = copy.target_tayang === '' || copy.target_tayang === undefined ? null : Number(copy.target_tayang);
      return copy;
    });

    var updatedMaster = {};
    Object.keys(changed).forEach(function (k) {
      if (changed[k]) updatedMaster[k] = readSheet(k);
    });

    return {
      ok: true,
      data: {
        createdOrders: newOrders.length,
        createdBaris: newBaris.length,
        createdUnits: newUnits.length,
        skipped: skipped,
        createdMasterCount: createdMasterCount,
        updatedMaster: updatedMaster,
        orders: orders,
        barisOrders: barisNormalized,
        unitMedia: unitMedia
      },
      error: null
    };
  });
}

// =========================================================================
// ADMIN: PENGGUNA, SETELAN, AUDIT LOG
// =========================================================================

function handleSaveUser(actor, payload) {
  var item = payload.item || {};
  var nama = String(item.nama || '').trim();
  var username = String(item.username || '').trim().toLowerCase();
  var peran = String(item.peran || 'PETUGAS').toUpperCase();
  if (!nama || !username || ['ADMIN', 'KOORDINATOR', 'PETUGAS'].indexOf(peran) === -1) {
    return { ok: false, data: null, error: 'Nama, username, dan peran yang valid wajib diisi.' };
  }

  return withScriptLock(function () {
    var users = readSheetRaw('Pengguna');
    var dup = users.some(function (u) { return u.id !== item.id && String(u.username || '').toLowerCase() === username; });
    if (dup) return { ok: false, data: null, error: 'Username sudah digunakan.' };

    if (item.id) {
      var oldRow = getRowById('Pengguna', item.id);
      if (!oldRow) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
      updateRowById('Pengguna', item.id, {
        nama: nama,
        username: username,
        peran: peran,
        nik: String(item.nik || '').trim(),
        bidang: String(item.bidang || '').trim(),
        updated_at: nowIso()
      });
      invalidateEntityCache('Pengguna');
      var updated = sanitizeUser(getRowById('Pengguna', item.id));
      writeAudit(actor.username, 'Pengguna', item.id, 'UPDATE', JSON.stringify(sanitizeUser(oldRow)), JSON.stringify(updated), 'Update pengguna');
      return { ok: true, data: updated, error: null };
    } else {
      var initialPin = generateRandomPin();
      var salt = Utilities.getUuid();
      var newRec = buildBaseRecord(actor.username, nowIso(), {
        nama: nama,
        username: username,
        pin_hash: hashPin(initialPin, salt),
        salt: salt,
        peran: peran,
        nik: String(item.nik || '').trim(),
        bidang: String(item.bidang || '').trim(),
        gagal_login: 0,
        terkunci_sampai: '',
        wajib_ganti_pin: true
      });
      appendRows('Pengguna', [newRec]);
      invalidateEntityCache('Pengguna');
      writeAudit(actor.username, 'Pengguna', newRec.id, 'CREATE', '', username + ' (' + peran + ')', 'Tambah pengguna');
      return { ok: true, data: { user: sanitizeUser(newRec), pin_sementara: initialPin }, error: null };
    }
  });
}

function handleResetUserPin(actor, payload) {
  var id = String(payload.id || '');
  return withScriptLock(function () {
    var target = getRowById('Pengguna', id);
    if (!target) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
    var newPin = generateRandomPin();
    var salt = Utilities.getUuid();
    updateRowById('Pengguna', id, {
      salt: salt,
      pin_hash: hashPin(newPin, salt),
      gagal_login: 0,
      terkunci_sampai: '',
      wajib_ganti_pin: true,
      updated_at: nowIso()
    });
    invalidateEntityCache('Pengguna');
    writeAudit(actor.username, 'Pengguna', id, 'RESET_PIN', '', 'PIN direset & wajib ganti saat login', 'Reset PIN admin');
    return { ok: true, data: { pin_sementara: newPin, user: sanitizeUser(getRowById('Pengguna', id)) }, error: null };
  });
}

function handleUnlockUser(actor, payload) {
  var id = String(payload.id || '');
  return withScriptLock(function () {
    updateRowById('Pengguna', id, { gagal_login: 0, terkunci_sampai: '', updated_at: nowIso() });
    invalidateEntityCache('Pengguna');
    writeAudit(actor.username, 'Pengguna', id, 'UNLOCK', '', 'Akun dibuka kuncinya', 'Unlock admin');
    return { ok: true, data: sanitizeUser(getRowById('Pengguna', id)), error: null };
  });
}

function handleSetUserActive(actor, payload) {
  var id = String(payload.id || '');
  var aktif = !!payload.aktif;
  if (id === actor.id && !aktif) {
    return { ok: false, data: null, error: 'Anda tidak dapat menonaktifkan akun sendiri.' };
  }
  return withScriptLock(function () {
    updateRowById('Pengguna', id, { aktif: aktif, updated_at: nowIso() });
    invalidateEntityCache('Pengguna');
    writeAudit(actor.username, 'Pengguna', id, aktif ? 'RESTORE' : 'DEACTIVATE', '', String(aktif), 'Status akun');
    return { ok: true, data: sanitizeUser(getRowById('Pengguna', id)), error: null };
  });
}

function handleSaveSetelan(actor, payload) {
  var updates = payload.updates || []; // [{kunci, nilai}]
  return withScriptLock(function () {
    var rows = readSheetRaw('Setelan');
    var now = nowIso();
    for (var i = 0; i < updates.length; i++) {
      var u = updates[i];
      var found = rows.find(function (r) { return r.kunci === u.kunci; });
      if (found) {
        found.nilai = String(u.nilai);
        found.updated_at = now;
      } else {
        rows.push(buildBaseRecord(actor.username, now, { kunci: u.kunci, nilai: String(u.nilai) }));
      }
    }
    writeAllRows('Setelan', rows);
    invalidateEntityCache('Setelan');
    writeAudit(actor.username, 'Setelan', 'SETELAN', 'UPDATE', '', updates.length + ' parameter', 'Perbarui setelan');
    return { ok: true, data: readSheet('Setelan'), error: null };
  });
}

function handleListAuditLog(payload) {
  var rows = readSheetRaw('AuditLog').reverse();
  var q = String(payload.q || '').trim().toLowerCase();
  var entitas = String(payload.entitas || '').trim();
  if (entitas) {
    rows = rows.filter(function (r) { return r.entitas === entitas; });
  }
  if (q) {
    rows = rows.filter(function (r) {
      return (
        String(r.pengguna || '').toLowerCase().indexOf(q) !== -1 ||
        String(r.aksi || '').toLowerCase().indexOf(q) !== -1 ||
        String(r.entitas || '').toLowerCase().indexOf(q) !== -1 ||
        String(r.alasan || '').toLowerCase().indexOf(q) !== -1
      );
    });
  }
  var limit = Math.min(Number(payload.limit || 200), 500);
  return { ok: true, data: rows.slice(0, limit), error: null };
}

// =========================================================================
// DRIVE HELPER (FOLDER DATAR PER BULAN: /Foto/YYYY-MM & /BA/YYYY-MM)
// =========================================================================

function ensureDriveRootFolders() {
  var fotoId = getSetelanValue('drive_foto_root_id');
  var baId = getSetelanValue('drive_ba_root_id');
  if (!fotoId) {
    var fotoFolder = getOrCreateChildFolder(DriveApp.getRootFolder(), 'Foto');
    fotoId = fotoFolder.getId();
    setSetelanValue('drive_foto_root_id', fotoId);
  }
  if (!baId) {
    var baFolder = getOrCreateChildFolder(DriveApp.getRootFolder(), 'BA');
    baId = baFolder.getId();
    setSetelanValue('drive_ba_root_id', baId);
  }
  return { fotoId: fotoId, baId: baId };
}

function getMonthlyFolder(kind, yearMonth) {
  var roots = ensureDriveRootFolders();
  var cacheKey = 'DRIVE_DIR_' + kind + '_' + yearMonth;
  var cache = CacheService.getScriptCache();
  var cachedId = cache.get(cacheKey);
  if (cachedId) {
    try {
      return DriveApp.getFolderById(cachedId);
    } catch (e) {
      // jika terhapus, buat ulang
    }
  }
  var parent = DriveApp.getFolderById(kind === 'BA' ? roots.baId : roots.fotoId);
  var monthFolder = getOrCreateChildFolder(parent, yearMonth);
  cache.put(cacheKey, monthFolder.getId(), CACHE_TTL_SECONDS);
  return monthFolder;
}

function getOrCreateChildFolder(parent, name) {
  var iter = parent.getFoldersByName(name);
  if (iter.hasNext()) return iter.next();
  return parent.createFolder(name);
}

// =========================================================================
// LAYER DATA SHEETS + CACHE CHUNKING (MAKS 90 KB PER KEY)
// =========================================================================

function readSheet(name) {
  var cached = getChunkedCache('TBL_' + name);
  if (cached !== null) return cached;
  var rows = readSheetRaw(name);
  putChunkedCache('TBL_' + name, rows);
  return rows;
}

function ensureSheetAndHeaders(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return null;
  var headers = SCHEMAS[name];
  if (!headers) return null;
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var existingLower = {};
  for (var eh = 0; eh < existingHeaders.length; eh++) {
    var hKey = String(existingHeaders[eh] || '').trim().toLowerCase();
    if (hKey) existingLower[hKey] = true;
  }
  var missing = [];
  for (var hi = 0; hi < headers.length; hi++) {
    if (!existingLower[String(headers[hi]).trim().toLowerCase()]) {
      missing.push(headers[hi]);
    }
  }
  if (missing.length > 0) {
    sheet.getRange(1, existingHeaders.length + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function getSheetColumnInfo(sheet, headers) {
  var lastCol = Math.max(sheet.getLastColumn(), headers.length, 1);
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var nameToIdx = {};
  for (var c = 0; c < headerRow.length; c++) {
    var key = String(headerRow[c] || '').trim().toLowerCase();
    if (key && !Object.prototype.hasOwnProperty.call(nameToIdx, key)) nameToIdx[key] = c;
  }
  var colIndices = {};
  for (var i = 0; i < headers.length; i++) {
    var h = headers[i];
    var hLow = String(h).trim().toLowerCase();
    colIndices[h] = Object.prototype.hasOwnProperty.call(nameToIdx, hLow) ? nameToIdx[hLow] : i;
  }
  return { totalCols: headerRow.length, colIndices: colIndices };
}

function readSheetRaw(name) {
  var sheet = ensureSheetAndHeaders(name);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var headers = SCHEMAS[name];
  var colInfo = getSheetColumnInfo(sheet, headers);
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, colInfo.totalCols).getValues();
  var idCol = colInfo.colIndices.id !== undefined ? colInfo.colIndices.id : 0;
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[idCol] && row[idCol] !== 0) continue;
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      var val = row[colInfo.colIndices[h]];
      if (val instanceof Date) val = val.toISOString();
      obj[h] = val;
    }
    out.push(obj);
  }
  return out;
}

function appendRows(name, records) {
  if (!records || records.length === 0) return;
  var sheet = ensureSheetAndHeaders(name);
  var headers = SCHEMAS[name];
  var colInfo = getSheetColumnInfo(sheet, headers);
  var matrix = records.map(function (rec) {
    var rowArr = new Array(colInfo.totalCols);
    for (var k = 0; k < colInfo.totalCols; k++) rowArr[k] = '';
    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      rowArr[colInfo.colIndices[h]] = Object.prototype.hasOwnProperty.call(rec, h) && rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
    }
    return rowArr;
  });
  var startRow = Math.max(sheet.getLastRow() + 1, 2);
  sheet.getRange(startRow, 1, matrix.length, colInfo.totalCols).setValues(matrix);
  SpreadsheetApp.flush();
}

function writeAllRows(name, records) {
  var sheet = ensureSheetAndHeaders(name);
  var headers = SCHEMAS[name];
  var colInfo = getSheetColumnInfo(sheet, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, colInfo.totalCols).clearContent();
  }
  if (records && records.length > 0) {
    var matrix = records.map(function (rec) {
      var rowArr = new Array(colInfo.totalCols);
      for (var k = 0; k < colInfo.totalCols; k++) rowArr[k] = '';
      for (var c = 0; c < headers.length; c++) {
        var h = headers[c];
        rowArr[colInfo.colIndices[h]] = Object.prototype.hasOwnProperty.call(rec, h) && rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
      }
      return rowArr;
    });
    sheet.getRange(2, 1, matrix.length, colInfo.totalCols).setValues(matrix);
  }
  SpreadsheetApp.flush();
}

function backfillTipeAndOperatorIfNeeded(master) {
  var jenisList = (master && master.JenisBus) || [];
  if (jenisList.length === 0) return false;
  var jMap = {};
  for (var i = 0; i < jenisList.length; i++) {
    jMap[String(jenisList[i].id)] = jenisList[i];
  }
  var needsArmada = ((master && master.Armada) || []).some(function (a) {
    return a.jenis_bus_id && jMap[String(a.jenis_bus_id)] &&
      (!String(a.tipe_bus_id || '').trim() || !String(a.operator_id || '').trim());
  });
  var needsRenop = ((master && master.Renop) || []).some(function (r) {
    return r.jenis_bus_id && jMap[String(r.jenis_bus_id)] &&
      (!String(r.tipe_bus_id || '').trim() || !String(r.operator_id || '').trim());
  });
  var needsMatriks = ((master && master.MatriksMedia) || []).some(function (m) {
    return m.jenis_bus_id && jMap[String(m.jenis_bus_id)] && !String(m.operator_id || '').trim();
  });
  if (!needsArmada && !needsRenop && !needsMatriks) return false;
  return withScriptLock(function () {
    return backfillTipeAndOperatorFromLegacyJenis();
  });
}

function backfillTipeAndOperatorFromLegacyJenis() {
  var jenisRaw = readSheetRaw('JenisBus');
  if (jenisRaw.length === 0) return false;
  var jMap = {};
  for (var i = 0; i < jenisRaw.length; i++) {
    jMap[String(jenisRaw[i].id)] = jenisRaw[i];
  }
  var anyChanged = false;

  var armadaRaw = readSheetRaw('Armada');
  var armadaChanged = false;
  for (var a = 0; a < armadaRaw.length; a++) {
    var jbA = armadaRaw[a].jenis_bus_id ? jMap[String(armadaRaw[a].jenis_bus_id)] : null;
    if (!jbA) continue;
    if (!String(armadaRaw[a].tipe_bus_id || '').trim() && jbA.tipe_bus_id) {
      armadaRaw[a].tipe_bus_id = String(jbA.tipe_bus_id);
      armadaChanged = true;
    }
    if (!String(armadaRaw[a].operator_id || '').trim() && jbA.operator_id) {
      armadaRaw[a].operator_id = String(jbA.operator_id);
      armadaChanged = true;
    }
  }
  if (armadaChanged) {
    writeAllRows('Armada', armadaRaw);
    invalidateEntityCache('Armada');
    anyChanged = true;
  }

  var renopRaw = readSheetRaw('Renop');
  var renopChanged = false;
  for (var k = 0; k < renopRaw.length; k++) {
    var jbR = renopRaw[k].jenis_bus_id ? jMap[String(renopRaw[k].jenis_bus_id)] : null;
    if (!jbR) continue;
    if (!String(renopRaw[k].tipe_bus_id || '').trim() && jbR.tipe_bus_id) {
      renopRaw[k].tipe_bus_id = String(jbR.tipe_bus_id);
      renopChanged = true;
    }
    if (!String(renopRaw[k].operator_id || '').trim() && jbR.operator_id) {
      renopRaw[k].operator_id = String(jbR.operator_id);
      renopChanged = true;
    }
  }
  if (renopChanged) {
    writeAllRows('Renop', renopRaw);
    invalidateEntityCache('Renop');
    anyChanged = true;
  }

  var matriksRaw = readSheetRaw('MatriksMedia');
  var matriksChanged = false;
  for (var m = 0; m < matriksRaw.length; m++) {
    var jbM = matriksRaw[m].jenis_bus_id ? jMap[String(matriksRaw[m].jenis_bus_id)] : null;
    if (!jbM) continue;
    if (!String(matriksRaw[m].tipe_bus_id || '').trim() && jbM.tipe_bus_id) {
      matriksRaw[m].tipe_bus_id = String(jbM.tipe_bus_id);
      matriksChanged = true;
    }
    if (!String(matriksRaw[m].operator_id || '').trim() && jbM.operator_id) {
      matriksRaw[m].operator_id = String(jbM.operator_id);
      matriksChanged = true;
    }
  }
  if (matriksChanged) {
    writeAllRows('MatriksMedia', matriksRaw);
    invalidateEntityCache('MatriksMedia');
    anyChanged = true;
  }

  return anyChanged;
}

function getRowById(name, id) {
  var targetId = String(id === undefined || id === null ? '' : id).trim();
  if (!targetId) return null;
  var rows = readSheetRaw(name);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id === undefined || rows[i].id === null ? '' : rows[i].id).trim() === targetId) return rows[i];
  }
  return null;
}

function updateRowById(name, id, patch) {
  var targetId = String(id === undefined || id === null ? '' : id).trim();
  if (!targetId) return false;
  var sheet = ensureSheetAndHeaders(name);
  if (!sheet || sheet.getLastRow() <= 1) return false;
  var headers = SCHEMAS[name];
  var colInfo = getSheetColumnInfo(sheet, headers);
  var idCol = colInfo.colIndices.id !== undefined ? colInfo.colIndices.id : 0;
  var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, colInfo.totalCols);
  var values = range.getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][idCol] === undefined || values[i][idCol] === null ? '' : values[i][idCol]).trim() === targetId) {
      for (var c = 0; c < headers.length; c++) {
        var h = headers[c];
        if (Object.prototype.hasOwnProperty.call(patch, h)) {
          values[i][colInfo.colIndices[h]] = patch[h];
        }
      }
      sheet.getRange(i + 2, 1, 1, colInfo.totalCols).setValues([values[i]]);
      SpreadsheetApp.flush();
      return true;
    }
  }
  return false;
}

function deleteRowById(name, id) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() <= 1) return false;
  var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === id) {
      sheet.deleteRow(i + 2);
      return true;
    }
  }
  return false;
}

function putChunkedCache(key, data) {
  var cache = CacheService.getScriptCache();
  var json = JSON.stringify(data);
  if (json.length <= CACHE_CHUNK_LIMIT) {
    cache.put(key + '_META', '1', CACHE_TTL_SECONDS);
    cache.put(key + '_0', json, CACHE_TTL_SECONDS);
    return;
  }
  var count = Math.ceil(json.length / CACHE_CHUNK_LIMIT);
  var map = {};
  map[key + '_META'] = String(count);
  for (var i = 0; i < count; i++) {
    map[key + '_' + i] = json.substr(i * CACHE_CHUNK_LIMIT, CACHE_CHUNK_LIMIT);
  }
  cache.putAll(map, CACHE_TTL_SECONDS);
}

function getChunkedCache(key) {
  var cache = CacheService.getScriptCache();
  var meta = cache.get(key + '_META');
  if (!meta) return null;
  var count = Number(meta);
  if (isNaN(count) || count < 1) return null;
  if (count === 1) {
    var single = cache.get(key + '_0');
    return single ? JSON.parse(single) : null;
  }
  var keys = [];
  for (var i = 0; i < count; i++) keys.push(key + '_' + i);
  var parts = cache.getAll(keys);
  var combined = '';
  for (var j = 0; j < count; j++) {
    if (!parts[key + '_' + j]) return null;
    combined += parts[key + '_' + j];
  }
  return JSON.parse(combined);
}

function invalidateEntityCache(name) {
  var cache = CacheService.getScriptCache();
  var key = 'TBL_' + name;
  var meta = Number(cache.get(key + '_META') || 0);
  var toRemove = [key + '_META', key + '_0'];
  for (var i = 1; i < meta; i++) toRemove.push(key + '_' + i);
  if (name === 'DataDispatch' || name === 'DataRealisasi') {
    toRemove.push('LEGACY_RAW_EXISTS');
  }
  cache.removeAll(toRemove);
}

function clearAllEntityCaches() {
  var all = Object.keys(SCHEMAS);
  for (var i = 0; i < all.length; i++) invalidateEntityCache(all[i]);
}

// =========================================================================
// UTILITAS KEAMANAN & AUDIT
// =========================================================================

function withScriptLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function hashPin(pin, salt) {
  var raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + pin,
    Utilities.Charset.UTF_8
  );
  return raw.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function generateRandomPin() {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    Utilities.getUuid() + ':' + nowIso() + ':' + Utilities.getUuid(),
    Utilities.Charset.UTF_8
  );
  var val = 0;
  for (var i = 0; i < 4; i++) {
    var b = digest[i] < 0 ? digest[i] + 256 : digest[i];
    val = (val * 256) + b;
  }
  return String(100000 + (val % 900000));
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    nama: u.nama,
    username: u.username,
    peran: u.peran,
    nik: u.nik,
    bidang: u.bidang,
    gagal_login: Number(u.gagal_login || 0),
    terkunci_sampai: u.terkunci_sampai || '',
    wajib_ganti_pin: toBool(u.wajib_ganti_pin),
    aktif: toBool(u.aktif),
    created_at: u.created_at,
    updated_at: u.updated_at
  };
}

function requireRoles(user, roles) {
  if (roles.indexOf(user.peran) === -1) {
    throw new Error('Akses ditolak. Peran Anda (' + user.peran + ') tidak memiliki izin untuk aksi ini.');
  }
}

function writeAudit(pengguna, entitas, recordId, aksi, nilaiLama, nilaiBaru, alasan) {
  appendRows('AuditLog', [
    buildBaseRecord(pengguna, nowIso(), {
      waktu: nowIso(),
      pengguna: pengguna,
      entitas: entitas,
      record_id: recordId,
      aksi: aksi,
      nilai_lama: String(nilaiLama || '').slice(0, 1500),
      nilai_baru: String(nilaiBaru || '').slice(0, 1500),
      alasan: String(alasan || '')
    })
  ]);
}

function buildBaseRecord(createdBy, now, extra) {
  var rec = {
    id: Utilities.getUuid(),
    created_at: now,
    updated_at: now,
    created_by: createdBy,
    aktif: true
  };
  var keys = Object.keys(extra || {});
  for (var i = 0; i < keys.length; i++) rec[keys[i]] = extra[keys[i]];
  return rec;
}

function getSetelanValue(kunci) {
  var rows = readSheetRaw('Setelan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].kunci === kunci) return String(rows[i].nilai || '');
  }
  return '';
}

function todayWIB() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function normalizeTargetTayang(val) {
  if (val === '' || val === null || val === undefined) return null;
  var n = Number(val);
  return isNaN(n) ? null : n;
}

function nextOrderNumber(orders, prefix, year) {
  var tag = prefix + '-' + year + '-';
  var maxSeq = 0;
  for (var i = 0; i < orders.length; i++) {
    var no = String(orders[i].no_order || '').trim().toUpperCase();
    if (no.indexOf(tag.toUpperCase()) === 0) {
      var suffix = no.slice(tag.length);
      var num = parseInt(suffix, 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  }
  return tag + ('0000' + (maxSeq + 1)).slice(-4);
}

function isOrderOpenStatus(status) {
  var s = String(status || '').trim();
  return s !== 'SELESAI' && s !== 'DIBATALKAN';
}

function computeOrderStatusFromUnits(currentStatus, orderUnits) {
  var curr = String(currentStatus || '').trim();
  if (curr === 'DIBATALKAN') return 'DIBATALKAN';
  if (curr === 'SELESAI') return 'SELESAI';

  var activePostInstall = [
    'AKTIF',
    'MENUNGGU_KEPUTUSAN',
    'MENUNGGU_PELEPASAN',
    'DIJADWALKAN_LEPAS'
  ];
  var units = [];
  for (var i = 0; i < (orderUnits || []).length; i++) {
    var u = orderUnits[i];
    if (toBool(u.aktif) && String(u.status || '') !== 'DIBATALKAN') {
      units.push(u);
    }
  }
  if (units.length === 0) return 'PERSIAPAN';

  var hasActive = false;
  var allClosed = true;
  var hasWaitingBa = false;
  var hasScheduled = false;
  for (var j = 0; j < units.length; j++) {
    var st = String(units[j].status || '');
    if (activePostInstall.indexOf(st) !== -1) hasActive = true;
    if (st !== 'DILEPAS' && st !== 'DIGANTI') allClosed = false;
    if (st === 'MENUNGGU_PERSETUJUAN') hasWaitingBa = true;
    if (st === 'DIJADWALKAN_PASANG') hasScheduled = true;
  }

  if (hasActive) return 'AKTIF_TAYANG';
  if (allClosed) return 'SELESAI';
  if (hasWaitingBa) return 'SIAP_TAYANG';
  if (hasScheduled) return 'PROSES_PASANG';
  return 'PERSIAPAN';
}

function syncOrderStatusByBaris(barisOrderId, allUnits, now, username, reason) {
  var bo = getRowById('BarisOrder', barisOrderId);
  if (!bo || !bo.order_id) return null;
  var ord = getRowById('Order', bo.order_id);
  if (!ord || !isOrderOpenStatus(ord.status)) return null;

  var allBos = readSheetRaw('BarisOrder');
  var orderBarisIds = {};
  for (var i = 0; i < allBos.length; i++) {
    if (toBool(allBos[i].aktif) && allBos[i].order_id === ord.id) {
      orderBarisIds[allBos[i].id] = true;
    }
  }

  var orderUnits = (allUnits || []).filter(function (u) {
    return toBool(u.aktif) && !!orderBarisIds[u.baris_order_id];
  });

  var oldStatus = String(ord.status || '');
  var nextStatus = computeOrderStatusFromUnits(oldStatus, orderUnits);
  if (nextStatus === oldStatus) return null;

  updateRowById('Order', ord.id, { status: nextStatus, updated_at: now });
  invalidateEntityCache('Order');
  writeAudit(
    username,
    'Order',
    ord.id,
    nextStatus === 'SELESAI' ? 'AUTO_SELESAI' : 'STATUS_SYNC',
    oldStatus,
    nextStatus,
    reason || 'Sinkronisasi status otomatis dari unit media'
  );
  return getRowById('Order', ord.id);
}

function syncOrderCompletionIfDone(barisOrderId, allUnits, now, username) {
  return syncOrderStatusByBaris(
    barisOrderId,
    allUnits,
    now,
    username,
    'Seluruh unit media pada order telah dilepas/diganti'
  );
}

function backfillOrderStatusesIfNeeded(cachedOrders, cachedBos, cachedUnits, username) {
  var ordersList = cachedOrders || [];
  var bosList = cachedBos || [];
  var unitsList = cachedUnits || [];
  if (ordersList.length === 0) return false;

  var boByOrder = {};
  for (var i = 0; i < bosList.length; i++) {
    if (!toBool(bosList[i].aktif)) continue;
    var oid = String(bosList[i].order_id || '');
    if (!boByOrder[oid]) boByOrder[oid] = {};
    boByOrder[oid][String(bosList[i].id)] = true;
  }

  var needsBackfill = false;
  for (var j = 0; j < ordersList.length; j++) {
    var ord = ordersList[j];
    if (!toBool(ord.aktif) || !isOrderOpenStatus(ord.status)) continue;
    var boSet = boByOrder[String(ord.id)] || {};
    var oUnits = [];
    for (var u = 0; u < unitsList.length; u++) {
      if (toBool(unitsList[u].aktif) && boSet[String(unitsList[u].baris_order_id)]) {
        oUnits.push(unitsList[u]);
      }
    }
    var targetSt = computeOrderStatusFromUnits(ord.status, oUnits);
    if (String(ord.status || '') !== targetSt) {
      needsBackfill = true;
      break;
    }
  }
  if (!needsBackfill) return false;

  return withScriptLock(function () {
    var rawOrders = readSheetRaw('Order');
    var rawBos = readSheetRaw('BarisOrder');
    var rawUnits = readSheetRaw('UnitMedia');
    var mapBo = {};
    for (var b = 0; b < rawBos.length; b++) {
      if (!toBool(rawBos[b].aktif)) continue;
      var roid = String(rawBos[b].order_id || '');
      if (!mapBo[roid]) mapBo[roid] = {};
      mapBo[roid][String(rawBos[b].id)] = true;
    }
    var now = nowIso();
    var changedCount = 0;
    for (var k = 0; k < rawOrders.length; k++) {
      var o = rawOrders[k];
      if (!toBool(o.aktif) || !isOrderOpenStatus(o.status)) continue;
      var set = mapBo[String(o.id)] || {};
      var uArr = [];
      for (var m = 0; m < rawUnits.length; m++) {
        if (toBool(rawUnits[m].aktif) && set[String(rawUnits[m].baris_order_id)]) {
          uArr.push(rawUnits[m]);
        }
      }
      var newSt = computeOrderStatusFromUnits(o.status, uArr);
      if (String(o.status || '') !== newSt) {
        o.status = newSt;
        o.updated_at = now;
        changedCount++;
      }
    }
    if (changedCount > 0) {
      writeAllRows('Order', rawOrders);
      invalidateEntityCache('Order');
      writeAudit(
        username || 'system',
        'Order',
        'MIGRASI_STATUS',
        'BACKFILL_STATUS',
        'BERJALAN/LAMA',
        changedCount + ' order disinkronkan',
        'Sinkronisasi otomatis 6 tahapan status order'
      );
      return true;
    }
    return false;
  });
}

function setSetelanValue(kunci, nilai) {
  var rows = readSheetRaw('Setelan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].kunci === kunci) {
      updateRowById('Setelan', rows[i].id, { nilai: String(nilai), updated_at: nowIso() });
      invalidateEntityCache('Setelan');
      return;
    }
  }
  appendRows('Setelan', [buildBaseRecord('SYSTEM', nowIso(), { kunci: kunci, nilai: String(nilai) })]);
  invalidateEntityCache('Setelan');
}

function normalizeNomorBody(str) {
  return String(str || '').toUpperCase().replace(/[\s.\-]/g, '');
}

function nowIso() {
  return new Date().toISOString();
}

function toBool(v) {
  return v === true || String(v).toUpperCase() === 'TRUE' || v === 1;
}

// =========================================================================
// TAHAP 4: IMPOR DISPATCH/REALISASI, HITUNG TAYANG, KEPUTUSAN
// =========================================================================

function gsParseMinutesDiff(start, end) {
  var m1 = String(start || '').match(/^(\d{1,2}):(\d{2})/);
  var m2 = String(end || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m1 || !m2) return 0;
  var t1 = Number(m1[1]) * 60 + Number(m1[2]);
  var t2 = Number(m2[1]) * 60 + Number(m2[2]);
  return t2 >= t1 ? t2 - t1 : t2 + 1440 - t1;
}

function gsIsWorkday(isoDate) {
  var d = new Date(String(isoDate).slice(0, 10) + 'T12:00:00Z');
  var day = d.getUTCDay();
  return day >= 1 && day <= 5;
}

function gsEnumerateDates(start, end) {
  var res = [];
  if (!start || !end || start > end) return res;
  var cur = new Date(String(start).slice(0, 10) + 'T00:00:00Z');
  var lim = new Date(String(end).slice(0, 10) + 'T00:00:00Z');
  var guard = 0;
  while (cur.getTime() <= lim.getTime() && guard < 180) {
    res.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return res;
}

function gsGetAlasanNama(alasanId) {
  var rows = readSheet('AlasanPerubahan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id === alasanId) return String(rows[i].nama || alasanId);
  }
  return alasanId;
}

function handleImportDispatchChunk(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = payload.rows || [];
    var namaFile = String(payload.nama_file || 'dispatch.xlsx').trim();
    var unggahanId = String(payload.unggahan_id || '').trim();
    var totalAsli = Number(payload.baris_asli || rows.length);
    var now = nowIso();

    var allUnggahan = readSheet('UnggahanTayang');
    var unggahan = null;
    for (var i = 0; i < allUnggahan.length; i++) {
      if (allUnggahan[i].id === unggahanId) { unggahan = allUnggahan[i]; break; }
    }
    if (!unggahan) {
      unggahan = buildBaseRecord(user.username, now, {
        jenis: 'DISPATCH',
        nama_file: namaFile,
        tanggal_min: '',
        tanggal_maks: '',
        baris_asli: totalAsli,
        baris_disimpan: 0
      });
      appendRows('UnggahanTayang', [unggahan]);
    }

    var existingRows = readSheet('DataDispatch');
    var keyMap = {};
    for (var e = 0; e < existingRows.length; e++) {
      if (toBool(existingRows[e].aktif)) keyMap[existingRows[e].kunci_unik] = true;
    }

    var toInsert = [];
    var dupCount = 0;
    var tMin = String(unggahan.tanggal_min || '');
    var tMax = String(unggahan.tanggal_maks || '');
    for (var r = 0; r < rows.length; r++) {
      var src = rows[r];
      var tgl = String(src.tanggal || '').slice(0, 10);
      var bodyNorm = normalizeNomorBody(src.nomor_body_norm || src.nomor_body || '');
      var kodeDo = String(src.kode_do || '').trim();
      var kodeTrip = String(src.kode_trip || '').trim();
      var kodeRute = String(src.kode_rute || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!tgl || !bodyNorm) continue;
      var kUnik = String(src.kunci_unik || (tgl + '|' + bodyNorm + '|' + kodeDo + '|' + kodeTrip + '|' + kodeRute));
      if (keyMap[kUnik]) { dupCount++; continue; }
      keyMap[kUnik] = true;
      toInsert.push(buildBaseRecord(user.username, now, {
        kunci_unik: kUnik,
        kode_do: kodeDo,
        kode_trip: kodeTrip,
        tanggal: tgl,
        nomor_body_norm: bodyNorm,
        kode_rute: kodeRute,
        jadwal_mulai: String(src.jadwal_mulai || '').trim(),
        jadwal_selesai: String(src.jadwal_selesai || '').trim(),
        unggahan_id: unggahan.id
      }));
      if (!tMin || tgl < tMin) tMin = tgl;
      if (!tMax || tgl > tMax) tMax = tgl;
    }
    if (toInsert.length > 0) appendRows('DataDispatch', toInsert);

    unggahan.tanggal_min = tMin;
    unggahan.tanggal_maks = tMax;
    unggahan.baris_disimpan = Number(unggahan.baris_disimpan || 0) + toInsert.length;
    unggahan.baris_asli = Math.max(Number(unggahan.baris_asli || 0), totalAsli);
    unggahan.updated_at = now;
    updateRowById('UnggahanTayang', unggahan.id, unggahan);
    invalidateEntityCache('UnggahanTayang');
    invalidateEntityCache('DataDispatch');

    if (payload.is_last_chunk) {
      writeAudit(user.username, 'UnggahanTayang', unggahan.id, 'IMPORT_DISPATCH', '', namaFile + ' (' + unggahan.baris_disimpan + ' disimpan)', 'Impor data Dispatch');
    }
    return { ok: true, data: { unggahan: unggahan, saved: toInsert.length, duplicates: dupCount, added: toInsert }, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleImportRealisasiChunk(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = payload.rows || [];
    var namaFile = String(payload.nama_file || 'realisasi.xlsx').trim();
    var unggahanId = String(payload.unggahan_id || '').trim();
    var totalAsli = Number(payload.baris_asli || rows.length);
    var now = nowIso();

    var allUnggahan = readSheet('UnggahanTayang');
    var unggahan = null;
    for (var i = 0; i < allUnggahan.length; i++) {
      if (allUnggahan[i].id === unggahanId) { unggahan = allUnggahan[i]; break; }
    }
    if (!unggahan) {
      unggahan = buildBaseRecord(user.username, now, {
        jenis: 'REALISASI',
        nama_file: namaFile,
        tanggal_min: '',
        tanggal_maks: '',
        baris_asli: totalAsli,
        baris_disimpan: 0
      });
      appendRows('UnggahanTayang', [unggahan]);
    }

    var existingRows = readSheet('DataRealisasi');
    var keyMap = {};
    for (var e = 0; e < existingRows.length; e++) {
      if (toBool(existingRows[e].aktif)) {
        keyMap[
          String(existingRows[e].tanggal).slice(0, 10) + '|' +
          normalizeNomorBody(existingRows[e].nomor_body_norm) + '|' +
          String(existingRows[e].kode_rute || '').trim().toUpperCase().replace(/\s+/g, '')
        ] = true;
      }
    }

    var toInsert = [];
    var dupCount = 0;
    var tMin = String(unggahan.tanggal_min || '');
    var tMax = String(unggahan.tanggal_maks || '');
    for (var r = 0; r < rows.length; r++) {
      var src = rows[r];
      var tgl = String(src.tanggal || '').slice(0, 10);
      var bodyNorm = normalizeNomorBody(src.nomor_body_norm || src.nomor_body || '');
      var kodeRute = String(src.kode_rute || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!tgl || !bodyNorm) continue;
      var k = tgl + '|' + bodyNorm + '|' + kodeRute;
      if (keyMap[k]) { dupCount++; continue; }
      keyMap[k] = true;
      toInsert.push(buildBaseRecord(user.username, now, {
        tanggal: tgl,
        nomor_body_norm: bodyNorm,
        kode_rute: kodeRute,
        kode_kontrak_renops: String(src.kode_kontrak_renops || '').trim(),
        layanan: String(src.layanan || '').trim(),
        unggahan_id: unggahan.id
      }));
      if (!tMin || tgl < tMin) tMin = tgl;
      if (!tMax || tgl > tMax) tMax = tgl;
    }
    if (toInsert.length > 0) appendRows('DataRealisasi', toInsert);

    unggahan.tanggal_min = tMin;
    unggahan.tanggal_maks = tMax;
    unggahan.baris_disimpan = Number(unggahan.baris_disimpan || 0) + toInsert.length;
    unggahan.baris_asli = Math.max(Number(unggahan.baris_asli || 0), totalAsli);
    unggahan.updated_at = now;
    updateRowById('UnggahanTayang', unggahan.id, unggahan);
    invalidateEntityCache('UnggahanTayang');
    invalidateEntityCache('DataRealisasi');

    if (payload.is_last_chunk) {
      writeAudit(user.username, 'UnggahanTayang', unggahan.id, 'IMPORT_REALISASI', '', namaFile + ' (' + unggahan.baris_disimpan + ' disimpan)', 'Impor data Realisasi');
    }
    return { ok: true, data: { unggahan: unggahan, saved: toInsert.length, duplicates: dupCount, added: toInsert }, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleRecalculateTayang(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var now = nowIso();
    var today = now.slice(0, 10);
    var disp = readSheet('DataDispatch').filter(function (d) { return toBool(d.aktif); });
    var real = readSheet('DataRealisasi').filter(function (r) { return toBool(r.aktif); });
    var allDates = [];
    for (var i = 0; i < disp.length; i++) allDates.push(String(disp[i].tanggal).slice(0, 10));
    for (var j = 0; j < real.length; j++) allDates.push(String(real[j].tanggal).slice(0, 10));
    allDates.sort();
    var minDataDate = String(payload.tanggal_min || allDates[0] || '');
    var maxDataDate = String(payload.tanggal_maks || allDates[allDates.length - 1] || today);

    var armada = readSheet('Armada');
    var rute = readSheet('Rute');
    var bos = readSheet('BarisOrder');
    var units = readSheet('UnitMedia').filter(function (u) { return toBool(u.aktif); });
    var existingTayang = readSheet('TayangHarian').filter(function (t) { return toBool(t.aktif); });

    var armadaMap = {};
    for (var ai = 0; ai < armada.length; ai++) armadaMap[armada[ai].id] = armada[ai];
    var ruteMap = {};
    for (var ri = 0; ri < rute.length; ri++) ruteMap[rute[ri].id] = rute[ri];
    var boMap = {};
    for (var bi = 0; bi < bos.length; bi++) boMap[bos[bi].id] = bos[bi];

    function normRute(v) {
      return String(v || '').trim().toUpperCase().replace(/\s+/g, '');
    }

    // Indeks utama 3 kunci: tanggal | nomor_body_norm | kode_rute
    var dispByExactKey = {};
    // Indeks sekunder (tanggal | nomor_body_norm) khusus untuk mendeteksi RUTE_BERBEDA
    var dispByBodyDate = {};
    for (var di = 0; di < disp.length; di++) {
      var dDt = String(disp[di].tanggal || '').slice(0, 10);
      var dBn = normalizeNomorBody(disp[di].nomor_body_norm);
      var dRt = normRute(disp[di].kode_rute);
      var dek = dDt + '|' + dBn + '|' + dRt;
      var dbk = dDt + '|' + dBn;
      if (!dispByExactKey[dek]) dispByExactKey[dek] = [];
      dispByExactKey[dek].push(disp[di]);
      if (!dispByBodyDate[dbk]) dispByBodyDate[dbk] = [];
      dispByBodyDate[dbk].push(disp[di]);
    }
    var realByExactKey = {};
    var realByBodyDate = {};
    for (var rj = 0; rj < real.length; rj++) {
      var rDt = String(real[rj].tanggal || '').slice(0, 10);
      var rBn = normalizeNomorBody(real[rj].nomor_body_norm);
      var rRt = normRute(real[rj].kode_rute);
      var rek = rDt + '|' + rBn + '|' + rRt;
      var rbk = rDt + '|' + rBn;
      if (!realByExactKey[rek]) realByExactKey[rek] = [];
      realByExactKey[rek].push(real[rj]);
      if (!realByBodyDate[rbk]) realByBodyDate[rbk] = [];
      realByBodyDate[rbk].push(real[rj]);
    }
    var existingMap = {};
    for (var ti = 0; ti < existingTayang.length; ti++) {
      existingMap[existingTayang[ti].unit_media_id + '|' + existingTayang[ti].tanggal] = existingTayang[ti];
    }

    var toInsert = [];
    var updatedCount = 0;
    for (var ui = 0; ui < units.length; ui++) {
      var um = units[ui];
      if (!um.tanggal_mulai_tayang) continue;
      if (['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'].indexOf(um.status) === -1) continue;
      var bo = boMap[um.baris_order_id];
      var bus = armadaMap[um.armada_id];
      var rt = bo ? ruteMap[bo.rute_id] : null;
      if (!bo || !bus || !rt) continue;

      var busNorm = normalizeNomorBody(bus.nomor_body_norm || bus.nomor_body);
      var expRute = normRute(rt.kode_rute);
      var startD = minDataDate && um.tanggal_mulai_tayang > minDataDate ? um.tanggal_mulai_tayang : (minDataDate || um.tanggal_mulai_tayang);
      var endD = um.tanggal_akhir_hitung && um.tanggal_akhir_hitung < maxDataDate ? um.tanggal_akhir_hitung : maxDataDate;
      var dates = gsEnumerateDates(startD, endD);

      for (var dIdx = 0; dIdx < dates.length; dIdx++) {
        var dt = dates[dIdx];
        if (dt < um.tanggal_mulai_tayang) continue;
        if (um.tanggal_akhir_hitung && dt > um.tanggal_akhir_hitung) continue;
        if (bo.pola_hari === 'HARI_KERJA' && !gsIsWorkday(dt)) continue;

        var exactKey = dt + '|' + busNorm + '|' + expRute;
        var bodyDateKey = dt + '|' + busNorm;
        var dMatched = dispByExactKey[exactKey] || [];
        var rMatched = realByExactKey[exactKey] || [];
        var dAny = dispByBodyDate[bodyDateKey] || [];
        var rAny = realByBodyDate[bodyDateKey] || [];

        var otherSet = {};
        var otherArr = [];
        for (var x = 0; x < dAny.length; x++) {
          var c1 = normRute(dAny[x].kode_rute);
          if (c1 && c1 !== expRute && !otherSet[c1]) { otherSet[c1] = true; otherArr.push(c1); }
        }
        for (var y = 0; y < rAny.length; y++) {
          var c2 = normRute(rAny[y].kode_rute);
          if (c2 && c2 !== expRute && !otherSet[c2]) { otherSet[c2] = true; otherArr.push(c2); }
        }

        var sumber = 'KOSONG';
        var anomali = 'TIDAK_MUNCUL';
        var tripCount = 0;
        var durasi = 0;
        var ruteLain = otherArr.join(', ');

        if (dMatched.length > 0 || rMatched.length > 0) {
          // Match tepat 3 kunci: tanggal + nomor_body_norm + kode_rute
          sumber = (dMatched.length > 0 && rMatched.length > 0) ? 'KEDUANYA' : (dMatched.length > 0 ? 'DISPATCH' : 'REALISASI');
          tripCount = dMatched.length > 0 ? dMatched.length : rMatched.length;
          for (var dm = 0; dm < dMatched.length; dm++) durasi += gsParseMinutesDiff(dMatched[dm].jadwal_mulai, dMatched[dm].jadwal_selesai);
          anomali = dMatched.length > 0 ? 'NORMAL' : 'HANYA_REALISASI';
        } else if (dAny.length > 0 || rAny.length > 0) {
          // Bus beroperasi pada tanggal tersebut tetapi tidak ada pada kode rute order
          sumber = (dAny.length > 0 && rAny.length > 0) ? 'KEDUANYA' : (dAny.length > 0 ? 'DISPATCH' : 'REALISASI');
          tripCount = dAny.length > 0 ? dAny.length : rAny.length;
          for (var da = 0; da < dAny.length; da++) durasi += gsParseMinutesDiff(dAny[da].jadwal_mulai, dAny[da].jadwal_selesai);
          anomali = 'RUTE_BERBEDA';
        }

        var ex = existingMap[um.id + '|' + dt];
        if (ex) {
          if (ex.status === 'DRAFT') {
            ex.sumber = sumber;
            ex.jumlah_trip = tripCount;
            ex.durasi_menit = durasi;
            ex.rute_lain = ruteLain;
            ex.anomali = anomali;
            ex.updated_at = now;
            updateRowById('TayangHarian', ex.id, ex);
            updatedCount++;
          }
        } else {
          var newRec = buildBaseRecord(user.username, now, {
            unit_media_id: um.id,
            tanggal: dt,
            sumber: sumber,
            jumlah_trip: tripCount,
            durasi_menit: durasi,
            rute_lain: ruteLain,
            anomali: anomali,
            status: 'DRAFT',
            alasan_id: '',
            catatan: '',
            diverifikasi_oleh: '',
            tanggal_verifikasi: ''
          });
          toInsert.push(newRec);
          existingMap[um.id + '|' + dt] = newRec;
        }
      }
    }
    if (toInsert.length > 0) appendRows('TayangHarian', toInsert);
    invalidateEntityCache('TayangHarian');
    writeAudit(user.username, 'TayangHarian', 'BATCH', 'RECALCULATE', '', 'Baru: ' + toInsert.length + ', Update: ' + updatedCount, 'Hitung ulang tayang otomatis');
    return {
      ok: true,
      data: {
        created: toInsert.length,
        updated: updatedCount,
        tayangHarian: readSheet('TayangHarian').filter(function (t) { return toBool(t.aktif); }),
        unitMedia: readSheet('UnitMedia').filter(function (u) { return toBool(u.aktif); })
      },
      error: null
    };
  } finally {
    lock.releaseLock();
  }
}

function handleSaveTayangHasilBatch(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var results = payload.results || [];
    var logs = payload.logs || [];
    var now = nowIso();
    var today = todayWIB();

    var logInserts = [];
    for (var li = 0; li < logs.length; li++) {
      var lg = logs[li];
      var jenis = String(lg.jenis || 'DISPATCH').toUpperCase() === 'REALISASI' ? 'REALISASI' : 'DISPATCH';
      logInserts.push(buildBaseRecord(user.username, now, {
        jenis: jenis,
        nama_file: String(lg.nama_file || jenis.toLowerCase() + '.xlsx').trim(),
        tanggal_min: String(lg.tanggal_min || '').slice(0, 10),
        tanggal_maks: String(lg.tanggal_maks || '').slice(0, 10),
        baris_asli: Number(lg.baris_asli || 0),
        baris_disimpan: Number(lg.baris_disimpan || results.length)
      }));
    }
    if (logInserts.length > 0) appendRows('UnggahanTayang', logInserts);

    var rawTayang = readSheetRaw('TayangHarian');
    var existingMap = {};
    for (var ei = 0; ei < rawTayang.length; ei++) {
      var er = rawTayang[ei];
      if (!toBool(er.aktif)) continue;
      existingMap[er.unit_media_id + '|' + String(er.tanggal).slice(0, 10)] = er;
    }

    var toInsert = [];
    var updatedCount = 0;
    var skippedLocked = 0;
    var touchedUnitIds = {};

    for (var ri = 0; ri < results.length; ri++) {
      var src = results[ri];
      var umId = String(src.unit_media_id || '');
      var dt = String(src.tanggal || '').slice(0, 10);
      if (!umId || !dt) continue;
      touchedUnitIds[umId] = true;

      var key = umId + '|' + dt;
      var ex = existingMap[key];
      if (ex) {
        if (ex.status === 'TERVERIFIKASI' || ex.status === 'DITAHAN') {
          skippedLocked++;
          continue;
        }
        ex.sumber = String(src.sumber || 'KOSONG').toUpperCase();
        ex.jumlah_trip = Number(src.jumlah_trip || 0);
        ex.durasi_menit = Number(src.durasi_menit || 0);
        ex.rute_lain = String(src.rute_lain || '').trim();
        ex.anomali = String(src.anomali || 'TIDAK_MUNCUL').toUpperCase();
        ex.updated_at = now;
        updatedCount++;
      } else {
        var newRec = buildBaseRecord(user.username, now, {
          unit_media_id: umId,
          tanggal: dt,
          sumber: String(src.sumber || 'KOSONG').toUpperCase(),
          jumlah_trip: Number(src.jumlah_trip || 0),
          durasi_menit: Number(src.durasi_menit || 0),
          rute_lain: String(src.rute_lain || '').trim(),
          anomali: String(src.anomali || 'TIDAK_MUNCUL').toUpperCase(),
          status: 'DRAFT',
          alasan_id: '',
          catatan: '',
          diverifikasi_oleh: '',
          tanggal_verifikasi: ''
        });
        toInsert.push(newRec);
        existingMap[key] = newRec;
      }
    }
    var combinedTayang = rawTayang.concat(toInsert);
    if (updatedCount > 0) {
      writeAllRows('TayangHarian', combinedTayang);
    } else if (toInsert.length > 0) {
      appendRows('TayangHarian', toInsert);
    }

    var allTayang = combinedTayang.filter(function (t) { return toBool(t.aktif); });
    var verifiedByUnit = {};
    for (var vi = 0; vi < allTayang.length; vi++) {
      if (allTayang[vi].status === 'TERVERIFIKASI') {
        var uKey = allTayang[vi].unit_media_id;
        verifiedByUnit[uKey] = (verifiedByUnit[uKey] || 0) + 1;
      }
    }
    var bos = readSheetRaw('BarisOrder');
    var boMap = {};
    for (var bi = 0; bi < bos.length; bi++) boMap[bos[bi].id] = bos[bi];
    var rawUnits = readSheetRaw('UnitMedia');
    var unitChanged = false;
    for (var ui = 0; ui < rawUnits.length; ui++) {
      var um = rawUnits[ui];
      if (!toBool(um.aktif) || !touchedUnitIds[um.id] || um.status !== 'AKTIF') continue;
      var bo = boMap[um.baris_order_id];
      if (!bo) continue;
      var target = Number(um.target_tayang || bo.target_tayang || 0);
      var vCount = verifiedByUnit[um.id] || 0;
      var effectiveEnd = String(um.tanggal_akhir_hitung || bo.tanggal_akhir || '').slice(0, 10);
      if ((target > 0 && vCount >= target) || (effectiveEnd && today > effectiveEnd)) {
        um.status = 'MENUNGGU_KEPUTUSAN';
        um.updated_at = now;
        unitChanged = true;
      }
    }
    if (unitChanged) writeAllRows('UnitMedia', rawUnits);

    invalidateEntityCache('UnggahanTayang');
    invalidateEntityCache('TayangHarian');
    if (unitChanged) invalidateEntityCache('UnitMedia');
    writeAudit(user.username, 'TayangHarian', 'BATCH', 'SAVE_HASIL_RINGKAS', '', 'Baru: ' + toInsert.length + ', Update: ' + updatedCount + ', Terkunci: ' + skippedLocked, 'Simpan hasil verifikasi tanpa data mentah');

    return {
      ok: true,
      data: {
        created: toInsert.length,
        updated: updatedCount,
        skippedLocked: skippedLocked,
        unggahanTayang: readSheet('UnggahanTayang').filter(function (u) { return toBool(u.aktif); }),
        tayangHarian: allTayang,
        unitMedia: rawUnits.filter(function (u) { return toBool(u.aktif); })
      },
      error: null
    };
  } finally {
    lock.releaseLock();
  }
}

function handleVerifyTayangBatch(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var mode = String(payload.mode || 'IDS');
    var ids = payload.ids || [];
    var idMap = {};
    for (var i = 0; i < ids.length; i++) idMap[ids[i]] = true;
    var now = nowIso();
    var today = todayWIB();
    var rawRows = readSheetRaw('TayangHarian');
    var updated = [];
    var touchedUnitIds = {};
    for (var r = 0; r < rawRows.length; r++) {
      var row = rawRows[r];
      if (!toBool(row.aktif)) continue;
      var match = mode === 'ALL_NORMAL'
        ? (row.status === 'DRAFT' && row.anomali === 'NORMAL')
        : (!!idMap[row.id] && row.status !== 'TERVERIFIKASI');
      if (match) {
        row.status = 'TERVERIFIKASI';
        row.diverifikasi_oleh = user.nama;
        row.tanggal_verifikasi = now;
        row.updated_at = now;
        updated.push(row);
        touchedUnitIds[row.unit_media_id] = true;
      }
    }
    if (updated.length > 0) writeAllRows('TayangHarian', rawRows);

    // Evaluasi status unit -> MENUNGGU_KEPUTUSAN bila target terpenuhi atau melewati tanggal akhir
    var updatedUnits = [];
    if (updated.length > 0) {
      var verifiedByUnit = {};
      for (var vi = 0; vi < rawRows.length; vi++) {
        if (toBool(rawRows[vi].aktif) && rawRows[vi].status === 'TERVERIFIKASI') {
          verifiedByUnit[rawRows[vi].unit_media_id] = (verifiedByUnit[rawRows[vi].unit_media_id] || 0) + 1;
        }
      }
      var bos = readSheetRaw('BarisOrder');
      var boMap = {};
      for (var bi = 0; bi < bos.length; bi++) boMap[bos[bi].id] = bos[bi];
      var rawUnits = readSheetRaw('UnitMedia');
      for (var ui = 0; ui < rawUnits.length; ui++) {
        var um = rawUnits[ui];
        if (!toBool(um.aktif) || !touchedUnitIds[um.id] || um.status !== 'AKTIF') continue;
        var bo = boMap[um.baris_order_id];
        if (!bo) continue;
        var target = Number(um.target_tayang || bo.target_tayang || 0);
        var vCount = verifiedByUnit[um.id] || 0;
        var effectiveEnd = String(um.tanggal_akhir_hitung || bo.tanggal_akhir || '').slice(0, 10);
        if ((target > 0 && vCount >= target) || (effectiveEnd && today > effectiveEnd)) {
          um.status = 'MENUNGGU_KEPUTUSAN';
          um.updated_at = now;
          updatedUnits.push(um);
        }
      }
      if (updatedUnits.length > 0) {
        writeAllRows('UnitMedia', rawUnits);
        invalidateEntityCache('UnitMedia');
      }
    }

    invalidateEntityCache('TayangHarian');
    writeAudit(user.username, 'TayangHarian', 'BATCH', 'VERIFY', '', updated.length + ' baris diverifikasi', mode === 'ALL_NORMAL' ? 'Setujui semua normal' : 'Verifikasi tayang');
    return { ok: true, data: { updated: updated, unitMedia: updatedUnits }, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleHoldTayang(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var id = String(payload.id || '');
    var alasanId = String(payload.alasan_id || '');
    var catatan = String(payload.catatan || '').trim();
    if (!alasanId) throw new Error('Alasan penahanan tayang (TAHAN_TAYANG) wajib dipilih.');
    var rows = readSheetRaw('TayangHarian');
    var row = null;
    for (var i = 0; i < rows.length; i++) { if (rows[i].id === id) { row = rows[i]; break; } }
    if (!row) throw new Error('Data tayang harian tidak ditemukan.');
    var oldStatus = row.status;
    var now = nowIso();
    row.status = 'DITAHAN';
    row.alasan_id = alasanId;
    row.catatan = catatan;
    row.diverifikasi_oleh = user.nama;
    row.tanggal_verifikasi = now;
    row.updated_at = now;
    updateRowById('TayangHarian', row.id, row);
    invalidateEntityCache('TayangHarian');
    writeAudit(user.username, 'TayangHarian', row.id, 'TAHAN_TAYANG', oldStatus, 'DITAHAN', gsGetAlasanNama(alasanId) + (catatan ? ' · ' + catatan : ''));
    return { ok: true, data: row, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleUnholdTayang(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var id = String(payload.id || '');
    var rows = readSheetRaw('TayangHarian');
    var row = null;
    for (var i = 0; i < rows.length; i++) { if (rows[i].id === id) { row = rows[i]; break; } }
    if (!row) throw new Error('Data tayang harian tidak ditemukan.');
    var oldStatus = row.status;
    row.status = 'DRAFT';
    row.updated_at = nowIso();
    updateRowById('TayangHarian', row.id, row);
    invalidateEntityCache('TayangHarian');
    writeAudit(user.username, 'TayangHarian', row.id, 'LEPAS_TAHAN', oldStatus, 'DRAFT', 'Dikembalikan ke antrean verifikasi');
    return { ok: true, data: row, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleExtendUnitMedia(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var umId = String(payload.unit_media_id || '');
    var tambahanRaw = Number(payload.tambahan);
    if (!isFinite(tambahanRaw) || Math.floor(tambahanRaw) !== tambahanRaw || tambahanRaw < 1) {
      throw new Error('Tambahan hari perpanjangan harus berupa angka bulat minimal 1.');
    }
    var tambahan = tambahanRaw;
    var alasanId = String(payload.alasan_id || '');
    var catatan = String(payload.catatan || '').trim();
    if (!alasanId) throw new Error('Alasan perpanjangan (PERPANJANG) wajib dipilih.');
    var units = readSheetRaw('UnitMedia');
    var um = null;
    for (var i = 0; i < units.length; i++) { if (toBool(units[i].aktif) && units[i].id === umId) { um = units[i]; break; } }
    if (!um) throw new Error('UnitMedia tidak ditemukan.');
    if (['DILEPAS', 'DIGANTI', 'DIBATALKAN'].indexOf(String(um.status || '')) !== -1) {
      throw new Error('UnitMedia berstatus ' + um.status + ' tidak dapat diperpanjang.');
    }
    var now = nowIso();
    var bo = getRowById('BarisOrder', um.baris_order_id);
    var targetLama = Number(um.target_tayang || (bo ? bo.target_tayang : 0) || 0);
    var targetBaru = targetLama + tambahan;
    um.target_tayang = targetBaru;
    if (um.status === 'MENUNGGU_KEPUTUSAN') um.status = 'AKTIF';
    um.updated_at = now;
    updateRowById('UnitMedia', um.id, um);
    var rec = buildBaseRecord(user.username, now, {
      unit_media_id: um.id,
      tambahan: tambahan,
      target_lama: targetLama,
      target_baru: targetBaru,
      alasan_id: alasanId,
      catatan: catatan
    });
    appendRows('Perpanjangan', [rec]);
    invalidateEntityCache('UnitMedia');
    invalidateEntityCache('Perpanjangan');
    writeAudit(user.username, 'UnitMedia', um.id, 'PERPANJANG', 'Target ' + targetLama, 'Target ' + targetBaru, gsGetAlasanNama(alasanId) + (catatan ? ' · ' + catatan : ''));
    return { ok: true, data: { unitMedia: um, perpanjangan: rec }, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleStopUnitMedia(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var umId = String(payload.unit_media_id || '');
    var tgl = String(payload.tanggal_keputusan || nowIso().slice(0, 10));
    var alasanId = String(payload.alasan_id || '');
    var catatan = String(payload.catatan || '').trim();
    if (!alasanId) throw new Error('Alasan penghentian (STOP) wajib dipilih.');
    var units = readSheetRaw('UnitMedia');
    var um = null;
    for (var i = 0; i < units.length; i++) { if (toBool(units[i].aktif) && units[i].id === umId) { um = units[i]; break; } }
    if (!um) throw new Error('UnitMedia tidak ditemukan.');
    if (['DILEPAS', 'DIGANTI', 'DIBATALKAN', 'DIJADWALKAN_LEPAS'].indexOf(String(um.status || '')) !== -1) {
      throw new Error('UnitMedia berstatus ' + um.status + ' tidak dapat dihentikan.');
    }
    var now = nowIso();
    var oldStatus = um.status;
    um.status = 'DIJADWALKAN_LEPAS';
    um.tanggal_akhir_hitung = tgl;
    um.updated_at = now;
    updateRowById('UnitMedia', um.id, um);
    var rec = buildBaseRecord(user.username, now, {
      unit_media_id: um.id,
      tanggal_keputusan: tgl,
      alasan_id: alasanId,
      catatan: catatan
    });
    appendRows('KeputusanStop', [rec]);
    invalidateEntityCache('UnitMedia');
    invalidateEntityCache('KeputusanStop');
    writeAudit(user.username, 'UnitMedia', um.id, 'STOP', oldStatus, 'DIJADWALKAN_LEPAS', gsGetAlasanNama(alasanId) + (catatan ? ' · ' + catatan : ''));
    return { ok: true, data: { unitMedia: um, keputusanStop: rec }, error: null };
  } finally {
    lock.releaseLock();
  }
}

function handleReplaceActiveUnitMedia(user, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var umId = String(payload.unit_media_id || '');
    var newArmadaId = String(payload.armada_id_baru || '');
    var tgl = String(payload.tanggal_penggantian || nowIso().slice(0, 10));
    var alasanId = String(payload.alasan_id || '');
    var catatan = String(payload.catatan || '').trim();
    var buatTugas = !!payload.buat_tugas;
    var depoPoolId = String(payload.depo_pool_id || '');
    if (!alasanId) throw new Error('Alasan penggantian bus aktif (GANTI_BUS) wajib dipilih.');

    var units = readSheetRaw('UnitMedia');
    var umLama = null;
    for (var i = 0; i < units.length; i++) { if (toBool(units[i].aktif) && units[i].id === umId) { umLama = units[i]; break; } }
    if (!umLama) throw new Error('UnitMedia lama tidak ditemukan.');
    if (['AKTIF', 'MENUNGGU_KEPUTUSAN'].indexOf(umLama.status) === -1) {
      throw new Error('Hanya unit berstatus AKTIF atau MENUNGGU_KEPUTUSAN yang dapat diganti melalui fitur ini.');
    }
    if (!newArmadaId || newArmadaId === umLama.armada_id) throw new Error('Pilih nomor body pengganti yang berbeda.');

    var bo = getRowById('BarisOrder', umLama.baris_order_id);
    if (!bo || !toBool(bo.aktif)) throw new Error('Baris order induk tidak ditemukan.');
    var ord = bo.order_id ? getRowById('Order', bo.order_id) : null;
    if (!ord || !toBool(ord.aktif)) throw new Error('Order kontrak induk tidak ditemukan.');
    if (!isOrderOpenStatus(ord.status)) {
      throw new Error('Tidak dapat mengganti bus karena order kontrak sudah berstatus ' + ord.status + '.');
    }

    // Cek bentrok media eksklusif pada nomor body pengganti
    var mediaRow = getRowById('Media', umLama.media_id);
    if (mediaRow && toBool(mediaRow.eksklusif)) {
      var occupiedStatuses = ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN', 'AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'];
      var hasConflict = units.some(function (u) {
        return toBool(u.aktif) &&
          u.armada_id === newArmadaId &&
          u.media_id === umLama.media_id &&
          occupiedStatuses.indexOf(u.status) !== -1;
      });
      if (hasConflict) {
        throw new Error('Nomor body pengganti sudah memakai media eksklusif "' + mediaRow.nama + '" yang masih aktif.');
      }
    }

    var tayangRows = readSheetRaw('TayangHarian').filter(function (t) {
      return toBool(t.aktif) && t.unit_media_id === umLama.id && t.status === 'TERVERIFIKASI';
    });
    var targetAwal = Number(umLama.target_tayang || (bo ? bo.target_tayang : 0) || 0);
    var sisa = targetAwal > 0 ? Math.max(1, targetAwal - tayangRows.length) : 0;
    var now = nowIso();

    umLama.status = 'DIGANTI';
    umLama.tanggal_akhir_hitung = tgl;
    umLama.updated_at = now;
    updateRowById('UnitMedia', umLama.id, umLama);

    var umBaru = buildBaseRecord(user.username, now, {
      baris_order_id: umLama.baris_order_id,
      armada_id: newArmadaId,
      media_id: umLama.media_id,
      status: 'DIJADWALKAN_PASANG',
      target_tayang: targetAwal > 0 ? sisa : '',
      tanggal_mulai_tayang: '',
      tanggal_akhir_hitung: '',
      induk_unit_id: umLama.id,
      status_nobody: 'DIUSULKAN'
    });
    appendRows('UnitMedia', [umBaru]);
    units.push(umBaru);

    var gantiRec = buildBaseRecord(user.username, now, {
      unit_lama_id: umLama.id,
      unit_baru_id: umBaru.id,
      tanggal_penggantian: tgl,
      sisa_dipindah: sisa,
      alasan_id: alasanId,
      catatan: catatan
    });
    appendRows('Penggantian', [gantiRec]);

    var createdTugas = [];
    if (buatTugas && depoPoolId) {
      var tPasang = buildBaseRecord(user.username, now, {
        jenis: 'PEMASANGAN',
        baris_order_id: umBaru.baris_order_id,
        armada_id: newArmadaId,
        petugas_id: '',
        tanggal_jadwal: tgl,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN'
      });
      appendRows('Tugas', [tPasang]);
      createdTugas.push(tPasang);
      invalidateEntityCache('Tugas');
    }

    invalidateEntityCache('UnitMedia');
    invalidateEntityCache('Penggantian');
    var updatedOrder = syncOrderStatusByBaris(umLama.baris_order_id, units, now, user.username, 'Ganti bus aktif');
    writeAudit(user.username, 'UnitMedia', umLama.id, 'GANTI_BUS_AKTIF', umLama.armada_id, newArmadaId + ' (sisa ' + sisa + ')', gsGetAlasanNama(alasanId) + (catatan ? ' · ' + catatan : ''));
    var umBaruResp = {
      id: umBaru.id,
      created_at: umBaru.created_at,
      updated_at: umBaru.updated_at,
      created_by: umBaru.created_by,
      aktif: true,
      baris_order_id: umBaru.baris_order_id,
      armada_id: umBaru.armada_id,
      media_id: umBaru.media_id,
      status: umBaru.status,
      target_tayang: targetAwal > 0 ? sisa : null,
      tanggal_mulai_tayang: umBaru.tanggal_mulai_tayang,
      tanggal_akhir_hitung: umBaru.tanggal_akhir_hitung,
      induk_unit_id: umBaru.induk_unit_id,
      status_nobody: umBaru.status_nobody
    };
    return {
      ok: true,
      data: {
        unitLama: umLama,
        unitBaru: umBaruResp,
        penggantian: gantiRec,
        createdTugas: createdTugas,
        order: updatedOrder
      },
      error: null
    };
  } finally {
    lock.releaseLock();
  }
}

function handleReplaceBrandUnitMedia(user, payload) {
  var umId = String(payload.unit_media_id || '').trim();
  var brandBaru = String(payload.brand_baru || '').trim();
  var tglJadwal = String(payload.tanggal_jadwal || nowIso().slice(0, 10)).slice(0, 10);
  var alasanId = String(payload.alasan_id || '').trim();
  var catatan = String(payload.catatan || '').trim();
  var buatTugas = payload.buat_tugas !== false;
  var depoPoolId = String(payload.depo_pool_id || '').trim();
  var petugasId = String(payload.petugas_id || '').trim();
  var targetRaw = payload.target_tayang_baru;
  var hasTarget = targetRaw !== '' && targetRaw !== null && targetRaw !== undefined;
  var targetBaruNum = hasTarget ? Number(targetRaw) : null;

  if (!umId) return { ok: false, data: null, error: 'Unit media wajib dipilih.' };
  if (!brandBaru) return { ok: false, data: null, error: 'Nama brand / iklan baru wajib diisi.' };
  if (!alasanId) return { ok: false, data: null, error: 'Alasan ganti iklan wajib dipilih.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglJadwal)) {
    return { ok: false, data: null, error: 'Tanggal jadwal copot-pasang tidak valid.' };
  }
  if (hasTarget && (!isFinite(targetBaruNum) || Math.floor(targetBaruNum) !== targetBaruNum || targetBaruNum < 1)) {
    return { ok: false, data: null, error: 'Target tayang baru harus berupa angka bulat minimal 1 (atau kosongkan untuk order periode).' };
  }
  if (buatTugas && !depoPoolId) {
    return { ok: false, data: null, error: 'Pilih Depo / Pool untuk tugas copot-pasang otomatis.' };
  }

  return withScriptLock(function () {
    var units = readSheetRaw('UnitMedia');
    var umLama = null;
    for (var i = 0; i < units.length; i++) {
      if (toBool(units[i].aktif) && units[i].id === umId) { umLama = units[i]; break; }
    }
    if (!umLama) return { ok: false, data: null, error: 'UnitMedia tidak ditemukan.' };
    if (['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN'].indexOf(String(umLama.status || '')) === -1) {
      return { ok: false, data: null, error: 'Hanya unit berstatus AKTIF, MENUNGGU_KEPUTUSAN, atau MENUNGGU_PELEPASAN yang dapat diganti iklannya.' };
    }

    var boLama = getRowById('BarisOrder', umLama.baris_order_id);
    if (!boLama || !toBool(boLama.aktif)) {
      return { ok: false, data: null, error: 'Baris order kontrak tidak ditemukan.' };
    }
    var ord = boLama.order_id ? getRowById('Order', boLama.order_id) : null;
    if (!ord || !toBool(ord.aktif)) {
      return { ok: false, data: null, error: 'Order kontrak induk tidak ditemukan.' };
    }
    if (!isOrderOpenStatus(ord.status)) {
      return { ok: false, data: null, error: 'Tidak dapat ganti iklan karena order kontrak sudah berstatus ' + ord.status + '.' };
    }

    var existingTugas = readSheetRaw('Tugas');
    if (buatTugas) {
      var dupLepas = existingTugas.some(function (t) {
        return toBool(t.aktif) &&
          t.jenis === 'PELEPASAN' &&
          t.baris_order_id === boLama.id &&
          t.armada_id === umLama.armada_id &&
          ['DISETUJUI', 'DIBATALKAN'].indexOf(t.status) === -1;
      });
      if (dupLepas) {
        return { ok: false, data: null, error: 'Bus ini sudah memiliki tugas PELEPASAN aktif untuk iklan lama.' };
      }
    }

    var now = nowIso();
    var oldStatus = String(umLama.status || '');
    umLama.status = 'DIJADWALKAN_LEPAS';
    umLama.tanggal_akhir_hitung = tglJadwal;
    umLama.updated_at = now;
    updateRowById('UnitMedia', umLama.id, umLama);

    var stopNote = 'Ganti iklan ke "' + brandBaru + '"' + (catatan ? ' · ' + catatan : '');
    var stopRec = buildBaseRecord(user.username, now, {
      unit_media_id: umLama.id,
      tanggal_keputusan: tglJadwal,
      alasan_id: alasanId,
      catatan: stopNote
    });
    appendRows('KeputusanStop', [stopRec]);

    var boBaruSheet = buildBaseRecord(user.username, now, {
      order_id: boLama.order_id,
      brand: brandBaru,
      rute_id: String(boLama.rute_id || ''),
      tipe_bus_id: String(boLama.tipe_bus_id || ''),
      operator_id: String(boLama.operator_id || ''),
      jenis_bus_id: '',
      media_ids: JSON.stringify([String(umLama.media_id || '')]),
      jumlah_unit: 1,
      tanggal_awal: String(boLama.tanggal_awal || '').slice(0, 10),
      tanggal_akhir: String(boLama.tanggal_akhir || '').slice(0, 10),
      pola_hari: boLama.pola_hari === 'HARI_KERJA' ? 'HARI_KERJA' : 'SETIAP_HARI',
      target_tayang: hasTarget ? targetBaruNum : ''
    });
    appendRows('BarisOrder', [boBaruSheet]);

    var boBaruResp = {
      id: boBaruSheet.id,
      created_at: boBaruSheet.created_at,
      updated_at: boBaruSheet.updated_at,
      created_by: boBaruSheet.created_by,
      aktif: true,
      order_id: boBaruSheet.order_id,
      brand: boBaruSheet.brand,
      rute_id: boBaruSheet.rute_id,
      tipe_bus_id: boBaruSheet.tipe_bus_id,
      operator_id: boBaruSheet.operator_id,
      jenis_bus_id: '',
      media_ids: [String(umLama.media_id || '')],
      jumlah_unit: 1,
      tanggal_awal: boBaruSheet.tanggal_awal,
      tanggal_akhir: boBaruSheet.tanggal_akhir,
      pola_hari: boBaruSheet.pola_hari,
      target_tayang: hasTarget ? targetBaruNum : null
    };

    var umBaru = buildBaseRecord(user.username, now, {
      baris_order_id: boBaruSheet.id,
      armada_id: String(umLama.armada_id || ''),
      media_id: String(umLama.media_id || ''),
      status: 'DIJADWALKAN_PASANG',
      target_tayang: hasTarget ? targetBaruNum : '',
      tanggal_mulai_tayang: '',
      tanggal_akhir_hitung: '',
      induk_unit_id: umLama.id,
      status_nobody: 'TERKONFIRMASI'
    });
    appendRows('UnitMedia', [umBaru]);
    units.push(umBaru);

    var gantiRec = buildBaseRecord(user.username, now, {
      unit_lama_id: umLama.id,
      unit_baru_id: umBaru.id,
      tanggal_penggantian: tglJadwal,
      sisa_dipindah: 0,
      alasan_id: alasanId,
      catatan: 'Ganti iklan: ' + String(boLama.brand || '') + ' → ' + brandBaru + (catatan ? ' · ' + catatan : '')
    });
    appendRows('Penggantian', [gantiRec]);

    var createdTugas = [];
    if (buatTugas) {
      var tLepas = buildBaseRecord(user.username, now, {
        jenis: 'PELEPASAN',
        baris_order_id: boLama.id,
        armada_id: String(umLama.armada_id || ''),
        petugas_id: petugasId,
        tanggal_jadwal: tglJadwal,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN'
      });
      var tPasang = buildBaseRecord(user.username, now, {
        jenis: 'PEMASANGAN',
        baris_order_id: boBaruSheet.id,
        armada_id: String(umLama.armada_id || ''),
        petugas_id: petugasId,
        tanggal_jadwal: tglJadwal,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN'
      });
      appendRows('Tugas', [tLepas, tPasang]);
      createdTugas.push(tLepas, tPasang);
      invalidateEntityCache('Tugas');
    }

    invalidateEntityCache('UnitMedia');
    invalidateEntityCache('BarisOrder');
    invalidateEntityCache('KeputusanStop');
    invalidateEntityCache('Penggantian');
    var updatedOrder = syncOrderStatusByBaris(boLama.id, units, now, user.username, 'Ganti iklan berpasangan');
    writeAudit(
      user.username,
      'UnitMedia',
      umLama.id,
      'GANTI_IKLAN',
      String(boLama.brand || '') + ' (' + oldStatus + ')',
      brandBaru + (hasTarget ? ' (target ' + targetBaruNum + ')' : ' (periode)'),
      gsGetAlasanNama(alasanId) + (catatan ? ' · ' + catatan : '')
    );

    return {
      ok: true,
      data: {
        unitLama: umLama,
        unitBaru: {
          id: umBaru.id,
          created_at: umBaru.created_at,
          updated_at: umBaru.updated_at,
          created_by: umBaru.created_by,
          aktif: true,
          baris_order_id: umBaru.baris_order_id,
          armada_id: umBaru.armada_id,
          media_id: umBaru.media_id,
          status: umBaru.status,
          target_tayang: hasTarget ? targetBaruNum : null,
          tanggal_mulai_tayang: '',
          tanggal_akhir_hitung: '',
          induk_unit_id: umBaru.induk_unit_id,
          status_nobody: umBaru.status_nobody
        },
        barisOrderBaru: boBaruResp,
        keputusanStop: stopRec,
        penggantian: gantiRec,
        createdTugas: createdTugas,
        order: updatedOrder
      },
      error: null
    };
  });
}
