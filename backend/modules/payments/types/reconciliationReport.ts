export type ReconciliationDifferenceCode =
  | "double_billing_split_mismatch"
  | "payment_succeeded_ledger_not_paid"
  | "manual_review_required"
  | "chargeback_open"
  | "claim_rejected"
  | "claim_partially_accepted"
  | "claim_cancelled"
  | "refund_after_fulfillment"
  | "payment_refunded_ledger_mismatch";

export type ReconciliationReportRow = {
  orderId: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  patientId: string | null;
  totalAmount: number;
  stripePatientAmount: number;
  cnsClaimedAmount: number;
  coveredAmount: number;
  patientDueAmount: number;
  ledgerStatus: string;
  paymentProviderStatus: string | null;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  claimReference: string | null;
  refundedAmount: number | null;
  refundedAt: string | null;
  paymentProvider: string | null;
  providerRecordId: string | null;
  orderStatus: string;
  ledgerCreatedAt: string;
  ledgerUpdatedAt: string;
  paymentSucceededAt: string | null;
  paymentUpdatedAt: string | null;
  isUnresolved: boolean;
  differenceCodes: ReconciliationDifferenceCode[];
  chargebackOpen: boolean;
  refundStatus: string | null;
};

export type ReconciliationReportFilters = {
  from?: string | null;
  to?: string | null;
  pharmacyTenantId?: string | null;
  ledgerStatus?: string | null;
  manualReviewOnly?: boolean;
  unresolvedOnly?: boolean;
  limit?: number;
  offset?: number;
};

export type ReconciliationReportResult = {
  rows: ReconciliationReportRow[];
  count: number;
  limit: number;
  offset: number;
  filters: Record<string, unknown>;
  summary: {
    totalStripePatientAmount: number;
    totalCnsClaimedAmount: number;
    totalOrderAmount: number;
    unresolvedCount: number;
    manualReviewCount: number;
  };
};

export type ReconciliationDailySnapshot = {
  snapshotDate: string;
  totalRows: number;
  unresolvedRows: number;
  manualReviewRows: number;
  totals: Record<string, unknown>;
  createdAt: string;
};
