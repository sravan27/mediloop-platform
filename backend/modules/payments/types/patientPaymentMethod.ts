/** Public API shape — safe fields only (payment data boundary). */
export type PatientPaymentMethodDto = {
  id: string;
  stripePaymentMethodId: string;
  brand: string | null;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  billingName: string | null;
  nickname: string | null;
  cardTheme: "dark" | "light";
  isDefault: boolean;
  createdAt: string;
};

export type PatientPaymentMethodRow = {
  id: string;
  user_id: string;
  stripe_payment_method_id: string;
  card_brand: string | null;
  card_last4: string | null;
  card_exp_month: number | null;
  card_exp_year: number | null;
  billing_name: string | null;
  nickname: string | null;
  card_theme: "dark" | "light";
  is_default: boolean;
  created_at: string;
  updated_at: string;
};
