import type {
  MedicationAvailabilityStatus,
  MedicationCodeSystem,
  PharmacyInboxStatus,
  PharmacyOrderItemStatus,
  PharmacyOrderStatus,
  ReorderProposalStatus,
  StockMovementType,
  SupplierOrderStatus,
} from "./statuses.ts";

// ---------------------------------------------------------------------------
// Pharmacy stock
// ---------------------------------------------------------------------------

/** Read-only inventory list row (`GET /api/pharmacy/stock`). */
export interface PharmacyStockListItem {
  id: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  /** Set when stock row is linked to platform medication_catalog. */
  medicationCatalogId: string | null;
  catalogDisplayName: string | null;
  batchNumber: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  reorderThreshold: number;
  availabilityStatus: MedicationAvailabilityStatus;
  /** True when `quantityAvailable <= reorderThreshold` and not discontinued. */
  isLowStock: boolean;
  hasPendingSupplierOrder: boolean;
  expectedRestockDate: string | null;
  lastMovementAt: string | null;
  expiryDate: string | null;
  /** From linked medication_catalog when present. */
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
  isMarketplaceEligible: boolean;
  hasMarketplaceListing: boolean;
  isParapharmacy: boolean;
}

export interface PharmacyStockItem {
  id: string;
  pharmacyTenantId: string;
  medicationCatalogId: string | null;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  activeSubstance: string | null;
  genericGroupCode: string | null;
  quantityAvailable: number;
  quantityReserved: number;
  reorderThreshold: number;
  reorderQuantity: number;
  availabilityStatus: MedicationAvailabilityStatus;
  supplierReference: string | null;
  expiryDate: string | null;
  batchNumber: string | null;
  unitCost: number | null;
  salePrice: number | null;
  reimbursementRate: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  movementType: StockMovementType;
  /** Signed delta. Positive = additions, negative = removals/reservations. */
  quantityDelta: number;
  reason: string;
  relatedOrderId: string | null;
  relatedSupplierOrderId: string | null;
  actorUserId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

/** Manual stock adjustment kinds (`POST .../adjust`). */
export type PharmacyStockAdjustKind =
  | "correction"
  | "damaged"
  | "lost"
  | "expired"
  | "received"
  | "reservation_release";

export interface AdjustPharmacyStockBody {
  kind: PharmacyStockAdjustKind;
  /** Signed delta applied to `quantity_available` (correction only). */
  quantityDelta?: number;
  /** Positive units for damaged / lost / expired / received / reservation_release. */
  quantity?: number;
  /** Required operational note (pharmacist accountability). */
  note: string;
}

export interface PharmacyStockAdjustResult {
  stockItem: PharmacyStockItem;
  movement: StockMovement;
  quantitiesBefore: {
    quantityAvailable: number;
    quantityReserved: number;
  };
  quantitiesAfter: {
    quantityAvailable: number;
    quantityReserved: number;
  };
}

/** Summary of the catalog row used for stock create/link (pharmacy-internal). */
export interface MedicationCatalogStockSummary {
  medicationCatalogId: string;
  code: string;
  codeSystem: MedicationCodeSystem;
  normalizedDisplayName: string;
  sourceSystem: string | null;
  prescriptionRequired: boolean;
  securedPrescriptionRequired: boolean;
  controlledSubstanceFlag: boolean;
}

/** POST /api/pharmacy/stock/from-medication-catalog */
export interface CreateStockFromMedicationCatalogBody {
  medicationCatalogId?: string;
  code?: string;
  codeSystem?: string;
  quantityAvailable: number;
  quantityReserved?: number;
  reorderThreshold?: number;
  salePrice?: number | null;
  batchNumber?: string | null;
  expiryDate?: string | null;
  supplierReference?: string | null;
  locationCode?: string | null;
  /** Pharmacist confirmed loading expired lot into private stock. */
  allowExpiredBatch?: boolean;
}

/** POST /api/pharmacy/stock/:stockItemId/link-medication-catalog */
export interface LinkStockToMedicationCatalogBody {
  medicationCatalogId?: string;
  code?: string;
  codeSystem?: string;
}

export interface CreateStockFromMedicationCatalogResult {
  stockItem: PharmacyStockItem;
  movement: StockMovement;
  catalog: MedicationCatalogStockSummary;
  warnings: string[];
}

export interface LinkStockToMedicationCatalogResult {
  stockItem: PharmacyStockItem;
  catalog: MedicationCatalogStockSummary;
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Pharmacy inbox (Phase 2 PR 3 — patient-controlled routing)
// ---------------------------------------------------------------------------

/**
 * Mirrors `pharmacy_prescription_inbox` (migration_064 + migration_077).
 *
 * One row per (prescription, pharmacy) pair. The patient creates it via
 * `POST /api/prescriptions/:id/route-to-pharmacy`; the pharmacy
 * transitions it via accept / reject. Multi-pharmacy routing on
 * rejection is allowed (a new row is inserted); routing to a second
 * pharmacy once one has accepted is blocked at the service layer.
 */
export interface PharmacyInboxItem {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  /** The user who pushed the prescription here. Always the patient
   *  for the PR 3 routing flow; preserved for legacy "prescriber
   *  pushes to pharmacy" payloads. */
  sentByUserId: string;
  /** Acting membership when the routing was created (Option C). Null
   *  for legacy / pre-PR-3 rows. */
  routedByMembershipId: string | null;
  /** Denormalised from `prescriptions.patient_id` at routing time so
   *  pharmacy reads can filter by patient without joining. */
  patientId: string | null;
  status: PharmacyInboxStatus;
  /** When the row was created (= when the patient routed it here). */
  createdAt: string;
  /** Legacy column kept for backward compatibility — when the row was
   *  first opened in the pharmacy UI. PR 3 doesn't write this. */
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByMembershipId: string | null;
  rejectedAt: string | null;
  rejectedByMembershipId: string | null;
  rejectionReason: string | null;
  /** Phase 2 PR 4 — stamped on `accepted -> preparing`. */
  preparationStartedAt: string | null;
  /** Phase 2 PR 4 — acting pharmacist membership at preparation-start. */
  preparationStartedByMembershipId: string | null;
  /** Set when this inbox row was created from an approved refill (migration_083). */
  refillRequestId: string | null;
  /** How this inbox row was created (migration_122). */
  inboxSource: "patient_routing" | "refill" | "shortage_transfer";
  /** Linked patient-confirmed transfer request when inboxSource is shortage_transfer. */
  shortageTransferRequestId: string | null;
  updatedAt: string;
}

/** Minimal upload-trust summary for pharmacy inbox list rows. */
export interface PharmacyInboxUploadTrustSummary {
  trustStatus: string;
  doctorAttestationStatus: "attested" | "declined" | "pending" | null;
}

/** Inbox list row enriched with upload-trust attestation context. */
export interface PharmacyInboxListItem extends PharmacyInboxItem {
  uploadTrustSummary: PharmacyInboxUploadTrustSummary | null;
  patientDisplayName: string | null;
}

/**
 * Request body for `POST /api/prescriptions/:id/route-to-pharmacy`.
 * Both fields optional — `pharmacyTenantId` overrides the patient's
 * default for this one routing; no body falls back to
 * `auth.users.preferred_pharmacy_tenant_id`.
 */
export interface RouteToPharmacyBody {
  pharmacyTenantId?: string | null;
}

/**
 * Service-layer command shape: the routing service builds this from
 * the actor + body + patient preferences and hands it to the inbox
 * repository.
 */
export interface CreatePharmacyInboxInput {
  prescriptionId: string;
  pharmacyTenantId: string;
  patientId: string;
  routedByUserId: string;
  routedByMembershipId: string | null;
  inboxSource?: "patient_routing" | "refill" | "shortage_transfer";
  shortageTransferRequestId?: string | null;
}

/**
 * Body for `POST /api/pharmacy/prescriptions/:id/reject`. Reason is
 * optional in this PR — future enhancement can require a structured
 * reason code from an enum.
 */
export interface RejectPharmacyInboxBody {
  reason?: string | null;
}

// ---------------------------------------------------------------------------
// Pharmacy orders
// ---------------------------------------------------------------------------

export interface PharmacyOrder {
  id: string;
  prescriptionId: string;
  refillRequestId: string | null;
  /** Option C `professional_tenant_id` for the pharmacy side. */
  pharmacyTenantId: string;
  /**
   * Acting pharmacist membership (Option C `created_by_membership_id`).
   * Nullable for legacy / system-generated orders.
   */
  createdByMembershipId: string | null;
  patientId: string;
  status: PharmacyOrderStatus;
  partialOrderReason: string | null;
  paymentId: string | null;
  totalAmount: number | null;
  reimbursedAmount: number | null;
  patientDueAmount: number | null;
  currencyCode: string;
  /** Phase 2 PR 5 — stamped on every basket save (idempotent). */
  assembledAt: string | null;
  /** Phase 2 PR 5 — acting pharmacist at last basket save. */
  assembledByMembershipId: string | null;
  /** Phase 2 PR 6a — stamped on draft -> awaiting_payment. */
  lockedForPaymentAt: string | null;
  /** Phase 2 PR 6a — acting pharmacist at lock time. */
  lockedByMembershipId: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface PharmacyOrderItem {
  id: string;
  orderId: string;
  prescriptionItemId: string;
  stockItemId: string | null;
  dispensedMedicationCode: string;
  dispensedMedicationName: string;
  isGenericSubstitution: boolean;
  quantity: number;
  unitPrice: number | null;
  reimbursementRate: number | null;
  status: PharmacyOrderItemStatus;
  unavailableReason: string | null;
  /** Phase 2 PR 5 — recorded patient intent on this line. */
  patientChoice: PatientChoice | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Basket / order assembly (Phase 2 PR 5)
// ---------------------------------------------------------------------------

/**
 * Pharmacist's dispense decision for a single prescription line.
 *
 *   exact       — dispense the exact medication the prescriber wrote.
 *                 Quantity can be < prescribed for partial fulfilment.
 *   generic     — dispense a generic of the same group (requires
 *                 stockItemId so we can verify the SKU + group match).
 *                 Quantity can be < prescribed for partial fulfilment.
 *   unavailable — pharmacy cannot fulfil this line at all (qty = 0).
 *   deferred    — pharmacy will revisit later (qty = 0). Distinct
 *                 from `unavailable`: not a hard refusal, just held
 *                 back (e.g. waiting on stock the pharmacist hopes
 *                 to receive soon without yet placing a supplier
 *                 order).
 */
export type FulfilmentKind =
  | "exact"
  | "generic"
  | "unavailable"
  | "deferred";

export const ALL_FULFILMENT_KINDS: readonly FulfilmentKind[] = [
  "exact",
  "generic",
  "unavailable",
  "deferred",
] as const;

/**
 * Recorded patient intent on a basket line. Orthogonal to
 * `FulfilmentKind`:
 *
 *   accepted_generic                       — patient accepted the
 *                                            pharmacist's generic
 *                                            substitution (paired
 *                                            with kind=generic).
 *   refused_generic                        — patient refused; line
 *                                            ends up kind=unavailable.
 *   wants_later_delivery                   — patient prefers to wait
 *                                            for full / restock
 *                                            (paired with deferred /
 *                                            unavailable / partial).
 *   transfer_remaining_to_other_pharmacy   — patient wants the
 *                                            shortfall routed to a
 *                                            different pharmacy. PR 5
 *                                            only RECORDS this
 *                                            intent; the actual
 *                                            re-route uses the
 *                                            existing routing flow.
 *
 * `null` means no patient interaction was needed (typical case for
 * `kind=exact` with the full prescribed quantity).
 */
export type PatientChoice =
  | "accepted_generic"
  | "refused_generic"
  | "wants_later_delivery"
  | "transfer_remaining_to_other_pharmacy";

export const ALL_PATIENT_CHOICES: readonly PatientChoice[] = [
  "accepted_generic",
  "refused_generic",
  "wants_later_delivery",
  "transfer_remaining_to_other_pharmacy",
] as const;

/**
 * Raw input line shape — the request body parses straight into this
 * before validation. All fields except `prescriptionItemId` and
 * `fulfilmentKind` are optional; the validator enforces the
 * per-kind constraints (see backend/.../services/orderAssemblyValidator.ts).
 */
export interface AssembleOrderInputLine {
  prescriptionItemId: string;
  fulfilmentKind: FulfilmentKind;
  /** Defaults to 0 for unavailable / deferred; required > 0 for
   *  exact / generic. Never > the prescribed quantity. */
  quantity?: number;
  /** Required for kind=generic. Validated to belong to this pharmacy
   *  AND share the prescription line's `genericGroupCode`. */
  stockItemId?: string | null;
  /** Defaults to the prescription item's medication code when kind
   *  is `exact`; required when kind=generic (looked up via stockItemId). */
  dispensedMedicationCode?: string | null;
  dispensedMedicationName?: string | null;
  unitPrice?: number | null;
  reimbursementRate?: number | null;
  unavailableReason?: string | null;
  patientChoice?: PatientChoice | null;
}

export interface AssembleOrderInput {
  /** Full snapshot of every prescription line. PR 5 enforces
   *  "every prescription_item_id present" — partial submissions
   *  surface as 400 missing_prescription_items. */
  items: AssembleOrderInputLine[];
}

/**
 * Normalised, fully-resolved line ready to be UPSERTed. Produced by
 * `validateAssembleInput`. Carries explicit nulls for fields the
 * input left blank, plus the computed `pharmacy_order_items.status`
 * derived from `fulfilmentKind`.
 */
export interface NormalisedOrderLine {
  prescriptionItemId: string;
  fulfilmentKind: FulfilmentKind;
  quantity: number;
  stockItemId: string | null;
  dispensedMedicationCode: string;
  dispensedMedicationName: string;
  isGenericSubstitution: boolean;
  status: PharmacyOrderItemStatus;
  unavailableReason: string | null;
  patientChoice: PatientChoice | null;
  unitPrice: number | null;
  reimbursementRate: number | null;
}

/**
 * Top-level response shape for both `POST assemble-order` and
 * `GET order`. Bundles the order + items + a per-line "did this
 * fulfilment match what the pharmacy actually had?" flag so the UI
 * can surface "this generic is no longer in stock" warnings when
 * the basket is opened a second time.
 */
export interface AssembledOrderSummary {
  order: PharmacyOrder;
  items: PharmacyOrderItem[];
  /** Roll-up counts surfaced for both UI and the outbox payload. */
  kindCounts: Record<FulfilmentKind, number>;
  patientChoiceCounts: Record<PatientChoice, number>;
}

// ---------------------------------------------------------------------------
// Supplier orders & reorder proposals
// ---------------------------------------------------------------------------

export interface SupplierOrder {
  id: string;
  pharmacyTenantId: string;
  supplierId: string | null;
  status: SupplierOrderStatus;
  expectedDeliveryDate: string | null;
  createdByUserId: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  shippedAt: string | null;
  shipmentCarrier: string | null;
  shipmentTrackingNumber: string | null;
  receivedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
}

export interface SupplierOrderItem {
  id: string;
  supplierOrderId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number | null;
  expectedDeliveryDate: string | null;
  b2bSupplierProductId: string | null;
  supplierSku: string | null;
  packSize: number | null;
  currency: string | null;
  regulatoryType: string | null;
  createdAt: string;
}

export interface ReorderProposal {
  id: string;
  pharmacyTenantId: string;
  stockItemId: string;
  suggestedQuantity: number;
  reason: string;
  status: ReorderProposalStatus;
  approvedByUserId: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  resultingSupplierOrderId: string | null;
  b2bSupplierProductId: string | null;
  createdAt: string;
}

/** Linked B2B catalogue row (no PHI). */
export interface ReorderProposalCatalogLink {
  productId: string;
  supplierTenantId: string;
  supplierLegalName: string;
  supplierTradingName: string | null;
  supplierSku: string;
  displayName: string;
  unitPrice: string;
  currency: string;
  packSize: number;
  regulatoryType: string;
}

/** List row — proposal joined to stock item medication labels. */
export interface ReorderProposalListItem extends ReorderProposal {
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  linkedCatalogProduct: ReorderProposalCatalogLink | null;
}

export interface SupplierOrderListItem {
  id: string;
  pharmacyTenantId: string;
  supplierId: string | null;
  status: SupplierOrderStatus;
  expectedDeliveryDate: string | null;
  createdByUserId: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  lineCount: number;
}

export interface SupplierOrderActors {
  createdByUserId: string;
  submittedByUserId: string | null;
  receivedByUserId: string | null;
}

/** Read-only stock ledger rows tied to supplier receive events. */
export interface SupplierOrderStockReceipt {
  movementId: string;
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  quantityReceived: number;
  actorUserId: string | null;
  receivedAt: string;
}

export interface SupplierOrderDetail {
  order: SupplierOrder;
  items: SupplierOrderItem[];
  actors: SupplierOrderActors;
  stockReceipts: SupplierOrderStockReceipt[];
}

export interface ApproveReorderProposalBody {
  /** Optional override; defaults to proposal.suggestedQuantity. */
  quantity?: number;
  notes?: string;
  expectedDeliveryDate?: string;
}

export interface RejectReorderProposalBody {
  rejectionReason: string;
}

export interface CreateSupplierOrderLineInput {
  b2bSupplierProductId?: string | null;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  quantityOrdered: number;
  unitCost?: number;
  expectedDeliveryDate?: string;
}

export interface ReceiveSupplierOrderLineInput {
  orderItemId: string;
  /** Units received in this receipt; defaults to remaining on the line. */
  quantityReceived?: number;
}

export interface ReceiveSupplierOrderBody {
  /** Per-line quantities; omit to receive all remaining units on every line. */
  lines?: ReceiveSupplierOrderLineInput[];
}

export interface SupplierOrderStockImpact {
  orderItemId: string;
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  quantityReceived: number;
  quantityAvailableBefore: number;
  quantityAvailableAfter: number;
}

export interface ReceiveSupplierOrderResult {
  order: SupplierOrder;
  items: SupplierOrderItem[];
  stockImpacts: SupplierOrderStockImpact[];
}

export interface CreateSupplierOrderBody {
  supplierId?: string;
  notes?: string;
  expectedDeliveryDate?: string;
  items: CreateSupplierOrderLineInput[];
}

// ---------------------------------------------------------------------------
// Availability check (DTO returned from the pharmacy stock service)
// ---------------------------------------------------------------------------

export interface GenericMedicationOption {
  stockItemId: string;
  medicationCode: string;
  medicationName: string;
  activeSubstance: string | null;
  availableQuantity: number;
  unitPrice: number | null;
  reimbursementRate: number | null;
}

export interface MedicationStockAvailability {
  prescriptionItemId: string;
  requestedMedicationCode: string;
  requestedMedicationName: string;
  availabilityStatus: MedicationAvailabilityStatus;
  availableQuantity: number;
  requestedQuantity: number;
  expectedRestockDate: string | null;
  reason: string | null;
  genericOptions: GenericMedicationOption[];
}

// ---------------------------------------------------------------------------
// Pharmacy preparation (Phase 2 PR 4)
//
// The "preparation" is the read-only step the pharmacist takes between
// `accepted` and basket assembly: they open the prescription, the
// pharmacy looks up each item against current stock, and surfaces
// per-item availability tags (+ generic alternatives where relevant).
//
// Tags exposed at the API boundary are the seven values the product
// spec defines. They are deliberately a *separate* enum from
// `MedicationAvailabilityStatus` (which lives on `pharmacy_stock_items`
// rows): the stock-row enum describes the long-lived inventory state
// of a single SKU, while `PreparationAvailabilityTag` describes the
// derived state of a single prescription line against the pharmacy's
// current stock + supplier-order backlog.
// ---------------------------------------------------------------------------

/**
 * Wire-format availability tag. See `computeItemAvailability` for the
 * rules that map (prescribed qty, on-hand qty, reorder threshold,
 * pending supplier orders, discontinued flag, generic alternatives)
 * onto these tags.
 */
export type PreparationAvailabilityTag =
  | "in_stock"
  | "low_stock"
  | "partially_available"
  | "out_of_stock"
  | "under_order"
  | "discontinued_or_unavailable"
  | "generic_available";

export const ALL_PREPARATION_AVAILABILITY_TAGS: readonly PreparationAvailabilityTag[] =
  [
    "in_stock",
    "low_stock",
    "partially_available",
    "out_of_stock",
    "under_order",
    "discontinued_or_unavailable",
    "generic_available",
  ] as const;

/**
 * The five tags that act as an item's *primary* state — exactly one
 * applies per prescription line. `generic_available` is modelled as
 * an orthogonal flag (it can co-occur with any of these), and
 * `under_order` is a refinement of `out_of_stock` (we surface it
 * instead of `out_of_stock` when there is a pending supplier order).
 *
 * `low_stock` semantics: the pharmacy has enough to dispense the
 * prescribed quantity, but the on-hand qty after dispense would
 * drop below the SKU's `reorder_threshold`. Distinct from
 * `partially_available`, which means we can only fulfil part of the
 * prescribed quantity.
 */
export type PreparationPrimaryTag =
  | "in_stock"
  | "low_stock"
  | "partially_available"
  | "out_of_stock"
  | "under_order"
  | "discontinued_or_unavailable";

/**
 * Snapshot of a single stock row's relevant fields at preparation
 * time. We surface only what the pharmacist UI needs — no batch
 * tracking, no reserved counts. The full `PharmacyStockItem` row
 * stays internal.
 */
export interface PreparationExactStock {
  stockItemId: string;
  quantityAvailable: number;
  reorderThreshold: number;
  expiryDate: string | null;
  unitCost: number | null;
  salePrice: number | null;
  reimbursementRate: number | null;
}

/**
 * Generic alternative for a single prescription line. Always
 * surfaced when at least one generic is in stock, regardless of the
 * exact-medication availability — gives the pharmacist a substitution
 * option in one place.
 */
export interface PreparationGenericAlternative {
  stockItemId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  activeSubstance: string | null;
  quantityAvailable: number;
  unitCost: number | null;
  salePrice: number | null;
  reimbursementRate: number | null;
}

/**
 * Per-prescription-line availability — the heart of the preparation
 * response. `primaryTag` is one of the six mutually-exclusive states;
 * `tags` is the de-normalised superset (primary + flags) the UI
 * renders as chips.
 */
/** How the pharmacy matched stock for a prescription line. */
export type PreparationStockMatchSource =
  | "medication_catalog"
  | "manual_stock"
  | "unavailable";

export interface PreparationItemAvailability {
  prescriptionItemId: string;
  medicationCode: string;
  medicationCodeSystem: MedicationCodeSystem;
  medicationName: string;
  prescribedQuantity: number;
  /** Human-readable posology for pharmacist preparation (structured + legacy). */
  dosageSummary: string;

  primaryTag: PreparationPrimaryTag;
  tags: PreparationAvailabilityTag[];

  hasGenericAlternative: boolean;
  hasPendingSupplierOrder: boolean;

  /** Catalog-linked stock row, manual stock row, or no match. */
  stockMatchSource: PreparationStockMatchSource;
  /** True when the matched batch expiry is before today (pharmacy warning). */
  batchExpired: boolean;

  exactStock: PreparationExactStock | null;
  genericAlternatives: PreparationGenericAlternative[];

  /** Earliest expected restock date across pending supplier-order
   *  lines for this medication. Null when no supplier order is
   *  pending or none of them carry an expected_delivery_date. */
  expectedRestockDate: string | null;
}

/**
 * Top-level shape returned by both `POST start-preparation` and
 * `GET preparation`. The inbox row + prescription are bundled so
 * the pharmacist UI can render the order in one round-trip.
 *
 * `overallStatus`:
 *   ready_to_assemble — every line is `in_stock` (or `low_stock`,
 *     which still means we can dispense the prescribed quantity).
 *   needs_attention   — at least one line is `partially_available`,
 *     `out_of_stock`, `under_order`, or `discontinued_or_unavailable`.
 */
export interface PreparationSummary {
  inbox: PharmacyInboxItem;
  /** Compact prescription view — the routes that consume this DTO
   *  surface the full Prescription via getById; here we keep just
   *  what the preparation UI needs to render the header. */
  prescription: {
    id: string;
    patientId: string;
    professionalTenantId: string;
    countryCode: string;
    prescriberType: string;
    prescriptionType: string;
    signedAt: string | null;
    status: string;
    prescriptionSecurityLevel: string;
  };
  preparationStartedAt: string;
  preparationStartedByMembershipId: string | null;
  items: PreparationItemAvailability[];
  overallStatus: "ready_to_assemble" | "needs_attention";
  /** Present when inbox row is linked to a refill with secured metadata. */
  securedRefill: PreparationSecuredRefillInfo | null;
  /** Patient-uploaded document trust (informational; null when none linked). */
  uploadedDocumentTrust: PreparationUploadedDocumentTrust | null;
}

export interface PreparationSecuredRefillInfo {
  refillRequestId: string;
  securedArtifactId: string | null;
  artifactLifecycleStatus:
    | "valid"
    | "revoked"
    | "superseded"
    | "expired"
    | "unavailable";
}

/** Informational trust summary for a patient-uploaded prescription document. */
export interface PreparationUploadedDocumentTrust {
  documentId: string;
  /** Whether the document FK or latest patient upload was used. */
  linkSource: "prescription" | "patient_latest";
  trustStatus: string;
  ocrStatus: string;
  mimeType: string;
  uploadedAt: string;
  originalFileUrl: string;
  pharmacyReviewed: boolean;
  doctorAttestation: {
    status: string;
    attestedAt: string | null;
    declinedAt: string | null;
  } | null;
  ocrExtract: {
    doctorName: string | null;
  } | null;
}
