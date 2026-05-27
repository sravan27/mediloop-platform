import { MEDILOOP_API_BASE } from "@/lib/activeContext";

export type BoostProductLabel = "sponsored" | "featured" | "promoted";

export type BoostProductDto = {
  id: string;
  key: string;
  name: string;
  description: string;
  ownerType: "pharmacy" | "supplier" | "platform";
  targetEntityType: string;
  campaignType: string;
  visibilityTemplateKey: string;
  label: BoostProductLabel;
  priceCents: number;
  currency: string;
  billingPeriod: "day" | "week" | "month" | "campaign";
  durationDays: number | null;
  boostWeight: number;
  metadata: Record<string, unknown>;
};

export async function listBoostProducts(filters?: {
  ownerType?: string;
  targetEntityType?: string;
}): Promise<BoostProductDto[]> {
  const params = new URLSearchParams();
  if (filters?.ownerType) params.set("ownerType", filters.ownerType);
  if (filters?.targetEntityType) params.set("targetEntityType", filters.targetEntityType);
  const qs = params.toString();
  const res = await fetch(
    `${MEDILOOP_API_BASE}/api/boost-products${qs ? `?${qs}` : ""}`,
  );
  if (!res.ok) {
    throw new Error(`Failed to load boost products (${res.status})`);
  }
  const body = (await res.json()) as { items?: BoostProductDto[] };
  return body.items ?? [];
}

export function formatBoostPrice(priceCents: number, currency: string): string {
  const amount = priceCents / 100;
  if (currency === "EUR") {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: "EUR",
    }).format(amount);
  }
  return `${amount.toFixed(2)} ${currency}`;
}

export function formatBillingPeriod(
  billingPeriod: BoostProductDto["billingPeriod"],
  durationDays: number | null,
): string {
  switch (billingPeriod) {
    case "week":
      return durationDays === 7 ? "per week" : `every ${durationDays ?? 7} days`;
    case "month":
      return "per month";
    case "campaign":
      return durationDays ? `${durationDays}-day campaign` : "per campaign";
    case "day":
      return "per day";
    default:
      return billingPeriod;
  }
}

export function labelBadgeVariant(
  label: BoostProductLabel,
): "default" | "secondary" | "outline" {
  if (label === "sponsored") return "secondary";
  if (label === "featured") return "default";
  return "outline";
}
