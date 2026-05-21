import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export type CatalogBrowseLayoutProps = {
  sidebar?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
};

export function CatalogBrowseLayout({
  sidebar,
  children,
  className,
  contentClassName,
}: CatalogBrowseLayoutProps) {
  return (
    <section className={cn("max-w-7xl mx-auto px-6 lg:px-8 py-12", className)}>
      <div className="flex gap-8">
        {sidebar ? (
          <aside className="hidden lg:block w-72 flex-shrink-0">{sidebar}</aside>
        ) : null}
        <div className={cn("flex-1 space-y-6", contentClassName)}>{children}</div>
      </div>
    </section>
  );
}
