-- PR 1 — Patient saved payment methods (Stripe references only; no PAN/CVV).

CREATE TABLE IF NOT EXISTS public.patient_stripe_customers (
  user_id                 UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_customer_id      TEXT NOT NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT patient_stripe_customers_stripe_customer_id_key UNIQUE (stripe_customer_id)
);

COMMENT ON TABLE public.patient_stripe_customers IS
  'Maps Mediloop patient users to Stripe Customer ids. Card data lives at Stripe only.';

CREATE TABLE IF NOT EXISTS public.patient_payment_methods (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stripe_payment_method_id  TEXT NOT NULL,
  card_brand                TEXT NULL,
  card_last4                TEXT NULL,
  card_exp_month            SMALLINT NULL,
  card_exp_year             SMALLINT NULL,
  billing_name              TEXT NULL,
  is_default                BOOLEAN NOT NULL DEFAULT false,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT patient_payment_methods_user_pm_key
    UNIQUE (user_id, stripe_payment_method_id)
);

CREATE INDEX IF NOT EXISTS idx_patient_payment_methods_user
  ON public.patient_payment_methods (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_payment_methods_one_default
  ON public.patient_payment_methods (user_id)
  WHERE is_default = true;

COMMENT ON TABLE public.patient_payment_methods IS
  'Display metadata for Stripe PaymentMethods (brand, last4, exp). Never store PAN or CVV.';
