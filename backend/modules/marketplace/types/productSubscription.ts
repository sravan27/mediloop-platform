export type ProductSubscriptionFrequency = "weekly" | "monthly" | "quarterly";

export type ProductSubscriptionStatus =
  | "active"
  | "paused"
  | "cancelled"
  | "failed";

export type ProductSubscriptionPaymentMode =
  | "manual_checkout"
  | "automatic_billing_authorized";

export type ProductSubscriptionPaymentMethodSummary = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
} | null;

export type ProductSubscriptionBillingConsentPreview = {
  version: string;
  text: string;
};

export type ProductSubscriptionRunStatus =
  | "scheduled"
  | "cart_created"
  | "order_created"
  | "failed"
  | "skipped";

export type ProductSubscriptionRunWarningCode =
  | "LISTING_UNAVAILABLE"
  | "ITEM_NOT_SUBSCRIPTION_ELIGIBLE"
  | "QUANTITY_CAPPED"
  | "PRICE_CHANGED";

export type ProductSubscriptionRunWarning = {
  listingId: string;
  code: ProductSubscriptionRunWarningCode;
  message: string;
  requestedQuantity?: number;
  appliedQuantity?: number;
  previousUnitPriceAmount?: number | null;
  currentUnitPriceAmount?: number | null;
};

export type ProductSubscriptionItemResponse = {
  id: string;
  listingId: string;
  quantity: number;
  lastUnitPriceAmount: number | null;
  currency: string;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
};

export type ProductSubscriptionResponse = {
  id: string;
  status: ProductSubscriptionStatus;
  frequency: ProductSubscriptionFrequency;
  intervalCount: number;
  nextRunAt: string;
  deliveryMethod: string | null;
  paymentMode: ProductSubscriptionPaymentMode;
  offSessionBillingEnabled: boolean;
  defaultPaymentMethod: ProductSubscriptionPaymentMethodSummary;
  offSessionBillingConsentedAt: string | null;
  offSessionBillingConsentVersion: string | null;
  createdAt: string;
  updatedAt: string;
  pausedAt: string | null;
  cancelledAt: string | null;
  items: ProductSubscriptionItemResponse[];
};

export type ProductSubscriptionRunResponse = {
  id: string;
  subscriptionId: string;
  status: ProductSubscriptionRunStatus;
  scheduledFor: string;
  cartId: string | null;
  orderId: string | null;
  warnings: ProductSubscriptionRunWarning[];
  createdAt: string;
  completedAt: string | null;
  failedAt: string | null;
};

export type ProductSubscriptionRunResultResponse = {
  subscription: ProductSubscriptionResponse;
  run: ProductSubscriptionRunResponse;
  cart?: {
    id: string;
    itemCount: number;
  };
};
