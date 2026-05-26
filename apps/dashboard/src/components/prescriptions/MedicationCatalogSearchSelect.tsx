/**
 * Medication databank autocomplete for prescriber draft item entry.
 */

import * as React from "react";
import { Loader2, Search, X } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { searchPrescriberMedicationCatalog } from "@/services/prescriberMedicationCatalogApi";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";

export interface MedicationCatalogSearchSelectProps {
  countryCode?: string | null;
  selectedItem: PharmacyMedicationCatalogItem | null;
  onSelectedItemChange: (item: PharmacyMedicationCatalogItem | null) => void;
  /** Latest search hits — used to build strength/unit/route variant dropdowns. */
  onSearchResultsChange?: (items: PharmacyMedicationCatalogItem[]) => void;
  disabled?: boolean;
  errorMessage?: string;
}

function formatOptionSubtitle(item: PharmacyMedicationCatalogItem): string {
  const parts = [
    `${item.codeSystem}:${item.code}`,
    item.activeSubstance,
    item.strength,
    item.dosageForm,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function MedicationCatalogSearchSelect({
  countryCode,
  selectedItem,
  onSelectedItemChange,
  onSearchResultsChange,
  disabled,
  errorMessage,
}: MedicationCatalogSearchSelectProps) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<PharmacyMedicationCatalogItem[]>(
    [],
  );
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [highlightIndex, setHighlightIndex] = React.useState(-1);

  const runSearch = useDebouncedCallback(async (term: string) => {
    setLoading(true);
    setSearchError(null);
    try {
      const { items } = await searchPrescriberMedicationCatalog({
        search: term,
        country: countryCode ?? undefined,
        limit: 25,
      });
      setResults(items);
      onSearchResultsChange?.(items);
      setHighlightIndex(items.length > 0 ? 0 : -1);
    } catch {
      setResults([]);
      setHighlightIndex(-1);
      setSearchError("Could not search the medication databank. Try again.");
    } finally {
      setLoading(false);
    }
  }, 300);

  React.useEffect(() => {
    if (!open || selectedItem) return;
    const q = query.trim();
    if (q.length >= 2) {
      runSearch(q);
    } else {
      setResults([]);
      setHighlightIndex(-1);
    }
    return () => runSearch.cancel();
  }, [query, open, selectedItem, countryCode, runSearch]);

  function selectItem(item: PharmacyMedicationCatalogItem) {
    onSelectedItemChange(item);
    setQuery("");
    setOpen(false);
    setHighlightIndex(-1);
  }

  function clearSelection() {
    onSelectedItemChange(null);
    setQuery("");
    setOpen(false);
    setResults([]);
    onSearchResultsChange?.([]);
    setHighlightIndex(-1);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (results.length === 0) return;
      setHighlightIndex((i) => (i + 1) % results.length);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length === 0) return;
      setHighlightIndex((i) => (i <= 0 ? results.length - 1 : i - 1));
      return;
    }
    if (e.key === "Enter" && highlightIndex >= 0 && results[highlightIndex]) {
      e.preventDefault();
      selectItem(results[highlightIndex]);
    }
  }

  return (
    <div className="space-y-1.5" data-testid="medication-catalog-search">
      <Label htmlFor="medication-catalog-query">
        Medication (national databank)
      </Label>
      <p className="text-xs text-muted-foreground">
        Search the national reference catalog (read-only). Prescriptions must use a
        catalog entry, not free-typed names.
        {countryCode?.toUpperCase() === "LU"
          ? " Luxembourg prescriptions also search France (BDPM) reference data until a native LU feed is loaded."
          : null}
      </p>

      {selectedItem ? (
        <div
          className="flex items-start justify-between gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2"
          data-testid="medication-catalog-selected"
        >
          <div className="min-w-0">
            <p className="font-medium text-sm">
              {selectedItem.normalizedDisplayName || selectedItem.brandName}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatOptionSubtitle(selectedItem)}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            disabled={disabled}
            onClick={clearSelection}
            aria-label="Clear medication selection"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            id="medication-catalog-query"
            value={query}
            disabled={disabled}
            placeholder="Type at least 2 characters (e.g. Doliprane)"
            className="pl-9"
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-autocomplete="list"
            aria-invalid={Boolean(errorMessage)}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 150)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
          />
          {loading ? (
            <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
          ) : null}
          {open && query.trim().length >= 2 ? (
            <ul
              role="listbox"
              className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-md border border-border bg-popover shadow-md"
            >
              {searchError ? (
                <li className="px-3 py-2 text-sm text-destructive">{searchError}</li>
              ) : results.length === 0 && !loading ? (
                <li className="px-3 py-2 text-sm text-muted-foreground">
                  No medications found.
                </li>
              ) : (
                results.map((item, index) => (
                  <li key={item.medicationCatalogId} role="presentation">
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === highlightIndex}
                      className={cn(
                        "flex w-full flex-col items-start px-3 py-2 text-left text-sm",
                        index === highlightIndex
                          ? "bg-muted"
                          : "hover:bg-muted/50",
                      )}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectItem(item)}
                    >
                      <span className="font-medium">
                        {item.normalizedDisplayName || item.brandName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatOptionSubtitle(item)}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          ) : null}
        </div>
      )}

      {errorMessage ? (
        <p className="text-sm text-destructive" data-error-field="medicationName">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
