/**
 * Runs backend tests with SKIP_AUTH_RESEND_ROUTES=1 and DISABLE_OUTBOUND_EMAILS=1 so
 * the suite does not call Resend (saves quota). Direct Resend API tests in
 * emailSend.test.ts remain opt-in via RUN_RESEND_TESTS=1.
 *
 * Excludes test files that are primarily about sending or verifying outbound email
 * (registration / verification / password reset), plus login tests that register against
 * a live API, so CI and local runs stay quiet.
 *
 * Usage (from repo root): cd backend && deno task test-backend-no-email
 */
import { walk } from "https://deno.land/std@0.224.0/fs/walk.ts";
import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";

const scriptDir = dirname(fromFileUrl(import.meta.url));
const backendRoot = join(scriptDir, "..");
const testsDir = join(backendRoot, "..", "tests", "backend");

/** Do not run these files in the no-email suite (they target or assert outbound email). */
const SKIP_EMAIL_TEST_FILES = new Set([
  "emailSend.test.ts",
  "registration.test.ts",
  "emailVerification.test.ts",
  "passwordReset.test.ts",
  /** Registers users and hits live API; keep out of no-email CI bundle. */
  "login.test.ts",
]);

const testFiles: string[] = [];
for await (const entry of walk(testsDir, {
  includeDirs: false,
  match: [/\.test\.ts$/],
})) {
  if (SKIP_EMAIL_TEST_FILES.has(entry.name)) continue;
  testFiles.push(entry.path);
}
testFiles.sort();

const child = new Deno.Command(Deno.execPath(), {
  args: [
    "test",
    "--allow-net",
    "--allow-env",
    "--allow-read",
    "--allow-run",
    "--unstable-kv",
    ...testFiles,
  ],
  cwd: backendRoot,
  env: {
    ...Deno.env.toObject(),
    SKIP_AUTH_RESEND_ROUTES: "1",
    DISABLE_OUTBOUND_EMAILS: "1",
  },
  stdout: "inherit",
  stderr: "inherit",
});

const { code, success } = await child.output();
Deno.exit(success ? 0 : code);
