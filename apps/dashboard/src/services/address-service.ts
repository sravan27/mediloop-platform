/**
 * Address lookup helpers backed by the Mapbox Geocoding API.
 *
 * Slice 5 of the Supabase → Neon migration removed the local
 * Supabase-Edge-Function-based `getMapboxToken` from this file. The Mapbox
 * public token is now resolved exclusively through `@/services/mapbox`,
 * which follows the canonical priority chain:
 *   1. `VITE_MAPBOX_ACCESS_TOKEN`
 *   2. `LocalCache` of a previously fetched token
 *   3. backend `GET /api/public/mapbox-token` (Neon, no auth)
 *
 * When no token is available we short-circuit to the offline sample data
 * already used by the search UI. That replaces the old behavior of
 * silently falling back to a hardcoded public-demo `pk.` test token, which
 * would issue an authenticated Mapbox request that frequently returned 401.
 */

import { getMapboxToken } from "./mapbox";

interface AddressResult {
  address?: {
    street?: string;
    city?: string;
    state?: string;
    country?: string;
    formatted?: string;
  };
  coordinates?: {
    lat: number;
    lng: number;
  };
}

interface AddressSuggestion {
  street: string;
  city: string;
  postal_code: string;
  country: string;
  formatted: string;
}

const SAMPLE_ADDRESS_SUGGESTIONS: AddressSuggestion[] = [
  {
    street: "123 Main Street",
    city: "Luxembourg City",
    postal_code: "1234",
    country: "Luxembourg",
    formatted: "123 Main Street, Luxembourg City, 1234, Luxembourg",
  },
  {
    street: "45 Avenue de la Liberté",
    city: "Luxembourg City",
    postal_code: "1930",
    country: "Luxembourg",
    formatted: "45 Avenue de la Liberté, Luxembourg City, 1930, Luxembourg",
  },
  {
    street: "10 Boulevard Royal",
    city: "Luxembourg City",
    postal_code: "2449",
    country: "Luxembourg",
    formatted: "10 Boulevard Royal, Luxembourg City, 2449, Luxembourg",
  },
  {
    street: "25 Rue Notre Dame",
    city: "Luxembourg City",
    postal_code: "2240",
    country: "Luxembourg",
    formatted: "25 Rue Notre Dame, Luxembourg City, 2240, Luxembourg",
  },
  {
    street: "5 Place d'Armes",
    city: "Luxembourg City",
    postal_code: "1136",
    country: "Luxembourg",
    formatted: "5 Place d'Armes, Luxembourg City, 1136, Luxembourg",
  },
];

function filterSampleSuggestionsByQuery(query: string): AddressSuggestion[] {
  const normalizedQuery = query.toLowerCase();
  return SAMPLE_ADDRESS_SUGGESTIONS.filter(
    (address) =>
      address.street.toLowerCase().includes(normalizedQuery) ||
      address.city.toLowerCase().includes(normalizedQuery) ||
      address.postal_code.includes(normalizedQuery) ||
      address.country.toLowerCase().includes(normalizedQuery),
  );
}

export async function fetchAddressFromPostcode(
  postcode: string,
): Promise<AddressResult> {
  try {
    if (!postcode || postcode.length < 3) {
      return {};
    }

    const mapboxToken = await getMapboxToken();
    if (!mapboxToken) {
      console.info(
        "[address-service] No Mapbox token available; skipping postcode lookup.",
      );
      return {};
    }

    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
      postcode,
    )}.json?access_token=${mapboxToken}&types=postcode&limit=1`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `Mapbox API error: ${response.status} ${response.statusText}`,
      );
    }

    const data = await response.json();

    if (data.features && data.features.length > 0) {
      const result = data.features[0];

      const context = result.context || [];
      let city = "";
      let state = "";
      let country = "";

      context.forEach((ctx: { id: string; text: string }) => {
        if (ctx.id.startsWith("place")) {
          city = ctx.text;
        } else if (ctx.id.startsWith("region")) {
          state = ctx.text;
        } else if (ctx.id.startsWith("country")) {
          country = ctx.text;
        }
      });

      const addressParts = result.place_name.split(",");
      const street = addressParts.length > 1 ? addressParts[0].trim() : "";

      return {
        address: {
          street,
          city,
          state,
          country,
          formatted: result.place_name,
        },
        coordinates: {
          lat: result.center[1],
          lng: result.center[0],
        },
      };
    }

    return {};
  } catch (error) {
    console.error("Error fetching address from Mapbox:", error);
    return {};
  }
}

export async function searchAddressesByQuery(
  query: string,
): Promise<AddressSuggestion[]> {
  try {
    if (!query || query.length < 3) {
      return [];
    }

    const mapboxToken = await getMapboxToken();
    if (!mapboxToken) {
      console.info(
        "[address-service] No Mapbox token available; using offline sample suggestions.",
      );
      return filterSampleSuggestionsByQuery(query);
    }

    const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(
      query,
    )}.json?access_token=${mapboxToken}&types=address,place,poi,postcode&autocomplete=true&limit=5&language=en`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(
        `Mapbox API error: ${response.status} ${response.statusText}`,
      );
    }

    const data = await response.json();

    if (data.features && data.features.length > 0) {
      return data.features.map(
        (feature: {
          place_name: string;
          context?: { id: string; text: string }[];
        }) => {
          const addressParts = feature.place_name
            .split(",")
            .map((part: string) => part.trim());

          const postalCodeMatch = feature.place_name.match(/\b\d{4,5}\b/);
          const postalCode = postalCodeMatch ? postalCodeMatch[0] : "";

          const street = addressParts[0];

          let city = "";
          let country = "";
          if (feature.context) {
            feature.context.forEach((ctx) => {
              if (ctx.id.startsWith("place")) {
                city = ctx.text;
              } else if (ctx.id.startsWith("country")) {
                country = ctx.text;
              }
            });
          }

          if (!city && addressParts.length > 1) {
            city = addressParts[1];
          }

          if (!country && addressParts.length > 2) {
            country = addressParts[addressParts.length - 1];
          }

          return {
            street,
            city,
            postal_code: postalCode,
            country,
            formatted: feature.place_name,
          };
        },
      );
    }

    return filterSampleSuggestionsByQuery(query);
  } catch (error) {
    console.error("Error searching addresses with Mapbox:", error);
    return filterSampleSuggestionsByQuery(query);
  }
}
