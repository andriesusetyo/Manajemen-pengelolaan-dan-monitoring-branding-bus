export type UserRole = 'ADMIN' | 'KOORDINATOR' | 'PETUGAS';

export type MediaKategori = string;

export type AlasanKategori =
  | 'JADWAL'
  | 'GANTI_BUS'
  | 'TAHAN_TAYANG'
  | 'STOP'
  | 'PERPANJANG'
  | 'REVISI_BA'
  | 'LAINNYA';

export type UnitMediaStatus =
  | 'DIJADWALKAN_PASANG'
  | 'MENUNGGU_PERSETUJUAN'
  | 'AKTIF'
  | 'MENUNGGU_KEPUTUSAN'
  | 'MENUNGGU_PELEPASAN'
  | 'DIJADWALKAN_LEPAS'
  | 'DILEPAS'
  | 'DIGANTI'
  | 'DIBATALKAN';

export interface BaseEntity {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  aktif: boolean;
}

export interface Operator extends BaseEntity {
  nama: string;
}

export interface TipeBus extends BaseEntity {
  nama: string;
}

export interface JenisBus extends BaseEntity {
  label: string;
  tipe_bus_id: string;
  operator_id: string;
}

export interface Armada extends BaseEntity {
  nomor_body: string;
  nomor_body_norm: string;
  tipe_bus_id: string;
  operator_id: string;
  /** Kolom warisan dari skema lama (tidak lagi digunakan di UI baru). */
  jenis_bus_id?: string;
}

export interface Rute extends BaseEntity {
  kode_rute: string;
  nama_rute: string;
  layanan: string;
}

export interface Renop extends BaseEntity {
  rute_id: string;
  tipe_bus_id: string;
  operator_id: string;
  jumlah: number;
  /** Kolom warisan dari skema lama (tidak lagi digunakan di UI baru). */
  jenis_bus_id?: string;
}

export interface Media extends BaseEntity {
  kategori: MediaKategori;
  nama: string;
  eksklusif: boolean;
}

export interface MatriksMedia extends BaseEntity {
  tipe_bus_id: string;
  operator_id: string; // kosong berarti default per tipe bus
  media_id: string;
  tersedia: boolean;
  /** Kolom warisan dari skema lama (tidak lagi digunakan di UI baru). */
  jenis_bus_id?: string;
}

export interface Agency extends BaseEntity {
  nama: string;
  pic: string;
  telepon: string;
  alamat: string;
}

export interface Sales extends BaseEntity {
  nama: string;
  nik: string;
  telepon: string;
}

export interface DepoPool extends BaseEntity {
  nama: string;
}

export interface AlasanPerubahan extends BaseEntity {
  nama: string;
  kategori: AlasanKategori;
}

export interface JenisKerusakan extends BaseEntity {
  nama: string;
}

export interface ChecklistNote extends BaseEntity {
  teks: string;
  urutan: number;
}

export interface UserProfile {
  id: string;
  nama: string;
  username: string;
  peran: UserRole;
  nik: string;
  bidang: string;
  gagal_login: number;
  terkunci_sampai: string;
  wajib_ganti_pin: boolean;
  aktif: boolean;
  created_at: string;
  updated_at: string;
}

export interface SetelanItem extends BaseEntity {
  kunci: string;
  nilai: string;
}

export type OrderStatus =
  | 'PERSIAPAN'
  | 'PROSES_PASANG'
  | 'SIAP_TAYANG'
  | 'AKTIF_TAYANG'
  | 'SELESAI'
  | 'DIBATALKAN';

export interface OrderRecord extends BaseEntity {
  no_order: string;
  tanggal_order: string;
  agency_id: string;
  sales_id?: string;
  pic_mitra: string;
  catatan: string;
  status: OrderStatus | 'BERJALAN';
}

export interface BarisOrder extends BaseEntity {
  order_id: string;
  brand: string;
  rute_id: string;
  tipe_bus_id: string;
  operator_id?: string;
  /** Kolom warisan dari skema lama (tidak lagi digunakan di UI baru). */
  jenis_bus_id?: string;
  media_ids: string[];
  jumlah_unit: number;
  tanggal_awal: string;
  tanggal_akhir: string;
  pola_hari: 'HARI_KERJA' | 'SETIAP_HARI';
  target_tayang: number | null;
}

export interface UnitMedia extends BaseEntity {
  baris_order_id: string;
  armada_id: string;
  media_id: string;
  status: UnitMediaStatus;
  target_tayang: number | null;
  tanggal_mulai_tayang: string;
  tanggal_akhir_hitung: string;
  induk_unit_id: string;
  status_nobody: 'DIUSULKAN' | 'TERKONFIRMASI';
}

export interface AuditLogItem extends BaseEntity {
  waktu: string;
  pengguna: string;
  entitas: string;
  record_id: string;
  aksi: string;
  nilai_lama: string;
  nilai_baru: string;
  alasan: string;
}

export type MasterEntityName =
  | 'Operator'
  | 'TipeBus'
  | 'JenisBus'
  | 'Armada'
  | 'Rute'
  | 'Renop'
  | 'Media'
  | 'MatriksMedia'
  | 'Agency'
  | 'Sales'
  | 'DepoPool'
  | 'AlasanPerubahan'
  | 'JenisKerusakan'
  | 'ChecklistNote';

export interface MasterDataMap {
  Operator: Operator[];
  TipeBus: TipeBus[];
  JenisBus: JenisBus[];
  Armada: Armada[];
  Rute: Rute[];
  Renop: Renop[];
  Media: Media[];
  MatriksMedia: MatriksMedia[];
  Agency: Agency[];
  Sales: Sales[];
  DepoPool: DepoPool[];
  AlasanPerubahan: AlasanPerubahan[];
  JenisKerusakan: JenisKerusakan[];
  ChecklistNote: ChecklistNote[];
}

export type TugasJenis = 'PEMASANGAN' | 'PELEPASAN';

export type TugasStatus =
  | 'DIJADWALKAN'
  | 'BERLANGSUNG'
  | 'SELESAI_LAPANGAN'
  | 'BA_DIKIRIM'
  | 'DISETUJUI'
  | 'PERLU_REVISI'
  | 'DIBATALKAN';

export interface Tugas extends BaseEntity {
  jenis: TugasJenis;
  baris_order_id: string;
  armada_id: string;
  petugas_id: string;
  tanggal_jadwal: string;
  depo_pool_id: string;
  status: TugasStatus;
}

export interface RiwayatJadwal extends BaseEntity {
  tugas_id: string;
  tanggal_lama: string;
  tanggal_baru: string;
  alasan_id: string;
  catatan: string;
}

export interface KunjunganGagal extends BaseEntity {
  tugas_id: string;
  tanggal: string;
  alasan_id: string;
  catatan: string;
}

export interface PetugasOption {
  id: string;
  nama: string;
  username: string;
  nik: string;
  bidang: string;
}

export type FotoKategori = 'SEBELUM' | 'KERUSAKAN' | 'PROSES' | 'SESUDAH' | 'KOLASE';

export type BeritaAcaraStatus = 'BA_DIKIRIM' | 'DISETUJUI' | 'PERLU_REVISI';

export interface FotoRecord extends BaseEntity {
  tugas_id: string;
  kategori: FotoKategori;
  sisi: string;
  drive_file_id: string;
  url: string;
  waktu_ambil: string;
  depo_pool: string;
  ukuran_kb: number;
  client_id: string;
}

export interface ChecklistKerusakanItem {
  id: string;
  sisi: string;
  jenis_kerusakan: string;
  keterangan: string;
}

export interface ChecklistNoteItem {
  id: string;
  teks: string;
  hasil: 'YA' | 'TIDAK' | 'NA';
  catatan: string;
}

export interface BeritaAcaraRecord extends BaseEntity {
  tugas_id: string;
  jenis: TugasJenis;
  tanggal: string;
  waktu_mulai: string;
  waktu_selesai: string;
  depo_pool: string;
  checklist_kerusakan: ChecklistKerusakanItem[];
  checklist_note: ChecklistNoteItem[];
  nama_mitra: string;
  bidang_mitra: string;
  nama_k3: string;
  nik_k3: string;
  ttd_petugas_url: string;
  ttd_mitra_url: string;
  ttd_k3_url: string;
  pdf_url: string;
  status: BeritaAcaraStatus;
  alasan_penolakan: string;
  disetujui_oleh: string;
  tanggal_persetujuan: string;
}

export type UnggahanJenis = 'DISPATCH' | 'REALISASI';

export type TayangAnomali = 'NORMAL' | 'TIDAK_MUNCUL' | 'RUTE_BERBEDA' | 'HANYA_REALISASI';

export type TayangStatus = 'DRAFT' | 'TERVERIFIKASI' | 'DITAHAN';

export interface UnggahanTayang extends BaseEntity {
  jenis: UnggahanJenis;
  nama_file: string;
  tanggal_min: string;
  tanggal_maks: string;
  baris_asli: number;
  baris_disimpan: number;
}

export interface DataDispatch extends BaseEntity {
  kunci_unik: string;
  kode_do: string;
  kode_trip: string;
  tanggal: string;
  nomor_body_norm: string;
  kode_rute: string;
  jadwal_mulai: string;
  jadwal_selesai: string;
  unggahan_id: string;
}

export interface DataRealisasi extends BaseEntity {
  tanggal: string;
  nomor_body_norm: string;
  kode_rute: string;
  kode_kontrak_renops: string;
  layanan: string;
  unggahan_id: string;
}

export interface TayangHarian extends BaseEntity {
  unit_media_id: string;
  tanggal: string;
  sumber: 'DISPATCH' | 'REALISASI' | 'KEDUANYA' | 'KOSONG';
  jumlah_trip: number;
  durasi_menit: number;
  rute_lain: string;
  anomali: TayangAnomali;
  status: TayangStatus;
  alasan_id: string;
  catatan: string;
  diverifikasi_oleh: string;
  tanggal_verifikasi: string;
}

export interface Perpanjangan extends BaseEntity {
  unit_media_id: string;
  tambahan: number;
  target_lama: number;
  target_baru: number;
  alasan_id: string;
  catatan: string;
}

export interface KeputusanStop extends BaseEntity {
  unit_media_id: string;
  tanggal_keputusan: string;
  alasan_id: string;
  catatan: string;
}

export interface Penggantian extends BaseEntity {
  unit_lama_id: string;
  unit_baru_id: string;
  tanggal_penggantian: string;
  sisa_dipindah: number;
  alasan_id: string;
  catatan: string;
}

export interface BootstrapData {
  user: UserProfile;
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
  unggahanTayang?: UnggahanTayang[];
  dataDispatch?: DataDispatch[];
  dataRealisasi?: DataRealisasi[];
  hasLegacyRawData?: boolean;
  tayangHarian?: TayangHarian[];
  perpanjangan?: Perpanjangan[];
  keputusanStop?: KeputusanStop[];
  penggantian?: Penggantian[];
  petugasList: PetugasOption[];
  lastUploadDate?: string;
  pengguna?: UserProfile[];
}

export interface ApiResponse<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
}

export type NavSection =
  | 'beranda'
  | 'master'
  | 'order'
  | 'ketersediaan'
  | 'tugas'
  | 'persetujuan'
  | 'tayang'
  | 'laporan'
  | 'antrean'
  | 'pengguna'
  | 'setelan'
  | 'audit'
  | 'panduan';
