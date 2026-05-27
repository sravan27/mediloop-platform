import React from "react";
import { Minus, Plus, RotateCcw, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SubscriptionDisplayPlan } from "@/services/subscriptionPlansApi";
import { cn } from "@/lib/utils";

/** 32rem — floor so a bad measure cannot squash cards to a header strip. */
export const MIN_PLAN_CARD_HEIGHT_PX = 512;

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

function PlanCardFooter({
  side,
  active,
  hasTechnical,
  technicalCount,
  onFlipClick,
  recommended,
  quantity,
  onQuantityChange,
  onAddToCart,
  contactSalesOnly,
}: {
  side: "front" | "back";
  active: boolean;
  hasTechnical: boolean;
  technicalCount: number;
  onFlipClick: () => void;
  recommended: boolean;
  quantity: number;
  onQuantityChange: (delta: number) => void;
  onAddToCart: () => void;
  contactSalesOnly: boolean;
}) {
  return (
    <div
      className={cn("shrink-0 border-t border-border/60 pt-2", !active && "pointer-events-none")}
      aria-hidden={!active}
    >
      {hasTechnical ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mb-3 h-9 w-full text-xs text-muted-foreground"
          onClick={onFlipClick}
          tabIndex={active ? 0 : -1}
        >
          {side === "front" ? (
            <>View technical entitlements ({technicalCount})</>
          ) : (
            <>
              <RotateCcw className="mr-2 h-4 w-4" />
              Back to plan overview
            </>
          )}
        </Button>
      ) : (
        <div className="mb-3 h-9" aria-hidden />
      )}

      {side === "front" ? (
        <div className="space-y-3">
          <div className="flex h-10 items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">Quantity</span>
            <div className="flex h-10 w-28 items-center border rounded-md">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onQuantityChange(-1)}
                disabled={quantity <= 1}
                className="h-full"
                tabIndex={active ? 0 : -1}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <div className="flex-1 text-center text-sm font-medium">{quantity}</div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onQuantityChange(1)}
                className="h-full"
                tabIndex={active ? 0 : -1}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <Button
            type="button"
            className="flex h-10 w-full items-center justify-center gap-2"
            variant={recommended ? "default" : "outline"}
            disabled={contactSalesOnly}
            onClick={onAddToCart}
            tabIndex={active ? 0 : -1}
          >
            <ShoppingCart className="h-4 w-4" />
            {contactSalesOnly ? "Contact sales" : "Add to cart"}
          </Button>
        </div>
      ) : (
        <div className="invisible space-y-3" aria-hidden>
          <div className="flex h-10 items-center justify-between gap-2">
            <span className="text-sm">Quantity</span>
            <div className="h-10 w-28 border rounded-md" />
          </div>
          <div className="h-10 w-full rounded-md border" />
        </div>
      )}
    </div>
  );
}

export interface SubscriptionPlanCardProps {
  plan: SubscriptionDisplayPlan;
  recommended?: boolean;
  quantity: number;
  onQuantityChange: (delta: number) => void;
  onAddToCart: () => void;
  rowSlotHeight?: number;
  onReportFrontHeight?: (planId: string, height: number) => void;
}

export function SubscriptionPlanCard({
  plan,
  recommended = false,
  quantity,
  onQuantityChange,
  onAddToCart,
  rowSlotHeight = 0,
  onReportFrontHeight,
}: SubscriptionPlanCardProps) {
  const [flipped, setFlipped] = React.useState(false);
  const frontRef = React.useRef<HTMLDivElement>(null);
  const overviewRef = React.useRef<HTMLDivElement>(null);
  const technicalRef = React.useRef<HTMLDivElement>(null);
  const lastReportedHeight = React.useRef(0);
  const [overviewHeight, setOverviewHeight] = React.useState(0);
  const [technicalHeight, setTechnicalHeight] = React.useState(0);

  const priceLabel = formatMonthlyPrice(plan.monthly_price_cents, plan.metadata);
  const technical = plan.technicalFeatures ?? [];
  const hasTechnical = technical.length > 0;
  const contactSalesOnly = plan.metadata?.contact_sales_only === true;
  const heightLocked = rowSlotHeight >= MIN_PLAN_CARD_HEIGHT_PX;

  const shellVisual = recommended
    ? "border-primary bg-primary/5 shadow-md"
    : "border-border bg-white";

  const shellClass = cn(
    "col-start-1 row-start-1 flex min-h-0 flex-col overflow-hidden rounded-lg border p-6 shadow-sm [backface-visibility:hidden]",
    shellVisual,
    heightLocked && "h-full",
  );

  React.useLayoutEffect(() => {
    if (heightLocked || flipped || !onReportFrontHeight || !frontRef.current) return;
    const height = Math.max(
      MIN_PLAN_CARD_HEIGHT_PX,
      Math.round(frontRef.current.offsetHeight),
    );
    if (height === lastReportedHeight.current) return;
    lastReportedHeight.current = height;
    onReportFrontHeight(plan.id, height);
  }, [
    heightLocked,
    flipped,
    onReportFrontHeight,
    plan.id,
    plan.displayFeatures,
    plan.displayServices,
    plan.description,
    plan.monthly_price_cents,
    hasTechnical,
    recommended,
  ]);

  React.useLayoutEffect(() => {
    if (!overviewRef.current || flipped) return;
    setOverviewHeight(overviewRef.current.offsetHeight);
  }, [plan.displayFeatures, plan.displayServices, heightLocked, flipped]);

  React.useLayoutEffect(() => {
    if (!hasTechnical || !technicalRef.current) return;
    setTechnicalHeight(technicalRef.current.scrollHeight);
  }, [hasTechnical, technical.length, heightLocked]);

  const technicalScrolls =
    overviewHeight > 0 && technicalHeight > overviewHeight;

  const technicalList = (
    <>
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Technical entitlements
      </p>
      <ul className="space-y-2">
        {technical.map((tf) => (
          <li key={tf.key} className="flex items-start gap-2">
            <span className="shrink-0 text-green-500">✓</span>
            <span>{formatTechnicalLine(tf)}</span>
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <div
      className={cn(
        "relative w-full",
        recommended && "z-10 pt-3",
      )}
    >
      {recommended && (
        <div className="pointer-events-none absolute top-0 left-1/2 z-30 -translate-x-1/2 rounded-md bg-primary px-3 py-1 text-xs text-white shadow-sm">
          Recommended
        </div>
      )}

      <div
        className={cn(
          "relative w-full overflow-hidden [perspective:1200px]",
          !heightLocked && "min-h-[32rem]",
        )}
        style={
          heightLocked
            ? { height: rowSlotHeight, minHeight: rowSlotHeight }
            : undefined
        }
      >
        <div
          className={cn(
            "grid h-full min-h-0 transition-transform duration-700 ease-in-out [transform-style:preserve-3d]",
            "[&>*]:col-start-1 [&>*]:row-start-1",
            flipped && "[transform:rotateY(180deg)]",
          )}
        >
          {/* Front */}
          <div
            ref={frontRef}
            className={cn(
              shellClass,
              !flipped ? "z-10" : "z-0",
              flipped && "pointer-events-none",
            )}
            aria-hidden={flipped}
          >
            <div className="shrink-0">
              <h2 className="mb-1 text-xl font-semibold">{plan.name}</h2>
              {plan.description && (
                <p className="mb-3 text-sm text-muted-foreground">{plan.description}</p>
              )}
              <div className="mb-4 text-3xl font-bold">
                {priceLabel}
                {plan.monthly_price_cents != null && (
                  <span className="text-lg font-normal text-muted-foreground">/month</span>
                )}
              </div>
            </div>

            <div ref={overviewRef} className="shrink-0 text-sm space-y-4">
              {plan.displayFeatures.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Features
                  </p>
                  <PlanBulletList items={plan.displayFeatures} variant="feature" />
                </div>
              )}
              {plan.displayServices.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Services
                  </p>
                  <PlanBulletList items={plan.displayServices} variant="service" />
                </div>
              )}
              {plan.displayFeatures.length === 0 && plan.displayServices.length === 0 && (
                <p className="text-muted-foreground">See plan details in checkout.</p>
              )}
            </div>

            <div className={cn(heightLocked ? "min-h-8 flex-1" : "min-h-8 shrink-0")} aria-hidden />

            <PlanCardFooter
              side="front"
              active={!flipped}
              hasTechnical={hasTechnical}
              technicalCount={technical.length}
              onFlipClick={() => setFlipped(true)}
              recommended={recommended}
              quantity={quantity}
              onQuantityChange={onQuantityChange}
              onAddToCart={onAddToCart}
              contactSalesOnly={contactSalesOnly}
            />
          </div>

          {/* Back */}
          {hasTechnical && (
            <div
              className={cn(
                shellClass,
                "text-left [transform:rotateY(180deg)]",
                flipped ? "z-10" : "z-0",
                !flipped && "pointer-events-none",
              )}
              aria-hidden={!flipped}
            >
              <div className="shrink-0">
                <h2 className="mb-1 text-xl font-semibold">{plan.name}</h2>
                <p className="mb-3 text-sm text-muted-foreground">
                  Technical entitlements — rate limits, capacity, and platform configuration
                  enforced by your subscription.
                </p>
              </div>

              <div className="mb-3 min-h-0 flex-1 text-sm">
                {technicalScrolls && overviewHeight > 0 ? (
                  <div
                    className={cn(
                      "h-full overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]",
                      "[scrollbar-width:thin]",
                      "[scrollbar-color:hsl(var(--border))_hsl(var(--muted))]",
                      "[&::-webkit-scrollbar]:w-2.5",
                      "[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border",
                      "[&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-muted/40",
                    )}
                    style={{ maxHeight: overviewHeight }}
                  >
                    <div ref={technicalRef}>{technicalList}</div>
                  </div>
                ) : (
                  <div ref={technicalRef}>{technicalList}</div>
                )}
              </div>

              <PlanCardFooter
                side="back"
                active={flipped}
                hasTechnical={hasTechnical}
                technicalCount={technical.length}
                onFlipClick={() => setFlipped(false)}
                recommended={recommended}
                quantity={quantity}
                onQuantityChange={onQuantityChange}
                onAddToCart={onAddToCart}
                contactSalesOnly={contactSalesOnly}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
