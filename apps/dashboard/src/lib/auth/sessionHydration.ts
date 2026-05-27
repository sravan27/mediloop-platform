/**
 * Coordinates V2 session hydration so AuthProvider, visibility, storage events,
 * and session polling do not each fire their own slow GET /api/auth/profile.
 */

const HYDRATE_THROTTLE_MS = 45_000;

let hydrateInFlight: Promise<boolean> | null = null;
let lastHydratedSessionKey: string | null = null;
let lastHydrateSuccessAt = 0;

export function getLastHydratedSessionKey(): string | null {
  return lastHydratedSessionKey;
}

export function markSessionHydrated(userId: string, accessToken: string): void {
  lastHydratedSessionKey = `${userId}|${accessToken}`;
  lastHydrateSuccessAt = Date.now();
}

export function clearSessionHydrationCache(): void {
  lastHydratedSessionKey = null;
  lastHydrateSuccessAt = 0;
}

export function wasSessionHydratedRecently(): boolean {
  return Date.now() - lastHydrateSuccessAt < HYDRATE_THROTTLE_MS;
}

/**
 * Run `hydrate` at most once per session key in flight, and skip repeat full
 * profile fetches for the same JWT within HYDRATE_THROTTLE_MS.
 */
export async function runThrottledHydrate(
  userId: string,
  accessToken: string,
  hydrate: () => Promise<boolean>,
): Promise<boolean> {
  const sessionKey = `${userId}|${accessToken}`;

  if (hydrateInFlight) {
    return hydrateInFlight;
  }

  if (
    sessionKey === lastHydratedSessionKey &&
    Date.now() - lastHydrateSuccessAt < HYDRATE_THROTTLE_MS
  ) {
    return true;
  }

  hydrateInFlight = (async () => {
    try {
      const ok = await hydrate();
      if (ok) {
        markSessionHydrated(userId, accessToken);
      }
      return ok;
    } finally {
      hydrateInFlight = null;
    }
  })();

  return hydrateInFlight;
}
