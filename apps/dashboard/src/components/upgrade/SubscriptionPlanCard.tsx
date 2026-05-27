import React from "react";
import { Minus, Plus, RotateCcw, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { SubscriptionDisplayPlan } from "@/services/subscriptionPlansApi";
import { cn } from "@/lib/utils";

/** Fixed card height — lists scroll inside; avoids row stretch from long tiers (e.g. Cabinet Max). */
const PLAN_CARD_HEIGHT = "h-[32rem]";

function formatMonthlyPrice(
  cents: number | null,
  metadata: Record<string, unknown> | null,
): string {
  if (metadata?.contact_sales_only === true) return "Contact us";
  if (cents == null) return "Contact us";
  return `€${(cents / 100).toFixed(2)}`;
}

function formatTechnicalLine(
  feature: SubscriptionDisplayPlan["technicalFeatures"][number],
): string {
  const label =
    feature.name?.trim() ||
    feature.key.replace(/^rate_limit_/, "Rate limit: ").replace(/_/g, " ");
  if (feature.value_type === "boolean") {
    return feature.value === "true" ? label : `${label} (off)`;
  }
  if (feature.value_type === "json") {
    try {
      const parsed = JSON.parse(feature.value) as Record<string, unknown>;
      const parts = Object.entries(parsed)
        .filter(([, v]) => v != null && v !== "")
        .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
        .slice(0, 3);
      return parts.length > 0 ? `${label} (${parts.join(", ")})` : label;
    } catch {
      return label;
    }
  }
  return `${label}: ${feature.value}`;
}

function PlanBulletList({
  items,
  variant,
}: {
  items: string[];
  variant: "feature" | "service";
}) {
  const markClass = variant === "feature" ? "text-green-500" : "text-blue-500";
  return (
    <ul className="space-y-2">
      {items.map((line, i) => (
        <li key={`${variant}-${i}-${line}`} className="flex items-start gap-2">
          <span className={cn("shrink-0", markClass)}>✓</span>
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function PlanListScroll({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <ScrollArea className={cn("min-h-0 flex-1", className)}>
      <div className="pr-3 pb-1">{children}</div>
    </ScrollArea>
  );
}

export interface SubscriptionPlanCardProps {
  plan: SubscriptionDisplayPlan;
  recommended?: boolean;
  quantity: number;
  onQuantityChange: (delta: number) => void;
  onAddToCart: () => void;
}

export function SubscriptionPlanCard({
  plan,
  recommended = false,
  quantity,
  onQuantityChange,
  onAddToCart,
}: SubscriptionPlanCardProps) {
  const [flipped, setFlipped] = React.useState(false);
  const priceLabel = formatMonthlyPrice(plan.monthly_price_cents, plan.metadata);
  const technical = plan.technicalFeatures ?? [];
  const hasTechnical = technical.length > 0;

  const shellClass = cn(
    "border rounded-lg p-6 flex flex-col shadow-sm h-full min-h-0 overflow-hidden",
    recommended ? "bg-primary/5 border-primary shadow-md" : "bg-white",
  );

  return (
    <div className={cn("relative w-full [perspective:1200px]", PLAN_CARD_HEIGHT)}>
      {recommended && (
        <div className="absolute -top-3 left-1/2 z-20 -translate-x-1/2 px-3 py-1 bg-primary text-white text-xs rounded-md pointer-events-none">
          Recommended
        </div>
      )}

      <div
        className={cn(
          "relative grid h-full min-h-0 transition-transform duration-700 ease-in-out [transform-style:preserve-3d] [&>*]:h-full [&>*]:min-h-0",
          flipped && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front */}
        <div
          className={cn(
            shellClass,
            "col-start-1 row-start-1 [backface-visibility:hidden]",
          )}
        >
          <div className="shrink-0">
            <h2 className="text-xl font-semibold mb-1">{plan.name}</h2>
            {plan.description && (
              <p className="text-sm text-muted-foreground mb-3">{plan.description}</p>
            )}
            <div className="text-3xl font-bold mb-4">
              {priceLabel}
              {plan.monthly_price_cents != null && (
                <span className="text-lg text-muted-foreground font-normal">/month</span>
              )}
            </div>
          </div>

          <PlanListScroll className="mb-3 text-sm">
            <div className="space-y-4">
              {plan.displayFeatures.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                    Features
                  </p>
                  <PlanBulletList items={plan.displayFeatures} variant="feature" />
                </div>
              )}
              {plan.displayServices.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                    Services
                  </p>
                  <PlanBulletList items={plan.displayServices} variant="service" />
                </div>
              )}
              {plan.displayFeatures.length === 0 && plan.displayServices.length === 0 && (
                <p className="text-muted-foreground">See plan details in checkout.</p>
              )}
            </div>
          </PlanListScroll>

          <div className="shrink-0 space-y-3 pt-2 border-t border-border/60">
            {hasTechnical && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-xs text-muted-foreground"
                onClick={() => setFlipped(true)}
              >
                View technical entitlements ({technical.length})
              </Button>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">Quantity</span>
              <div className="flex items-center w-28 h-10 border rounded-md">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onQuantityChange(-1)}
                  disabled={quantity <= 1}
                  className="h-full"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <div className="flex-1 text-center font-medium text-sm">{quantity}</div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onQuantityChange(1)}
                  className="h-full"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <Button
              type="button"
              className="w-full flex items-center justify-center gap-2"
              variant={recommended ? "default" : "outline"}
              disabled={plan.metadata?.contact_sales_only === true}
              onClick={onAddToCart}
            >
              <ShoppingCart className="h-4 w-4" />
              {plan.metadata?.contact_sales_only === true ? "Contact sales" : "Add to cart"}
            </Button>
          </div>
        </div>

        {/* Back */}
        {hasTechnical && (
          <div
            className={cn(
              shellClass,
              "col-start-1 row-start-1 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]",
            )}
          >
            <div className="shrink-0 mb-3">
              <h2 className="text-xl font-semibold mb-1">{plan.name}</h2>
              <p className="text-sm text-muted-foreground">
                Technical entitlements — rate limits, capacity, and platform
                configuration enforced by your subscription.
              </p>
            </div>

            <PlanListScroll className="mb-3 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                Technical entitlements
              </p>
              <ul className="space-y-2">
                {technical.map((tf) => (
                  <li key={tf.key} className="flex items-start gap-2">
                    <span className="text-green-500 shrink-0">✓</span>
                    <span>{formatTechnicalLine(tf)}</span>
                  </li>
                ))}
              </ul>
            </PlanListScroll>

            <div className="shrink-0 pt-2 border-t border-border/60">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-xs text-muted-foreground"
                onClick={() => setFlipped(false)}
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Back to plan overview
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
