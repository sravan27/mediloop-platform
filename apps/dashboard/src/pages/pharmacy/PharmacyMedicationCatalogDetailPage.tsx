/**
 * Pharmacy medication databank detail — pharmacist-only, not public marketplace.
 */

import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Package } from "lucide-react";
import {
  CatalogDetailLayout,
  CatalogDetailTabs,
} from "@mediloop/catalog-ui";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { AddToPharmacyStockModal } from "@/components/pharmacy/AddToPharmacyStockModal";
import { mapMedicationCatalogItemToPresentation } from "@/lib/pharmacy/medicationCatalogPresentationAdapter";
import {
  getPharmacyMedicationCatalogItem,
  type PharmacyMedicationCatalogItem,
} from "@/services/pharmacyMedicationCatalogApi";

function RegulatorySummary({ item }: { item: PharmacyMedicationCatalogItem }) {
  return (
    <div className="flex flex-wrap gap-2">
      {item.prescriptionRequired ? (
        <Badge variant="secondary">Prescription required</Badge>
      ) : null}
      {item.securedPrescriptionRequired ? (
        <Badge variant="destructive">Secured prescription</Badge>
      ) : null}
      {item.controlledSubstanceFlag ? (
        <Badge className="bg-amber-800 hover:bg-amber-800">Controlled</Badge>
      ) : null}
      {item.isOtc ? <Badge className="bg-emerald-700 hover:bg-emerald-700">OTC</Badge> : null}
      {item.isParapharmacy ? (
        <Badge variant="secondary">Parapharmacy</Badge>
      ) : null}
      {item.isMarketplaceEligible ? (
        <Badge className="bg-teal-700 hover:bg-teal-700">Marketplace eligible</Badge>
      ) : item.marketplaceBlockReason ? (
        <Badge variant="destructive">
          Marketplace blocked ({item.marketplaceBlockReason})
        </Badge>
      ) : null}
      {item.sourceSystem ? <Badge variant="outline">{item.sourceSystem}</Badge> : null}
    </div>
  );
}

function MetadataGrid({ item }: { item: PharmacyMedicationCatalogItem }) {
  const rows: Array<[string, string]> = [
    ["Code", `${item.codeSystem}:${item.code}`],
    ["Display name", item.normalizedDisplayName],
    ...(item.brandName ? [["Brand", item.brandName] as [string, string]] : []),
    ...(item.genericName ? [["Generic", item.genericName] as [string, string]] : []),
    ...(item.activeSubstance ? [["Active substance", item.activeSubstance] as [string, string]] : []),
    ...(item.strength ? [["Strength", item.strength] as [string, string]] : []),
    ...(item.dosageForm ? [["Dosage form", item.dosageForm] as [string, string]] : []),
    ...(item.routeOfAdministration ? [["Route", item.routeOfAdministration] as [string, string]] : []),
    ...(item.atcCode ? [["ATC", item.atcCode] as [string, string]] : []),
    ...(item.country ? [["Country", item.country] as [string, string]] : []),
    ...(item.marketingAuthorizationStatus
      ? [["Authorization", item.marketingAuthorizationStatus] as [string, string]]
      : []),
  ];

  return (
    <div className="space-y-3 text-sm text-gray-600">
      {rows.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[10rem_1fr] gap-3">
          <span className="font-medium text-gray-900">{label}</span>
          <span>{value}</span>
        </div>
      ))}
    </div>
  );
}

export function PharmacyMedicationCatalogDetailBrowsePage() {
  const { medicationCatalogId } = useParams<{ medicationCatalogId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { enabled: apiEnabled } = usePharmacyOperationalApi();
  const [stockModalOpen, setStockModalOpen] = React.useState(false);

  const cachedItem = (location.state as { item?: PharmacyMedicationCatalogItem } | null)?.item;

  const { data, isLoading, error } = useQuery({
    queryKey: ["pharmacy-medication-catalog-item", medicationCatalogId],
    queryFn: () => getPharmacyMedicationCatalogItem(medicationCatalogId!),
    enabled: Boolean(medicationCatalogId && apiEnabled),
    initialData: cachedItem?.medicationCatalogId === medicationCatalogId ? cachedItem : undefined,
  });

  if (isLoading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => navigate("/pharmacy/medication-catalog")}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to databank
        </Button>
        <ErrorPanel
          message={
            error instanceof Error
              ? error.message
              : "Medication catalog item not found"
          }
        />
      </div>
    );
  }

  const presentation = mapMedicationCatalogItemToPresentation(data);

  const detailTabs = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <Card className="p-6">
          <h3 className="mb-4 text-xl text-gray-900">Overview</h3>
          <MetadataGrid item={data} />
        </Card>
      ),
    },
    {
      id: "regulatory",
      label: "Composition / regulatory",
      content: (
        <Card className="p-6 space-y-4">
          <h3 className="text-xl text-gray-900">Composition & regulatory</h3>
          <RegulatorySummary item={data} />
          <MetadataGrid item={data} />
        </Card>
      ),
    },
    {
      id: "files",
      label: "Technical files",
      content: (
        <Card className="p-6">
          <h3 className="mb-2 text-xl text-gray-900">Technical files</h3>
          <p className="text-sm text-muted-foreground">
            SmPC, PIL, and manufacturer technical documents will be linked here in a
            later phase. This placeholder keeps the shared detail tab shell ready without
            exposing documents publicly.
          </p>
        </Card>
      ),
    },
  ];

  return (
    <>
      <CatalogDetailLayout
        breadcrumb={
          <button
            type="button"
            onClick={() => navigate("/pharmacy/medication-catalog")}
            className="flex items-center gap-2 text-teal-600 transition-colors hover:text-teal-700"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Medication databank</span>
          </button>
        }
        gallery={
          <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
            <div className="flex aspect-square items-center justify-center bg-gradient-to-br from-teal-100 to-cyan-100">
              <Package className="h-24 w-24 text-teal-600/70" />
            </div>
          </div>
        }
        summary={
          <div className="space-y-6">
            <div>
              <Badge variant="secondary" className="mb-2 bg-teal-100 text-teal-700">
                {presentation.category}
              </Badge>
              <h1 className="text-3xl text-gray-900 lg:text-4xl">{presentation.title}</h1>
              {presentation.subtitle ? (
                <p className="mt-2 text-gray-600">{presentation.subtitle}</p>
              ) : null}
              {presentation.brand ? (
                <p className="mt-1 text-sm text-muted-foreground">Brand: {presentation.brand}</p>
              ) : null}
            </div>

            <RegulatorySummary item={data} />

            <Card className="border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
              National reference catalog row for pharmacy operations. This item is not
              listed on the public patient marketplace.
            </Card>

            {apiEnabled ? (
              <Button
                size="lg"
                className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 py-6 text-white hover:from-teal-700 hover:to-cyan-700"
                onClick={() => setStockModalOpen(true)}
              >
                Add to Stock
              </Button>
            ) : null}
          </div>
        }
        below={<CatalogDetailTabs tabs={detailTabs} defaultTabId="overview" listClassName="max-w-xl grid-cols-3" />}
      />

      <AddToPharmacyStockModal
        item={data}
        open={stockModalOpen}
        onOpenChange={setStockModalOpen}
      />
    </>
  );
}

const PharmacyMedicationCatalogDetailPage = () => (
  <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner"]}>
    <PharmacistLayout>
      <PharmacyMedicationCatalogDetailBrowsePage />
    </PharmacistLayout>
  </ProtectedRoute>
);

export default PharmacyMedicationCatalogDetailPage;
