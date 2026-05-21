import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { MedicationCatalogBrowseFilters } from "@/lib/pharmacy/medicationCatalogBrowseLogic";
import type { MedicationCatalogFacets } from "@/services/pharmacyMedicationCatalogApi";
import { MedicationCatalogCategoryNav } from "./MedicationCatalogCategoryNav";

const SOURCE_OPTIONS = ["BDPM", "EMA", "CNS_LU", "VIDAL", "INTERNAL"] as const;

export type MedicationCatalogFilterPanelProps = {
  filters: MedicationCatalogBrowseFilters;
  onChange: (next: MedicationCatalogBrowseFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  facets?: MedicationCatalogFacets;
  facetsLoading?: boolean;
};

export function MedicationCatalogFilterPanel({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
  facets,
  facetsLoading,
}: MedicationCatalogFilterPanelProps) {
  return (
    <div className="space-y-6">
      <MedicationCatalogCategoryNav
        filters={filters}
        onChange={onChange}
        facets={facets}
        facetsLoading={facetsLoading}
      />

      <div className="space-y-5 border-t border-gray-200 pt-5">
        <div className="space-y-2">
          <Label htmlFor="filter-source">Source system</Label>
          <Select
            value={filters.sourceSystem ?? "all"}
            onValueChange={(value) =>
              onChange({
                ...filters,
                sourceSystem: value === "all" ? undefined : value,
              })
            }
          >
            <SelectTrigger id="filter-source">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {SOURCE_OPTIONS.map((source) => (
                <SelectItem key={source} value={source}>
                  {source}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="filter-country">Country</Label>
          <Input
            id="filter-country"
            value={filters.country ?? ""}
            placeholder="e.g. FR, LU"
            onChange={(event) =>
              onChange({ ...filters, country: event.target.value || undefined })
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="filter-dosage-form">Dosage form</Label>
          <Input
            id="filter-dosage-form"
            value={filters.dosageForm ?? ""}
            placeholder="e.g. comprimé"
            onChange={(event) =>
              onChange({ ...filters, dosageForm: event.target.value || undefined })
            }
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="filter-atc">ATC code</Label>
          <Input
            id="filter-atc"
            value={filters.atcCode ?? ""}
            placeholder="e.g. N02BE"
            onChange={(event) =>
              onChange({ ...filters, atcCode: event.target.value || undefined })
            }
          />
        </div>
      </div>

      {hasActiveFilters ? (
        <Button type="button" variant="outline" className="w-full" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
