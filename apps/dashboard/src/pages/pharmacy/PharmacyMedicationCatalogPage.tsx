/**
 * Pharmacy medication databank — national catalog lookup (BDPM / EMA, etc.).
 * Regulated medicines visible here only; never on public patient e-commerce.
 */

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { Button } from "@/components/ui/button";
import { AddToPharmacyStockModal } from "@/components/pharmacy/AddToPharmacyStockModal";
import {
  searchPharmacyMedicationCatalog,
  type PharmacyMedicationCatalogItem,
} from "@/services/pharmacyMedicationCatalogApi";

function RegulatoryBadges({ row }: { row: PharmacyMedicationCatalogItem }) {
  return (
    <div className="flex flex-wrap gap-1">
      {row.prescriptionRequired && (
        <Badge variant="secondary">Prescription required</Badge>
      )}
      {row.securedPrescriptionRequired && (
        <Badge variant="destructive">Secured prescription</Badge>
      )}
      {row.controlledSubstanceFlag && (
        <Badge className="bg-amber-800 hover:bg-amber-800">Controlled</Badge>
      )}
    </div>
  );
}

const PharmacyMedicationCatalogPage = () => {
  const { enabled: apiEnabled, bootstrapping, needsPharmacyWorkspace } =
    usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [rxOnly, setRxOnly] = React.useState(false);
  const [stockModalItem, setStockModalItem] =
    React.useState<PharmacyMedicationCatalogItem | null>(null);
  const [stockModalOpen, setStockModalOpen] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "pharmacy-medication-catalog",
      workspaceScope?.tenantId,
      debounced,
      rxOnly,
    ],
    queryFn: () =>
      searchPharmacyMedicationCatalog({
        search: debounced || undefined,
        prescriptionRequired: rxOnly ? true : undefined,
        limit: 100,
      }),
    enabled: apiEnabled && debounced.length >= 2,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Medication databank
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Search imported national catalog rows for stock matching, preparation,
          and substitution. Prescription and secured medicines are shown here
          only — not on the public marketplace.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search catalog</CardTitle>
          <CardDescription>
            Type at least 2 characters (name, code, active substance).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="med-search">Search</Label>
              <Input
                id="med-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Doliprane, N02BE01, paracetamol"
              />
            </div>
            <div className="flex items-end gap-2 pb-2">
              <Checkbox
                id="rx-only"
                checked={rxOnly}
                onCheckedChange={(v) => setRxOnly(v === true)}
              />
              <Label htmlFor="rx-only" className="font-normal cursor-pointer">
                Prescription-required only
              </Label>
            </div>
          </div>

          {!apiEnabled && (
            <p className="text-sm text-muted-foreground">
              Select an active pharmacy workspace to search the catalog.
            </p>
          )}

          {debounced.length < 2 && apiEnabled && (
            <p className="text-sm text-muted-foreground">
              Enter a search term to query the databank.
            </p>
          )}

          {isLoading && debounced.length >= 2 && <LoadingPanel />}
          {error && (
            <ErrorPanel
              message={error instanceof Error ? error.message : "Search failed"}
            />
          )}

          {data && debounced.length >= 2 && (
            <>
              <p className="text-sm text-muted-foreground">
                {data.total} result{data.total === 1 ? "" : "s"}
              </p>
              {data.items.length === 0 ? (
                <EmptyState title="No matches" description="Try another term." />
              ) : (
                <Table className="[&_td]:align-top">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[12rem]">Name</TableHead>
                      <TableHead className="font-mono text-xs">Code</TableHead>
                      <TableHead className="min-w-[10rem]">
                        Substance / strength
                      </TableHead>
                      <TableHead>Regulatory</TableHead>
                      <TableHead className="w-[11rem] text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((row) => (
                      <TableRow
                        key={`${row.medicationCatalogId}:${row.codeSystem}:${row.code}`}
                      >
                        <TableCell className="font-medium text-left">
                          {row.normalizedDisplayName}
                          {row.sourceSystem && (
                            <span className="block text-xs text-muted-foreground">
                              {row.sourceSystem}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-left">
                          {row.codeSystem}:{row.code}
                        </TableCell>
                        <TableCell className="text-sm text-left">
                          {row.activeSubstance ?? "—"}
                          {row.strength ? ` · ${row.strength}` : ""}
                        </TableCell>
                        <TableCell className="text-left">
                          <RegulatoryBadges row={row} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!apiEnabled}
                            onClick={() => {
                              setStockModalItem(row);
                              setStockModalOpen(true);
                            }}
                          >
                            Add to pharmacy stock
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </CardContent>
      </Card>
      <AddToPharmacyStockModal
        item={stockModalItem}
        open={stockModalOpen}
        onOpenChange={setStockModalOpen}
      />
    </div>
  );
};

const Wrapped = () => (
  <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner"]}>
    <PharmacistLayout>
      <PharmacyMedicationCatalogPage />
    </PharmacistLayout>
  </ProtectedRoute>
);

export default Wrapped;
