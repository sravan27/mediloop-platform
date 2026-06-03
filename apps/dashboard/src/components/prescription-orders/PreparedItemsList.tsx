import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  OrderPaymentInfo,
  PatientOrderItemView,
} from "@/services/prescriptionOrdersApi";
import { formatMoney } from "@/lib/prescription-orders/orderStatusCopy";

function lineTotal(item: PatientOrderItemView): number | null {
  if (item.unitPrice == null) return null;
  return item.unitPrice * item.quantity;
}

export function PreparedItemsList({
  paymentInfo,
}: {
  paymentInfo: OrderPaymentInfo;
}) {
  const { items, order } = paymentInfo;
  if (!items.length) return null;

  return (
    <Card data-testid="prescription-order-prepared-items">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Your pharmacy order</CardTitle>
        <p className="text-sm text-muted-foreground">
          Items prepared by your pharmacy for this prescription order.
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {items.map((item) => {
            const total = lineTotal(item);
            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {item.dispensedMedicationName}
                    {item.isGenericSubstitution ? (
                      <span className="text-muted-foreground font-normal">
                        {" "}(generic)
                      </span>
                    ) : null}
                  </p>
                  {item.unitPrice != null ? (
                    <p className="text-xs text-muted-foreground">
                      {formatMoney(item.unitPrice, order.currencyCode)} each
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0 text-right text-sm">
                  <p className="text-muted-foreground">×{item.quantity}</p>
                  {total != null ? (
                    <p className="font-medium">
                      {formatMoney(total, order.currencyCode)}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
      {order.patientDueAmount != null ? (
        <CardFooter className="flex items-center justify-between border-t bg-muted/20 py-4">
          <span className="text-sm font-medium">Amount due</span>
          <span className="text-lg font-semibold">
            {formatMoney(order.patientDueAmount, order.currencyCode)}
          </span>
        </CardFooter>
      ) : null}
    </Card>
  );
}
