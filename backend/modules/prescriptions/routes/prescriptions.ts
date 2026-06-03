/**
 * Phase 2 PR 1 — Prescription drafting routes.
 * Phase 2 PR 4 — Listing / read routes.
 * Phase 2 PR 2 — Clinical validation + signing routes.
 *
 * Surface area:
 *   POST  /api/prescriptions               — create a draft prescription
 *   POST  /api/prescriptions/:id/items     — add a medication line to a draft
 *   PATCH /api/prescriptions/:id           — patch editable fields of a draft
 *   POST  /api/prescriptions/:id/validate  — flip draft -> clinically_validated
 *   POST  /api/prescriptions/:id/sign      — flip clinically_validated -> signed
 *   GET   /api/prescriptions               — list (cursor-paginated, scoped)
 *   GET   /api/prescriptions/:id           — single prescription (scoped)
 *   GET   /api/prescriptions/:id/items     — items of a prescription (scoped)
 *
 * All routes are protected by:
 *   1. The global `authMiddleware` (mounted in `backend/main.ts`) which
 *      populates `ctx.state.user`.
 *   2. The global `activeContextMiddleware` which resolves
 *      `ctx.state.activeContext = { tenantId, membershipId, tenantRole, source }`
 *      (and 403s before reaching this router if missing/invalid).
 *   3. POST/PATCH routes additionally use a local `requireRole` guard
 *      restricted to prescriber role names — defence in depth on top of
 *      the service-level prescriber check.
 *   4. GET routes do NOT use a role guard — patients, doctors, vets,
 *      dentists, midwives all need read access. The service decides what
 *      scope each role gets (see `services/visibility.ts`).
 *
 * The handlers are exported individually so tests can exercise them with a
 * fabricated Oak `Context` without spinning up a server.
 */

import { Context, Router, RouterContext } from "oak";
import { requireRole } from "../../auth/middleware/roleMiddleware.ts";
import type { ResolvedActiveContext } from "../../auth/types/activeContext.ts";
import { prescriptionService } from "../services/prescriptionService.ts";
import {
  PrescriptionService,
  type PrescriptionActor,
} from "../services/prescriptionService.ts";
import {
  PrescriptionRoutingService,
  prescriptionRoutingService,
} from "../services/prescriptionRoutingService.ts";
import { PrescriptionServiceError } from "../services/errors.ts";
import { prescriptionUploadRoutes } from "./prescriptionUploadRoutes.ts";

const PRESCRIBER_ROLES = ["doctor", "veterinarian", "dentist", "midwife"];
const ROUTING_ROLES = [
  "patient",
  "doctor",
  "veterinarian",
  "dentist",
  "midwife",
  "cabinet_owner",
  "doctor_owner",
  "superadmin",
];

const router = new Router();
const prescriberGuard = requireRole(PRESCRIBER_ROLES);
const patientGuard = requireRole(["patient"]);
const routingGuard = requireRole(ROUTING_ROLES);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPrescriptionIdParam(value: string): boolean {
  return UUID_RE.test(value.trim());
}

/**
 * Pulls `(userId, role, tenantId, membershipId, ...)` out of the request
 * context. Returns `null` if any required field is missing — handler maps
 * that to 401. This is defensive: `activeContextMiddleware` already 403s
 * when the active context can't be resolved, so callers should rarely see
 * this branch.
 */
function buildActor(ctx: Context): PrescriptionActor | null {
  const user = (ctx.state as { user?: { id?: string; role?: string } }).user;
  const active = (ctx.state as { activeContext?: ResolvedActiveContext })
    .activeContext;

  if (!user?.id || !active?.tenantId || !active?.membershipId) {
    return null;
  }

  const forwarded = ctx.request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || ctx.request.ip ||
    undefined;
  const userAgent = ctx.request.headers.get("user-agent") ?? undefined;
  const requestId = ctx.response.headers.get("X-Request-Id") ?? undefined;

  return {
    userId: user.id,
    role: user.role ?? "",
    tenantId: active.tenantId,
    membershipId: active.membershipId,
    ipAddress,
    userAgent,
    requestId,
  };
}

/**
 * Marshals any error into the JSON shape the global error handler uses
 * (`{ error, requestId }`) and sets a sensible HTTP status. Service-layer
 * `PrescriptionServiceError`s carry their own status; anything else gets
 * a 500.
 */
function postgresErrorFields(
  err: unknown,
): { code: string; message: string } | null {
  if (!err || typeof err !== "object") return null;
  const fields = (err as { fields?: { code?: unknown; message?: unknown } })
    .fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  if (!code && !message) return null;
  return { code, message };
}

function isMissingPrescriptionSignedSnapshotsTable(err: unknown): boolean {
  const pg = postgresErrorFields(err);
  if (!pg) return false;
  return (
    pg.code === "42P01" &&
    pg.message.toLowerCase().includes("prescription_signed_snapshots")
  );
}

function writeError(ctx: Context, err: unknown): void {
  if (err instanceof PrescriptionServiceError) {
    ctx.response.status = err.status;
    ctx.response.type = "json";
    ctx.response.body = {
      error: err.message,
      code: err.code,
      details: err.details,
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  if (isMissingPrescriptionSignedSnapshotsTable(err)) {
    console.error("[prescriptionRoutes] signing schema missing:", err);
    ctx.response.status = 503;
    ctx.response.type = "json";
    ctx.response.body = {
      error:
        "Prescription signing is not available: database migration 076 (prescription_signed_snapshots) has not been applied. Run: MEDILOOP_IGNORE_TEST_DATABASE_URL=1 deno run -A backend/scripts/apply-prescription-sign-migration.ts",
      code: "prescription_signing_schema_missing",
      requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
    };
    return;
  }
  console.error("[prescriptionRoutes] unexpected error:", err);
  ctx.response.status = 500;
  ctx.response.type = "json";
  ctx.response.body = {
    error: "Internal Server Error",
    requestId: ctx.response.headers.get("X-Request-Id") ?? undefined,
  };
}

async function readJsonBody(ctx: Context): Promise<unknown> {
  try {
    return await ctx.request.body({ type: "json" }).value;
  } catch {
    throw PrescriptionServiceError.badRequest(
      "invalid_json",
      "Request body must be valid JSON.",
    );
  }
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions
// ---------------------------------------------------------------------------

export function createDraftHandler(service: PrescriptionService = prescriptionService) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const body = (await readJsonBody(ctx)) as Record<string, unknown>;
      const rx = await service.createDraft(actor, {
        countryCode: body.countryCode as never,
        patientId: String(body.patientId ?? ""),
        animalId: (body.animalId as string | null | undefined) ?? null,
        prescriptionType: body.prescriptionType as never,
        recurrenceType: body.recurrenceType as never,
        clinicalContext: (body.clinicalContext as string | null | undefined) ??
          null,
        jurisdictionSource:
          typeof body.jurisdictionSource === "string"
            ? body.jurisdictionSource
            : null,
      });

      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { prescription: rx };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:id/items
// ---------------------------------------------------------------------------

export function addItemHandler(service: PrescriptionService = prescriptionService) {
  return async (ctx: RouterContext<"/api/prescriptions/:id/items">): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const prescriptionId = ctx.params.id ?? "";

    try {
      const body = (await readJsonBody(ctx)) as Record<string, unknown>;
      const item = await service.addItem(actor, prescriptionId, {
        medicationCode: String(body.medicationCode ?? ""),
        medicationCodeSystem: body.medicationCodeSystem as never,
        medicationName: String(body.medicationName ?? ""),
        activeSubstance: (body.activeSubstance as string | null | undefined) ??
          null,
        dosageForm: (body.dosageForm as string | null | undefined) ?? null,
        strength: (body.strength as string | null | undefined) ?? null,
        prescribedQuantity: Number(body.prescribedQuantity),
        unit: String(body.unit ?? ""),
        boxSize: body.boxSize == null ? null : Number(body.boxSize),
        doseAmount: body.doseAmount == null ? null : Number(body.doseAmount),
        doseUnit: (body.doseUnit as string | null | undefined) ?? null,
        frequencyPerDay: body.frequencyPerDay == null
          ? null
          : Number(body.frequencyPerDay),
        durationDays: body.durationDays == null
          ? null
          : Number(body.durationDays),
        route: (body.route as string | null | undefined) ?? null,
        substitutionAllowed: body.substitutionAllowed === undefined
          ? undefined
          : Boolean(body.substitutionAllowed),
        genericGroupCode:
          (body.genericGroupCode as string | null | undefined) ?? null,
        isControlledOrSecured: body.isControlledOrSecured === undefined
          ? undefined
          : Boolean(body.isControlledOrSecured),
        instructions: (body.instructions as string | null | undefined) ?? null,
        structuredDosage: body.structuredDosage === undefined
          ? null
          : (body.structuredDosage as never),
      });

      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { item };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// PATCH /api/prescriptions/:id/items/:itemId
// ---------------------------------------------------------------------------

export function updateItemHandler(service: PrescriptionService = prescriptionService) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/items/:itemId">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const prescriptionId = ctx.params.id ?? "";
    const itemId = ctx.params.itemId ?? "";

    try {
      const body = (await readJsonBody(ctx)) as Record<string, unknown>;
      const item = await service.updateItem(actor, prescriptionId, itemId, {
        prescribedQuantity: body.prescribedQuantity == null
          ? undefined
          : Number(body.prescribedQuantity),
        unit: body.unit == null ? undefined : String(body.unit),
        instructions: body.instructions === undefined
          ? undefined
          : (body.instructions as string | null),
        structuredDosage: body.structuredDosage === undefined
          ? undefined
          : (body.structuredDosage as never),
        doseAmount: body.doseAmount == null ? undefined : Number(body.doseAmount),
        doseUnit: (body.doseUnit as string | null | undefined) ?? undefined,
        frequencyPerDay: body.frequencyPerDay == null
          ? undefined
          : Number(body.frequencyPerDay),
        durationDays: body.durationDays == null
          ? undefined
          : Number(body.durationDays),
        route: body.route === undefined
          ? undefined
          : (body.route as string | null),
      });

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { item };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// PATCH /api/prescriptions/:id
// ---------------------------------------------------------------------------

export function updateDraftHandler(service: PrescriptionService = prescriptionService) {
  return async (ctx: RouterContext<"/api/prescriptions/:id">): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const prescriptionId = ctx.params.id ?? "";

    try {
      const body = (await readJsonBody(ctx)) as Record<string, unknown>;
      const rx = await service.updateDraft(actor, prescriptionId, body);

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { prescription: rx };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:id/validate
// ---------------------------------------------------------------------------

/**
 * `validate` and `sign` are status-transition routes — they take no
 * request body. (We accept and ignore any JSON body the client sends
 * to be forgiving; the service doesn't need it.)
 */
export function validatePrescriptionHandler(
  service: PrescriptionService = prescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/validate">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const rx = await service.validate(actor, ctx.params.id ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { prescription: rx };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:id/sign
// ---------------------------------------------------------------------------

export function signPrescriptionHandler(
  service: PrescriptionService = prescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/sign">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const rx = await service.sign(actor, ctx.params.id ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { prescription: rx };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/prescriptions
// ---------------------------------------------------------------------------

export function listPrescriptionsHandler(
  service: PrescriptionService = prescriptionService,
) {
  return async (ctx: Context): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      // Oak gives us `ctx.request.url.searchParams` — use the raw string
      // values directly; the service parses + validates.
      const sp = ctx.request.url.searchParams;
      const page = await service.list(actor, {
        limit: sp.get("limit"),
        cursor: sp.get("cursor"),
        status: sp.get("status"),
        createdAfter: sp.get("createdAfter"),
        createdBefore: sp.get("createdBefore"),
      });

      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = {
        items: page.items,
        nextCursor: page.nextCursor,
      };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/prescriptions/:id
// Static paths under /api/prescriptions/ (e.g. `orders`) must be mounted
// in main.ts BEFORE this router — see patientPharmacyOrdersRoutes.
// ---------------------------------------------------------------------------

export function getPrescriptionHandler(
  service: PrescriptionService = prescriptionService,
) {
  return async (ctx: RouterContext<"/api/prescriptions/:id">): Promise<void> => {
    const prescriptionId = ctx.params.id ?? "";
    if (!isPrescriptionIdParam(prescriptionId)) {
      ctx.response.status = 404;
      ctx.response.type = "json";
      ctx.response.body = {
        error: "Prescription not found.",
        code: "prescription_not_found",
      };
      return;
    }

    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const rx = await service.getById(actor, prescriptionId);
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { prescription: rx };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// GET /api/prescriptions/:id/items
// ---------------------------------------------------------------------------

export function listPrescriptionItemsHandler(
  service: PrescriptionService = prescriptionService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/items">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    try {
      const items = await service.listItems(actor, ctx.params.id ?? "");
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = { items };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

/**
 * Patient or prescriber reads the patient's default pharmacy for routing UI.
 */
export function getPatientPreferredPharmacyHandler(
  service: PrescriptionRoutingService = prescriptionRoutingService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/patient-preferred-pharmacy">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const prescriptionId = ctx.params.id ?? "";
    try {
      const result = await service.getPatientPreferredPharmacy(
        actor,
        prescriptionId,
      );
      ctx.response.status = 200;
      ctx.response.type = "json";
      ctx.response.body = result;
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// POST /api/prescriptions/:id/route-to-pharmacy  (Phase 2 PR 3)
// ---------------------------------------------------------------------------

/**
 * Patient or prescriber routes a signed prescription to a pharmacy.
 *
 *   body: { pharmacyTenantId?: string }
 *
 * No body (or `{}`) falls back to the **patient's**
 * `auth.users.preferred_pharmacy_tenant_id`.
 * Returns 201 with the new inbox row. Service handles all validation
 * and surfaces typed errors via `PrescriptionServiceError`.
 */
export function routeToPharmacyHandler(
  service: PrescriptionRoutingService = prescriptionRoutingService,
) {
  return async (
    ctx: RouterContext<"/api/prescriptions/:id/route-to-pharmacy">,
  ): Promise<void> => {
    const actor = buildActor(ctx);
    if (!actor) {
      ctx.response.status = 401;
      ctx.response.type = "json";
      ctx.response.body = { error: "Authentication required" };
      return;
    }

    const prescriptionId = ctx.params.id ?? "";

    try {
      // Body is optional — accept empty / no body as "use default".
      let body: Record<string, unknown> = {};
      const hasJsonBody = (ctx.request.headers.get("content-length") ?? "") !==
          "0" && ctx.request.headers.get("content-type")?.includes("json");
      if (hasJsonBody) {
        body = (await readJsonBody(ctx)) as Record<string, unknown>;
      }

      const pharmacyTenantId =
        typeof body.pharmacyTenantId === "string"
          ? body.pharmacyTenantId
          : null;

      const inbox = await service.routeToPharmacy(actor, prescriptionId, {
        pharmacyTenantId,
      });

      ctx.response.status = 201;
      ctx.response.type = "json";
      ctx.response.body = { inbox };
    } catch (err) {
      writeError(ctx, err);
    }
  };
}

// ---------------------------------------------------------------------------
// Router wiring
// ---------------------------------------------------------------------------

router.post(
  "/api/prescriptions",
  prescriberGuard,
  createDraftHandler(),
);
router.post(
  "/api/prescriptions/:id/items",
  prescriberGuard,
  addItemHandler(),
);
router.patch(
  "/api/prescriptions/:id/items/:itemId",
  prescriberGuard,
  updateItemHandler(),
);
router.patch(
  "/api/prescriptions/:id",
  prescriberGuard,
  updateDraftHandler(),
);
router.post(
  "/api/prescriptions/:id/validate",
  prescriberGuard,
  validatePrescriptionHandler(),
);
router.post(
  "/api/prescriptions/:id/sign",
  prescriberGuard,
  signPrescriptionHandler(),
);
router.post(
  "/api/prescriptions/:id/route-to-pharmacy",
  routingGuard,
  routeToPharmacyHandler(),
);
router.get(
  "/api/prescriptions/:id/patient-preferred-pharmacy",
  routingGuard,
  getPatientPreferredPharmacyHandler(),
);

// GET routes have NO role guard — visibility is enforced by the service,
// so patients (who don't carry a prescriber role) can also reach them.
// Patient-uploaded documents — must register before `/api/prescriptions/:id`
// or Oak treats `documents` as a prescription id.
router.use(prescriptionUploadRoutes.routes());
router.use(prescriptionUploadRoutes.allowedMethods());

router.get(
  "/api/prescriptions",
  listPrescriptionsHandler(),
);
router.get(
  "/api/prescriptions/:id",
  getPrescriptionHandler(),
);
router.get(
  "/api/prescriptions/:id/items",
  listPrescriptionItemsHandler(),
);

export const prescriptionRoutes = router;
