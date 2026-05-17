import { Link, useNavigate } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import { SupplierProductForm } from "@/components/supplier/SupplierProductForm";
import { createSupplierProduct } from "@/services/supplierProductsApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

export default function SupplierProductNewPage() {
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const canManage = userRole === "supplier_admin";

  const mutation = useMutation({
    mutationFn: createSupplierProduct,
    onSuccess: (product) => {
      navigate(`/supplier/products/${product.productId}`);
    },
  });

  if (!canManage) {
    return (
      <p data-testid="supplier-catalog-manage-denied">
        Only supplier administrators can create catalogue products.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit" asChild>
        <Link to="/supplier/products">
          <ArrowLeft className="mr-1 h-4 w-4" aria-hidden />
          Back to catalogue
        </Link>
      </Button>
      <h1 className="text-2xl font-semibold">New catalogue product</h1>
      {mutation.isError && (
        <p className="text-sm text-destructive" role="alert">
          {mutation.error instanceof PrescriptionsApiError
            ? mutation.error.message
            : "Could not create product."}
        </p>
      )}
      <SupplierProductForm
        saving={mutation.isPending}
        onSubmit={(body) => mutation.mutate(body)}
        onCancel={() => navigate("/supplier/products")}
      />
    </div>
  );
}
