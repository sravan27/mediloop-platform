/* @vitest-environment jsdom */
/**
 * Slice 9d-4 — `workplaceService` tests.
 *
 * The service is the only place that knows the shape of
 * `/api/me/workplaces` and how to map a `tenant_type` enum to the loose
 * `WorkplaceType` the UI uses. We pin the contract down here so the
 * Workplaces UI can rely on it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchDoctorWorkplaces,
  fetchPrimaryWorkplace,
  removeDoctorWorkplace,
  updatePrimaryWorkplace,
} from "./workplaceService";

function workplacesResponse() {
  return {
    workplaces: [
      {
        membership_id: "11111111-1111-4111-8111-111111111111",
        tenant_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
        role: "patient",
        status: "active",
        is_active: true,
        is_primary: true,
        created_at: "2025-01-01T00:00:00.000Z",
        tenant: {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
          name: "My Personal Health",
          tenant_type: "personal_health",
          schema: "tenant_a",
          domain: "user-1",
          is_personal_health_owner: true,
        },
      },
      {
        membership_id: "22222222-2222-4222-8222-222222222222",
        tenant_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
        role: "doctor",
        status: "active",
        is_active: true,
        is_primary: false,
        created_at: "2025-02-01T00:00:00.000Z",
        tenant: {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
          name: "Centre Médical Belair",
          tenant_type: "clinic",
          schema: "tenant_b",
          domain: "clinic-belair",
          is_personal_health_owner: false,
        },
      },
      {
        membership_id: "33333333-3333-4333-8333-333333333333",
        tenant_id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc3",
        role: "doctor",
        status: "active",
        is_active: true,
        is_primary: false,
        created_at: "2025-03-01T00:00:00.000Z",
        tenant: {
          id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc3",
          name: "Dr. X Cabinet",
          tenant_type: "doctor_cabinet",
          schema: "tenant_c",
          domain: "cabinet-x",
          is_personal_health_owner: false,
        },
      },
    ],
  };
}

function jsonOk(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response;
}

function jsonErr(status: number, body: Record<string, unknown> = {}): Response {
  return {
    ok: false,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe("workplaceService — fetchDoctorWorkplaces", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("maps tenant_type → workplace_type and surfaces is_primary + membership_id", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonOk(workplacesResponse()),
    ) as unknown as typeof fetch;

    const list = await fetchDoctorWorkplaces();
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      name: "My Personal Health",
      workplace_type: "other", // personal_health falls through to 'other'
      is_primary: true,
      membership_id: "11111111-1111-4111-8111-111111111111",
    });
    expect(list[1].workplace_type).toBe("clinic");
    expect(list[2].workplace_type).toBe("cabinet"); // doctor_cabinet → cabinet
  });

  it("returns [] on 401/500 (logged, not thrown)", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonErr(500, { error: "boom" }),
    ) as unknown as typeof fetch;

    const list = await fetchDoctorWorkplaces();
    expect(list).toEqual([]);
  });
});

describe("workplaceService — fetchPrimaryWorkplace", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns the tenant id of the is_primary=true membership", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonOk(workplacesResponse()),
    ) as unknown as typeof fetch;
    const tid = await fetchPrimaryWorkplace();
    expect(tid).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1");
  });
});

describe("workplaceService — updatePrimaryWorkplace", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("PATCHes /api/me/workplaces/:membership_id/primary using the resolved membership id", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    globalThis.fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, method: init?.method });
        if (url.endsWith("/api/me/workplaces")) {
          return jsonOk(workplacesResponse());
        }
        if (url.includes("/api/me/workplaces/") && init?.method === "PATCH") {
          return jsonOk({ ok: true });
        }
        return jsonErr(404);
      },
    ) as unknown as typeof fetch;

    const ok = await updatePrimaryWorkplace(
      "user-1",
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    );
    expect(ok).toBe(true);
    const patch = calls.find((c) => c.method === "PATCH");
    expect(patch?.url).toMatch(/\/api\/me\/workplaces\/22222222-2222-4222-8222-222222222222\/primary$/);
  });

  it("returns false when the workplace isn't in the user's memberships", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonOk(workplacesResponse()),
    ) as unknown as typeof fetch;
    const ok = await updatePrimaryWorkplace("user-1", "ffffffff-ffff-4fff-8fff-ffffffffffff");
    expect(ok).toBe(false);
  });
});

describe("workplaceService — removeDoctorWorkplace", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("POSTs /api/me/workplaces/:membership_id/leave on success", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    globalThis.fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, method: init?.method });
        if (url.endsWith("/api/me/workplaces")) {
          return jsonOk(workplacesResponse());
        }
        if (url.includes("/leave")) {
          return jsonOk({ ok: true });
        }
        return jsonErr(404);
      },
    ) as unknown as typeof fetch;

    const ok = await removeDoctorWorkplace(
      "user-1",
      "cccccccc-cccc-4ccc-8ccc-ccccccccccc3",
    );
    expect(ok).toBe(true);
    const leave = calls.find((c) => c.method === "POST");
    expect(leave?.url).toMatch(/\/api\/me\/workplaces\/33333333-3333-4333-8333-333333333333\/leave$/);
  });

  it("rethrows the backend error message on 4xx (so the UI can show it)", async () => {
    globalThis.fetch = vi.fn(
      async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/me/workplaces")) {
          return jsonOk(workplacesResponse());
        }
        return jsonErr(400, {
          error: "You cannot leave your personal health workspace",
        });
      },
    ) as unknown as typeof fetch;

    await expect(
      removeDoctorWorkplace(
        "user-1",
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
      ),
    ).rejects.toThrow(/personal health/i);
  });

  it("throws when the workplace isn't a known membership", async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonOk(workplacesResponse()),
    ) as unknown as typeof fetch;
    await expect(
      removeDoctorWorkplace("user-1", "ffffffff-ffff-4fff-8fff-ffffffffffff"),
    ).rejects.toThrow();
  });
});
