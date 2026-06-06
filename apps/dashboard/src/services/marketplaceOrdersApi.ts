import { buildAuthHeaders, MEDILOOP_API_BASE } from "@/lib/activeContext";

export type MarketplaceOrderListItem = {
  id: string;
  status: string;
  currency: string;
  subtotalAmount: number;
  totalAmount: number;
  paymentStatus: string;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
};

export async function listPatientMarketplaceOrders(): Promise<
  MarketplaceOrderListItem[]
> {
  const res = await fetch(`${MEDILOOP_API_BASE}/api/marketplace/orders`, {
    headers: buildAuthHeaders(),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    orders?: MarketplaceOrderListItem[];
  };
  if (!res.ok) {
    if (res.status === 401 || res.status === 404) return [];
    throw new Error(data.error || res.statusText);
  }
  return data.orders ?? [];
}
