/**
 * Delivery governance DTOs — onboarding, policy, couriers, SLA, handover.
 * Logistics-only; no clinical fields.
 */

export type DeliveryProviderOnboardingStatus =
  | "pending"
  | "active"
  | "suspended";

export type DeliveryCourierRosterStatus =
  | "active"
  | "suspended"
  | "terminated";

export type DeliveryServiceLevel =
  | "express_4h"
  | "same_day"
  | "standard_24h"
  | "scheduled";

export type DeliverySlaStatus = "on_track" | "at_risk" | "breached";

export interface DeliveryWorkspaceProfile {
  deliveryProviderId: string;
  legalName: string;
  tradingName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  businessRegistrationNumber: string | null;
  operatingCountries: string[];
  serviceAreas: string[];
  onboardingStatus: DeliveryProviderOnboardingStatus;
  policyVersion: string | null;
  policyAcceptedAt: string | null;
  policyAcknowledgementRequired: boolean;
  currentPolicyVersion: string;
}

export interface DeliveryCourierListItem {
  userId: string;
  displayName: string;
  phone: string | null;
  status: DeliveryCourierRosterStatus;
  membershipRole: string;
  handlingAcknowledged: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddDeliveryCourierBody {
  email: string;
  displayName: string;
  phone?: string | null;
}

export interface UpdateDeliveryCourierBody {
  displayName?: string;
  phone?: string | null;
  status?: DeliveryCourierRosterStatus;
}

export interface DeliveryAssignmentSnapshot {
  courierUserId: string | null;
  courierDisplayName: string | null;
  assignmentConfirmed: boolean;
  assignedAt: string | null;
}

export interface DeliverySlaSnapshot {
  serviceLevel: DeliveryServiceLevel | null;
  promisedBy: string | null;
  slaStatus: DeliverySlaStatus | null;
  slaAcceptedAt: string | null;
}

export interface PharmacyCourierHandoverStatus {
  canHandOverToCourier: boolean;
  warningMessage: string | null;
  courierDisplayName: string | null;
  assignmentConfirmed: boolean;
  courierAuthenticated: boolean;
  slaStatus: DeliverySlaStatus | null;
}
