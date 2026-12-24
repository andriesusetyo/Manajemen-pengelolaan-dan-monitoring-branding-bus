import React, { useMemo, useState } from 'react';
import { Plus, Search, Upload, Pencil, Trash2, Power, X, Tags } from 'lucide-react';
import type {
  AlasanKategori,
  BarisOrder,
  MasterDataMap,
  MasterEntityName,
  MatriksMedia,
  MediaKategori,
  UnitMedia,
} from '../../types';
import { apiCall } from '../../lib/api';
import {
  ALASAN_KATEGORI_LABEL,
  DEFAULT_MEDIA_KATEGORIS,
  formatMediaKategori,
  normalizeNomorBody,
} from '../../lib/utils';
import { MatriksMediaEditor } from './MatriksMediaEditor';
import { MasterImportModal } from './MasterImportModal';
import { ConfirmModal } from '../ConfirmModal';
import { SearchableSelect } from '../SearchableSelect';

interface MasterDataViewProps {
  master: MasterDataMap;
  barisOrders: BarisOrder[];
  unitMedia: UnitMedia[];
  onReplaceEntity: (entity: MasterEntityName, rows: unknown[]) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TABS: Array<{ id: MasterEntityName; label: string; importable?: boolean }> = [
  { id: 'Armada', label: 'Armada & Jenis Bus', importable: true },
  { id: 'Rute', label: 'Rute', importable: true },
  { id: 'Renop', label: 'Renop', importable: true },
  { id: 'Operator', label: 'Operator', importable: true },
  { id: 'TipeBus', label: 'Tipe Bus', importable: true },
  { id: 'JenisBus', label: 'Jenis Bus (Ref)', importable: true },
  { id: 'Media', label: 'Media', importable: true },
  { id: 'MatriksMedia', label: 'Matriks Media', importable: true },
  { id: 'Agency', label: 'Agency / Mitra', importable: true },
  { id: 'Sales', label: 'Sales', importable: true },
  { id: 'DepoPool', label: 'Depo / Pool', importable: true },
  { id: 'AlasanPerubahan', label: 'Alasan', importable: true },
  { id: 'JenisKerusakan', label: 'Kerusakan', importable: true },
  { id: 'ChecklistNote', label: 'Checklist Note', importable: true },
];

const PAGE_SIZE = 20;

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  master,
  barisOrders,
  unitMedia,
  onReplaceEntity,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<MasterEntityName>('Armada');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'AKTIF' | 'NONAKTIF' | 'SEMUA'>('AKTIF');
  const [page, setPage] = useState(1);

  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Record<string, unknown> | null>(null);

  // Pengelolaan kategori media dinamis (tambah & ganti nama kategori tanpa ubah backend)
  const [mediaKategoriFilter, setMediaKategoriFilter] = useState<string>('SEMUA');
  const [customMediaKategoriInput, setCustomMediaKategoriInput] = useState('');
  const [addingCustomKategori, setAddingCustomKategori] = useState(false);
  const [extraMediaKategoris, setExtraMediaKategoris] = useState<string[]>([]);
  const [showKategoriModal, setShowKategoriModal] = useState(false);
  const [newKategoriName, setNewKategoriName] = useState('');
  const [renamingKategori, setRenamingKategori] = useState<string | null>(null);
  const [renameTargetValue, setRenameTargetValue] = useState('');
  const [updatingKategori, setUpdatingKategori] = useState(false);

  const currentTabInfo = TABS.find((t) => t.id === activeTab)!;

  // Daftar kategori media gabungan: bawaan + yang sudah dipakai di data + tambahan baru
  const mediaKategoriOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const def of DEFAULT_MEDIA_KATEGORIS) {
      seen.set(def.toUpperCase(), def);
    }
    for (const m of master.Media) {
      const val = String(m.kategori || '').trim();
      if (val && !seen.has(val.toUpperCase())) seen.set(val.toUpperCase(), val);
    }
    for (const extra of extraMediaKategoris) {
      const val = extra.trim();
      if (val && !seen.has(val.toUpperCase())) seen.set(val.toUpperCase(), val);
    }
    return Array.from(seen.values());
  }, [master.Media, extraMediaKategoris]);

  const mediaKategoriCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of master.Media) {
      const key = String(m.kategori || '').trim();
      if (!key) continue;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [master.Media]);

  const isRowActive = (v: unknown): boolean =>
    v === true || v === 1 || String(v ?? '').trim().toLowerCase() === 'true';

  // Pemetaan cepat untuk relasi tabel (normalisasi string & spasi agar aman dari sel angka Google Sheets)
  const operatorMap = useMemo(
    () => new Map(master.Operator.map((o) => [String(o.id ?? '').trim(), o.nama])),
    [master.Operator]
  );
  const tipeMap = useMemo(
    () => new Map(master.TipeBus.map((t) => [String(t.id ?? '').trim(), t.nama])),
    [master.TipeBus]
  );
  const jenisMap = useMemo(
    () => new Map(master.JenisBus.map((j) => [String(j.id ?? '').trim(), j])),
    [master.JenisBus]
  );
  const ruteMap = useMemo(
    () => new Map(master.Rute.map((r) => [String(r.id ?? '').trim(), r])),
    [master.Rute]
  );

  const rawRows = (master[activeTab] || []) as unknown as Array<Record<string, unknown>>;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawRows
      .filter((r) => {
        if (statusFilter === 'AKTIF') return isRowActive(r.aktif);
        if (statusFilter === 'NONAKTIF') return !isRowActive(r.aktif);
        return true;
      })
      .filter((r) => {
        if (activeTab === 'Media' && mediaKategoriFilter !== 'SEMUA') {
          return String(r.kategori || '').trim() === mediaKategoriFilter;
        }
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        if (activeTab === 'Armada') {
          const jb = jenisMap.get(String(r.jenis_bus_id || ''));
          const hay = [
            r.nomor_body,
            r.nomor_body_norm,
            jb?.label,
            jb ? tipeMap.get(jb.tipe_bus_id) : '',
            jb ? operatorMap.get(jb.operator_id) : '',
          ]
            .map((v) => String(v ?? '').toLowerCase())
            .join(' ');
          return hay.includes(q);
        }
        if (activeTab === 'Renop') {
          const rt = ruteMap.get(String(r.rute_id ?? '').trim());
          const jid = String(r.jenis_bus_id ?? '').trim();
          const jb = jid ? jenisMap.get(jid) : undefined;
          const effTipeId = String(r.tipe_bus_id ?? '').trim() || jb?.tipe_bus_id || '';
          const hay = [
            rt?.kode_rute,
            rt?.nama_rute,
            effTipeId ? tipeMap.get(effTipeId) : '',
            jb?.label || (jid ? '' : 'default tipe'),
            jb ? operatorMap.get(jb.operator_id) : '',
            r.jumlah,
          ]
            .map((v) => String(v ?? '').toLowerCase())
            .join(' ');
          return hay.includes(q);
        }
        return Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q));
      })
      .sort((a, b) => {
        if (activeTab === 'ChecklistNote') return Number(a.urutan || 0) - Number(b.urutan || 0);
        if (activeTab === 'Rute') return String(a.kode_rute ?? '').localeCompare(String(b.kode_rute ?? ''), 'id', { numeric: true });
        if (activeTab === 'Armada') return String(a.nomor_body ?? '').localeCompare(String(b.nomor_body ?? ''));
        if (activeTab === 'Renop') {
          const rtA = String(ruteMap.get(String(a.rute_id ?? '').trim())?.kode_rute ?? '');
          const rtB = String(ruteMap.get(String(b.rute_id ?? '').trim())?.kode_rute ?? '');
          const cmpRute = rtA.localeCompare(rtB, 'id', { numeric: true });
          if (cmpRute !== 0) return cmpRute;
          const jbA = jenisMap.get(String(a.jenis_bus_id ?? '').trim());
          const jbB = jenisMap.get(String(b.jenis_bus_id ?? '').trim());
          const tpA = String(tipeMap.get(String(a.tipe_bus_id ?? '').trim() || jbA?.tipe_bus_id || '') ?? '');
          const tpB = String(tipeMap.get(String(b.tipe_bus_id ?? '').trim() || jbB?.tipe_bus_id || '') ?? '');
          const cmpTipe = tpA.localeCompare(tpB, 'id', { numeric: true });
          if (cmpTipe !== 0) return cmpTipe;
          const jlA = String(jbA?.label ?? (String(a.jenis_bus_id ?? '').trim() ? '' : 'Default Tipe'));
          const jlB = String(jbB?.label ?? (String(b.jenis_bus_id ?? '').trim() ? '' : 'Default Tipe'));
          return jlA.localeCompare(jlB, 'id', { numeric: true });
        }
        return String(a.nama || a.label || '').localeCompare(String(b.nama || b.label || ''));
      });
  }, [rawRows, search, statusFilter, activeTab, mediaKategoriFilter, jenisMap, tipeMap, operatorMap, ruteMap]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    const defaults: Record<string, Record<string, unknown>> = {
      Operator: { nama: '' },
      TipeBus: { nama: '' },
      JenisBus: {
        label: '',
        tipe_bus_id: '',
        operator_id: '',
      },
      Armada: {
        nomor_body: '',
        jenis_bus_id: '',
        _tipe_bus_id: '',
        _jenis_label: '',
        _operator_id: '',
      },
      Rute: { kode_rute: '', nama_rute: '', layanan: 'BRT' },
      Renop: {
        rute_id: '',
        tipe_bus_id: '',
        jenis_bus_id: '',
        jumlah: 1,
      },
      Media: { kategori: '' as MediaKategori, nama: '', eksklusif: false },
      Agency: { nama: '', pic: '', telepon: '', alamat: '' },
      Sales: { nama: '', nik: '', telepon: '' },
      DepoPool: { nama: '' },
      AlasanPerubahan: { nama: '', kategori: '' as AlasanKategori },
      JenisKerusakan: { nama: '' },
      ChecklistNote: { teks: '', urutan: rawRows.length + 1 },
    };
    setAddingCustomKategori(false);
    setCustomMediaKategoriInput('');
    setEditing(defaults[activeTab] || {});
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    let payloadItem: Record<string, unknown> = editing;
    if (activeTab === 'Armada') {
      const nomorBody = String(editing.nomor_body || '').trim();
      const tipeBusId = String(editing._tipe_bus_id || '').trim();
      const jenisLabel = String(editing._jenis_label || '').trim();
      const operatorId = String(editing._operator_id || '').trim();
      if (!nomorBody || !tipeBusId || !jenisLabel || !operatorId) {
        onNotify('error', 'No Body, Tipe Bus, Jenis Bus, dan Operator wajib diisi.');
        return;
      }

      setSaving(true);
      // Opsi A: cocokkan atau buat referensi JenisBus khusus kombinasi ini agar unit bus lain tidak ikut berubah
      let matchedJenis = master.JenisBus.find(
        (j) =>
          j.label.trim().toLowerCase() === jenisLabel.toLowerCase() &&
          j.tipe_bus_id === tipeBusId &&
          j.operator_id === operatorId
      );

      if (matchedJenis && !matchedJenis.aktif) {
        const reactivateRes = await apiCall<Record<string, unknown>>('setMasterActive', {
          entity: 'JenisBus',
          id: matchedJenis.id,
          aktif: true,
          alasan: 'Diaktifkan kembali dari input Armada',
        });
        if (reactivateRes.ok && reactivateRes.data) {
          const nextJenis = master.JenisBus.map((j) =>
            j.id === matchedJenis!.id ? reactivateRes.data! : j
          );
          onReplaceEntity('JenisBus', nextJenis);
          matchedJenis = reactivateRes.data as unknown as typeof matchedJenis;
        }
      } else if (!matchedJenis) {
        const jbRes = await apiCall<Record<string, unknown>>('saveMaster', {
          entity: 'JenisBus',
          item: {
            label: jenisLabel,
            tipe_bus_id: tipeBusId,
            operator_id: operatorId,
          },
          alasan: 'Referensi jenis bus otomatis dari input Armada',
        });
        if (!jbRes.ok || !jbRes.data) {
          setSaving(false);
          onNotify('error', jbRes.error || 'Gagal menyimpan referensi Jenis Bus.');
          return;
        }
        onReplaceEntity('JenisBus', [...master.JenisBus, jbRes.data]);
        matchedJenis = jbRes.data as unknown as typeof matchedJenis;
      }

      payloadItem = {
        ...(editing.id ? { id: editing.id } : {}),
        ...(editing.aktif !== undefined ? { aktif: editing.aktif } : {}),
        nomor_body: nomorBody,
        jenis_bus_id: String(matchedJenis!.id),
      };
    } else if (activeTab === 'Media') {
      const nextKat = addingCustomKategori
        ? customMediaKategoriInput.trim()
        : String(editing.kategori || '').trim();
      if (!nextKat) {
        onNotify('error', 'Kategori media wajib diisi atau dipilih.');
        return;
      }
      payloadItem = { ...editing, kategori: nextKat };
      setSaving(true);
    } else {
      setSaving(true);
    }

    const res = await apiCall<Record<string, unknown>>('saveMaster', {
      entity: activeTab,
      item: payloadItem,
    });
    setSaving(false);

    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal menyimpan data.');
      return;
    }

    if (activeTab === 'Media') {
      const savedKat = String(res.data.kategori || '').trim();
      if (savedKat && !mediaKategoriOptions.some((k) => k.toUpperCase() === savedKat.toUpperCase())) {
        setExtraMediaKategoris((prev) => [...prev, savedKat]);
      }
    }

    const exists = rawRows.some((r) => r.id === res.data!.id);
    const nextRows = exists
      ? rawRows.map((r) => (r.id === res.data!.id ? res.data! : r))
      : [...rawRows, res.data!];
    onReplaceEntity(activeTab, nextRows);
    setEditing(null);
    setAddingCustomKategori(false);
    setCustomMediaKategoriInput('');
    onNotify('success', exists ? 'Perubahan berhasil disimpan.' : 'Data baru berhasil ditambahkan.');
  };

  const handleAddKategoriToList = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newKategoriName.trim();
    if (!cleaned) {
      onNotify('error', 'Nama kategori baru tidak boleh kosong.');
      return;
    }
    const alreadyExists = mediaKategoriOptions.some(
      (k) => k.toUpperCase() === cleaned.toUpperCase() || formatMediaKategori(k).toUpperCase() === cleaned.toUpperCase()
    );
    if (alreadyExists) {
      onNotify('info', `Kategori "${cleaned}" sudah tersedia.`);
      setNewKategoriName('');
      return;
    }
    setExtraMediaKategoris((prev) => [...prev, cleaned]);
    setNewKategoriName('');
    onNotify('success', `Kategori "${cleaned}" siap digunakan saat menambah atau mengedit media.`);
  };

  const handleRenameKategori = async (oldKategori: string) => {
    const nextKategori = renameTargetValue.trim();
    if (!nextKategori) {
      onNotify('error', 'Nama kategori pengganti tidak boleh kosong.');
      return;
    }
    if (nextKategori === oldKategori) {
      setRenamingKategori(null);
      return;
    }
    const affected = master.Media.filter((m) => String(m.kategori || '').trim() === oldKategori);
    if (affected.length === 0) {
      setExtraMediaKategoris((prev) =>
        prev.map((k) => (k === oldKategori ? nextKategori : k))
      );
      if (mediaKategoriFilter === oldKategori) setMediaKategoriFilter(nextKategori);
      setRenamingKategori(null);
      onNotify('success', `Kategori diubah menjadi "${nextKategori}".`);
      return;
    }

    setUpdatingKategori(true);
    const updatedMap = new Map<string, unknown>();
    for (const item of affected) {
      const res = await apiCall<Record<string, unknown>>('saveMaster', {
        entity: 'Media',
        item: { ...item, kategori: nextKategori },
        alasan: `Ganti kategori media: ${oldKategori} -> ${nextKategori}`,
      });
      if (!res.ok || !res.data) {
        setUpdatingKategori(false);
        onNotify('error', res.error || `Gagal memperbarui media ${item.nama}.`);
        return;
      }
      updatedMap.set(item.id, res.data);
    }
    setUpdatingKategori(false);

    const nextMediaRows = master.Media.map((m) => (updatedMap.has(m.id) ? updatedMap.get(m.id)! : m));
    onReplaceEntity('Media', nextMediaRows);
    setExtraMediaKategoris((prev) => {
      const cleaned = prev.filter((k) => k !== oldKategori);
      return cleaned.some((k) => k.toUpperCase() === nextKategori.toUpperCase())
        ? cleaned
        : [...cleaned, nextKategori];
    });
    if (mediaKategoriFilter === oldKategori) setMediaKategoriFilter(nextKategori);
    setRenamingKategori(null);
    onNotify(
      'success',
      `Kategori berhasil diganti ke "${formatMediaKategori(nextKategori)}" pada ${affected.length} media.`
    );
  };

  const handleToggleActive = async (row: Record<string, unknown>) => {
    const nextAktif = !row.aktif;
    const res = await apiCall<Record<string, unknown>>('setMasterActive', {
      entity: activeTab,
      id: row.id,
      aktif: nextAktif,
    });
    if (!res.ok || !res.data) {
      onNotify('error', res.error || 'Gagal mengubah status data.');
      return;
    }
    onReplaceEntity(
      activeTab,
      rawRows.map((r) => (r.id === row.id ? res.data! : r))
    );
    onNotify('success', nextAktif ? 'Data diaktifkan kembali.' : 'Data dinonaktifkan.');
  };

  const handleDeletePermanent = async (row: Record<string, unknown>) => {
    setPendingDelete(null);
    const res = await apiCall<{ deleted: string }>('deleteMasterPermanent', {
      entity: activeTab,
      id: row.id,
    });
    if (!res.ok) {
      onNotify('error', res.error || 'Data tidak dapat dihapus.');
      return;
    }
    onReplaceEntity(
      activeTab,
      rawRows.filter((r) => r.id !== row.id)
    );
    onNotify('success', 'Data berhasil dihapus permanen.');
  };

  const renderColumns = () => {
    switch (activeTab) {
      case 'Armada':
        return ['No Body', 'Tipe Bus', 'Jenis Bus', 'Operator'];
      case 'Rute':
        return ['Kode', 'Nama Rute', 'Layanan'];
      case 'Renop':
        return ['Rute', 'Jenis Bus', 'Tipe Bus', 'Operator', 'Jumlah Unit'];
      case 'JenisBus':
        return ['Label Jenis Bus', 'Tipe Bus', 'Operator'];
      case 'Media':
        return ['Nama Media', 'Kategori', 'Eksklusif'];
      case 'Agency':
        return ['Nama Agency', 'PIC', 'Telepon', 'Alamat'];
      case 'Sales':
        return ['Nama Sales', 'NIK', 'No. Telepon'];
      case 'AlasanPerubahan':
        return ['Alasan', 'Kategori'];
      case 'ChecklistNote':
        return ['Urutan', 'Teks Checklist'];
      default:
        return ['Nama'];
    }
  };

  const renderCells = (row: Record<string, unknown>) => {
    switch (activeTab) {
      case 'Armada': {
        const jb = jenisMap.get(String(row.jenis_bus_id));
        return (
          <>
            <td className="py-3 px-4 whitespace-nowrap">
              <div className="font-semibold text-slate-900 font-mono">{String(row.nomor_body)}</div>
              <div className="font-mono text-[11px] text-slate-400">{String(row.nomor_body_norm)}</div>
            </td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
              {jb ? tipeMap.get(jb.tipe_bus_id) || '-' : '-'}
            </td>
            <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
              {jb?.label || '-'}
            </td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
              {jb ? operatorMap.get(jb.operator_id) || '-' : '-'}
            </td>
          </>
        );
      }
      case 'Rute':
        return (
          <>
            <td className="py-3 px-4 font-mono font-semibold text-[#0B3A6E] whitespace-nowrap">
              {String(row.kode_rute)}
            </td>
            <td className="py-3 px-4 text-slate-900">{String(row.nama_rute)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{String(row.layanan || '-')}</td>
          </>
        );
      case 'Renop': {
        const rt = ruteMap.get(String(row.rute_id ?? '').trim());
        const jid = String(row.jenis_bus_id ?? '').trim();
        const jb = jid ? jenisMap.get(jid) : undefined;
        const effTipeId = String(row.tipe_bus_id ?? '').trim() || jb?.tipe_bus_id || '';
        return (
          <>
            <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
              <span className="font-mono text-[#0B3A6E]">{rt?.kode_rute || '?'}</span> · {rt?.nama_rute || '-'}
            </td>
            <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
              {jb?.label || (jid ? '-' : <span className="text-slate-400 italic">Default Tipe</span>)}
            </td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
              {effTipeId ? tipeMap.get(effTipeId) || '-' : '-'}
            </td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {jb ? operatorMap.get(jb.operator_id) || '-' : '-'}
            </td>
            <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
              {String(row.jumlah)} unit
            </td>
          </>
        );
      }
      case 'JenisBus':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.label)}</td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{tipeMap.get(String(row.tipe_bus_id)) || '-'}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{operatorMap.get(String(row.operator_id)) || '-'}</td>
          </>
        );
      case 'Media':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {formatMediaKategori(row.kategori)}
            </td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {row.eksklusif ? 'Ya (1 brand/bus)' : 'Tidak'}
            </td>
          </>
        );
      case 'Agency':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{String(row.pic || '-')}</td>
            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{String(row.telepon || '-')}</td>
            <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{String(row.alamat || '-')}</td>
          </>
        );
      case 'Sales':
        return (
          <>
            <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{String(row.nama)}</td>
            <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">{String(row.nik || '-')}</td>
            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{String(row.telepon || '-')}</td>
          </>
        );
      case 'AlasanPerubahan':
        return (
          <>
            <td className="py-3 px-4 font-medium text-slate-900">{String(row.nama)}</td>
            <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
              {ALASAN_KATEGORI_LABEL[String(row.kategori)] || String(row.kategori)}
            </td>
          </>
        );
      case 'ChecklistNote':
        return (
          <>
            <td className="py-3 px-4 font-mono text-slate-500 tabular-nums w-20">{String(row.urutan)}</td>
            <td className="py-3 px-4 text-slate-900">{String(row.teks)}</td>
          </>
        );
      default:
        return <td className="py-3 px-4 font-medium text-slate-900">{String(row.nama)}</td>;
    }
  };

  return (
    <div className="space-y-5">
      {/* Tab Entitas Master (horizontal scroll nyaman di mobile) */}
      <div className="overflow-x-auto -mx-4 px-4 lg:mx-0 lg:px-0">
        <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200/90 p-1.5 min-w-max shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSearch('');
                setMediaKategoriFilter('SEMUA');
                setPage(1);
              }}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap min-h-[38px] ${
                activeTab === tab.id
                  ? 'bg-[#0B3A6E] text-white font-semibold shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Konten khusus Matriks Media */}
      {activeTab === 'MatriksMedia' ? (
        <MatriksMediaEditor
          master={master}
          onUpdated={(next: MatriksMedia[]) => onReplaceEntity('MatriksMedia', next)}
          onOpenImport={() => setShowImport(true)}
          onNotify={onNotify}
        />
      ) : (
        <div className="space-y-4">
          {/* Toolbar Pencarian, Filter, Impor, Tambah */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder={`Cari ${currentTabInfo.label.toLowerCase()}...`}
                  className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 min-h-[42px]"
                />
              </div>
              <SearchableSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'AKTIF' | 'NONAKTIF' | 'SEMUA');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 min-h-[42px]"
                aria-label="Filter status data"
              >
                <option value="AKTIF">Aktif</option>
                <option value="NONAKTIF">Nonaktif</option>
                <option value="SEMUA">Semua</option>
              </SearchableSelect>
              {activeTab === 'Media' && (
                <SearchableSelect
                  value={mediaKategoriFilter}
                  onChange={(e) => {
                    setMediaKategoriFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 min-h-[42px]"
                  aria-label="Filter kategori media"
                >
                  <option value="SEMUA">Semua Kategori</option>
                  {mediaKategoriOptions.map((kat) => (
                    <option key={kat} value={kat}>
                      {formatMediaKategori(kat)}
                    </option>
                  ))}
                </SearchableSelect>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeTab === 'Media' && (
                <button
                  type="button"
                  onClick={() => {
                    setRenamingKategori(null);
                    setNewKategoriName('');
                    setShowKategoriModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px] whitespace-nowrap"
                >
                  <Tags className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
                  Kelola Kategori
                </button>
              )}
              {currentTabInfo.importable && (
                <button
                  type="button"
                  onClick={() => setShowImport(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px] whitespace-nowrap"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Impor Excel
                </button>
              )}
              <button
                type="button"
                onClick={openNewForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px] whitespace-nowrap shadow-xs"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah {activeTab === 'Armada' ? 'Armada' : currentTabInfo.label}
              </button>
            </div>
          </div>

          {/* Tabel Data */}
          <div className="rounded-xl border border-slate-200 bg-white card-accent-slate overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    {renderColumns().map((col) => (
                      <th key={col} className="py-3 px-4 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedRows.map((row) => (
                    <tr
                      key={String(row.id)}
                      className={`hover:bg-slate-50/70 ${row.aktif ? '' : 'opacity-60'}`}
                    >
                      {renderCells(row)}
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span className={row.aktif ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                          {row.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setAddingCustomKategori(false);
                              setCustomMediaKategoriInput('');
                              if (activeTab === 'Armada') {
                                const jb = jenisMap.get(String(row.jenis_bus_id || ''));
                                setEditing({
                                  ...row,
                                  _tipe_bus_id: jb?.tipe_bus_id || master.TipeBus.find((t) => t.aktif)?.id || '',
                                  _jenis_label: jb?.label || '',
                                  _operator_id: jb?.operator_id || master.Operator.find((o) => o.aktif)?.id || '',
                                });
                              } else if (activeTab === 'Renop') {
                                const jid = String(row.jenis_bus_id ?? '').trim();
                                const jb = jid ? jenisMap.get(jid) : undefined;
                                setEditing({
                                  ...row,
                                  tipe_bus_id: String(row.tipe_bus_id ?? '').trim() || jb?.tipe_bus_id || '',
                                  jenis_bus_id: jid,
                                });
                              } else {
                                setEditing({ ...row });
                              }
                            }}
                            title="Edit"
                            aria-label="Edit data"
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-[#005EA8] min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(row)}
                            title={row.aktif ? 'Nonaktifkan' : 'Aktifkan kembali'}
                            aria-label={row.aktif ? 'Nonaktifkan data' : 'Aktifkan kembali data'}
                            className="rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-amber-700 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Power className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(row)}
                            title="Hapus permanen (hanya bila belum dipakai)"
                            aria-label="Hapus permanen"
                            className="rounded-md p-2 text-slate-500 hover:bg-red-50 hover:text-red-700 min-h-[36px] min-w-[36px] flex items-center justify-center"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={renderColumns().length + 2}
                        className="py-10 px-4 text-center text-sm text-slate-500"
                      >
                        Tidak ada data {currentTabInfo.label.toLowerCase()} yang sesuai dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Paginasi */}
            <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3 flex items-center justify-between gap-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Menampilkan {pagedRows.length} dari {filteredRows.length} data
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="tabular-nums">
                    Hal {page}/{totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1 disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                {editing.id ? 'Edit' : 'Tambah'} {currentTabInfo.label}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 min-h-[38px] min-w-[38px] flex items-center justify-center"
                aria-label="Tutup form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
              {activeTab === 'Armada' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">No Body</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nomor_body || '')}
                      onChange={(e) => setEditing({ ...editing, nomor_body: e.target.value })}
                      placeholder="Contoh: BMP 240353"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Normalisasi otomatis:{' '}
                      <span className="font-mono font-semibold text-slate-700">
                        {normalizeNomorBody(String(editing.nomor_body || '')) || '-'}
                      </span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Tipe Bus</label>
                    <SearchableSelect
                      required
                      value={String(editing._tipe_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, _tipe_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Tipe Bus...</option>
                      {master.TipeBus.filter((t) => t.aktif).map((t) => (
                        <option key={t.id} value={t.id}>{t.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Jenis Bus</label>
                    <input
                      required
                      type="text"
                      list="armada-jenis-bus-list"
                      value={String(editing._jenis_label || '')}
                      onChange={(e) => {
                        const val = e.target.value;
                        const exact = master.JenisBus.find(
                          (j) => j.aktif && j.label.toLowerCase() === val.trim().toLowerCase()
                        );
                        setEditing({
                          ...editing,
                          _jenis_label: val,
                          ...(exact
                            ? { _tipe_bus_id: exact.tipe_bus_id, _operator_id: exact.operator_id }
                            : {}),
                        });
                      }}
                      placeholder="Pilih atau ketik nama jenis bus (mis. MYS MAXI 100)"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                    <datalist id="armada-jenis-bus-list">
                      {master.JenisBus.filter(
                        (j) =>
                          j.aktif &&
                          (!editing._tipe_bus_id || j.tipe_bus_id === String(editing._tipe_bus_id))
                      ).map((j) => (
                        <option key={j.id} value={j.label}>
                          {tipeMap.get(j.tipe_bus_id)} · {operatorMap.get(j.operator_id)}
                        </option>
                      ))}
                    </datalist>
                    <p className="mt-1 text-xs text-slate-500">
                      Pilih dari referensi yang ada atau ketik jenis bus baru.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Operator</label>
                    <SearchableSelect
                      required
                      value={String(editing._operator_id || '')}
                      onChange={(e) => setEditing({ ...editing, _operator_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Operator...</option>
                      {master.Operator.filter((o) => o.aktif).map((o) => (
                        <option key={o.id} value={o.id}>{o.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                  {Boolean(editing.id) && (
                    <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Perubahan Tipe Bus, Jenis Bus, atau Operator hanya berlaku untuk unit bus ini saja (unit lain tidak ikut berubah).
                    </p>
                  )}
                </>
              )}

              {activeTab === 'JenisBus' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Label Jenis Bus</label>
                    <input
                      required
                      type="text"
                      value={String(editing.label || '')}
                      onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                      placeholder="Contoh: MYS MAXI 100"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Tipe Bus</label>
                    <SearchableSelect
                      required
                      value={String(editing.tipe_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, tipe_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Tipe Bus...</option>
                      {master.TipeBus.filter((t) => t.aktif).map((t) => (
                        <option key={t.id} value={t.id}>{t.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Operator</label>
                    <SearchableSelect
                      required
                      value={String(editing.operator_id || '')}
                      onChange={(e) => setEditing({ ...editing, operator_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Operator...</option>
                      {master.Operator.filter((o) => o.aktif).map((o) => (
                        <option key={o.id} value={o.id}>{o.nama}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                </>
              )}

              {activeTab === 'Rute' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Kode Rute (unik)</label>
                    <input
                      required
                      type="text"
                      value={String(editing.kode_rute || '')}
                      onChange={(e) => setEditing({ ...editing, kode_rute: e.target.value.toUpperCase() })}
                      placeholder="Contoh: 1A"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Rute</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama_rute || '')}
                      onChange={(e) => setEditing({ ...editing, nama_rute: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Layanan</label>
                    <input
                      type="text"
                      value={String(editing.layanan || '')}
                      onChange={(e) => setEditing({ ...editing, layanan: e.target.value })}
                      placeholder="BRT / Non-BRT / Mikrotrans"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                </>
              )}

              {activeTab === 'Renop' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Rute</label>
                    <SearchableSelect
                      required
                      value={String(editing.rute_id || '')}
                      onChange={(e) => setEditing({ ...editing, rute_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Rute...</option>
                      {master.Rute.filter((r) => isRowActive(r.aktif)).map((r) => (
                        <option key={r.id} value={r.id}>{r.kode_rute} — {r.nama_rute}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">
                      Jenis Bus <span className="font-normal text-slate-500">(kosong = Default Tipe)</span>
                    </label>
                    <SearchableSelect
                      value={String(editing.jenis_bus_id || '')}
                      onChange={(e) => {
                        const nextJenisId = e.target.value;
                        const jb = nextJenisId ? jenisMap.get(String(nextJenisId).trim()) : undefined;
                        setEditing({
                          ...editing,
                          jenis_bus_id: nextJenisId,
                          tipe_bus_id: jb ? String(jb.tipe_bus_id ?? '').trim() : String(editing.tipe_bus_id || ''),
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Default Tipe Bus (tanpa varian khusus)</option>
                      {master.JenisBus.filter((j) => isRowActive(j.aktif)).map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.label} ({tipeMap.get(String(j.tipe_bus_id ?? '').trim()) || '-'} · {operatorMap.get(String(j.operator_id ?? '').trim()) || '-'})
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Tipe Bus</label>
                    <SearchableSelect
                      required
                      disabled={Boolean(editing.jenis_bus_id)}
                      value={String(editing.tipe_bus_id || '')}
                      onChange={(e) => setEditing({ ...editing, tipe_bus_id: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Tipe Bus...</option>
                      {master.TipeBus.filter((t) => isRowActive(t.aktif)).map((t) => (
                        <option key={t.id} value={t.id}>{t.nama}</option>
                      ))}
                    </SearchableSelect>
                    {Boolean(editing.jenis_bus_id) && (
                      <p className="mt-1 text-xs text-slate-500">
                        Terisi otomatis dari Jenis Bus yang dipilih.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Jumlah Unit</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={Number(editing.jumlah ?? 0)}
                      onChange={(e) => setEditing({ ...editing, jumlah: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm tabular-nums min-h-[42px]"
                    />
                  </div>
                </>
              )}

              {activeTab === 'Media' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Media</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-sm font-medium text-slate-800">Kategori</label>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCustomKategori((v) => !v);
                          if (!addingCustomKategori) setCustomMediaKategoriInput('');
                        }}
                        className="text-xs font-semibold text-[#005EA8] hover:underline"
                      >
                        {addingCustomKategori ? 'Pilih dari daftar' : '+ Kategori baru'}
                      </button>
                    </div>
                    {addingCustomKategori ? (
                      <input
                        required
                        type="text"
                        value={customMediaKategoriInput}
                        onChange={(e) => setCustomMediaKategoriInput(e.target.value)}
                        placeholder="Contoh: Eksterior Samping, Wrap Kaca, Atap Bus"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                        autoFocus
                      />
                    ) : (
                      <SearchableSelect
                        required
                        value={String(editing.kategori || '')}
                        onChange={(e) => {
                          if (e.target.value === '__NEW__') {
                            setAddingCustomKategori(true);
                            setCustomMediaKategoriInput('');
                            return;
                          }
                          setEditing({ ...editing, kategori: e.target.value });
                        }}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                      >
                        <option value="">Pilih Kategori...</option>
                        {mediaKategoriOptions.map((kat) => (
                          <option key={kat} value={kat}>
                            {formatMediaKategori(kat)}
                          </option>
                        ))}
                        <option value="__NEW__">+ Tambah kategori baru...</option>
                      </SearchableSelect>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      Anda bisa memilih kategori yang tersedia, mengetik kategori baru, atau mengganti nama lewat tombol <strong>Kelola Kategori</strong>.
                    </p>
                  </div>
                  <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editing.eksklusif)}
                      onChange={(e) => setEditing({ ...editing, eksklusif: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 accent-[#005EA8]"
                    />
                    Eksklusif (hanya 1 brand per bus untuk media ini)
                  </label>
                </>
              )}

              {activeTab === 'Agency' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Agency</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">PIC</label>
                      <input
                        type="text"
                        value={String(editing.pic || '')}
                        onChange={(e) => setEditing({ ...editing, pic: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">Telepon</label>
                      <input
                        type="text"
                        value={String(editing.telepon || '')}
                        onChange={(e) => setEditing({ ...editing, telepon: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Alamat</label>
                    <textarea
                      rows={2}
                      value={String(editing.alamat || '')}
                      onChange={(e) => setEditing({ ...editing, alamat: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'Sales' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Nama Sales</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      placeholder="Contoh: Rina Wijaya"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">NIK</label>
                      <input
                        type="text"
                        value={String(editing.nik || '')}
                        onChange={(e) => setEditing({ ...editing, nik: e.target.value })}
                        placeholder="Contoh: TJ-SLS-001"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-800 mb-1">No. Telepon</label>
                      <input
                        type="text"
                        value={String(editing.telepon || '')}
                        onChange={(e) => setEditing({ ...editing, telepon: e.target.value })}
                        placeholder="Contoh: 0812-1111-2222"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono min-h-[42px]"
                      />
                    </div>
                  </div>
                </>
              )}

              {activeTab === 'AlasanPerubahan' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Teks Alasan</label>
                    <input
                      required
                      type="text"
                      value={String(editing.nama || '')}
                      onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Kategori</label>
                    <SearchableSelect
                      required
                      value={String(editing.kategori || '')}
                      onChange={(e) => setEditing({ ...editing, kategori: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                    >
                      <option value="">Pilih Kategori...</option>
                      {Object.entries(ALASAN_KATEGORI_LABEL).map(([k, lbl]) => (
                        <option key={k} value={k}>{lbl}</option>
                      ))}
                    </SearchableSelect>
                  </div>
                </>
              )}

              {activeTab === 'ChecklistNote' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Urutan</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={Number(editing.urutan ?? 1)}
                      onChange={(e) => setEditing({ ...editing, urutan: Number(e.target.value) })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm tabular-nums min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-800 mb-1">Teks Butir NOTE</label>
                    <textarea
                      required
                      rows={3}
                      value={String(editing.teks || '')}
                      onChange={(e) => setEditing({ ...editing, teks: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              {['Operator', 'TipeBus', 'DepoPool', 'JenisKerusakan'].includes(activeTab) && (
                <div>
                  <label className="block text-sm font-medium text-slate-800 mb-1">
                    Nama {currentTabInfo.label}
                  </label>
                  <input
                    required
                    type="text"
                    value={String(editing.nama || '')}
                    onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[42px]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#005EA8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Impor Excel */}
      {showImport && currentTabInfo.importable && (
        <MasterImportModal
          target={activeTab}
          master={master}
          barisOrders={barisOrders}
          unitMedia={unitMedia}
          onClose={() => setShowImport(false)}
          onImported={(target, rows) => onReplaceEntity(target, rows)}
          onNotify={onNotify}
        />
      )}

      {pendingDelete && (
        <ConfirmModal
          title="Hapus Permanen Data?"
          message="Penghapusan permanen hanya akan berhasil apabila data belum dipakai oleh entitas lain. Jika sudah dipakai, gunakan tombol Nonaktifkan."
          confirmLabel="Hapus Permanen"
          danger
          onConfirm={() => void handleDeletePermanent(pendingDelete)}
          onCancel={() => setPendingDelete(null)}
        />
      )}

      {/* Modal Kelola Kategori Media (Tambah & Ganti Nama) */}
      {showKategoriModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 modal-safe-pad backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-base font-bold text-slate-900">Kelola Kategori Media</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tambah kategori baru atau ganti nama kategori pada seluruh media terkait.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowKategoriModal(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 min-h-[38px] min-w-[38px] flex items-center justify-center"
                aria-label="Tutup kelola kategori"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <form onSubmit={handleAddKategoriToList} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newKategoriName}
                  onChange={(e) => setNewKategoriName(e.target.value)}
                  placeholder="Nama kategori baru (mis. Eksterior Samping)"
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 text-sm min-h-[42px]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#005EA8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[42px] whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah
                </button>
              </form>

              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {mediaKategoriOptions.map((kat) => {
                  const count = mediaKategoriCounts.get(kat) || 0;
                  const isRenaming = renamingKategori === kat;
                  return (
                    <li key={kat} className="px-4 py-3 bg-white">
                      {isRenaming ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameTargetValue}
                              onChange={(e) => setRenameTargetValue(e.target.value)}
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm min-h-[38px]"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={updatingKategori}
                              onClick={() => void handleRenameKategori(kat)}
                              className="rounded-lg bg-[#005EA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[38px]"
                            >
                              {updatingKategori ? 'Menyimpan...' : 'Simpan'}
                            </button>
                            <button
                              type="button"
                              disabled={updatingKategori}
                              onClick={() => setRenamingKategori(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 min-h-[38px]"
                            >
                              Batal
                            </button>
                          </div>
                          {kat === 'FULL_BODY' && (
                            <p className="text-[11px] text-amber-800">
                              Catatan: kategori bawaan Full Body dipakai otomatis untuk checklist foto sisi eksterior di form lapangan.
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {formatMediaKategori(kat)}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {count} item media
                              {kat === 'FULL_BODY' ? ' · Bawaan checklist eksterior' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingKategori(kat);
                              setRenameTargetValue(formatMediaKategori(kat));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[36px] shrink-0"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            Ganti
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Kategori baru langsung tersimpan begitu dipakai oleh minimal 1 item media. Mengganti nama kategori akan memperbarui seluruh media terkait di database secara otomatis.
              </p>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowKategoriModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
