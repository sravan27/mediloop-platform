/**
 * Test Server Entry Point
 * Starts the auth backend server with test database configuration
 */

import { Application, Router, Context } from "oak";
import { authRoutes } from "./modules/auth/routes/auth.ts";
import { oauthRoutes } from "./modules/auth/routes/oauth.ts";
import { oauthPublicAppSsoRoutes } from "./modules/auth/routes/oauthPublicAppSso.ts";
import { luxtrustRoutes } from "./modules/auth/routes/luxtrust.ts";
import { docaposteSignaturitRoutes } from "./modules/auth/routes/docaposteSignaturit.ts";
import { tokenRoutes } from "./modules/auth/routes/tokenManagement.ts";
import { tokenRotationRoutes } from "./modules/auth/routes/tokenRotation.ts";
import { domainVerificationRoutes } from "./modules/auth/routes/domainVerification.ts";
import { authMiddleware } from "./modules/auth/middleware/authMiddleware.ts";
import { activeContextMiddleware } from "./modules/auth/middleware/activeContextMiddleware.ts";
import { tokenBlacklistMiddleware } from "./shared/middleware/tokenBlacklistMiddleware.ts";
import { oakCors } from "https://deno.land/x/cors@v1.2.2/mod.ts";
import emailTemplateRoutes from "./shared/routes/emailTemplates.ts";
import { invitationRoutes } from "./modules/auth/routes/invitation.ts";
import loginEmailRoutes from "./shared/routes/loginEmails.ts";
import { passwordResetRoutes } from "./modules/auth/routes/passwordReset.ts";
import { accountManagementRoutes } from "./modules/auth/routes/accountManagement.ts";
import { wearablesRoutes } from "./modules/wearables/routes/wearables.ts";
import {
  clinicalRoutes,
  servePlatformClinicalStats,
} from "./modules/clinical/routes/clinical.ts";
import { legacyClinicalAdminRoutes } from "./modules/admin/routes/legacyClinicalReview.ts";
import { superadminPlatformRoutes } from "./modules/admin/routes/superadminPlatform.ts";
import notificationRouter from "./modules/notifications/routes/notifications.ts";
import {
  supplierApplicationPublicRoutes,
  supplierApplicationSuperadminRoutes,
} from "./modules/supplier/routes/supplierApplications.ts";
import { visibilityCampaignSuperadminRoutes } from "./modules/visibility/routes/visibilityCampaigns.ts";
import {
  boostProductPublicRoutes,
  boostProductSuperadminRoutes,
} from "./modules/visibility/routes/boostProducts.ts";
import { pharmacyFinderPositioningRouter } from "./modules/positioning/routes/pharmacyFinderPositioning.ts";
import { meActivitiesRoutes } from "./modules/professional/routes/meActivities.ts";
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
import { marketplaceBuyAgainRoutes } from "./modules/marketplace/routes/marketplaceBuyAgain.ts";
import { marketplaceSellerAnalyticsRoutes } from "./modules/marketplace/routes/marketplaceSellerAnalytics.ts";
import { marketplaceSellerAdCampaignRoutes } from "./modules/marketplace/routes/marketplaceSellerAdCampaigns.ts";
import { marketplacePaymentMethodRoutes } from "./modules/marketplace/routes/marketplacePaymentMethods.ts";
import { marketplacePublicAdPlacementRoutes } from "./modules/marketplace/routes/marketplacePublicAdPlacements.ts";
import { marketplaceSellerApiKeyRoutes } from "./modules/marketplace/routes/marketplaceSellerApiKeys.ts";
import { marketplaceSellerWebhookRoutes } from "./modules/marketplace/routes/marketplaceSellerWebhooks.ts";
import { supplierV1ApiRoutes } from "./modules/marketplace/routes/supplierV1Api.ts";
import { marketplaceStripeWebhookRoutes } from "./modules/marketplace/routes/marketplaceStripeWebhook.ts";
import { _setMarketplaceStripeCheckoutClientForTests } from "./modules/marketplace/services/marketplaceOrderPaymentService.ts";
import { publicPharmacyMarketplaceListingsRoutes } from "./modules/prescriptions/routes/publicPharmacyMarketplaceListings.ts";
import { load } from "https://deno.land/std@0.224.0/dotenv/mod.ts";
import { resolveEnvTestPath } from "./shared/config/resolveEnvTestPath.ts";
import { requestTracingMiddleware } from "./shared/middleware/requestTracingMiddleware.ts";
import { publicGetCacheMiddleware } from "./shared/middleware/publicGetCacheMiddleware.ts";

// ✅ Load repo-root `.env.test` (cwd is usually `backend/` when spawned by TestServer)
const envTestPath = await resolveEnvTestPath();
const env = await load({
  envPath: envTestPath ?? ".env.test",
  export: true,
  allowEmptyValues: true,
});

// ✅ Override database URL with test database
if (env.TEST_DATABASE_URL) {
  Deno.env.set("DATABASE_URL", env.TEST_DATABASE_URL);
  console.log("🧪 Test server using TEST_DATABASE_URL");
}

// ✅ Set test-specific environment
Deno.env.set("DENO_ENV", "test");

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

// Public clinical aggregate stats (same mount order as main.ts)
app.use(publicClinicalRouter.routes());
app.use(publicClinicalRouter.allowedMethods());
app.use(supplierApplicationPublicRoutes.routes());
app.use(supplierApplicationPublicRoutes.allowedMethods());

app.use(boostProductPublicRoutes.routes());
app.use(boostProductPublicRoutes.allowedMethods());

app.use(pharmacyFinderPositioningRouter.routes());
app.use(pharmacyFinderPositioningRouter.allowedMethods());

app.use(marketplaceStripeWebhookRoutes.routes());
app.use(marketplaceStripeWebhookRoutes.allowedMethods());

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

app.use(marketplaceBuyAgainRoutes.routes());
app.use(marketplaceBuyAgainRoutes.allowedMethods());

app.use(marketplacePaymentMethodRoutes.routes());
app.use(marketplacePaymentMethodRoutes.allowedMethods());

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
app.use(marketplaceSellerApiKeyRoutes.routes());
app.use(marketplaceSellerApiKeyRoutes.allowedMethods());
app.use(marketplaceSellerWebhookRoutes.routes());
app.use(marketplaceSellerWebhookRoutes.allowedMethods());
app.use(supplierV1ApiRoutes.routes());
app.use(supplierV1ApiRoutes.allowedMethods());

app.use(marketplaceDeliveryQuoteRoutes.routes());
app.use(marketplaceDeliveryQuoteRoutes.allowedMethods());

app.use(marketplaceSellerDeliveryCapabilitiesRoutes.routes());
app.use(marketplaceSellerDeliveryCapabilitiesRoutes.allowedMethods());

app.use(adminMarketplaceDeliveryPricingRoutes.routes());
app.use(adminMarketplaceDeliveryPricingRoutes.allowedMethods());

app.use(adminMarketplaceReviewRoutes.routes());
app.use(adminMarketplaceReviewRoutes.allowedMethods());

app.use(publicPharmacyMarketplaceListingsRoutes.routes());
app.use(publicPharmacyMarketplaceListingsRoutes.allowedMethods());

app.use(marketplacePublicAdPlacementRoutes.routes());
app.use(marketplacePublicAdPlacementRoutes.allowedMethods());

app.use(publicMarketplaceReviewRoutes.routes());
app.use(publicMarketplaceReviewRoutes.allowedMethods());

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

app.use(wearablesRoutes.routes());
app.use(wearablesRoutes.allowedMethods());

app.use(clinicalRoutes.routes());
app.use(clinicalRoutes.allowedMethods());

app.use(legacyClinicalAdminRoutes.routes());
app.use(legacyClinicalAdminRoutes.allowedMethods());

app.use(superadminPlatformRoutes.routes());
app.use(superadminPlatformRoutes.allowedMethods());
app.use(supplierApplicationSuperadminRoutes.routes());
app.use(supplierApplicationSuperadminRoutes.allowedMethods());

app.use(visibilityCampaignSuperadminRoutes.routes());
app.use(visibilityCampaignSuperadminRoutes.allowedMethods());

app.use(boostProductSuperadminRoutes.routes());
app.use(boostProductSuperadminRoutes.allowedMethods());

app.use(meActivitiesRoutes.routes());
app.use(meActivitiesRoutes.allowedMethods());

app.use(notificationRouter.routes());
app.use(notificationRouter.allowedMethods());

app.use(accountManagementRoutes.routes());
app.use(accountManagementRoutes.allowedMethods());

// Health check route
const router = new Router();
router.get("/health", (ctx) => {
  ctx.response.body = { status: "ok", version: "3.0-test" };
});

app.use(router.routes());
app.use(router.allowedMethods());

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

if (Deno.env.get("DENO_ENV") === "test") {
  const stubSessions = new Map<
    string,
    { url: string; expires_at: number; status: string }
  >();
  let stubCreateCount = 0;

  _setMarketplaceStripeCheckoutClientForTests({
    create(_params, _options) {
      stubCreateCount += 1;
      const id = stubCreateCount === 1
        ? "cs_test_marketplace_stub"
        : `cs_test_marketplace_${stubCreateCount}`;
      const url = `https://checkout.stripe.test/c/pay/${id}`;
      const expires_at = Math.floor(Date.now() / 1000) + 3600;
      stubSessions.set(id, { url, expires_at, status: "open" });
      return Promise.resolve({ id, url, expires_at, status: "open" });
    },
    retrieve(sessionId) {
      const stored = stubSessions.get(sessionId);
      if (stored) {
        return Promise.resolve({ id: sessionId, ...stored });
      }
      return Promise.resolve({
        id: sessionId,
        url: `https://checkout.stripe.test/c/pay/${sessionId}`,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        status: "open",
      });
    },
  });
}

// Start server
const port = parseInt(Deno.env.get("TEST_PORT") || "8001");
console.log(`🧪 Test server running on port ${port}`);
console.log(`🗄️  Using test database`);

await app.listen({ port });
