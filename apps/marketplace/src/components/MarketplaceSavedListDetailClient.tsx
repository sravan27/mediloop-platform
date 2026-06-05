"use client";

import { Button, Card } from "@mediloop/ui";
import { useMarketplaceCart } from "@/context/MarketplaceCartContext";
import { useMarketplaceSavedProducts } from "@/context/MarketplaceSavedProductsContext";

type Props = {
  listId: string;
  items: Array<Record<string, unknown>>;
};

export function MarketplaceSavedListDetailClient({ listId, items }: Props) {
  const { addItem } = useMarketplaceCart();
  const { removeFromList } = useMarketplaceSavedProducts();

  if (items.length === 0) {
    return <p className="mt-6 text-sm text-gray-500">This list is empty.</p>;
  }

  return (
    <Card className="mt-6 divide-y divide-gray-200 p-0">
      <ul>
        {items.map((item) => (
          <li
            key={String(item.id)}
            className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:justify-between"
          >
            <div>
              <p className="font-medium text-gray-900">{String(item.displayName)}</p>
              {item.priceLabel ? (
                <p className="text-gray-600">{String(item.priceLabel)}</p>
              ) : null}
            </div>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                onClick={() =>
                  addItem({
                    id: String(item.listingId),
                    listingId: String(item.listingId),
                    name: String(item.displayName),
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
                onClick={() => removeFromList(listId, String(item.id))}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
