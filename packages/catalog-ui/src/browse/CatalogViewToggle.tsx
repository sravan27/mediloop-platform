import { Grid, List } from "lucide-react";
import { cn } from "../utils/cn";

export type CatalogViewMode = "grid" | "list";

export type CatalogViewToggleProps = {
  value: CatalogViewMode;
  onChange: (mode: CatalogViewMode) => void;
  className?: string;
};

export function CatalogViewToggle({ value, onChange, className }: CatalogViewToggleProps) {
  return (
    <div className={cn("hidden w-24 rounded-lg bg-gray-100 p-1 sm:flex", className)}>
      <button
        type="button"
        aria-label="Grid view"
        aria-pressed={value === "grid"}
        onClick={() => onChange("grid")}
        className={cn("flex-1 rounded p-2", value === "grid" ? "bg-white shadow-sm" : "")}
      >
        <Grid className={cn("mx-auto h-4 w-4", value === "grid" ? "text-teal-600" : "text-gray-500")} />
      </button>
      <button
        type="button"
        aria-label="List view"
        aria-pressed={value === "list"}
        onClick={() => onChange("list")}
        className={cn("flex-1 rounded p-2", value === "list" ? "bg-white shadow-sm" : "")}
      >
        <List className={cn("mx-auto h-4 w-4", value === "list" ? "text-teal-600" : "text-gray-500")} />
      </button>
    </div>
  );
}
