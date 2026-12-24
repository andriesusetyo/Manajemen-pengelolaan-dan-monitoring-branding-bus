import type {
  Agency,
  AlasanPerubahan,
  Armada,
  AuditLogItem,
  BarisOrder,
  BeritaAcaraRecord,
  ChecklistNote,
  DataDispatch,
  DataRealisasi,
  DepoPool,
  FotoRecord,
  JenisBus,
  JenisKerusakan,
  KeputusanStop,
  KunjunganGagal,
  MasterDataMap,
  MatriksMedia,
  Media,
  Operator,
  OrderRecord,
  Penggantian,
  Perpanjangan,
  Renop,
  RiwayatJadwal,
  Rute,
  Sales,
  SetelanItem,
  TayangHarian,
  TipeBus,
  Tugas,
  UnggahanTayang,
  UnitMedia,
  UserRole,
} from '../types';
import { normalizeNomorBody, sha256Hex } from './utils';

export interface DemoUserRecord {
  id: string;
  nama: string;
  username: string;
  pin_hash: string;
  salt: string;
  peran: UserRole;
  nik: string;
  bidang: string;
  gagal_login: number;
  terkunci_sampai: string;
  wajib_ganti_pin: boolean;
  aktif: boolean;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface DemoState {
  master: MasterDataMap;
  setelan: SetelanItem[];
  orders: OrderRecord[];
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  tugas: Tugas[];
  riwayatJadwal: RiwayatJadwal[];
  kunjunganGagal: KunjunganGagal[];
  foto: FotoRecord[];
  beritaAcara: BeritaAcaraRecord[];
  unggahanTayang: UnggahanTayang[];
  dataDispatch: DataDispatch[];
  dataRealisasi: DataRealisasi[];
  tayangHarian: TayangHarian[];
  perpanjangan: Perpanjangan[];
  keputusanStop: KeputusanStop[];
  penggantian: Penggantian[];
  pengguna: DemoUserRecord[];
  auditLog: AuditLogItem[];
}

const now = '2026-12-19T08:00:00.000Z';

function base(id: string) {
  return {
    id,
    created_at: now,
    updated_at: now,
    created_by: 'SYSTEM_DEMO',
    aktif: true,
  };
}

/**
 * Membangun data contoh Mode Demo sesuai spesifikasi:
 * 3 operator, 3 tipe bus, 6 jenis bus, 12 armada, 4 rute (1, 1A, 3, 8),
 * renop, 6 media, matriks media, 2 agency, 2 depo/pool, dan 1 order contoh.
 */
export async function createInitialDemoState(): Promise<DemoState> {
  const operators: Operator[] = [
    { ...base('op-swakelola'), nama: 'Swakelola Transjakarta' },
    { ...base('op-mys'), nama: 'Mayasari Bakti' },
    { ...base('op-ss'), nama: 'Steady Safe' },
  ];

  const tipeBus: TipeBus[] = [
    { ...base('tb-maxi'), nama: 'Maxi' },
    { ...base('tb-artic'), nama: 'Articulated' },
    { ...base('tb-ev'), nama: 'Single Listrik' },
  ];

  const jenisBus: JenisBus[] = [
    { ...base('jb-mys-maxi'), label: 'MYS MAXI 100', tipe_bus_id: 'tb-maxi', operator_id: 'op-mys' },
    { ...base('jb-tj-maxi'), label: 'SWAKELOLA MERCEDES MAXI', tipe_bus_id: 'tb-maxi', operator_id: 'op-swakelola' },
    { ...base('jb-tj-artic'), label: 'SWAKELOLA SCANIA ARTIC', tipe_bus_id: 'tb-artic', operator_id: 'op-swakelola' },
    { ...base('jb-ss-artic'), label: 'SS VOLVO ARTIC', tipe_bus_id: 'tb-artic', operator_id: 'op-ss' },
    { ...base('jb-mys-ev'), label: 'MYS BYD EV SINGLE', tipe_bus_id: 'tb-ev', operator_id: 'op-mys' },
    { ...base('jb-ss-ev'), label: 'SS ZHONGTONG EV', tipe_bus_id: 'tb-ev', operator_id: 'op-ss' },
  ];

  const armadaRaw: Array<[string, string, string, string]> = [
    ['arm-1', 'MYS 210101', 'tb-maxi', 'op-mys'],
    ['arm-2', 'MYS 210102', 'tb-maxi', 'op-mys'],
    ['arm-3', 'TJ 220201', 'tb-maxi', 'op-swakelola'],
    ['arm-4', 'TJ 220202', 'tb-maxi', 'op-swakelola'],
    ['arm-5', 'TJ 230301', 'tb-artic', 'op-swakelola'],
    ['arm-6', 'TJ 230302', 'tb-artic', 'op-swakelola'],
    ['arm-7', 'SAF 230401', 'tb-artic', 'op-ss'],
    ['arm-8', 'SAF 230402', 'tb-artic', 'op-ss'],
    ['arm-9', 'MYS 240501', 'tb-ev', 'op-mys'],
    ['arm-10', 'MYS 240502', 'tb-ev', 'op-mys'],
    ['arm-11', 'SAF 240601', 'tb-ev', 'op-ss'],
    ['arm-12', 'SAF 240602', 'tb-ev', 'op-ss'],
  ];
  const armada: Armada[] = armadaRaw.map(([id, nomor_body, tipe_bus_id, operator_id]) => ({
    ...base(id),
    nomor_body,
    nomor_body_norm: normalizeNomorBody(nomor_body),
    tipe_bus_id,
    operator_id,
  }));

  const rute: Rute[] = [
    { ...base('rt-1'), kode_rute: '1', nama_rute: 'Blok M — Kota', layanan: 'BRT' },
    { ...base('rt-1a'), kode_rute: '1A', nama_rute: 'Pantai Maju — Balai Kota', layanan: 'Non-BRT' },
    { ...base('rt-3'), kode_rute: '3', nama_rute: 'Kalideres — Monumen Nasional', layanan: 'BRT' },
    { ...base('rt-8'), kode_rute: '8', nama_rute: 'Lebak Bulus — Pasar Baru', layanan: 'BRT' },
  ];

  const renop: Renop[] = [
    { ...base('rn-1'), rute_id: 'rt-1', tipe_bus_id: 'tb-artic', operator_id: 'op-swakelola', jumlah: 2 },
    { ...base('rn-2'), rute_id: 'rt-1', tipe_bus_id: 'tb-maxi', operator_id: 'op-mys', jumlah: 2 },
    { ...base('rn-7'), rute_id: 'rt-1', tipe_bus_id: 'tb-maxi', operator_id: 'op-swakelola', jumlah: 2 },
    { ...base('rn-3'), rute_id: 'rt-1a', tipe_bus_id: 'tb-ev', operator_id: 'op-mys', jumlah: 2 },
    { ...base('rn-4'), rute_id: 'rt-3', tipe_bus_id: 'tb-maxi', operator_id: 'op-swakelola', jumlah: 2 },
    { ...base('rn-5'), rute_id: 'rt-3', tipe_bus_id: 'tb-artic', operator_id: 'op-ss', jumlah: 2 },
    { ...base('rn-6'), rute_id: 'rt-8', tipe_bus_id: 'tb-ev', operator_id: 'op-ss', jumlah: 2 },
  ];

  const media: Media[] = [
    { ...base('md-fb'), kategori: 'FULL_BODY', nama: 'Full Body', eksklusif: true },
    { ...base('md-ip'), kategori: 'INTERIOR', nama: 'Interior Pembatas', eksklusif: false },
    { ...base('md-ib'), kategori: 'INTERIOR', nama: 'Interior Bangku', eksklusif: false },
    { ...base('md-va'), kategori: 'AUDIO_VIDEO', nama: 'Voice Announcer', eksklusif: false },
    { ...base('md-vd'), kategori: 'AUDIO_VIDEO', nama: 'Videotron Dalam', eksklusif: false },
    { ...base('md-vl'), kategori: 'AUDIO_VIDEO', nama: 'Videotron Luar', eksklusif: false },
  ];

  const matriksMedia: MatriksMedia[] = [
    // Default per TipeBus Maxi
    { ...base('mm-1'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-fb', tersedia: true },
    { ...base('mm-2'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-ip', tersedia: true },
    { ...base('mm-3'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-ib', tersedia: true },
    { ...base('mm-4'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-va', tersedia: true },
    { ...base('mm-5'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-vd', tersedia: false },
    { ...base('mm-6'), tipe_bus_id: 'tb-maxi', operator_id: '', media_id: 'md-vl', tersedia: false },
    // Default per TipeBus Articulated
    { ...base('mm-7'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-fb', tersedia: true },
    { ...base('mm-8'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-ip', tersedia: true },
    { ...base('mm-9'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-ib', tersedia: true },
    { ...base('mm-10'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-va', tersedia: true },
    { ...base('mm-11'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-vd', tersedia: true },
    { ...base('mm-12'), tipe_bus_id: 'tb-artic', operator_id: '', media_id: 'md-vl', tersedia: true },
    // Default per TipeBus Single Listrik
    { ...base('mm-13'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-fb', tersedia: true },
    { ...base('mm-14'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-ip', tersedia: false },
    { ...base('mm-15'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-ib', tersedia: false },
    { ...base('mm-16'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-va', tersedia: true },
    { ...base('mm-17'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-vd', tersedia: true },
    { ...base('mm-18'), tipe_bus_id: 'tb-ev', operator_id: '', media_id: 'md-vl', tersedia: false },
    // Contoh override Operator Mayasari Bakti pada Single Listrik mendukung Interior Pembatas
    { ...base('mm-19'), tipe_bus_id: 'tb-ev', operator_id: 'op-mys', media_id: 'md-ip', tersedia: true },
  ];

  const agency: Agency[] = [
    {
      ...base('ag-1'),
      nama: 'PT Kreasi Media Nusantara',
      pic: 'Budi Santoso',
      telepon: '0812-8800-1122',
      alamat: 'Jl. Jend. Sudirman Kav. 45, Jakarta Selatan',
    },
    {
      ...base('ag-2'),
      nama: 'PT Sinergi Promosi Urban',
      pic: 'Rina Wijaya',
      telepon: '0813-7744-5566',
      alamat: 'Jl. Letjen S. Parman No. 18, Jakarta Barat',
    },
  ];

  const depoPool: DepoPool[] = [
    { ...base('dp-1'), nama: 'Depo Cawang' },
    { ...base('dp-2'), nama: 'Pool Pesing' },
  ];

  const alasanPerubahan: AlasanPerubahan[] = [
    { ...base('ap-1'), kategori: 'JADWAL', nama: 'Permintaan sales / klien' },
    { ...base('ap-2'), kategori: 'JADWAL', nama: 'Bus tidak berada di depo/pool' },
    { ...base('ap-3'), kategori: 'JADWAL', nama: 'Bus sedang perawatan / trouble' },
    { ...base('ap-4'), kategori: 'GANTI_BUS', nama: 'Bus trouble / kecelakaan' },
    { ...base('ap-5'), kategori: 'GANTI_BUS', nama: 'Perubahan penugasan dari operator' },
    { ...base('ap-6'), kategori: 'TAHAN_TAYANG', nama: 'Stiker rusak / terkelupas' },
    { ...base('ap-7'), kategori: 'STOP', nama: 'Kontrak berakhir sesuai permintaan klien' },
    { ...base('ap-8'), kategori: 'PERPANJANG', nama: 'Perpanjangan masa tayang dari klien' },
    { ...base('ap-9'), kategori: 'REVISI_BA', nama: 'Foto kurang jelas / tidak sesuai sisi' },
    { ...base('ap-10'), kategori: 'REVISI_BA', nama: 'Checklist atau catatan belum lengkap' },
    { ...base('ap-11'), kategori: 'LAINNYA', nama: 'Alasan operasional lainnya' },
  ];

  const jenisKerusakan: JenisKerusakan[] = [
    'Cat baret',
    'Cat ngelupas',
    'Cat retak',
    'Cat gompal',
    'Penyok',
    'Kaca pecah',
    'Lainnya',
  ].map((nama, idx) => ({ ...base(`jk-${idx + 1}`), nama }));

  const checklistNote: ChecklistNote[] = [
    'No body, call center dan sticker blind spot terpasang',
    'Camera serta running text dipastikan tidak tertutup materi sticker',
    'Super grafis terpasang',
    'Materi sticker terpasang sesuai mock up',
  ].map((teks, idx) => ({ ...base(`cn-${idx + 1}`), teks, urutan: idx + 1 }));

  const setelan: SetelanItem[] = [
    { ...base('st-1'), kunci: 'ambang_peringatan', nilai: '75' },
    { ...base('st-2'), kunci: 'prefix_order', nilai: 'BRD' },
    { ...base('st-3'), kunci: 'foto_maks_kb', nilai: '400' },
    { ...base('st-4'), kunci: 'foto_batas_keras_kb', nilai: '1000' },
    { ...base('st-5'), kunci: 'pdf_target_kb', nilai: '750' },
    { ...base('st-6'), kunci: 'daftar_sisi', nilai: 'Kanan; Belakang; Kiri' },
    {
      ...base('st-7'),
      kunci: 'catatan_standar',
      nilai:
        'Petugas wajib mematuhi prokes dan peraturan operasional Transjakarta.;Harap diperhatikan agar tidak merusak fasilitas Transjakarta (Bus / Halte).;Apabila terjadi kerusakan pada fasilitas Transjakarta akibat kelalaian Mitra menjadi tanggung jawab Mitra.;Sampah hasil pekerjaan menjadi tanggung jawab Mitra untuk membersihkannya kembali.',
    },
  ];

  const sales: Sales[] = [
    { ...base('sl-1'), nama: 'Rina Wijaya', nik: 'TJ-SLS-001', telepon: '0812-1111-2222' },
    { ...base('sl-2'), nama: 'Dimas Pratama', nik: 'TJ-SLS-002', telepon: '0813-3333-4444' },
  ];

  // 1 Order contoh lengkap dengan BarisOrder dan 2 UnitMedia aktif untuk uji validasi Renop
  const orders: OrderRecord[] = [
    {
      ...base('ord-1'),
      no_order: 'BRD-2026-0001',
      tanggal_order: '2026-12-01',
      agency_id: 'ag-1',
      sales_id: 'sl-1',
      pic_mitra: 'Rina Wijaya',
      catatan: 'Order contoh kampanye akhir tahun Koridor 1.',
      status: 'AKTIF_TAYANG',
    },
  ];

  const barisOrders: BarisOrder[] = [
    {
      ...base('bo-1'),
      order_id: 'ord-1',
      brand: 'Bank Jakarta Digital',
      rute_id: 'rt-1',
      tipe_bus_id: 'tb-artic',
      operator_id: 'op-swakelola',
      media_ids: ['md-fb'],
      jumlah_unit: 2,
      tanggal_awal: '2026-12-05',
      tanggal_akhir: '2027-01-05',
      pola_hari: 'SETIAP_HARI',
      target_tayang: 20,
    },
  ];

  const unitMedia: UnitMedia[] = [
    {
      ...base('um-1'),
      baris_order_id: 'bo-1',
      armada_id: 'arm-5',
      media_id: 'md-fb',
      status: 'AKTIF',
      target_tayang: 20,
      tanggal_mulai_tayang: '2026-12-06',
      tanggal_akhir_hitung: '',
      induk_unit_id: '',
      status_nobody: 'TERKONFIRMASI',
    },
    {
      ...base('um-2'),
      baris_order_id: 'bo-1',
      armada_id: 'arm-6',
      media_id: 'md-fb',
      status: 'DIJADWALKAN_PASANG',
      target_tayang: 20,
      tanggal_mulai_tayang: '',
      tanggal_akhir_hitung: '',
      induk_unit_id: '',
      status_nobody: 'DIUSULKAN',
    },
  ];

  // Contoh tugas pemasangan untuk unit yang masih DIJADWALKAN_PASANG
  const tugas: Tugas[] = [
    {
      ...base('tgs-1'),
      jenis: 'PEMASANGAN',
      baris_order_id: 'bo-1',
      armada_id: 'arm-6',
      petugas_id: '',
      tanggal_jadwal: '2026-12-20',
      depo_pool_id: 'dp-1',
      status: 'DIJADWALKAN',
    },
    {
      ...base('tgs-2'),
      jenis: 'PEMASANGAN',
      baris_order_id: 'bo-1',
      armada_id: 'arm-5',
      petugas_id: 'usr-pet',
      tanggal_jadwal: '2026-12-05',
      depo_pool_id: 'dp-1',
      status: 'DISETUJUI',
    },
  ];

  const riwayatJadwal: RiwayatJadwal[] = [];
  const kunjunganGagal: KunjunganGagal[] = [];
  const foto: FotoRecord[] = [];
  const beritaAcara: BeritaAcaraRecord[] = [];

  // Pengguna Mode Demo (PIN di-hash SHA-256 + salt unik)
  const adminSalt = 'demo-salt-admin-01';
  const koorSalt = 'demo-salt-koor-02';
  const petSalt = 'demo-salt-pet-03';

  const pengguna: DemoUserRecord[] = [
    {
      ...base('usr-admin'),
      nama: 'Siti Rahma',
      username: 'admin',
      pin_hash: await sha256Hex(`${adminSalt}:123456`),
      salt: adminSalt,
      peran: 'ADMIN',
      nik: 'TJ-00101',
      bidang: 'Layanan Bisnis',
      gagal_login: 0,
      terkunci_sampai: '',
      wajib_ganti_pin: false,
    },
    {
      ...base('usr-koor'),
      nama: 'Agus Pratama',
      username: 'koordinator',
      pin_hash: await sha256Hex(`${koorSalt}:234567`),
      salt: koorSalt,
      peran: 'KOORDINATOR',
      nik: 'TJ-00214',
      bidang: 'Layanan Bisnis',
      gagal_login: 0,
      terkunci_sampai: '',
      wajib_ganti_pin: false,
    },
    {
      ...base('usr-pet'),
      nama: 'Dedi Kurniawan',
      username: 'petugas',
      pin_hash: await sha256Hex(`${petSalt}:345678`),
      salt: petSalt,
      peran: 'PETUGAS',
      nik: 'TJ-00589',
      bidang: 'Operasional Lapangan',
      gagal_login: 0,
      terkunci_sampai: '',
      wajib_ganti_pin: false,
    },
  ];

  const auditLog: AuditLogItem[] = [
    {
      ...base('al-1'),
      waktu: '2026-12-19T08:00:00.000Z',
      pengguna: 'SYSTEM_DEMO',
      entitas: 'Order',
      record_id: 'ord-1',
      aksi: 'SEED',
      nilai_lama: '',
      nilai_baru: 'BRD-2026-0001 (2 unit Full Body)',
      alasan: 'Inisialisasi data contoh Mode Demo',
    },
  ];

  return {
    master: {
      Operator: operators,
      TipeBus: tipeBus,
      JenisBus: jenisBus,
      Armada: armada,
      Rute: rute,
      Renop: renop,
      Media: media,
      MatriksMedia: matriksMedia,
      Agency: agency,
      Sales: sales,
      DepoPool: depoPool,
      AlasanPerubahan: alasanPerubahan,
      JenisKerusakan: jenisKerusakan,
      ChecklistNote: checklistNote,
    },
    setelan,
    orders,
    barisOrders,
    unitMedia,
    tugas,
    riwayatJadwal,
    kunjunganGagal,
    foto,
    beritaAcara,
    unggahanTayang: [],
    dataDispatch: [],
    dataRealisasi: [],
    tayangHarian: [],
    perpanjangan: [],
    keputusanStop: [],
    penggantian: [],
    pengguna,
    auditLog,
  };
}
