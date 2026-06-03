/**
 * Phase 2 PR 6a — outbound payment request service.
 *
 *   POST /api/pharmacy/prescriptions/:inboxId/lock-for-payment
 *   POST /api/prescriptions/orders/:orderId/request-payment
 *   GET  /api/prescriptions/orders/:orderId/payment-info
 *
 * Responsibilities
 * ----------------
 *   - Pharmacist locks an assembled basket:
 *       1. Validate state: inbox.status=preparing, order.status=draft.
 *       2. Auto-assign an exact-medication SKU for kind=exact lines
 *          (PR #33 left stock_item_id NULL for them).
 *       3. Derive unit_price per priced line from
 *          pharmacy_stock_items.sale_price (override if assembly
 *          already set one). Fail 409 missing_price if any priced
 *          line still has no price.
 *       4. Reserve stock per priced line (atomic guarded UPDATE
 *          on quantity_available). Insufficient -> 409
 *          insufficient_stock.
 *       5. Compute totals, flip order to awaiting_payment, snapshot
 *          locked_for_payment_at + locked_by_membership_id.
 *       6. Create one Stripe checkout session via PaymentProviderAdapter.
 *       7. INSERT payment_provider_records (status=pending).
 *       8. Outbox `order.payment_requested`.
 *       9. Audit.
 *
 *   - Patient renews a payment session:
 *       1. Validate ownership + order.status=awaiting_payment.
 *       2. If an open session exists and force=false, return it (idempotent).
 *       3. Else: cancel the current open record (if any), create a
 *          new Stripe session, INSERT a new pending record.
 *       4. Outbox `order.payment_session_renewed`. Audit.
 *
 *   - Patient reads payment info: snapshot of locked order + items
 *     + current open session (or null).
 *
 * Atomicity discipline
 * --------------------
 *   The Stripe API call is made BEFORE opening the DB transaction
 *   (HTTP call inside a tx would hold a Postgres connection across
 *   the wire). Failure modes:
 *
 *     - Stripe call fails    -> service throws 502
 *                               payment_provider_error; no DB writes.
 *     - DB tx fails after    -> orphan Stripe session. Acceptable:
 *                               sessions expire on Stripe's side
 *                               (default 24h) and we never tied a
 *                               record to it.
 *     - DB tx succeeds       -> Stripe session, payment_provider_records
 *                               row, reservation, lock, outbox event,
 *                               and audit log all land together.
 *
 * The partial unique index from migration_080 enforces the
 * one-open-session-per-order invariant; a concurrent caller racing
 * INSERT trips 23505 and surfaces as 409 concurrent_payment_request.
 *
 * Out of scope (PR 6b)
 * --------------------
 *   - Stripe webhook handler (payment_intent.succeeded etc).
 *   - order.paid lifecycle, stock deduct-on-paid, release-on-failed.
 *   - MedicationDispense / FHIR sync of dispense.
 */

import { logFhirAuditEvent } from "../../fhir/fhir.audit.ts";
import { OutboxRepository } from "../../shared/events/outboxRepository.ts";
import { PharmacyInboxRepository } from "../repositories/pharmacyInboxRepository.ts";
import { PharmacyOrderRepository } from "../repositories/pharmacyOrderRepository.ts";
import { PharmacyStockRepository } from "../repositories/pharmacyStockRepository.ts";
import { PaymentProviderRecordRepository } from "../repositories/paymentProviderRecordRepository.ts";
import { PrescriptionRepository } from "../repositories/prescriptionRepository.ts";
import { StockMovementRepository } from "../repositories/stockMovementRepository.ts";
import {
  type QueryRunner,
  withTransaction,
} from "../../../shared/services/transaction.ts";
import type {
  CreateCheckoutSessionInput,
  LockOrderForPaymentInput,
  OrderPaymentInfo,
  PatientOrderItemView,
  PatientOrderView,
  PaymentProviderAdapter,
  PaymentProviderRecord,
  PaymentSessionSummary,
  PharmacyOrder,
  PharmacyOrderItem,
  PharmacyStockItem,
  PrescriptionItem,
  ProviderCheckoutSession,
  RequestPaymentSessionInput,
} from "../types/index.ts";
import { PrescriptionServiceError } from "./errors.ts";
import type {
  PrescriptionActor,
  WithTransactionFn,
} from "./prescriptionService.ts";
import { buildReimbursementEligibilityInput } from "../../integrations/reimbursement/buildReimbursementEligibilityInput.ts";
import {
  evaluateReimbursementEligibility,
  resolveCheckoutPatientDueAmount,
} from "../../integrations/reimbursement/reimbursementEligibilityService.ts";
import { PaymentReimbursementLedgerRepository } from "../../payments/repositories/paymentReimbursementLedgerRepository.ts";
import {
  assertNoDoubleBilling,
  DoubleBillingGuardError,
} from "../../payments/services/doubleBillingGuard.ts";
import { auditDoubleBillingBlocked } from "../../payments/services/paymentReimbursementLedgerAudit.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const PHARMACY_ROLES: ReadonlySet<string> = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

const DEFAULT_SUCCESS_URL =
  "https://app.mediloop.test/orders/{orderId}/payment-success";
const DEFAULT_CANCEL_URL =
  "https://app.mediloop.test/orders/{orderId}/payment-cancelled";

function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v.trim());
}

function isUniqueViolation(err: unknown): boolean {
  if (err == null || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && code === "23505";
}

export class OrderPaymentService {
  constructor(
    private readonly paymentProvider: PaymentProviderAdapter,
    private readonly inboxRepo: PharmacyInboxRepository =
      new PharmacyInboxRepository(),
    private readonly prescriptionRepo: PrescriptionRepository =
      new PrescriptionRepository(),
    private readonly orderRepo: PharmacyOrderRepository =
      new PharmacyOrderRepository(),
    private readonly stockRepo: PharmacyStockRepository =
      new PharmacyStockRepository(),
    private readonly paymentRecordRepo: PaymentProviderRecordRepository =
      new PaymentProviderRecordRepository(),
    private readonly reimbursementLedgerRepo: PaymentReimbursementLedgerRepository =
      new PaymentReimbursementLedgerRepository(),
    private readonly stockMovementRepo: StockMovementRepository =
      new StockMovementRepository(),
    private readonly outbox: OutboxRepository = new OutboxRepository(),
    private readonly auditFn: typeof logFhirAuditEvent = logFhirAuditEvent,
    private readonly txRunner: WithTransactionFn = withTransaction,
    /**
     * Sink for orphan-Stripe-session reconciliation logs. Called
     * exactly once per (orderId, providerRecordId) when the post-Stripe
     * DB transaction fails. The default writes a structured warning to
     * stderr; tests inject a recorder.
     *
     * The log entry is the audit trail an operator uses to find the
     * orphan in the Stripe dashboard and either expire it manually or
     * reuse it on the next attempt (Stripe's idempotency_key returns
     * the same session). See README of PR 6a for the runbook.
     */
    private readonly orphanSessionLogger: OrphanSessionLogger =
      defaultOrphanSessionLogger,
  ) {}

  // ===========================================================================
  // POST .../lock-for-payment
  // ===========================================================================

  /**
   * Pharmacist locks the assembled basket and triggers the first
   * payment session.
   *
   * Idempotency rules
   * -----------------
   *   - If the order is ALREADY `awaiting_payment` AND has an open
   *     payment_provider_records row, this call returns the
   *     existing session summary. No Stripe call.
   *   - If the order is `awaiting_payment` but has NO open record
   *     (i.e. the lock partially succeeded, or the patient
   *     cancelled the last session), returns 409
   *     payment_session_missing — the patient must trigger the
   *     renew endpoint.
   *   - If the order is in any other status (paid, cancelled),
   *     returns 409 invalid_order_status.
   *
   * Error map (selected)
   * --------------------
   *   - 400 invalid_inbox_id
   *   - 401 missing_actor
   *   - 403 missing_active_context
   *   - 403 role_cannot_access_pharmacy_inbox
   *   - 404 inbox_not_found
   *   - 404 order_not_found
   *   - 409 invalid_inbox_status / invalid_order_status
   *   - 409 missing_price                price unknown for >=1 line
   *   - 409 no_stock_available           no batch for an exact line
   *   - 409 insufficient_stock           reservation guard failed
   *   - 409 concurrent_payment_request   23505 on payment record insert
   *   - 409 double_billing_blocked       Stripe + CNS split exceeds total
   *   - 502 payment_provider_error       Stripe call threw
   */
  async lockForPayment(
    actor: PrescriptionActor,
    inboxId: string,
    body: LockOrderForPaymentInput = {},
  ): Promise<PaymentSessionSummary> {
    this.requirePharmacyActor(actor);

    if (!isUuid(inboxId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_inbox_id",
        "Inbox id must be a UUID.",
      );
    }

    const inbox = await this.inboxRepo.findById(inboxId);
    if (!inbox || inbox.pharmacyTenantId !== actor.tenantId) {
      throw PrescriptionServiceError.notFound(
        "inbox_not_found",
        "Pharmacy inbox row does not exist.",
      );
    }
    if (inbox.status !== "preparing") {
      throw PrescriptionServiceError.conflict(
        "invalid_inbox_status",
        `Inbox row is in status "${inbox.status}"; lock-for-payment is only allowed while preparing.`,
        { currentStatus: inbox.status, expectedStatus: "preparing" },
      );
    }

    const prescription = await this.prescriptionRepo.findById(
      inbox.prescriptionId,
    );
    if (!prescription) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }

    const order = await this.orderRepo.findOpenByPrescriptionAndPharmacy(
      prescription.id,
      actor.tenantId,
    );
    if (!order) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "No assembled order exists for this prescription yet.",
      );
    }

    // ----- Idempotent re-lock path --------------------------------
    if (order.status === "awaiting_payment") {
      const existing = await this.paymentRecordRepo.findOpenForOrder(order.id);
      if (existing) {
        return toSessionSummary(order, existing);
      }
      throw PrescriptionServiceError.conflict(
        "payment_session_missing",
        "Order is awaiting_payment but has no open session; ask the patient to request a new payment link.",
      );
    }
    if (order.status !== "draft") {
      throw PrescriptionServiceError.conflict(
        "invalid_order_status",
        `Order is in status "${order.status}"; lock-for-payment requires draft.`,
        { currentStatus: order.status, expectedStatus: "draft" },
      );
    }

    // ----- Compute pricing / SKU assignments pre-tx ---------------
    const items = await this.orderRepo.listItems(order.id);
    const pricedItems = items.filter((it) => isPricedLine(it));
    if (pricedItems.length === 0) {
      throw PrescriptionServiceError.conflict(
        "no_priced_lines",
        "Order has no priced lines; nothing to charge.",
      );
    }

    // We need (medicationCode, medicationCodeSystem) per priced
    // line to auto-assign an SKU for kind=exact lines. The order
    // item doesn't carry the code-system pair (only the dispensed
    // code), so we round-trip through PrescriptionItem.
    const prescriptionItems = await this.prescriptionRepo.listItems(
      prescription.id,
    );
    const prescriptionItemsById = new Map(
      prescriptionItems.map((p) => [p.id, p] as const),
    );

    // Gather every stock_item_id referenced + auto-assign for kind=exact
    // lines that don't yet have one.
    const stockAssignments = await this.resolveStockAssignments(
      pricedItems,
      prescriptionItemsById,
      actor.tenantId,
    );

    // Derive unit_price per line. Order: existing unit_price (manual
    // override during assembly) -> stock_item.sale_price.
    // If still null, fail with missing_price.
    const pricingPlan: PricingDecision[] = [];
    const missingPrice: string[] = [];
    for (const item of pricedItems) {
      const assignment = stockAssignments.get(item.id);
      if (!assignment) {
        // resolveStockAssignments already threw if a kind=exact line
        // had no batch; getting here means logic drift.
        continue;
      }
      const sourcePrice = item.unitPrice ??
        assignment.stockItem.salePrice ?? null;
      if (sourcePrice == null) {
        missingPrice.push(item.id);
        continue;
      }
      pricingPlan.push({
        orderItemId: item.id,
        prescriptionItemId: item.prescriptionItemId,
        quantity: item.quantity,
        stockItemId: assignment.stockItem.id,
        stockAlreadyAssigned: assignment.alreadyAssigned,
        unitPrice: sourcePrice,
        priceSource: item.unitPrice != null ? "override" : "stock_sale_price",
      });
    }

    if (missingPrice.length > 0) {
      throw PrescriptionServiceError.conflict(
        "missing_price",
        "At least one priced line has no unit_price and no sale_price on the chosen stock item; ask the pharmacist to set a price during assembly.",
        { orderItemIds: missingPrice },
      );
    }

    const totalAmount = round2(
      pricingPlan.reduce((acc, p) => acc + p.unitPrice * p.quantity, 0),
    );

    // PR 4 — Rail B eligibility hook (no live CNS; disabled adapter by default).
    const reimbursementInput = buildReimbursementEligibilityInput({
      patientId: order.patientId,
      pharmacyTenantId: order.pharmacyTenantId,
      prescriptionId: prescription.id,
      orderId: order.id,
      prescriberId: prescription.prescriberUserId ?? undefined,
      lines: pricingPlan.map((p) => {
        const assignment = stockAssignments.get(p.orderItemId);
        const rxItem = prescriptionItemsById.get(p.prescriptionItemId);
        return {
          prescriptionItemId: p.prescriptionItemId,
          quantity: p.quantity,
          unitPrice: p.unitPrice,
          reimbursementRate: assignment?.stockItem.reimbursementRate ?? null,
          nationalCode: rxItem?.medicationCode ?? null,
        };
      }),
    });
    const eligibility = await evaluateReimbursementEligibility(
      reimbursementInput,
    );
    const { patientDueAmount, reimbursedAmount } = resolveCheckoutPatientDueAmount(
      eligibility,
      { jurisdiction: reimbursementInput.jurisdiction },
    );

    const cnsClaimedAmount = reimbursedAmount;
    try {
      assertNoDoubleBilling({
        totalAmount,
        stripePatientAmount: patientDueAmount,
        cnsClaimedAmount,
        patientDueAmount,
      });
    } catch (err) {
      if (err instanceof DoubleBillingGuardError) {
        await auditDoubleBillingBlocked({
          actorUserId: actor.userId,
          orderId: order.id,
          prescriptionId: prescription.id,
          tenantId: order.pharmacyTenantId,
          totalAmount,
          stripePatientAmount: patientDueAmount,
          cnsClaimedAmount,
          reason: err.message,
        });
        throw PrescriptionServiceError.conflict(
          err.code === "double_billing_blocked"
            ? "double_billing_blocked"
            : err.code,
          err.message,
          {
            totalAmount,
            stripePatientAmount: patientDueAmount,
            cnsClaimedAmount,
          },
        );
      }
      throw err;
    }

    const currencyCode = order.currencyCode || "EUR";

    if (patientDueAmount <= 0) {
      throw PrescriptionServiceError.conflict(
        "invalid_total",
        "Computed patient_due_amount must be positive.",
        { totalAmount, reimbursedAmount, patientDueAmount },
      );
    }

    // ----- Stripe call (pre-tx) -----------------------------------
    const idempotencyKey = `order:${order.id}:draft-lock`;
    const checkoutSession = await this.createProviderSession({
      orderId: order.id,
      patientId: order.patientId,
      pharmacyTenantId: order.pharmacyTenantId,
      amount: patientDueAmount,
      currencyCode,
      description: `Medications for prescription ${prescription.id}`,
      idempotencyKey,
      successUrl: resolveUrl(body.successUrl ?? DEFAULT_SUCCESS_URL, order.id),
      cancelUrl: resolveUrl(body.cancelUrl ?? DEFAULT_CANCEL_URL, order.id),
      metadata: {
        prescription_id: prescription.id,
        inbox_id: inbox.id,
        flow: "lock_for_payment",
      },
    });

    // ----- Tx: reservation + lock + payment record + outbox -------
    // Stripe session was already created above (pre-tx). If anything
    // inside the tx fails — guard mismatches, 23505, audit blowups —
    // the session becomes an orphan on Stripe's side. We log a
    // structured record before re-throwing so an operator can find
    // and expire (or reuse) it. The session self-cleans after 24h
    // either way.
    const result = await this.runTxOrLogOrphan(
      {
        orderId: order.id,
        providerRecordId: checkoutSession.providerRecordId,
        checkoutUrl: checkoutSession.checkoutUrl,
        provider: checkoutSession.provider,
        idempotencyKey,
        flow: "lock_for_payment",
      },
      async (runner: QueryRunner) => {
      // (a) Reserve stock + apply stock_item_id / unit_price fills.
      for (const plan of pricingPlan) {
        if (!plan.stockAlreadyAssigned) {
          await this.orderRepo.setItemStockAssignment(
            plan.orderItemId,
            plan.stockItemId,
            plan.unitPrice,
            runner,
          );
        } else {
          // Already assigned; only fill unit_price if it was null.
          await this.orderRepo.setItemUnitPriceIfMissing(
            plan.orderItemId,
            plan.unitPrice,
            runner,
          );
        }
        const reserved = await this.stockRepo.reserveQuantity(
          plan.stockItemId,
          order.pharmacyTenantId,
          plan.quantity,
          runner,
        );
        if (!reserved) {
          throw PrescriptionServiceError.conflict(
            "insufficient_stock",
            "Stock dropped below the requested quantity between basket assembly and lock; please re-assemble the basket.",
            {
              orderItemId: plan.orderItemId,
              stockItemId: plan.stockItemId,
              quantity: plan.quantity,
            },
          );
        }
        await this.stockMovementRepo.recordReservation(
          {
            pharmacyTenantId: order.pharmacyTenantId,
            stockItemId: plan.stockItemId,
            quantity: plan.quantity,
            orderId: order.id,
            actorUserId: actor.userId,
            metadata: {
              orderItemId: plan.orderItemId,
              prescriptionItemId: plan.prescriptionItemId,
              priceSource: plan.priceSource,
            },
          },
          runner,
        );
      }

      // (b) Flip the order to awaiting_payment.
      const lockedOrder = await this.orderRepo.lockForPayment(
        order.id,
        {
          totalAmount,
          reimbursedAmount,
          patientDueAmount,
          currencyCode,
          lockedByMembershipId: actor.membershipId ?? null,
        },
        runner,
      );
      if (!lockedOrder) {
        // Status drifted between the pre-tx read and this UPDATE.
        // Cancel the Stripe session orphan (best-effort; nothing to do
        // in PR A — sessions expire 24h on Stripe's side) and bail.
        throw PrescriptionServiceError.conflict(
          "invalid_order_status",
          "Order status changed during lock; please reload.",
        );
      }

      // (c) Insert the payment record (status=pending).
      let paymentRecord: PaymentProviderRecord;
      try {
        paymentRecord = await this.paymentRecordRepo.create(
          {
            orderId: order.id,
            patientId: order.patientId,
            pharmacyTenantId: order.pharmacyTenantId,
            provider: checkoutSession.provider,
            providerRecordId: checkoutSession.providerRecordId,
            providerRecordKind: "checkout_session",
            status: "pending",
            amount: patientDueAmount,
            currencyCode,
            metadata: {
              checkoutUrl: checkoutSession.checkoutUrl,
              expiresAt: checkoutSession.expiresAt,
              idempotencyKey,
              flow: "lock_for_payment",
            },
          },
          runner,
        );
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw PrescriptionServiceError.conflict(
            "concurrent_payment_request",
            "Another payment session for this order is already open; please reload.",
          );
        }
        throw err;
      }

      // (c2) PR5 — reimbursement ledger row (checkout_pending).
      await this.reimbursementLedgerRepo.create(
        {
          orderId: order.id,
          prescriptionId: prescription.id,
          stripeCheckoutSessionId: checkoutSession.providerRecordId,
          claimReference: eligibility.claimReference ?? null,
          totalAmount,
          stripePatientAmount: patientDueAmount,
          cnsClaimedAmount,
          coveredAmount: eligibility.coveredAmount,
          patientDueAmount,
          status: "checkout_pending",
        },
        runner,
      );

      // (d) Outbox event.
      await this.outbox.appendEvent(
        {
          eventType: "order.payment_requested",
          aggregateType: "prescription",
          aggregateId: prescription.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            prescriptionId: prescription.id,
            orderId: order.id,
            paymentRecordId: paymentRecord.id,
            pharmacyTenantId: order.pharmacyTenantId,
            patientId: order.patientId,
            amount: patientDueAmount,
            currencyCode,
            checkoutUrl: checkoutSession.checkoutUrl,
            expiresAt: checkoutSession.expiresAt,
            provider: checkoutSession.provider,
          },
          metadata: {
            lockedByUserId: actor.userId,
            lockedByMembershipId: actor.membershipId ?? null,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      // (e) Audit log.
      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: prescription.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: prescription.id,
          purpose: "order.payment_requested",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            membershipId: actor.membershipId ?? null,
            inboxId: inbox.id,
            orderId: order.id,
            paymentRecordId: paymentRecord.id,
            totalAmount,
            patientDueAmount,
            currencyCode,
            pricingPlanSize: pricingPlan.length,
            provider: checkoutSession.provider,
          },
        },
        { runner, propagateErrors: true },
      );

      return { lockedOrder, paymentRecord };
    });

    return toSessionSummary(result.lockedOrder, result.paymentRecord);
  }


  // ===========================================================================
  // POST /api/prescriptions/orders/:orderId/request-payment
  // ===========================================================================

  /**
   * Patient renews (or initially reads) the payment session for an
   * order they own. The basket is already locked; this method does
   * NOT mutate the order or items — only the
   * payment_provider_records ledger.
   *
   * Idempotency rules
   * -----------------
   *   - If an open record already exists and `force` is falsy, the
   *     existing session is returned untouched. (Stripe's URL is
   *     valid; the patient just refreshed.)
   *   - Otherwise: mark the current open record (if any) as
   *     cancelled and create a fresh Stripe session + new pending
   *     record. The partial unique index guarantees we never end
   *     up with two open records concurrently.
   *
   * Error map (selected)
   * --------------------
   *   - 400 invalid_order_id
   *   - 401 missing_actor
   *   - 403 role_cannot_request_payment
   *   - 403 not_order_patient
   *   - 404 order_not_found
   *   - 409 invalid_order_status                 not awaiting_payment
   *   - 409 concurrent_payment_request           23505 on insert
   *   - 502 payment_provider_error
   */
  async renewPaymentSession(
    actor: PrescriptionActor,
    orderId: string,
    body: RequestPaymentSessionInput = {},
  ): Promise<PaymentSessionSummary> {
    this.requirePatientActor(actor);
    if (!isUuid(orderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_id",
        "Order id must be a UUID.",
      );
    }

    const order = await this.orderRepo.findById(orderId);
    if (!order || order.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Order does not exist or does not belong to this patient.",
      );
    }
    if (order.status !== "awaiting_payment") {
      throw PrescriptionServiceError.conflict(
        "invalid_order_status",
        `Order is in status "${order.status}"; cannot request a payment session.`,
        { currentStatus: order.status, expectedStatus: "awaiting_payment" },
      );
    }

    const existing = await this.paymentRecordRepo.findOpenForOrder(order.id);
    if (existing && !body.force) {
      return toSessionSummary(order, existing);
    }

    const prescription = await this.prescriptionRepo.findById(
      order.prescriptionId,
    );
    if (!prescription) {
      throw PrescriptionServiceError.notFound(
        "prescription_not_found",
        "Underlying prescription no longer exists.",
      );
    }

    const amount = Number(order.patientDueAmount ?? 0);
    if (!(amount > 0)) {
      throw PrescriptionServiceError.conflict(
        "invalid_total",
        "Order has no positive patient_due_amount; payment cannot be requested.",
        { patientDueAmount: amount },
      );
    }

    // Stripe call pre-tx (renew always burns a fresh idempotency key).
    const idempotencyKey = `order:${order.id}:renew:${Date.now()}`;
    const checkoutSession = await this.createProviderSession({
      orderId: order.id,
      patientId: order.patientId,
      pharmacyTenantId: order.pharmacyTenantId,
      amount,
      currencyCode: order.currencyCode || "EUR",
      description: `Medications for prescription ${prescription.id}`,
      idempotencyKey,
      successUrl: resolveUrl(body.successUrl ?? DEFAULT_SUCCESS_URL, order.id),
      cancelUrl: resolveUrl(body.cancelUrl ?? DEFAULT_CANCEL_URL, order.id),
      metadata: {
        prescription_id: prescription.id,
        flow: "renew_payment",
      },
    });

    // Same orphan-session discipline as lockForPayment: Stripe call is
    // already done above, so a tx failure leaves an orphan session on
    // Stripe's side. Log before re-throwing.
    const result = await this.runTxOrLogOrphan(
      {
        orderId: order.id,
        providerRecordId: checkoutSession.providerRecordId,
        checkoutUrl: checkoutSession.checkoutUrl,
        provider: checkoutSession.provider,
        idempotencyKey,
        flow: "renew_payment",
      },
      async (runner: QueryRunner) => {
      let cancelledRecordId: string | null = null;
      if (existing) {
        const cancelled = await this.paymentRecordRepo.markCancelled(
          existing.id,
          runner,
        );
        cancelledRecordId = cancelled?.id ?? null;
      }

      let paymentRecord: PaymentProviderRecord;
      try {
        paymentRecord = await this.paymentRecordRepo.create(
          {
            orderId: order.id,
            patientId: order.patientId,
            pharmacyTenantId: order.pharmacyTenantId,
            provider: checkoutSession.provider,
            providerRecordId: checkoutSession.providerRecordId,
            providerRecordKind: "checkout_session",
            status: "pending",
            amount,
            currencyCode: order.currencyCode || "EUR",
            metadata: {
              checkoutUrl: checkoutSession.checkoutUrl,
              expiresAt: checkoutSession.expiresAt,
              idempotencyKey,
              flow: "renew_payment",
              previousRecordId: cancelledRecordId,
            },
          },
          runner,
        );
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw PrescriptionServiceError.conflict(
            "concurrent_payment_request",
            "Another renewal is already in flight; please reload.",
          );
        }
        throw err;
      }

      await this.outbox.appendEvent(
        {
          eventType: "order.payment_session_renewed",
          aggregateType: "prescription",
          aggregateId: prescription.id,
          tenantId: prescription.professionalTenantId,
          payload: {
            prescriptionId: prescription.id,
            orderId: order.id,
            paymentRecordId: paymentRecord.id,
            previousPaymentRecordId: cancelledRecordId,
            pharmacyTenantId: order.pharmacyTenantId,
            patientId: order.patientId,
            amount,
            currencyCode: order.currencyCode || "EUR",
            checkoutUrl: checkoutSession.checkoutUrl,
            expiresAt: checkoutSession.expiresAt,
            provider: checkoutSession.provider,
          },
          metadata: {
            renewedByUserId: actor.userId,
            requestId: actor.requestId ?? null,
          },
          correlationId: actor.requestId ?? null,
        },
        runner,
      );

      await this.auditFn(
        {
          actorUserId: actor.userId,
          tenantId: actor.tenantId,
          patientId: order.patientId,
          action: "update",
          resourceType: "Prescription",
          resourceId: prescription.id,
          purpose: "order.payment_session_renewed",
          outcome: "success",
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          prescriptionId: prescription.id,
          actorTenantId: actor.tenantId,
          actorRole: actor.role,
          metadata: {
            orderId: order.id,
            paymentRecordId: paymentRecord.id,
            previousPaymentRecordId: cancelledRecordId,
            amount,
            currencyCode: order.currencyCode || "EUR",
            force: body.force === true,
          },
        },
        { runner, propagateErrors: true },
      );

      return { paymentRecord };
    });

    return toSessionSummary(order, result.paymentRecord);
  }

  // ===========================================================================
  // GET /api/prescriptions/orders/:orderId/payment-info
  // ===========================================================================

  /**
   * Read-only snapshot of a locked order + items + current session
   * (null when no open record). Patient ownership enforced.
   */
  async getPaymentInfo(
    actor: PrescriptionActor,
    orderId: string,
  ): Promise<OrderPaymentInfo> {
    this.requirePatientActor(actor);
    if (!isUuid(orderId)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_order_id",
        "Order id must be a UUID.",
      );
    }

    const order = await this.orderRepo.findById(orderId);
    if (!order || order.patientId !== actor.userId) {
      throw PrescriptionServiceError.notFound(
        "order_not_found",
        "Order does not exist or does not belong to this patient.",
      );
    }

    const [items, openRecord] = await Promise.all([
      this.orderRepo.listItems(order.id),
      this.paymentRecordRepo.findOpenForOrder(order.id),
    ]);

    return {
      order: toPatientOrderView(order),
      items: items.map(toPatientOrderItemView),
      paymentSession: openRecord ? toSessionSummary(order, openRecord) : null,
    };
  }

  // ===========================================================================
  // Guards
  // ===========================================================================

  private requirePharmacyActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (!actor.tenantId) {
      throw PrescriptionServiceError.forbidden(
        "missing_active_context",
        "Active pharmacy tenant context is required.",
      );
    }
    if (!PHARMACY_ROLES.has(actor.role.toLowerCase())) {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_access_pharmacy_inbox",
        "Only pharmacy roles may lock orders for payment.",
        { role: actor.role },
      );
    }
  }

  private requirePatientActor(actor: PrescriptionActor): void {
    if (!actor || !actor.userId || !actor.role) {
      throw PrescriptionServiceError.unauthorized(
        "missing_actor",
        "Authenticated user is required.",
      );
    }
    if (actor.role.toLowerCase() !== "patient") {
      throw PrescriptionServiceError.forbidden(
        "role_cannot_request_payment",
        "Only the patient may request or read a payment session.",
        { role: actor.role },
      );
    }
  }

  // ===========================================================================
  // Internals
  // ===========================================================================

  private async resolveStockAssignments(
    items: ReadonlyArray<PharmacyOrderItem>,
    prescriptionItemsById: ReadonlyMap<string, PrescriptionItem>,
    pharmacyTenantId: string,
  ): Promise<Map<string, StockAssignment>> {
    const out = new Map<string, StockAssignment>();

    // Prefetch the rows we already have ids for (kind=generic + any
    // earlier auto-assigned exacts).
    const prefetchIds = items
      .map((it) => it.stockItemId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    const prefetched = prefetchIds.length === 0
      ? new Map<string, PharmacyStockItem>()
      : await this.stockRepo.findByIds(pharmacyTenantId, prefetchIds);

    for (const item of items) {
      if (item.stockItemId) {
        const stockItem = prefetched.get(item.stockItemId);
        if (!stockItem) {
          // Item references a stock row that doesn't exist or moved
          // pharmacies. The basket-time validator guards generic
          // lines, but a stock row can be deleted between assembly
          // and lock. Fail loudly.
          throw PrescriptionServiceError.conflict(
            "stock_item_not_found",
            "A stock item referenced by the basket is no longer available; please re-assemble.",
            {
              orderItemId: item.id,
              stockItemId: item.stockItemId,
            },
          );
        }
        out.set(item.id, { stockItem, alreadyAssigned: true });
        continue;
      }

      // kind=exact line without an SKU — auto-assign at lock time.
      // medication_code + code_system come from the prescription
      // item (the order item only stores `dispensedMedicationCode`
      // which is denormalised and lacks the system pair).
      const prescItem = prescriptionItemsById.get(item.prescriptionItemId);
      if (!prescItem) {
        throw PrescriptionServiceError.conflict(
          "prescription_item_missing",
          "Order line references a prescription item that no longer exists.",
          {
            orderItemId: item.id,
            prescriptionItemId: item.prescriptionItemId,
          },
        );
      }
      const candidate = await this.stockRepo.findExactInPharmacyForReservation(
        pharmacyTenantId,
        prescItem.medicationCode,
        prescItem.medicationCodeSystem,
        item.quantity,
      );
      if (!candidate) {
        throw PrescriptionServiceError.conflict(
          "no_stock_available",
          "No stock batch can satisfy the requested quantity for this medication.",
          {
            orderItemId: item.id,
            medicationCode: prescItem.medicationCode,
            medicationCodeSystem: prescItem.medicationCodeSystem,
            quantity: item.quantity,
          },
        );
      }
      out.set(item.id, { stockItem: candidate, alreadyAssigned: false });
    }

    return out;
  }

  /**
   * Single Stripe call wrapped to normalise errors. Thrown errors
   * become 502 `payment_provider_error` so the route layer can
   * distinguish provider faults from domain errors.
   */
  private async createProviderSession(
    input: CreateCheckoutSessionInput,
  ): Promise<ProviderCheckoutSession> {
    try {
      return await this.paymentProvider.createCheckoutSession(input);
    } catch (err) {
      throw new PrescriptionServiceError(
        502,
        "payment_provider_error",
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  /**
   * Run a transaction that *follows* a successful Stripe API call. If
   * the transaction body throws, the Stripe session becomes an orphan
   * (we never persisted a reference to it in payment_provider_records).
   * Log a structured warning before re-throwing so:
   *
   *   - operators can find the orphan in Stripe via providerRecordId,
   *   - the next retry — same orderId, same flow — sees the same
   *     Stripe idempotency_key and reuses the existing session
   *     (i.e. orphans are naturally healed on retry without extra
   *     Stripe charges).
   *
   * The logger is constructor-injected so tests assert on what gets
   * recorded.
   */
  private async runTxOrLogOrphan<T>(
    context: OrphanSessionContext,
    fn: (runner: QueryRunner) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.txRunner(fn);
    } catch (err) {
      this.orphanSessionLogger({
        ...context,
        error: err instanceof Error ? err.message : String(err),
        errorCode: extractErrorCode(err),
        occurredAt: new Date().toISOString(),
      });
      throw err;
    }
  }
}

// ---------------------------------------------------------------------------
// Orphan-Stripe-session reconciliation
// ---------------------------------------------------------------------------

/**
 * Constructor input. We log everything an operator needs to identify
 * the orphan in the Stripe dashboard:
 *   - providerRecordId  -> the cs_xxx session id (also recorded by
 *                          Stripe under its own metadata.order_id)
 *   - checkoutUrl       -> direct link
 *   - idempotencyKey    -> exact key the next retry will reuse
 *   - flow              -> "lock_for_payment" or "renew_payment",
 *                          drives which retry endpoint to call
 *   - errorCode         -> PrescriptionServiceError.code when the tx
 *                          failed for a domain reason; "unknown"
 *                          otherwise
 */
export interface OrphanSessionContext {
  orderId: string;
  providerRecordId: string;
  checkoutUrl: string;
  provider: string;
  idempotencyKey: string;
  flow: "lock_for_payment" | "renew_payment";
}

export interface OrphanSessionLogEntry extends OrphanSessionContext {
  error: string;
  errorCode: string;
  occurredAt: string;
}

export type OrphanSessionLogger = (entry: OrphanSessionLogEntry) => void;

const defaultOrphanSessionLogger: OrphanSessionLogger = (entry) => {
  // Single structured warn so log aggregators can index on the prefix.
  // We deliberately don't include patient ids here — providerRecordId
  // is enough to find the session, and the audit log carries patient
  // ids when the tx commits.
  console.warn(
    "[OrderPayment][orphan-stripe-session]",
    JSON.stringify(entry),
  );
};

function extractErrorCode(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
  }
  return "unknown";
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

interface StockAssignment {
  stockItem: PharmacyStockItem;
  /** True when the basket line already pinned this SKU
   *  (kind=generic from PR #33). False when we auto-picked at
   *  lock-time (kind=exact). */
  alreadyAssigned: boolean;
}

interface PricingDecision {
  orderItemId: string;
  prescriptionItemId: string;
  quantity: number;
  stockItemId: string;
  stockAlreadyAssigned: boolean;
  unitPrice: number;
  priceSource: "override" | "stock_sale_price";
}

function isPricedLine(item: PharmacyOrderItem): boolean {
  // Lines flagged unavailable/deferred during assembly always have
  // quantity=0 (validator invariant), so this filter doubles up as
  // both a status check and a defensive quantity check.
  if (item.status === "unavailable" || item.status === "deferred") {
    return false;
  }
  return item.quantity > 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function resolveUrl(template: string, orderId: string): string {
  return template.replaceAll("{orderId}", orderId);
}

function toSessionSummary(
  order: PharmacyOrder,
  record: PaymentProviderRecord,
): PaymentSessionSummary {
  const checkoutUrl = stringField(record.metadata?.checkoutUrl) ?? "";
  const expiresAt = stringField(record.metadata?.expiresAt) ?? null;
  return {
    orderId: order.id,
    paymentRecordId: record.id,
    provider: record.provider,
    status: record.status,
    amount: record.amount,
    currencyCode: record.currencyCode,
    checkoutUrl,
    expiresAt,
    createdAt: record.createdAt,
  };
}

/**
 * Project a PharmacyOrder onto the patient-facing slim view used by
 * GET /payment-info. See PatientOrderView for the rationale behind
 * each omitted field. Any new column added to pharmacy_orders must
 * be explicitly opted in here.
 */
function toPatientOrderView(order: PharmacyOrder): PatientOrderView {
  return {
    id: order.id,
    prescriptionId: order.prescriptionId,
    pharmacyTenantId: order.pharmacyTenantId,
    status: order.status,
    totalAmount: order.totalAmount,
    reimbursedAmount: order.reimbursedAmount,
    patientDueAmount: order.patientDueAmount,
    currencyCode: order.currencyCode,
    lockedForPaymentAt: order.lockedForPaymentAt,
    paidAt: order.paidAt,
    cancelledAt: order.cancelledAt,
    cancellationReason: order.cancellationReason,
    createdAt: order.createdAt,
  };
}

/**
 * Project a PharmacyOrderItem onto the patient-facing slim view.
 * See PatientOrderItemView for the rationale behind each omitted
 * field. Any new column added to pharmacy_order_items must be
 * explicitly opted in here.
 */
function toPatientOrderItemView(
  item: import("../types/pharmacy.ts").PharmacyOrderItem,
): PatientOrderItemView {
  return {
    id: item.id,
    prescriptionItemId: item.prescriptionItemId,
    dispensedMedicationName: item.dispensedMedicationName,
    isGenericSubstitution: item.isGenericSubstitution,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    status: item.status,
    unavailableReason: item.unavailableReason,
    patientChoice: item.patientChoice,
  };
}

function stringField(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
