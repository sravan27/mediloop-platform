
import { calculateDistance } from '@/lib/utils/distance';
import { LocalCache } from '@/lib/cache';

/**
 * Legacy public-demo token bundled in old tutorials — Mapbox no longer serves tiles with it (403).
 * Never use as a fallback; purge if found in cache.
 */
const REVOKED_MAPBOX_DEMO_TOKEN =
  'pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw';

function purgeRevokedDemoFromCache(): void {
  try {
    const cached = LocalCache.get<string>('mapbox-token');
    if (cached === REVOKED_MAPBOX_DEMO_TOKEN) {
      LocalCache.delete('mapbox-token');
    }
  } catch {
    /* ignore */
  }
}

/**
 * Resolve Mapbox **public** access token (starts with pk.).
 *
 * Priority:
 * 1. `VITE_MAPBOX_ACCESS_TOKEN` — create one at https://account.mapbox.com/access-tokens/
 * 2. Cached token (if not the revoked demo token)
 * 3. Backend `GET /api/public/mapbox-token` — set `MAPBOX_ACCESS_TOKEN` on the Deno server
 *
 * Returns `null` when nothing valid is available — callers must fall back (e.g. list UI, static map).
 */
export const getMapboxToken = async (): Promise<string | null> => {
  purgeRevokedDemoFromCache();

  const envTok =
    typeof import.meta !== 'undefined'
      ? import.meta.env?.VITE_MAPBOX_ACCESS_TOKEN?.trim()
      : '';
  if (envTok) {
    try {
      LocalCache.set('mapbox-token', envTok, 86400);
    } catch {
      /* ignore */
    }
    return envTok;
  }

  try {
    const cachedToken = LocalCache.get<string>('mapbox-token');
    if (cachedToken && cachedToken !== REVOKED_MAPBOX_DEMO_TOKEN) {
      return cachedToken;
    }
  } catch {
    /* ignore */
  }

  const apiBase = (
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    "http://localhost:8000"
  ).replace(/\/$/, "");

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${apiBase}/api/public/mapbox-token`, {
      method: "GET",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { token?: string | null };
    const token = data?.token?.trim();
    if (!token || token === REVOKED_MAPBOX_DEMO_TOKEN) {
      return null;
    }

    try {
      LocalCache.set("mapbox-token", token, 86400);
    } catch {
      /* ignore */
    }
    return token;
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
};

/**
 * Get coordinates of a location using cached data and fallbacks
 * This version doesn't actually call the Mapbox API
 */
export const getCoordinatesWithMapbox = async (
  query: string,
  fallbackCoordinates?: { lat: number; lng: number },
): Promise<{ lat: number; lng: number } | null> => {
  if (!query) return fallbackCoordinates || null;

  try {
    console.log('getCoordinatesWithMapbox: Looking up:', query);

    const normalizedQuery = query.toLowerCase().trim().replace(/\s+/g, ' ');
    const cacheKey = `mapbox-coords-${normalizedQuery}`;

    try {
      const cachedCoords = LocalCache.get<{ lat: number; lng: number }>(cacheKey);
      if (cachedCoords) {
        console.log('getCoordinatesWithMapbox: Using cached coordinates');
        return cachedCoords;
      }
    } catch (cacheError) {
      console.warn('Error accessing coordinates cache:', cacheError);
    }

    const DEFAULT_COORDINATES: Record<string, { lat: number; lng: number }> = {
      luxembourg: { lat: 49.8153, lng: 6.1296 },
      'luxembourg city': { lat: 49.6116, lng: 6.1319 },
      'esch-sur-alzette': { lat: 49.4941, lng: 5.9806 },
      differdange: { lat: 49.5242, lng: 5.8903 },
      dudelange: { lat: 49.4783, lng: 6.0844 },
    };

    for (const [key, coords] of Object.entries(DEFAULT_COORDINATES)) {
      if (normalizedQuery.includes(key)) {
        console.log(`Using default coordinates for location: ${key}`);
        try {
          LocalCache.set(cacheKey, coords);
        } catch {
          /* ignore */
        }
        return coords;
      }
    }

    console.log('Using default Luxembourg coordinates');
    const luxembourgCoords = { lat: 49.8153, lng: 6.1296 };
    try {
      LocalCache.set(cacheKey, luxembourgCoords);
    } catch {
      /* ignore */
    }
    return luxembourgCoords;
  } catch (error) {
    console.error('getCoordinatesWithMapbox: Error:', error);
    return fallbackCoordinates || { lat: 49.8153, lng: 6.1296 };
  }
};

/**
 * Calculate distance between user and pharmacy
 */
export const getDistanceFromUserToPharmacy = (
  userLocation: { lat: number; lon: number } | null,
  pharmacyCoordinates: { lat: number; lng: number } | null,
): string | number | null => {
  if (!userLocation || !pharmacyCoordinates) return null;

  return calculateDistance(
    userLocation.lat,
    userLocation.lon,
    pharmacyCoordinates.lat,
    pharmacyCoordinates.lng,
  );
};
