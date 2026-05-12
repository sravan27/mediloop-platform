/**
 * Slice 5 regression tests.
 *
 * These pin down the contract introduced when we removed the local,
 * Supabase-Edge-Function-based `getMapboxToken` from `address-service.ts` and
 * delegated everything to `@/services/mapbox`. Two behaviors matter:
 *
 *  1. When `getMapboxToken()` returns null, we MUST short-circuit cleanly —
 *     `searchAddressesByQuery` falls back to the offline samples,
 *     `fetchAddressFromPostcode` returns `{}`. We must never silently call
 *     Mapbox with the legacy hardcoded `pk.` demo token (which used to 401 in
 *     production).
 *
 *  2. When a token IS available, the Mapbox URL must include it as
 *     `access_token=<token>` so the request authenticates correctly.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const { getMapboxTokenMock } = vi.hoisted(() => ({
  getMapboxTokenMock: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("@/services/mapbox", () => ({
  getMapboxToken: () => getMapboxTokenMock(),
}));

import {
  fetchAddressFromPostcode,
  searchAddressesByQuery,
} from "./address-service";

beforeEach(() => {
  getMapboxTokenMock.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("searchAddressesByQuery", () => {
  it("returns [] for short queries without ever calling Mapbox or the token resolver", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await searchAddressesByQuery("ab");

    expect(result).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getMapboxTokenMock).not.toHaveBeenCalled();
  });

  it("falls back to filtered offline samples when no Mapbox token is available", async () => {
    getMapboxTokenMock.mockResolvedValue(null);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await searchAddressesByQuery("luxembourg");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.length).toBeGreaterThan(0);
    for (const suggestion of result) {
      expect(suggestion.country.toLowerCase()).toContain("luxembourg");
    }
  });

  it("calls Mapbox with the token in the query string when one is available", async () => {
    getMapboxTokenMock.mockResolvedValue("pk.test-token-123");
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        features: [
          {
            place_name: "10 Rue de Test, Luxembourg City, 1234, Luxembourg",
            context: [
              { id: "place.1", text: "Luxembourg City" },
              { id: "country.1", text: "Luxembourg" },
            ],
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const result = await searchAddressesByQuery("Rue de Test");

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const calledUrl = fetchSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain("api.mapbox.com/geocoding/v5/mapbox.places/");
    expect(calledUrl).toContain("access_token=pk.test-token-123");
    expect(result).toEqual([
      {
        street: "10 Rue de Test",
        city: "Luxembourg City",
        postal_code: "1234",
        country: "Luxembourg",
        formatted: "10 Rue de Test, Luxembourg City, 1234, Luxembourg",
      },
    ]);
  });

  it("falls back to offline samples when Mapbox returns a non-OK response", async () => {
    getMapboxTokenMock.mockResolvedValue("pk.test-token-123");
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({}),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const result = await searchAddressesByQuery("luxembourg");

    expect(result.length).toBeGreaterThan(0);
    for (const suggestion of result) {
      expect(suggestion.country.toLowerCase()).toContain("luxembourg");
    }
  });
});

describe("fetchAddressFromPostcode", () => {
  it("returns {} for short postcodes without calling Mapbox or the token resolver", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await fetchAddressFromPostcode("12");

    expect(result).toEqual({});
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getMapboxTokenMock).not.toHaveBeenCalled();
  });

  it("returns {} when no Mapbox token is available", async () => {
    getMapboxTokenMock.mockResolvedValue(null);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await fetchAddressFromPostcode("1234");

    expect(result).toEqual({});
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("parses Mapbox postcode response into address + coordinates when a token is available", async () => {
    getMapboxTokenMock.mockResolvedValue("pk.test-token-123");
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        features: [
          {
            place_name: "1234, Luxembourg City, Luxembourg",
            center: [6.1296, 49.8153],
            context: [
              { id: "place.1", text: "Luxembourg City" },
              { id: "region.1", text: "District de Luxembourg" },
              { id: "country.1", text: "Luxembourg" },
            ],
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const result = await fetchAddressFromPostcode("1234");

    const calledUrl = fetchSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain("access_token=pk.test-token-123");
    expect(calledUrl).toContain("types=postcode");
    expect(result).toEqual({
      address: {
        street: "1234",
        city: "Luxembourg City",
        state: "District de Luxembourg",
        country: "Luxembourg",
        formatted: "1234, Luxembourg City, Luxembourg",
      },
      coordinates: { lat: 49.8153, lng: 6.1296 },
    });
  });
});
