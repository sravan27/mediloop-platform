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

export interface PharmacyStockItem {
  id: string;
  pharmacyTenantId: string;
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

// ---------------------------------------------------------------------------
// Pharmacy inbox
// ---------------------------------------------------------------------------

export interface PharmacyInboxItem {
  id: string;
  prescriptionId: string;
  pharmacyTenantId: string;
  sentByUserId: string;
  status: PharmacyInboxStatus;
  createdAt: string;
  viewedAt: string | null;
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
  createdAt: string;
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
  receivedAt: string | null;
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
  createdAt: string;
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
