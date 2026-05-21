import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
  const showPharmacyRegulatory = filters.catalogSegment !== "parapharmacy";

  return (
    <div className="space-y-6">
      <MedicationCatalogCategoryNav
        selectedSegment={filters.catalogSegment}
        onSelectSegment={(catalogSegment) => {
          const next: MedicationCatalogBrowseFilters = { ...filters, catalogSegment };
          if (catalogSegment === "parapharmacy") {
            next.prescriptionRequired = undefined;
            next.securedPrescriptionRequired = undefined;
            next.controlledSubstanceFlag = undefined;
          }
          onChange(next);
        }}
        facets={facets}
        facetsLoading={facetsLoading}
      />

      <div className="border-t border-gray-200 pt-5 space-y-5">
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

        {showPharmacyRegulatory ? (
          <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <p className="text-sm font-medium text-gray-900">Pharmacy regulatory</p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="filter-rx"
                checked={filters.prescriptionRequired === true}
                onCheckedChange={(checked) =>
                  onChange({
                    ...filters,
                    prescriptionRequired: checked === true ? true : undefined,
                  })
                }
              />
              <Label htmlFor="filter-rx" className="cursor-pointer font-normal">
                Prescription required only
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="filter-secured"
                checked={filters.securedPrescriptionRequired === true}
                onCheckedChange={(checked) =>
                  onChange({
                    ...filters,
                    securedPrescriptionRequired: checked === true ? true : undefined,
                  })
                }
              />
              <Label htmlFor="filter-secured" className="cursor-pointer font-normal">
                Secured prescription only
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="filter-controlled"
                checked={filters.controlledSubstanceFlag === true}
                onCheckedChange={(checked) =>
                  onChange({
                    ...filters,
                    controlledSubstanceFlag: checked === true ? true : undefined,
                  })
                }
              />
              <Label htmlFor="filter-controlled" className="cursor-pointer font-normal">
                Controlled substance only
              </Label>
            </div>
          </div>
        ) : null}
      </div>

      {hasActiveFilters ? (
        <Button type="button" variant="outline" className="w-full" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
