import { Context, Router } from "oak";
import { createRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";
import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  PartnerApplicationService,
  partnerApplicationService,
} from "../services/partnerApplicationService.ts";

const router = new Router();

const partnerApplicationRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: "ratelimit:partner_application",
  message: "Too many partnership applications. Please try again later.",
});

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = { error: err.message, code: err.code, details: err.details };
    return;
  }
  console.error("[partner-applications]", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = { error: "Internal Server Error", code: "internal_error" };
}

export function createPartnerApplicationHandler(
  service: PartnerApplicationService = partnerApplicationService,
) {
  return async (ctx: Context) => {
    try {
      const body = await ctx.request.body({ type: "json" }).value;
      const result = await service.submit(body);
      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

router.post(
  "/api/partner-applications",
  partnerApplicationRateLimiter,
  createPartnerApplicationHandler(),
);

export const partnerApplicationRoutes = router;
