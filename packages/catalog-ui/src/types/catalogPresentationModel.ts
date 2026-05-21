import type { ReactNode } from "react";

/** Visual badge on cards and detail headers. */
export type CatalogBadge = {
  id: string;
  label: string;
  tone?: "default" | "warning" | "destructive" | "success" | "muted";
};

/** Tab content for catalog detail pages. */
export type CatalogDetailTab = {
  id: string;
  label: string;
  content: ReactNode;
};

/**
 * Presentation-only catalog row — adapters map domain models (marketplace, BDPM, stock)
 * into this shape. No compliance or persistence logic here.
 */
export interface CatalogPresentationModel {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  imageUrl?: string;
  imageUrls?: string[];
  category?: string;
  brand?: string;
  tags?: string[];
  badges?: CatalogBadge[];
  /** Pre-formatted price string, e.g. "€29.99" or "Reference". */
  priceLabel?: string | null;
  availabilityLabel?: string | null;
  regulatoryBadges?: CatalogBadge[];
  metadata?: Record<string, string>;
  detailTabs?: CatalogDetailTab[];
}
