import type { ShoppingCartLine } from "./types";

export function getShoppingCartTotal(items: ShoppingCartLine[]): number {
  return items.reduce((total, item) => {
    if (item.quantity != null) {
      return total + item.price * item.quantity;
    }
    return total + item.price;
  }, 0);
}

export function getShoppingCartCount(items: ShoppingCartLine[]): number {
  return items.reduce((count, item) => {
    if (item.quantity != null) {
      return count + item.quantity;
    }
    return count + 1;
  }, 0);
}

export function formatEuroPrice(price: number): string {
  return `€${price.toFixed(2)}`;
}

/** Map legacy website/dashboard cart rows (snake_case image_url, plan/boost types). */
export function toShoppingCartLine(item: {
  id: string;
  name: string;
  price: number;
  quantity?: number;
  image_url?: string;
  imageUrl?: string;
  category?: string;
  type?: "plan" | "boost";
  interval?: string;
  boost_type?: string;
  duration?: string;
}): ShoppingCartLine {
  const imageUrl = item.imageUrl ?? item.image_url;
  const isPlan = item.type === "plan";
  const isBoost = item.type === "boost";

  if (isPlan || isBoost) {
    return {
      id: item.id,
      name: item.name,
      price: item.price,
      imageUrl,
      badgeLabel: isPlan ? "Subscription" : "One-time",
      detail: isPlan
        ? `${item.interval ?? ""} plan`.trim()
        : isBoost
          ? [item.boost_type, item.duration].filter(Boolean).join(", ")
          : undefined,
    };
  }

  return {
    id: item.id,
    name: item.name,
    price: item.price,
    quantity: item.quantity ?? 1,
    imageUrl,
    category: item.category,
  };
}
