import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  MEDICATION_CATALOG_CATEGORY_TREE,
  type MedicationCatalogSubcategory,
} from "@/lib/pharmacy/medicationCatalogCategoryTree";
import type { MedicationCatalogBrowseFilters } from "@/lib/pharmacy/medicationCatalogBrowseLogic";
import type {
  MedicationCatalogFacets,
  MedicationCatalogSegment,
} from "@/services/pharmacyMedicationCatalogApi";

export type MedicationCatalogCategoryNavProps = {
  filters: MedicationCatalogBrowseFilters;
  onChange: (next: MedicationCatalogBrowseFilters) => void;
  facets: MedicationCatalogFacets | undefined;
  facetsLoading?: boolean;
};

function formatCount(value: number | undefined, loading?: boolean): string {
  if (loading) return "…";
  if (value === undefined) return "0";
  return value.toLocaleString();
}

export function MedicationCatalogCategoryNav({
  filters,
  onChange,
  facets,
  facetsLoading,
}: MedicationCatalogCategoryNavProps) {
  const [expandedSegments, setExpandedSegments] = React.useState<
    Set<MedicationCatalogSegment>
  >(new Set());

  const toggleExpanded = (segment: MedicationCatalogSegment) => {
    setExpandedSegments((prev) => {
      const next = new Set(prev);
      if (next.has(segment)) next.delete(segment);
      else next.add(segment);
      return next;
    });
  };

  const selectSegment = (segment: MedicationCatalogSegment) => {
    onChange({
      ...filters,
      catalogSegment: segment,
      catalogSubcategory: undefined,
      prescriptionRequired: undefined,
      securedPrescriptionRequired: undefined,
      controlledSubstanceFlag: undefined,
    });
  };

  const selectSubcategory = (
    segment: MedicationCatalogSegment,
    subcategory: MedicationCatalogSubcategory,
  ) => {
    const isActive =
      filters.catalogSubcategory === subcategory &&
      (filters.catalogSegment === segment || !filters.catalogSegment);
    onChange({
      ...filters,
      catalogSegment: segment,
      catalogSubcategory: isActive ? undefined : subcategory,
    });
  };

  const segmentCount = (segment: MedicationCatalogSegment): number | undefined => {
    if (!facets) return undefined;
    return segment === "pharmacy" ? facets.pharmacy : facets.parapharmacy;
  };

  const subcategoryCount = (
    segment: MedicationCatalogSegment,
    key: MedicationCatalogSubcategory,
  ): number | undefined => {
    return facets?.segments?.[segment]?.subcategories?.[key];
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg text-gray-900">Categories</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatCount(facets?.total, facetsLoading)} products in catalog
        </p>
      </div>

      <div className="space-y-2">
        {MEDICATION_CATALOG_CATEGORY_TREE.map((category) => {
          const isExpanded = expandedSegments.has(category.segment);
          const isSegmentSelected =
            filters.catalogSegment === category.segment &&
            !filters.catalogSubcategory;
          const categoryCount = segmentCount(category.segment);

          return (
            <div key={category.segment} className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  const wasExpanded = expandedSegments.has(category.segment);
                  toggleExpanded(category.segment);
                  if (wasExpanded) {
                    if (
                      filters.catalogSegment === category.segment ||
                      filters.catalogSubcategory
                    ) {
                      onChange({
                        ...filters,
                        catalogSegment: undefined,
                        catalogSubcategory: undefined,
                      });
                    }
                  } else {
                    selectSegment(category.segment);
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-xl p-3 transition-all ${
                  isSegmentSelected
                    ? "border-2 border-teal-500 bg-gradient-to-r from-teal-50 to-cyan-50"
                    : "border border-gray-200 bg-white hover:border-teal-300 hover:bg-teal-50"
                }`}
              >
                <span className="text-2xl" aria-hidden>
                  {category.icon}
                </span>
                <span
                  className={`flex-1 text-left text-sm ${
                    isSegmentSelected ? "font-medium text-teal-700" : "text-gray-700"
                  }`}
                >
                  {category.label}
                </span>
                <Badge
                  variant="secondary"
                  className="bg-gray-200 text-xs text-gray-700"
                >
                  {formatCount(categoryCount, facetsLoading)}
                </Badge>
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-gray-500" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-500" />
                )}
              </button>

              {isExpanded ? (
                <div className="ml-4 mt-1 space-y-1">
                  {category.subcategories.map((subcat) => {
                    const isSubSelected =
                      filters.catalogSubcategory === subcat.key &&
                      filters.catalogSegment === category.segment;
                    const count = subcategoryCount(category.segment, subcat.key);

                    return (
                      <button
                        key={subcat.key}
                        type="button"
                        onClick={() =>
                          selectSubcategory(category.segment, subcat.key)
                        }
                        className={`flex w-full items-center justify-between rounded-lg p-2 text-sm transition-all ${
                          isSubSelected
                            ? "border border-teal-500 bg-teal-100 text-teal-700"
                            : "text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        <span className="text-left">{subcat.label}</span>
                        <Badge
                          variant="secondary"
                          className="bg-gray-200 text-xs text-gray-700"
                        >
                          {formatCount(count, facetsLoading)}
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
    </div>
  );
}
