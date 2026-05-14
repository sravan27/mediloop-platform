/**
 * Frontend PR 2 — pharmacy-side package + delivery timeline.
 *
 *   GET /api/pharmacy/packages/:packageId
 *
 * Privacy contract (HARD)
 * ----------------------------------------------------------------------
 * This view exists to track a *parcel*, not a prescription. It must
 * NEVER render:
 *   - medication names, codes, dosages
 *   - prescription IDs, item lists, diagnoses, clinical context
 *   - patient name / address / phone / e-mail
 *   - free-form `metadata` JSON blobs from either side
 *
 * The whitelisted fields rendered here are:
 *   Package          : id, packageReference, status, temperature
 *                      requirement, tamper-evident seal code,
 *                      packed-by user id (operational), sealedAt
 *   Delivery         : status, recipientType, recipientName
 *                      (the recipient on the doorstep, NOT the
 *                      patient name), failure reason enum,
 *                      pickedUpAt, deliveredAt, failedAt,
 *                      tokenExpiresAt, deliveryProviderId
 *
 * The unit test `PackageTimelinePage.no-leakage.test.tsx` asserts
 * this whitelist holds by feeding the page a payload whose
 * `package.metadata` and `delivery.metadata` are populated with
 * tagged secrets and then scanning the rendered DOM for them.
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { StatusTimeline } from "@/components/prescriptions/StatusTimeline";
import { PackageActionsPanel } from "@/components/packaging/PackageActionsPanel";
import {
  getPharmacyPackage,
  type ApiPharmacyPackageView,
} from "@/services/ordersApi";
import { buildPackageTimeline } from "@/lib/orders/packageTimeline";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function PackageTimelinePageInner() {
  const { packageId } = useParams<{ packageId: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy", "package", packageId],
    queryFn: () => getPharmacyPackage(packageId!),
    enabled: Boolean(packageId),
    staleTime: 15_000,
  });

  if (!packageId) return null;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>
        {isLoading ? (
          <LoadingPanel label="Loading package…" />
        ) : isError ? (
          <ErrorPanel error={error} onRetry={() => refetch()} />
        ) : data ? (
          <>
            <PackageActionsPanel
              packageId={packageId}
              data={data}
              onMutated={() => void refetch()}
            />
            <PackageBody data={data} />
          </>
        ) : null}
      </div>
    </div>
  );
}

/** Renders the whitelisted subset of the package + delivery payload. */
export function PackageBody({ data }: { data: ApiPharmacyPackageView }) {
  const { package: pkg, delivery } = data;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Package</CardTitle>
          <p className="text-sm text-muted-foreground font-mono">
            {pkg.packageReference}
          </p>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Status
              </dt>
              <dd className="text-sm font-medium capitalize">
                {pkg.status.replace(/_/g, " ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Temperature
              </dt>
              <dd className="text-sm capitalize">
                {pkg.temperatureRequirement}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Sealed
              </dt>
              <dd className="text-sm">{formatDate(pkg.sealedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Tamper-evident seal
              </dt>
              <dd className="font-mono text-xs">
                {pkg.tamperEvidentSealCode ?? "—"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Delivery</CardTitle>
        </CardHeader>
        <CardContent>
          {delivery ? (
            <>
              <dl className="mb-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    Recipient type
                  </dt>
                  <dd className="text-sm capitalize">
                    {delivery.recipientType.replace(/_/g, " ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    Recipient name (at door)
                  </dt>
                  <dd className="text-sm">{delivery.recipientName ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    Carrier
                  </dt>
                  <dd className="font-mono text-xs">
                    {delivery.deliveryProviderId ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    QR token expires
                  </dt>
                  <dd className="text-sm">
                    {formatDate(delivery.tokenExpiresAt)}
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mb-4 text-sm text-muted-foreground">
              The package hasn't been sealed yet, so no delivery has been
              created.
            </p>
          )}
          <StatusTimeline steps={buildPackageTimeline(data)} />
        </CardContent>
      </Card>
    </>
  );
}

const PackageTimelinePage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <PackageTimelinePageInner />
  </ProtectedRoute>
);

export default PackageTimelinePage;
