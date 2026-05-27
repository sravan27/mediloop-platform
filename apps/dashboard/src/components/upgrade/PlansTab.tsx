import React from "react";
import { useQuery } from "@tanstack/react-query";
import { useCart } from "@/contexts/CartContext";
import { toast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { PlanCartItem } from "@/types/cart";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  listSubscriptionPlansByRole,
  resolveSubscriptionPlanRole,
  type SubscriptionDisplayPlan,
} from "@/services/subscriptionPlansApi";
import {
  MIN_PLAN_CARD_HEIGHT_PX,
  SubscriptionPlanCard,
} from "@/components/upgrade/SubscriptionPlanCard";
import { cn } from "@/lib/utils";

const EMPTY_PLANS: SubscriptionDisplayPlan[] = [];

function isRecommendedPlan(
  plan: SubscriptionDisplayPlan,
  index: number,
  total: number,
): boolean {
  const meta = plan.metadata ?? {};
  if (typeof meta.recommended === "boolean") return meta.recommended;
  if (typeof meta.highlight === "string" && meta.highlight.toLowerCase().includes("popular")) {
    return true;
  }
  if (total >= 3) return index === 1;
  if (total === 2) return index === 1;
  return false;
}

/** Tallest natural front-face height across plans — locks row so flip does not reflow siblings. */
function usePlanRowSlotHeight(planIdsKey: string) {
  const [rowSlotHeight, setRowSlotHeight] = React.useState(0);
  const heightsRef = React.useRef<Record<string, number>>({});

  React.useEffect(() => {
    heightsRef.current = {};
    setRowSlotHeight(0);
  }, [planIdsKey]);

  const reportFrontHeight = React.useCallback((planId: string, height: number) => {
    if (height <= 0) return;
    const safeHeight = Math.max(height, MIN_PLAN_CARD_HEIGHT_PX);
    if (heightsRef.current[planId] === safeHeight) return;
    heightsRef.current[planId] = safeHeight;
    const max = Math.max(...Object.values(heightsRef.current));
    setRowSlotHeight((prev) => (max > prev ? max : prev));
  }, []);

  return { rowSlotHeight, reportFrontHeight };
}

export function PlansTab() {
  const { profile } = useAuth();
  const { addToCart } = useCart();
  const catalogRole = resolveSubscriptionPlanRole(profile?.role);

  const [quantities, setQuantities] = React.useState<Record<string, number>>({});

  const plansQuery = useQuery({
    queryKey: ["subscription-plans", catalogRole],
    queryFn: () => listSubscriptionPlansByRole(catalogRole),
  });

  const plans = plansQuery.data ?? EMPTY_PLANS;
  const planIdsKey = React.useMemo(
    () => plans.map((p) => p.id).join(","),
    [plans],
  );
  const { rowSlotHeight, reportFrontHeight } = usePlanRowSlotHeight(planIdsKey);

  React.useEffect(() => {
    if (!plans.length) return;
    setQuantities((prev) => {
      const next = { ...prev };
      for (const plan of plans) {
        if (next[plan.key] == null) next[plan.key] = 1;
      }
      return next;
    });
  }, [plans]);

  const getPremiumContent = (role: string) => {
    switch (role) {
      case "doctor":
        return {
          title: "Upgrade your practice",
          description:
            "Choose a cabinet plan with the telemedicine and analytics features you need.",
          image: "/lovable-uploads/ab37fc95-08f9-46e5-b625-5ed4085e65d0.png",
          buttonText: "Compare plans below",
        };
      case "pharmacist":
        return {
          title: "Upgrade your pharmacy",
          description:
            "Streamline operations with inventory, inbox, and B2B supplier workflows.",
          image: "/lovable-uploads/2e347c1d-4330-466b-b798-7c68a262f812.png",
          buttonText: "Compare plans below",
        };
      case "clinic":
        return {
          title: "Clinic workspace plans",
          description: "Multi-provider scheduling, governance, and shared clinical tools.",
          image: "/lovable-uploads/ab37fc95-08f9-46e5-b625-5ed4085e65d0.png",
          buttonText: "Compare plans below",
        };
      default:
        return {
          title: "Upgrade your health journey",
          description:
            "Get priority access to care teams and exclusive patient services.",
          image: "/lovable-uploads/27b7ec08-9cac-46b6-9641-e95a33834436.png",
          buttonText: "Compare plans below",
        };
    }
  };

  const premiumContent = getPremiumContent(catalogRole);

  const handleQuantityChange = (planKey: string, change: number) => {
    setQuantities((prev) => ({
      ...prev,
      [planKey]: Math.max(1, (prev[planKey] ?? 1) + change),
    }));
  };

  const handleAddToCart = (plan: SubscriptionDisplayPlan) => {
    const quantity = quantities[plan.key] ?? 1;
    const priceEur =
      plan.monthly_price_cents != null ? plan.monthly_price_cents / 100 : 0;
    const features = [
      ...plan.displayFeatures,
      ...plan.displayServices.map((s) => `Service: ${s}`),
    ];

    addToCart({
      id: `plan-${plan.key}`,
      name: plan.name,
      price: priceEur,
      type: "plan" as const,
      interval: "monthly",
      features,
      quantity,
    } as PlanCartItem);

    toast({
      title: "Added to cart",
      description: `${quantity} × ${plan.name} added to cart`,
    });
  };

  return (
    <div className="space-y-8">
      <Card className="relative overflow-hidden bg-gradient-to-r from-blue-500 to-blue-600 p-8 shadow-lg border-0 text-white">
        <div className="flex justify-between items-center h-full">
          <div className="flex-1 pr-6 max-w-lg">
            <h2 className="text-3xl font-bold mb-3">{premiumContent.title}</h2>
            <p className="text-blue-100 mb-6 text-lg leading-relaxed">
              {premiumContent.description}
            </p>
            <Button
              size="lg"
              className="bg-white text-blue-600 hover:bg-blue-50 shadow-md"
              type="button"
              onClick={() => {
                document.getElementById("subscription-plans-grid")?.scrollIntoView({
                  behavior: "smooth",
                });
              }}
            >
              {premiumContent.buttonText}
            </Button>
          </div>
          <img
            src={premiumContent.image}
            alt=""
            className="w-64 h-64 object-contain hidden lg:block"
          />
        </div>
      </Card>

      {plansQuery.isLoading && (
        <p className="text-muted-foreground text-center py-12">Loading plans…</p>
      )}

      {plansQuery.isError && (
        <Alert variant="destructive">
          <AlertTitle>Could not load plans</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span>
              {(plansQuery.error as Error).message}. Ensure migrations 015/031 are applied
              and seeds have been run on your database.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => void plansQuery.refetch()}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {plansQuery.isSuccess && plans.length === 0 && (
        <Alert>
          <AlertTitle>No plans published for this role</AlertTitle>
          <AlertDescription>
            Run <code className="text-sm">deno task seed-subscription-plans-xlsx</code>{" "}
            against your Neon database, then refresh. See{" "}
            <code className="text-sm">docs/operations/subscription-catalog-runbook.md</code>.
          </AlertDescription>
        </Alert>
      )}

      {plans.length > 0 && (
        <div
          id="subscription-plans-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 items-start gap-6 overflow-x-hidden pb-8"
        >
          {plans.map((plan, index) => {
            const recommended = isRecommendedPlan(plan, index, plans.length);
            const slotHeight =
              rowSlotHeight >= MIN_PLAN_CARD_HEIGHT_PX ? rowSlotHeight : undefined;

            return (
              <div
                key={plan.id}
                className={cn("min-h-0", recommended && "pb-6")}
                style={
                  slotHeight != null
                    ? { height: slotHeight, minHeight: slotHeight }
                    : undefined
                }
              >
                <SubscriptionPlanCard
                  plan={plan}
                  recommended={recommended}
                  quantity={quantities[plan.key] ?? 1}
                  onQuantityChange={(delta) => handleQuantityChange(plan.key, delta)}
                  onAddToCart={() => handleAddToCart(plan)}
                  rowSlotHeight={rowSlotHeight}
                  onReportFrontHeight={reportFrontHeight}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
