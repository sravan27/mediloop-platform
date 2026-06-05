import type { ReactNode } from "react";
import { ShoppingCart } from "lucide-react";
import { Button } from "../button";
import { CartLineItem } from "./cart-line-item";
import type { ShoppingCartLine } from "../../cart/types";
import { getShoppingCartCount } from "../../cart/utils";

export type ShoppingCartPreviewProps = {
  items: ShoppingCartLine[];
  onUpdateQuantity?: (id: string, quantity: number) => void;
  onRemoveItem: (id: string) => void;
  formatPrice?: (price: number) => string;
  sectionTitle?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  topContent?: ReactNode;
  footer?: ReactNode;
  "data-testid"?: string;
};

export function ShoppingCartPreview({
  items,
  onUpdateQuantity,
  onRemoveItem,
  formatPrice,
  sectionTitle = "Your Cart",
  emptyTitle = "Your cart is empty",
  emptyDescription = "Looks like you haven't added any items to your cart yet.",
  emptyActionLabel = "Start Shopping",
  onEmptyAction,
  topContent,
  footer,
  "data-testid": dataTestId = "shopping-cart-preview",
}: ShoppingCartPreviewProps) {
  const itemCount = getShoppingCartCount(items);

  if (items.length === 0) {
    return (
      <div
        className="flex h-full min-h-0 flex-col"
        data-testid={`${dataTestId}-empty`}
      >
        {topContent}
        <div className="flex flex-1 flex-col items-center justify-center p-4 text-center">
          <ShoppingCart className="mb-4 h-12 w-12 text-muted-foreground" />
          <h3 className="mb-2 text-lg font-medium">{emptyTitle}</h3>
          <p className="mb-6 text-sm text-muted-foreground">{emptyDescription}</p>
          {onEmptyAction ? (
            <Button type="button" onClick={onEmptyAction}>
              {emptyActionLabel}
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid={dataTestId}>
      {topContent}
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold">{sectionTitle}</h2>
        <p className="text-sm text-muted-foreground">
          {itemCount} {itemCount === 1 ? "item" : "items"}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="space-y-4">
          {items.map((item) => (
            <CartLineItem
              key={item.id}
              item={item}
              onUpdateQuantity={onUpdateQuantity}
              onRemoveItem={onRemoveItem}
              formatPrice={formatPrice}
            />
          ))}
        </div>
      </div>

      {footer ? <div className="mt-auto p-4">{footer}</div> : null}
    </div>
  );
}
