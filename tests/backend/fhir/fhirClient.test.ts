import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { FhirClient } from "../../../backend/modules/fhir/fhir.client.ts";
import { FhirClientError } from "../../../backend/modules/fhir/fhir.errors.ts";
function mockFetch(
  responseBody: unknown,
  status = 200,
): () => Promise<Response> {
  return () =>
    Promise.resolve(
      new Response(JSON.stringify(responseBody), {
        status,
        headers: { "Content-Type": "application/fhir+json" },
      }),
    );
}

Deno.test("FhirClient.create — sends POST and returns resource", async () => {
  const mockResponse = { resourceType: "Patient", id: "created-123" };
  const originalFetch = globalThis.fetch;

  let capturedUrl = "";
  let capturedMethod = "";
  let capturedBody = "";

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = input.toString();
    capturedMethod = init?.method ?? "GET";
    capturedBody = (init?.body as string) ?? "";
    return new Response(JSON.stringify(mockResponse), {
      status: 201,
      headers: { "Content-Type": "application/fhir+json" },
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir", "test-token");
    const result = await client.create("Patient", {
      resourceType: "Patient",
      active: true,
    });

    assertEquals(capturedUrl, "http://localhost:8080/fhir/Patient");
    assertEquals(capturedMethod, "POST");
    assertEquals(JSON.parse(capturedBody).resourceType, "Patient");
    assertEquals((result as { id?: string }).id, "created-123");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient.read — sends GET and returns resource", async () => {
  const mockResponse = { resourceType: "Patient", id: "read-456" };
  const originalFetch = globalThis.fetch;

  let capturedUrl = "";

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = input.toString();
    return new Response(JSON.stringify(mockResponse), {
      status: 200,
      headers: { "Content-Type": "application/fhir+json" },
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir");
    const result = await client.read("Patient", "read-456");

    assertEquals(capturedUrl, "http://localhost:8080/fhir/Patient/read-456");
    assertEquals(result.id, "read-456");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient.update — sends PUT with id in body", async () => {
  const originalFetch = globalThis.fetch;
  let capturedBody = "";

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    capturedBody = (init?.body as string) ?? "";
    return new Response(JSON.stringify({ resourceType: "Patient", id: "upd-789" }), {
      status: 200,
      headers: { "Content-Type": "application/fhir+json" },
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir", "token");
    await client.update("Patient", "upd-789", { resourceType: "Patient" });

    assertEquals(JSON.parse(capturedBody).id, "upd-789");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient.search — sends GET with query params", async () => {
  const bundle = { resourceType: "Bundle", type: "searchset", total: 1, entry: [] };
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";

  globalThis.fetch = async (input: string | URL | Request) => {
    capturedUrl = input.toString();
    return new Response(JSON.stringify(bundle), {
      status: 200,
      headers: { "Content-Type": "application/fhir+json" },
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir");
    const result = await client.search("Patient", { name: "Doe", _count: "10" });

    assertEquals(capturedUrl.includes("name=Doe"), true);
    assertEquals(capturedUrl.includes("_count=10"), true);
    assertEquals(result.resourceType, "Bundle");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient — throws FhirClientError on non-2xx", async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ resourceType: "OperationOutcome", issue: [{ severity: "error", code: "not-found" }] }),
      { status: 404, headers: { "Content-Type": "application/fhir+json" } },
    );

  try {
    const client = new FhirClient("http://localhost:8080/fhir");
    await assertRejects(
      () => client.read("Patient", "nonexistent"),
      FhirClientError,
      "failed with status 404",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient — includes Authorization header when token provided", async () => {
  const originalFetch = globalThis.fetch;
  let capturedHeaders: HeadersInit = {};

  globalThis.fetch = async (_input: string | URL | Request, init?: RequestInit) => {
    capturedHeaders = init?.headers ?? {};
    return new Response(JSON.stringify({ resourceType: "Patient", id: "1" }), {
      status: 200,
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir", "my-secret-token");
    await client.read("Patient", "1");

    assertEquals(
      (capturedHeaders as Record<string, string>)["Authorization"],
      "Bearer my-secret-token",
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("FhirClient — no Authorization header when no token", async () => {
  const originalFetch = globalThis.fetch;
  let capturedHeaders: HeadersInit = {};

  globalThis.fetch = async (_input: string | URL | Request, init?: RequestInit) => {
    capturedHeaders = init?.headers ?? {};
    return new Response(JSON.stringify({ resourceType: "Patient", id: "1" }), {
      status: 200,
    });
  };

  try {
    const client = new FhirClient("http://localhost:8080/fhir");
    await client.read("Patient", "1");

    assertEquals(
      "Authorization" in (capturedHeaders as Record<string, string>),
      false,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
