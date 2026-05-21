import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export type CatalogDetailLayoutProps = {
  breadcrumb?: ReactNode;
  gallery: ReactNode;
  summary: ReactNode;
  below?: ReactNode;
  className?: string;
};

export function CatalogDetailLayout({
  breadcrumb,
  gallery,
  summary,
  below,
  className,
}: CatalogDetailLayoutProps) {
  return (
    <div className={cn("min-h-screen bg-gradient-to-br from-teal-50 via-white to-cyan-50", className)}>
      {breadcrumb ? (
        <div className="border-b border-gray-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">{breadcrumb}</div>
        </div>
      ) : null}
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>{gallery}</div>
          <div>{summary}</div>
        </div>
        {below ? <div className="mt-16">{below}</div> : null}
      </div>
    </div>
  );
}
