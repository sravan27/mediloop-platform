import { Application, Router, Context } from "oak";
import { authRoutes } from "./modules/auth/routes/auth.ts";
import { oauthRoutes } from "./modules/auth/routes/oauth.ts";
import { oauthPublicAppSsoRoutes } from "./modules/auth/routes/oauthPublicAppSso.ts";
import { luxtrustRoutes } from "./modules/auth/routes/luxtrust.ts";
import { docaposteSignaturitRoutes } from "./modules/auth/routes/docaposteSignaturit.ts";
import { tokenRoutes } from "./modules/auth/routes/tokenManagement.ts";
import { tokenRotationRoutes } from "./modules/auth/routes/tokenRotation.ts";
import { domainVerificationRoutes } from "./modules/auth/routes/domainVerification.ts";
import { config } from "./shared/config/env.ts";
import { logJitsiStartup } from "./shared/config/logJitsiStartup.ts";
import { logStripePaymentEnvValidation } from "./modules/payments/services/stripePaymentEnv.ts";
import { authMiddleware } from "./modules/auth/middleware/authMiddleware.ts";
import { activeContextMiddleware } from "./modules/auth/middleware/activeContextMiddleware.ts";
import { tokenBlacklistMiddleware } from "./shared/middleware/tokenBlacklistMiddleware.ts";
import { oakCors } from "https://deno.land/x/cors@v1.2.2/mod.ts";
import emailTemplateRoutes from "./shared/routes/emailTemplates.ts";
import { invitationRoutes } from "./modules/auth/routes/invitation.ts";
import loginEmailRoutes from "./shared/routes/loginEmails.ts";
import { passwordResetRoutes } from "./modules/auth/routes/passwordReset.ts";
import { accountManagementRoutes } from "./modules/auth/routes/accountManagement.ts";
import { tokenRotationService } from "./modules/auth/services/tokenRotationService.ts";
import { lowStockDetectionService } from "./modules/prescriptions/services/lowStockDetectionService.ts";
import { refillSchedulingReminderSweepService } from "./modules/prescriptions/services/refillSchedulingReminderSweepService.ts";
import { isRefillReminderSweepEnabled } from "./modules/prescriptions/config/refillReminderSweepConfig.ts";
import { isMarketplaceSubscriptionSweepEnabled } from "./modules/marketplace/config/marketplaceSubscriptionSweepConfig.ts";
import webhookRouter from "./modules/payments/routes/webhooks.ts";
import subscriptionRouter from "./modules/payments/routes/subscriptions.ts";
import { patientPaymentMethodsRoutes } from "./modules/payments/routes/patientPaymentMethods.ts";
import { stripeConnectBillingRoutes } from "./modules/payments/routes/stripeConnectBilling.ts";
import { stripeConnectWebhookRoutes } from "./modules/payments/routes/stripeConnectWebhook.ts";
import { reconciliationReportRoutes } from "./modules/payments/routes/reconciliationReports.ts";
import { reconciliationReportService } from "./modules/payments/services/reconciliationReportService.ts";
import { nationalBillingRoutes } from "./modules/integrations/national-billing/routes/nationalBilling.ts";
import notificationRouter from "./modules/notifications/routes/notifications.ts";
import { notificationPreferencesRoutes } from "./modules/notifications/routes/notificationPreferences.ts";
import {
  createWebSocketHandler,
  sendNotificationToUser,
} from "./modules/notifications/websocket/notificationHandler.ts";
import { wearablesRoutes } from "./modules/wearables/routes/wearables.ts";
import {
  clinicalRoutes,
  servePlatformClinicalStats,
} from "./modules/clinical/routes/clinical.ts";
import { referralLetterRoutes } from "./modules/clinical/routes/referralLetters.ts";
import { medicalImagingRoutes } from "./modules/clinical/routes/medicalImaging.ts";
import { clinicalDirectMessageRoutes } from "./modules/clinical/routes/clinicalDirectMessages.ts";
import { legacyClinicalAdminRoutes } from "./modules/admin/routes/legacyClinicalReview.ts";
import { superadminPlatformRoutes } from "./modules/admin/routes/superadminPlatform.ts";
import { medicationImportBatchRoutes } from "./modules/medication/routes/medicationImportBatches.ts";
import pharmacyMedicationCatalogRoutes from "./modules/medication/routes/pharmacyMedicationCatalog.ts";
import { professionalWorkspaceRoutes } from "./modules/professional/routes/professionalWorkspace.ts";
import { doctorPatientsRoutes } from "./modules/professional/routes/doctorPatients.ts";
import { doctorPrescriptionContextRoutes } from "./modules/professional/routes/doctorPrescriptionContext.ts";
import { meWorkplacesRoutes } from "./modules/professional/routes/meWorkplaces.ts";
import { meActivitiesRoutes } from "./modules/professional/routes/meActivities.ts";
import { professionalAssetsRoutes } from "./modules/auth/routes/professionalAssets.ts";
import { avatarAssetRoutes } from "./modules/auth/routes/avatarAsset.ts";
import { catalogPublicRouter } from "./modules/catalog/routes/catalogPublic.ts";
import { publicDiscoverRouter } from "./modules/catalog/routes/publicDiscover.ts";
import { pharmacyFinderPositioningRouter } from "./modules/positioning/routes/pharmacyFinderPositioning.ts";
import { requestTracingMiddleware } from "./shared/middleware/requestTracingMiddleware.ts";
import { publicGetCacheMiddleware } from "./shared/middleware/publicGetCacheMiddleware.ts";
import { fhirAdminRoutes } from "./modules/fhir/routes/fhirAdmin.ts";
import { prescriptionRoutes } from "./modules/prescriptions/routes/prescriptions.ts";
import { prescriptionDocumentVerificationRoutes } from "./modules/prescriptions/routes/prescriptionDocumentVerification.ts";
import { prescriptionAttestedArtifactRoutes } from "./modules/prescriptions/routes/prescriptionAttestedArtifactRoutes.ts";
import { prescriptionDoctorAttestationRoutes } from "./modules/prescriptions/routes/prescriptionDoctorAttestationRoutes.ts";
import { prescriptionTrustProviderRoutes } from "./modules/prescriptions/routes/prescriptionTrustProviderRoutes.ts";
import prescriberMedicationCatalogRoutes from "./modules/medication/routes/prescriberMedicationCatalog.ts";
import { pharmacyInboxRoutes } from "./modules/prescriptions/routes/pharmacyInbox.ts";
import { pharmacyStockRoutes } from "./modules/prescriptions/routes/pharmacyStock.ts";
import { pharmacyMarketplaceProductsRoutes } from "./modules/prescriptions/routes/pharmacyMarketplaceProducts.ts";
import { pharmacyMarketplaceRoutes } from "./modules/prescriptions/routes/pharmacyMarketplace.ts";
import { publicPharmacyMarketplaceListingsRoutes } from "./modules/prescriptions/routes/publicPharmacyMarketplaceListings.ts";
import { securedPrescriptionRoutes } from "./modules/prescriptions/routes/securedPrescriptions.ts";
import { pharmacySupplierRoutes } from "./modules/prescriptions/routes/pharmacySupplier.ts";
import { pharmacyPreparationRoutes } from "./modules/prescriptions/routes/pharmacyPreparation.ts";
import { pharmacyShortageNotificationRoutes } from "./modules/prescriptions/routes/pharmacyShortageNotifications.ts";
import { pharmacyShortageTransferRoutes } from "./modules/prescriptions/routes/pharmacyShortageTransferRequests.ts";
import { pharmacyOrdersRoutes } from "./modules/prescriptions/routes/pharmacyOrders.ts";
import { orderPaymentRoutes } from "./modules/prescriptions/routes/orderPayment.ts";
import { patientPharmacyOrdersRoutes } from "./modules/prescriptions/routes/patientPharmacyOrders.ts";
import { stripeOrderWebhookRoutes } from "./modules/prescriptions/routes/stripeOrderWebhook.ts";
import { marketplaceStripeWebhookRoutes } from "./modules/marketplace/routes/marketplaceStripeWebhook.ts";
import { packagingRoutes } from "./modules/prescriptions/routes/packaging.ts";
import { deliveryScanRoutes } from "./modules/prescriptions/routes/deliveryScan.ts";
import { deliveryOperationalRoutes } from "./modules/prescriptions/routes/deliveryOperational.ts";
import { deliveryGovernanceRoutes } from "./modules/prescriptions/routes/deliveryGovernance.ts";
import { deliveryLocationRoutes } from "./modules/prescriptions/routes/deliveryLocation.ts";
import { deliveryRouteEstimateRoutes } from "./modules/prescriptions/routes/deliveryRouteEstimate.ts";
import { patientDeliveryTrackingRoutes } from "./modules/prescriptions/routes/patientDeliveryTracking.ts";
import { recurringPlanRoutes } from "./modules/prescriptions/routes/recurringPlans.ts";
import { refillRequestRoutes } from "./modules/prescriptions/routes/refillRequests.ts";
import { patientReminderPreferencesRoutes } from "./modules/prescriptions/routes/patientReminderPreferences.ts";
import { adherenceReadsRoutes } from "./modules/adherence/routes/adherenceReads.ts";
import { doseConfirmationRoutes } from "./modules/adherence/routes/doseConfirmations.ts";
import { pharmacyDirectoryRoutes } from "./modules/prescriptions/routes/pharmacyDirectory.ts";
import { supplierOrdersRoutes } from "./modules/supplier/routes/supplierOrders.ts";
import { supplierProductsRoutes } from "./modules/supplier/routes/supplierProducts.ts";
import { supplierProcurementAliasRoutes } from "./modules/supplier/routes/supplierProcurementAliases.ts";
import {
  createPrescriptionOutboxRuntime,
  installOutboxShutdownHooks,
} from "./modules/prescriptions/eventHandlers/index.ts";
import { partnerApplicationRoutes } from "./modules/partners/routes/partnerApplications.ts";
import {
  supplierApplicationPublicRoutes,
  supplierApplicationSuperadminRoutes,
} from "./modules/supplier/routes/supplierApplications.ts";
import { supplierDiscoverRoutes } from "./modules/supplier/routes/supplierDiscover.ts";
import { supplierCatalogImportRoutes } from "./modules/supplier/routes/supplierCatalogImport.ts";
import { supplierMarketplaceRoutes } from "./modules/supplier/routes/supplierMarketplace.ts";
import { visibilityCampaignSuperadminRoutes } from "./modules/visibility/routes/visibilityCampaigns.ts";
import {
  boostProductPublicRoutes,
  boostProductSuperadminRoutes,
} from "./modules/visibility/routes/boostProducts.ts";
import { marketplaceAuthRoutes } from "./modules/marketplace/routes/marketplaceAuth.ts";
import { marketplaceCartRoutes } from "./modules/marketplace/routes/marketplaceCart.ts";
import { marketplaceCheckoutRoutes } from "./modules/marketplace/routes/marketplaceCheckout.ts";
import { marketplaceSellerFulfilmentRoutes } from "./modules/marketplace/routes/marketplaceSellerFulfilment.ts";
import { marketplaceSellerShipmentRoutes } from "./modules/marketplace/routes/marketplaceSellerShipment.ts";
import { marketplaceReturnRequestRoutes } from "./modules/marketplace/routes/marketplaceReturnRequest.ts";
import { marketplaceSellerReturnRequestRoutes } from "./modules/marketplace/routes/marketplaceSellerReturnRequest.ts";
import { marketplaceDeliveryQuoteRoutes } from "./modules/marketplace/routes/marketplaceDeliveryQuote.ts";
import { marketplaceSellerDeliveryCapabilitiesRoutes } from "./modules/marketplace/routes/marketplaceSellerDeliveryCapabilities.ts";
import { adminMarketplaceDeliveryPricingRoutes } from "./modules/marketplace/routes/adminMarketplaceDeliveryPricing.ts";
import { marketplaceProductReviewRoutes } from "./modules/marketplace/routes/marketplaceProductReview.ts";
import { publicMarketplaceReviewRoutes } from "./modules/marketplace/routes/publicMarketplaceReviews.ts";
import { adminMarketplaceReviewRoutes } from "./modules/marketplace/routes/adminMarketplaceReviews.ts";
import { marketplaceSavedProductRoutes } from "./modules/marketplace/routes/marketplaceSavedProducts.ts";
import { marketplaceProductSubscriptionRoutes } from "./modules/marketplace/routes/marketplaceProductSubscriptions.ts";
import { marketplacePaymentMethodRoutes } from "./modules/marketplace/routes/marketplacePaymentMethods.ts";
import { marketplaceBuyAgainRoutes } from "./modules/marketplace/routes/marketplaceBuyAgain.ts";
import { marketplaceSellerAnalyticsRoutes } from "./modules/marketplace/routes/marketplaceSellerAnalytics.ts";
import { marketplaceSellerAdCampaignRoutes } from "./modules/marketplace/routes/marketplaceSellerAdCampaigns.ts";
import { marketplacePublicAdPlacementRoutes } from "./modules/marketplace/routes/marketplacePublicAdPlacements.ts";
import { marketplaceSellerApiKeyRoutes } from "./modules/marketplace/routes/marketplaceSellerApiKeys.ts";
import { marketplaceSellerWebhookRoutes } from "./modules/marketplace/routes/marketplaceSellerWebhooks.ts";
import { supplierV1ApiRoutes } from "./modules/marketplace/routes/supplierV1Api.ts";
import { marketplaceSupplierWebhookDeliveryService } from "./modules/marketplace/services/marketplaceSupplierWebhookDeliveryService.ts";

const publicClinicalRouter = new Router();
publicClinicalRouter.get(
  "/api/clinical/platform-stats",
  servePlatformClinicalStats,
);

const app = new Application();

// Error handling (outermost)
app.use(async (ctx: Context, next: () => Promise<void>) => {
  try {
    await next();
  } catch (err) {
    console.error("Global error handler:", err);
    ctx.response.status = err.status || 500;
    ctx.response.body = {
      error: err.message || "Internal Server Error",
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    ctx.response.type = "json";
  }
});

// Request tracing
app.use(requestTracingMiddleware);

// Logger
app.use(async (ctx, next) => {
  await next();
  const rt = ctx.response.headers.get("X-Response-Time");
  const requestId = ctx.response.headers.get("X-Request-Id");
  console.log(
    `${ctx.request.method} ${ctx.request.url} - ${rt} [requestId=${requestId}]`,
  );
});

// Timing
app.use(async (ctx, next) => {
  const start = Date.now();
  await next();
  const ms = Date.now() - start;
  ctx.response.headers.set("X-Response-Time", `${ms}ms`);
});

// Enable CORS for All Origins
app.use(
  oakCors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Mediloop-Tenant-Id",
      "X-Mediloop-Membership-Id",
      "X-Request-Id",
    ],
  }),
);

// Cache selected public GET endpoints only.
app.use(publicGetCacheMiddleware);

// Middleware to check for blacklisted tokens
app.use(tokenBlacklistMiddleware);

app.use(passwordResetRoutes.routes());
app.use(passwordResetRoutes.allowedMethods());

app.use(oauthRoutes.routes());
app.use(oauthRoutes.allowedMethods());

app.use(oauthPublicAppSsoRoutes.routes());
app.use(oauthPublicAppSsoRoutes.allowedMethods());

app.use(luxtrustRoutes.routes());
app.use(luxtrustRoutes.allowedMethods());
app.use(docaposteSignaturitRoutes.routes());
app.use(docaposteSignaturitRoutes.allowedMethods());

// Public clinical aggregate stats (no JWT) — must run before authMiddleware
app.use(publicClinicalRouter.routes());
app.use(publicClinicalRouter.allowedMethods());

// Marketplace catalog tree (Neon) — public read, replaces Supabase categories REST
app.use(catalogPublicRouter.routes());
app.use(catalogPublicRouter.allowedMethods());

// Public map token + doctor directory (Neon) — no Supabase
app.use(publicDiscoverRouter.routes());
app.use(publicDiscoverRouter.allowedMethods());

app.use(boostProductPublicRoutes.routes());
app.use(boostProductPublicRoutes.allowedMethods());

app.use(pharmacyFinderPositioningRouter.routes());
app.use(pharmacyFinderPositioningRouter.allowedMethods());

// Pre-auth operational endpoints — each verifies its own credential (not JWT).
// Must mount before authMiddleware; paths are also listed in PRE_AUTH_EXACT_PATHS.
app.use(webhookRouter.routes());
app.use(webhookRouter.allowedMethods());
app.use(stripeOrderWebhookRoutes.routes());
app.use(stripeOrderWebhookRoutes.allowedMethods());
app.use(marketplaceStripeWebhookRoutes.routes());
app.use(marketplaceStripeWebhookRoutes.allowedMethods());
app.use(stripeConnectWebhookRoutes.routes());
app.use(stripeConnectWebhookRoutes.allowedMethods());
app.use(deliveryScanRoutes.routes());
app.use(deliveryScanRoutes.allowedMethods());
app.use(prescriptionDoctorAttestationRoutes.routes());
app.use(prescriptionDoctorAttestationRoutes.allowedMethods());
app.use(prescriptionTrustProviderRoutes.routes());
app.use(prescriptionTrustProviderRoutes.allowedMethods());

// Public partnership application intake (no JWT; rate-limited).
app.use(partnerApplicationRoutes.routes());
app.use(partnerApplicationRoutes.allowedMethods());
app.use(supplierApplicationPublicRoutes.routes());
app.use(supplierApplicationPublicRoutes.allowedMethods());

/** Worker → Deno: fan-out to in-memory WebSocket connections (BullMQ worker HTTP call). */
app.use(async (ctx, next) => {
  if (
    ctx.request.url.pathname !== "/internal/websocket/send" ||
    ctx.request.method !== "POST"
  ) {
    await next();
    return;
  }
  const secret = ctx.request.headers.get("X-Internal-Secret");
  const expected =
    Deno.env.get("INTERNAL_API_SECRET") || "dev_secret";
  if (!secret || secret !== expected) {
    ctx.response.status = 403;
    ctx.response.body = { error: "Forbidden" };
    return;
  }
  let body: Record<string, unknown>;
  try {
    body = await ctx.request.body({ type: "json" }).value as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON" };
    return;
  }
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  const n = body.notification as Record<string, unknown> | undefined;
  if (!userId || !n || typeof n.title !== "string" || typeof n.body !== "string") {
    ctx.response.status = 400;
    ctx.response.body = {
      error: "userId and notification.title / notification.body are required",
    };
    return;
  }
  const result = sendNotificationToUser(userId, {
    id: typeof n.id === "string" ? n.id : undefined,
    title: n.title,
    body: n.body,
    imageUrl: typeof n.imageUrl === "string" ? n.imageUrl : undefined,
    data: typeof n.data === "object" && n.data !== null && !Array.isArray(n.data)
      ? n.data as Record<string, unknown>
      : undefined,
    actions: Array.isArray(n.actions) ? n.actions as Array<{ id: string; title: string }> : undefined,
    priority: typeof n.priority === "string" ? n.priority : undefined,
    sentAt: typeof n.sentAt === "string" ? n.sentAt : undefined,
  });
  ctx.response.type = "json";
  ctx.response.body = result;
});

// Authentication + Option C acting context (membership revalidation per request)
app.use(authMiddleware);
app.use(activeContextMiddleware);

// Routes
app.use(authRoutes.routes());
app.use(authRoutes.allowedMethods());

app.use(marketplaceAuthRoutes.routes());
app.use(marketplaceAuthRoutes.allowedMethods());

app.use(marketplaceCartRoutes.routes());
app.use(marketplaceCartRoutes.allowedMethods());

app.use(marketplaceCheckoutRoutes.routes());
app.use(marketplaceCheckoutRoutes.allowedMethods());

app.use(marketplaceProductReviewRoutes.routes());
app.use(marketplaceProductReviewRoutes.allowedMethods());

app.use(marketplaceSavedProductRoutes.routes());
app.use(marketplaceSavedProductRoutes.allowedMethods());

app.use(marketplaceProductSubscriptionRoutes.routes());
app.use(marketplaceProductSubscriptionRoutes.allowedMethods());

app.use(marketplacePaymentMethodRoutes.routes());
app.use(marketplacePaymentMethodRoutes.allowedMethods());

app.use(marketplaceBuyAgainRoutes.routes());
app.use(marketplaceBuyAgainRoutes.allowedMethods());

// Slice 8: in-app password change + account deletion (JWT-protected).
app.use(accountManagementRoutes.routes());
app.use(accountManagementRoutes.allowedMethods());

app.use(tokenRoutes.routes());
app.use(tokenRoutes.allowedMethods());

app.use(tokenRotationRoutes.routes());
app.use(tokenRotationRoutes.allowedMethods());

app.use(domainVerificationRoutes.routes());
app.use(domainVerificationRoutes.allowedMethods());

app.use(emailTemplateRoutes.routes());
app.use(emailTemplateRoutes.allowedMethods());

app.use(loginEmailRoutes.routes());
app.use(loginEmailRoutes.allowedMethods());

app.use(invitationRoutes.routes());
app.use(invitationRoutes.allowedMethods());

// Health check route
const router = new Router();
router.get("/health", (ctx) => {
  ctx.response.body = { status: "ok", version: "3.0" };
});

app.use(router.routes());
app.use(router.allowedMethods());

app.use(subscriptionRouter.routes());
app.use(subscriptionRouter.allowedMethods());
app.use(patientPaymentMethodsRoutes.routes());
app.use(patientPaymentMethodsRoutes.allowedMethods());
app.use(stripeConnectBillingRoutes.routes());
app.use(stripeConnectBillingRoutes.allowedMethods());
app.use(nationalBillingRoutes.routes());
app.use(nationalBillingRoutes.allowedMethods());
app.use(notificationRouter.routes());
app.use(notificationRouter.allowedMethods());
app.use(notificationPreferencesRoutes.routes());
app.use(notificationPreferencesRoutes.allowedMethods());

app.use(wearablesRoutes.routes());
app.use(wearablesRoutes.allowedMethods());

// Phase 2 prescriptions must register before legacy clinical routes that
// previously shadowed POST/GET /api/prescriptions.
app.use(prescriberMedicationCatalogRoutes.routes());
app.use(prescriberMedicationCatalogRoutes.allowedMethods());
// Patient order list + payment-info must mount BEFORE prescriptionRoutes —
// otherwise GET /api/prescriptions/:id captures id="orders" and returns 404.
app.use(orderPaymentRoutes.routes());
app.use(orderPaymentRoutes.allowedMethods());
app.use(patientPharmacyOrdersRoutes.routes());
app.use(patientPharmacyOrdersRoutes.allowedMethods());
app.use(prescriptionRoutes.routes());
app.use(prescriptionRoutes.allowedMethods());
app.use(prescriptionDocumentVerificationRoutes.routes());
app.use(prescriptionDocumentVerificationRoutes.allowedMethods());
app.use(prescriptionAttestedArtifactRoutes.routes());
app.use(prescriptionAttestedArtifactRoutes.allowedMethods());
app.use(securedPrescriptionRoutes.routes());
app.use(securedPrescriptionRoutes.allowedMethods());

app.use(clinicalRoutes.routes());
app.use(clinicalRoutes.allowedMethods());

app.use(referralLetterRoutes.routes());
app.use(referralLetterRoutes.allowedMethods());

app.use(medicalImagingRoutes.routes());
app.use(medicalImagingRoutes.allowedMethods());

app.use(clinicalDirectMessageRoutes.routes());
app.use(clinicalDirectMessageRoutes.allowedMethods());

app.use(legacyClinicalAdminRoutes.routes());
app.use(legacyClinicalAdminRoutes.allowedMethods());

app.use(superadminPlatformRoutes.routes());
app.use(superadminPlatformRoutes.allowedMethods());
app.use(reconciliationReportRoutes.routes());
app.use(reconciliationReportRoutes.allowedMethods());
app.use(supplierApplicationSuperadminRoutes.routes());
app.use(supplierApplicationSuperadminRoutes.allowedMethods());

app.use(visibilityCampaignSuperadminRoutes.routes());
app.use(visibilityCampaignSuperadminRoutes.allowedMethods());

app.use(boostProductSuperadminRoutes.routes());
app.use(boostProductSuperadminRoutes.allowedMethods());

app.use(medicationImportBatchRoutes.routes());
app.use(medicationImportBatchRoutes.allowedMethods());

app.use(professionalWorkspaceRoutes.routes());
app.use(professionalWorkspaceRoutes.allowedMethods());
app.use(doctorPatientsRoutes.routes());
app.use(doctorPatientsRoutes.allowedMethods());
app.use(doctorPrescriptionContextRoutes.routes());
app.use(doctorPrescriptionContextRoutes.allowedMethods());

// Slice 9b — workplace cluster: list/set primary/leave a workplace.
app.use(meWorkplacesRoutes.routes());
app.use(meWorkplacesRoutes.allowedMethods());

// Activity feed (Neon `public.activities`) — replaces Supabase REST + RPC.
app.use(meActivitiesRoutes.routes());
app.use(meActivitiesRoutes.allowedMethods());

app.use(professionalAssetsRoutes.routes());
app.use(professionalAssetsRoutes.allowedMethods());

app.use(avatarAssetRoutes.routes());
app.use(avatarAssetRoutes.allowedMethods());

app.use(fhirAdminRoutes.routes());
app.use(fhirAdminRoutes.allowedMethods());

// Pharmacy/payment/delivery/refill routes (Phase 2+).
app.use(pharmacyInboxRoutes.routes());
app.use(pharmacyInboxRoutes.allowedMethods());
app.use(pharmacyStockRoutes.routes());
app.use(pharmacyStockRoutes.allowedMethods());
app.use(pharmacyMarketplaceProductsRoutes.routes());
app.use(pharmacyMarketplaceProductsRoutes.allowedMethods());
app.use(pharmacyMarketplaceRoutes.routes());
app.use(pharmacyMarketplaceRoutes.allowedMethods());
app.use(publicPharmacyMarketplaceListingsRoutes.routes());
app.use(publicPharmacyMarketplaceListingsRoutes.allowedMethods());
app.use(marketplacePublicAdPlacementRoutes.routes());
app.use(marketplacePublicAdPlacementRoutes.allowedMethods());
app.use(publicMarketplaceReviewRoutes.routes());
app.use(publicMarketplaceReviewRoutes.allowedMethods());
console.log(
  "[startup] Pharmacy marketplace routes mounted: /api/pharmacy/marketplace-products, /api/pharmacy/marketplace",
);
app.use(pharmacyMedicationCatalogRoutes.routes());
app.use(pharmacyMedicationCatalogRoutes.allowedMethods());
app.use(pharmacySupplierRoutes.routes());
app.use(pharmacySupplierRoutes.allowedMethods());
app.use(supplierOrdersRoutes.routes());
app.use(supplierOrdersRoutes.allowedMethods());
app.use(supplierProductsRoutes.routes());
app.use(supplierProductsRoutes.allowedMethods());
app.use(supplierProcurementAliasRoutes.routes());
app.use(supplierProcurementAliasRoutes.allowedMethods());
app.use(supplierDiscoverRoutes.routes());
app.use(supplierDiscoverRoutes.allowedMethods());
app.use(supplierCatalogImportRoutes.routes());
app.use(supplierCatalogImportRoutes.allowedMethods());
app.use(supplierMarketplaceRoutes.routes());
app.use(supplierMarketplaceRoutes.allowedMethods());
app.use(marketplaceSellerFulfilmentRoutes.routes());
app.use(marketplaceSellerFulfilmentRoutes.allowedMethods());
app.use(marketplaceSellerShipmentRoutes.routes());
app.use(marketplaceSellerShipmentRoutes.allowedMethods());
app.use(marketplaceReturnRequestRoutes.routes());
app.use(marketplaceReturnRequestRoutes.allowedMethods());
app.use(marketplaceSellerReturnRequestRoutes.routes());
app.use(marketplaceSellerReturnRequestRoutes.allowedMethods());

app.use(marketplaceSellerAnalyticsRoutes.routes());
app.use(marketplaceSellerAnalyticsRoutes.allowedMethods());
app.use(marketplaceSellerAdCampaignRoutes.routes());
app.use(marketplaceSellerAdCampaignRoutes.allowedMethods());
app.use(marketplaceDeliveryQuoteRoutes.routes());
app.use(marketplaceDeliveryQuoteRoutes.allowedMethods());
app.use(marketplaceSellerDeliveryCapabilitiesRoutes.routes());
app.use(marketplaceSellerDeliveryCapabilitiesRoutes.allowedMethods());
app.use(adminMarketplaceDeliveryPricingRoutes.routes());
app.use(adminMarketplaceDeliveryPricingRoutes.allowedMethods());
app.use(adminMarketplaceReviewRoutes.routes());
app.use(adminMarketplaceReviewRoutes.allowedMethods());
app.use(pharmacyPreparationRoutes.routes());
app.use(pharmacyPreparationRoutes.allowedMethods());
app.use(pharmacyShortageNotificationRoutes.routes());
app.use(pharmacyShortageNotificationRoutes.allowedMethods());
app.use(pharmacyShortageTransferRoutes.routes());
app.use(pharmacyShortageTransferRoutes.allowedMethods());
app.use(pharmacyOrdersRoutes.routes());
app.use(pharmacyOrdersRoutes.allowedMethods());
app.use(packagingRoutes.routes());
app.use(packagingRoutes.allowedMethods());
app.use(deliveryOperationalRoutes.routes());
app.use(deliveryOperationalRoutes.allowedMethods());
app.use(deliveryGovernanceRoutes.routes());
app.use(deliveryGovernanceRoutes.allowedMethods());
app.use(deliveryLocationRoutes.routes());
app.use(deliveryLocationRoutes.allowedMethods());
app.use(deliveryRouteEstimateRoutes.routes());
app.use(deliveryRouteEstimateRoutes.allowedMethods());
app.use(patientDeliveryTrackingRoutes.routes());
app.use(patientDeliveryTrackingRoutes.allowedMethods());
app.use(recurringPlanRoutes.routes());
app.use(recurringPlanRoutes.allowedMethods());
app.use(refillRequestRoutes.routes());
app.use(refillRequestRoutes.allowedMethods());
app.use(patientReminderPreferencesRoutes.routes());
app.use(patientReminderPreferencesRoutes.allowedMethods());
// Frontend PR 3 — adherence read-only routes (latest + history per plan).
app.use(adherenceReadsRoutes.routes());
app.use(adherenceReadsRoutes.allowedMethods());
// Frontend / Backend PR 9 — patient-side dose confirmation scaffold.
// Patient writes, patient + prescriber-of-record + superadmin read.
// Mounted under /api/adherence/* — kept separate from the
// snapshot reads so it can be retired/expanded independently in
// Phase C without touching the snapshot router.
app.use(doseConfirmationRoutes.routes());
app.use(doseConfirmationRoutes.allowedMethods());
// Frontend PR 5 — thin SELECT-only directory routes powering the
// patient routing card (pharmacy chooser + default pharmacy display).
app.use(pharmacyDirectoryRoutes.routes());
app.use(pharmacyDirectoryRoutes.allowedMethods());

// ✅ WebSocket endpoint using handler
const wsHandler = createWebSocketHandler();

app.use(async (ctx, next) => {
  if (ctx.request.url.pathname === "/ws/notifications") {
    await wsHandler(ctx);
  } else {
    await next();
  }
});

// Explicit JSON 404 fallback.
app.use((ctx) => {
  const path = ctx.request.url.pathname;
  if (ctx.response.status === 404 || !ctx.response.body) {
    ctx.response.status = 404;
    ctx.response.type = "json";
    ctx.response.body = {
      error: "Not Found",
      path,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
  }
});

const port = Number(config.PORT || Deno.env.get("PORT") || "8000");

console.log(
  `⏰ Automatic token rotation enabled (runs every 5 minutes)`,
);
console.log(
  `Binding HTTP + WebSocket on port ${port} (http://localhost:${port} , ws://localhost:${port}/ws/notifications)…`,
);

await logJitsiStartup();
logStripePaymentEnvValidation();

// Start automatic token rotation cron job
console.log("[TokenRotation] Starting automatic token rotation service");
Deno.cron("Token Rotation", "*/5 * * * *", async () => {
  console.log("[TokenRotation] Running scheduled token rotation check");
  await tokenRotationService.processScheduledRotations();
});

if (Deno.env.get("SUPPLIER_WEBHOOK_DELIVERY_DISABLED") !== "1") {
  console.log("[SupplierWebhook] Starting webhook delivery sweep (every minute)");
  Deno.cron("Supplier Webhook Delivery", "* * * * *", async () => {
    try {
      const result = await marketplaceSupplierWebhookDeliveryService()
        .processPendingDeliveries(25);
      if (result.delivered > 0 || result.failed > 0) {
        console.info("[SupplierWebhook] Delivery sweep", result);
      }
    } catch (err) {
      console.error("[SupplierWebhook] Delivery sweep failed:", err);
    }
  });
}

if (Deno.env.get("LOW_STOCK_SWEEP_DISABLED") !== "1") {
  console.log("[LowStock] Starting hourly low-stock detection sweep");
  Deno.cron("Low Stock Detection", "0 * * * *", async () => {
    try {
      const result = await lowStockDetectionService.runGlobalSweep();
      if (result.detected > 0 || result.cleared > 0) {
        console.info("[LowStock] Sweep complete", result);
      }
    } catch (err) {
      console.error("[LowStock] Sweep failed:", err);
    }
  });
}

if (isRefillReminderSweepEnabled()) {
  console.log(
    "[RefillReminderSweep] Starting daily scheduling-hint reminder sweep",
  );
  Deno.cron("Refill Reminder Sweep", "15 6 * * *", async () => {
    try {
      const result = await refillSchedulingReminderSweepService.runSweep();
      if (result.emitted > 0 || result.errors.length > 0) {
        console.info("[RefillReminderSweep] Sweep complete", result);
      }
    } catch (err) {
      console.error("[RefillReminderSweep] Sweep failed:", err);
    }
  });
}

if (Deno.env.get("RECONCILIATION_SNAPSHOT_DISABLED") !== "1") {
  console.log(
    "[Reconciliation] Starting nightly payment reconciliation snapshot (02:00 UTC)",
  );
  Deno.cron("Reconciliation Snapshot", "0 2 * * *", async () => {
    try {
      const snapshot = await reconciliationReportService.persistDailySnapshot();
      console.info("[Reconciliation] Daily snapshot persisted", {
        date: snapshot.snapshotDate,
        totalRows: snapshot.totalRows,
        unresolvedRows: snapshot.unresolvedRows,
      });
    } catch (err) {
      console.error("[Reconciliation] Snapshot failed:", err);
    }
  });
}

if (isMarketplaceSubscriptionSweepEnabled()) {
  console.log(
    "[MarketplaceSubscriptions] Starting due subscription sweep (every 15 minutes)",
  );
  const { marketplaceProductSubscriptionService } = await import(
    "./modules/marketplace/services/marketplaceProductSubscriptionService.ts"
  );
  Deno.cron("Marketplace Subscription Sweep", "*/15 * * * *", async () => {
    try {
      const result = await marketplaceProductSubscriptionService()
        .processDueSubscriptions(25);
      if (result.processed > 0 || result.errors > 0) {
        console.info("[MarketplaceSubscriptions] Due sweep complete", result);
      }
    } catch (err) {
      console.error("[MarketplaceSubscriptions] Due sweep failed:", err);
    }
  });
} else {
  console.log(
    "[MarketplaceSubscriptions] Due subscription sweep disabled (MARKETPLACE_SUBSCRIPTION_SWEEP_DISABLED=1, test/preview env, or DENO_ENV=test)",
  );
}

// ---------------------------------------------------------------------------
// Prescription outbox publisher (Phase 2 PR 3)
// ---------------------------------------------------------------------------
//
// Drains `domain_event_outbox` and routes events to the registered handlers.
// At this point the only handler is the FHIR MedicationRequest mirror;
// later PRs add WebSocket broadcast, push notifications, and pharmacy
// inbox routing.
//
// The publisher itself never throws at boot. Set OUTBOX_PUBLISHER_DISABLED=1
// to kill-switch the loop without removing the wiring.
const prescriptionOutboxRuntime = createPrescriptionOutboxRuntime();
prescriptionOutboxRuntime.start();
installOutboxShutdownHooks(prescriptionOutboxRuntime);

// Single listen — logs above run before the socket is bound; success means we own this port.
try {
  await app.listen({ port });
} catch (e) {
  if (e instanceof Deno.errors.AddrInUse) {
    console.error(
      `\nPort ${port} is already in use (Windows: error 10048). ` +
        `Stop the other backend (another terminal, or an old deno run / watch), ` +
        `or use a different port, e.g. PORT=8001 in .env\n` +
        `Find the PID:  netstat -ano | findstr :${port}`,
    );
  }
  throw e;
}
