import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { SupplierDiscoverFilters } from "@/services/supplierDiscoverApi";

type Props = {
  categories: string[];
  filters: SupplierDiscoverFilters;
  onChange: (next: SupplierDiscoverFilters) => void;
};

export function SupplierFinderFilters({ categories, filters, onChange }: Props) {
  return (
    <div className="space-y-4 rounded-lg border p-4 bg-card">
      <div className="space-y-2">
        <Label htmlFor="supplier-search">Search suppliers</Label>
        <Input
          id="supplier-search"
          placeholder="Company name, category, country…"
          value={filters.searchQuery ?? ""}
          onChange={(e) =>
            onChange({ ...filters, searchQuery: e.target.value || undefined })
          }
        />
      </div>
      <div className="space-y-2">
        <Label>Category</Label>
        <Select
          value={filters.category ?? "__all__"}
          onValueChange={(v) =>
            onChange({ ...filters, category: v === "__all__" ? undefined : v })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="All categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="supplier-country">Country code</Label>
        <Input
          id="supplier-country"
          placeholder="e.g. LU"
          value={filters.country ?? ""}
          onChange={(e) =>
            onChange({ ...filters, country: e.target.value || undefined })
          }
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="featured-only">Featured only</Label>
        <Switch
          id="featured-only"
          checked={Boolean(filters.featuredOnly)}
          onCheckedChange={(checked) =>
            onChange({ ...filters, featuredOnly: checked || undefined })
          }
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor="otc-only">OTC / parapharmacy</Label>
        <Switch
          id="otc-only"
          checked={Boolean(filters.otcOnly)}
          onCheckedChange={(checked) =>
            onChange({ ...filters, otcOnly: checked || undefined })
          }
        />
      </div>
    </div>
  );
}
