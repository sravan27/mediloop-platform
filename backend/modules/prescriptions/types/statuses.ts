/**
 * Status enums for the prescription workflow domain.
 *
 * Mirrors spec 01_domain_model_and_statuses. Keep this file the single source
 * of truth — every status string used by routes, services, DB CHECK constraints,
 * and FHIR mappers should be imported from here rather than re-typed.
 *
 * Why string-literal unions instead of TS `enum`:
 *   - Postgres CHECK constraints expect raw text values, so an enum would force
 *     `.toString()` plumbing everywhere.
 *   - Easier to grep ("draft" vs PrescriptionStatus.Draft).
 *   - No runtime cost.
 */

// ---------------------------------------------------------------------------
// Country & jurisdiction
// ---------------------------------------------------------------------------

export type CountryCode = "FR" | "LU";

export const ALL_COUNTRY_CODES: readonly CountryCode[] = ["FR", "LU"] as const;

/** Level 1–3 security tier for prescriptions. */
export type PrescriptionSecurityLevel =
  | "internal"
  | "mediloop_secured"
  | "official_national";

export type Jurisdiction = "FR" | "LU" | "EU_OTHER";

export type OfficialSubmissionStatus =
  | "not_applicable"
  | "pending"
  | "submitted"
  | "accepted"
  | "rejected"
  | "unavailable";

export type SecuredArtifactType =
  | "signed_pdf"
  | "verification_qr"
  | "canonical_payload"
  | "signature_manifest";

/** Recurring plan secured-refill behaviour (migration_096). */
export type SecuredRefillMode = "inherit" | "required" | "off";

// ---------------------------------------------------------------------------
// Prescription
// ---------------------------------------------------------------------------

export type PrescriptionType = "normal" | "secure";

export type PrescriptionRecurrenceType = "one_off" | "recurring";

export type PrescriberType =
  | "doctor"
  | "veterinarian"
  | "dentist"
  | "midwife"
  | "other";

export type PrescriptionStatus =
  | "draft"
  | "clinically_validated"
  | "signed"
  | "official_submission_pending"
  | "officially_submitted"
  | "official_submission_failed"
  | "sent_to_patient"
  | "sent_to_pharmacy"
  | "partially_fulfilled"
  | "fulfilled"
  | "cancelled"
  | "expired";

export const ALL_PRESCRIPTION_STATUSES: readonly PrescriptionStatus[] = [
  "draft",
  "clinically_validated",
  "signed",
  "official_submission_pending",
  "officially_submitted",
  "official_submission_failed",
  "sent_to_patient",
  "sent_to_pharmacy",
  "partially_fulfilled",
  "fulfilled",
  "cancelled",
  "expired",
] as const;

export type SecurePrescriptionControlStatus =
  | "not_secure"
  | "requires_strong_auth"
  | "requires_official_submission"
  | "requires_manual_review"
  | "approved_for_signing"
  | "blocked";

export type OfficialSystemStatus =
  | "not_submitted"
  | "submission_pending"
  | "submitted"
  | "submission_failed"
  | "cancelled_officially";

export type PrescriptionItemFulfilmentStatus =
  | "pending"
  | "selected"
  | "partially_dispensed"
  | "fully_dispensed"
  | "unavailable"
  | "transferred";

// ---------------------------------------------------------------------------
// Medication catalog & coding
// ---------------------------------------------------------------------------

export type MedicationCodeSystem =
  | "CIS"
  | "CIP"
  | "CIP13"
  | "ATC"
  | "UCD"
  | "LU_NATIONAL"
  | "internal";

export type MedicationAvailabilityStatus =
  | "in_stock"
  | "low_stock"
  | "out_of_stock"
  | "under_order"
  | "not_stocked_anymore"
  | "generic_available"
  | "requires_special_order"
  | "controlled_stock_requires_validation"
  | "unknown";

// ---------------------------------------------------------------------------
// Recurring prescription & refills
// ---------------------------------------------------------------------------

export type RecurringPlanCycleType = "days_supply" | "monthly" | "custom";

export type RecurringPlanStatus =
  | "active"
  | "paused"
  | "ended"
  | "cancelled";

export type RefillRequestStatus =
  | "pending_doctor_approval"
  | "approved"
  | "rejected"
  | "sent_to_pharmacy"
  | "cancelled"
  | "fulfilled";

/** Doctor review overlay on refill_requests (migration_105). */
export type RefillRequestReviewStatus =
  | "pending_review"
  | "follow_up_requested"
  | "manual_review_required"
  | "approved"
  | "rejected";

export const ALL_REFILL_REQUEST_REVIEW_STATUSES: readonly RefillRequestReviewStatus[] = [
  "pending_review",
  "follow_up_requested",
  "manual_review_required",
  "approved",
  "rejected",
] as const;

// ---------------------------------------------------------------------------
// Pharmacy stock & supplier
// ---------------------------------------------------------------------------

export type StockMovementType =
  | "initial_stock"
  | "supplier_order_received"
  | "reserved_for_order"
  | "reservation_released"
  | "sold"
  | "returned"
  | "expired"
  | "damaged"
  | "manual_adjustment";

export type SupplierOrderStatus =
  | "draft"
  | "submitted"
  | "acknowledged"
  | "shipped"
  | "partially_received"
  | "received"
  | "cancelled";

/** Open PO states used for under_order / pending restock detection. */
export const OPEN_SUPPLIER_ORDER_STATUSES_FOR_STOCK: readonly SupplierOrderStatus[] = [
  "draft",
  "submitted",
  "acknowledged",
  "shipped",
  "partially_received",
] as const;

export type ReorderProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "ordered";

// ---------------------------------------------------------------------------
// Pharmacy inbox & orders
// ---------------------------------------------------------------------------

/**
 * Pharmacy inbox lifecycle (Phase 2 PR 3 onward — replaces the
 * exploratory enum from migration_064). The pharmacy-side state of a
 * patient-routed prescription:
 *
 *   received  → patient routed the prescription here (initial state).
 *   accepted  → pharmacy took responsibility; prescription flips to
 *               `sent_to_pharmacy` in the same transaction.
 *   rejected  → pharmacy refused; prescription stays `signed` so the
 *               patient can re-route to a different pharmacy.
 *   preparing → (future PR) pharmacy is actively filling the order.
 *   ready     → (future PR) ready for pickup / delivery.
 *   dispensed → (future PR) handed to the patient.
 *   cancelled → (future PR) hard stop, e.g. prescriber cancelled the
 *               prescription after routing.
 */
export type PharmacyInboxStatus =
  | "received"
  | "accepted"
  | "rejected"
  | "preparing"
  | "ready"
  | "dispensed"
  | "cancelled";

export const ALL_PHARMACY_INBOX_STATUSES: readonly PharmacyInboxStatus[] = [
  "received",
  "accepted",
  "rejected",
  "preparing",
  "ready",
  "dispensed",
  "cancelled",
] as const;

export type PharmacyOrderStatus =
  | "draft"
  | "awaiting_patient_confirmation"
  | "awaiting_payment"
  | "paid"
  | "preparing"
  | "packaged"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "partially_delivered"
  | "cancelled";

export type PharmacyOrderItemStatus =
  | "selected"
  | "unavailable"
  | "ordered_from_supplier"
  | "substituted"
  /**
   * Phase 2 PR 5 — pharmacist explicitly deferred this line (e.g.
   * waiting for stock without placing a supplier order). Distinct
   * from `ordered_from_supplier`, which implies a concrete restock
   * commitment, and from `unavailable`, which is a hard refusal.
   */
  | "deferred"
  | "cancelled"
  | "dispensed";

export type OrderPreparationStatus =
  | "not_started"
  | "stock_checked"
  | "waiting_patient_substitution_choice"
  | "waiting_supplier_delivery"
  | "ready_for_payment"
  | "paid"
  | "preparing"
  | "packaged"
  | "ready_for_delivery"
  | "completed";

// ---------------------------------------------------------------------------
// Packaging & delivery
// ---------------------------------------------------------------------------

export type PackageStatus =
  | "created"
  | "items_verified"
  | "sealed"
  | "picked_up"
  | "delivered"
  | "returned";

export type DeliveryStatus =
  | "pending_assignment"
  | "assigned"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "failed"
  | "returned_to_pharmacy";

export type DeliveryRecipientType = "patient" | "trusted_person";

export type DeliveryFailureReason =
  | "patient_absent"
  | "qr_missing"
  | "address_issue"
  | "package_damaged"
  | "refused"
  | "other";

export type TemperatureRequirement =
  | "room_temperature"
  | "cold_chain"
  | "frozen"
  | "none";

// ---------------------------------------------------------------------------
// Domain events (used by the outbox)
// ---------------------------------------------------------------------------

export type DomainEventType =
  // Prescription
  | "prescription.draft_created"
  | "prescription.validated"
  | "prescription.signed"
  | "prescription.secured_created"
  | "prescription.secured_revoked"
  | "prescription.secured_superseded"
  | "prescription.routed_to_pharmacy"
  | "prescription.official_submission_pending"
  | "prescription.official_submission_succeeded"
  | "prescription.official_submission_failed"
  | "prescription.sent_to_patient"
  | "prescription.sent_to_pharmacy"
  | "prescription.cancelled"
  | "prescription.expired"
  // Pharmacy inbox lifecycle
  | "pharmacy.prescription_accepted"
  | "pharmacy.prescription_rejected"
  | "pharmacy.preparation_started"
  | "pharmacy.order_assembled"
  // Payment request side (Phase 2 PR 6a).
  | "order.payment_requested"
  | "order.payment_session_renewed"
  // Payment confirmation side (Phase 2 PR 6b — Stripe webhook lifecycle).
  // `order.paid` is the canonical "money received, stock finalized,
  // order may now move toward packaging" signal. `order.payment_failed`
  // covers expired-checkout, payment-intent failure, and any other
  // terminal not-going-to-be-paid transition; on this event the order
  // returns to a renewable awaiting_payment state with the reservation
  // released.
  | "order.paid"
  | "order.payment_failed"
  // Refill
  | "refill.estimate_calculated"
  // System sweep emits this once per due plan to drive doctor + patient
  // notifications. Phase 2 PR 10: replaces the earlier "request_created
  // + doctor_notified" pair for system-triggered reminders so the
  // doctor isn't pushed twice.
  | "refill.reminder_due"
  // Patient-initiated (or pharmacist-assisted) request creation.
  | "refill.request_created"
  // Deprecated by PR 10 — no longer emitted; kept for back-compat with
  // any in-flight outbox rows that pre-date the rename. Safe to remove
  // once the outbox has fully drained the older rows in production.
  | "refill.doctor_notified"
  | "refill.follow_up_requested"
  | "refill.approved"
  | "refill.rejected"
  | "refill.sent_to_pharmacy"
  | "refill.secured_artifact_created"
  | "refill.fulfilled"
  | "prescription.secured_refill_authorizations_invalidated"
  // Recurring plan lifecycle (Phase 2 PR 9 — prescriber-driven plans).
  | "recurring_plan.created"
  | "recurring_plan.paused"
  | "recurring_plan.resumed"
  | "recurring_plan.ended"
  | "recurring_plan.cancelled"
  // Adherence engine — Phase B (PR 12). All three events are
  // emitted to the outbox for audit + future-frontend subscription
  // but no notification handler is registered yet (Choice 3.A —
  // safe data path while we tune false positives).
  | "adherence.snapshot_created"
  | "adherence.severe_risk_detected"
  | "adherence.cycle_late"
  // Pharmacy
  | "pharmacy.prescription_received"
  | "pharmacy.prescription_viewed"
  | "pharmacy.preparation_started"
  | "pharmacy.stock_checked"
  | "pharmacy.generic_proposed"
  | "pharmacy.item_unavailable"
  | "pharmacy.order_basket_finalized"
  | "pharmacy.partial_fulfilment_created"
  // Shortage communication (PR1) + nearby stock finder (PR2)
  | "pharmacy.shortage_notification.sent"
  | "pharmacy.shortage_notification.acknowledged"
  | "pharmacy.nearby_stock_lookup_performed"
  | "pharmacy.transfer_request.confirmed_by_patient"
  | "pharmacy.transfer_request.sent_to_target_pharmacy"
  | "pharmacy.transfer_request.accepted"
  | "pharmacy.transfer_request.rejected"
  // Stock
  | "stock.item_added"
  | "stock.item_reserved"
  | "stock.reservation_released"
  | "stock.item_sold"
  | "stock.low_stock_detected"
  | "stock.reorder_proposed"
  | "stock.reorder_proposal_approved"
  | "stock.reorder_proposal_rejected"
  | "stock.supplier_order_created"
  | "stock.supplier_order_submitted"
  | "stock.supplier_order_acknowledged"
  | "stock.supplier_order_shipped"
  | "stock.supplier_order_delivered"
  | "stock.supplier_order_cancelled"
  | "stock.supplier_order_received"
  | "supplier_catalog.imported"
  | "supplier_catalog.item_upserted"
  | "supplier_marketplace.stock_synced"
  | "supplier_marketplace.low_stock_detected"
  // Marketplace checkout (PR-9 — Stripe webhook paid lifecycle)
  | "marketplace_order.paid"
  // Order
  | "order.created"
  | "order.awaiting_patient_confirmation"
  | "order.awaiting_payment"
  | "order.paid"
  | "order.cancelled"
  | "order.partially_fulfilled"
  | "order.completed"
  // Packaging & delivery
  | "package.created"
  | "package.sealed"
  | "delivery.created"
  | "delivery.qr_generated"
  | "delivery.provider_assigned"
  | "delivery.picked_up"
  // PR 8 driver-scan terminology: pickup IS the start of transit.
  // Both event names share the same lifecycle slot; PR 8 emits
  // delivery.started, older spec entries retained for backward
  // compatibility with planning docs.
  | "delivery.started"
  | "delivery.in_transit"
  | "delivery.qr_verified"
  | "delivery.completed"
  | "delivery.failed"
  | "delivery.returned_to_pharmacy"
  // Medication catalog (platform reference data — Phase 2 PR 3 FHIR mirror)
  | "medication.catalog.created"
  | "medication.catalog.updated"
  | "medication.catalog.deactivated"
  // Patient-uploaded prescription documents (PR C)
  | "prescription.doctor_attested"
  | "prescription.doctor_attestation_declined"
  | "prescription.document_attested_artifact_requested"
  | "prescription.document_attested_artifact_ready"
  | "prescription.document_attested_artifact_failed";

/**
 * Aggregate types referenced by domain events. Keep aligned with the table
 * names we'll add in the upcoming Phase 1 PRs.
 */
export type DomainAggregateType =
  | "prescription"
  | "prescription_item"
  | "recurring_plan"
  | "refill_request"
  | "pharmacy_inbox_item"
  | "pharmacy_order"
  | "pharmacy_order_item"
  | "stock_item"
  | "reorder_proposal"
  | "supplier_order"
  | "b2b_supplier_product"
  | "supplier_marketplace_listing"
  | "package"
  | "delivery"
  | "medication_catalog"
  | "pharmacy_shortage_notification"
  | "pharmacy_shortage_transfer_request"
  | "prescription_document"
  | "marketplace_order";
