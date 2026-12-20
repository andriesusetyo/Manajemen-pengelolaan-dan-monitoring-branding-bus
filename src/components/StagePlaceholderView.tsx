import React from 'react';
import { Layers, ArrowLeft } from 'lucide-react';
import type { NavSection } from '../types';

interface StagePlaceholderViewProps {
  title: string;
  stage: string;
  description: string;
  items: string[];
  onBack: () => void;
  onGoMaster?: () => void;
}

export const StagePlaceholderView: React.FC<StagePlaceholderViewProps> = ({
  title,
  stage,
  description,
  items,
  onBack,
  onGoMaster,
}) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 max-w-2xl">
      <div className="flex items-center gap-2 text-xs font-medium text-[#005EA8] mb-3">
        <Layers className="h-4 w-4" aria-hidden="true" />
        <span>Dijadwalkan pada {stage}</span>
      </div>
      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{description}</p>

      <ul className="mt-5 space-y-2 text-sm text-slate-700 border-t border-slate-100 pt-5">
        {items.map((text) => (
          <li key={text} className="flex items-start gap-2.5">
            <span className="text-[#005EA8] font-bold leading-5">·</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>

      <div className="mt-7 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg bg-[#005EA8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3A6E] min-h-[44px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali ke Beranda
        </button>
        {onGoMaster && (
          <button
            type="button"
            onClick={onGoMaster}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
          >
            Buka Master Data
          </button>
        )}
      </div>
    </div>
  );
};
