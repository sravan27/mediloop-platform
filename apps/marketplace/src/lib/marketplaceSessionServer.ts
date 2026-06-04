import { cookies } from "next/headers";
import { MARKETPLACE_SESSION_COOKIE } from "@/lib/marketplaceSession";
import { getMediloopApiBase } from "@/lib/publicAppUrls";

export type MarketplaceSessionUser = {
  id: string;
  email: string;
  displayName: string | null;
};

export type MarketplaceSessionProfile = {
  status: string;
  profileOrigin: string;
};

export type MarketplaceSessionConsents = {
  marketing: boolean;
  recommendations: boolean;
  personalization: boolean;
  supplierPromotions: boolean;
};

export type MarketplaceSession = {
  authenticated: boolean;
  user?: MarketplaceSessionUser;
  marketplaceProfile?: MarketplaceSessionProfile | null;
  consents?: MarketplaceSessionConsents | null;
};

export async function getMarketplaceSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(MARKETPLACE_SESSION_COOKIE)?.value ?? null;
}

export async function getMarketplaceSession(): Promise<MarketplaceSession> {
  const token = await getMarketplaceSessionToken();
  if (!token) {
    return { authenticated: false };
  }

  try {
    const res = await fetch(
      `${getMediloopApiBase()}/api/marketplace/auth/session`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      },
    );

    if (res.status === 401) {
      return { authenticated: false };
    }

    if (!res.ok) {
      return { authenticated: false };
    }

    const data = (await res.json()) as Record<string, unknown>;
    if (data.authenticated !== true) {
      return { authenticated: false };
    }

    const user = data.user as Record<string, unknown> | undefined;
    const profile = data.marketplaceProfile as
      | Record<string, unknown>
      | null
      | undefined;
    const consents = data.consents as Record<string, unknown> | null | undefined;

    return {
      authenticated: true,
      user: user
        ? {
          id: String(user.id),
          email: String(user.email),
          displayName: user.displayName != null
            ? String(user.displayName)
            : null,
        }
        : undefined,
      marketplaceProfile: profile
        ? {
          status: String(profile.status),
          profileOrigin: String(profile.profileOrigin),
        }
        : null,
      consents: consents
        ? {
          marketing: Boolean(consents.marketing),
          recommendations: Boolean(consents.recommendations),
          personalization: Boolean(consents.personalization),
          supplierPromotions: Boolean(consents.supplierPromotions),
        }
        : null,
    };
  } catch {
    return { authenticated: false };
  }
}
