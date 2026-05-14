/**
 * Phase 2 PR 8 — singleton factories for the packaging vertical.
 *
 * Two services land here:
 *
 *   - PackagingService     — pharmacist-facing (create / seal / read).
 *   - DeliveryScanService  — driver-facing (scan endpoint).
 *
 * Both stay trivially constructable in the service module. The
 * factory exists so routes can lazy-resolve the singleton at
 * request time (which keeps env-driven config out of import time
 * and lets tests inject mocks).
 */

import { PackagingService } from "./packagingService.ts";
import { DeliveryScanService } from "./deliveryScanService.ts";

export { PackagingService } from "./packagingService.ts";
export { DeliveryScanService } from "./deliveryScanService.ts";
export type { DeliveryScanCaller } from "./deliveryScanService.ts";

let cachedPackaging: PackagingService | null = null;
let cachedScan: DeliveryScanService | null = null;

export function defaultPackagingService(): PackagingService {
  if (cachedPackaging) return cachedPackaging;
  cachedPackaging = new PackagingService();
  return cachedPackaging;
}

export function defaultDeliveryScanService(): DeliveryScanService {
  if (cachedScan) return cachedScan;
  cachedScan = new DeliveryScanService();
  return cachedScan;
}

/** Test-only — drop both cached singletons. */
export function _resetPackagingServicesForTests(): void {
  cachedPackaging = null;
  cachedScan = null;
}
