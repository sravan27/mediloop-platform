import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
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
  fetchMedicationImportBatches,
  type MedicationImportBatchListItem,
} from "@/services/medicationImportApi";
import { Loader2 } from "lucide-react";
import { MedicationImportUploadPanel } from "@/components/superadmin/MedicationImportUploadPanel";

function statusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === "completed") {
    return <Badge className="bg-emerald-700 hover:bg-emerald-700">completed</Badge>;
  }
  if (s === "failed") {
    return <Badge variant="destructive">failed</Badge>;
  }
  if (s === "running") {
    return <Badge className="bg-amber-600 hover:bg-amber-600">running</Badge>;
  }
  return <Badge variant="secondary">{status}</Badge>;
}

const MedicationImportsPage = () => {
  const { profile } = useAuth();
  const [batches, setBatches] = useState<MedicationImportBatchListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMedicationImportBatches();
      setBatches(res.batches);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (profile?.role === "superadmin") {
      void load();
    }
  }, [profile?.role, load]);

  const hasRunning = batches.some((b) => b.status.toLowerCase() === "running");

  useEffect(() => {
    if (!hasRunning || profile?.role !== "superadmin") return;
    const id = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(id);
  }, [hasRunning, profile?.role, load]);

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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Medication imports</h1>
        <p className="text-sm text-muted-foreground mt-1">
          BDPM / EMA catalog import batches (internal operators only).{" "}
          <a
            href="https://github.com/sbenou/mediloop-platform/blob/main/docs/operations/medication-import-runbook.md"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2"
          >
            Operational runbook
          </a>
        </p>
      </div>

      <MedicationImportUploadPanel onImportStarted={() => void load()} />

      <Card>
        <CardHeader>
          <CardTitle>Import batches</CardTitle>
          <CardDescription>
            Apply runs appear here with live stats while status is running. Validate-only
            (dry-run) does not create a batch row.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading…
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {!loading && !error && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Started</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Parsed</TableHead>
                  <TableHead className="text-right">Conflicts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-muted-foreground">
                      No import batches yet.
                    </TableCell>
                  </TableRow>
                )}
                {batches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>
                      <Link
                        to={`/superadmin/medication-imports/${b.id}`}
                        className="text-primary hover:underline"
                      >
                        {new Date(b.startedAt).toLocaleString()}
                      </Link>
                    </TableCell>
                    <TableCell>{b.sourceSystem}</TableCell>
                    <TableCell className="font-mono text-xs">{b.sourceVersion}</TableCell>
                    <TableCell>{b.runMode}</TableCell>
                    <TableCell>{statusBadge(b.status)}</TableCell>
                    <TableCell className="text-right">{b.stats.parsed}</TableCell>
                    <TableCell className="text-right">{b.conflictCount}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default MedicationImportsPage;
