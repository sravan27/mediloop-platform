import { config } from "../../../shared/config/env.ts";
import { isDocaposteSignaturitProductionConfigured } from "./docaposteSignaturitSandboxService.ts";

export type DocaposteSignaturitConfig = {
  apiBaseUrl: string;
  apiKey: string;
  webhookUrl: string;
};

function isDocaposteSandboxEnabled(): boolean {
  const flag = (Deno.env.get("DOCAPOSTE_SIGNATURIT_SANDBOX") ?? "1").trim()
    .toLowerCase();
  return flag !== "0" && flag !== "false";
}

export function getSignaturitApiKey(): string {
  return (Deno.env.get("SIGNATURIT_API_KEY") ??
    Deno.env.get("DOCAPOSTE_SIGNATURIT_API_KEY") ?? "").trim();
}

export function getDocaposteSignaturitConfig(): DocaposteSignaturitConfig {
  const serviceUrl = (Deno.env.get("SERVICE_URL") ?? config.SERVICE_URL).replace(
    /\/$/,
    "",
  );
  const defaultBase = isDocaposteSandboxEnabled()
    ? "https://api.sandbox.signaturit.com/v3"
    : "https://api.signaturit.com/v3";
  const apiBaseUrl = (Deno.env.get("SIGNATURIT_API_BASE_URL") ?? defaultBase)
    .trim()
    .replace(/\/$/, "");

  return {
    apiBaseUrl,
    apiKey: getSignaturitApiKey(),
    webhookUrl: `${serviceUrl}/api/docaposte/signaturit/webhook`,
  };
}

export function isDocapostePrescriptionSignaturitReady(): boolean {
  if (!isDocaposteSignaturitProductionConfigured()) return false;
  const { apiKey, apiBaseUrl } = getDocaposteSignaturitConfig();
  return Boolean(apiKey && apiBaseUrl);
}

export function assertDocapostePrescriptionSignaturitReady(): void {
  if (!isDocaposteSignaturitProductionConfigured()) {
    throw new Error(
      "Docaposte / Signaturit production is not enabled — set SIGNATURIT_API_KEY and DOCAPOSTE_SIGNATURIT_SANDBOX=0",
    );
  }
  const { apiKey } = getDocaposteSignaturitConfig();
  if (!apiKey) {
    throw new Error("SIGNATURIT_API_KEY (or DOCAPOSTE_SIGNATURIT_API_KEY) is required");
  }
}
