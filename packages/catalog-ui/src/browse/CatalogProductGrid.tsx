import type { ReactNode } from "react";
import type { CatalogViewMode } from "./CatalogViewToggle";
import { cn } from "../utils/cn";

export type CatalogProductGridProps = {
  viewMode: CatalogViewMode;
  children: ReactNode;
  className?: string;
};

export function CatalogProductGrid({ viewMode, children, className }: CatalogProductGridProps) {
  return (
    <div
      className={cn(
        "grid gap-6",
        viewMode === "grid" ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" : "grid-cols-1",
        className,
      )}
    >
      {children}
    </div>
  );
}
