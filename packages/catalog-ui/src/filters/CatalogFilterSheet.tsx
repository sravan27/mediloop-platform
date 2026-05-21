import type { ReactNode } from "react";
import { cn } from "../utils/cn";

export type CatalogFilterSheetProps = {
  /** Mobile filter trigger (e.g. a Button). Hidden on lg+ via consumer classes. */
  trigger: ReactNode;
  /** Sheet/panel content — consumer wraps Radix Sheet or equivalent. */
  panel: ReactNode;
  className?: string;
};

/**
 * Layout helper for mobile filter UX. The consumer owns open state and the sheet primitive.
 */
export function CatalogFilterSheet({ trigger, panel, className }: CatalogFilterSheetProps) {
  return (
    <div className={cn("lg:hidden", className)}>
      {trigger}
      {panel}
    </div>
  );
}
