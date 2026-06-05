export const SAVED_LIST_VISIBILITY = ["private"] as const;

export type SavedListVisibility = typeof SAVED_LIST_VISIBILITY[number];

export const DEFAULT_FAVORITES_LIST_NAME = "Favorites";

export type SavedProductListResponse = {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
  visibility: SavedListVisibility;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
};

export type SavedProductItemResponse = {
  id: string;
  listingId: string;
  displayName: string;
  imageUrl: string | null;
  categoryLabel: string | null;
  priceLabel: string | null;
  sellerType: "pharmacy" | "supplier" | null;
  publicAvailability: string | null;
  savedAt: string;
};

export type ListingSaveStateResponse = {
  listingId: string;
  saved: boolean;
  listIds: string[];
  defaultListItemId: string | null;
};
