import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Package, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { PrescriptionOrdersGuard } from "../components/PrescriptionOrdersGuard.tsx";
import { OrderStatusBadge } from "../components/OrderStatusBadge.tsx";
import {
  listPatientPrescriptionOrders,
  MediloopApiError,
  type PatientOrderListItem,
} from "../api/prescriptionOrdersApi.ts";
import {
  formatDate,
  formatMoney,
  isRefillOrder,
  orderListCaption,
} from "../lib/orderStatusCopy.ts";

function MyPrescriptionOrdersPageInner() {
  const [orders, setOrders] = useState<PatientOrderListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await listPatientPrescriptionOrders();
      setOrders(rows);
    } catch (e) {
      if (e instanceof MediloopApiError && e.status === 404) {
        setOrders([]);
      } else {
        setError(e instanceof Error ? e.message : "Could not load orders.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <Header />
      <main className="min-h-screen bg-gradient-to-b from-teal-50/30 to-white">
        <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">
                Prescription orders
              </h1>
              <p className="text-gray-600 mt-1 text-sm max-w-xl">
                Track pharmacy preparation, payment, and delivery for
                prescriptions prepared by your pharmacy — not marketplace
                purchases.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4 mr-1" />
              Refresh
            </Button>
          </div>

          {loading ? (
            <Card>
              <CardContent className="py-12 text-center text-gray-500">
                Loading your prescription orders…
              </CardContent>
            </Card>
          ) : error ? (
            <Card className="border-red-200">
              <CardContent className="py-8 text-center space-y-3">
                <p className="text-red-700 text-sm">{error}</p>
                <Button variant="outline" onClick={() => void load()}>
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : orders.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-2">
                <Package className="h-10 w-10 text-teal-600 mx-auto opacity-60" />
                <p className="font-medium text-gray-900">No prescription orders yet</p>
                <p className="text-sm text-gray-600">
                  When your pharmacy prepares a prescription for payment, it
                  will appear here.
                </p>
              </CardContent>
            </Card>
          ) : (
            <ul className="space-y-4" data-testid="prescription-order-list">
              {orders.map((order) => (
                <li key={order.id}>
                  <Card className="hover:shadow-md transition-shadow border-gray-100">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center gap-2 justify-between">
                        <CardTitle className="text-base font-medium text-gray-900">
                          {order.pharmacyDisplayName ?? "Pharmacy"}
                        </CardTitle>
                        <div className="flex flex-wrap gap-2">
                          <OrderStatusBadge status={order.status} />
                          {isRefillOrder(order) ? (
                            <Badge variant="outline">Refill</Badge>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-xs text-gray-500">
                        {orderListCaption(order)} · {formatDate(order.createdAt)}
                      </p>
                    </CardHeader>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0">
                      <p className="text-sm text-gray-700">
                        Amount due:{" "}
                        <span className="font-medium">
                          {formatMoney(
                            order.patientDueAmount,
                            order.currencyCode,
                          )}
                        </span>
                      </p>
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="text-teal-700"
                      >
                        <Link to={`/prescription-orders/${order.id}`}>
                          View status
                          <ArrowRight className="ml-1 h-4 w-4" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

export function MyPrescriptionOrdersPage() {
  return (
    <PrescriptionOrdersGuard>
      <MyPrescriptionOrdersPageInner />
    </PrescriptionOrdersGuard>
  );
}
