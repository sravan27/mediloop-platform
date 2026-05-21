import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "../utils/cn";

export type CatalogFilterSidebarProps = {
  title?: string;
  children: ReactNode;
  className?: string;
  headerIcon?: ReactNode;
};

export function CatalogFilterSidebar({
  title = "Filters",
  children,
  className,
  headerIcon,
}: CatalogFilterSidebarProps) {
  return (
    <div className={cn("sticky top-24 space-y-6", className)}>
      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2">
          {headerIcon ?? <SlidersHorizontal className="h-5 w-5 text-teal-600" />}
          <h2 className="text-xl text-gray-900">{title}</h2>
        </div>
        {children}
      </div>
    </div>
  );
}
