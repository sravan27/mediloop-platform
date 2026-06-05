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

/** Reorder public catalog results only — never inject listings missing from the catalog. */
export function applySearchBoostOrdering<T extends { id: string }>(
  catalogProducts: readonly T[],
  sponsoredListingIds: readonly string[],
  searchTerm: string,
): T[] {
  const term = searchTerm.trim();
  if (!term || sponsoredListingIds.length === 0) return [...catalogProducts];

  const boostedIds = new Set(sponsoredListingIds);
  const boosted = catalogProducts.filter((product) => boostedIds.has(product.id));
  const rest = catalogProducts.filter((product) => !boostedIds.has(product.id));
  return [...boosted, ...rest];
}

export function sponsoredLabelForCatalogProduct(
  productId: string,
  labelsByListingId: ReadonlyMap<string, SponsoredLabel>,
): SponsoredLabel | undefined {
  return labelsByListingId.get(productId);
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
