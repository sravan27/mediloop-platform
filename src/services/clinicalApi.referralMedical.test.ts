/* @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/activeContext", () => ({
  buildAuthHeaders: (h: Record<string, string>) => h,
  getAccessToken: () => "test-jwt",
  MEDILOOP_API_BASE: "http://api.test",
}));

import {
  createReferralLetterApi,
  deleteMedicalImagingApi,
  fetchMedicalImagingApi,
  fetchReferralLettersApi,
  sendReferralLetterApi,
  uploadMedicalImagingApi,
} from "./clinicalApi";

const originalFetch = globalThis.fetch;

describe("clinicalApi — referral letters & medical imaging", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("createReferralLetterApi POSTs recipient_doctor_name and returns letter", async () => {
    const letter = {
      id: "l1",
      doctor_id: "d1",
      patient_id: "p1",
      letter_type: "Specialist referral",
      status: "draft" as const,
      recipient_doctor_name: "Dr Colleague",
      created_at: "2020-01-01T00:00:00Z",
      updated_at: "2020-01-01T00:00:00Z",
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ letter }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const out = await createReferralLetterApi({
      patient_id: "p1",
      letter_type: "Specialist referral",
      reason: "Eval",
      recipient_doctor_name: "Dr Colleague",
      author_specialty: "General practitioner",
    });

    expect(out.id).toBe("l1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, { body: string }];
    const body = JSON.parse(init.body) as { recipient_doctor_name: string };
    expect(body.recipient_doctor_name).toBe("Dr Colleague");
  });

  it("fetchReferralLettersApi GETs referral-letters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ letters: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const rows = await fetchReferralLettersApi();
    expect(rows).toEqual([]);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain("/api/clinical/referral-letters");
  });

  it("sendReferralLetterApi POSTs send endpoint", async () => {
    const letter = {
      id: "l1",
      doctor_id: "d1",
      patient_id: "p1",
      letter_type: "X",
      status: "sent" as const,
      created_at: "2020-01-01T00:00:00Z",
      updated_at: "2020-01-01T00:00:00Z",
    };
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ letter }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const out = await sendReferralLetterApi("l1");
    expect(out.status).toBe("sent");
  });

  it("uploadMedicalImagingApi presigns, PUTs to storage URL, then completes", async () => {
    const itemId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const item = {
      id: itemId,
      patient_id: "p1",
      created_by_user_id: "d1",
      content_type: "image/png",
      created_at: "2020-01-01T00:00:00Z",
      url: "https://example.com/x.png",
    };
    const key = `medical-imaging/p1/${itemId}.png`;

    globalThis.fetch = vi.fn(
      async (url: RequestInfo | URL, init?: RequestInit) => {
        const u =
          typeof url === "string"
            ? url
            : url instanceof Request
              ? url.url
              : String(url);
        if (u.includes("/medical-imaging/presign")) {
          return new Response(
            JSON.stringify({
              ok: true,
              putUrl: "https://r2.example/bucket/key",
              key,
              itemId,
              maxBytes: 50_000_000,
              contentType: "image/png",
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          );
        }
        if (u.includes("r2.example")) {
          expect(init?.method).toBe("PUT");
          expect(init?.body).toBeDefined();
          return new Response(null, { status: 200 });
        }
        if (u.includes("/medical-imaging/complete")) {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          expect(body.patient_id).toBe("p1");
          expect(body.item_id).toBe(itemId);
          expect(body.key).toBe(key);
          expect(body.byte_size).toBe(3);
          expect(body.title).toBe("CXR");
          expect(body.study_type).toBe("X-Ray");
          return new Response(JSON.stringify({ item }), {
            status: 201,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("unexpected", { status: 500 });
      },
    ) as typeof fetch;

    const bytes = new Uint8Array([10, 20, 30]);
    const file = new File([bytes], "scan.png", { type: "image/png" });

    const out = await uploadMedicalImagingApi({
      patient_id: "p1",
      file,
      title: "CXR",
      study_type: "X-Ray",
    });

    expect(out.id).toBe(itemId);
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      3,
    );
  });

  it("fetchMedicalImagingApi adds patient_id query for doctor list", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    await fetchMedicalImagingApi("patient-uuid-1");
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toContain("patient_id=patient-uuid-1");
  });

  it("deleteMedicalImagingApi DELETEs by id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock;

    await deleteMedicalImagingApi("m1");
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string }];
    expect(url).toContain("medical-imaging/m1");
    expect(init.method).toBe("DELETE");
  });
});
