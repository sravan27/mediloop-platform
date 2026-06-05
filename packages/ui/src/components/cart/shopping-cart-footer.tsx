import type { ReactNode } from "react";

export type ShoppingCartFooterProps = {
  totalLabel?: string;
  totalFormatted: string;
  note?: ReactNode;
  children: ReactNode;
};

export function ShoppingCartFooter({
  totalLabel = "Total",
  totalFormatted,
  note,
  children,
}: ShoppingCartFooterProps) {
  return (
    <div className="border-t pt-4">
      <div className="mb-4 flex justify-between">
        <span className="font-medium">{totalLabel}</span>
        <span className="font-bold">{totalFormatted}</span>
      </div>
      {note ? <div className="mb-4 text-xs text-muted-foreground">{note}</div> : null}
      <div className="space-y-2">{children}</div>
    </div>
  );
}
