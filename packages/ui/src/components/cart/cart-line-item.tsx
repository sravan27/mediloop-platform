import { Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "../button";
import { CART_PLACEHOLDER_IMAGE, type ShoppingCartLine } from "../../cart/types";

export type CartLineItemProps = {
  item: ShoppingCartLine;
  onUpdateQuantity?: (id: string, quantity: number) => void;
  onRemoveItem: (id: string) => void;
  formatPrice?: (price: number) => string;
};

export function CartLineItem({
  item,
  onUpdateQuantity,
  onRemoveItem,
  formatPrice = (price) => `€${price.toFixed(2)}`,
}: CartLineItemProps) {
  const hasQuantity = item.quantity != null;
  const imageSrc = item.imageUrl || CART_PLACEHOLDER_IMAGE;

  return (
    <div className="flex gap-3 border-b py-3 last:border-b-0">
      <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded bg-gray-100">
        <img
          src={imageSrc}
          alt={item.name}
          className="h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.src = CART_PLACEHOLDER_IMAGE;
          }}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <h4 className="line-clamp-1 text-sm font-medium">{item.name}</h4>
          {item.category ? (
            <p className="text-xs text-muted-foreground">{item.category}</p>
          ) : null}
          <p className="text-sm text-muted-foreground">{formatPrice(item.price)}</p>
          {item.detail ? (
            <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
          ) : null}
        </div>

        <div className="mt-1 flex items-center justify-between">
          {hasQuantity && onUpdateQuantity ? (
            <div className="flex h-8 items-center rounded-md border">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-full w-8"
                onClick={() => onUpdateQuantity(item.id, item.quantity! - 1)}
                disabled={item.quantity! <= 1}
                aria-label="Decrease quantity"
              >
                <Minus className="h-3 w-3" />
              </Button>
              <div className="w-8 text-center text-sm font-medium">{item.quantity}</div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-full w-8"
                onClick={() => onUpdateQuantity(item.id, item.quantity! + 1)}
                aria-label="Increase quantity"
              >
                <Plus className="h-3 w-3" />
              </Button>
            </div>
          ) : item.badgeLabel ? (
            <div className="rounded bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
              {item.badgeLabel}
            </div>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-2 h-7 w-7 hover:bg-red-50 hover:text-red-500"
            onClick={() => onRemoveItem(item.id)}
            aria-label="Remove item"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
