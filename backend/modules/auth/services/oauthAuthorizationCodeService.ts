import { postgresService } from "../../../shared/services/postgresService.ts";
import { verifyPkceS256 } from "./oauthPkce.ts";

const CODE_TTL_SECONDS = 90;

export type AuthorizationCodeRow = {
  id: string;
  user_id: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: string;
  state: string | null;
  return_to: string | null;
};

async function hashCode(plain: string): Promise<string> {
  const data = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generatePlainCode(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createAuthorizationCode(input: {
  userId: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state?: string | null;
  returnTo?: string | null;
}): Promise<{ code: string; expiresAt: Date }> {
  const plain = generatePlainCode();
  const codeHash = await hashCode(plain);
  const expiresAt = new Date(Date.now() + CODE_TTL_SECONDS * 1000);

  await postgresService.query(
    `INSERT INTO auth.oauth_authorization_codes
       (code_hash, user_id, client_id, redirect_uri, code_challenge,
        code_challenge_method, state, return_to, expires_at)
     VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8, $9)`,
    [
      codeHash,
      input.userId,
      input.clientId,
      input.redirectUri,
      input.codeChallenge,
      input.codeChallengeMethod,
      input.state ?? null,
      input.returnTo ?? null,
      expiresAt.toISOString(),
    ],
  );

  return { code: plain, expiresAt };
}

export async function consumeAuthorizationCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<AuthorizationCodeRow | null> {
  const codeHash = await hashCode(input.code);

  const found = await postgresService.query(
    `SELECT id::text, user_id::text, client_id, redirect_uri,
            code_challenge, code_challenge_method, state, return_to
     FROM auth.oauth_authorization_codes
     WHERE code_hash = $1
       AND client_id = $2
       AND redirect_uri = $3
       AND consumed_at IS NULL
       AND expires_at > now()
     LIMIT 1`,
    [codeHash, input.clientId, input.redirectUri],
  );

  if (!found.rows.length) return null;

  const row = found.rows[0] as AuthorizationCodeRow;

  const pkceOk = await verifyPkceS256(
    input.codeVerifier,
    row.code_challenge,
  );
  if (!pkceOk) return null;

  const consumed = await postgresService.query(
    `UPDATE auth.oauth_authorization_codes
     SET consumed_at = now()
     WHERE id = $1::uuid AND consumed_at IS NULL
     RETURNING id`,
    [row.id],
  );
  if (!consumed.rows.length) return null;

  return row;
}

export function authorizationCodeTtlSeconds(): number {
  return CODE_TTL_SECONDS;
}
