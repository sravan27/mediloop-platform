import { postgresService } from "../../../shared/services/postgresService.ts";
import type { QueryRunner } from "../../../shared/services/transaction.ts";
import type {
  PaymentReimbursementLedgerDto,
  PaymentReimbursementLedgerRow,
  PaymentReimbursementLedgerStatus,
} from "../types/paymentReimbursementLedger.ts";
import { rowToLedgerDto } from "../types/paymentReimbursementLedger.ts";

type Querier = Pick<QueryRunner, "query">;

function mapRow(row: Record<string, unknown>): PaymentReimbursementLedgerRow {
  return {
    id: String(row.id),
    order_id: String(row.order_id),
    prescription_id: String(row.prescription_id),
    stripe_payment_intent_id: row.stripe_payment_intent_id == null
      ? null
      : String(row.stripe_payment_intent_id),
    stripe_checkout_session_id: row.stripe_checkout_session_id == null
      ? null
      : String(row.stripe_checkout_session_id),
    claim_reference: row.claim_reference == null
      ? null
      : String(row.claim_reference),
    total_amount: String(row.total_amount),
    stripe_patient_amount: String(row.stripe_patient_amount),
    cns_claimed_amount: String(row.cns_claimed_amount),
    covered_amount: String(row.covered_amount),
    patient_due_amount: String(row.patient_due_amount),
    status: row.status as PaymentReimbursementLedgerStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class PaymentReimbursementLedgerRepository {
  async create(
    input: {
      orderId: string;
      prescriptionId: string;
      stripePaymentIntentId?: string | null;
      stripeCheckoutSessionId?: string | null;
      claimReference?: string | null;
      totalAmount: number;
      stripePatientAmount: number;
      cnsClaimedAmount: number;
      coveredAmount: number;
      patientDueAmount: number;
      status?: PaymentReimbursementLedgerStatus;
    },
    runner: Querier = postgresService,
  ): Promise<PaymentReimbursementLedgerDto> {
    const { rows } = await runner.query(
      `INSERT INTO public.payment_reimbursement_ledger (
         order_id,
         prescription_id,
         stripe_payment_intent_id,
         stripe_checkout_session_id,
         claim_reference,
         total_amount,
         stripe_patient_amount,
         cns_claimed_amount,
         covered_amount,
         patient_due_amount,
         status
       ) VALUES (
         $1::uuid, $2::uuid, $3, $4, $5,
         $6, $7, $8, $9, $10, $11
       )
       RETURNING
         id::text,
         order_id::text,
         prescription_id::text,
         stripe_payment_intent_id,
         stripe_checkout_session_id,
         claim_reference,
         total_amount,
         stripe_patient_amount,
         cns_claimed_amount,
         covered_amount,
         patient_due_amount,
         status,
         created_at,
         updated_at`,
      [
        input.orderId,
        input.prescriptionId,
        input.stripePaymentIntentId ?? null,
        input.stripeCheckoutSessionId ?? null,
        input.claimReference ?? null,
        input.totalAmount,
        input.stripePatientAmount,
        input.cnsClaimedAmount,
        input.coveredAmount,
        input.patientDueAmount,
        input.status ?? "checkout_pending",
      ],
    );
    return rowToLedgerDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async findLatestByOrderId(
    orderId: string,
    runner: Querier = postgresService,
  ): Promise<PaymentReimbursementLedgerDto | null> {
    const { rows } = await runner.query(
      `SELECT
         id::text,
         order_id::text,
         prescription_id::text,
         stripe_payment_intent_id,
         stripe_checkout_session_id,
         claim_reference,
         total_amount,
         stripe_patient_amount,
         cns_claimed_amount,
         covered_amount,
         patient_due_amount,
         status,
         created_at,
         updated_at
       FROM public.payment_reimbursement_ledger
       WHERE order_id = $1::uuid
       ORDER BY created_at DESC
       LIMIT 1`,
      [orderId],
    );
    if (!rows.length) return null;
    return rowToLedgerDto(mapRow(rows[0] as Record<string, unknown>));
  }

  async updateStatusById(
    ledgerId: string,
    input: {
      status: PaymentReimbursementLedgerStatus;
      stripePaymentIntentId?: string | null;
      stripeCheckoutSessionId?: string | null;
      claimReference?: string | null;
    },
    runner: Querier = postgresService,
  ): Promise<PaymentReimbursementLedgerDto | null> {
    const { rows } = await runner.query(
      `UPDATE public.payment_reimbursement_ledger
          SET status = $2,
              stripe_payment_intent_id = COALESCE($3, stripe_payment_intent_id),
              stripe_checkout_session_id = COALESCE($4, stripe_checkout_session_id),
              claim_reference = COALESCE($5, claim_reference),
              updated_at = now()
        WHERE id = $1::uuid
        RETURNING
          id::text,
          order_id::text,
          prescription_id::text,
          stripe_payment_intent_id,
          stripe_checkout_session_id,
          claim_reference,
          total_amount,
          stripe_patient_amount,
          cns_claimed_amount,
          covered_amount,
          patient_due_amount,
          status,
          created_at,
          updated_at`,
      [
        ledgerId,
        input.status,
        input.stripePaymentIntentId ?? null,
        input.stripeCheckoutSessionId ?? null,
        input.claimReference ?? null,
      ],
    );
    if (!rows.length) return null;
    return rowToLedgerDto(mapRow(rows[0] as Record<string, unknown>));
  }
}

export const paymentReimbursementLedgerRepository =
  new PaymentReimbursementLedgerRepository();
