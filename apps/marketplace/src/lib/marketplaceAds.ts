export type SponsoredLabel = "Sponsored" | "Promoted";

export type AdPlacement = "homepage" | "category" | "search" | "product_recommendation_slot";

export type PublicAdPlacementItem = {
  campaignId: string;
  listingId: string;
  campaignType: string;
  sponsoredLabel: SponsoredLabel;
  placement: AdPlacement;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  priceLabel: string | null;
};

function normalizeApiBase(apiBase: string): string {
  return apiBase.replace(/\/+$/, "");
}

export async function fetchAdPlacements(
  apiBase: string,
  opts: { placement: AdPlacement; category?: string | null; limit?: number },
): Promise<PublicAdPlacementItem[]> {
  const qs = new URLSearchParams({ placement: opts.placement });
  if (opts.category) qs.set("category", opts.category);
  if (opts.limit != null) qs.set("limit", String(opts.limit));

  const res = await fetch(
    `${normalizeApiBase(apiBase)}/api/public/marketplace/ad-placements?${qs}`,
    { cache: "no-store" },
  );
  if (!res.ok) return [];
  const body = (await res.json()) as { items?: PublicAdPlacementItem[] };
  return body.items ?? [];
}

export async function recordAdImpression(
  apiBase: string,
  body: { campaignId: string; listingId: string; placement: AdPlacement },
): Promise<void> {
  try {
    await fetch(`${normalizeApiBase(apiBase)}/api/public/marketplace/ad-impressions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // Telemetry is best-effort.
  }
}

export async function recordAdClick(
  apiBase: string,
  body: { campaignId: string; listingId: string },
): Promise<void> {
  try {
    await fetch(`${normalizeApiBase(apiBase)}/api/public/marketplace/ad-clicks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    // Telemetry is best-effort.
  }
}
