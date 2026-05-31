/**
 * Trust provider endpoints — mock/LuxTrust/Docaposte signing steps and provider callbacks (PR D).
 */
import { Context, Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { prescriptionDoctorAttestationRepository } from "../repositories/prescriptionDoctorAttestationRepository.ts";
import {
  PrescriptionDoctorAttestationServiceError,
  prescriptionDoctorAttestationService,
} from "../services/prescriptionDoctorAttestationService.ts";
import { applyPrescriptionTrustProviderSignature } from "../trust/providers/prescriptionTrustProviders.ts";
import { getPrescriptionTrustProvider } from "../trust/prescriptionTrustProviderRegistry.ts";
import { listConfiguredJurisdictionProviders } from "../trust/prescriptionTrustJurisdiction.ts";
import {
  parsePrescriptionTrustProviderId,
  type PrescriptionTrustProviderId,
} from "../trust/types/prescriptionTrustProvider.types.ts";

const router = new Router();

function handleError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionDoctorAttestationServiceError) {
    ctx.response.status = err.status;
    ctx.response.body = { error: err.message, code: err.code };
    return;
  }
  console.error("[prescriptionTrustProviderRoutes]", err);
  ctx.response.status = 500;
  ctx.response.body = { error: "Internal server error", code: "internal_error" };
}

async function signWithProvider(
  ctx: Context,
  providerId: Extract<PrescriptionTrustProviderId, "mock" | "luxtrust" | "docaposte">,
) {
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

  const attestation = await prescriptionDoctorAttestationRepository.getByToken(token);
  if (!attestation) {
    ctx.response.status = 404;
    ctx.response.body = { error: "Attestation not found", code: "attestation_not_found" };
    return;
  }

  const attestationProvider = parsePrescriptionTrustProviderId(attestation.provider);
  if (attestationProvider !== providerId) {
    ctx.response.status = 409;
    ctx.response.body = {
      error: `This attestation uses provider ${attestationProvider}, not ${providerId}`,
      code: "provider_mismatch",
    };
    return;
  }

  const rpps = typeof body.rpps === "string" ? body.rpps.trim() : null;
  const signature = await applyPrescriptionTrustProviderSignature(
    attestation.id,
    providerId,
    { doctorEmail: attestation.doctorEmail, rpps },
  );
  ctx.response.status = 200;
  ctx.response.body = {
    ok: true,
    signed: true,
    providerId,
    signature,
  };
}

router.post("/api/prescriptions/trust/providers/mock/sign", async (ctx) => {
  try {
    await signWithProvider(ctx, "mock");
  } catch (err) {
    handleError(ctx, err);
  }
});

router.post("/api/prescriptions/trust/providers/luxtrust/sign", async (ctx) => {
  try {
    await signWithProvider(ctx, "luxtrust");
  } catch (err) {
    handleError(ctx, err);
  }
});

router.post("/api/prescriptions/trust/providers/docaposte/sign", async (ctx) => {
  try {
    await signWithProvider(ctx, "docaposte");
  } catch (err) {
    handleError(ctx, err);
  }
});

router.post("/api/prescriptions/trust/callback/:provider", async (ctx) => {
  const providerId = parsePrescriptionTrustProviderId(ctx.params.provider);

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

  try {
    const attestation = await prescriptionDoctorAttestationService.handleProviderCallback(
      providerId,
      body,
    );
    ctx.response.status = 200;
    ctx.response.body = {
      ok: true,
      status: attestation.status,
      attestedAt: attestation.attestedAt,
      declinedAt: attestation.declinedAt,
    };
  } catch (err) {
    handleError(ctx, err);
  }
});

router.get("/api/prescriptions/trust/providers", (ctx) => {
  const configured = prescriptionDoctorAttestationService.getConfiguredProviderId();
  const jurisdictions = listConfiguredJurisdictionProviders();
  const providers = (["email_link", "mock", "luxtrust", "docaposte"] as const).map(
    (id) => {
      const provider = getPrescriptionTrustProvider(id);
      return {
        id,
        label: provider.label,
        requiresExternalSigning: provider.requiresExternalSigning,
        configured: id === configured,
      };
    },
  );
  ctx.response.status = 200;
  ctx.response.body = { configured, jurisdictions, providers };
});

export const prescriptionTrustProviderRoutes = router;
