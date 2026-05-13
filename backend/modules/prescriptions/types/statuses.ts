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
  | "partially_received"
  | "received"
  | "cancelled";

export type ReorderProposalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "ordered";

// ---------------------------------------------------------------------------
// Pharmacy inbox & orders
// ---------------------------------------------------------------------------

export type PharmacyInboxStatus =
  | "new"
  | "viewed"
  | "preparing"
  | "waiting_patient_choice"
  | "partially_fulfilled"
  | "fulfilled"
  | "cancelled"
  | "transferred";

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
  | "prescription.official_submission_pending"
  | "prescription.official_submission_succeeded"
  | "prescription.official_submission_failed"
  | "prescription.sent_to_patient"
  | "prescription.sent_to_pharmacy"
  | "prescription.cancelled"
  | "prescription.expired"
  // Refill
  | "refill.estimate_calculated"
  | "refill.request_created"
  | "refill.doctor_notified"
  | "refill.approved"
  | "refill.rejected"
  | "refill.sent_to_pharmacy"
  | "refill.fulfilled"
  // Pharmacy
  | "pharmacy.prescription_received"
  | "pharmacy.prescription_viewed"
  | "pharmacy.preparation_started"
  | "pharmacy.stock_checked"
  | "pharmacy.generic_proposed"
  | "pharmacy.item_unavailable"
  | "pharmacy.order_basket_finalized"
  | "pharmacy.partial_fulfilment_created"
  // Stock
  | "stock.item_added"
  | "stock.item_reserved"
  | "stock.reservation_released"
  | "stock.item_sold"
  | "stock.low_stock_detected"
  | "stock.reorder_proposed"
  | "stock.supplier_order_created"
  | "stock.supplier_order_received"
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
  | "delivery.in_transit"
  | "delivery.qr_verified"
  | "delivery.completed"
  | "delivery.failed"
  | "delivery.returned_to_pharmacy";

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
  | "supplier_order"
  | "package"
  | "delivery";
