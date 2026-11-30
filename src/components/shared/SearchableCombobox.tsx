import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface ComboboxOption {
  value: string;
  label: string;
  subtitle?: string;
  keywords?: string;
}

interface SearchableComboboxProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: ComboboxOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  allowClear?: boolean;
  clearLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function SearchableCombobox({
  id,
  value,
  onValueChange,
  options,
  placeholder = 'Select an option',
  searchPlaceholder = 'Search...',
  emptyMessage = 'No matching results.',
  allowClear = false,
  clearLabel = 'All',
  disabled = false,
  className,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 120);
    const terms = q.split(/\s+/).filter(Boolean);
    return options
      .filter((opt) => {
        const haystack = `${opt.label} ${opt.subtitle || ''} ${opt.keywords || ''}`.toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .slice(0, 120);
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-left text-sm text-neutral-950 shadow-[inset_0_1px_2px_rgba(0,0,0,0.02)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:border-neutral-900 disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:opacity-60 cursor-pointer',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-neutral-500')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {allowClear && value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear selection"
              onClick={(e) => {
                e.stopPropagation();
                onValueChange('');
                setOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onValueChange('');
                  setOpen(false);
                }
              }}
              className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-neutral-400" />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 rounded-xl border border-neutral-200 bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-neutral-100 px-3 py-2 bg-neutral-50/70">
            <Search className="h-3.5 w-3.5 text-neutral-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-neutral-400 hover:text-neutral-700"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div role="listbox" className="max-h-60 overflow-y-auto p-1">
            {allowClear && (
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                onClick={() => {
                  onValueChange('');
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                  value === ''
                    ? 'bg-neutral-900 text-white'
                    : 'text-neutral-700 hover:bg-neutral-100',
                )}
              >
                <span>{clearLabel}</span>
                {value === '' && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-neutral-500">{emptyMessage}</p>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-neutral-900 text-white'
                        : 'text-neutral-900 hover:bg-neutral-100',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium leading-snug truncate">{opt.label}</p>
                      {opt.subtitle && (
                        <p
                          className={cn(
                            'text-[11px] truncate mt-0.5',
                            isSelected ? 'text-neutral-300' : 'text-neutral-500',
                          )}
                        >
                          {opt.subtitle}
                        </p>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                  </button>
                );
              })
            )}

            {options.length > 120 && !query.trim() && (
              <p className="px-2.5 py-1.5 text-[11px] text-neutral-400 border-t border-neutral-100">
                Showing first 120 of {options.length}. Type name, city, or district to narrow down.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
