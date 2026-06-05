export type MarketplacePaymentMethodStatus =
  | "active"
  | "removed"
  | "expired"
  | "failed";

/** Public API — safe fields only (no Stripe ids). */
export type MarketplacePaymentMethodDto = {
  id: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  isDefault: boolean;
  status: MarketplacePaymentMethodStatus;
  createdAt: string;
};

export type MarketplacePaymentMethodRow = {
  id: string;
  customer_profile_id: string;
  buyer_user_id: string;
  payment_provider: string;
  stripe_customer_id: string;
  stripe_payment_method_id: string;
  brand: string | null;
  last4: string | null;
  exp_month: number | null;
  exp_year: number | null;
  is_default: boolean;
  status: MarketplacePaymentMethodStatus;
  created_at: string;
  updated_at: string;
  removed_at: string | null;
  metadata: Record<string, unknown>;
};
