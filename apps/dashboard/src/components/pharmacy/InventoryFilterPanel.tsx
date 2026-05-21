import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { InventoryBrowseFilters } from "@/lib/pharmacy/inventoryBrowseLogic";
import type { PharmacyStockAvailabilityStatus } from "@/services/pharmacyInventoryApi";

const STATUS_OPTIONS: {
  value: PharmacyStockAvailabilityStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  { value: "in_stock", label: "In stock" },
  { value: "low_stock", label: "Low stock" },
  { value: "out_of_stock", label: "Out of stock" },
  { value: "under_order", label: "Under order" },
  { value: "not_stocked_anymore", label: "Discontinued" },
  { value: "generic_available", label: "Generic available" },
  { value: "requires_special_order", label: "Special order" },
  { value: "controlled_stock_requires_validation", label: "Controlled" },
  { value: "unknown", label: "Unknown" },
];

export type InventoryFilterPanelProps = {
  filters: InventoryBrowseFilters;
  onChange: (next: InventoryBrowseFilters) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
};

export function InventoryFilterPanel({
  filters,
  onChange,
  onClear,
  hasActiveFilters,
}: InventoryFilterPanelProps) {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label>Stock status</Label>
        <Select
          value={filters.status ?? "all"}
          onValueChange={(value) =>
            onChange({
              ...filters,
              status: value as PharmacyStockAvailabilityStatus | "all",
            })
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        <Label>Quick filters</Label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={filters.lowStock ?? false}
            onCheckedChange={(checked) =>
              onChange({ ...filters, lowStock: checked === true })
            }
          />
          Low stock
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={filters.underOrder ?? false}
            onCheckedChange={(checked) =>
              onChange({ ...filters, underOrder: checked === true })
            }
          />
          Under order
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={filters.discontinued ?? false}
            onCheckedChange={(checked) =>
              onChange({ ...filters, discontinued: checked === true })
            }
          />
          Discontinued
        </label>
      </div>

      {hasActiveFilters ? (
        <Button type="button" variant="outline" className="w-full" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
