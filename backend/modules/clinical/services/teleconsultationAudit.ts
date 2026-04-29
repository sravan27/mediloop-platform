import type { TeleconsultAuditEvent } from "./teleconsultationJitsiTypes.ts";

/**
 * Teleconsultation audit trail (Mediloop control plane).
 * v1: log token issuance; structure ready for join/leave/end events.
 */
export class TeleconsultationAuditService {
  async log(event: TeleconsultAuditEvent): Promise<void> {
    console.log("[teleconsult-audit]", JSON.stringify(event));
  }
}
