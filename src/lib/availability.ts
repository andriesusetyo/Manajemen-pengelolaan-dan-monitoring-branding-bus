import type {
  Armada,
  BarisOrder,
  MasterDataMap,
  OrderRecord,
  OrderStatus,
  Tugas,
  UnitMedia,
  UnitMediaStatus,
} from '../types';

export const OCCUPIED_UNIT_STATUSES = new Set<UnitMediaStatus>([
  'DIJADWALKAN_PASANG',
  'MENUNGGU_PERSETUJUAN',
  'AKTIF',
  'MENUNGGU_KEPUTUSAN',
  'MENUNGGU_PELEPASAN',
  'DIJADWALKAN_LEPAS',
]);

/** Mengembalikan tanggal hari ini dalam format YYYY-MM-DD (zona Asia/Jakarta). */
export function todayWIB(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Mengecek apakah sebuah JenisBus (di bawah TipeBus tertentu) mendukung media tertentu
 * menurut MatriksMedia. Baris dengan jenis_bus_id menimpa default tipe_bus_id.
 */
export function isMediaSupported(
  master: MasterDataMap,
  tipeBusId: string,
  jenisBusId: string,
  mediaId: string
): boolean {
  if (jenisBusId) {
    const override = master.MatriksMedia.find(
      (m) =>
        m.aktif &&
        m.tipe_bus_id === tipeBusId &&
        m.jenis_bus_id === jenisBusId &&
        m.media_id === mediaId
    );
    if (override) return Boolean(override.tersedia);
  }

  const fallback = master.MatriksMedia.find(
    (m) =>
      m.aktif &&
      m.tipe_bus_id === tipeBusId &&
      !m.jenis_bus_id &&
      m.media_id === mediaId
  );
  return fallback ? Boolean(fallback.tersedia) : false;
}

/**
 * Mengecek apakah sebuah UnitMedia adalah unit pengganti (copot-pasang berpasangan)
 * yang induknya pada bus & media sama masih berstatus DIJADWALKAN_LEPAS.
 * Dipakai agar satu slot fisik bus tidak terhitung ganda selama masa transisi.
 */
export function isPairedTransitionChild(
  um: UnitMedia,
  unitById: Map<string, UnitMedia>
): boolean {
  if (!um.induk_unit_id) return false;
  const parent = unitById.get(um.induk_unit_id);
  return Boolean(
    parent &&
      parent.aktif &&
      parent.armada_id === um.armada_id &&
      parent.media_id === um.media_id &&
      parent.status === 'DIJADWALKAN_LEPAS'
  );
}

/**
 * Hitung ketersediaan per (rute_id, tipe_bus_id, media_id) dan opsional jenis_bus_id:
 * kuota Renop yang mendukung media - jumlah UnitMedia yang sedang menempati media itu di rute+tipe(+jenis) tsb.
 */
export function calcAvailability(
  master: MasterDataMap,
  barisOrders: BarisOrder[],
  unitMedia: UnitMedia[],
  ruteId: string,
  tipeBusId: string,
  mediaId: string,
  jenisBusId?: string
): { totalRenop: number; terisi: number; tersedia: number } {
  const targetJenisId = String(jenisBusId ?? '').trim();
  const jenisToTipe = new Map(master.JenisBus.map((j) => [j.id, j.tipe_bus_id]));
  const armadaJenisMap = targetJenisId
    ? new Map(master.Armada.map((a) => [a.id, String(a.jenis_bus_id ?? '').trim()]))
    : null;
  const unitById = new Map(unitMedia.map((u) => [u.id, u]));

  let totalRenop = 0;
  for (const rn of master.Renop) {
    if (!rn.aktif || String(rn.rute_id ?? '').trim() !== ruteId) continue;
    const rnJenisId = String(rn.jenis_bus_id ?? '').trim();
    const effectiveTipeId =
      String(rn.tipe_bus_id ?? '').trim() || (rnJenisId ? jenisToTipe.get(rnJenisId) || '' : '');
    if (effectiveTipeId !== tipeBusId) continue;
    if (targetJenisId && rnJenisId !== targetJenisId) continue;
    if (!isMediaSupported(master, tipeBusId, rnJenisId, mediaId)) continue;
    totalRenop += Number(rn.jumlah || 0);
  }

  const barisMatchMap = new Map<string, BarisOrder>();
  for (const b of barisOrders) {
    if (b.aktif && b.rute_id === ruteId && b.tipe_bus_id === tipeBusId) {
      barisMatchMap.set(b.id, b);
    }
  }

  let terisi = 0;
  for (const um of unitMedia) {
    if (!um.aktif || !OCCUPIED_UNIT_STATUSES.has(um.status)) continue;
    if (um.media_id !== mediaId) continue;
    if (isPairedTransitionChild(um, unitById)) continue;
    const bo = barisMatchMap.get(um.baris_order_id);
    if (!bo) continue;
    if (targetJenisId) {
      const effectiveJenisId =
        armadaJenisMap?.get(um.armada_id) || String(bo.jenis_bus_id ?? '').trim();
      if (effectiveJenisId !== targetJenisId) continue;
    }
    terisi += 1;
  }

  return {
    totalRenop,
    terisi,
    tersedia: Math.max(0, totalRenop - terisi),
  };
}

/**
 * Untuk kombinasi beberapa media pada satu BarisOrder, ketersediaan bersama
 * dibatasi oleh media dengan ketersediaan paling kecil.
 */
export function calcComboAvailability(
  master: MasterDataMap,
  barisOrders: BarisOrder[],
  unitMedia: UnitMedia[],
  ruteId: string,
  tipeBusId: string,
  mediaIds: string[],
  jenisBusId?: string
): {
  perMedia: Array<{ mediaId: string; nama: string; totalRenop: number; terisi: number; tersedia: number }>;
  minTersedia: number;
} {
  const perMedia = mediaIds.map((mediaId) => {
    const media = master.Media.find((m) => m.id === mediaId);
    const av = calcAvailability(master, barisOrders, unitMedia, ruteId, tipeBusId, mediaId, jenisBusId);
    return {
      mediaId,
      nama: media?.nama || mediaId,
      ...av,
    };
  });
  const minTersedia =
    perMedia.length === 0 ? 0 : Math.min(...perMedia.map((p) => p.tersedia));
  return { perMedia, minTersedia };
}

export interface ArmadaCandidate {
  armada: Armada;
  jenisLabel: string;
  operatorNama: string;
  supported: boolean;
  conflictExclusive: Array<{ mediaNama: string; brand: string; noOrder: string; status: UnitMediaStatus }>;
  activeBrands: Array<{ mediaNama: string; brand: string }>;
}

/**
 * Menghasilkan daftar kandidat nomor body untuk sebuah TipeBus (dan opsional JenisBus) & daftar media.
 * Bus yang sudah terisi media eksklusif tetap dikembalikan dengan peringatan (conflictExclusive).
 */
export function getArmadaCandidates(
  master: MasterDataMap,
  orders: OrderRecord[],
  barisOrders: BarisOrder[],
  unitMedia: UnitMedia[],
  tipeBusId: string,
  mediaIds: string[],
  excludeBarisOrderId?: string,
  jenisBusId?: string
): ArmadaCandidate[] {
  const targetJenisId = String(jenisBusId ?? '').trim();
  const jenisMap = new Map(master.JenisBus.filter((j) => j.aktif).map((j) => [j.id, j]));
  const opMap = new Map(master.Operator.map((o) => [o.id, o.nama]));
  const mediaMap = new Map(master.Media.map((m) => [m.id, m]));
  const boMap = new Map(barisOrders.map((b) => [b.id, b]));
  const ordMap = new Map(orders.map((o) => [o.id, o]));

  return master.Armada.filter((a) => a.aktif)
    .filter((a) => {
      const jb = jenisMap.get(a.jenis_bus_id);
      if (!jb || jb.tipe_bus_id !== tipeBusId) return false;
      if (targetJenisId && jb.id !== targetJenisId) return false;
      return true;
    })
    .map((a) => {
      const jb = jenisMap.get(a.jenis_bus_id)!;
      const supported =
        mediaIds.length === 0 ||
        mediaIds.every((mid) => isMediaSupported(master, tipeBusId, jb.id, mid));

      const occupiedOnBus = unitMedia.filter(
        (u) =>
          u.aktif &&
          u.armada_id === a.id &&
          OCCUPIED_UNIT_STATUSES.has(u.status) &&
          u.baris_order_id !== excludeBarisOrderId
      );

      const activeBrands = occupiedOnBus.map((u) => {
        const bo = boMap.get(u.baris_order_id);
        return {
          mediaNama: mediaMap.get(u.media_id)?.nama || u.media_id,
          brand: bo?.brand || '-',
        };
      });

      const conflictExclusive = occupiedOnBus
        .filter((u) => {
          const media = mediaMap.get(u.media_id);
          return Boolean(media?.eksklusif) && mediaIds.includes(u.media_id);
        })
        .map((u) => {
          const bo = boMap.get(u.baris_order_id);
          const ord = bo ? ordMap.get(bo.order_id) : undefined;
          return {
            mediaNama: mediaMap.get(u.media_id)?.nama || u.media_id,
            brand: bo?.brand || '-',
            noOrder: ord?.no_order || '-',
            status: u.status,
          };
        });

      return {
        armada: a,
        jenisLabel: jb.label,
        operatorNama: opMap.get(jb.operator_id) || '-',
        supported,
        conflictExclusive,
        activeBrands,
      };
    })
    .sort((x, y) => {
      // Utamakan yang didukung dan tanpa bentrok eksklusif
      const xScore = (x.supported ? 0 : 2) + (x.conflictExclusive.length > 0 ? 1 : 0);
      const yScore = (y.supported ? 0 : 2) + (y.conflictExclusive.length > 0 ? 1 : 0);
      if (xScore !== yScore) return xScore - yScore;
      return String(x.armada.nomor_body ?? '').localeCompare(String(y.armada.nomor_body ?? ''));
    });
}

/** Hitung selisih hari antara dua tanggal YYYY-MM-DD (a - b). */
export function diffDaysISO(a: string, b: string): number {
  if (!a || !b) return 0;
  const da = new Date(a.slice(0, 10) + 'T00:00:00Z').getTime();
  const db = new Date(b.slice(0, 10) + 'T00:00:00Z').getTime();
  if (isNaN(da) || isNaN(db)) return 0;
  return Math.round((da - db) / 86400000);
}

/** Label status UnitMedia bahasa Indonesia yang ringkas & konsisten. */
export const UNIT_STATUS_LABEL: Record<UnitMediaStatus, string> = {
  DIJADWALKAN_PASANG: 'Dijadwalkan Pasang',
  MENUNGGU_PERSETUJUAN: 'Menunggu Persetujuan',
  AKTIF: 'Aktif Tayang',
  MENUNGGU_KEPUTUSAN: 'Perlu Keputusan',
  MENUNGGU_PELEPASAN: 'Menunggu Pelepasan',
  DIJADWALKAN_LEPAS: 'Dijadwalkan Lepas',
  DILEPAS: 'Dilepas',
  DIGANTI: 'Diganti',
  DIBATALKAN: 'Dibatalkan',
};

export const TUGAS_STATUS_LABEL: Record<Tugas['status'], string> = {
  DIJADWALKAN: 'Dijadwalkan',
  BERLANGSUNG: 'Berlangsung',
  SELESAI_LAPANGAN: 'Selesai Lapangan',
  BA_DIKIRIM: 'BA Dikirim',
  DISETUJUI: 'Disetujui',
  PERLU_REVISI: 'Perlu Revisi',
  DIBATALKAN: 'Dibatalkan',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PERSIAPAN: 'Persiapan',
  PROSES_PASANG: 'Proses Pemasangan',
  SIAP_TAYANG: 'Siap Tayang',
  AKTIF_TAYANG: 'Aktif Tayang',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

export function isOrderOpenStatus(status: string): boolean {
  const s = String(status || '').trim();
  return s !== 'SELESAI' && s !== 'DIBATALKAN';
}

const ACTIVE_OR_POST_INSTALL_STATUSES = new Set<UnitMediaStatus>([
  'AKTIF',
  'MENUNGGU_KEPUTUSAN',
  'MENUNGGU_PELEPASAN',
  'DIJADWALKAN_LEPAS',
]);

/**
 * Menghitung tahapan resmi status Order dari daftar UnitMedia aktif di dalamnya.
 * Status terminal (DIBATALKAN / SELESAI) tidak ditimpa.
 */
export function computeOrderStatus(currentStatus: string, orderUnits: UnitMedia[]): OrderStatus {
  const curr = String(currentStatus || '').trim();
  if (curr === 'DIBATALKAN') return 'DIBATALKAN';
  if (curr === 'SELESAI') return 'SELESAI';

  const units = orderUnits.filter((u) => u.aktif && u.status !== 'DIBATALKAN');
  if (units.length === 0) return 'PERSIAPAN';
  if (units.some((u) => ACTIVE_OR_POST_INSTALL_STATUSES.has(u.status))) return 'AKTIF_TAYANG';
  if (units.every((u) => u.status === 'DILEPAS' || u.status === 'DIGANTI')) return 'SELESAI';
  if (units.some((u) => u.status === 'MENUNGGU_PERSETUJUAN')) return 'SIAP_TAYANG';
  if (units.some((u) => u.status === 'DIJADWALKAN_PASANG')) return 'PROSES_PASANG';
  return 'PERSIAPAN';
}

export function resolveOrderStatus(
  order: OrderRecord,
  barisOrders: BarisOrder[],
  unitMedia: UnitMedia[]
): OrderStatus {
  if (order.status === 'DIBATALKAN') return 'DIBATALKAN';
  if (order.status === 'SELESAI') return 'SELESAI';
  const boIds = new Set(
    barisOrders.filter((b) => b.aktif && b.order_id === order.id).map((b) => b.id)
  );
  const units = unitMedia.filter((u) => u.aktif && boIds.has(u.baris_order_id));
  return computeOrderStatus(order.status, units);
}
