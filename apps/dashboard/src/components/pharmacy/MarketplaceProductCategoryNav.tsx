import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  MARKETPLACE_PRODUCT_CATEGORY_TREE,
  MARKETPLACE_PUBLICATION_FILTERS,
  type MarketplaceCatalogSegment,
  type MarketplaceListingSubcategory,
} from "@/lib/pharmacy/marketplaceProductCategoryTree";
import type { MarketplaceBrowseFilters } from "@/lib/pharmacy/marketplaceProductBrowseLogic";
import type { PharmacyMarketplaceFacets } from "@/services/pharmacyMarketplaceProductsApi";

type Props = {
  filters: MarketplaceBrowseFilters;
  onChange: (next: MarketplaceBrowseFilters) => void;
  facets: PharmacyMarketplaceFacets | undefined;
  facetsLoading?: boolean;
};

function fmt(n: number | undefined, loading?: boolean) {
  if (loading) return "…";
  return (n ?? 0).toLocaleString();
}

export function MarketplaceProductCategoryNav({
  filters,
  onChange,
  facets,
  facetsLoading,
}: Props) {
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const toggle = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectSegment = (segment: MarketplaceCatalogSegment) => {
    onChange({
      ...filters,
      catalogSegment: segment,
      listingSubcategory: undefined,
    });
  };

  const selectSub = (segment: MarketplaceCatalogSegment | undefined, sub: MarketplaceListingSubcategory) => {
    const active = filters.listingSubcategory === sub;
    if (sub === "published" || sub === "unpublished") {
      onChange({
        ...filters,
        listingSubcategory: active ? undefined : sub,
        visible: sub === "published" ? "visible" : sub === "unpublished" ? "hidden" : filters.visible,
      });
      return;
    }
    onChange({
      ...filters,
      catalogSegment: segment,
      listingSubcategory: active ? undefined : sub,
      visible: "all",
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg text-gray-900">Categories</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {fmt(facets?.total, facetsLoading)} eligible products
        </p>
      </div>

      <div className="space-y-2">
        {MARKETPLACE_PRODUCT_CATEGORY_TREE.map((cat) => {
          const key = cat.segment;
          const isExp = expanded.has(key);
          const segSelected =
            filters.catalogSegment === cat.segment && !filters.listingSubcategory;
          const count = cat.segment === "pharmacy" ? facets?.pharmacy : facets?.parapharmacy;

          return (
            <div key={key} className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  const was = expanded.has(key);
                  toggle(key);
                  if (!was) selectSegment(cat.segment);
                  else if (segSelected) {
                    onChange({ ...filters, catalogSegment: undefined, listingSubcategory: undefined });
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-xl p-3 transition-all ${
                  segSelected
                    ? "border-2 border-violet-500 bg-gradient-to-r from-violet-50 to-fuchsia-50"
                    : "border border-gray-200 bg-white hover:border-violet-300 hover:bg-violet-50"
                }`}
              >
                <span className="text-2xl">{cat.icon}</span>
                <span className="flex-1 text-left text-sm">{cat.label}</span>
                <Badge variant="secondary" className="bg-gray-200 text-xs">
                  {fmt(count, facetsLoading)}
                </Badge>
                {isExp ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>

              {isExp ? (
                <div className="ml-4 space-y-1">
                  {cat.subcategories.map((sub) => {
                    const subCount = facets?.segments?.[cat.segment]?.subcategories?.[sub.key];
                    const selected = filters.listingSubcategory === sub.key;
                    return (
                      <button
                        key={sub.key}
                        type="button"
                        onClick={() => selectSub(cat.segment, sub.key)}
                        className={`flex w-full items-center justify-between rounded-lg p-2 text-sm ${
                          selected
                            ? "border border-violet-500 bg-violet-100 text-violet-800"
                            : "text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        <span>{sub.label}</span>
                        <Badge variant="secondary" className="bg-gray-200 text-xs">
                          {fmt(subCount, facetsLoading)}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="space-y-2 border-t border-gray-200 pt-4">
        <p className="text-sm font-medium text-gray-900">Publication</p>
        {MARKETPLACE_PUBLICATION_FILTERS.map((sub) => {
          const count = sub.key === "published" ? facets?.published : facets?.unpublished;
          const selected = filters.listingSubcategory === sub.key;
          return (
            <button
              key={sub.key}
              type="button"
              onClick={() => selectSub(undefined, sub.key)}
              className={`flex w-full items-center justify-between rounded-lg p-2 text-sm ${
                selected
                  ? "border border-violet-500 bg-violet-100 text-violet-800"
                  : "text-gray-700 hover:bg-gray-100"
              }`}
            >
              <span>{sub.label}</span>
              <Badge variant="secondary" className="bg-gray-200 text-xs">
                {fmt(count, facetsLoading)}
              </Badge>
            </button>
          );
        })}
      </div>
    </div>
  );
}
