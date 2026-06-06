
import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoyaltyWalletSummary } from "./wallet/LoyaltyWalletSummary";

export function WalletSection() {
  return (
    <div className="space-y-6">
      <LoyaltyWalletSummary variant="full" showConversion />

      <Card>
        <CardHeader>
          <CardTitle>Transaction History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <p className="text-muted-foreground">No transactions yet</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
