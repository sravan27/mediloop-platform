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
import type { MarketplaceRegulationType } from "@/services/pharmacyMarketplaceProductsApi";

const REGULATION_OPTIONS: Array<{ value: MarketplaceRegulationType; label: string }> = [
  { value: "otc", label: "OTC" },
  { value: "parapharmacy", label: "Parapharmacy" },
  { value: "wellness", label: "Wellness" },
  { value: "medical_device", label: "Medical device" },
  { value: "wearable", label: "Wearable" },
  { value: "cosmetic", label: "Cosmetic" },
  { value: "fitness", label: "Fitness" },
  { value: "supplement", label: "Supplement" },
  { value: "other", label: "Other" },
];

type MarketplaceProductFilterPanelProps = {
  filters: MarketplaceBrowseFilters;
  onChange: (filters: MarketplaceBrowseFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
};

export function MarketplaceProductFilterPanel({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
}: MarketplaceProductFilterPanelProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label>Visibility</Label>
        <Select
          value={filters.visible ?? "all"}
          onValueChange={(value) =>
            onChange({
              ...filters,
              visible: value as MarketplaceBrowseFilters["visible"],
            })}
        >
          <SelectTrigger>
            <SelectValue placeholder="All" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All products</SelectItem>
            <SelectItem value="visible">Publicly visible</SelectItem>
            <SelectItem value="hidden">Hidden</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Regulation type</Label>
        <Select
          value={filters.regulatoryType ?? "__all__"}
          onValueChange={(value) =>
            onChange({
              ...filters,
              regulatoryType:
                value === "__all__"
                  ? ""
                  : (value as MarketplaceRegulationType),
            })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Any type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Any type</SelectItem>
            {REGULATION_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="low-stock-filter">Low stock only</Label>
        <Switch
          id="low-stock-filter"
          checked={Boolean(filters.lowStock)}
          onCheckedChange={(checked) =>
            onChange({ ...filters, lowStock: checked })}
        />
      </div>

      {hasActiveFilters ? (
        <Button variant="outline" className="w-full" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
