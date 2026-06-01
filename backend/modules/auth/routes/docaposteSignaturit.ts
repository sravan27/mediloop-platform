import { Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  performDocaposteSignaturitSandboxAuth,
} from "../services/docaposteSignaturitSandboxService.ts";

/**
 * Docaposte / Signaturit endpoints for French prescriber qualified signature.
 * Not a CPAM ordonnance sécurisée integration — paper-upload attestation only.
 */
const docaposteSignaturitRoutes = new Router();

docaposteSignaturitRoutes.post("/api/docaposte/signaturit/auth", async (ctx) => {
  try {
    let body: Record<string, unknown> = {};
    try {
      body = (await ctx.request.body({ type: "json" }).value) as Record<
        string,
        unknown
      >;
    } catch {
      body = {};
    }

    const attestationId = typeof body.attestationId === "string"
      ? body.attestationId
      : undefined;
    const doctorEmail = typeof body.doctorEmail === "string"
      ? body.doctorEmail
      : undefined;
    const rpps = typeof body.rpps === "string" ? body.rpps : undefined;

    const response = await performDocaposteSignaturitSandboxAuth({
      attestationId,
      doctorEmail,
      rpps,
    });

    ctx.response.type = "json";
    ctx.response.body = response;
  } catch (error) {
    console.error("Docaposte/Signaturit auth error:", error);
    ctx.response.status = 500;
    ctx.response.type = "json";
    ctx.response.body = {
      success: false,
      error: "Docaposte / Signaturit authentication failed",
      timestamp: new Date().toISOString(),
    };
  }
});

docaposteSignaturitRoutes.get(
  "/api/docaposte/signaturit/prescription-attestation",
  async (ctx) => {
    const token = ctx.request.url.searchParams.get("token")?.trim() ?? "";
    if (!token) {
      ctx.response.status = 400;
      ctx.response.body = { error: "token is required", code: "invalid_token" };
      return;
    }

    try {
      const { initiateDocapostePrescriptionAttestationSigning } = await import(
        "../services/docapostePrescriptionSignaturitService.ts"
      );
      const signUrl = await initiateDocapostePrescriptionAttestationSigning(token);
      ctx.response.redirect(signUrl);
    } catch (err) {
      console.error("[docaposte/signaturit] initiate failed:", err);
      const message = err instanceof Error ? err.message : "Signaturit signing failed";
      const status = typeof err === "object" && err !== null && "status" in err &&
          typeof (err as { status: unknown }).status === "number"
        ? (err as { status: number }).status
        : 500;
      ctx.response.status = status;
      ctx.response.body = { error: message };
    }
  },
);

docaposteSignaturitRoutes.post("/api/docaposte/signaturit/webhook", async (ctx) => {
  let payload: Record<string, unknown>;
  try {
    payload = (await ctx.request.body({ type: "json" }).value) as Record<
      string,
      unknown
    >;
  } catch {
    try {
      const form = await ctx.request.body({ type: "form" }).value;
      payload = Object.fromEntries(form.entries());
    } catch {
      ctx.response.status = 400;
      ctx.response.body = { error: "Invalid webhook payload" };
      return;
    }
  }

  try {
    const { handleDocaposteSignaturitWebhook } = await import(
      "../services/docapostePrescriptionSignaturitService.ts"
    );
    const result = await handleDocaposteSignaturitWebhook(payload);
    ctx.response.status = 200;
    ctx.response.body = { ok: true, processed: Boolean(result) };
  } catch (err) {
    console.error("[docaposte/signaturit] webhook failed:", err);
    ctx.response.status = 500;
    ctx.response.body = { error: "Webhook processing failed" };
  }
});

export { docaposteSignaturitRoutes };
