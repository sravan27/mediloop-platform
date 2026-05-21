import type { PharmacyStockInventorySummary } from "@/services/pharmacyInventoryApi";

type InventoryStatsBarProps = {
  summary: PharmacyStockInventorySummary | undefined;
};

const STAT_ITEMS: {
  key: keyof Pick<
    PharmacyStockInventorySummary,
    "totalStockItems" | "lowStockCount" | "expiringSoonCount" | "linkedToDatabankCount"
  >;
  label: string;
}[] = [
  { key: "totalStockItems", label: "Total stock items" },
  { key: "lowStockCount", label: "Low stock" },
  { key: "expiringSoonCount", label: "Expiring soon" },
  { key: "linkedToDatabankCount", label: "Linked to databank" },
];

export function InventoryStatsBar({ summary }: InventoryStatsBarProps) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {STAT_ITEMS.map(({ key, label }) => (
        <div
          key={key}
          className="rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm"
        >
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-gray-900">
            {summary?.[key] ?? 0}
          </p>
        </div>
      ))}
    </div>
  );
}
