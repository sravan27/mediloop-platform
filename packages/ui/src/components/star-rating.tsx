import * as React from "react";

import { cn } from "../utils/cn";

type StarRatingProps = {
  value: number;
  max?: number;
  className?: string;
};

function StarRating({ value, max = 5, className }: StarRatingProps) {
  const clamped = Math.max(0, Math.min(max, Math.round(value)));

  return (
    <span
      data-slot="star-rating"
      className={cn("inline-block tracking-tight", className)}
      aria-label={`${clamped} out of ${max} stars`}
    >
      {"★".repeat(clamped)}
      {"☆".repeat(max - clamped)}
    </span>
  );
}

export { StarRating };
