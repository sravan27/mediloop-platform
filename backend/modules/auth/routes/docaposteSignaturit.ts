import { Router } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  performDocaposteSignaturitSandboxAuth,
} from "../services/docaposteSignaturitSandboxService.ts";

/**
 * Docaposte / Signaturit sandbox endpoints for French prescriber qualified signature (dev).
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

export { docaposteSignaturitRoutes };
