/**
 * Frontend PR 5 — handler-level tests for the two thin SELECT-only
 * directory routes consumed by the patient routing card:
 *
 *   GET /api/pharmacies?search=&limit=
 *   GET /api/me/preferred-pharmacy
 *
 * Both endpoints:
 *   - return 401 when no authenticated user is in `ctx.state.user`
 *   - never accept request bodies (and don't read them anyway)
 *   - run a single SELECT and never call into auditing / outbox
 *
 * Postgres is stubbed exactly like the PR 6a repository tests so we
 * can assert (a) what SQL the handler emits, (b) what params, and
 * (c) what the handler returns to the caller, without needing a live
 * database.
 */

import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import {
  getMyPreferredPharmacyHandler,
  listPharmaciesHandler,
} from "../../../backend/modules/prescriptions/routes/pharmacyDirectory.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHARMACY_A = "11111111-1111-4111-8111-111111111111";
const PHARMACY_B = "22222222-2222-4222-8222-222222222222";

interface CapturedQuery {
  sql: string;
  params: unknown[];
}
function stubPostgresQuery(
  responder: (
    sql: string,
    params: unknown[],
  ) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql, params) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query =
        original;
    },
  };
}

interface CapturedResponse {
  status: number;
  body: unknown;
  type?: string;
}

function fabricate(opts: {
  path: string;
  user?: { id: string; role?: string } | null;
  searchParams?: Record<string, string>;
} = { path: "/api/pharmacies" }) {
  const responseHeaders = new Headers();
  const captured: CapturedResponse = { status: 0, body: null };
  const url = new URL(`http://test.local${opts.path}`);
  for (const [k, v] of Object.entries(opts.searchParams ?? {})) {
    url.searchParams.set(k, v);
  }

  const ctx = {
    state: {
      user: opts.user === null
        ? undefined
        : opts.user ?? { id: USER_ID, role: "patient" },
    },
    request: {
      method: "GET",
      url,
      headers: new Headers(),
    },
    response: {
      headers: responseHeaders,
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
      get type() {
        return captured.type;
      },
      set type(v: string | undefined) {
        captured.type = v;
      },
    },
  };
  return { ctx, captured };
}

const HANDLERS: Record<string, (ctx: unknown) => Promise<void>> = {
  "/api/pharmacies": listPharmaciesHandler as unknown as (
    ctx: unknown,
  ) => Promise<void>,
  "/api/me/preferred-pharmacy": getMyPreferredPharmacyHandler as unknown as (
    ctx: unknown,
  ) => Promise<void>,
};

function findHandler(path: string): (ctx: unknown) => Promise<void> {
  const h = HANDLERS[path];
  if (!h) throw new Error(`No GET handler for ${path}`);
  return h;
}

// ---------------------------------------------------------------------------
// GET /api/pharmacies
// ---------------------------------------------------------------------------

Deno.test(
  "GET /api/pharmacies — 401 when no authenticated user",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const handler = findHandler("/api/pharmacies");
      const { ctx, captured } = fabricate({
        path: "/api/pharmacies",
        user: null,
      });
      await handler(ctx);
      assertEquals(captured.status, 401);
      // SQL must NOT have been emitted before the auth check.
      assertEquals(stub.captured.length, 0);
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/pharmacies — no search returns active pharmacies sorted by name",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({
      rows: [
        { tenant_id: PHARMACY_A, display_name: "Pharmacie Bel-Air" },
        { tenant_id: PHARMACY_B, display_name: "Pharmacie Cinq-Etoiles" },
      ],
    }));
    try {
      const handler = findHandler("/api/pharmacies");
      const { ctx, captured } = fabricate({ path: "/api/pharmacies" });
      await handler(ctx);
      assertEquals(captured.status, 200);
      const body = captured.body as {
        items: Array<{ tenantId: string; displayName: string }>;
        hasMore: boolean;
      };
      assertEquals(body.items.length, 2);
      assertEquals(body.items[0]?.tenantId, PHARMACY_A);
      assertEquals(body.items[0]?.displayName, "Pharmacie Bel-Air");
      assertEquals(body.hasMore, false);

      // SQL is scoped to active pharmacy tenants only.
      const sql = stub.captured[0]?.sql ?? "";
      assertMatch(sql, /tenant_type\s*=\s*'pharmacy'/);
      assertMatch(sql, /is_active\s*=\s*true/);
      assertMatch(sql, /ORDER BY name ASC/);
      // No ILIKE filter on params when no search term is given.
      assertEquals(stub.captured[0]?.params, [20]); // default limit
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/pharmacies — search forwards a wildcard ILIKE",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({
      rows: [{ tenant_id: PHARMACY_A, display_name: "Pharmacie Bel-Air" }],
    }));
    try {
      const handler = findHandler("/api/pharmacies");
      const { ctx } = fabricate({
        path: "/api/pharmacies",
        searchParams: { search: "Bel", limit: "5" },
      });
      await handler(ctx);
      const params = stub.captured[0]?.params ?? [];
      assertEquals(params[0], "%Bel%");
      assertEquals(params[1], 5);
      assertMatch(stub.captured[0]!.sql, /name ILIKE \$1/);
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/pharmacies — limit is clamped to [1, 50] with fallback 20",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const handler = findHandler("/api/pharmacies");

      // limit=999 → clamped to 50
      let f = fabricate({
        path: "/api/pharmacies",
        searchParams: { limit: "999" },
      });
      await handler(f.ctx);
      assertEquals(stub.captured[0]?.params, [50]);

      // limit=-3 → fallback 20
      f = fabricate({
        path: "/api/pharmacies",
        searchParams: { limit: "-3" },
      });
      await handler(f.ctx);
      assertEquals(stub.captured[1]?.params, [20]);

      // limit=garbage → fallback 20
      f = fabricate({
        path: "/api/pharmacies",
        searchParams: { limit: "lots" },
      });
      await handler(f.ctx);
      assertEquals(stub.captured[2]?.params, [20]);
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/pharmacies — hasMore = true when result set hits the limit",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({
      rows: Array.from({ length: 3 }, (_, i) => ({
        tenant_id: PHARMACY_A.replace(/^/, ""),
        display_name: `Pharmacy ${i}`,
      })),
    }));
    try {
      const handler = findHandler("/api/pharmacies");
      const { ctx, captured } = fabricate({
        path: "/api/pharmacies",
        searchParams: { limit: "3" },
      });
      await handler(ctx);
      const body = captured.body as { hasMore: boolean; items: unknown[] };
      assertEquals(body.hasMore, true);
      assertEquals(body.items.length, 3);
    } finally {
      stub.restore();
    }
  },
);

// ---------------------------------------------------------------------------
// GET /api/me/preferred-pharmacy
// ---------------------------------------------------------------------------

Deno.test(
  "GET /api/me/preferred-pharmacy — 401 when no authenticated user",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const handler = findHandler("/api/me/preferred-pharmacy");
      const { ctx, captured } = fabricate({
        path: "/api/me/preferred-pharmacy",
        user: null,
      });
      await handler(ctx);
      assertEquals(captured.status, 401);
      assertEquals(stub.captured.length, 0);
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/me/preferred-pharmacy — returns the joined pharmacy when set",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({
      rows: [{
        tenant_id: PHARMACY_A,
        display_name: "Pharmacie Bel-Air",
      }],
    }));
    try {
      const handler = findHandler("/api/me/preferred-pharmacy");
      const { ctx, captured } = fabricate({
        path: "/api/me/preferred-pharmacy",
      });
      await handler(ctx);
      assertEquals(captured.status, 200);
      assertEquals(captured.body, {
        pharmacy: {
          tenantId: PHARMACY_A,
          displayName: "Pharmacie Bel-Air",
        },
      });
      // Scoped to the actor's own user id, never anyone else's.
      assertEquals(stub.captured[0]?.params, [USER_ID]);
      assertMatch(stub.captured[0]!.sql, /WHERE u\.id = \$1/);
      assertMatch(stub.captured[0]!.sql, /tenant_type = 'pharmacy'/);
      assertMatch(stub.captured[0]!.sql, /is_active = true/);
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/me/preferred-pharmacy — returns null when the FK is empty",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({
      rows: [{ tenant_id: null, display_name: null }],
    }));
    try {
      const handler = findHandler("/api/me/preferred-pharmacy");
      const { ctx, captured } = fabricate({
        path: "/api/me/preferred-pharmacy",
      });
      await handler(ctx);
      assertEquals(captured.status, 200);
      assertEquals(captured.body, { pharmacy: null });
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/me/preferred-pharmacy — returns null when the user row is missing",
  testOpts,
  async () => {
    const stub = stubPostgresQuery(() => ({ rows: [] }));
    try {
      const handler = findHandler("/api/me/preferred-pharmacy");
      const { ctx, captured } = fabricate({
        path: "/api/me/preferred-pharmacy",
      });
      await handler(ctx);
      assertEquals(captured.status, 200);
      assertEquals(captured.body, { pharmacy: null });
    } finally {
      stub.restore();
    }
  },
);

Deno.test(
  "GET /api/me/preferred-pharmacy — drops a non-pharmacy / inactive target",
  testOpts,
  async () => {
    // The SQL itself enforces tenant_type + is_active, but the
    // result will then look like `{ tenant_id: null, display_name: null }`
    // — assert the handler folds that into `{ pharmacy: null }`.
    const stub = stubPostgresQuery(() => ({
      rows: [{ tenant_id: null, display_name: null }],
    }));
    try {
      const handler = findHandler("/api/me/preferred-pharmacy");
      const { ctx, captured } = fabricate({
        path: "/api/me/preferred-pharmacy",
      });
      await handler(ctx);
      assertEquals(captured.body, { pharmacy: null });
    } finally {
      stub.restore();
    }
  },
);
