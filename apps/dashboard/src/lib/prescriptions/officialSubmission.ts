/**
 * Frontend PR 5 — single source of truth for the "official prescription
 * submission" feature flag.
 *
 * The toggle is driven by the Vite env var
 * `VITE_PRESCRIPTION_OFFICIAL_SUBMISSION_ENABLED` and defaults to
 * `false`. Until the official integration ships, every sign /
 * routing surface MUST surface a small disclosure note that we
 * have not transmitted to the official prescription registry.
 *
 * Implementation notes:
 *   - We never render a fake QR code, regardless of the flag value.
 *   - We never call any "submit to official registry" endpoint —
 *     that endpoint does not exist yet. The flag only controls UI
 *     copy.
 */

const FLAG_NAME = "VITE_PRESCRIPTION_OFFICIAL_SUBMISSION_ENABLED";

function readEnvFlag(): string | undefined {
  // Vite injects `import.meta.env`; tests under @vitest-environment
  // jsdom expose the same shape.
  try {
    const meta = import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    };
    return meta.env?.[FLAG_NAME];
  } catch {
    return undefined;
  }
}

/**
 * True iff the official-submission feature is enabled in this build.
 * The default (no flag set, or any value other than the strings
 * `"true"` / `"1"`) is `false`.
 */
export function isOfficialSubmissionEnabled(): boolean {
  const raw = readEnvFlag();
  return raw === "true" || raw === "1";
}
