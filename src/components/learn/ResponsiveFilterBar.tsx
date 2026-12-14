import React, { useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';

interface ResponsiveFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  activeFilterCount: number;
  onReset: () => void;
  children: React.ReactNode;
}

export function ResponsiveFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  activeFilterCount,
  onReset,
  children,
}: ResponsiveFilterBarProps) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)] space-y-3">
      {/* Top row: Search + Mobile Filters toggle + Desktop Reset */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setMobileFiltersOpen((prev) => !prev)}
          className="min-h-11 md:hidden"
        >
          {mobileFiltersOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <SlidersHorizontal className="h-4 w-4" />
          )}
          <span>
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </span>
        </Button>

        {(activeFilterCount > 0 || search.trim().length > 0) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="hidden md:inline-flex h-10 text-neutral-600"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {/* Filter fields: always visible on desktop, collapsible panel on mobile */}
      <div className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block space-y-3`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">{children}</div>

        {(activeFilterCount > 0 || search.trim().length > 0) && (
          <div className="flex md:hidden justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={onReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
