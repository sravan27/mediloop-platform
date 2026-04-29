/**
 * When true, Mediloop must not call Resend (or other outbound email providers).
 * Use in CI and local runs to avoid consuming provider quotas.
 */
export function isOutboundEmailDisabled(): boolean {
  const v = Deno.env.get("DISABLE_OUTBOUND_EMAILS")?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}
