/**
 * Frontend PR 2 — availability badge for a preparation line.
 *
 * Reconciles the two vocabularies the team uses:
 *
 *   Backend wire tag (`PreparationAvailabilityTag`)
 *     in_stock, low_stock, partially_available, out_of_stock,
 *     under_order, discontinued_or_unavailable, generic_available
 *
 *   Product-spec display label (what the user asked us to render)
 *     in_stock, insufficient_stock, under_order, unavailable,
 *     discontinued, generic_available
 *
 * The component normalises onto the product-spec wording, so the user
 * never sees the more verbose backend identifiers, while the backend
 * stays free to evolve its own tag enum.
 */

import * as React from "react";

import { Badge } from "@/components/ui/badge";
import type {
  PreparationAvailabilityTag,
  PreparationPrimaryTag,
} from "@/services/pharmacyApi";

type Variant = React.ComponentProps<typeof Badge>["variant"];

interface DisplayMapping {
  label: string;
  variant: Variant;
}

/**
 * Maps every backend tag onto a product-spec display label + a Mediloop
 * Badge variant. Visual semantics are conservative:
 *
 *   - `in_stock` / `generic_available`        → success
 *   - `under_order` / `low_stock`             → secondary (informational)
 *   - `insufficient_stock` (partially)        → default (warning)
 *   - `unavailable` (out_of_stock)            → destructive
 *   - `discontinued`                          → destructive
 */
const TAG_TO_DISPLAY: Record<
  PreparationAvailabilityTag,
  DisplayMapping
> = {
  in_stock: { label: "In stock", variant: "success" },
  low_stock: { label: "In stock", variant: "success" },
  partially_available: { label: "Insufficient stock", variant: "default" },
  out_of_stock: { label: "Unavailable", variant: "destructive" },
  under_order: { label: "Under order", variant: "secondary" },
  discontinued_or_unavailable: {
    label: "Discontinued",
    variant: "destructive",
  },
  generic_available: { label: "Generic available", variant: "success" },
};

export interface AvailabilityBadgeProps {
  tag: PreparationAvailabilityTag | PreparationPrimaryTag | string;
  className?: string;
}

export function AvailabilityBadge({ tag, className }: AvailabilityBadgeProps) {
  const known = tag in TAG_TO_DISPLAY
    ? (tag as PreparationAvailabilityTag)
    : null;
  if (!known) {
    return (
      <Badge variant="outline" className={className} data-availability={tag}>
        {tag}
      </Badge>
    );
  }
  const display = TAG_TO_DISPLAY[known];
  return (
    <Badge
      variant={display.variant}
      className={className}
      data-availability={tag}
    >
      {display.label}
    </Badge>
  );
}
