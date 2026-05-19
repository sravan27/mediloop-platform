import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  fetchMedicationImportBatch,
  fetchMedicationImportSourceRecords,
  type MedicationImportBatchDetail,
  type MedicationSourceRecordListItem,
} from "@/services/medicationImportApi";
import { Loader2 } from "lucide-react";

const MedicationImportDetailPage = () => {
  const { batchId } = useParams<{ batchId: string }>();
  const { profile } = useAuth();
  const [batch, setBatch] = useState<MedicationImportBatchDetail | null>(null);
  const [records, setRecords] = useState<MedicationSourceRecordListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError(null);
    try {
      const [batchRes, recordsRes] = await Promise.all([
        fetchMedicationImportBatch(batchId),
        fetchMedicationImportSourceRecords(batchId),
      ]);
      setBatch(batchRes);
      setRecords(recordsRes.records);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
      setBatch(null);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    if (profile?.role === "superadmin" && batchId) {
      void load();
    }
  }, [profile?.role, batchId, load]);

  if (!profile || profile.role !== "superadmin") {
    return (
      <div className="container py-10">
        <Card>
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>Superadmin access required.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container py-8 space-y-6">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/superadmin/medication-imports" className="hover:text-primary">
          Medication imports
        </Link>
        <span>/</span>
        <span className="font-mono text-xs">{batchId}</span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {batch && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>
                {batch.sourceSystem} — {batch.sourceVersion}
              </CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2">
                <span>
                  {batch.runMode} · {batch.status} · started{" "}
                  {new Date(batch.startedAt).toLocaleString()}
                  {batch.completedAt
                    ? ` · finished ${new Date(batch.completedAt).toLocaleString()}`
                    : ""}
                </span>
                {batch.rollbackDeactivated && (
                  <Badge variant="destructive">Deactivated by rollback</Badge>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3 text-sm">
              <div>
                <p className="text-muted-foreground">Stats</p>
                <p>
                  parsed {batch.stats.parsed} · inserted {batch.stats.inserted} ·
                  updated {batch.stats.updated} · skipped {batch.stats.skipped}
                </p>
                <p>
                  conflicts {batch.stats.conflicts} · errors {batch.stats.errors}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Files processed</p>
                {batch.filesProcessed.length === 0 ? (
                  <p>—</p>
                ) : (
                  <ul className="list-disc pl-4">
                    {batch.filesProcessed.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <p className="text-muted-foreground">Warnings</p>
                {batch.warnings.length === 0 ? (
                  <p>None</p>
                ) : (
                  <ul className="list-disc pl-4 text-amber-800 dark:text-amber-200">
                    {batch.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
              {batch.rollback && (
                <div className="md:col-span-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="font-medium text-destructive">Rollback deactivation</p>
                  <p className="text-muted-foreground mt-1">
                    {batch.rollback.affectedCatalogCount} catalog row(s) ·{" "}
                    {new Date(batch.rollback.deactivatedAt).toLocaleString()}
                  </p>
                  <p className="mt-1">{batch.rollback.reason}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {batch.conflicts.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Conflicts</CardTitle>
                <CardDescription>
                  Catalog hash mismatch — rows not auto-overwritten.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Source ID</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Error</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {batch.conflicts.map((c) => (
                      <TableRow key={c.sourceIdentifier}>
                        <TableCell className="font-mono text-xs">
                          {c.sourceIdentifier}
                        </TableCell>
                        <TableCell>
                          {c.summary.code} ({c.summary.codeSystem})
                        </TableCell>
                        <TableCell>{c.summary.name}</TableCell>
                        <TableCell className="text-destructive text-xs">
                          {c.errorMessage ?? "conflict"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Source records</CardTitle>
              <CardDescription>
                Summary only — full normalized payloads are not exposed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Source ID</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Badge variant={r.applyStatus === "conflict" ? "destructive" : "secondary"}>
                          {r.applyStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {r.sourceIdentifier}
                      </TableCell>
                      <TableCell>
                        {r.summary.code} ({r.summary.codeSystem})
                      </TableCell>
                      <TableCell>{r.summary.name}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default MedicationImportDetailPage;
