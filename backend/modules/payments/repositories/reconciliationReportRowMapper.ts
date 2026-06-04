/**
 * Maps DB rows and encodes unresolved-difference SQL for the reconciliation view.
 */

import type {
  ReconciliationDifferenceCode,
  ReconciliationReportRow,
} from "../types/reconciliationReport.ts";

const SETTLEMENT_COMPLETE_LEDGER_STATUSES = [
  "payment_paid",
  "claim_accepted",
  "claim_partially_accepted",
  "payment_refunded",
];

const POST_FULFILLMENT_ORDER_STATUSES = [
  "paid",
  "preparing",
  "packaged",
  "ready_for_pickup",
  "out_for_delivery",
  "delivered",
  "partially_delivered",
];

/** SQL fragment — true when row needs finance/ops attention. */
export const rowDifferenceSql = `
  (
    ledger_status IN (
      'manual_review_required',
      'chargeback_open',
      'claim_rejected',
      'claim_partially_accepted',
      'claim_cancelled'
    )
    OR (
      payment_provider_status = 'succeeded'
      AND ledger_status NOT IN (
        'payment_paid',
        'claim_pending',
        'claim_accepted',
        'claim_partially_accepted',
        'manual_review_required',
        'chargeback_open'
      )
    )
    OR (
      ledger_status IN (${SETTLEMENT_COMPLETE_LEDGER_STATUSES.map((s) => `'${s}'`).join(", ")})
      AND ABS(stripe_patient_amount + cns_claimed_amount - total_amount) > 0.01
    )
    OR (
      payment_provider_status IN ('refunded', 'partially_refunded')
      AND ledger_status NOT IN ('payment_refunded', 'manual_review_required')
    )
    OR (
      payment_provider_status IN ('refunded', 'partially_refunded')
      AND order_status IN (${POST_FULFILLMENT_ORDER_STATUSES.map((s) => `'${s}'`).join(", ")})
      AND ledger_status <> 'manual_review_required'
    )
  )
`;

function toNumber(value: unknown): number {
  if (value == null) return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toIso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function computeDifferenceCodes(
  row: Omit<ReconciliationReportRow, "differenceCodes" | "isUnresolved">,
): ReconciliationDifferenceCode[] {
  const codes: ReconciliationDifferenceCode[] = [];

  if (
    SETTLEMENT_COMPLETE_LEDGER_STATUSES.includes(row.ledgerStatus) &&
    Math.abs(row.stripePatientAmount + row.cnsClaimedAmount - row.totalAmount) >
      0.01
  ) {
    codes.push("double_billing_split_mismatch");
  }

  if (
    row.paymentProviderStatus === "succeeded" &&
    ![
      "payment_paid",
      "claim_pending",
      "claim_accepted",
      "claim_partially_accepted",
      "manual_review_required",
      "chargeback_open",
    ].includes(row.ledgerStatus)
  ) {
    codes.push("payment_succeeded_ledger_not_paid");
  }

  if (row.ledgerStatus === "manual_review_required") {
    codes.push("manual_review_required");
  }
  if (row.ledgerStatus === "chargeback_open") {
    codes.push("chargeback_open");
  }
  if (row.ledgerStatus === "claim_rejected") {
    codes.push("claim_rejected");
  }
  if (row.ledgerStatus === "claim_partially_accepted") {
    codes.push("claim_partially_accepted");
  }
  if (row.ledgerStatus === "claim_cancelled") {
    codes.push("claim_cancelled");
  }

  if (
    ["refunded", "partially_refunded"].includes(row.paymentProviderStatus ?? "") &&
    POST_FULFILLMENT_ORDER_STATUSES.includes(row.orderStatus) &&
    row.ledgerStatus !== "manual_review_required"
  ) {
    codes.push("refund_after_fulfillment");
  }

  if (
    ["refunded", "partially_refunded"].includes(row.paymentProviderStatus ?? "") &&
    !["payment_refunded", "manual_review_required"].includes(row.ledgerStatus)
  ) {
    codes.push("payment_refunded_ledger_mismatch");
  }

  return [...new Set(codes)];
}

export function mapRowToReconciliationReport(
  row: Record<string, unknown>,
): ReconciliationReportRow {
  const paymentProviderStatus = row.payment_provider_status == null
    ? null
    : String(row.payment_provider_status);

  const base = {
    orderId: String(row.order_id),
    prescriptionId: String(row.prescription_id),
    pharmacyTenantId: String(row.pharmacy_tenant_id),
    patientId: row.patient_id == null ? null : String(row.patient_id),
    totalAmount: toNumber(row.total_amount),
    stripePatientAmount: toNumber(row.stripe_patient_amount),
    cnsClaimedAmount: toNumber(row.cns_claimed_amount),
    coveredAmount: toNumber(row.covered_amount),
    patientDueAmount: toNumber(row.patient_due_amount),
    ledgerStatus: String(row.ledger_status),
    paymentProviderStatus,
    stripeCheckoutSessionId: row.stripe_checkout_session_id == null
      ? null
      : String(row.stripe_checkout_session_id),
    stripePaymentIntentId: row.stripe_payment_intent_id == null
      ? null
      : String(row.stripe_payment_intent_id),
    claimReference: row.claim_reference == null
      ? null
      : String(row.claim_reference),
    refundedAmount: row.refunded_amount == null
      ? null
      : toNumber(row.refunded_amount),
    refundedAt: toIso(row.refunded_at),
    paymentProvider: row.payment_provider == null
      ? null
      : String(row.payment_provider),
    providerRecordId: row.provider_record_id == null
      ? null
      : String(row.provider_record_id),
    orderStatus: String(row.order_status),
    ledgerCreatedAt: toIso(row.ledger_created_at) ?? "",
    ledgerUpdatedAt: toIso(row.ledger_updated_at) ?? "",
    paymentSucceededAt: toIso(row.payment_succeeded_at),
    paymentUpdatedAt: toIso(row.payment_updated_at),
    chargebackOpen: String(row.ledger_status) === "chargeback_open",
    refundStatus: paymentProviderStatus &&
        ["refunded", "partially_refunded"].includes(paymentProviderStatus)
      ? paymentProviderStatus
      : null,
  };

  const differenceCodes = computeDifferenceCodes(base);
  return {
    ...base,
    differenceCodes,
    isUnresolved: Boolean(row.is_unresolved) || differenceCodes.length > 0,
  };
}
