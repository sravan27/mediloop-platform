/**
 * PR 6 — Payment + reimbursement ledger lifecycle transitions.
 *
 * Updates `payment_reimbursement_ledger` after checkout, payment, refund,
 * chargeback, and (future) CNS claim events. No live CNS/eSanté calls.
 *
 * @see docs/architecture/pr-6-refunds-chargebacks-claim-correction.md
 */

import type { QueryRunner } from "../../../shared/services/transaction.ts";
import { PharmacyOrderRepository } from "../../prescriptions/repositories/pharmacyOrderRepository.ts";
import type { PharmacyOrderStatus } from "../../prescriptions/types/statuses.ts";
import { PaymentReimbursementLedgerRepository } from "../repositories/paymentReimbursementLedgerRepository.ts";
import type {
  PaymentReimbursementLedgerDto,
  PaymentReimbursementLedgerStatus,
} from "../types/paymentReimbursementLedger.ts";
import { auditPaymentReimbursementLifecycle } from "./paymentReimbursementLifecycleAudit.ts";

type Querier = Pick<QueryRunner, "query">;

/** System actor for webhook-driven lifecycle audit rows. */
export const PAYMENT_LIFECYCLE_SYSTEM_ACTOR =
  "00000000-0000-4000-8000-000000000000";

const POST_FULFILLMENT_ORDER_STATUSES: ReadonlySet<PharmacyOrderStatus> =
  new Set([
    "paid",
    "preparing",
    "packaged",
    "ready_for_pickup",
    "out_for_delivery",
    "delivered",
    "partially_delivered",
  ]);

export type LifecycleStripeRefs = {
  stripePaymentIntentId?: string | null;
  stripeCheckoutSessionId?: string | null;
  refundId?: string | null;
  disputeId?: string | null;
  sourceEventId?: string | null;
  sourceEventType?: string | null;
};

export type LifecycleTransitionResult = {
  applied: boolean;
  ledger: PaymentReimbursementLedgerDto | null;
  previousStatus: PaymentReimbursementLedgerStatus | null;
};

export type LifecycleAuditFn = typeof auditPaymentReimbursementLifecycle;

export class PaymentReimbursementLifecycleService {
  constructor(
    private readonly ledgerRepo: PaymentReimbursementLedgerRepository =
      new PaymentReimbursementLedgerRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly auditLifecycle: LifecycleAuditFn =
      auditPaymentReimbursementLifecycle,
  ) {}

  async markCheckoutPaid(
    orderId: string,
    refs: LifecycleStripeRefs = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "payment_paid",
      { reason: "checkout_completed", refs },
      runner,
    );
  }

  async markCheckoutExpired(
    orderId: string,
    refs: LifecycleStripeRefs = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "payment_expired",
      { reason: "checkout_expired", refs },
      runner,
    );
  }

  async markPaymentFailed(
    orderId: string,
    refs: LifecycleStripeRefs = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "payment_failed",
      { reason: "payment_failed", refs },
      runner,
    );
  }

  async markRefunded(
    orderId: string,
    refs: LifecycleStripeRefs = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    const order = await this.orderRepo.findById(orderId, runner);
    const targetStatus = order &&
        POST_FULFILLMENT_ORDER_STATUSES.has(order.status)
      ? "manual_review_required"
      : "payment_refunded";

    const result = await this.transitionLatest(
      orderId,
      targetStatus,
      {
        reason: targetStatus === "manual_review_required"
          ? "refund_after_fulfillment_started"
          : "refund_recorded",
        refs,
      },
      runner,
    );

    return result;
  }

  async markChargebackOpen(
    orderId: string,
    refs: LifecycleStripeRefs = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    const result = await this.transitionLatest(
      orderId,
      "chargeback_open",
      { reason: "chargeback_opened", refs },
      runner,
    );

    if (result.applied && result.ledger) {
      await this.auditLifecycle({
        actorUserId: PAYMENT_LIFECYCLE_SYSTEM_ACTOR,
        orderId,
        prescriptionId: result.ledger.prescriptionId,
        tenantId: undefined,
        ledgerId: result.ledger.id,
        previousStatus: result.previousStatus,
        newStatus: "manual_review_required",
        reason: "chargeback_requires_manual_review",
        stripePaymentIntentId: refs.stripePaymentIntentId,
        disputeId: refs.disputeId,
        sourceEventId: refs.sourceEventId,
        sourceEventType: refs.sourceEventType,
      });
    }

    return result;
  }

  async markClaimPending(
    orderId: string,
    claimReference: string,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "claim_pending",
      { reason: "claim_submitted", claimReference },
      runner,
    );
  }

  async markClaimAccepted(
    orderId: string,
    acceptedAmount: number,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "claim_accepted",
      { reason: "claim_accepted", acceptedAmount },
      runner,
    );
  }

  async markClaimRejected(
    orderId: string,
    reason: string,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    // Never re-charge the patient for the CNS-covered portion.
    return this.transitionLatest(
      orderId,
      "manual_review_required",
      { reason: `claim_rejected: ${reason}` },
      runner,
    );
  }

  async markClaimPartiallyAccepted(
    orderId: string,
    acceptedAmount: number,
    rejectedAmount: number,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    const partial = await this.transitionLatest(
      orderId,
      "claim_partially_accepted",
      {
        reason: "claim_partially_accepted",
        acceptedAmount,
        rejectedAmount,
      },
      runner,
    );

    if (partial.applied) {
      await this.markManualReviewRequired(
        orderId,
        "claim_partially_accepted",
        runner,
      );
    }

    return partial;
  }

  async markClaimCancelled(
    orderId: string,
    reason: string,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "claim_cancelled",
      { reason: `claim_cancelled: ${reason}` },
      runner,
    );
  }

  async markManualReviewRequired(
    orderId: string,
    reason: string,
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    return this.transitionLatest(
      orderId,
      "manual_review_required",
      { reason },
      runner,
    );
  }

  /**
   * Stub for future CNS outage handling — no HTTP calls.
   * Defaults to claim_pending when payment is settled, otherwise manual review.
   */
  async markCnsUnavailable(
    orderId: string,
    reason: string,
    options: { preferClaimPending?: boolean } = {},
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    const latest = await this.ledgerRepo.findLatestByOrderId(orderId, runner);
    const preferPending = options.preferClaimPending ??
      (latest?.status === "payment_paid" || latest?.status === "checkout_pending");

    const targetStatus: PaymentReimbursementLedgerStatus = preferPending
      ? "claim_pending"
      : "manual_review_required";

    return this.transitionLatest(
      orderId,
      targetStatus,
      { reason: `cns_unavailable: ${reason}` },
      runner,
    );
  }

  private async transitionLatest(
    orderId: string,
    toStatus: PaymentReimbursementLedgerStatus,
    context: {
      reason?: string;
      refs?: LifecycleStripeRefs;
      claimReference?: string;
      acceptedAmount?: number;
      rejectedAmount?: number;
    },
    runner?: Querier,
  ): Promise<LifecycleTransitionResult> {
    const latest = await this.ledgerRepo.findLatestByOrderId(orderId, runner);
    if (!latest) {
      return { applied: false, ledger: null, previousStatus: null };
    }

    if (latest.status === toStatus) {
      return {
        applied: false,
        ledger: latest,
        previousStatus: latest.status,
      };
    }

    const updated = await this.ledgerRepo.updateStatusById(
      latest.id,
      {
        status: toStatus,
        stripePaymentIntentId: context.refs?.stripePaymentIntentId,
        stripeCheckoutSessionId: context.refs?.stripeCheckoutSessionId,
        claimReference: context.claimReference,
      },
      runner,
    );

    if (!updated) {
      return {
        applied: false,
        ledger: latest,
        previousStatus: latest.status,
      };
    }

    await this.auditLifecycle({
      actorUserId: PAYMENT_LIFECYCLE_SYSTEM_ACTOR,
      orderId,
      prescriptionId: updated.prescriptionId,
      ledgerId: updated.id,
      previousStatus: latest.status,
      newStatus: toStatus,
      reason: context.reason ?? null,
      stripePaymentIntentId: context.refs?.stripePaymentIntentId,
      stripeCheckoutSessionId: context.refs?.stripeCheckoutSessionId,
      claimReference: context.claimReference,
      disputeId: context.refs?.disputeId,
      refundId: context.refs?.refundId,
      acceptedAmount: context.acceptedAmount,
      rejectedAmount: context.rejectedAmount,
      sourceEventId: context.refs?.sourceEventId,
      sourceEventType: context.refs?.sourceEventType,
    });

    return {
      applied: true,
      ledger: updated,
      previousStatus: latest.status,
    };
  }
}

export function defaultPaymentReimbursementLifecycleService():
  PaymentReimbursementLifecycleService {
  return new PaymentReimbursementLifecycleService();
}

export const paymentReimbursementLifecycleService =
  defaultPaymentReimbursementLifecycleService();
