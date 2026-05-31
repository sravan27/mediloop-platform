/**
 * Public routes for external doctors to attest or decline patient-uploaded
 * prescriptions via secure email links (PR C).
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  PrescriptionDoctorAttestationServiceError,
  prescriptionDoctorAttestationService,
} from "../services/prescriptionDoctorAttestationService.ts";

const router = new Router();

function handleError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionDoctorAttestationServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[prescriptionDoctorAttestationRoutes]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal server error", code: "internal_error" };
}

router.get("/api/prescriptions/attestations/validate/:token", async (ctx) => {
  const token = String(ctx.params.token || "").trim();
  if (!token) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Token is required", code: "invalid_token" };
    return;
  }

  try {
    const result = await prescriptionDoctorAttestationService.validateToken(token);
    ctx.response.status = 200;
    ctx.response.body = result;
  } catch (err) {
    handleError(ctx, err);
  }
});

router.get("/api/prescriptions/attestations/document/:token", async (ctx) => {
  const token = String(ctx.params.token || "").trim();
  if (!token) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Token is required", code: "invalid_token" };
    return;
  }

  try {
    const viewUrl = await prescriptionDoctorAttestationService.getDocumentViewUrlForToken(
      token,
    );
    ctx.response.status = 302;
    ctx.response.headers.set("Location", viewUrl);
  } catch (err) {
    handleError(ctx, err);
  }
});

router.post("/api/prescriptions/attestations/attest", async (ctx) => {
  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  const token = String(body.token || "").trim();
  if (!token) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Token is required", code: "invalid_token" };
    return;
  }

  try {
    const attestation = await prescriptionDoctorAttestationService.attest(token, {
      userAgentClass: "web",
    });
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      status: attestation.status,
      attestedAt: attestation.attestedAt,
    };
  } catch (err) {
    handleError(ctx, err);
  }
});

router.post("/api/prescriptions/attestations/decline", async (ctx) => {
  let body: Record<string, unknown>;
  try {
    body = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    ctx.response.status = 400;
    ctx.response.body = { error: "Invalid JSON", code: "invalid_json" };
    return;
  }

  const token = String(body.token || "").trim();
  if (!token) {
    ctx.response.status = 400;
    ctx.response.body = { error: "Token is required", code: "invalid_token" };
    return;
  }

  try {
    const attestation = await prescriptionDoctorAttestationService.decline(token, {
      userAgentClass: "web",
    });
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      status: attestation.status,
      declinedAt: attestation.declinedAt,
    };
  } catch (err) {
    handleError(ctx, err);
  }
});

export const prescriptionDoctorAttestationRoutes = router;
