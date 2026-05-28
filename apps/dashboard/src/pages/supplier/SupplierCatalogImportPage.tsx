/**
 * Supplier B2B catalogue JSON import — batch upsert by supplier SKU.
 */

import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  importSupplierCatalog,
  type CatalogImportRowInput,
  type CatalogImportStats,
} from "@/services/supplierCatalogImportApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const SAMPLE: CatalogImportRowInput[] = [
  {
    supplierSku: "SKU-001",
    title: "Example parapharmacy item",
    category: "Personal care",
    productType: "parapharmacy",
    unitPriceCents: 1299,
    currency: "EUR",
    minimumOrderQuantity: 1,
    packSize: 1,
    status: "active",
  },
];

export default function SupplierCatalogImportPage() {
  const { userRole } = useAuth();
  const canImport = userRole === "supplier_admin";
  const [jsonText, setJsonText] = useState(
    JSON.stringify({ items: SAMPLE }, null, 2),
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [stats, setStats] = useState<CatalogImportStats | null>(null);

  const mutation = useMutation({
    mutationFn: (items: CatalogImportRowInput[]) => importSupplierCatalog(items),
    onSuccess: (result) => {
      setStats(result);
      setParseError(null);
    },
  });

  const handleApply = () => {
    setStats(null);
    setParseError(null);
    try {
      const parsed = JSON.parse(jsonText) as { items?: CatalogImportRowInput[] };
      const items = parsed.items ?? (Array.isArray(parsed) ? parsed : null);
      if (!items || !Array.isArray(items) || items.length === 0) {
        setParseError(
          'JSON must be { "items": [ ... ] } with at least one product row.',
        );
        return;
      }
      mutation.mutate(items);
    } catch {
      setParseError("Invalid JSON — check syntax and try again.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Import catalogue
          </h1>
          <p className="text-sm text-muted-foreground">
            Batch upsert B2B SKUs for pharmacy buyers. JSON only in this release;
            CSV/ERP integrations are planned follow-ups. Does not publish to the
            public patient marketplace.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/supplier/products">Back to catalogue</Link>
        </Button>
      </div>

      {!canImport && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Only supplier administrators can import catalogue data.
        </p>
      )}

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">JSON batch</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          <Textarea
            className="min-h-[280px] font-mono text-xs"
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            disabled={!canImport || mutation.isPending}
            data-testid="supplier-import-json"
          />
          {parseError && (
            <p className="text-sm text-destructive" data-testid="import-parse-error">
              {parseError}
            </p>
          )}
          {mutation.isError && (
            <p className="text-sm text-destructive">
              {mutation.error instanceof PrescriptionsApiError
                ? mutation.error.message
                : "Import failed."}
            </p>
          )}
          <Button
            onClick={handleApply}
            disabled={!canImport || mutation.isPending}
            data-testid="supplier-import-apply"
          >
            {mutation.isPending ? "Importing…" : "Apply import"}
          </Button>
        </CardContent>
      </Card>

      {stats && (
        <Card data-testid="supplier-import-stats">
          <CardHeader className="py-3">
            <CardTitle className="text-sm font-medium">Import results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 pt-0 text-sm">
            <p>Inserted: {stats.inserted}</p>
            <p>Updated: {stats.updated}</p>
            <p>Skipped (unchanged): {stats.skipped}</p>
            <p>Rejected: {stats.rejected}</p>
            {stats.errors.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-destructive">
                {stats.errors.map((err) => (
                  <li key={`${err.index}-${err.code}`}>
                    Row {err.index}
                    {err.supplierSku ? ` (${err.supplierSku})` : ""}: {err.message}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
