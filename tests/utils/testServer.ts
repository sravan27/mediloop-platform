/**
 * Spawns `backend/test-server.ts` for integration tests that need the real API stack
 * against `TEST_DATABASE_URL` (same idea as production, isolated port). Callers of
 * `TestServer` are expected to be scenario tests: keep them reliable and in sync
 * with real behavior—see `emailVerification` and other suites under `tests/backend/`.
 */

import { dirname, fromFileUrl, join } from "https://deno.land/std@0.224.0/path/mod.ts";

/** `backend/` directory (works when `deno test` cwd is repo root or `backend/`) */function resolveBackendDir(): string {
  const utilsDir = dirname(fromFileUrl(import.meta.url));
  return join(utilsDir, "..", "..", "backend");
}

export class TestServer {
  private process: Deno.ChildProcess | null = null;
  private port: number;
  private baseUrl: string;

  constructor(port = 8001) {
    this.port = port;
    // Use loopback IP: on some Windows setups Deno fetch to `localhost` with a port can
    // be mishandled (bad URL in errors, connection refused). 127.0.0.1 is reliable.
    this.baseUrl = `http://127.0.0.1:${port}`;
  }

  /**
   * Start the test server
   */
  async start(): Promise<void> {
    console.log(`\n🚀 Starting test server on port ${this.port}...`);

    // Set test port
    Deno.env.set("TEST_PORT", this.port.toString());

    const backendDir = resolveBackendDir();
    const testServerScript = join(backendDir, "test-server.ts");

    // Start server process - use "null" to discard output and prevent buffer overflow
    const command = new Deno.Command("deno", {
      args: [
        "run",
        "--allow-net",
        "--allow-env",
        "--allow-read",
        "--allow-run",
        "--unstable-kv",
        testServerScript,
      ],
      cwd: backendDir,
      stdout: "null", // ✅ Use "null" to discard output (prevents buffer overflow)
      stderr: "null", // ✅ Use "null" to discard errors (prevents buffer overflow)
    });

    this.process = command.spawn();
    // ✅ DON'T capture processStatus here - it creates a resource leak warning
    // We'll handle the status promise only in stop() where it's actually used

    // Wait for server to be ready
    await this.waitForServer();
    console.log(`✅ Test server ready at ${this.baseUrl}\n`);
  }

  /**
   * Stop the test server
   */
  async stop(): Promise<void> {
    if (this.process) {
      console.log("\n🛑 Stopping test server...");

      try {
        // Kill the process
        this.process.kill("SIGTERM");

        // ✅ Capture and await the status promise HERE (in the same test where it completes)
        // This prevents resource leak warnings about promises started in one test and completed in another
        await this.process.status;
      } catch (error) {
        // Process already terminated or other error - that's okay
        console.log("  ℹ️  Process cleanup completed");
      }

      this.process = null;
      console.log("✅ Test server stopped\n");
    }
  }

  /**
   * Wait for the server to be ready by polling the health endpoint
   */
  private async waitForServer(maxAttempts = 30): Promise<void> {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const response = await fetch(`${this.baseUrl}/health`, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) {
          return;
        }
      } catch {
        // Server not ready yet
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error("Test server failed to start within timeout period");
  }

  /**
   * Get the base URL of the test server
   */
  getBaseUrl(): string {
    return this.baseUrl;
  }
}
