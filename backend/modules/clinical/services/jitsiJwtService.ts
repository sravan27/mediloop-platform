import { create, getNumericDate } from "djwt";
import type { TeleconsultJitsiRole } from "./teleconsultationJitsiTypes.ts";
import type { TeleconsultationJitsiPermissions } from "./teleconsultationJitsiTypes.ts";

export interface SignJitsiJwtInput {
  roomName: string;
  actorUserId: string;
  displayName: string;
  email?: string;
  tenantId: string | null;
  teleconsultationId: string;
  role: TeleconsultJitsiRole;
  permissions: TeleconsultationJitsiPermissions;
  nbf: Date;
  exp: Date;
}

/**
 * Signs Jitsi Prosody JWT (HS256) using djwt.
 * No PHI in payload — identifiers and display name only.
 */
export class JitsiJwtService {
  private readonly keyPromise: Promise<CryptoKey>;

  constructor(
    private readonly appId: string,
    appSecret: string,
    private readonly jitsiDomain: string,
  ) {
    const enc = new TextEncoder();
    const raw = enc.encode(appSecret);
    this.keyPromise = crypto.subtle.importKey(
      "raw",
      raw,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
  }

  async sign(input: SignJitsiJwtInput): Promise<string> {
    const key = await this.keyPromise;
    const moderator = input.role === "doctor";

    /** When the Jitsi deployment has lobby enabled, non-moderators wait until a moderator joins. */
    const lobbyBypass = moderator;

    const payload: Record<string, unknown> = {
      aud: "jitsi",
      iss: this.appId,
      sub: this.jitsiDomain,
      room: input.roomName,
      exp: getNumericDate(input.exp),
      nbf: getNumericDate(input.nbf),
      context: {
        user: {
          id: input.actorUserId,
          name: input.displayName,
          email: input.email ?? "",
          avatar: "",
          moderator,
          lobby_bypass: lobbyBypass,
        },
        features: {
          livestreaming: false,
          recording: false,
          "screen-sharing": true,
          "outbound-call": false,
        },
        mediloop: {
          teleconsultationId: input.teleconsultationId,
          tenantId: input.tenantId ?? "",
          role: input.role,
          canModerate: input.permissions.canModerate,
        },
      },
    };

    return await create({ alg: "HS256", typ: "JWT" }, payload, key);
  }
}
