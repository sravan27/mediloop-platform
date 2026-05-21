import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import type { MarketplaceBrowseFilters } from "@/lib/pharmacy/marketplaceProductBrowseLogic";
import type {
  MarketplaceRegulationType,
  PharmacyMarketplaceFacets,
} from "@/services/pharmacyMarketplaceProductsApi";
import { MarketplaceProductCategoryNav } from "./MarketplaceProductCategoryNav";

const REGULATION_OPTIONS: Array<{ value: MarketplaceRegulationType; label: string }> = [
  { value: "otc", label: "OTC" },
  { value: "parapharmacy", label: "Parapharmacy" },
  { value: "wellness", label: "Wellness" },
  { value: "medical_device", label: "Medical device" },
  { value: "cosmetic", label: "Cosmetic" },
  { value: "supplement", label: "Supplement" },
  { value: "other", label: "Other" },
];

type MarketplaceProductFilterPanelProps = {
  filters: MarketplaceBrowseFilters;
  onChange: (filters: MarketplaceBrowseFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
  facets?: PharmacyMarketplaceFacets;
  facetsLoading?: boolean;
};

export function MarketplaceProductFilterPanel({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
  facets,
  facetsLoading,
}: MarketplaceProductFilterPanelProps) {
  return (
    <div className="space-y-6">
      <MarketplaceProductCategoryNav
        filters={filters}
        onChange={onChange}
        facets={facets}
        facetsLoading={facetsLoading}
      />

      <div className="space-y-4 border-t border-gray-200 pt-5">
        <div className="space-y-2">
          <Label>Regulation type</Label>
          <Select
            value={filters.regulatoryType || "all"}
            onValueChange={(value) =>
              onChange({
                ...filters,
                regulatoryType: value === "all" ? "" : (value as MarketplaceRegulationType),
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {REGULATION_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-gray-200 p-3">
          <Label htmlFor="filter-low-stock" className="cursor-pointer font-normal">
            Low stock only
          </Label>
          <Switch
            id="filter-low-stock"
            checked={Boolean(filters.lowStock)}
            onCheckedChange={(checked) =>
              onChange({ ...filters, lowStock: checked || undefined })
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
