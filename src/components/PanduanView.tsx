import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileDown,
  HelpCircle,
  Search,
  ShieldCheck,
  Info,
  CheckCircle2,
  ArrowRight,
  Wrench,
} from 'lucide-react';
import type { UserRole } from '../types';
import {
  ACCESS_MATRIX,
  getAllowedManualTabs,
  MANUAL_SECTIONS,
  STATUS_DICTIONARY,
  TROUBLESHOOTING_ITEMS,
  WORKFLOW_STAGES,
  type ManualTabId,
} from '../lib/manualBook';
import { exportManualBookPdf } from '../lib/manualBookPdf';
import { PERAN_LABEL } from '../lib/utils';

interface PanduanViewProps {
  role: UserRole;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TAB_LABELS: Record<ManualTabId, string> = {
  ADMIN: 'Admin',
  KOORDINATOR: 'Koordinator',
  PETUGAS: 'Petugas Lapangan',
  umum: 'Dasar & Alur',
  status: 'Kamus Status',
  bantuan: 'Troubleshooting',
};

export const PanduanView: React.FC<PanduanViewProps> = ({ role, onNotify }) => {
  const allowedTabs = useMemo(() => getAllowedManualTabs(role), [role]);
  const [activeTab, setActiveTab] = useState<ManualTabId>(() => allowedTabs[0]);
  const [query, setQuery] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [exporting, setExporting] = useState<'ACTIVE_ROLE' | 'ALL_ALLOWED' | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? true),
    }));
  };

  const activeSection = useMemo(
    () => MANUAL_SECTIONS.find((s) => s.id === activeTab) || null,
    [activeTab]
  );

  const filteredGroups = useMemo(() => {
    if (!activeSection) return [];
    if (!normalizedQuery) return activeSection.groups;
    return activeSection.groups.filter((g) => {
      const hay = [g.title, g.menu || '', g.summary, g.note || '', ...g.steps]
        .join(' ')
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [activeSection, normalizedQuery]);

  const filteredStatuses = useMemo(() => {
    if (!normalizedQuery) return STATUS_DICTIONARY;
    return STATUS_DICTIONARY.map((grp) => ({
      ...grp,
      items: grp.items.filter(
        (it) =>
          it.code.toLowerCase().includes(normalizedQuery) ||
          it.meaning.toLowerCase().includes(normalizedQuery)
      ),
    })).filter((grp) => grp.items.length > 0);
  }, [normalizedQuery]);

  const filteredTroubleshooting = useMemo(() => {
    if (!normalizedQuery) return TROUBLESHOOTING_ITEMS;
    return TROUBLESHOOTING_ITEMS.filter(
      (it) =>
        it.issue.toLowerCase().includes(normalizedQuery) ||
        it.solution.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const handleDownloadPdf = async (scope: 'ACTIVE_ROLE' | 'ALL_ALLOWED') => {
    setExporting(scope);
    try {
      const filename = await exportManualBookPdf({ scope, role, activeTab });
      onNotify('success', `Manual book PDF "${filename}" berhasil diunduh.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat file PDF manual book.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Bar Atas: Pencarian & Unduh PDF */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari langkah, menu, status, atau kendala..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#005EA8] focus:outline-none focus:ring-2 focus:ring-[#005EA8]/15 min-h-[42px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownloadPdf('ACTIVE_ROLE')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 min-h-[42px]"
          >
            <FileDown className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
            {exporting === 'ACTIVE_ROLE' ? 'Membuat PDF...' : `PDF Tab Ini`}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownloadPdf('ALL_ALLOWED')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#005EA8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3A6E] disabled:opacity-50 min-h-[42px]"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            {exporting === 'ALL_ALLOWED'
              ? 'Membuat PDF...'
              : role === 'PETUGAS'
                ? 'Unduh PDF Petugas'
                : 'Unduh PDF Lengkap'}
          </button>
        </div>
      </div>

      {/* Navigasi Tab Manual Book */}
      <div className="overflow-x-auto -mx-1 px-1">
        <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 min-w-full sm:min-w-0">
          {allowedTabs.map((tabId) => {
            const isActive = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors min-h-[38px] ${
                  isActive
                    ? 'bg-[#092E57] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {TAB_LABELS[tabId]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Konten Tab: Panduan Role & Panduan Umum */}
      {activeSection && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sky-100 bg-gradient-to-r from-[#092E57]/[0.03] to-[#0077C8]/[0.06] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-xl bg-[#005EA8]/12 text-[#005EA8] flex items-center justify-center shrink-0">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">{activeSection.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {activeSection.description}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#005EA8] shrink-0">
              Akun Anda: {PERAN_LABEL[role]}
            </span>
          </div>

          {/* Alur Proses Bisnis + Matriks Hak Akses khusus tab Dasar & Alur */}
          {activeTab === 'umum' && !normalizedQuery && (
            <div className="grid grid-cols-1 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ArrowRight className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
                  <h4 className="text-sm font-bold text-slate-900">Alur Proses Bisnis End-to-End (8 Tahap)</h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {WORKFLOW_STAGES.map((st) => (
                    <div
                      key={st.step}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="h-6 w-6 rounded-lg bg-[#092E57] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                          {st.step}
                        </span>
                        <span className="text-[10px] font-semibold text-[#005EA8] text-right">
                          {st.actor}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-slate-900">{st.title}</p>
                      <p className="text-[11px] text-slate-600 leading-snug">{st.detail}</p>
                    </div>
                  ))}
                </div>
              </div>

              {role !== 'PETUGAS' && (
                <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
                    <h4 className="text-sm font-bold text-slate-900">Matriks Hak Akses Menu per Role</h4>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/50 text-slate-600">
                          <th className="py-2.5 px-4 font-semibold">Menu / Modul</th>
                          <th className="py-2.5 px-4 font-semibold">Admin</th>
                          <th className="py-2.5 px-4 font-semibold">Koordinator</th>
                          <th className="py-2.5 px-4 font-semibold">Petugas Lapangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {ACCESS_MATRIX.map((row) => (
                          <tr key={row.menu} className="hover:bg-slate-50/60">
                            <td className="py-2.5 px-4 font-semibold text-slate-900">{row.menu}</td>
                            <td className="py-2.5 px-4 text-slate-700">{row.admin}</td>
                            <td className="py-2.5 px-4 text-slate-700">{row.koordinator}</td>
                            <td className="py-2.5 px-4 text-slate-700">{row.petugas}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Kartu Langkah Kerja */}
          {filteredGroups.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada bagian panduan yang cocok dengan pencarian &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGroups.map((group, idx) => {
                const isOpen = openGroups[group.id] ?? true;
                return (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="h-7 w-7 rounded-lg bg-[#005EA8]/10 text-[#005EA8] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <h4 className="text-sm font-bold text-slate-900">{group.title}</h4>
                            {group.menu && (
                              <span className="text-[11px] font-medium text-[#005EA8]">
                                · {group.menu}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{group.summary}</p>
                        </div>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-5 pt-1 border-t border-slate-100 space-y-3">
                        <ol className="space-y-2 mt-2">
                          {group.steps.map((step, sIdx) => (
                            <li key={sIdx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                              <CheckCircle2
                                className="h-4 w-4 text-emerald-600 shrink-0 mt-1"
                                aria-hidden="true"
                              />
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>

                        {group.note && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900">
                            <Info className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>
                              <strong>Catatan:</strong> {group.note}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Konten Tab: Kamus Status */}
      {activeTab === 'status' && (
        <div className="space-y-4">
          {filteredStatuses.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada status yang cocok dengan pencarian &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredStatuses.map((grp) => (
              <div key={grp.title} className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-[#005EA8]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-slate-900">{grp.title}</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {grp.items.map((item) => (
                    <div
                      key={item.code}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4"
                    >
                      <code className="text-xs font-mono font-semibold text-[#092E57] sm:w-60 shrink-0">
                        {item.code}
                      </code>
                      <span className="text-xs text-slate-600 leading-relaxed">{item.meaning}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Konten Tab: Troubleshooting */}
      {activeTab === 'bantuan' && (
        <div className="space-y-3">
          {filteredTroubleshooting.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Tidak ada kendala yang cocok dengan pencarian &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredTroubleshooting.map((item) => (
              <div
                key={item.issue}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex items-start gap-3"
              >
                <span className="h-9 w-9 rounded-xl bg-orange-50 text-[#F47920] flex items-center justify-center shrink-0">
                  <Wrench className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 space-y-1">
                  <h4 className="text-sm font-bold text-slate-900">{item.issue}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.solution}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
