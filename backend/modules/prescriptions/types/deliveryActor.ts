/** Actor for delivery operational workspace routes. */

export interface DeliveryActor {
  userId: string;
  role: string;
  deliveryTenantId: string;
  deliveryProviderId: string;
  membershipId: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}
