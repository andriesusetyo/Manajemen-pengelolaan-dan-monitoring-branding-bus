import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from './components/AppShell';
import { BerandaView } from './components/BerandaView';
import { ChangePinModal } from './components/ChangePinModal';
import { LoginView } from './components/LoginView';
import { ToastContainer, type ToastMessage, type ToastType } from './components/Toast';
import { AuditLogView } from './components/admin/AuditLogView';
import { PenggunaView } from './components/admin/PenggunaView';
import { SetelanView } from './components/admin/SetelanView';
import { MasterDataView } from './components/master/MasterDataView';
import { KetersediaanView } from './components/order/KetersediaanView';
import { OrderView } from './components/order/OrderView';
import type { OrderImportResult } from './components/order/OrderImportModal';
import { TugasJadwalView } from './components/tugas/TugasJadwalView';
import { AntreanView } from './components/lapangan/AntreanView';
import { PersetujuanBAView } from './components/ba/PersetujuanBAView';
import { TayangView, type TayangStatePatch } from './components/tayang/TayangView';
import { LaporanView } from './components/laporan/LaporanView';
import { PanduanView } from './components/PanduanView';
import {
  apiCall,
  clearSession,
  getSessionToken,
  getStoredUser,
  setStoredUser,
} from './lib/api';
import {
  getPendingQueueCount,
  loadMasterSnapshot,
  requestPersistentStorage,
  saveMasterOnly,
  saveMasterSnapshot,
  saveOperasionalSnapshot,
  saveTayangSnapshot,
} from './lib/db';
import { computeOrderStatus } from './lib/availability';
import { processUploadQueue } from './lib/offlineQueue';
import { generateId } from './lib/utils';
import type {
  BarisOrder,
  BeritaAcaraRecord,
  BootstrapData,
  FotoRecord,
  KunjunganGagal,
  MasterEntityName,
  NavSection,
  OrderRecord,
  RiwayatJadwal,
  SetelanItem,
  Tugas,
  UnitMedia,
  UserProfile,
} from './types';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(false);
  const [restoringSession, setRestoringSession] = useState(() => Boolean(getSessionToken()));
  const didAttemptRestore = useRef(false);
  const [activeNav, setActiveNav] = useState<NavSection>('beranda');
  const [showChangePin, setShowChangePin] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<string | null>(null);
  const [persistentGranted, setPersistentGranted] = useState(false);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);

  const notify = useCallback((type: ToastType, text: string) => {
    setToasts((prev) => [...prev, { id: generateId(), type, text }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshQueueCount = useCallback(async () => {
    const count = await getPendingQueueCount();
    setPendingQueueCount(count);
  }, []);

  // Minta penyimpanan persisten IndexedDB saat aplikasi dimuat (penting untuk iOS/Safari)
  useEffect(() => {
    void requestPersistentStorage().then((granted) => setPersistentGranted(granted));
    void refreshQueueCount();
  }, [refreshQueueCount]);

  const loadBootstrap = useCallback(
    async (loggedInUser?: UserProfile) => {
      const targetUser = loggedInUser || user;
      let showedCache = false;

      // Stale-While-Revalidate: jika layar belum terisi data, tampilkan cache lokal lebih dulu
      if (!bootstrap && targetUser) {
        const cached = await loadMasterSnapshot(targetUser.id);
        if (cached) {
          showedCache = true;
          const isField = targetUser.peran === 'PETUGAS';
          setBootstrap({
            user: targetUser,
            ...cached.data,
            foto: cached.data.foto || [],
            beritaAcara: cached.data.beritaAcara || [],
            unggahanTayang: isField ? [] : cached.data.unggahanTayang || [],
            dataDispatch: [],
            dataRealisasi: [],
            tayangHarian: isField ? [] : cached.data.tayangHarian || [],
            perpanjangan: isField ? [] : cached.data.perpanjangan || [],
            keputusanStop: isField ? [] : cached.data.keputusanStop || [],
            penggantian: isField ? [] : cached.data.penggantian || [],
          });
          setCacheUpdatedAt(cached.updated_at);
        }
      }

      setLoadingBootstrap(true);
      const res = await apiCall<BootstrapData>('bootstrap');
      setLoadingBootstrap(false);

      if (res.ok && res.data) {
        setBootstrap(res.data);
        setUser(res.data.user);
        setStoredUser(res.data.user);
        await saveMasterSnapshot(res.data);
        setCacheUpdatedAt(new Date().toISOString());
        return;
      }

      if (res.error?.includes('Sesi tidak valid')) {
        clearSession();
        setUser(null);
        setBootstrap(null);
        notify('error', res.error);
        return;
      }

      if (res.error?.includes('WAJIB_GANTI_PIN') && targetUser) {
        const forcedUser: UserProfile = { ...targetUser, wajib_ganti_pin: true };
        setUser(forcedUser);
        setStoredUser(forcedUser);
        setBootstrap(null);
        return;
      }

      // Jika sudah tampil dari cache (baik SWR maupun data di memori), cukup beri notifikasi halus
      if (showedCache || bootstrap) {
        notify('info', 'Menampilkan data cache lokal karena server tidak terjangkau.');
        return;
      }

      // Fallback offline bila cache belum sempat dimuat di atas
      if (targetUser) {
        const cached = await loadMasterSnapshot(targetUser.id);
        if (cached) {
          const isField = targetUser.peran === 'PETUGAS';
          setBootstrap({
            user: targetUser,
            ...cached.data,
            foto: cached.data.foto || [],
            beritaAcara: cached.data.beritaAcara || [],
            unggahanTayang: isField ? [] : cached.data.unggahanTayang || [],
            dataDispatch: [],
            dataRealisasi: [],
            tayangHarian: isField ? [] : cached.data.tayangHarian || [],
            perpanjangan: isField ? [] : cached.data.perpanjangan || [],
            keputusanStop: isField ? [] : cached.data.keputusanStop || [],
            penggantian: isField ? [] : cached.data.penggantian || [],
          });
          setCacheUpdatedAt(cached.updated_at);
          notify('info', 'Menampilkan data cache lokal karena server tidak terjangkau.');
          return;
        }
      }

      notify('error', res.error || 'Gagal memuat data awal aplikasi.');
    },
    [bootstrap, notify, user]
  );

  // Pulihkan sesi tersimpan saat aplikasi dibuka atau browser di-refresh
  useEffect(() => {
    if (didAttemptRestore.current) return;
    didAttemptRestore.current = true;

    const token = getSessionToken();
    if (!token) {
      setRestoringSession(false);
      return;
    }

    const restore = async () => {
      const savedUser = getStoredUser();

      if (savedUser && !savedUser.wajib_ganti_pin) {
        setUser(savedUser);
        setRestoringSession(false);
        await loadBootstrap(savedUser);
        return;
      }

      const res = await apiCall<UserProfile>('me');
      if (res.ok && res.data) {
        setUser(res.data);
        setStoredUser(res.data);
        setRestoringSession(false);
        if (!res.data.wajib_ganti_pin) {
          await loadBootstrap(res.data);
        }
        return;
      }

      if (res.error?.includes('Sesi tidak valid')) {
        clearSession();
        setRestoringSession(false);
        return;
      }

      // Bila offline tetapi user tersimpan ada (mis. wajib ganti PIN), pertahankan sesi lokal
      if (savedUser) {
        setUser(savedUser);
      } else {
        notify('error', res.error || 'Gagal memulihkan sesi. Periksa koneksi internet Anda.');
      }
      setRestoringSession(false);
    };

    void restore();
  }, [loadBootstrap, notify]);

  const handleLoginSuccess = async (loggedUser: UserProfile, _token: string) => {
    setUser(loggedUser);
    setStoredUser(loggedUser);
    setActiveNav('beranda');
    if (loggedUser.wajib_ganti_pin) {
      return;
    }
    await loadBootstrap(loggedUser);
  };

  const handleLogout = async () => {
    await apiCall('logout');
    clearSession();
    setUser(null);
    setBootstrap(null);
    setShowChangePin(false);
    setActiveNav('beranda');
  };

  const handlePinChanged = async (updated: UserProfile) => {
    const wasForced = Boolean(user?.wajib_ganti_pin);
    setUser(updated);
    setStoredUser(updated);
    setShowChangePin(false);
    notify('success', 'PIN berhasil diperbarui.');
    if (wasForced) {
      await loadBootstrap(updated);
    } else if (bootstrap) {
      setBootstrap({ ...bootstrap, user: updated });
    }
  };

  const handleReplaceMasterEntity = (entity: MasterEntityName, rows: unknown[]) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const next: BootstrapData = {
        ...prev,
        master: {
          ...prev.master,
          [entity]: rows,
        },
      };
      void saveMasterOnly(next);
      return next;
    });
  };

  const handleUsersUpdated = (pengguna: UserProfile[]) => {
    setBootstrap((prev) => (prev ? { ...prev, pengguna } : prev));
  };

  const handleSetelanUpdated = (setelan: SetelanItem[]) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const next = { ...prev, setelan };
      void saveMasterOnly(next);
      return next;
    });
  };

  const handleOrderCreated = (res: { order: OrderRecord; barisOrders: BarisOrder[]; unitMedia: UnitMedia[] }) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const next: BootstrapData = {
        ...prev,
        orders: [res.order, ...prev.orders],
        barisOrders: [...prev.barisOrders, ...res.barisOrders],
        unitMedia: [...prev.unitMedia, ...res.unitMedia],
      };
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleOrderCancelled = (res: { order: OrderRecord; unitMedia: UnitMedia[]; tugas: Tugas[] }) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const unitPatchMap = new Map(res.unitMedia.map((u) => [u.id, u]));
      const tugasPatchMap = new Map(res.tugas.map((t) => [t.id, t]));
      const next: BootstrapData = {
        ...prev,
        orders: prev.orders.map((o) => (o.id === res.order.id ? res.order : o)),
        unitMedia:
          unitPatchMap.size > 0
            ? prev.unitMedia.map((u) => unitPatchMap.get(u.id) || u)
            : prev.unitMedia,
        tugas:
          tugasPatchMap.size > 0
            ? prev.tugas.map((t) => tugasPatchMap.get(t.id) || t)
            : prev.tugas,
      };
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleOrdersImported = (res: OrderImportResult) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const hasMasterPatch = Object.keys(res.updatedMaster || {}).length > 0;
      const next: BootstrapData = {
        ...prev,
        master: hasMasterPatch ? { ...prev.master, ...res.updatedMaster } : prev.master,
        orders: res.orders,
        barisOrders: res.barisOrders,
        unitMedia: res.unitMedia,
      };
      if (hasMasterPatch) void saveMasterOnly(next);
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleUnitMediaAdded = (items: UnitMedia[]) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const nextUnits = [...prev.unitMedia, ...items];
      const touchedBoIds = new Set(items.map((u) => u.baris_order_id));
      const touchedOrderIds = new Set(
        prev.barisOrders.filter((b) => b.aktif && touchedBoIds.has(b.id)).map((b) => b.order_id)
      );
      const nextOrders =
        touchedOrderIds.size > 0
          ? prev.orders.map((o) => {
              if (!touchedOrderIds.has(o.id)) return o;
              const boIds = new Set(
                prev.barisOrders.filter((b) => b.aktif && b.order_id === o.id).map((b) => b.id)
              );
              const unitsForOrd = nextUnits.filter((u) => u.aktif && boIds.has(u.baris_order_id));
              const nextStatus = computeOrderStatus(o.status, unitsForOrd);
              return nextStatus !== o.status ? { ...o, status: nextStatus } : o;
            })
          : prev.orders;
      const next: BootstrapData = { ...prev, orders: nextOrders, unitMedia: nextUnits };
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleTugasCreated = (created: Tugas) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const next: BootstrapData = { ...prev, tugas: [created, ...prev.tugas] };
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleTugasUpdated = (
    updated: Tugas,
    extra?: { riwayat?: RiwayatJadwal; gagal?: KunjunganGagal; unitMedia?: UnitMedia[] }
  ) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const unitPatchMap = new Map((extra?.unitMedia || []).map((u) => [u.id, u]));
      const next: BootstrapData = {
        ...prev,
        tugas: prev.tugas.map((t) => (t.id === updated.id ? updated : t)),
        riwayatJadwal: extra?.riwayat ? [extra.riwayat, ...prev.riwayatJadwal] : prev.riwayatJadwal,
        kunjunganGagal: extra?.gagal ? [extra.gagal, ...prev.kunjunganGagal] : prev.kunjunganGagal,
        unitMedia:
          unitPatchMap.size > 0
            ? prev.unitMedia.map((u) => unitPatchMap.get(u.id) || u)
            : prev.unitMedia,
      };
      void saveOperasionalSnapshot(next);
      return next;
    });
  };

  const handleFotoAdded = useCallback((created: FotoRecord) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const exists = prev.foto.some((f) => f.client_id && f.client_id === created.client_id);
      if (exists) return prev;
      const next: BootstrapData = { ...prev, foto: [...prev.foto, created] };
      void saveOperasionalSnapshot(next);
      return next;
    });
  }, []);

  const handleBAUpdated = useCallback(
    (res: { beritaAcara: BeritaAcaraRecord; tugas: Tugas; unitMedia?: UnitMedia[]; order?: OrderRecord | null }) => {
      setBootstrap((prev) => {
        if (!prev) return prev;
        const unitPatchMap = new Map((res.unitMedia || []).map((u) => [u.id, u]));
        const hasBa = prev.beritaAcara.some((b) => b.id === res.beritaAcara.id);
        const nextBA = hasBa
          ? prev.beritaAcara.map((b) => (b.id === res.beritaAcara.id ? res.beritaAcara : b))
          : [res.beritaAcara, ...prev.beritaAcara];
        const next: BootstrapData = {
          ...prev,
          beritaAcara: nextBA,
          tugas: prev.tugas.map((t) => (t.id === res.tugas.id ? res.tugas : t)),
          unitMedia:
            unitPatchMap.size > 0
              ? prev.unitMedia.map((u) => unitPatchMap.get(u.id) || u)
              : prev.unitMedia,
          orders: res.order
            ? prev.orders.map((o) => (o.id === res.order!.id ? res.order! : o))
            : prev.orders,
        };
        void saveOperasionalSnapshot(next);
        return next;
      });
    },
    []
  );

  const handleTayangPatch = useCallback((patch: TayangStatePatch) => {
    setBootstrap((prev) => {
      if (!prev) return prev;
      const next: BootstrapData = { ...prev };
      if (patch.unggahanTayang !== undefined) next.unggahanTayang = patch.unggahanTayang;
      if (patch.dataDispatch !== undefined) next.dataDispatch = patch.dataDispatch;
      if (patch.dataRealisasi !== undefined) next.dataRealisasi = patch.dataRealisasi;
      if (patch.tayangHarian !== undefined) next.tayangHarian = patch.tayangHarian;
      if (patch.perpanjangan !== undefined) next.perpanjangan = patch.perpanjangan;
      if (patch.keputusanStop !== undefined) next.keputusanStop = patch.keputusanStop;
      if (patch.penggantian !== undefined) next.penggantian = patch.penggantian;
      if (patch.unitMedia !== undefined) next.unitMedia = patch.unitMedia;
      if (patch.barisOrders !== undefined) next.barisOrders = patch.barisOrders;
      if (patch.tugas !== undefined) next.tugas = patch.tugas;
      if (patch.order) {
        next.orders = prev.orders.map((o) => (o.id === patch.order!.id ? patch.order! : o));
      }
      if (patch.lastUploadDate !== undefined) next.lastUploadDate = patch.lastUploadDate;
      void saveTayangSnapshot(next, patch.lastUploadDate !== undefined);
      if (
        patch.unitMedia !== undefined ||
        patch.barisOrders !== undefined ||
        patch.tugas !== undefined ||
        patch.order !== undefined
      ) {
        void saveOperasionalSnapshot(next);
      }
      return next;
    });
  }, []);

  // Sinkronisasi otomatis antrean saat perangkat kembali online (tanpa Background Sync API)
  useEffect(() => {
    if (!user || user.wajib_ganti_pin) return;
    const onOnline = () => {
      void processUploadQueue(undefined, {
        onFotoSynced: handleFotoAdded,
        onBASynced: handleBAUpdated,
      }).then((summary) => {
        void refreshQueueCount();
        if (summary.sent > 0) {
          notify('success', `${summary.sent} item antrean offline berhasil terkirim otomatis.`);
        }
      });
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user, handleFotoAdded, handleBAUpdated, refreshQueueCount, notify]);

  // Memulihkan sesi yang tersimpan di perangkat
  if (restoringSession) {
    return (
      <div className="min-h-[100dvh] bg-[#EEF2F6] flex flex-col items-center justify-center p-6 text-center modal-safe-pad">
        <div className="h-10 w-10 rounded-full border-3 border-[#005EA8]/20 border-t-[#005EA8] animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-900">Memulihkan sesi Branding Armada...</p>
        <p className="text-xs text-slate-500 mt-1">
          Memeriksa sesi login yang masih aktif.
        </p>
      </div>
    );
  }

  // Belum login
  if (!user) {
    return (
      <>
        <LoginView onSuccess={handleLoginSuccess} />
        <ToastContainer messages={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Wajib ganti PIN awal
  if (user.wajib_ganti_pin) {
    return (
      <>
        <div className="min-h-[100dvh] bg-[#EEF2F6]" />
        <ChangePinModal
          user={user}
          forced
          onSuccess={handlePinChanged}
          onLogout={handleLogout}
        />
        <ToastContainer messages={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Memuat bootstrap pertama kali
  if (!bootstrap) {
    return (
      <div className="min-h-[100dvh] bg-[#EEF2F6] flex flex-col items-center justify-center p-6 text-center modal-safe-pad">
        <div className="h-10 w-10 rounded-full border-3 border-[#005EA8]/20 border-t-[#005EA8] animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-900">Menyiapkan data Branding Armada...</p>
        <p className="text-xs text-slate-500 mt-1">
          Memuat master armada, rute, media, dan setelan operasional.
        </p>
      </div>
    );
  }

  const renderContent = () => {
    switch (activeNav) {
      case 'beranda':
        return (
          <BerandaView
            data={bootstrap}
            cacheUpdatedAt={cacheUpdatedAt}
            persistentGranted={persistentGranted}
            pendingQueueCount={pendingQueueCount}
            onNavigate={setActiveNav}
          />
        );
      case 'master':
        return (
          <MasterDataView
            master={bootstrap.master}
            barisOrders={bootstrap.barisOrders}
            unitMedia={bootstrap.unitMedia}
            onReplaceEntity={handleReplaceMasterEntity}
            onNotify={notify}
          />
        );
      case 'pengguna':
        return (
          <PenggunaView
            currentUser={user}
            users={bootstrap.pengguna || []}
            onUpdated={handleUsersUpdated}
            onNotify={notify}
          />
        );
      case 'setelan':
        return (
          <SetelanView
            setelan={bootstrap.setelan}
            onUpdated={handleSetelanUpdated}
            onDemoReset={() => void loadBootstrap(user)}
            onNotify={notify}
          />
        );
      case 'audit':
        return <AuditLogView />;
      case 'order':
        return (
          <OrderView
            data={bootstrap}
            onOrderCreated={handleOrderCreated}
            onOrdersImported={handleOrdersImported}
            onOrderCancelled={handleOrderCancelled}
            onUnitMediaAdded={handleUnitMediaAdded}
            onTugasCreated={handleTugasCreated}
            onNotify={notify}
          />
        );
      case 'ketersediaan':
        return (
          <KetersediaanView
            master={bootstrap.master}
            orders={bootstrap.orders}
            barisOrders={bootstrap.barisOrders}
            unitMedia={bootstrap.unitMedia}
          />
        );
      case 'tugas':
        return (
          <TugasJadwalView
            data={bootstrap}
            onTugasCreated={handleTugasCreated}
            onTugasUpdated={handleTugasUpdated}
            onFotoAdded={handleFotoAdded}
            onBASubmitted={handleBAUpdated}
            onQueueChanged={() => void refreshQueueCount()}
            onNotify={notify}
          />
        );
      case 'antrean':
        return (
          <AntreanView
            onFotoSynced={handleFotoAdded}
            onBASynced={handleBAUpdated}
            onQueueChanged={() => void refreshQueueCount()}
            onNotify={notify}
          />
        );
      case 'persetujuan':
        return (
          <PersetujuanBAView
            data={bootstrap}
            onBAUpdated={handleBAUpdated}
            onNotify={notify}
          />
        );
      case 'tayang':
        return (
          <TayangView
            data={bootstrap}
            onPatch={handleTayangPatch}
            onNotify={notify}
          />
        );
      case 'laporan':
        return (
          <LaporanView
            data={bootstrap}
            onNotify={notify}
          />
        );
      case 'panduan':
        return (
          <PanduanView
            role={user.peran}
            onNotify={notify}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        user={user}
        active={activeNav}
        onNavigate={setActiveNav}
        onLogout={handleLogout}
        onOpenChangePin={() => setShowChangePin(true)}
        onRefresh={() => void loadBootstrap(user)}
        refreshing={loadingBootstrap}
        pendingQueueCount={pendingQueueCount}
      >
        {renderContent()}
      </AppShell>

      {showChangePin && (
        <ChangePinModal
          user={user}
          onSuccess={handlePinChanged}
          onClose={() => setShowChangePin(false)}
        />
      )}

      <ToastContainer messages={toasts} onDismiss={dismissToast} />
    </>
  );
}
