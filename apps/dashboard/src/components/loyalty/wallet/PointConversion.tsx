
import React, { useState } from "react";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowRightLeft, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { useLoyaltyStatus } from "@/hooks/loyalty/useLoyaltyStatus";
import { supabase } from "@/lib/supabase";
import { LOYALTY_POINTS_PER_EUR } from "./loyaltyWalletConstants";
import { cn } from "@/lib/utils";

type PointConversionProps = {
  compact?: boolean;
  idPrefix?: string;
  onConverted?: () => void;
};

export function PointConversion({
  compact = false,
  idPrefix = "loyalty",
  onConverted,
}: PointConversionProps) {
  const [pointsToConvert, setPointsToConvert] = useState<number>(0);
  const [isConverting, setIsConverting] = useState(false);
  const loyalty = useLoyaltyStatus();
  const pointsId = `${idPrefix}-points`;
  const moneyId = `${idPrefix}-money`;

  const handlePointConversion = async () => {
    if (pointsToConvert <= 0) {
      toast.error("Please enter a valid number of points to convert");
      return;
    }

    if (pointsToConvert > loyalty.availablePoints) {
      toast.error("You don't have enough points to convert");
      return;
    }

    setIsConverting(true);

    try {
      const { data, error } = await supabase.functions.invoke('convert-points', {
        body: { points: pointsToConvert }
      });

      if (error) throw error;
      if (!data.success) throw new Error(data.error);

      toast.success(data.message);
      setPointsToConvert(0);
      loyalty.refetch();
      onConverted?.();
    } catch (error) {
      console.error("Error converting points:", error);
      toast.error(error instanceof Error ? error.message : "Failed to convert points. Please try again.");
    } finally {
      setIsConverting(false);
    }
  };

  const handleQuantityChange = (change: number) => {
    const newValue = pointsToConvert + change;
    if (newValue >= 0 && newValue <= loyalty.availablePoints) {
      setPointsToConvert(newValue);
    }
  };

  const handleDirectInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value) || 0;
    if (value >= 0 && value <= loyalty.availablePoints) {
      setPointsToConvert(value);
    }
  };

  const body = (
    <>
      {!compact ? (
        <p className="text-sm text-muted-foreground mb-4">
          Convert your loyalty points to wallet funds at a rate of{" "}
          {LOYALTY_POINTS_PER_EUR} points = €1.00.
        </p>
      ) : null}
      <div className={cn("flex flex-col gap-4", !compact && "md:flex-row md:items-end")}>
        <div className="flex-1">
          <label htmlFor={pointsId} className="block text-sm font-medium mb-1">
            Points to convert
          </label>
          <div className="flex items-center w-full h-10 border rounded-md bg-background">
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={() => handleQuantityChange(-100)}
              disabled={pointsToConvert <= 0}
              className="h-full shrink-0"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Input
              id={pointsId}
              type="number"
              min="0"
              max={loyalty.availablePoints}
              value={pointsToConvert || ""}
              onChange={handleDirectInput}
              className="h-full border-0 text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <Button
              variant="ghost"
              size="icon"
              type="button"
              onClick={() => handleQuantityChange(100)}
              disabled={pointsToConvert >= loyalty.availablePoints}
              className="h-full shrink-0"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {!compact ? (
          <div className="text-center md:text-left py-2 md:pb-0">
            <ArrowRightLeft className="mx-auto md:mx-0" />
          </div>
        ) : null}
        <div className="flex-1">
          <label htmlFor={moneyId} className="block text-sm font-medium mb-1">
            Wallet amount
          </label>
          <Input
            id={moneyId}
            type="text"
            value={`€${(pointsToConvert / LOYALTY_POINTS_PER_EUR).toFixed(2)}`}
            disabled
            className="w-full bg-muted"
          />
        </div>
      </div>
    </>
  );

  if (compact) {
    return (
      <div className="rounded-lg border border-emerald-100 bg-white/80 p-3">
        {body}
        <Button
          type="button"
          onClick={() => void handlePointConversion()}
          disabled={
            isConverting ||
            pointsToConvert <= 0 ||
            pointsToConvert > loyalty.availablePoints
          }
          className="mt-3 w-full bg-emerald-600 hover:bg-emerald-700"
          size="sm"
        >
          {isConverting ? "Converting…" : "Convert points"}
        </Button>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Convert Points to Money</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
      <CardFooter>
        <Button
          type="button"
          onClick={() => void handlePointConversion()}
          disabled={
            isConverting ||
            pointsToConvert <= 0 ||
            pointsToConvert > loyalty.availablePoints
          }
          className="w-full"
        >
          {isConverting ? "Converting..." : "Convert Points"}
        </Button>
      </CardFooter>
    </Card>
  );
}
