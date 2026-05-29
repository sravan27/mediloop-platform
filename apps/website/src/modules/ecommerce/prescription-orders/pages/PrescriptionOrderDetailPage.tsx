import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PrescriptionOrdersGuard } from "../components/PrescriptionOrdersGuard.tsx";
import { StatusTimeline } from "../components/StatusTimeline.tsx";
import { PaymentPanel } from "../components/PaymentPanel.tsx";
import { ShortageNotificationsPanel } from "../components/ShortageNotificationsPanel.tsx";
import { OrderStatusBadge } from "../components/OrderStatusBadge.tsx";
import {
  getPrescriptionOrderPaymentInfo,
  getPrescriptionOrderStatus,
  MediloopApiError,
  type ApiOrderStatus,
  type OrderPaymentInfo,
} from "../api/prescriptionOrdersApi.ts";
import { buildOrderTimeline, shouldPollOrderStatus } from "../lib/orderTimeline.ts";
import {
  detailPageSubtitle,
  formatDate,
} from "../lib/orderStatusCopy.ts";

function PrescriptionOrderDetailPageInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const [status, setStatus] = useState<ApiOrderStatus | null>(null);
  const [paymentInfo, setPaymentInfo] = useState<OrderPaymentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orderId) return;
    setError(null);
    try {
      const [statusRow, payInfo] = await Promise.all([
        getPrescriptionOrderStatus(orderId),
        getPrescriptionOrderPaymentInfo(orderId).catch((e) => {
          if (e instanceof MediloopApiError && e.status === 404) return null;
          throw e;
        }),
      ]);
      setStatus(statusRow);
      setPaymentInfo(payInfo);
    } catch (e) {
      if (e instanceof MediloopApiError && (e.status === 404 || e.status === 403)) {
        setError("Order not found or not available.");
        setStatus(null);
        setPaymentInfo(null);
      } else {
        setError(e instanceof Error ? e.message : "Could not load order.");
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!status || !shouldPollOrderStatus(status.status)) return;
    const id = window.setInterval(() => {
      void load();
    }, status.status === "awaiting_payment" ? 5_000 : 15_000);
    return () => window.clearInterval(id);
  }, [status?.status, load]);

  if (!orderId) return null;

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gradient-to-b from-teal-50/30 to-white">
        <div className="mx-auto max-w-2xl px-4 py-10 space-y-6">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link to="/my-prescription-orders">
                <ArrowLeft className="mr-2 h-4 w-4" />
                All orders
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>

          {loading ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                Loading order…
              </CardContent>
            </Card>
          ) : error || !status ? (
            <Card className="border-red-200">
              <CardContent className="py-8 text-center">
                <p className="text-red-700 text-sm">
                  {error ?? "Order not found."}
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="border-gray-100 shadow-sm">
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2 justify-between">
                    <CardTitle className="text-xl text-gray-900">
                      Prescription order
                    </CardTitle>
                    <OrderStatusBadge status={status.status} />
                  </div>
                  <p className="text-sm text-gray-600">
                    {detailPageSubtitle(status)}
                  </p>
                  <p className="text-xs text-gray-500 font-mono">{orderId}</p>
                </CardHeader>
              </Card>

              <PaymentPanel
                orderId={orderId}
                paymentInfo={paymentInfo}
                onSessionUpdated={() => void load()}
              />

              <ShortageNotificationsPanel orderId={orderId} />

              {paymentInfo?.items?.length ? (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Prepared items</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {paymentInfo.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex justify-between gap-2 border-b border-gray-100 pb-2 last:border-0"
                        >
                          <span className="text-gray-800">
                            {item.dispensedMedicationName}
                            {item.isGenericSubstitution ? " (generic)" : ""}
                          </span>
                          <span className="text-gray-500 shrink-0">
                            ×{item.quantity}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null}

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Order timeline</CardTitle>
                  <p className="text-xs text-gray-500">
                    {status.status === "delivered"
                      ? "Delivery complete."
                      : shouldPollOrderStatus(status.status)
                      ? "Updates automatically while in progress."
                      : null}
                  </p>
                </CardHeader>
                <CardContent>
                  <StatusTimeline
                    steps={buildOrderTimeline(status)}
                    caption={
                      status.status === "cancelled"
                        ? status.cancellationReason ?? "This order was cancelled."
                        : status.status === "partially_delivered"
                        ? status.partialOrderReason ??
                          "Some items were not delivered."
                        : null
                    }
                  />
                </CardContent>
              </Card>

              {paymentInfo?.paymentSession ? (
                <Card className="border-gray-100">
                  <CardHeader>
                    <CardTitle className="text-sm font-medium">
                      Payment session
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-gray-600 space-y-1">
                    <p>
                      Status:{" "}
                      <span className="font-medium">
                        {paymentInfo.paymentSession.status}
                      </span>
                    </p>
                    {paymentInfo.paymentSession.expiresAt ? (
                      <p>
                        Expires:{" "}
                        {formatDate(paymentInfo.paymentSession.expiresAt)}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

export function PrescriptionOrderDetailPage() {
  return (
    <PrescriptionOrdersGuard>
      <PrescriptionOrderDetailPageInner />
    </PrescriptionOrdersGuard>
  );
}
