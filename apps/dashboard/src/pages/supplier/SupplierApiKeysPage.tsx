import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createSupplierApiKey,
  listSupplierApiKeys,
  revokeSupplierApiKey,
  type SupplierApiKeyScope,
} from "@/services/supplierApiKeysApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const SCOPES: SupplierApiKeyScope[] = [
  "supplier.catalog.read",
  "supplier.catalog.write",
  "supplier.catalog.import",
];

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export default function SupplierApiKeysPage() {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const canManage = userRole === "supplier_admin";

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<SupplierApiKeyScope[]>([
    "supplier.catalog.import",
  ]);
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["supplier-api-keys"],
    queryFn: () => listSupplierApiKeys(),
  });

  const createMutation = useMutation({
    mutationFn: createSupplierApiKey,
    onSuccess: async (res) => {
      setCreatedRawKey(res.apiKey);
      setCopied(false);
      await queryClient.invalidateQueries({ queryKey: ["supplier-api-keys"] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: revokeSupplierApiKey,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["supplier-api-keys"] });
    },
  });

  const createError = useMemo(() => {
    if (!createMutation.error) return null;
    return createMutation.error instanceof PrescriptionsApiError
      ? createMutation.error.message
      : "Could not create API key.";
  }, [createMutation.error]);

  const handleScopeToggle = (scope: SupplierApiKeyScope, checked: boolean) => {
    if (checked) {
      setScopes((prev) => [...new Set([...prev, scope])]);
    } else {
      setScopes((prev) => prev.filter((s) => s !== scope));
    }
  };

  const handleCreate = () => {
    if (!canManage) return;
    createMutation.mutate({ name: name.trim(), scopes });
  };

  const handleCopy = async () => {
    if (!createdRawKey) return;
    await navigator.clipboard.writeText(createdRawKey);
    setCopied(true);
  };

  return (
    <div className="space-y-6" data-testid="supplier-api-keys-page">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">API keys</h1>
          <p className="text-sm text-muted-foreground">
            API keys allow your systems to import and synchronize your B2B supplier
            catalog with Mediloop. Treat them like passwords. You will only see the
            full key once.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => {
            setCreateOpen(true);
            setCreatedRawKey(null);
            setName("");
            setScopes(["supplier.catalog.import"]);
          }}
          data-testid="open-create-key-modal"
          >
            Create new API key
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-medium">Keys</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 pt-0">
          {isLoading ? <p className="text-sm text-muted-foreground">Loading keys…</p> : null}
          {isError ? (
            <p className="text-sm text-destructive">
              {error instanceof PrescriptionsApiError
                ? error.message
                : "Could not load API keys."}
            </p>
          ) : null}
          {!isLoading && !isError && data?.items?.length === 0 ? (
            <p className="text-sm text-muted-foreground">No API keys yet.</p>
          ) : null}
          {!isLoading && !isError && data?.items?.length
            ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm" data-testid="api-keys-table">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="p-2">Name</th>
                      <th className="p-2">Key</th>
                      <th className="p-2">Scopes</th>
                      <th className="p-2">Status</th>
                      <th className="p-2">Created</th>
                      <th className="p-2">Last used</th>
                      <th className="p-2">Revoked</th>
                      <th className="p-2">Created by</th>
                      {canManage ? <th className="p-2">Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((row) => (
                      <tr key={row.id} className="border-b">
                        <td className="p-2">{row.name}</td>
                        <td className="p-2 font-mono">{row.maskedKey}</td>
                        <td className="p-2">{row.scopes.join(", ")}</td>
                        <td className="p-2">{row.status}</td>
                        <td className="p-2">{formatDate(row.createdAt)}</td>
                        <td className="p-2">{formatDate(row.lastUsedAt)}</td>
                        <td className="p-2">{formatDate(row.revokedAt)}</td>
                        <td className="p-2">{row.createdByUserId ?? "—"}</td>
                        {canManage ? (
                          <td className="p-2">
                            {row.status === "active"
                              ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => revokeMutation.mutate(row.id)}
                                  disabled={revokeMutation.isPending}
                                  data-testid={`revoke-key-${row.id}`}
                                >
                                  Revoke
                                </Button>
                              )
                              : <span className="text-muted-foreground">—</span>}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
            : null}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>
              Choose a label and scopes. You will only see the full key once.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="api-key-name">Name</label>
              <Input
                id="api-key-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. ERP import bot"
                data-testid="api-key-name-input"
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Scopes</p>
              {SCOPES.map((scope) => (
                <label key={scope} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={scopes.includes(scope)}
                    onCheckedChange={(v) => handleScopeToggle(scope, v === true)}
                    data-testid={`scope-${scope}`}
                  />
                  <span>{scope}</span>
                </label>
              ))}
            </div>
            {createError ? <p className="text-sm text-destructive">{createError}</p> : null}
            {createdRawKey ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
                <p className="mb-2 text-sm font-medium text-amber-900">
                  Copy this key now. It will not be shown again.
                </p>
                <p className="break-all font-mono text-xs text-amber-900" data-testid="new-raw-key">
                  {createdRawKey}
                </p>
                <Button
                  className="mt-2"
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  data-testid="copy-raw-key"
                >
                  {copied ? "Copied" : "Copy key"}
                </Button>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              data-testid="close-create-key-modal"
            >
              Close
            </Button>
            {canManage ? (
              <Button
                onClick={handleCreate}
                disabled={createMutation.isPending || !name.trim() || scopes.length === 0}
                data-testid="create-api-key-submit"
              >
                {createMutation.isPending ? "Creating…" : "Create key"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

