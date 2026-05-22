import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PharmacyNextAction } from "@/lib/pharmacy/pharmacyQueueDisplay";

export function PharmacyNextActionCard({
  action,
}: {
  action: PharmacyNextAction;
}) {
  return (
    <Card data-testid="pharmacy-next-action">
      <CardHeader className="py-3">
        <CardTitle className="text-base">Next action</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="font-medium text-sm">{action.label}</p>
        <p className="text-sm text-muted-foreground mt-1">{action.detail}</p>
      </CardContent>
    </Card>
  );
}
