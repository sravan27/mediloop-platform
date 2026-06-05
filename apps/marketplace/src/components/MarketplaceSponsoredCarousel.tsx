"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  Badge,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@mediloop/ui";
import { ImageWithFallback } from "@/components/ui/ImageWithFallback";
import {
  recordAdClick,
  recordAdImpression,
  type AdPlacement,
  type PublicAdPlacementItem,
} from "@/lib/marketplaceAds";

type Props = {
  title: string;
  items: PublicAdPlacementItem[];
  placement: AdPlacement;
  apiBase: string;
};

export function MarketplaceSponsoredCarousel({ title, items, placement, apiBase }: Props) {
  useEffect(() => {
    for (const item of items) {
      void recordAdImpression(apiBase, {
        campaignId: item.campaignId,
        listingId: item.listingId,
        placement,
      });
    }
  }, [apiBase, items, placement]);

  if (!items.length) return null;

  return (
    <section className="mb-10" data-testid={`marketplace-sponsored-${placement}`}>
      <div className="mb-4 flex items-center gap-2">
        <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
        <Badge variant="secondary" className="text-xs uppercase tracking-wide">
          Promotional
        </Badge>
      </div>
      <div className="relative px-12">
        <Carousel opts={{ align: "start", loop: items.length > 3 }} className="w-full">
          <CarouselContent className="-ml-2 md:-ml-4">
            {items.map((item) => (
              <CarouselItem
                key={`${item.campaignId}-${item.listingId}`}
                className="basis-full pl-2 sm:basis-1/2 md:basis-1/3 md:pl-4 lg:basis-1/4"
              >
                <Link
                  href={`/products/${item.listingId}`}
                  className="group block h-full rounded-lg border border-gray-200 bg-white p-4 transition-shadow hover:shadow-lg"
                  data-testid={`marketplace-sponsored-card-${item.listingId}`}
                  onClick={() => {
                    void recordAdClick(apiBase, {
                      campaignId: item.campaignId,
                      listingId: item.listingId,
                    });
                  }}
                >
                  <div className="relative mb-3 aspect-square overflow-hidden rounded-md bg-gray-100">
                    <ImageWithFallback
                      src={item.imageUrl ?? ""}
                      alt={item.displayName}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                    <span
                      className="absolute left-2 top-2 rounded-md bg-gray-900/80 px-2 py-0.5 text-xs font-medium text-white"
                      data-testid="marketplace-sponsored-badge"
                    >
                      {item.sponsoredLabel}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm font-medium text-gray-900 group-hover:text-teal-600">
                    {item.displayName}
                  </p>
                  {item.priceLabel ? (
                    <p className="mt-1 text-sm font-semibold text-teal-600">{item.priceLabel}</p>
                  ) : null}
                </Link>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="-left-10 border-2 border-gray-200 bg-white shadow-lg" />
          <CarouselNext className="-right-10 border-2 border-gray-200 bg-white shadow-lg" />
        </Carousel>
      </div>
    </section>
  );
}
