"use client";

import { useEffect, useState } from "react";
import { MarketplaceSponsoredCarousel } from "@/components/MarketplaceSponsoredCarousel";
import { fetchAdPlacements, type PublicAdPlacementItem } from "@/lib/marketplaceAds";
import { getMediloopApiBase } from "@/lib/publicAppUrls";

export function MarketplaceHomePromotedSection() {
  const [items, setItems] = useState<PublicAdPlacementItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const placements = await fetchAdPlacements(getMediloopApiBase(), {
        placement: "homepage",
        limit: 6,
      });
      if (!cancelled) setItems(placements);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!items.length) return null;

  return (
    <div className="mt-12 max-w-6xl">
      <MarketplaceSponsoredCarousel
        title="Promoted on Mediloop Marketplace"
        items={items}
        placement="homepage"
        apiBase={getMediloopApiBase()}
      />
    </div>
  );
}
