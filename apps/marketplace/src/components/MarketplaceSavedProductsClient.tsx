"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Card, CardContent } from "@mediloop/ui";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";
import { useMarketplaceSavedProducts } from "@/context/MarketplaceSavedProductsContext";

type SavedItem = {
  id: string;
  listingId: string;
  displayName: string;
  priceLabel: string | null;
};

type Props = {
  initialLists: Array<Record<string, unknown>>;
};

export function MarketplaceSavedProductsClient({ initialLists }: Props) {
  const { addItem } = useMarketplaceCart();
  const { removeFromList, refreshLists } = useMarketplaceSavedProducts();
  const [itemsByList, setItemsByList] = useState<Record<string, SavedItem[]>>({});
  const [loaded, setLoaded] = useState(false);

  async function loadItems() {
    const next: Record<string, SavedItem[]> = {};
    for (const raw of initialLists) {
      const listId = String(raw.id);
      const res = await fetch(
        `/api/marketplace/saved-lists/${encodeURIComponent(listId)}/items`,
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { items?: SavedItem[] };
      next[listId] = data.items ?? [];
    }
    setItemsByList(next);
    setLoaded(true);
  }

  if (!loaded && initialLists.length > 0) {
    void loadItems();
  }

  if (initialLists.length === 0) {
    return <p className="mt-8 text-sm text-gray-500">No saved lists yet. Save a product from the catalog.</p>;
  }

  return (
    <div className="mt-8 space-y-8">
      {initialLists.map((raw) => {
        const listId = String(raw.id);
        const name = String(raw.name);
        const items = itemsByList[listId] ?? [];
        return (
          <Card key={listId}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-medium text-gray-900">{name}</h2>
                <Button variant="link" asChild className="h-auto p-0 text-xs">
                  <Link href={`/account/saved-lists/${listId}`}>View list</Link>
                </Button>
              </div>
              {items.length === 0 ? (
                <p className="mt-3 text-sm text-gray-500">No items in this list.</p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-100">
                  {items.map((item) => (
                    <li key={item.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{item.displayName}</p>
                        {item.priceLabel ? (
                          <p className="text-gray-600">{item.priceLabel}</p>
                        ) : null}
                      </div>
                      <div className="flex gap-3">
                        <Button
                          type="button"
                          variant="link"
                          className="h-auto p-0"
                          onClick={() =>
                            addItem({
                              id: item.listingId,
                              listingId: item.listingId,
                              name: item.displayName,
                              price: 0,
                            })
                          }
                        >
                          Add to cart
                        </Button>
                        <Button
                          type="button"
                          variant="link"
                          className="h-auto p-0 text-gray-600"
                          onClick={async () => {
                            await removeFromList(listId, item.id);
                            await refreshLists();
                            await loadItems();
                          }}
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
