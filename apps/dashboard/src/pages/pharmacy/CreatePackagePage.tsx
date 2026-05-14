/**
 * Frontend PR 7 — create-a-package-from-a-paid-order page.
 *
 *   /pharmacy/orders/:orderId/package
 *
 * The page:
 *   1. fetches `/api/orders/:orderId/status` so the pharmacist sees
 *      whether the order is paid yet. Until the Stripe webhook flips
 *      the order to `paid` the create CTA stays disabled.
 *   2. exposes a small form for the operator to pick a temperature
 *      requirement + (optional) recipient name. Both fields fall
 *      back to safe defaults on submit.
 *   3. on success, navigates to `/pharmacy/packages/:packageId` so
 *      sealing happens on the existing package page.
 *
 * The page never displays medication / amount / patient address.
 * The order-status endpoint already enforces that — we only render
 * the status / packaging-relevant fields.
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { getOrderStatus } from "@/services/ordersApi";
import type { TemperatureRequirement } from "@/services/ordersApi";
import {
  createPharmacyPackage,
  type CreatePackageBody,
} from "@/services/packagingApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";

const TEMPERATURE_OPTIONS: { value: TemperatureRequirement; label: string }[] = [
  { value: "ambient", label: "Ambient" },
  { value: "cool", label: "Cool" },
  { value: "cold", label: "Cold (fridge)" },
  { value: "frozen", label: "Frozen" },
];

function CreatePackagePageInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();

  const orderQuery = useQuery({
    queryKey: ["orders", "status", orderId],
    queryFn: () => getOrderStatus(orderId!),
    enabled: Boolean(orderId),
    retry: false,
  });

  const [temperature, setTemperature] = React.useState<TemperatureRequirement>(
    "ambient",
  );
  const [recipientName, setRecipientName] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [pageError, setPageError] = React.useState<string | null>(null);

  if (!orderId) return null;

  const orderStatus = orderQuery.data?.status ?? null;
  const canCreate = orderStatus === "paid";

  async function handleCreate() {
    if (!canCreate) return;
    setSubmitting(true);
    setPageError(null);
    try {
      const body: CreatePackageBody = {
        temperatureRequirement: temperature,
        recipientName: recipientName.trim() || null,
      };
      const pkg = await createPharmacyPackage(orderId!, body);
      toast.success("Package created");
      navigate(`/pharmacy/packages/${pkg.id}`);
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        setPageError(
          pageErrorMessage(err) ?? "Could not create the package.",
        );
      } else {
        setPageError("Could not create the package.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Create package</CardTitle>
            <p className="text-sm text-muted-foreground">
              Once the order is paid you can package its items and
              hand them over to the delivery provider.
            </p>
          </CardHeader>
          <CardContent>
            {orderQuery.isLoading
              ? <LoadingPanel label="Loading order status…" />
              : orderQuery.isError
              ? (
                <ErrorPanel
                  error={orderQuery.error}
                  onRetry={() => orderQuery.refetch()}
                />
              )
              : (
                <div className="space-y-4">
                  <div className="rounded-md border bg-background p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        Order status
                      </span>
                      <span
                        className="font-medium"
                        data-testid="order-status-readback"
                      >
                        {orderStatus ?? "—"}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="temperature-requirement">
                        Temperature requirement
                      </Label>
                      <Select
                        value={temperature}
                        onValueChange={(v) =>
                          setTemperature(v as TemperatureRequirement)}
                      >
                        <SelectTrigger
                          id="temperature-requirement"
                          data-testid="temperature-requirement"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TEMPERATURE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="recipient-name">
                        Recipient name (at the door)
                      </Label>
                      <Input
                        id="recipient-name"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="optional — printed on the parcel"
                        data-testid="recipient-name"
                      />
                      <p className="text-xs text-muted-foreground">
                        This is the human at the door, not the patient on
                        the prescription. Leave blank if unknown.
                      </p>
                    </div>
                  </div>

                  {!canCreate
                    ? (
                      <p
                        className="text-sm text-muted-foreground"
                        data-testid="not-paid-hint"
                      >
                        The order isn't paid yet. Once Stripe confirms
                        payment, this page will allow you to create the
                        package.
                      </p>
                    )
                    : null}

                  {pageError
                    ? (
                      <div
                        role="alert"
                        className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                        data-testid="create-package-error"
                      >
                        {pageError}
                      </div>
                    )
                    : null}

                  <div className="flex justify-end">
                    <Button
                      onClick={() => void handleCreate()}
                      disabled={!canCreate || submitting}
                      data-testid="create-package-submit"
                    >
                      {submitting ? "Creating…" : "Create package"}
                    </Button>
                  </div>
                </div>
              )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const CreatePackagePage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <CreatePackagePageInner />
  </ProtectedRoute>
);

export default CreatePackagePage;
