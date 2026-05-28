import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SupplierProductForm } from "@/components/supplier/SupplierProductForm";
import {
  SupplierProductAvailabilityBadge,
  SupplierProductStatusBadge,
} from "@/components/supplier/SupplierProductStatusBadge";
import { regulationTypeLabel, isRxRegulationType } from "@/lib/supplier/supplierProductCopy";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  getSupplierProduct,
  updateSupplierProduct,
} from "@/services/supplierProductsApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { SupplierCatalogPublishPanel } from "@/components/supplier/SupplierCatalogPublishPanel";

export default function SupplierProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const { userRole } = useAuth();
  const canManage = userRole === "supplier_admin";
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ["supplier-product-detail", productId],
    queryFn: () => getSupplierProduct(productId!),
    enabled: Boolean(productId),
  });

  const updateMutation = useMutation({
    mutationFn: (body: Parameters<typeof updateSupplierProduct>[1]) =>
      updateSupplierProduct(productId!, body),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier-products"] });
      await queryClient.invalidateQueries({
        queryKey: ["supplier-product-detail", productId],
      });
    },
  });

  const product = detailQuery.data;

  return (
    <div className="space-y-4" data-testid="supplier-product-detail-page">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit" asChild>
        <Link to="/supplier/products">
          <ArrowLeft className="mr-1 h-4 w-4" aria-hidden />
          Back to catalogue
        </Link>
      </Button>

      {detailQuery.isLoading && <LoadingPanel label="Loading product…" />}
      {detailQuery.isError && (
        <ErrorPanel
          message={
            detailQuery.error instanceof PrescriptionsApiError
              ? detailQuery.error.message
              : "Product not found."
          }
          onRetry={() => detailQuery.refetch()}
        />
      )}

      {product && (
        <>
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                {product.displayName}
                <SupplierProductStatusBadge status={product.status} />
                <SupplierProductAvailabilityBadge
                  availability={product.availabilityStatus}
                />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                <span className="text-muted-foreground">SKU:</span>{" "}
                {product.supplierSku}
              </p>
              <p>
                <span className="text-muted-foreground">Regulation:</span>{" "}
                {regulationTypeLabel(product.regulatoryType)}
                {isRxRegulationType(product.regulatoryType) && (
                  <span className="ml-2 text-indigo-700">(B2B reference only)</span>
                )}
              </p>
              <p>
                <span className="text-muted-foreground">Visibility:</span>{" "}
                {product.visibility} — not public marketplace
              </p>
            </CardContent>
          </Card>

          {productId ? (
            <SupplierCatalogPublishPanel
              catalogItemId={productId}
              canManage={canManage}
            />
          ) : null}

          <SupplierProductForm
            initial={product}
            readOnly={!canManage}
            saving={updateMutation.isPending}
            onSubmit={(body) => updateMutation.mutate(body)}
          />
        </>
      )}
    </div>
  );
}
