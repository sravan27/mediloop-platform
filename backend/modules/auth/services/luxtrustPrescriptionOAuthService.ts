import { config } from "../../../shared/config/env.ts";
import { kvStore } from "../../../shared/services/kvStore.ts";
import { prescriptionDoctorAttestationRepository } from "../../prescriptions/repositories/prescriptionDoctorAttestationRepository.ts";
import { completeLuxTrustPrescriptionSignatureFromOAuth } from "../../prescriptions/trust/adapters/luxtrustPrescriptionTrustAdapter.ts";
import { parsePrescriptionTrustProviderId } from "../../prescriptions/trust/types/prescriptionTrustProvider.types.ts";
import {
  assertLuxTrustPrescriptionOAuthReady,
  getLuxTrustOAuthConfig,
} from "./luxtrustOAuthConfig.ts";

const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

type LuxTrustPrescriptionOAuthState = {
  token: string;
  attestationId: string;
  doctorEmail: string;
};

type LuxTrustTokenResponse = {
  access_token?: string;
  id_token?: string;
  token_type?: string;
  expires_in?: number;
  scope?: string;
};

type LuxTrustUserInfo = {
  sub?: string;
  given_name?: string;
  family_name?: string;
  name?: string;
  email?: string;
};

export class LuxTrustPrescriptionOAuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "LuxTrustPrescriptionOAuthError";
  }
}

async function storeOAuthState(state: string, payload: LuxTrustPrescriptionOAuthState) {
  await kvStore.set(["luxtrust_prescription_oauth", state], payload, {
    expireIn: OAUTH_STATE_TTL_MS,
  });
}

async function consumeOAuthState(
  state: string,
): Promise<LuxTrustPrescriptionOAuthState | null> {
  const key = ["luxtrust_prescription_oauth", state];
  const payload = await kvStore.get<LuxTrustPrescriptionOAuthState>(key);
  if (!payload) return null;
  await kvStore.delete(key);
  return payload;
}

function buildAuthorizeUrl(state: string): string {
  const oauth = getLuxTrustOAuthConfig();
  const url = new URL(oauth.authorizeUrl);
  url.searchParams.set("client_id", (Deno.env.get("LUXTRUST_CLIENT_ID") ?? config.LUXTRUST_CLIENT_ID).trim());
  url.searchParams.set("redirect_uri", oauth.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", oauth.scope);
  url.searchParams.set("state", state);
  return url.toString();
}

async function exchangeAuthorizationCode(code: string): Promise<LuxTrustTokenResponse> {
  const oauth = getLuxTrustOAuthConfig();
  const res = await fetch(oauth.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: oauth.redirectUri,
      client_id: (Deno.env.get("LUXTRUST_CLIENT_ID") ?? config.LUXTRUST_CLIENT_ID).trim(),
      client_secret: (Deno.env.get("LUXTRUST_CLIENT_SECRET") ?? config.LUXTRUST_CLIENT_SECRET).trim(),
    }),
  });

  const payload = await res.json() as LuxTrustTokenResponse & { error?: string };
  if (!res.ok || !payload.access_token) {
    throw new LuxTrustPrescriptionOAuthError(
      payload.error ?? "LuxTrust token exchange failed",
      502,
      "luxtrust_token_exchange_failed",
    );
  }
  return payload;
}

async function fetchLuxTrustUserInfo(
  accessToken: string,
): Promise<LuxTrustUserInfo | null> {
  const userinfoUrl = getLuxTrustOAuthConfig().userinfoUrl;
  if (!userinfoUrl) return null;

  const res = await fetch(userinfoUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  return await res.json() as LuxTrustUserInfo;
}

export async function initiateLuxTrustPrescriptionAttestationOAuth(
  token: string,
): Promise<string> {
  assertLuxTrustPrescriptionOAuthReady();

  const attestation = await prescriptionDoctorAttestationRepository.getByToken(token);
  if (!attestation) {
    throw new LuxTrustPrescriptionOAuthError(
      "Attestation link not found",
      404,
      "attestation_not_found",
    );
  }

  if (parsePrescriptionTrustProviderId(attestation.provider) !== "luxtrust") {
    throw new LuxTrustPrescriptionOAuthError(
      "This attestation does not use LuxTrust",
      409,
      "provider_mismatch",
    );
  }

  const state = crypto.randomUUID();
  await storeOAuthState(state, {
    token: attestation.token,
    attestationId: attestation.id,
    doctorEmail: attestation.doctorEmail,
  });

  return buildAuthorizeUrl(state);
}

export async function completeLuxTrustPrescriptionAttestationOAuth(input: {
  code: string;
  state: string;
}): Promise<{ redirectUrl: string }> {
  assertLuxTrustPrescriptionOAuthReady();

  const oauthState = await consumeOAuthState(input.state);
  if (!oauthState) {
    throw new LuxTrustPrescriptionOAuthError(
      "OAuth session expired or invalid",
      400,
      "invalid_oauth_state",
    );
  }

  const tokens = await exchangeAuthorizationCode(input.code);
  const userinfo = tokens.access_token
    ? await fetchLuxTrustUserInfo(tokens.access_token)
    : null;

  const sessionId = userinfo?.sub ?? crypto.randomUUID();
  const verificationId = `LUX-${sessionId.slice(0, 12).toUpperCase()}`;

  await completeLuxTrustPrescriptionSignatureFromOAuth({
    attestationId: oauthState.attestationId,
    doctorEmail: oauthState.doctorEmail,
    sessionId,
    verificationId,
    profile: userinfo
      ? {
        id: userinfo.sub ?? sessionId,
        firstName: userinfo.given_name ?? null,
        lastName: userinfo.family_name ?? null,
        fullName: userinfo.name ?? null,
        email: userinfo.email ?? oauthState.doctorEmail,
      }
      : null,
    externalReference: sessionId,
  });

  const frontendBase = (Deno.env.get("FRONTEND_URL") ?? config.FRONTEND_URL).replace(
    /\/$/,
    "",
  );
  const redirectUrl =
    `${frontendBase}/prescription-attest?token=${encodeURIComponent(oauthState.token)}&luxtrust_signed=1`;

  return { redirectUrl };
}
