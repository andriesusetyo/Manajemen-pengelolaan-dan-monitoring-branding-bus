import { SECURITY_RULES } from '../config';
import type {
  ApiResponse,
  AuditLogItem,
  BarisOrder,
  BeritaAcaraRecord,
  ChecklistKerusakanItem,
  ChecklistNoteItem,
  DataDispatch,
  DataRealisasi,
  FotoKategori,
  FotoRecord,
  KeputusanStop,
  KunjunganGagal,
  MasterEntityName,
  OrderRecord,
  Penggantian,
  Perpanjangan,
  RiwayatJadwal,
  TayangAnomali,
  TayangHarian,
  Tugas,
  TugasJenis,
  UnggahanTayang,
  UnitMedia,
  UserProfile,
  UserRole,
} from '../types';
import { computeOrderStatus, isOrderOpenStatus } from './availability';
import { createInitialDemoState, type DemoState, type DemoUserRecord } from './demoData';
import { generateId, normalizeNomorBody, sha256Hex } from './utils';

// State Mode Demo disimpan murni di memori browser agar aman dan bisa direset kapan saja.
let demoState: DemoState | null = null;
let demoSessions = new Map<string, { userId: string; expiresAt: number }>();

const REFERENCE_MAP: Record<string, Array<{ table: MasterEntityName | 'orders' | 'barisOrders' | 'unitMedia'; field: string }>> = {
  Operator: [
    { table: 'Armada', field: 'operator_id' },
    { table: 'Renop', field: 'operator_id' },
    { table: 'MatriksMedia', field: 'operator_id' },
    { table: 'barisOrders', field: 'operator_id' },
  ],
  TipeBus: [
    { table: 'Armada', field: 'tipe_bus_id' },
    { table: 'Renop', field: 'tipe_bus_id' },
    { table: 'MatriksMedia', field: 'tipe_bus_id' },
    { table: 'barisOrders', field: 'tipe_bus_id' },
  ],
  JenisBus: [
    { table: 'Armada', field: 'jenis_bus_id' },
    { table: 'Renop', field: 'jenis_bus_id' },
    { table: 'MatriksMedia', field: 'jenis_bus_id' },
  ],
  Armada: [{ table: 'unitMedia', field: 'armada_id' }],
  Rute: [
    { table: 'Renop', field: 'rute_id' },
    { table: 'barisOrders', field: 'rute_id' },
  ],
  Media: [
    { table: 'MatriksMedia', field: 'media_id' },
    { table: 'unitMedia', field: 'media_id' },
  ],
  Agency: [{ table: 'orders', field: 'agency_id' }],
};

async function ensureDemoState(): Promise<DemoState> {
  if (!demoState) {
    demoState = await createInitialDemoState();
  }
  return demoState;
}

export async function resetDemoState(): Promise<void> {
  demoState = await createInitialDemoState();
  demoSessions.clear();
}

function sanitize(u: DemoUserRecord): UserProfile {
  const { pin_hash: _ph, salt: _s, created_by: _cb, ...rest } = u;
  return { ...rest };
}

function pushAudit(
  state: DemoState,
  pengguna: string,
  entitas: string,
  record_id: string,
  aksi: string,
  nilai_lama: string,
  nilai_baru: string,
  alasan: string
) {
  const now = new Date().toISOString();
  const entry: AuditLogItem = {
    id: generateId(),
    created_at: now,
    updated_at: now,
    created_by: pengguna,
    aktif: true,
    waktu: now,
    pengguna,
    entitas,
    record_id,
    aksi,
    nilai_lama: nilai_lama.slice(0, 1200),
    nilai_baru: nilai_baru.slice(0, 1200),
    alasan,
  };
  state.auditLog.unshift(entry);
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function getDemoAuthUser(state: DemoState, token: string): DemoUserRecord | null {
  const ses = demoSessions.get(token);
  if (!ses) return null;
  if (ses.expiresAt < Date.now()) {
    demoSessions.delete(token);
    return null;
  }
  const u = state.pengguna.find((x) => x.id === ses.userId && x.aktif);
  return u || null;
}

function randomSixDigitPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function syncDemoOrderStatus(
  state: DemoState,
  orderId: string,
  username: string,
  reason: string
): OrderRecord | null {
  const ord = state.orders.find((o) => o.id === orderId && o.aktif);
  if (!ord || !isOrderOpenStatus(ord.status)) return null;
  const boIds = new Set(
    state.barisOrders.filter((b) => b.aktif && b.order_id === ord.id).map((b) => b.id)
  );
  const units = state.unitMedia.filter((u) => u.aktif && boIds.has(u.baris_order_id));
  const oldStatus = ord.status;
  const nextStatus = computeOrderStatus(oldStatus, units);
  if (nextStatus === oldStatus) return null;
  ord.status = nextStatus;
  ord.updated_at = new Date().toISOString();
  pushAudit(
    state,
    username,
    'Order',
    ord.id,
    nextStatus === 'SELESAI' ? 'AUTO_SELESAI' : 'STATUS_SYNC',
    oldStatus,
    nextStatus,
    reason
  );
  return clone(ord);
}

export async function demoDispatch<T>(
  action: string,
  token: string,
  payload: Record<string, unknown> = {}
): Promise<ApiResponse<T>> {
  const state = await ensureDemoState();

  // Simulasi latensi ringan agar state loading terasa natural
  await new Promise((r) => setTimeout(r, 90));

  if (action === 'ping') {
    return { ok: true, data: { waktu: new Date().toISOString(), mode: 'DEMO' } as T, error: null };
  }

  if (action === 'login') {
    const username = String(payload.username || '').trim().toLowerCase();
    const pin = String(payload.pin || '').trim();
    if (!username || !/^\d{6}$/.test(pin)) {
      return { ok: false, data: null, error: 'Username dan PIN 6 digit angka wajib diisi.' };
    }
    const u = state.pengguna.find((x) => x.username.toLowerCase() === username);
    if (!u || !u.aktif) {
      return { ok: false, data: null, error: 'Username atau PIN tidak sesuai.' };
    }
    if (u.terkunci_sampai) {
      const lockMs = new Date(u.terkunci_sampai).getTime();
      if (!isNaN(lockMs) && lockMs > Date.now()) {
        const sisa = Math.ceil((lockMs - Date.now()) / 60000);
        return {
          ok: false,
          data: null,
          error: `Akun terkunci sementara karena 5 kali salah PIN. Coba lagi dalam ${sisa} menit.`,
        };
      }
    }
    const hash = await sha256Hex(`${u.salt}:${pin}`);
    if (hash !== u.pin_hash) {
      u.gagal_login += 1;
      if (u.gagal_login >= SECURITY_RULES.maxFailedLogin) {
        u.terkunci_sampai = new Date(Date.now() + SECURITY_RULES.lockoutMinutes * 60000).toISOString();
        u.gagal_login = 0;
        return {
          ok: false,
          data: null,
          error: `Salah PIN 5 kali. Akun dikunci selama ${SECURITY_RULES.lockoutMinutes} menit.`,
        };
      }
      return {
        ok: false,
        data: null,
        error: `Username atau PIN tidak sesuai. Percobaan ke-${u.gagal_login} dari ${SECURITY_RULES.maxFailedLogin}.`,
      };
    }

    u.gagal_login = 0;
    u.terkunci_sampai = '';
    const newToken = generateId() + generateId();
    const expiresAt = Date.now() + SECURITY_RULES.sessionHours * 3600000;
    demoSessions.set(newToken, { userId: u.id, expiresAt });
    pushAudit(state, u.username, 'Sesi', u.id, 'LOGIN', '', 'Login berhasil (Mode Demo)', 'Autentikasi');
    return {
      ok: true,
      data: {
        token: newToken,
        berlaku_sampai: new Date(expiresAt).toISOString(),
        user: sanitize(u),
      } as T,
      error: null,
    };
  }

  const user = getDemoAuthUser(state, token);
  if (!user) {
    return { ok: false, data: null, error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' };
  }

  if (user.wajib_ganti_pin && !['logout', 'me', 'changePin'].includes(action)) {
    return { ok: false, data: null, error: 'WAJIB_GANTI_PIN: Anda harus mengganti PIN awal terlebih dahulu.' };
  }

  if (action === 'logout') {
    demoSessions.delete(token);
    pushAudit(state, user.username, 'Sesi', user.id, 'LOGOUT', '', 'Logout', 'Autentikasi');
    return { ok: true, data: { logged_out: true } as T, error: null };
  }

  if (action === 'me') {
    return { ok: true, data: sanitize(user) as T, error: null };
  }

  if (action === 'changePin') {
    const pinLama = String(payload.pin_lama || '').trim();
    const pinBaru = String(payload.pin_baru || '').trim();
    if (!/^\d{6}$/.test(pinBaru)) {
      return { ok: false, data: null, error: 'PIN baru harus 6 digit angka.' };
    }
    const oldHash = await sha256Hex(`${user.salt}:${pinLama}`);
    if (oldHash !== user.pin_hash) {
      return { ok: false, data: null, error: 'PIN lama tidak sesuai.' };
    }
    if (pinLama === pinBaru) {
      return { ok: false, data: null, error: 'PIN baru harus berbeda dari PIN lama.' };
    }
    user.salt = generateId();
    user.pin_hash = await sha256Hex(`${user.salt}:${pinBaru}`);
    user.wajib_ganti_pin = false;
    user.updated_at = new Date().toISOString();
    pushAudit(state, user.username, 'Pengguna', user.id, 'GANTI_PIN', '', 'PIN diperbarui', 'Keamanan akun');
    return { ok: true, data: sanitize(user) as T, error: null };
  }

  if (action === 'bootstrap') {
    const visibleTugas =
      user.peran === 'PETUGAS'
        ? state.tugas.filter((t) => t.aktif && (!t.petugas_id || t.petugas_id === user.id))
        : state.tugas.filter((t) => t.aktif);
    const visibleTugasIds = new Set(visibleTugas.map((t) => t.id));
    const petugasList = state.pengguna
      .filter((u) => u.aktif && (u.peran === 'PETUGAS' || u.peran === 'ADMIN'))
      .map((u) => ({
        id: u.id,
        nama: u.nama,
        username: u.username,
        nik: u.nik,
        bidang: u.bidang,
      }));
    const isFieldOnly = user.peran === 'PETUGAS';
    const hasLegacyRawData = isFieldOnly
      ? false
      : state.dataDispatch.some((d) => d.aktif) || state.dataRealisasi.some((r) => r.aktif);
    const result: Record<string, unknown> = {
      user: sanitize(user),
      master: clone(state.master),
      setelan: clone(state.setelan),
      orders: clone(state.orders),
      barisOrders: clone(state.barisOrders),
      unitMedia: clone(state.unitMedia),
      tugas: clone(visibleTugas),
      riwayatJadwal: clone(state.riwayatJadwal.filter((r) => visibleTugasIds.has(r.tugas_id))),
      kunjunganGagal: clone(state.kunjunganGagal.filter((k) => visibleTugasIds.has(k.tugas_id))),
      foto: clone(state.foto.filter((f) => f.aktif && visibleTugasIds.has(f.tugas_id))),
      beritaAcara: clone(state.beritaAcara.filter((b) => b.aktif && visibleTugasIds.has(b.tugas_id))),
      unggahanTayang: isFieldOnly ? [] : clone(state.unggahanTayang.filter((u) => u.aktif)),
      dataDispatch: [],
      dataRealisasi: [],
      hasLegacyRawData,
      tayangHarian: isFieldOnly ? [] : clone(state.tayangHarian.filter((t) => t.aktif)),
      perpanjangan: isFieldOnly ? [] : clone(state.perpanjangan.filter((p) => p.aktif)),
      keputusanStop: isFieldOnly ? [] : clone(state.keputusanStop.filter((k) => k.aktif)),
      penggantian: isFieldOnly ? [] : clone(state.penggantian.filter((g) => g.aktif)),
      petugasList,
      lastUploadDate:
        state.unggahanTayang
          .filter((u) => u.aktif && u.tanggal_maks)
          .map((u) => u.tanggal_maks)
          .sort()
          .pop() || '',
    };
    if (user.peran === 'ADMIN') {
      result.pengguna = state.pengguna.map(sanitize);
    }
    return { ok: true, data: result as T, error: null };
  }

  // Otorisasi untuk Order, UnitMedia, dan Penjadwalan
  if (
    [
      'createOrder',
      'importOrdersBatch',
      'assignUnitMedia',
      'createTugas',
      'rescheduleTugas',
      'replacePreActiveBus',
      'cancelTugas',
      'cancelOrder',
    ].includes(action)
  ) {
    if (!['ADMIN', 'KOORDINATOR'].includes(user.peran)) {
      return { ok: false, data: null, error: 'Akses ditolak. Fitur ini khusus Admin atau Koordinator.' };
    }
  }

  if (action === 'createOrder') {
    const agencyId = String(payload.agency_id || '').trim();
    const salesId = String(payload.sales_id || '').trim();
    let picMitra = String(payload.pic_mitra || '').trim();
    const tanggalOrder = String(payload.tanggal_order || new Date().toISOString().slice(0, 10));
    const catatan = String(payload.catatan || '').trim();
    const lines = (payload.baris as Array<Record<string, unknown>>) || [];

    if (!agencyId || lines.length === 0) {
      return { ok: false, data: null, error: 'Agency dan minimal satu baris order wajib diisi.' };
    }

    if (salesId && !picMitra) {
      const sl = state.master.Sales.find((s) => s.id === salesId);
      if (sl) picMitra = sl.nama;
    }

    const prefix = state.setelan.find((s) => s.kunci === 'prefix_order')?.nilai || 'BRD';
    const year = tanggalOrder.slice(0, 4) || String(new Date().getFullYear());
    const tag = `${prefix}-${year}-`;
    const maxSeq = state.orders.reduce((max, o) => {
      const no = String(o.no_order || '').toUpperCase();
      if (!no.startsWith(tag.toUpperCase())) return max;
      const n = parseInt(no.slice(tag.length), 10);
      return !isNaN(n) && n > max ? n : max;
    }, 0);
    const noOrder = `${tag}${String(maxSeq + 1).padStart(4, '0')}`;
    const now = new Date().toISOString();

    const order: OrderRecord = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      no_order: noOrder,
      tanggal_order: tanggalOrder,
      agency_id: agencyId,
      sales_id: salesId || undefined,
      pic_mitra: picMitra,
      catatan,
      status: 'PERSIAPAN',
    };
    state.orders.unshift(order);

    const newBaris: BarisOrder[] = [];
    const newUnits: UnitMedia[] = [];

    for (const ln of lines) {
      const brand = String(ln.brand || '').trim();
      const ruteId = String(ln.rute_id || '');
      const tipeBusId = String(ln.tipe_bus_id || '').trim();
      const operatorId = String(ln.operator_id || '').trim();
      const mediaIds = Array.isArray(ln.media_ids) ? (ln.media_ids as string[]) : [];
      const jumlahUnit = Math.max(1, Number(ln.jumlah_unit || 1));
      const tanggalAwal = String(ln.tanggal_awal || '');
      const tanggalAkhir = String(ln.tanggal_akhir || '');
      const polaHari = ln.pola_hari === 'HARI_KERJA' ? 'HARI_KERJA' : 'SETIAP_HARI';
      const targetRaw = ln.target_tayang;
      const targetTayang =
        targetRaw === '' || targetRaw === null || targetRaw === undefined
          ? null
          : Math.max(1, Number(targetRaw));
      const selectedArmadaIds = Array.isArray(ln.armada_ids) ? (ln.armada_ids as string[]) : [];

      if (!brand || !ruteId || !tipeBusId || !operatorId || mediaIds.length === 0 || !tanggalAwal || !tanggalAkhir) {
        return { ok: false, data: null, error: 'Semua kolom wajib pada baris order (termasuk Tipe Bus & Operator) harus dilengkapi.' };
      }

      const bo: BarisOrder = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        order_id: order.id,
        brand,
        rute_id: ruteId,
        tipe_bus_id: tipeBusId,
        operator_id: operatorId,
        jenis_bus_id: '',
        media_ids: mediaIds,
        jumlah_unit: jumlahUnit,
        tanggal_awal: tanggalAwal,
        tanggal_akhir: tanggalAkhir,
        pola_hari: polaHari,
        target_tayang: targetTayang,
      };
      state.barisOrders.push(bo);
      newBaris.push(bo);

      for (const armadaId of selectedArmadaIds) {
        for (const mediaId of mediaIds) {
          const um: UnitMedia = {
            id: generateId(),
            created_at: now,
            updated_at: now,
            created_by: user.username,
            aktif: true,
            baris_order_id: bo.id,
            armada_id: armadaId,
            media_id: mediaId,
            status: 'DIJADWALKAN_PASANG',
            target_tayang: targetTayang,
            tanggal_mulai_tayang: '',
            tanggal_akhir_hitung: '',
            induk_unit_id: '',
            status_nobody: 'DIUSULKAN',
          };
          state.unitMedia.push(um);
          newUnits.push(um);
        }
      }
    }

    if (newUnits.length > 0) {
      order.status = computeOrderStatus(order.status, newUnits);
    }

    pushAudit(state, user.username, 'Order', order.id, 'CREATE', '', `${noOrder} (${newBaris.length} baris, ${newUnits.length} unit media)`, 'Buat order baru');
    return {
      ok: true,
      data: {
        order: clone(order),
        barisOrders: clone(newBaris),
        unitMedia: clone(newUnits),
      } as T,
      error: null,
    };
  }

  if (action === 'assignUnitMedia') {
    const barisOrderId = String(payload.baris_order_id || '');
    const armadaIds = (payload.armada_ids as string[]) || [];
    const bo = state.barisOrders.find((b) => b.id === barisOrderId && b.aktif);
    if (!bo) return { ok: false, data: null, error: 'Baris order tidak ditemukan.' };
    const parentOrd = state.orders.find((o) => o.id === bo.order_id);
    if (parentOrd && !isOrderOpenStatus(parentOrd.status)) {
      return { ok: false, data: null, error: `Tidak dapat menambah nomor body karena order sudah berstatus ${parentOrd.status}.` };
    }
    if (armadaIds.length === 0) return { ok: false, data: null, error: 'Pilih minimal satu nomor body.' };

    const now = new Date().toISOString();
    const created: UnitMedia[] = [];
    for (const armadaId of armadaIds) {
      for (const mediaId of bo.media_ids) {
        const exists = state.unitMedia.some(
          (u) =>
            u.aktif &&
            u.baris_order_id === bo.id &&
            u.armada_id === armadaId &&
            u.media_id === mediaId &&
            u.status !== 'DIGANTI' &&
            u.status !== 'DILEPAS'
        );
        if (exists) continue;
        const um: UnitMedia = {
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          baris_order_id: bo.id,
          armada_id: armadaId,
          media_id: mediaId,
          status: 'DIJADWALKAN_PASANG',
          target_tayang: bo.target_tayang,
          tanggal_mulai_tayang: '',
          tanggal_akhir_hitung: '',
          induk_unit_id: '',
          status_nobody: 'DIUSULKAN',
        };
        state.unitMedia.push(um);
        created.push(um);
      }
    }
    if (created.length > 0 && parentOrd) {
      syncDemoOrderStatus(state, parentOrd.id, user.username, 'Otomatis saat nomor body diusulkan');
    }
    pushAudit(state, user.username, 'UnitMedia', barisOrderId, 'ASSIGN_BUS', '', `${armadaIds.length} bus diusulkan`, 'Pemilihan nomor body');
    return { ok: true, data: clone(created) as T, error: null };
  }

  if (action === 'createTugas') {
    const jenis = String(payload.jenis || 'PEMASANGAN').toUpperCase() as TugasJenis;
    const barisOrderId = String(payload.baris_order_id || '');
    const armadaId = String(payload.armada_id || '');
    const petugasId = String(payload.petugas_id || '').trim();
    const tanggalJadwal = String(payload.tanggal_jadwal || '');
    const depoPoolId = String(payload.depo_pool_id || '');

    if (!barisOrderId || !armadaId || !tanggalJadwal || !depoPoolId) {
      return { ok: false, data: null, error: 'Bus, tanggal jadwal, dan depo/pool wajib diisi.' };
    }
    const boTask = state.barisOrders.find((b) => b.id === barisOrderId && b.aktif);
    if (!boTask) return { ok: false, data: null, error: 'Baris order tidak ditemukan.' };
    const ordTask = state.orders.find((o) => o.id === boTask.order_id);
    if (ordTask && !isOrderOpenStatus(ordTask.status)) {
      return { ok: false, data: null, error: `Tidak dapat menjadwalkan tugas karena order sudah berstatus ${ordTask.status}.` };
    }

    if (jenis === 'PELEPASAN') {
      const hasLepas = state.unitMedia.some(
        (u) =>
          u.aktif &&
          u.baris_order_id === barisOrderId &&
          u.armada_id === armadaId &&
          u.status === 'DIJADWALKAN_LEPAS'
      );
      if (!hasLepas) {
        return {
          ok: false,
          data: null,
          error: 'Tidak ada UnitMedia berstatus DIJADWALKAN_LEPAS pada bus ini.',
        };
      }
    }

    const dup = state.tugas.some(
      (t) =>
        t.aktif &&
        t.jenis === jenis &&
        t.baris_order_id === barisOrderId &&
        t.armada_id === armadaId &&
        !['DISETUJUI', 'DIBATALKAN'].includes(t.status)
    );
    if (dup) {
      return {
        ok: false,
        data: null,
        error: `Bus ini sudah memiliki tugas ${jenis} yang masih berjalan.`,
      };
    }

    const now = new Date().toISOString();
    const created: Tugas = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      jenis,
      baris_order_id: barisOrderId,
      armada_id: armadaId,
      petugas_id: petugasId,
      tanggal_jadwal: tanggalJadwal,
      depo_pool_id: depoPoolId,
      status: 'DIJADWALKAN',
    };
    state.tugas.unshift(created);
    pushAudit(state, user.username, 'Tugas', created.id, 'CREATE', '', `${jenis} · ${tanggalJadwal}`, 'Penjadwalan tugas');
    return { ok: true, data: clone(created) as T, error: null };
  }

  if (action === 'rescheduleTugas') {
    const tugasId = String(payload.tugas_id || '');
    const tanggalBaru = String(payload.tanggal_baru || '');
    const depoPoolId = String(payload.depo_pool_id || '');
    const petugasId = String(payload.petugas_id || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();

    if (!alasanId) {
      return { ok: false, data: null, error: 'Alasan penjadwalan ulang wajib dipilih dari master alasan.' };
    }
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: `Tugas berstatus ${target.status} tidak dapat dijadwalkan ulang.` };
    }
    if (!tanggalBaru) return { ok: false, data: null, error: 'Tanggal jadwal baru wajib diisi.' };

    const now = new Date().toISOString();
    const tanggalLama = target.tanggal_jadwal;
    target.tanggal_jadwal = tanggalBaru;
    if (depoPoolId) target.depo_pool_id = depoPoolId;
    if (payload.hasOwnProperty('petugas_id')) target.petugas_id = petugasId;
    target.status = 'DIJADWALKAN';
    target.updated_at = now;

    const riwayat: RiwayatJadwal = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      tugas_id: target.id,
      tanggal_lama: tanggalLama,
      tanggal_baru: tanggalBaru,
      alasan_id: alasanId,
      catatan,
    };
    state.riwayatJadwal.unshift(riwayat);
    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(state, user.username, 'Tugas', target.id, 'RESCHEDULE', tanggalLama, tanggalBaru, `${alasanNama}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: { tugas: clone(target), riwayat: clone(riwayat) } as T, error: null };
  }

  if (action === 'replacePreActiveBus') {
    const tugasId = String(payload.tugas_id || '');
    const newArmadaId = String(payload.armada_id_baru || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();

    if (!alasanId) {
      return { ok: false, data: null, error: 'Alasan penggantian bus (GANTI_BUS) wajib dipilih.' };
    }
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: `Tugas berstatus ${target.status} tidak dapat diganti bus.` };
    }
    if (!newArmadaId || newArmadaId === target.armada_id) {
      return { ok: false, data: null, error: 'Pilih nomor body pengganti yang berbeda.' };
    }
    const boTask = state.barisOrders.find((b) => b.id === target.baris_order_id && b.aktif);
    if (boTask) {
      const ordTask = state.orders.find((o) => o.id === boTask.order_id);
      if (ordTask && !isOrderOpenStatus(ordTask.status)) {
        return { ok: false, data: null, error: `Tidak dapat mengganti bus karena order sudah berstatus ${ordTask.status}.` };
      }
    }

    const praAktifUnits = state.unitMedia.filter(
      (u) =>
        u.aktif &&
        u.baris_order_id === target.baris_order_id &&
        u.armada_id === target.armada_id &&
        u.status === 'DIJADWALKAN_PASANG'
    );
    if (praAktifUnits.length === 0) {
      return {
        ok: false,
        data: null,
        error: 'Hanya bus berstatus pra-aktif (DIJADWALKAN_PASANG) yang dapat diganti langsung. Untuk bus AKTIF gunakan prosedur GANTI di Tahap 4.',
      };
    }

    const dupTask = state.tugas.some(
      (t) =>
        t.aktif &&
        t.id !== target.id &&
        t.baris_order_id === target.baris_order_id &&
        t.armada_id === newArmadaId &&
        t.jenis === target.jenis &&
        t.status !== 'DIBATALKAN' &&
        t.status !== 'DISETUJUI'
    );
    if (dupTask) {
      return {
        ok: false,
        data: null,
        error: `Nomor body pengganti sudah memiliki tugas ${target.jenis} aktif pada baris order ini.`,
      };
    }

    const occupiedStatuses = ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN', 'AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'];
    for (const pu of praAktifUnits) {
      const mediaRow = state.master.Media.find((m) => m.id === pu.media_id);
      if (mediaRow?.eksklusif) {
        const hasConflict = state.unitMedia.some(
          (u) =>
            u.aktif &&
            u.armada_id === newArmadaId &&
            u.media_id === pu.media_id &&
            occupiedStatuses.includes(u.status)
        );
        if (hasConflict) {
          return {
            ok: false,
            data: null,
            error: `Nomor body pengganti sudah memakai media eksklusif "${mediaRow.nama}" yang masih aktif.`,
          };
        }
      }
    }

    const oldArmadaId = target.armada_id;
    const now = new Date().toISOString();
    target.armada_id = newArmadaId;
    target.updated_at = now;

    // Update armada_id langsung pada UnitMedia pra-aktif tanpa membuat UnitMedia baru / induk_unit_id
    for (const um of praAktifUnits) {
      um.armada_id = newArmadaId;
      um.status_nobody = 'DIUSULKAN';
      um.updated_at = now;
    }

    const oldBus = state.master.Armada.find((a) => a.id === oldArmadaId)?.nomor_body || oldArmadaId;
    const newBus = state.master.Armada.find((a) => a.id === newArmadaId)?.nomor_body || newArmadaId;
    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(state, user.username, 'Tugas', target.id, 'GANTI_BUS_PRA_AKTIF', oldBus, newBus, `${alasanNama}${catatan ? ` · ${catatan}` : ''}`);
    return {
      ok: true,
      data: { tugas: clone(target), unitMedia: clone(praAktifUnits) } as T,
      error: null,
    };
  }

  if (action === 'recordKunjunganGagal') {
    const tugasId = String(payload.tugas_id || '');
    const tanggal = String(payload.tanggal || new Date().toISOString().slice(0, 10));
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();

    if (!alasanId) {
      return { ok: false, data: null, error: 'Alasan kunjungan gagal wajib dipilih.' };
    }
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (['DISETUJUI', 'DIBATALKAN', 'BA_DIKIRIM'].includes(target.status)) {
      return { ok: false, data: null, error: `Tugas berstatus ${target.status} tidak dapat dicatat sebagai kunjungan gagal.` };
    }
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }

    const now = new Date().toISOString();
    const record: KunjunganGagal = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      tugas_id: target.id,
      tanggal,
      alasan_id: alasanId,
      catatan,
    };
    state.kunjunganGagal.unshift(record);
    // Tugas kembali ke koordinator untuk dijadwalkan ulang
    target.status = 'DIJADWALKAN';
    target.updated_at = now;

    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(state, user.username, 'KunjunganGagal', record.id, 'CREATE', '', `${tanggal} · ${alasanNama}`, catatan || 'Kunjungan gagal lapangan');
    return { ok: true, data: { tugas: clone(target), kunjunganGagal: clone(record) } as T, error: null };
  }

  if (action === 'cancelTugas') {
    const tugasId = String(payload.tugas_id || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) {
      return { ok: false, data: null, error: 'Alasan pembatalan wajib dipilih.' };
    }
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (target.status === 'DISETUJUI' || target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: `Tugas berstatus ${target.status} tidak dapat dibatalkan.` };
    }
    const now = new Date().toISOString();
    const oldStatus = target.status;
    target.status = 'DIBATALKAN';
    target.updated_at = now;
    if (target.jenis === 'PEMASANGAN') {
      let reverted = false;
      for (const u of state.unitMedia) {
        if (u.aktif && u.baris_order_id === target.baris_order_id && u.armada_id === target.armada_id && u.status === 'MENUNGGU_PERSETUJUAN') {
          u.status = 'DIJADWALKAN_PASANG';
          u.updated_at = now;
          reverted = true;
        }
      }
      if (reverted) {
        const bo = state.barisOrders.find((b) => b.id === target.baris_order_id);
        if (bo) {
          syncDemoOrderStatus(state, bo.order_id, user.username, 'Pembatalan tugas pemasangan');
        }
      }
    }
    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(state, user.username, 'Tugas', target.id, 'CANCEL', oldStatus, 'DIBATALKAN', `${alasanNama}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: clone(target) as T, error: null };
  }

  if (action === 'cancelOrder') {
    const orderId = String(payload.order_id || '').trim();
    const alasanId = String(payload.alasan_id || '').trim();
    const catatan = String(payload.catatan || '').trim();
    if (!orderId) return { ok: false, data: null, error: 'Order wajib ditentukan.' };
    if (!alasanId) return { ok: false, data: null, error: 'Alasan pembatalan wajib dipilih.' };

    const order = state.orders.find((o) => o.id === orderId && o.aktif);
    if (!order) return { ok: false, data: null, error: 'Order tidak ditemukan.' };
    if (!isOrderOpenStatus(order.status)) {
      return { ok: false, data: null, error: `Order berstatus ${order.status} tidak dapat dibatalkan.` };
    }

    const boIdSet = new Set(
      state.barisOrders.filter((b) => b.aktif && b.order_id === orderId).map((b) => b.id)
    );
    const installedStatuses = new Set([
      'AKTIF',
      'MENUNGGU_KEPUTUSAN',
      'MENUNGGU_PELEPASAN',
      'DIJADWALKAN_LEPAS',
      'DILEPAS',
      'DIGANTI',
    ]);
    const hasInstalledUnit = state.unitMedia.some(
      (u) => u.aktif && boIdSet.has(u.baris_order_id) && installedStatuses.has(u.status)
    );
    const hasApprovedPasang = state.tugas.some(
      (t) => t.aktif && boIdSet.has(t.baris_order_id) && t.jenis === 'PEMASANGAN' && t.status === 'DISETUJUI'
    );
    if (hasInstalledUnit || hasApprovedPasang) {
      return {
        ok: false,
        data: null,
        error:
          'Order tidak dapat dibatalkan karena sudah ada unit terpasang/aktif atau BA pemasangan sudah disetujui. Gunakan menu Tayang → Stop → Pelepasan → BA Pelepasan.',
      };
    }

    const now = new Date().toISOString();
    const oldOrderStatus = order.status;
    order.status = 'DIBATALKAN';
    order.updated_at = now;

    const updatedUnits: UnitMedia[] = [];
    for (const um of state.unitMedia) {
      if (um.aktif && boIdSet.has(um.baris_order_id) && um.status !== 'DIBATALKAN') {
        um.status = 'DIBATALKAN';
        um.updated_at = now;
        updatedUnits.push(um);
      }
    }

    const updatedTugas: Tugas[] = [];
    for (const t of state.tugas) {
      if (t.aktif && boIdSet.has(t.baris_order_id) && !['DISETUJUI', 'DIBATALKAN'].includes(t.status)) {
        t.status = 'DIBATALKAN';
        t.updated_at = now;
        updatedTugas.push(t);
      }
    }

    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(
      state,
      user.username,
      'Order',
      order.id,
      'CANCEL',
      oldOrderStatus,
      'DIBATALKAN',
      `${alasanNama}${catatan ? ` · ${catatan}` : ''}`
    );

    return {
      ok: true,
      data: {
        order: clone(order),
        unitMedia: clone(updatedUnits),
        tugas: clone(updatedTugas),
      } as T,
      error: null,
    };
  }

  // ==================== TAHAP 3: LAPANGAN, FOTO, TTD, BA ====================

  if (action === 'startTugas') {
    const tugasId = String(payload.tugas_id || '');
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }
    if (target.status === 'DIJADWALKAN' || target.status === 'PERLU_REVISI') {
      const oldStatus = target.status;
      target.status = 'BERLANGSUNG';
      target.updated_at = new Date().toISOString();
      pushAudit(state, user.username, 'Tugas', target.id, 'MULAI_TUGAS', oldStatus, 'BERLANGSUNG', 'Petugas memulai eksekusi lapangan');
    }
    return { ok: true, data: clone(target) as T, error: null };
  }

  if (action === 'uploadFoto') {
    const clientId = String(payload.client_id || generateId());
    const tugasId = String(payload.tugas_id || '');
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }

    // Idempoten berdasarkan client_id agar tidak pernah ganda saat retry offline
    const existing = state.foto.find((f) => f.aktif && f.client_id === clientId);
    if (existing) {
      return { ok: true, data: clone(existing) as T, error: null };
    }

    const kategori = String(payload.kategori || 'SESUDAH').toUpperCase() as FotoKategori;
    const sisi = String(payload.sisi || 'Umum').trim();
    const waktuAmbil = String(payload.waktu_ambil || new Date().toISOString());
    const depoPool = String(payload.depo_pool || '').trim();
    const dataUrl = String(payload.data_base64 || '');
    const ukuranKb = Math.round(Number(payload.ukuran_kb || 0));
    const maxHardKb = Number(state.setelan.find((s) => s.kunci === 'foto_batas_keras_kb')?.nilai || 1000);
    if (ukuranKb > maxHardKb) {
      return { ok: false, data: null, error: `Ukuran foto (${ukuranKb} KB) melebihi batas keras ${maxHardKb} KB.` };
    }

    const now = new Date().toISOString();
    const rec: FotoRecord = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      tugas_id: tugasId,
      kategori,
      sisi,
      drive_file_id: `demo-drive-${clientId.slice(0, 8)}`,
      url: dataUrl.startsWith('data:image/') ? dataUrl : '',
      waktu_ambil: waktuAmbil,
      depo_pool: depoPool,
      ukuran_kb: ukuranKb,
      client_id: clientId,
    };
    state.foto.push(rec);
    pushAudit(state, user.username, 'Foto', rec.id, 'UPLOAD', '', `${kategori} · ${sisi} (${ukuranKb} KB)`, 'Dokumentasi lapangan');
    return { ok: true, data: clone(rec) as T, error: null };
  }

  if (action === 'uploadTandaTangan') {
    const tugasId = String(payload.tugas_id || '');
    const slot = String(payload.slot || 'petugas').toLowerCase(); // petugas | mitra | k3
    const dataUrl = String(payload.data_base64 || '');
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak.' };
    }
    return {
      ok: true,
      data: { tugas_id: tugasId, slot, url: dataUrl } as T,
      error: null,
    };
  }

  if (action === 'submitBeritaAcara') {
    const tugasId = String(payload.tugas_id || '');
    const target = state.tugas.find((t) => t.id === tugasId && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas tidak ditemukan.' };
    if (user.peran === 'PETUGAS' && target.petugas_id && target.petugas_id !== user.id) {
      return { ok: false, data: null, error: 'Akses ditolak. Tugas ini dikhususkan bagi petugas lain.' };
    }

    const now = new Date().toISOString();
    const tanggal = String(payload.tanggal || now.slice(0, 10));
    const checklistKerusakan = Array.isArray(payload.checklist_kerusakan)
      ? (payload.checklist_kerusakan as ChecklistKerusakanItem[])
      : [];
    const checklistNote = Array.isArray(payload.checklist_note)
      ? (payload.checklist_note as ChecklistNoteItem[])
      : [];
    const namaMitra = String(payload.nama_mitra || '').trim();
    const bidangMitra = String(payload.bidang_mitra || '').trim();
    const namaK3 = String(payload.nama_k3 || '').trim();
    const nikK3 = String(payload.nik_k3 || '').trim();
    const ttdPetugas = String(payload.ttd_petugas_url || '');
    const ttdMitra = String(payload.ttd_mitra_url || '');
    const ttdK3 = String(payload.ttd_k3_url || '');
    const pdfBase64 = String(payload.pdf_base64 || '');

    if (!ttdPetugas || !ttdMitra) {
      return { ok: false, data: null, error: 'Tanda tangan Petugas dan Mitra/Agency wajib diisi.' };
    }

    let ba = state.beritaAcara.find((b) => b.aktif && b.tugas_id === tugasId);
    if (ba) {
      ba.tanggal = tanggal;
      ba.waktu_mulai = String(payload.waktu_mulai || ba.waktu_mulai);
      ba.waktu_selesai = String(payload.waktu_selesai || now);
      ba.depo_pool = String(payload.depo_pool || ba.depo_pool);
      ba.checklist_kerusakan = checklistKerusakan;
      ba.checklist_note = checklistNote;
      ba.nama_mitra = namaMitra;
      ba.bidang_mitra = bidangMitra;
      ba.nama_k3 = namaK3;
      ba.nik_k3 = nikK3;
      ba.ttd_petugas_url = ttdPetugas;
      ba.ttd_mitra_url = ttdMitra;
      ba.ttd_k3_url = ttdK3;
      ba.pdf_url = pdfBase64 || ba.pdf_url;
      ba.status = 'BA_DIKIRIM';
      ba.alasan_penolakan = '';
      ba.updated_at = now;
    } else {
      ba = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        tugas_id: tugasId,
        jenis: target.jenis,
        tanggal,
        waktu_mulai: String(payload.waktu_mulai || now),
        waktu_selesai: String(payload.waktu_selesai || now),
        depo_pool: String(payload.depo_pool || ''),
        checklist_kerusakan: checklistKerusakan,
        checklist_note: checklistNote,
        nama_mitra: namaMitra,
        bidang_mitra: bidangMitra,
        nama_k3: namaK3,
        nik_k3: nikK3,
        ttd_petugas_url: ttdPetugas,
        ttd_mitra_url: ttdMitra,
        ttd_k3_url: ttdK3,
        pdf_url: pdfBase64,
        status: 'BA_DIKIRIM',
        alasan_penolakan: '',
        disetujui_oleh: '',
        tanggal_persetujuan: '',
      };
      state.beritaAcara.unshift(ba);
    }

    target.status = 'BA_DIKIRIM';
    target.updated_at = now;

    const updatedUnits: UnitMedia[] = [];
    if (target.jenis === 'PEMASANGAN') {
      for (const um of state.unitMedia) {
        if (
          um.aktif &&
          um.baris_order_id === target.baris_order_id &&
          um.armada_id === target.armada_id &&
          um.status === 'DIJADWALKAN_PASANG'
        ) {
          um.status = 'MENUNGGU_PERSETUJUAN';
          um.updated_at = now;
          updatedUnits.push(um);
        }
      }
    }

    let updatedOrder: OrderRecord | null = null;
    if (target.jenis === 'PEMASANGAN' && updatedUnits.length > 0) {
      const bo = state.barisOrders.find((b) => b.id === target.baris_order_id);
      if (bo) {
        updatedOrder = syncDemoOrderStatus(
          state,
          bo.order_id,
          user.username,
          'BA pemasangan dikirim (menunggu persetujuan)'
        );
      }
    }

    pushAudit(state, user.username, 'BeritaAcara', ba.id, 'SUBMIT', '', `${target.jenis} · BA_DIKIRIM`, 'Kirim Berita Acara lapangan');
    return {
      ok: true,
      data: { beritaAcara: clone(ba), tugas: clone(target), unitMedia: clone(updatedUnits), order: updatedOrder } as T,
      error: null,
    };
  }

  if (action === 'unlockBeritaAcaraDraft') {
    const tugasId = String(payload.tugas_id || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) {
      return { ok: false, data: null, error: 'Wajib memilih alasan revisi (REVISI_BA) sebelum membuka kunci tanda tangan.' };
    }
    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    pushAudit(state, user.username, 'BeritaAcara', tugasId, 'UNLOCK_REVISI', 'TERKUNCI', 'TERBUKA', `${alasanNama}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: { unlocked: true } as T, error: null };
  }

  if (action === 'approveBeritaAcara' || action === 'rejectBeritaAcara') {
    if (!['ADMIN', 'KOORDINATOR'].includes(user.peran)) {
      return { ok: false, data: null, error: 'Akses ditolak. Persetujuan BA khusus Admin atau Koordinator.' };
    }
  }

  if (action === 'approveBeritaAcara') {
    const baId = String(payload.ba_id || '');
    const tglMulaiOverride = String(payload.tanggal_mulai_tayang || '').trim();
    const ba = state.beritaAcara.find((b) => b.id === baId && b.aktif);
    if (!ba) return { ok: false, data: null, error: 'Berita Acara tidak ditemukan.' };
    if (ba.status === 'DISETUJUI') {
      return { ok: false, data: null, error: 'Berita Acara ini sudah disetujui sebelumnya.' };
    }
    const target = state.tugas.find((t) => t.id === ba.tugas_id && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas terkait tidak ditemukan.' };
    if (target.status === 'DIBATALKAN') {
      return { ok: false, data: null, error: 'Tugas terkait telah dibatalkan sehingga Berita Acara tidak dapat disetujui.' };
    }

    const now = new Date().toISOString();
    ba.status = 'DISETUJUI';
    ba.alasan_penolakan = '';
    ba.disetujui_oleh = user.nama;
    ba.tanggal_persetujuan = now;
    ba.updated_at = now;

    target.status = 'DISETUJUI';
    target.updated_at = now;

    const updatedUnits: UnitMedia[] = [];
    const mulaiTayang = tglMulaiOverride || ba.tanggal || now.slice(0, 10);
    for (const um of state.unitMedia) {
      if (!um.aktif || um.baris_order_id !== target.baris_order_id || um.armada_id !== target.armada_id) continue;
      if (target.jenis === 'PEMASANGAN' && ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN'].includes(um.status)) {
        um.status = 'AKTIF';
        um.status_nobody = 'TERKONFIRMASI';
        um.tanggal_mulai_tayang = mulaiTayang;
        um.updated_at = now;
        updatedUnits.push(um);
      } else if (target.jenis === 'PELEPASAN' && um.status === 'DIJADWALKAN_LEPAS') {
        um.status = 'DILEPAS';
        um.updated_at = now;
        updatedUnits.push(um);
      }
    }

    let updatedOrder: OrderRecord | null = null;
    if (updatedUnits.length > 0) {
      const bo = state.barisOrders.find((b) => b.id === target.baris_order_id);
      if (bo) {
        const reason =
          target.jenis === 'PEMASANGAN'
            ? 'BA pemasangan disetujui'
            : 'BA pelepasan disetujui';
        updatedOrder = syncDemoOrderStatus(state, bo.order_id, user.username, reason);
      }
    }

    pushAudit(
      state,
      user.username,
      'BeritaAcara',
      ba.id,
      'APPROVE',
      'BA_DIKIRIM',
      `DISETUJUI (${updatedUnits.length} UnitMedia)`,
      target.jenis === 'PEMASANGAN' ? `Mulai tayang: ${mulaiTayang}` : 'Pelepasan selesai'
    );
    return {
      ok: true,
      data: { beritaAcara: clone(ba), tugas: clone(target), unitMedia: clone(updatedUnits), order: updatedOrder } as T,
      error: null,
    };
  }

  if (action === 'rejectBeritaAcara') {
    const baId = String(payload.ba_id || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) {
      return { ok: false, data: null, error: 'Wajib memilih alasan penolakan/revisi dari master alasan.' };
    }
    const ba = state.beritaAcara.find((b) => b.id === baId && b.aktif);
    if (!ba) return { ok: false, data: null, error: 'Berita Acara tidak ditemukan.' };
    if (ba.status === 'DISETUJUI') {
      return { ok: false, data: null, error: 'Berita Acara yang sudah disetujui tidak dapat dikembalikan ke revisi.' };
    }
    const target = state.tugas.find((t) => t.id === ba.tugas_id && t.aktif);
    if (!target) return { ok: false, data: null, error: 'Tugas terkait tidak ditemukan.' };

    const alasanNama = state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;
    const fullReason = `${alasanNama}${catatan ? ` · ${catatan}` : ''}`;
    const now = new Date().toISOString();
    const oldBaStatus = ba.status;

    ba.status = 'PERLU_REVISI';
    ba.alasan_penolakan = fullReason;
    ba.updated_at = now;

    target.status = 'PERLU_REVISI';
    target.updated_at = now;

    const revertedUnits: UnitMedia[] = [];
    let updatedOrder: OrderRecord | null = null;
    if (target.jenis === 'PEMASANGAN') {
      for (const u of state.unitMedia) {
        if (u.aktif && u.baris_order_id === target.baris_order_id && u.armada_id === target.armada_id && u.status === 'MENUNGGU_PERSETUJUAN') {
          u.status = 'DIJADWALKAN_PASANG';
          u.updated_at = now;
          revertedUnits.push(u);
        }
      }
      if (revertedUnits.length > 0) {
        const bo = state.barisOrders.find((b) => b.id === target.baris_order_id);
        if (bo) {
          updatedOrder = syncDemoOrderStatus(state, bo.order_id, user.username, 'Revisi BA pemasangan');
        }
      }
    }

    // Foto sebelumnya tetap utuh & tidak dihapus
    pushAudit(state, user.username, 'BeritaAcara', ba.id, 'REJECT', oldBaStatus, 'PERLU_REVISI', fullReason);
    return {
      ok: true,
      data: {
        beritaAcara: clone(ba),
        tugas: clone(target),
        unitMedia: clone(revertedUnits),
        order: updatedOrder,
      } as T,
      error: null,
    };
  }

  // Otorisasi untuk penulisan master
  if (['saveMaster', 'setMasterActive', 'deleteMasterPermanent', 'saveMatriksMediaBatch', 'importMaster'].includes(action)) {
    if (!['ADMIN', 'KOORDINATOR'].includes(user.peran)) {
      return { ok: false, data: null, error: 'Akses ditolak. Hanya Admin atau Koordinator yang dapat mengubah master data.' };
    }
  }

  if (action === 'saveMaster') {
    const entity = String(payload.entity) as MasterEntityName;
    const item = { ...(payload.item as Record<string, unknown>) };
    const list = state.master[entity] as unknown as Array<Record<string, unknown>>;
    if (!list) return { ok: false, data: null, error: 'Entitas tidak valid.' };
    const now = new Date().toISOString();

    if (entity === 'Armada') {
      item.nomor_body = String(item.nomor_body || '').trim();
      item.nomor_body_norm = normalizeNomorBody(String(item.nomor_body));
      item.tipe_bus_id = String(item.tipe_bus_id || '').trim();
      item.operator_id = String(item.operator_id || '').trim();
      if (!item.nomor_body_norm || !item.tipe_bus_id || !item.operator_id) {
        return { ok: false, data: null, error: 'No Body, Tipe Bus, dan Operator wajib diisi.' };
      }
      if (list.some((r) => r.id !== item.id && r.nomor_body_norm === item.nomor_body_norm)) {
        return { ok: false, data: null, error: `Nomor body ${item.nomor_body} sudah terdaftar.` };
      }
    } else if (entity === 'Rute') {
      item.kode_rute = String(item.kode_rute || '').trim().toUpperCase();
      if (!item.kode_rute || !item.nama_rute) {
        return { ok: false, data: null, error: 'Kode rute dan nama rute wajib diisi.' };
      }
      if (list.some((r) => r.id !== item.id && String(r.kode_rute).toUpperCase() === item.kode_rute)) {
        return { ok: false, data: null, error: `Kode rute ${item.kode_rute} sudah ada.` };
      }
    } else if (entity === 'Renop') {
      item.jumlah = Number(item.jumlah || 0);
      item.rute_id = String(item.rute_id || '').trim();
      item.tipe_bus_id = String(item.tipe_bus_id || '').trim();
      item.operator_id = String(item.operator_id || '').trim();
      if (!item.rute_id || !item.tipe_bus_id || !item.operator_id || isNaN(item.jumlah as number) || (item.jumlah as number) < 0) {
        return { ok: false, data: null, error: 'Rute, Tipe Bus, Operator, dan jumlah valid wajib diisi.' };
      }
    }

    if (item.id) {
      const targetId = String(item.id).trim();
      const idx = list.findIndex((r) => String(r.id ?? '').trim() === targetId);
      if (idx === -1) return { ok: false, data: null, error: 'Data tidak ditemukan.' };
      const oldCopy = JSON.stringify(list[idx]);
      list[idx] = { ...list[idx], ...item, id: list[idx].id, updated_at: now };
      pushAudit(state, user.username, entity, targetId, 'UPDATE', oldCopy, JSON.stringify(list[idx]), String(payload.alasan || 'Perubahan master data'));
      return { ok: true, data: clone(list[idx]) as T, error: null };
    } else {
      const created = {
        ...item,
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
      };
      list.push(created);
      pushAudit(state, user.username, entity, String(created.id), 'CREATE', '', JSON.stringify(created), String(payload.alasan || 'Tambah master data'));
      return { ok: true, data: clone(created) as T, error: null };
    }
  }

  if (action === 'setMasterActive') {
    const entity = String(payload.entity) as MasterEntityName;
    const id = String(payload.id || '');
    const aktif = Boolean(payload.aktif);
    const list = state.master[entity] as unknown as Array<Record<string, unknown>>;
    const row = list?.find((r) => r.id === id);
    if (!row) return { ok: false, data: null, error: 'Data tidak ditemukan.' };
    const oldVal = String(row.aktif);
    row.aktif = aktif;
    row.updated_at = new Date().toISOString();
    pushAudit(state, user.username, entity, id, aktif ? 'RESTORE' : 'DEACTIVATE', oldVal, String(aktif), String(payload.alasan || 'Ubah status aktif'));
    return { ok: true, data: clone(row) as T, error: null };
  }

  if (action === 'deleteMasterPermanent') {
    const entity = String(payload.entity) as MasterEntityName;
    const id = String(payload.id || '');
    const refs = REFERENCE_MAP[entity] || [];
    for (const ref of refs) {
      const targetRows =
        ref.table === 'orders' || ref.table === 'barisOrders' || ref.table === 'unitMedia'
          ? (state[ref.table] as unknown as Array<Record<string, unknown>>)
          : (state.master[ref.table] as unknown as Array<Record<string, unknown>>);
      if (targetRows.some((r) => String(r[ref.field] || '') === id)) {
        return {
          ok: false,
          data: null,
          error: `Data tidak dapat dihapus permanen karena sudah digunakan pada ${ref.table}. Silakan nonaktifkan saja.`,
        };
      }
    }
    const list = state.master[entity] as unknown as Array<Record<string, unknown>>;
    const idx = list.findIndex((r) => r.id === id);
    if (idx === -1) return { ok: false, data: null, error: 'Data tidak ditemukan.' };
    const [removed] = list.splice(idx, 1);
    pushAudit(state, user.username, entity, id, 'DELETE_PERMANENT', JSON.stringify(removed), '', 'Hapus permanen data belum terpakai');
    return { ok: true, data: { deleted: id } as T, error: null };
  }

  if (action === 'saveMatriksMediaBatch') {
    const entries = (payload.entries as Array<{ tipe_bus_id: string; operator_id: string; media_id: string; tersedia: boolean }>) || [];
    const now = new Date().toISOString();
    for (const e of entries) {
      const tbKey = String(e.tipe_bus_id || '').trim();
      const opKey = String(e.operator_id || '').trim();
      const mdKey = String(e.media_id || '').trim();
      const matches = state.master.MatriksMedia.filter(
        (m) =>
          String(m.tipe_bus_id || '').trim() === tbKey &&
          String(m.operator_id || '').trim() === opKey &&
          String(m.media_id || '').trim() === mdKey
      );
      if (matches.length > 0) {
        matches.forEach((m, idx) => {
          m.tipe_bus_id = tbKey;
          m.operator_id = opKey;
          m.media_id = mdKey;
          m.tersedia = Boolean(e.tersedia);
          m.aktif = idx === matches.length - 1;
          m.updated_at = now;
        });
      } else {
        state.master.MatriksMedia.push({
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          tipe_bus_id: tbKey,
          operator_id: opKey,
          jenis_bus_id: '',
          media_id: mdKey,
          tersedia: Boolean(e.tersedia),
        });
      }
    }
    pushAudit(state, user.username, 'MatriksMedia', 'BATCH', 'UPDATE_BATCH', '', `${entries.length} sel matriks diperbarui`, 'Matriks ketersediaan media');
    return { ok: true, data: clone(state.master.MatriksMedia) as T, error: null };
  }

  if (action === 'importMaster') {
    const entity = String(payload.entity) as Exclude<MasterEntityName, 'MatriksMedia'>;
    const rows = (payload.rows as Array<Record<string, unknown>>) || [];
    const replaceAll = Boolean(payload.replaceAll);
    const now = new Date().toISOString();

    if (entity === 'Renop' && replaceAll) {
      let skippedRenop = 0;
      const newRenop = [] as typeof state.master.Renop;
      for (const r of rows) {
        const ruteId = String(r.rute_id || '').trim();
        const tipeId = String(r.tipe_bus_id || '').trim();
        const operatorId = String(r.operator_id || '').trim();
        if (!ruteId || !tipeId || !operatorId) {
          skippedRenop++;
          continue;
        }
        newRenop.push({
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          rute_id: ruteId,
          tipe_bus_id: tipeId,
          operator_id: operatorId,
          jenis_bus_id: '',
          jumlah: Number(r.jumlah || 0),
        });
      }
      if (rows.length > 0 && newRenop.length === 0) {
        return { ok: false, data: null, error: 'Semua baris Renop tidak valid; data lama tidak diubah.' };
      }
      state.master.Renop = newRenop;
      pushAudit(state, user.username, 'Renop', 'IMPORT', 'REPLACE_ALL', '', `${newRenop.length} baris Renop baru (lewat: ${skippedRenop})`, 'Impor Excel Renop');
      return { ok: true, data: { saved: newRenop.length, skipped: skippedRenop, rows: clone(state.master.Renop) } as T, error: null };
    }

    const list = state.master[entity] as unknown as Array<Record<string, unknown>>;
    let added = 0;
    let updated = 0;
    for (const src of rows) {
      let match: Record<string, unknown> | undefined;
      if (entity === 'Armada') {
        const norm = normalizeNomorBody(String(src.nomor_body || ''));
        if (!norm) continue;
        src.nomor_body_norm = norm;
        match = list.find((x) => x.nomor_body_norm === norm);
      } else if (entity === 'Rute') {
        const kode = String(src.kode_rute || '').trim().toUpperCase();
        if (!kode) continue;
        src.kode_rute = kode;
        match = list.find((x) => String(x.kode_rute).toUpperCase() === kode);
      } else if (entity === 'JenisBus') {
        const label = String(src.label || '').trim();
        if (!label) continue;
        match = list.find(
          (x) =>
            String(x.label).trim().toLowerCase() === label.toLowerCase() &&
            String(x.tipe_bus_id || '') === String(src.tipe_bus_id || '') &&
            String(x.operator_id || '') === String(src.operator_id || '')
        );
      } else if (entity === 'Sales') {
        const nama = String(src.nama || '').trim();
        const nikNorm = String(src.nik || '').trim().toLowerCase();
        if (!nama) continue;
        match = list.find((x) => {
          const sameNik = nikNorm && String(x.nik || '').trim().toLowerCase() === nikNorm;
          const sameName = String(x.nama || '').trim().toLowerCase() === nama.toLowerCase();
          return Boolean(sameNik || sameName);
        });
      } else if (entity === 'ChecklistNote') {
        const teks = String(src.teks || '').trim();
        if (!teks) continue;
        src.teks = teks;
        src.urutan = Number(src.urutan || list.length + 1);
        match = list.find((x) => String(x.teks || '').trim().toLowerCase() === teks.toLowerCase());
      } else if (entity === 'AlasanPerubahan') {
        const nama = String(src.nama || '').trim();
        const kat = String(src.kategori || 'LAINNYA').trim().toUpperCase();
        if (!nama) continue;
        src.nama = nama;
        src.kategori = kat;
        match = list.find(
          (x) =>
            String(x.nama || '').trim().toLowerCase() === nama.toLowerCase() &&
            String(x.kategori || '').trim().toUpperCase() === kat
        );
      } else if (entity === 'Media') {
        const nama = String(src.nama || '').trim();
        if (!nama) continue;
        src.nama = nama;
        src.eksklusif = Boolean(src.eksklusif);
        match = list.find((x) => String(x.nama || '').trim().toLowerCase() === nama.toLowerCase());
      } else {
        const nama = String(src.nama || '').trim();
        if (!nama) continue;
        src.nama = nama;
        match = list.find((x) => String(x.nama || '').trim().toLowerCase() === nama.toLowerCase());
      }
      if (match) {
        Object.assign(match, src, { aktif: true, updated_at: now });
        updated++;
      } else {
        list.push({
          ...src,
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
        });
        added++;
      }
    }
    pushAudit(state, user.username, entity, 'IMPORT', 'IMPORT_BATCH', '', `Tambah: ${added}, Update: ${updated}`, 'Impor Excel');
    return { ok: true, data: { added, updated, rows: clone(list) } as T, error: null };
  }

  if (action === 'importOrdersBatch') {
    const rows = (payload.rows as Array<Record<string, unknown>>) || [];
    const autoCreateMaster = payload.autoCreateMaster !== false;
    if (!rows.length) {
      return { ok: false, data: null, error: 'Tidak ada baris order untuk diimpor.' };
    }

    const now = new Date().toISOString();
    const changed: Record<string, boolean> = {};
    const createdMasterCount: Record<string, number> = {
      Agency: 0, Sales: 0, Rute: 0, TipeBus: 0, Operator: 0, Armada: 0, Media: 0,
    };
    const prefix = state.setelan.find((s) => s.kunci === 'prefix_order')?.nilai || 'BRD';
    let createdOrders = 0;
    let createdBaris = 0;
    let createdUnits = 0;
    let skipped = 0;

    const findOrCreateAgency = (nama: string) => {
      const clean = nama.trim();
      if (!clean) return null;
      let found = state.master.Agency.find((a) => a.nama.trim().toLowerCase() === clean.toLowerCase());
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Agency = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, nama: clean, pic: '', telepon: '', alamat: '' };
      state.master.Agency.push(found);
      changed.Agency = true;
      createdMasterCount.Agency++;
      return found;
    };

    const findOrCreateSales = (nama: string, nik: string, telepon: string) => {
      const clean = nama.trim();
      if (!clean) return null;
      const nikNorm = nik.trim().toLowerCase();
      let found = state.master.Sales.find((s) => {
        const sameNik = nikNorm && s.nik.trim().toLowerCase() === nikNorm;
        const sameName = s.nama.trim().toLowerCase() === clean.toLowerCase();
        return Boolean(sameNik || sameName);
      });
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Sales = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, nama: clean, nik: nik.trim(), telepon: telepon.trim() };
      state.master.Sales.push(found);
      changed.Sales = true;
      createdMasterCount.Sales++;
      return found;
    };

    const findOrCreateRute = (kodeRute: string, namaRute: string) => {
      const kode = kodeRute.trim().toUpperCase();
      if (!kode) return null;
      let found = state.master.Rute.find((r) => r.kode_rute.trim().toUpperCase() === kode);
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Rute = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, kode_rute: kode, nama_rute: namaRute.trim() || kode, layanan: 'BRT' };
      state.master.Rute.push(found);
      changed.Rute = true;
      createdMasterCount.Rute++;
      return found;
    };

    const findOrCreateTipe = (namaTipe: string) => {
      const clean = namaTipe.trim();
      if (!clean) return null;
      let found = state.master.TipeBus.find((t) => t.nama.trim().toLowerCase() === clean.toLowerCase());
      if (found) return found;
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, nama: clean };
      state.master.TipeBus.push(found);
      changed.TipeBus = true;
      createdMasterCount.TipeBus++;
      return found;
    };

    const findOrCreateOperator = (namaOp: string) => {
      const clean = namaOp.trim();
      if (!clean) return null;
      let found = state.master.Operator.find((o) => o.nama.trim().toLowerCase() === clean.toLowerCase());
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Operator = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, nama: clean };
      state.master.Operator.push(found);
      changed.Operator = true;
      createdMasterCount.Operator++;
      return found;
    };

    const findOrCreateMedia = (namaMedia: string, kategori: string) => {
      const clean = namaMedia.trim();
      if (!clean) return null;
      let found = state.master.Media.find((m) => m.nama.trim().toLowerCase() === clean.toLowerCase());
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Media = true; }
        return found;
      }
      if (!autoCreateMaster) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, kategori: kategori.trim().toUpperCase() || 'EKSTERIOR', nama: clean, eksklusif: clean.toLowerCase().includes('full body') };
      state.master.Media.push(found);
      changed.Media = true;
      createdMasterCount.Media++;
      return found;
    };

    const findOrCreateArmada = (nomorBody: string, tipeBusId: string, operatorId: string) => {
      const clean = nomorBody.trim();
      const norm = normalizeNomorBody(clean);
      if (!norm) return null;
      let found = state.master.Armada.find((a) => a.nomor_body_norm === norm);
      if (found) {
        if (!found.aktif) { found.aktif = true; found.updated_at = now; changed.Armada = true; }
        if (!found.tipe_bus_id && tipeBusId) { found.tipe_bus_id = tipeBusId; changed.Armada = true; }
        if (!found.operator_id && operatorId) { found.operator_id = operatorId; changed.Armada = true; }
        return found;
      }
      if (!autoCreateMaster || !tipeBusId || !operatorId) return null;
      found = { id: generateId(), created_at: now, updated_at: now, created_by: user.username, aktif: true, nomor_body: clean, nomor_body_norm: norm, tipe_bus_id: tipeBusId, operator_id: operatorId, jenis_bus_id: '' };
      state.master.Armada.push(found);
      changed.Armada = true;
      createdMasterCount.Armada++;
      return found;
    };

    const orderByNo = new Map(state.orders.map((o) => [o.no_order.trim().toUpperCase(), o]));
    const barisByKey = new Map(
      state.barisOrders.map((b) => [
        `${b.order_id}|${b.brand.trim().toLowerCase()}|${b.rute_id}|${b.tipe_bus_id}|${String(b.operator_id || '').trim()}|${b.tanggal_awal.slice(0, 10)}|${b.tanggal_akhir.slice(0, 10)}`,
        b,
      ])
    );
    const existingUnitKey = new Set(
      state.unitMedia.filter((u) => u.aktif).map((u) => `${u.baris_order_id}|${u.armada_id}|${u.media_id}`)
    );
    const barisBusSets = new Map<string, Set<string>>();

    for (const r of rows) {
      let noOrder = String(r.no_order || '').trim().toUpperCase();
      const brand = String(r.brand || '').trim();
      const agencyNama = String(r.agency || '').trim();
      const salesNama = String(r.sales || '').trim();
      const salesNik = String(r.sales_nik || '').trim();
      const salesTelp = String(r.sales_telepon || '').trim();
      const kodeRute = String(r.rute || '').trim().toUpperCase();
      const tipeNama = String(r.tipe_bus || '').trim();
      const operatorNama = String(r.operator || '').trim();
      const nomorBody = String(r.nomor_body || '').trim();
      const mediaRaw = String(r.media || '').trim();
      const katMedia = String(r.kategori_media || '').trim();
      const tglAwal = String(r.tanggal_awal || '').slice(0, 10);
      const tglAkhir = String(r.tanggal_akhir || '').slice(0, 10);
      const tglOrder = String(r.tanggal_order || tglAwal || now.slice(0, 10)).slice(0, 10);
      const polaHari: 'HARI_KERJA' | 'SETIAP_HARI' = String(r.pola_hari || '').toUpperCase().includes('KERJA') ? 'HARI_KERJA' : 'SETIAP_HARI';
      const catatan = String(r.catatan || '').trim();

      if (!brand || !agencyNama || !kodeRute || !tipeNama || !mediaRaw || !nomorBody || !tglAwal || !tglAkhir) {
        skipped++;
        continue;
      }

      const ag = findOrCreateAgency(agencyNama);
      const sl = salesNama ? findOrCreateSales(salesNama, salesNik, salesTelp) : null;
      const rt = findOrCreateRute(kodeRute, String(r.nama_rute || kodeRute));
      const tp = findOrCreateTipe(tipeNama);
      const existingArm = state.master.Armada.find((a) => a.nomor_body_norm === normalizeNomorBody(nomorBody));
      const op = operatorNama
        ? findOrCreateOperator(operatorNama)
        : (existingArm?.operator_id ? state.master.Operator.find((o) => o.id === existingArm.operator_id) || null : null);
      if (!ag || !rt || !tp || !op) { skipped++; continue; }

      const arm = findOrCreateArmada(nomorBody, tp.id, op.id);
      if (!arm) { skipped++; continue; }

      const mediaIds: string[] = [];
      for (const mn of mediaRaw.split(/[;,]+/).map((s) => s.trim()).filter(Boolean)) {
        const md = findOrCreateMedia(mn, katMedia);
        if (md && !mediaIds.includes(md.id)) mediaIds.push(md.id);
      }
      if (mediaIds.length === 0) { skipped++; continue; }

      if (!noOrder) {
        const yr = tglOrder.slice(0, 4) || now.slice(0, 4);
        const seq = state.orders.filter((o) => o.no_order.startsWith(`${prefix}-${yr}-`)).length + 1;
        noOrder = `${prefix}-${yr}-${String(seq).padStart(4, '0')}`;
      }

      let orderRec = orderByNo.get(noOrder);
      if (!orderRec) {
        orderRec = {
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          no_order: noOrder,
          tanggal_order: tglOrder,
          agency_id: ag.id,
          sales_id: sl?.id || '',
          pic_mitra: sl?.nama || salesNama,
          catatan: catatan || 'Impor data order aktif',
          status: 'PERSIAPAN',
        };
        state.orders.unshift(orderRec);
        orderByNo.set(noOrder, orderRec);
        createdOrders++;
      }

      const bKey = `${orderRec.id}|${brand.toLowerCase()}|${rt.id}|${tp.id}|${op.id}|${tglAwal}|${tglAkhir}`;
      let boRec = barisByKey.get(bKey);
      if (!boRec) {
        boRec = {
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          order_id: orderRec.id,
          brand,
          rute_id: rt.id,
          tipe_bus_id: tp.id,
          operator_id: op.id,
          jenis_bus_id: '',
          media_ids: [...mediaIds],
          jumlah_unit: 0,
          tanggal_awal: tglAwal,
          tanggal_akhir: tglAkhir,
          pola_hari: polaHari,
          target_tayang: null,
        };
        state.barisOrders.push(boRec);
        barisByKey.set(bKey, boRec);
        createdBaris++;
      } else {
        for (const mid of mediaIds) {
          if (!boRec.media_ids.includes(mid)) boRec.media_ids.push(mid);
        }
      }

      if (!barisBusSets.has(boRec.id)) {
        barisBusSets.set(
          boRec.id,
          new Set(state.unitMedia.filter((u) => u.aktif && u.baris_order_id === boRec!.id).map((u) => u.armada_id))
        );
      }

      let addedForBus = false;
      for (const mid of mediaIds) {
        const uk = `${boRec.id}|${arm.id}|${mid}`;
        if (existingUnitKey.has(uk)) continue;
        state.unitMedia.push({
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          baris_order_id: boRec.id,
          armada_id: arm.id,
          media_id: mid,
          status: 'AKTIF',
          target_tayang: null,
          tanggal_mulai_tayang: tglAwal,
          tanggal_akhir_hitung: tglAkhir,
          induk_unit_id: '',
          status_nobody: 'TERKONFIRMASI',
        });
        existingUnitKey.add(uk);
        barisBusSets.get(boRec.id)!.add(arm.id);
        createdUnits++;
        addedForBus = true;
      }
      if (!addedForBus && !barisBusSets.get(boRec.id)!.has(arm.id)) skipped++;
    }

    barisBusSets.forEach((set, bid) => {
      const target = state.barisOrders.find((b) => b.id === bid);
      if (target) target.jumlah_unit = Math.max(1, set.size);
    });

    const touchedOrderIds = new Set(
      Array.from(barisBusSets.keys())
        .map((bid) => state.barisOrders.find((b) => b.id === bid)?.order_id || '')
        .filter(Boolean)
    );
    touchedOrderIds.forEach((oid) => {
      syncDemoOrderStatus(state, oid, user.username, 'Impor data order aktif');
    });

    const updatedMaster: Record<string, unknown[]> = {};
    for (const k of Object.keys(changed)) {
      if (changed[k]) {
        updatedMaster[k] = clone(state.master[k as keyof typeof state.master] as unknown[]);
      }
    }

    pushAudit(state, user.username, 'Order', 'IMPORT', 'IMPORT_ORDERS_BATCH', '', `Order: ${createdOrders}, Baris: ${createdBaris}, Unit: ${createdUnits}, Skip: ${skipped}`, 'Impor order aktif');

    return {
      ok: true,
      data: {
        createdOrders,
        createdBaris,
        createdUnits,
        skipped,
        createdMasterCount,
        updatedMaster,
        orders: clone(state.orders),
        barisOrders: clone(state.barisOrders),
        unitMedia: clone(state.unitMedia),
      } as T,
      error: null,
    };
  }

  // Admin actions
  if (['listUsers', 'saveUser', 'resetUserPin', 'unlockUser', 'setUserActive', 'saveSetelan'].includes(action)) {
    if (user.peran !== 'ADMIN') {
      return { ok: false, data: null, error: 'Akses ditolak. Fitur ini khusus Admin.' };
    }
  }

  if (action === 'listUsers') {
    return { ok: true, data: state.pengguna.map(sanitize) as T, error: null };
  }

  if (action === 'saveUser') {
    const item = payload.item as Partial<UserProfile>;
    const nama = String(item.nama || '').trim();
    const username = String(item.username || '').trim().toLowerCase();
    const peran = String(item.peran || 'PETUGAS').toUpperCase() as UserRole;
    if (!nama || !username || !['ADMIN', 'KOORDINATOR', 'PETUGAS'].includes(peran)) {
      return { ok: false, data: null, error: 'Nama, username, dan peran yang valid wajib diisi.' };
    }
    if (state.pengguna.some((u) => u.id !== item.id && u.username.toLowerCase() === username)) {
      return { ok: false, data: null, error: 'Username sudah digunakan.' };
    }
    const now = new Date().toISOString();
    if (item.id) {
      const target = state.pengguna.find((u) => u.id === item.id);
      if (!target) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
      const old = JSON.stringify(sanitize(target));
      target.nama = nama;
      target.username = username;
      target.peran = peran;
      target.nik = String(item.nik || '').trim();
      target.bidang = String(item.bidang || '').trim();
      target.updated_at = now;
      pushAudit(state, user.username, 'Pengguna', target.id, 'UPDATE', old, JSON.stringify(sanitize(target)), 'Edit pengguna');
      return { ok: true, data: sanitize(target) as T, error: null };
    } else {
      const initialPin = randomSixDigitPin();
      const salt = generateId();
      const created: DemoUserRecord = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        nama,
        username,
        pin_hash: await sha256Hex(`${salt}:${initialPin}`),
        salt,
        peran,
        nik: String(item.nik || '').trim(),
        bidang: String(item.bidang || '').trim(),
        gagal_login: 0,
        terkunci_sampai: '',
        wajib_ganti_pin: true,
      };
      state.pengguna.push(created);
      pushAudit(state, user.username, 'Pengguna', created.id, 'CREATE', '', `${username} (${peran})`, 'Tambah pengguna');
      return { ok: true, data: { user: sanitize(created), pin_sementara: initialPin } as T, error: null };
    }
  }

  if (action === 'resetUserPin') {
    const id = String(payload.id || '');
    const target = state.pengguna.find((u) => u.id === id);
    if (!target) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
    const newPin = randomSixDigitPin();
    target.salt = generateId();
    target.pin_hash = await sha256Hex(`${target.salt}:${newPin}`);
    target.gagal_login = 0;
    target.terkunci_sampai = '';
    target.wajib_ganti_pin = true;
    target.updated_at = new Date().toISOString();
    pushAudit(state, user.username, 'Pengguna', id, 'RESET_PIN', '', 'PIN direset & wajib ganti', 'Reset PIN admin');
    return { ok: true, data: { pin_sementara: newPin, user: sanitize(target) } as T, error: null };
  }

  if (action === 'unlockUser') {
    const id = String(payload.id || '');
    const target = state.pengguna.find((u) => u.id === id);
    if (!target) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
    target.gagal_login = 0;
    target.terkunci_sampai = '';
    target.updated_at = new Date().toISOString();
    pushAudit(state, user.username, 'Pengguna', id, 'UNLOCK', '', 'Kunci akun dibuka', 'Unlock admin');
    return { ok: true, data: sanitize(target) as T, error: null };
  }

  if (action === 'setUserActive') {
    const id = String(payload.id || '');
    const aktif = Boolean(payload.aktif);
    if (id === user.id && !aktif) {
      return { ok: false, data: null, error: 'Anda tidak dapat menonaktifkan akun sendiri.' };
    }
    const target = state.pengguna.find((u) => u.id === id);
    if (!target) return { ok: false, data: null, error: 'Pengguna tidak ditemukan.' };
    target.aktif = aktif;
    target.updated_at = new Date().toISOString();
    pushAudit(state, user.username, 'Pengguna', id, aktif ? 'RESTORE' : 'DEACTIVATE', '', String(aktif), 'Status akun');
    return { ok: true, data: sanitize(target) as T, error: null };
  }

  if (action === 'saveSetelan') {
    const updates = (payload.updates as Array<{ kunci: string; nilai: string }>) || [];
    const now = new Date().toISOString();
    for (const u of updates) {
      const existing = state.setelan.find((s) => s.kunci === u.kunci);
      if (existing) {
        existing.nilai = String(u.nilai);
        existing.updated_at = now;
      } else {
        state.setelan.push({
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          kunci: u.kunci,
          nilai: String(u.nilai),
        });
      }
    }
    pushAudit(state, user.username, 'Setelan', 'SETELAN', 'UPDATE', '', `${updates.length} parameter`, 'Perbarui setelan');
    return { ok: true, data: clone(state.setelan) as T, error: null };
  }

  if (action === 'listAuditLog') {
    if (!['ADMIN', 'KOORDINATOR'].includes(user.peran)) {
      return { ok: false, data: null, error: 'Akses ditolak.' };
    }
    const q = String(payload.q || '').trim().toLowerCase();
    const entitas = String(payload.entitas || '').trim();
    let rows = [...state.auditLog];
    if (entitas) rows = rows.filter((r) => r.entitas === entitas);
    if (q) {
      rows = rows.filter(
        (r) =>
          r.pengguna.toLowerCase().includes(q) ||
          r.aksi.toLowerCase().includes(q) ||
          r.entitas.toLowerCase().includes(q) ||
          r.alasan.toLowerCase().includes(q)
      );
    }
    return { ok: true, data: clone(rows.slice(0, 200)) as T, error: null };
  }

  // ==================== TAHAP 4: IMPOR, HITUNG TAYANG, KEPUTUSAN ====================
  if (
    [
      'importDispatchChunk',
      'importRealisasiChunk',
      'saveTayangHasilBatch',
      'recalculateTayang',
      'verifyTayangBatch',
      'holdTayang',
      'unholdTayang',
      'extendUnitMedia',
      'stopUnitMedia',
      'replaceActiveUnitMedia',
      'replaceBrandUnitMedia',
    ].includes(action)
  ) {
    if (!['ADMIN', 'KOORDINATOR'].includes(user.peran)) {
      return { ok: false, data: null, error: 'Akses ditolak. Fitur ini khusus Admin atau Koordinator.' };
    }
  }

  const getAlasanLabel = (alasanId: string) =>
    state.master.AlasanPerubahan.find((a) => a.id === alasanId)?.nama || alasanId;

  const parseMinutesDiff = (start: string, end: string): number => {
    const m1 = String(start || '').match(/^(\d{1,2}):(\d{2})/);
    const m2 = String(end || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m1 || !m2) return 0;
    const t1 = Number(m1[1]) * 60 + Number(m1[2]);
    const t2 = Number(m2[1]) * 60 + Number(m2[2]);
    return t2 >= t1 ? t2 - t1 : t2 + 1440 - t1;
  };

  const isWorkday = (isoDate: string): boolean => {
    const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
    const day = d.getUTCDay();
    return day >= 1 && day <= 5;
  };

  const enumerateDates = (start: string, end: string): string[] => {
    const res: string[] = [];
    if (!start || !end || start > end) return res;
    const cur = new Date(`${start.slice(0, 10)}T00:00:00Z`);
    const lim = new Date(`${end.slice(0, 10)}T00:00:00Z`);
    let guard = 0;
    while (cur.getTime() <= lim.getTime() && guard < 180) {
      res.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
      guard += 1;
    }
    return res;
  };

  if (action === 'importDispatchChunk') {
    const rows = (payload.rows as Array<Record<string, unknown>>) || [];
    const namaFile = String(payload.nama_file || 'dispatch.xlsx').trim();
    const unggahanIdInput = String(payload.unggahan_id || '').trim();
    const totalAsli = Number(payload.baris_asli || rows.length);
    const now = new Date().toISOString();

    let unggahan: UnggahanTayang | undefined = unggahanIdInput
      ? state.unggahanTayang.find((u) => u.id === unggahanIdInput)
      : undefined;
    if (!unggahan) {
      unggahan = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis: 'DISPATCH',
        nama_file: namaFile,
        tanggal_min: '',
        tanggal_maks: '',
        baris_asli: totalAsli,
        baris_disimpan: 0,
      };
      state.unggahanTayang.unshift(unggahan);
    }

    const existingKeys = new Set(state.dataDispatch.filter((d) => d.aktif).map((d) => d.kunci_unik));
    let savedCount = 0;
    let dupCount = 0;
    const added: DataDispatch[] = [];

    for (const r of rows) {
      const tanggal = String(r.tanggal || '').slice(0, 10);
      const bodyNorm = normalizeNomorBody(String(r.nomor_body_norm || r.nomor_body || ''));
      const kodeDo = String(r.kode_do || '').trim();
      const kodeTrip = String(r.kode_trip || '').trim();
      const kodeRute = String(r.kode_rute || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!tanggal || !bodyNorm) continue;
      const kunciUnik = String(r.kunci_unik || `${tanggal}|${bodyNorm}|${kodeDo}|${kodeTrip}|${kodeRute}`);
      if (existingKeys.has(kunciUnik)) {
        dupCount += 1;
        continue;
      }
      existingKeys.add(kunciUnik);
      const item: DataDispatch = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        kunci_unik: kunciUnik,
        kode_do: kodeDo,
        kode_trip: kodeTrip,
        tanggal,
        nomor_body_norm: bodyNorm,
        kode_rute: kodeRute,
        jadwal_mulai: String(r.jadwal_mulai || '').trim(),
        jadwal_selesai: String(r.jadwal_selesai || '').trim(),
        unggahan_id: unggahan.id,
      };
      state.dataDispatch.push(item);
      added.push(item);
      savedCount += 1;
      if (!unggahan.tanggal_min || tanggal < unggahan.tanggal_min) unggahan.tanggal_min = tanggal;
      if (!unggahan.tanggal_maks || tanggal > unggahan.tanggal_maks) unggahan.tanggal_maks = tanggal;
    }
    unggahan.baris_disimpan += savedCount;
    unggahan.baris_asli = Math.max(unggahan.baris_asli, totalAsli);
    unggahan.updated_at = now;

    if (Boolean(payload.is_last_chunk)) {
      pushAudit(state, user.username, 'UnggahanTayang', unggahan.id, 'IMPORT_DISPATCH', '', `${namaFile} (${unggahan.baris_disimpan} disimpan)`, 'Impor data Dispatch');
    }

    return {
      ok: true,
      data: {
        unggahan: clone(unggahan),
        saved: savedCount,
        duplicates: dupCount,
        added: clone(added),
      } as T,
      error: null,
    };
  }

  if (action === 'importRealisasiChunk') {
    const rows = (payload.rows as Array<Record<string, unknown>>) || [];
    const namaFile = String(payload.nama_file || 'realisasi.xlsx').trim();
    const unggahanIdInput = String(payload.unggahan_id || '').trim();
    const totalAsli = Number(payload.baris_asli || rows.length);
    const now = new Date().toISOString();

    let unggahan: UnggahanTayang | undefined = unggahanIdInput
      ? state.unggahanTayang.find((u) => u.id === unggahanIdInput)
      : undefined;
    if (!unggahan) {
      unggahan = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis: 'REALISASI',
        nama_file: namaFile,
        tanggal_min: '',
        tanggal_maks: '',
        baris_asli: totalAsli,
        baris_disimpan: 0,
      };
      state.unggahanTayang.unshift(unggahan);
    }

    const existingKeys = new Set(
      state.dataRealisasi
        .filter((r) => r.aktif)
        .map((r) => `${r.tanggal}|${normalizeNomorBody(r.nomor_body_norm)}|${String(r.kode_rute || '').trim().toUpperCase().replace(/\s+/g, '')}`)
    );
    let savedCount = 0;
    let dupCount = 0;
    const added: DataRealisasi[] = [];

    for (const r of rows) {
      const tanggal = String(r.tanggal || '').slice(0, 10);
      const bodyNorm = normalizeNomorBody(String(r.nomor_body_norm || r.nomor_body || ''));
      const kodeRute = String(r.kode_rute || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!tanggal || !bodyNorm) continue;
      const key = `${tanggal}|${bodyNorm}|${kodeRute}`;
      if (existingKeys.has(key)) {
        dupCount += 1;
        continue;
      }
      existingKeys.add(key);
      const item: DataRealisasi = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        tanggal,
        nomor_body_norm: bodyNorm,
        kode_rute: kodeRute,
        kode_kontrak_renops: String(r.kode_kontrak_renops || '').trim(),
        layanan: String(r.layanan || '').trim(),
        unggahan_id: unggahan.id,
      };
      state.dataRealisasi.push(item);
      added.push(item);
      savedCount += 1;
      if (!unggahan.tanggal_min || tanggal < unggahan.tanggal_min) unggahan.tanggal_min = tanggal;
      if (!unggahan.tanggal_maks || tanggal > unggahan.tanggal_maks) unggahan.tanggal_maks = tanggal;
    }
    unggahan.baris_disimpan += savedCount;
    unggahan.baris_asli = Math.max(unggahan.baris_asli, totalAsli);
    unggahan.updated_at = now;

    if (Boolean(payload.is_last_chunk)) {
      pushAudit(state, user.username, 'UnggahanTayang', unggahan.id, 'IMPORT_REALISASI', '', `${namaFile} (${unggahan.baris_disimpan} disimpan)`, 'Impor data Realisasi');
    }

    return {
      ok: true,
      data: {
        unggahan: clone(unggahan),
        saved: savedCount,
        duplicates: dupCount,
        added: clone(added),
      } as T,
      error: null,
    };
  }

  if (action === 'recalculateTayang') {
    const now = new Date().toISOString();
    const today = new Date().toISOString().slice(0, 10);
    const dispatchDates = state.dataDispatch.filter((d) => d.aktif).map((d) => d.tanggal);
    const realisasiDates = state.dataRealisasi.filter((r) => r.aktif).map((r) => r.tanggal);
    const allDates = [...dispatchDates, ...realisasiDates].sort();
    const minDataDate = String(payload.tanggal_min || allDates[0] || '');
    const maxDataDate = String(payload.tanggal_maks || allDates[allDates.length - 1] || today);

    const armadaMap = new Map(state.master.Armada.map((a) => [a.id, a]));
    const ruteMap = new Map(state.master.Rute.map((r) => [r.id, r]));
    const boMap = new Map(state.barisOrders.map((b) => [b.id, b]));

    const eligibleUnits = state.unitMedia.filter(
      (u) =>
        u.aktif &&
        u.tanggal_mulai_tayang &&
        ['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'].includes(u.status)
    );

    const normRute = (v: unknown) => String(v || '').trim().toUpperCase().replace(/\s+/g, '');

    // Indeks utama 3 kunci: tanggal | nomor_body_norm | kode_rute
    const dispByExactKey = new Map<string, DataDispatch[]>();
    // Indeks sekunder (tanggal | nomor_body_norm) khusus untuk mendeteksi RUTE_BERBEDA
    const dispByBodyDate = new Map<string, DataDispatch[]>();
    for (const d of state.dataDispatch) {
      if (!d.aktif) continue;
      const dt = String(d.tanggal || '').slice(0, 10);
      const bn = normalizeNomorBody(d.nomor_body_norm);
      const rt = normRute(d.kode_rute);
      const ek = `${dt}|${bn}|${rt}`;
      const bk = `${dt}|${bn}`;
      const el = dispByExactKey.get(ek) || [];
      el.push(d);
      dispByExactKey.set(ek, el);
      const bl = dispByBodyDate.get(bk) || [];
      bl.push(d);
      dispByBodyDate.set(bk, bl);
    }

    const realByExactKey = new Map<string, DataRealisasi[]>();
    const realByBodyDate = new Map<string, DataRealisasi[]>();
    for (const r of state.dataRealisasi) {
      if (!r.aktif) continue;
      const dt = String(r.tanggal || '').slice(0, 10);
      const bn = normalizeNomorBody(r.nomor_body_norm);
      const rt = normRute(r.kode_rute);
      const ek = `${dt}|${bn}|${rt}`;
      const bk = `${dt}|${bn}`;
      const el = realByExactKey.get(ek) || [];
      el.push(r);
      realByExactKey.set(ek, el);
      const bl = realByBodyDate.get(bk) || [];
      bl.push(r);
      realByBodyDate.set(bk, bl);
    }

    let createdCount = 0;
    let updatedCount = 0;
    const touchedUnits: UnitMedia[] = [];

    for (const um of eligibleUnits) {
      const bo = boMap.get(um.baris_order_id);
      const bus = armadaMap.get(um.armada_id);
      const rute = bo ? ruteMap.get(bo.rute_id) : undefined;
      if (!bo || !bus || !rute) continue;

      const bodyNorm = normalizeNomorBody(bus.nomor_body_norm || bus.nomor_body);
      const expectedRute = normRute(rute.kode_rute);
      const startDate = um.tanggal_mulai_tayang > minDataDate && minDataDate ? um.tanggal_mulai_tayang : minDataDate || um.tanggal_mulai_tayang;
      const effectiveEnd = um.tanggal_akhir_hitung && um.tanggal_akhir_hitung < maxDataDate ? um.tanggal_akhir_hitung : maxDataDate;
      const rangeDates = enumerateDates(startDate, effectiveEnd);

      for (const dt of rangeDates) {
        if (dt < um.tanggal_mulai_tayang) continue;
        if (um.tanggal_akhir_hitung && dt > um.tanggal_akhir_hitung) continue;
        if (bo.pola_hari === 'HARI_KERJA' && !isWorkday(dt)) continue;

        const exactKey = `${dt}|${bodyNorm}|${expectedRute}`;
        const bodyDateKey = `${dt}|${bodyNorm}`;
        const dMatched = dispByExactKey.get(exactKey) || [];
        const rMatched = realByExactKey.get(exactKey) || [];
        const dAny = dispByBodyDate.get(bodyDateKey) || [];
        const rAny = realByBodyDate.get(bodyDateKey) || [];

        const otherRutes = Array.from(
          new Set(
            [...dAny.map((d) => normRute(d.kode_rute)), ...rAny.map((r) => normRute(r.kode_rute))].filter(
              (x) => x && x !== expectedRute
            )
          )
        );

        let sumber: TayangHarian['sumber'] = 'KOSONG';
        let anomali: TayangAnomali = 'TIDAK_MUNCUL';
        let jumlahTrip = 0;
        let durasiMenit = 0;
        let ruteLain = otherRutes.join(', ');

        if (dMatched.length > 0 || rMatched.length > 0) {
          // Match tepat 3 kunci: tanggal + nomor_body_norm + kode_rute
          sumber = dMatched.length > 0 && rMatched.length > 0 ? 'KEDUANYA' : dMatched.length > 0 ? 'DISPATCH' : 'REALISASI';
          jumlahTrip = dMatched.length > 0 ? dMatched.length : rMatched.length;
          durasiMenit = dMatched.reduce((acc, d) => acc + parseMinutesDiff(d.jadwal_mulai, d.jadwal_selesai), 0);
          anomali = dMatched.length > 0 ? 'NORMAL' : 'HANYA_REALISASI';
        } else if (dAny.length > 0 || rAny.length > 0) {
          // Bus beroperasi pada tanggal tersebut tetapi tidak ada pada kode rute order
          sumber = dAny.length > 0 && rAny.length > 0 ? 'KEDUANYA' : dAny.length > 0 ? 'DISPATCH' : 'REALISASI';
          jumlahTrip = dAny.length > 0 ? dAny.length : rAny.length;
          durasiMenit = dAny.reduce((acc, d) => acc + parseMinutesDiff(d.jadwal_mulai, d.jadwal_selesai), 0);
          anomali = 'RUTE_BERBEDA';
          if (!ruteLain) {
            ruteLain = Array.from(
              new Set([...dAny.map((d) => normRute(d.kode_rute)), ...rAny.map((r) => normRute(r.kode_rute))].filter(Boolean))
            ).join(', ');
          }
        }

        const existing = state.tayangHarian.find((t) => t.aktif && t.unit_media_id === um.id && t.tanggal === dt);
        if (existing) {
          // Jangan menimpa baris yang sudah diverifikasi atau ditahan manual
          if (existing.status === 'DRAFT') {
            existing.sumber = sumber;
            existing.jumlah_trip = jumlahTrip;
            existing.durasi_menit = durasiMenit;
            existing.rute_lain = ruteLain;
            existing.anomali = anomali;
            existing.updated_at = now;
            updatedCount += 1;
          }
        } else {
          state.tayangHarian.push({
            id: generateId(),
            created_at: now,
            updated_at: now,
            created_by: user.username,
            aktif: true,
            unit_media_id: um.id,
            tanggal: dt,
            sumber,
            jumlah_trip: jumlahTrip,
            durasi_menit: durasiMenit,
            rute_lain: ruteLain,
            anomali,
            status: 'DRAFT',
            alasan_id: '',
            catatan: '',
            diverifikasi_oleh: '',
            tanggal_verifikasi: '',
          });
          createdCount += 1;
        }
      }

      // Perbarui status ke MENUNGGU_KEPUTUSAN bila target terpenuhi atau tanggal akhir terlewati
      if (um.status === 'AKTIF') {
        const verifiedCount = state.tayangHarian.filter(
          (t) => t.aktif && t.unit_media_id === um.id && t.status === 'TERVERIFIKASI'
        ).length;
        const target = um.target_tayang || bo.target_tayang;
        if ((target && verifiedCount >= target) || (bo.tanggal_akhir && today > bo.tanggal_akhir)) {
          um.status = 'MENUNGGU_KEPUTUSAN';
          um.updated_at = now;
          touchedUnits.push(um);
        }
      }
    }

    pushAudit(state, user.username, 'TayangHarian', 'BATCH', 'RECALCULATE', '', `Baru: ${createdCount}, Update: ${updatedCount}`, 'Hitung ulang tayang otomatis');
    return {
      ok: true,
      data: {
        created: createdCount,
        updated: updatedCount,
        tayangHarian: clone(state.tayangHarian.filter((t) => t.aktif)),
        unitMedia: clone(state.unitMedia.filter((u) => u.aktif)),
      } as T,
      error: null,
    };
  }

  if (action === 'saveTayangHasilBatch') {
    const results = (payload.results as Array<Record<string, unknown>>) || [];
    const logs = (payload.logs as Array<Record<string, unknown>>) || [];
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    const newLogs: UnggahanTayang[] = [];
    for (const lg of logs) {
      const jenis = String(lg.jenis || 'DISPATCH').toUpperCase() === 'REALISASI' ? 'REALISASI' : 'DISPATCH';
      const rec: UnggahanTayang = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis,
        nama_file: String(lg.nama_file || `${jenis.toLowerCase()}.xlsx`).trim(),
        tanggal_min: String(lg.tanggal_min || '').slice(0, 10),
        tanggal_maks: String(lg.tanggal_maks || '').slice(0, 10),
        baris_asli: Number(lg.baris_asli || 0),
        baris_disimpan: Number(lg.baris_disimpan || results.length),
      };
      state.unggahanTayang.unshift(rec);
      newLogs.push(rec);
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedLocked = 0;
    const touchedUnitIds = new Set<string>();

    for (const r of results) {
      const umId = String(r.unit_media_id || '');
      const dt = String(r.tanggal || '').slice(0, 10);
      if (!umId || !dt) continue;
      touchedUnitIds.add(umId);

      const existing = state.tayangHarian.find(
        (t) => t.aktif && t.unit_media_id === umId && String(t.tanggal).slice(0, 10) === dt
      );
      if (existing) {
        if (existing.status === 'TERVERIFIKASI' || existing.status === 'DITAHAN') {
          skippedLocked += 1;
          continue;
        }
        existing.sumber = (String(r.sumber || 'KOSONG').toUpperCase() as TayangHarian['sumber']);
        existing.jumlah_trip = Number(r.jumlah_trip || 0);
        existing.durasi_menit = Number(r.durasi_menit || 0);
        existing.rute_lain = String(r.rute_lain || '').trim();
        existing.anomali = (String(r.anomali || 'TIDAK_MUNCUL').toUpperCase() as TayangAnomali);
        existing.updated_at = now;
        updatedCount += 1;
      } else {
        state.tayangHarian.push({
          id: generateId(),
          created_at: now,
          updated_at: now,
          created_by: user.username,
          aktif: true,
          unit_media_id: umId,
          tanggal: dt,
          sumber: (String(r.sumber || 'KOSONG').toUpperCase() as TayangHarian['sumber']),
          jumlah_trip: Number(r.jumlah_trip || 0),
          durasi_menit: Number(r.durasi_menit || 0),
          rute_lain: String(r.rute_lain || '').trim(),
          anomali: (String(r.anomali || 'TIDAK_MUNCUL').toUpperCase() as TayangAnomali),
          status: 'DRAFT',
          alasan_id: '',
          catatan: '',
          diverifikasi_oleh: '',
          tanggal_verifikasi: '',
        });
        createdCount += 1;
      }
    }

    const boMap = new Map(state.barisOrders.map((b) => [b.id, b]));
    for (const um of state.unitMedia) {
      if (!um.aktif || um.status !== 'AKTIF' || !touchedUnitIds.has(um.id)) continue;
      const bo = boMap.get(um.baris_order_id);
      if (!bo) continue;
      const verifiedCount = state.tayangHarian.filter(
        (t) => t.aktif && t.unit_media_id === um.id && t.status === 'TERVERIFIKASI'
      ).length;
      const target = um.target_tayang || bo.target_tayang;
      const effectiveEnd = um.tanggal_akhir_hitung || bo.tanggal_akhir;
      if ((target && verifiedCount >= target) || (effectiveEnd && today > effectiveEnd)) {
        um.status = 'MENUNGGU_KEPUTUSAN';
        um.updated_at = now;
      }
    }

    pushAudit(
      state,
      user.username,
      'TayangHarian',
      'BATCH',
      'SAVE_HASIL_RINGKAS',
      '',
      `Baru: ${createdCount}, Update: ${updatedCount}, Terkunci: ${skippedLocked}`,
      'Simpan hasil verifikasi tanpa data mentah'
    );

    return {
      ok: true,
      data: {
        created: createdCount,
        updated: updatedCount,
        skippedLocked,
        unggahanTayang: clone(state.unggahanTayang.filter((u) => u.aktif)),
        tayangHarian: clone(state.tayangHarian.filter((t) => t.aktif)),
        unitMedia: clone(state.unitMedia.filter((u) => u.aktif)),
      } as T,
      error: null,
    };
  }

  if (action === 'verifyTayangBatch') {
    const ids = (payload.ids as string[]) || [];
    const mode = String(payload.mode || 'IDS'); // 'ALL_NORMAL' | 'IDS'
    const now = new Date().toISOString();
    const updated: TayangHarian[] = [];
    const touchedUnitIds = new Set<string>();

    for (const row of state.tayangHarian) {
      if (!row.aktif) continue;
      const shouldVerify =
        mode === 'ALL_NORMAL'
          ? row.status === 'DRAFT' && row.anomali === 'NORMAL'
          : ids.includes(row.id) && row.status !== 'TERVERIFIKASI';
      if (shouldVerify) {
        row.status = 'TERVERIFIKASI';
        row.diverifikasi_oleh = user.nama;
        row.tanggal_verifikasi = now;
        row.updated_at = now;
        updated.push(row);
        touchedUnitIds.add(row.unit_media_id);
      }
    }

    // Cek apakah UnitMedia terkait sudah mencapai target
    const today = new Date().toISOString().slice(0, 10);
    const updatedUnits: UnitMedia[] = [];
    for (const uid of touchedUnitIds) {
      const um = state.unitMedia.find((u) => u.id === uid && u.aktif);
      if (!um || um.status !== 'AKTIF') continue;
      const bo = state.barisOrders.find((b) => b.id === um.baris_order_id);
      const verifiedCount = state.tayangHarian.filter(
        (t) => t.aktif && t.unit_media_id === um.id && t.status === 'TERVERIFIKASI'
      ).length;
      const target = um.target_tayang || bo?.target_tayang || null;
      const effectiveEnd = um.tanggal_akhir_hitung || bo?.tanggal_akhir || '';
      if ((target && verifiedCount >= target) || (effectiveEnd && today > effectiveEnd)) {
        um.status = 'MENUNGGU_KEPUTUSAN';
        um.updated_at = now;
        updatedUnits.push(um);
      }
    }

    pushAudit(state, user.username, 'TayangHarian', 'BATCH', 'VERIFY', '', `${updated.length} baris diverifikasi`, mode === 'ALL_NORMAL' ? 'Setujui semua normal' : 'Verifikasi tayang');
    return {
      ok: true,
      data: { updated: clone(updated), unitMedia: clone(updatedUnits) } as T,
      error: null,
    };
  }

  if (action === 'holdTayang') {
    const id = String(payload.id || '');
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) return { ok: false, data: null, error: 'Alasan penahanan tayang (TAHAN_TAYANG) wajib dipilih.' };
    const row = state.tayangHarian.find((t) => t.id === id && t.aktif);
    if (!row) return { ok: false, data: null, error: 'Data tayang harian tidak ditemukan.' };
    const oldStatus = row.status;
    row.status = 'DITAHAN';
    row.alasan_id = alasanId;
    row.catatan = catatan;
    row.diverifikasi_oleh = user.nama;
    row.tanggal_verifikasi = new Date().toISOString();
    row.updated_at = row.tanggal_verifikasi;
    pushAudit(state, user.username, 'TayangHarian', row.id, 'TAHAN_TAYANG', oldStatus, 'DITAHAN', `${getAlasanLabel(alasanId)}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: clone(row) as T, error: null };
  }

  if (action === 'unholdTayang') {
    const id = String(payload.id || '');
    const row = state.tayangHarian.find((t) => t.id === id && t.aktif);
    if (!row) return { ok: false, data: null, error: 'Data tayang harian tidak ditemukan.' };
    const oldStatus = row.status;
    row.status = 'DRAFT';
    row.updated_at = new Date().toISOString();
    pushAudit(state, user.username, 'TayangHarian', row.id, 'LEPAS_TAHAN', oldStatus, 'DRAFT', 'Dikembalikan ke antrean verifikasi');
    return { ok: true, data: clone(row) as T, error: null };
  }

  if (action === 'extendUnitMedia') {
    const unitMediaId = String(payload.unit_media_id || '');
    const tambahanRaw = Number(payload.tambahan);
    if (!Number.isInteger(tambahanRaw) || tambahanRaw < 1) {
      return { ok: false, data: null, error: 'Tambahan hari perpanjangan harus berupa angka bulat minimal 1.' };
    }
    const tambahan = tambahanRaw;
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) return { ok: false, data: null, error: 'Alasan perpanjangan (PERPANJANG) wajib dipilih.' };
    const um = state.unitMedia.find((u) => u.id === unitMediaId && u.aktif);
    if (!um) return { ok: false, data: null, error: 'UnitMedia tidak ditemukan.' };
    if (['DILEPAS', 'DIGANTI', 'DIBATALKAN'].includes(um.status)) {
      return { ok: false, data: null, error: `UnitMedia berstatus ${um.status} tidak dapat diperpanjang.` };
    }
    const bo = state.barisOrders.find((b) => b.id === um.baris_order_id);
    const now = new Date().toISOString();
    const targetLama = Number(um.target_tayang || bo?.target_tayang || 0);
    const targetBaru = targetLama + tambahan;
    um.target_tayang = targetBaru;
    if (um.status === 'MENUNGGU_KEPUTUSAN') um.status = 'AKTIF';
    um.updated_at = now;

    const rec: Perpanjangan = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      unit_media_id: um.id,
      tambahan,
      target_lama: targetLama,
      target_baru: targetBaru,
      alasan_id: alasanId,
      catatan,
    };
    state.perpanjangan.unshift(rec);
    pushAudit(state, user.username, 'UnitMedia', um.id, 'PERPANJANG', `Target ${targetLama}`, `Target ${targetBaru}`, `${getAlasanLabel(alasanId)}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: { unitMedia: clone(um), perpanjangan: clone(rec) } as T, error: null };
  }

  if (action === 'stopUnitMedia') {
    const unitMediaId = String(payload.unit_media_id || '');
    const tanggalKeputusan = String(payload.tanggal_keputusan || new Date().toISOString().slice(0, 10));
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    if (!alasanId) return { ok: false, data: null, error: 'Alasan penghentian (STOP) wajib dipilih.' };
    const um = state.unitMedia.find((u) => u.id === unitMediaId && u.aktif);
    if (!um) return { ok: false, data: null, error: 'UnitMedia tidak ditemukan.' };
    if (['DILEPAS', 'DIGANTI', 'DIBATALKAN', 'DIJADWALKAN_LEPAS'].includes(um.status)) {
      return { ok: false, data: null, error: `UnitMedia berstatus ${um.status} tidak dapat dihentikan.` };
    }
    const now = new Date().toISOString();
    const oldStatus = um.status;
    um.status = 'DIJADWALKAN_LEPAS';
    um.tanggal_akhir_hitung = tanggalKeputusan;
    um.updated_at = now;

    const rec: KeputusanStop = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      unit_media_id: um.id,
      tanggal_keputusan: tanggalKeputusan,
      alasan_id: alasanId,
      catatan,
    };
    state.keputusanStop.unshift(rec);
    pushAudit(state, user.username, 'UnitMedia', um.id, 'STOP', oldStatus, 'DIJADWALKAN_LEPAS', `${getAlasanLabel(alasanId)}${catatan ? ` · ${catatan}` : ''}`);
    return { ok: true, data: { unitMedia: clone(um), keputusanStop: clone(rec) } as T, error: null };
  }

  if (action === 'replaceActiveUnitMedia') {
    const unitLamaId = String(payload.unit_media_id || '');
    const newArmadaId = String(payload.armada_id_baru || '');
    const tanggalGanti = String(payload.tanggal_penggantian || new Date().toISOString().slice(0, 10));
    const alasanId = String(payload.alasan_id || '');
    const catatan = String(payload.catatan || '').trim();
    const buatTugas = Boolean(payload.buat_tugas);
    const depoPoolId = String(payload.depo_pool_id || state.master.DepoPool[0]?.id || '');

    if (!alasanId) return { ok: false, data: null, error: 'Alasan penggantian bus aktif (GANTI_BUS) wajib dipilih.' };
    const umLama = state.unitMedia.find((u) => u.id === unitLamaId && u.aktif);
    if (!umLama) return { ok: false, data: null, error: 'UnitMedia lama tidak ditemukan.' };
    if (!['AKTIF', 'MENUNGGU_KEPUTUSAN'].includes(umLama.status)) {
      return { ok: false, data: null, error: 'Hanya unit berstatus AKTIF atau MENUNGGU_KEPUTUSAN yang dapat diganti melalui fitur ini.' };
    }
    if (!newArmadaId || newArmadaId === umLama.armada_id) {
      return { ok: false, data: null, error: 'Pilih nomor body pengganti yang berbeda.' };
    }

    const bo = state.barisOrders.find((b) => b.id === umLama.baris_order_id && b.aktif);
    if (!bo) return { ok: false, data: null, error: 'Baris order induk tidak ditemukan.' };
    const ord = state.orders.find((o) => o.id === bo.order_id && o.aktif);
    if (!ord) return { ok: false, data: null, error: 'Order kontrak induk tidak ditemukan.' };
    if (!isOrderOpenStatus(ord.status)) {
      return { ok: false, data: null, error: `Tidak dapat mengganti bus karena order kontrak sudah berstatus ${ord.status}.` };
    }

    const mediaRow = state.master.Media.find((m) => m.id === umLama.media_id);
    if (mediaRow?.eksklusif) {
      const occupiedStatuses = ['DIJADWALKAN_PASANG', 'MENUNGGU_PERSETUJUAN', 'AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN', 'DIJADWALKAN_LEPAS'];
      const hasConflict = state.unitMedia.some(
        (u) =>
          u.aktif &&
          u.armada_id === newArmadaId &&
          u.media_id === umLama.media_id &&
          occupiedStatuses.includes(u.status)
      );
      if (hasConflict) {
        return { ok: false, data: null, error: `Nomor body pengganti sudah memakai media eksklusif "${mediaRow.nama}" yang masih aktif.` };
      }
    }

    const now = new Date().toISOString();
    const verifiedCount = state.tayangHarian.filter(
      (t) => t.aktif && t.unit_media_id === umLama.id && t.status === 'TERVERIFIKASI'
    ).length;
    const targetAwal = umLama.target_tayang || bo.target_tayang || null;
    const sisa = targetAwal ? Math.max(1, targetAwal - verifiedCount) : 0;

    umLama.status = 'DIGANTI';
    umLama.tanggal_akhir_hitung = tanggalGanti;
    umLama.updated_at = now;

    const umBaru: UnitMedia = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      baris_order_id: umLama.baris_order_id,
      armada_id: newArmadaId,
      media_id: umLama.media_id,
      status: 'DIJADWALKAN_PASANG',
      target_tayang: targetAwal ? sisa : null,
      tanggal_mulai_tayang: '',
      tanggal_akhir_hitung: '',
      induk_unit_id: umLama.id,
      status_nobody: 'DIUSULKAN',
    };
    state.unitMedia.push(umBaru);

    const gantiRec: Penggantian = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      unit_lama_id: umLama.id,
      unit_baru_id: umBaru.id,
      tanggal_penggantian: tanggalGanti,
      sisa_dipindah: sisa,
      alasan_id: alasanId,
      catatan,
    };
    state.penggantian.unshift(gantiRec);

    const createdTugas: Tugas[] = [];
    if (buatTugas && depoPoolId) {
      const tPasang: Tugas = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis: 'PEMASANGAN',
        baris_order_id: umBaru.baris_order_id,
        armada_id: newArmadaId,
        petugas_id: '',
        tanggal_jadwal: tanggalGanti,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN',
      };
      state.tugas.unshift(tPasang);
      createdTugas.push(tPasang);
    }

    const updatedOrder = bo
      ? syncDemoOrderStatus(state, bo.order_id, user.username, 'Ganti bus aktif')
      : null;

    const oldBus = state.master.Armada.find((a) => a.id === umLama.armada_id)?.nomor_body || umLama.armada_id;
    const newBus = state.master.Armada.find((a) => a.id === newArmadaId)?.nomor_body || newArmadaId;
    pushAudit(state, user.username, 'UnitMedia', umLama.id, 'GANTI_BUS_AKTIF', oldBus, `${newBus} (sisa ${sisa})`, `${getAlasanLabel(alasanId)}${catatan ? ` · ${catatan}` : ''}`);
    return {
      ok: true,
      data: {
        unitLama: clone(umLama),
        unitBaru: clone(umBaru),
        penggantian: clone(gantiRec),
        createdTugas: clone(createdTugas),
        order: updatedOrder,
      } as T,
      error: null,
    };
  }

  if (action === 'replaceBrandUnitMedia') {
    const umId = String(payload.unit_media_id || '').trim();
    const brandBaru = String(payload.brand_baru || '').trim();
    const tglJadwal = String(payload.tanggal_jadwal || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const alasanId = String(payload.alasan_id || '').trim();
    const catatan = String(payload.catatan || '').trim();
    const buatTugas = payload.buat_tugas !== false;
    const depoPoolId = String(payload.depo_pool_id || '').trim();
    const petugasId = String(payload.petugas_id || '').trim();
    const targetRaw = payload.target_tayang_baru;
    const hasTarget = targetRaw !== '' && targetRaw !== null && targetRaw !== undefined;
    const targetBaruNum = hasTarget ? Number(targetRaw) : null;

    if (!umId) return { ok: false, data: null, error: 'Unit media wajib dipilih.' };
    if (!brandBaru) return { ok: false, data: null, error: 'Nama brand / iklan baru wajib diisi.' };
    if (!alasanId) return { ok: false, data: null, error: 'Alasan ganti iklan wajib dipilih.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tglJadwal)) {
      return { ok: false, data: null, error: 'Tanggal jadwal copot-pasang tidak valid.' };
    }
    if (hasTarget && (targetBaruNum === null || !Number.isInteger(targetBaruNum) || targetBaruNum < 1)) {
      return { ok: false, data: null, error: 'Target tayang baru harus berupa angka bulat minimal 1 (atau kosongkan untuk order periode).' };
    }
    if (buatTugas && !depoPoolId) {
      return { ok: false, data: null, error: 'Pilih Depo / Pool untuk tugas copot-pasang otomatis.' };
    }

    const umLama = state.unitMedia.find((u) => u.id === umId && u.aktif);
    if (!umLama) return { ok: false, data: null, error: 'UnitMedia tidak ditemukan.' };
    if (!['AKTIF', 'MENUNGGU_KEPUTUSAN', 'MENUNGGU_PELEPASAN'].includes(umLama.status)) {
      return { ok: false, data: null, error: 'Hanya unit berstatus AKTIF, MENUNGGU_KEPUTUSAN, atau MENUNGGU_PELEPASAN yang dapat diganti iklannya.' };
    }

    const boLama = state.barisOrders.find((b) => b.id === umLama.baris_order_id && b.aktif);
    if (!boLama) return { ok: false, data: null, error: 'Baris order kontrak tidak ditemukan.' };
    const ord = state.orders.find((o) => o.id === boLama.order_id && o.aktif);
    if (!ord) return { ok: false, data: null, error: 'Order kontrak induk tidak ditemukan.' };
    if (!isOrderOpenStatus(ord.status)) {
      return { ok: false, data: null, error: `Tidak dapat ganti iklan karena order kontrak sudah berstatus ${ord.status}.` };
    }

    if (buatTugas) {
      const dupLepas = state.tugas.some(
        (t) =>
          t.aktif &&
          t.jenis === 'PELEPASAN' &&
          t.baris_order_id === boLama.id &&
          t.armada_id === umLama.armada_id &&
          !['DISETUJUI', 'DIBATALKAN'].includes(t.status)
      );
      if (dupLepas) {
        return { ok: false, data: null, error: 'Bus ini sudah memiliki tugas PELEPASAN aktif untuk iklan lama.' };
      }
    }

    const now = new Date().toISOString();
    const oldStatus = umLama.status;
    umLama.status = 'DIJADWALKAN_LEPAS';
    umLama.tanggal_akhir_hitung = tglJadwal;
    umLama.updated_at = now;

    const stopRec: KeputusanStop = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      unit_media_id: umLama.id,
      tanggal_keputusan: tglJadwal,
      alasan_id: alasanId,
      catatan: `Ganti iklan ke "${brandBaru}"${catatan ? ` · ${catatan}` : ''}`,
    };
    state.keputusanStop.unshift(stopRec);

    const boBaru: BarisOrder = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      order_id: boLama.order_id,
      brand: brandBaru,
      rute_id: boLama.rute_id,
      tipe_bus_id: boLama.tipe_bus_id,
      operator_id: boLama.operator_id || '',
      jenis_bus_id: '',
      media_ids: [umLama.media_id],
      jumlah_unit: 1,
      tanggal_awal: boLama.tanggal_awal,
      tanggal_akhir: boLama.tanggal_akhir,
      pola_hari: boLama.pola_hari,
      target_tayang: hasTarget ? targetBaruNum : null,
    };
    state.barisOrders.push(boBaru);

    const umBaru: UnitMedia = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      baris_order_id: boBaru.id,
      armada_id: umLama.armada_id,
      media_id: umLama.media_id,
      status: 'DIJADWALKAN_PASANG',
      target_tayang: hasTarget ? targetBaruNum : null,
      tanggal_mulai_tayang: '',
      tanggal_akhir_hitung: '',
      induk_unit_id: umLama.id,
      status_nobody: 'TERKONFIRMASI',
    };
    state.unitMedia.push(umBaru);

    const gantiRec: Penggantian = {
      id: generateId(),
      created_at: now,
      updated_at: now,
      created_by: user.username,
      aktif: true,
      unit_lama_id: umLama.id,
      unit_baru_id: umBaru.id,
      tanggal_penggantian: tglJadwal,
      sisa_dipindah: 0,
      alasan_id: alasanId,
      catatan: `Ganti iklan: ${boLama.brand} → ${brandBaru}${catatan ? ` · ${catatan}` : ''}`,
    };
    state.penggantian.unshift(gantiRec);

    const createdTugas: Tugas[] = [];
    if (buatTugas) {
      const tLepas: Tugas = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis: 'PELEPASAN',
        baris_order_id: boLama.id,
        armada_id: umLama.armada_id,
        petugas_id: petugasId,
        tanggal_jadwal: tglJadwal,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN',
      };
      const tPasang: Tugas = {
        id: generateId(),
        created_at: now,
        updated_at: now,
        created_by: user.username,
        aktif: true,
        jenis: 'PEMASANGAN',
        baris_order_id: boBaru.id,
        armada_id: umLama.armada_id,
        petugas_id: petugasId,
        tanggal_jadwal: tglJadwal,
        depo_pool_id: depoPoolId,
        status: 'DIJADWALKAN',
      };
      state.tugas.unshift(tPasang, tLepas);
      createdTugas.push(tLepas, tPasang);
    }

    const updatedOrder = syncDemoOrderStatus(state, boLama.order_id, user.username, 'Ganti iklan berpasangan');
    pushAudit(
      state,
      user.username,
      'UnitMedia',
      umLama.id,
      'GANTI_IKLAN',
      `${boLama.brand} (${oldStatus})`,
      `${brandBaru}${hasTarget ? ` (target ${targetBaruNum})` : ' (periode)'}`,
      `${getAlasanLabel(alasanId)}${catatan ? ` · ${catatan}` : ''}`
    );

    return {
      ok: true,
      data: {
        unitLama: clone(umLama),
        unitBaru: clone(umBaru),
        barisOrderBaru: clone(boBaru),
        keputusanStop: clone(stopRec),
        penggantian: clone(gantiRec),
        createdTugas: clone(createdTugas),
        order: updatedOrder,
      } as T,
      error: null,
    };
  }

  return { ok: false, data: null, error: `Action tidak dikenal: ${action}` };
}
