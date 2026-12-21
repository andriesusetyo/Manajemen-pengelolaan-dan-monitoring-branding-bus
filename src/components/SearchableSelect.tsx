import React, {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

interface ParsedOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface SearchableSelectProps {
  value?: string | number | readonly string[];
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children?: React.ReactNode;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  title?: string;
  'aria-label'?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

function parseOptions(children: React.ReactNode, group?: string): ParsedOption[] {
  const result: ParsedOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<Record<string, unknown>>(child)) return;
    if (child.type === React.Fragment) {
      result.push(...parseOptions(child.props.children as React.ReactNode, group));
      return;
    }
    if (child.type === 'optgroup') {
      const grpLabel = String(child.props.label ?? '');
      result.push(...parseOptions(child.props.children as React.ReactNode, grpLabel));
      return;
    }
    if (child.type === 'option') {
      const label = extractNodeText(child.props.children as React.ReactNode).trim();
      const rawVal = child.props.value;
      const val = rawVal !== undefined && rawVal !== null ? String(rawVal) : label;
      result.push({
        value: val,
        label: label || val,
        disabled: Boolean(child.props.disabled),
        group,
      });
    }
  });
  return result;
}

interface PopoverRect {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  children,
  className = '',
  required,
  disabled,
  id,
  name,
  title,
  'aria-label': ariaLabel,
  placeholder = 'Pilih...',
  searchPlaceholder = 'Cari pilihan...',
  emptyText = 'Tidak ada pilihan yang cocok.',
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [rect, setRect] = useState<PopoverRect | null>(null);

  const strValue = value === undefined || value === null ? '' : String(value);

  const options = useMemo(() => parseOptions(children), [children]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === strValue) || null,
    [options, strValue]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.group && o.group.toLowerCase().includes(q)) ||
        o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const desiredWidth = Math.min(Math.max(r.width, 220), vw - 16);
    let left = r.left;
    if (left + desiredWidth > vw - 8) {
      left = Math.max(8, vw - desiredWidth - 8);
    }

    const spaceBelow = vh - r.bottom - gap - 8;
    const spaceAbove = r.top - gap - 8;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(160, Math.min(320, openUp ? spaceAbove : spaceBelow));

    setRect({
      top: openUp ? r.top - gap : r.bottom + gap,
      left,
      width: desiredWidth,
      maxHeight,
      openUp,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, filtered.length]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);

    const onOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onScrollOrResize = (e: Event) => {
      if (e.type === 'scroll' && popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('touchstart', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('touchstart', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setHighlightIdx(-1);
      return;
    }
    const selIdx = filtered.findIndex((o) => o.value === strValue && !o.disabled);
    setHighlightIdx(selIdx >= 0 ? selIdx : filtered.findIndex((o) => !o.disabled));
  }, [open, filtered, strValue]);

  useEffect(() => {
    if (!open || highlightIdx < 0 || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLElement>(`[data-opt-idx="${highlightIdx}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [open, highlightIdx]);

  const emitSelect = (val: string) => {
    setOpen(false);
    if (onChange) {
      const syntheticEvent = {
        target: { value: val, name: name || '', id: id || '' },
        currentTarget: { value: val, name: name || '', id: id || '' },
      } as unknown as React.ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length === 0) return;
      let next = highlightIdx;
      for (let step = 0; step < filtered.length; step++) {
        next = (next + 1) % filtered.length;
        if (!filtered[next].disabled) {
          setHighlightIdx(next);
          break;
        }
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length === 0) return;
      let prev = highlightIdx < 0 ? 0 : highlightIdx;
      for (let step = 0; step < filtered.length; step++) {
        prev = (prev - 1 + filtered.length) % filtered.length;
        if (!filtered[prev].disabled) {
          setHighlightIdx(prev);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[highlightIdx];
      if (target && !target.disabled) {
        emitSelect(target.value);
      }
    }
  };

  // Wrapper mewarisi flex/width agar tata letak toolbar dan grid tetap presisi
  const isFullWidth = /\bw-full\b/.test(className);
  const triggerClasses = [
    className || 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-h-[42px]',
    'inline-flex items-center justify-between gap-2 text-left transition-colors',
    disabled ? 'opacity-60 cursor-not-allowed bg-slate-100' : 'cursor-pointer hover:border-slate-400',
    open ? 'ring-2 ring-[#005EA8]/20 border-[#005EA8]' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const displayText = selectedOption ? selectedOption.label : placeholder;

  return (
    <span className={`relative ${isFullWidth ? 'block w-full' : 'inline-flex align-middle'} min-w-0`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={strValue}
          onChange={() => {}}
          className="sr-only pointer-events-none"
        />
      )}
      <button
        ref={triggerRef}
        id={id}
        name={name}
        type="button"
        disabled={disabled}
        title={title || displayText}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        className={triggerClasses}
      >
        <span className={`truncate min-w-0 ${selectedOption ? '' : 'text-slate-400'}`}>
          {displayText}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180 text-[#005EA8]' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open &&
        rect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${rect.left}px`,
              width: `${rect.width}px`,
              top: rect.openUp ? undefined : `${rect.top}px`,
              bottom: rect.openUp ? `${window.innerHeight - rect.top}px` : undefined,
              maxHeight: `${rect.maxHeight}px`,
            }}
            className="z-[9999] flex flex-col rounded-xl border border-slate-200 bg-white shadow-[0_12px_32px_rgba(9,46,87,0.18)] overflow-hidden"
          >
            <div className="p-2 border-b border-slate-100 bg-slate-50/80 shrink-0">
              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-7 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#005EA8] focus:outline-none focus:ring-2 focus:ring-[#005EA8]/15 min-h-[34px]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700"
                    aria-label="Hapus pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div ref={listRef} className="overflow-y-auto overscroll-contain py-1 flex-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">{emptyText}</div>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === strValue;
                  const isHighlighted = idx === highlightIdx;
                  const prevGroup = idx > 0 ? filtered[idx - 1].group : undefined;
                  const showGroup = opt.group && opt.group !== prevGroup;

                  return (
                    <React.Fragment key={`${opt.group || ''}-${opt.value}-${idx}`}>
                      {showGroup && (
                        <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          {opt.group}
                        </div>
                      )}
                      <button
                        type="button"
                        role="option"
                        data-opt-idx={idx}
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => !opt.disabled && setHighlightIdx(idx)}
                        onClick={() => {
                          if (!opt.disabled) emitSelect(opt.value);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                          opt.disabled
                            ? 'text-slate-400 cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#005EA8]/10 text-[#092E57] font-semibold'
                              : isHighlighted
                                ? 'bg-slate-100 text-slate-900'
                                : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 text-[#005EA8] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </span>
  );
};
