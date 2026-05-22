import {
  stockMatchSourceLabel,
  type PreparationStockMatchSource,
} from "@/lib/pharmacy/pharmacyQueueDisplay";

export function PharmacyStockMatchLabel({
  source,
}: {
  source: PreparationStockMatchSource;
}) {
  return (
    <span
      className="text-xs text-muted-foreground"
      data-testid={`pharmacy-stock-source-${source}`}
    >
      Stock: {stockMatchSourceLabel(source)}
    </span>
  );
}
