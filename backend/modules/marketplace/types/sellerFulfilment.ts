export const SELLER_FULFILMENT_STATUSES = [
  "pending",
  "accepted",
  "preparing",
  "ready_for_pickup",
  "cancelled",
] as const;

export type SellerFulfilmentStatus = typeof SELLER_FULFILMENT_STATUSES[number];

export const SELLER_FULFILMENT_TRANSITIONS: Record<
  SellerFulfilmentStatus,
  readonly SellerFulfilmentStatus[]
> = {
  pending: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup"],
  ready_for_pickup: [],
  cancelled: [],
};

export type MarketplaceSellerActor = {
  userId: string;
  tenantId: string;
  membershipId: string;
  tenantType: "pharmacy" | "supplier";
  role: string;
};

export type SellerFulfilmentItemResponse = {
  id: string;
  orderItemId: string;
  quantity: number;
  status: SellerFulfilmentStatus;
  displayName: string;
  listingId: string;
  unitPriceAmount: number;
  lineTotalAmount: number;
  currency: string;
};

export type SellerFulfilmentResponse = {
  id: string;
  orderId: string;
  status: SellerFulfilmentStatus;
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
  preparedAt: string | null;
  readyAt: string | null;
  cancelledAt: string | null;
  orderPaidAt: string | null;
  orderReference: string;
  items: SellerFulfilmentItemResponse[];
  itemCount: number;
};

export type BuyerFulfilmentStatusResponse = {
  status: SellerFulfilmentStatus;
  buyerStatusLabel: string;
  itemCount: number;
};

/** Buyer-safe labels — no seller tenant or internal notes. */
export function buyerStatusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Awaiting seller confirmation";
    case "accepted":
      return "Accepted";
    case "preparing":
      return "Preparing";
    case "ready_for_pickup":
      return "Ready for pickup";
    case "cancelled":
      return "Cancelled";
    default:
      return "Processing";
  }
}
