export const CART_PLACEHOLDER_IMAGE =
  "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&q=80";

export type ShoppingCartLine = {
  id: string;
  name: string;
  price: number;
  /** When omitted, the line renders as a non-quantity item (plans, boosts). */
  quantity?: number;
  imageUrl?: string;
  category?: string;
  badgeLabel?: string;
  detail?: string;
};
