/**
 * Superadmin — upload BDPM zip and start catalog import.
 */

import * as React from "react";
import { Loader2, Upload } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { uploadBdpmMedicationArchive } from "@/services/medicationImportApi";

export interface MedicationImportUploadPanelProps {
  onImportStarted?: (batchId: string) => void;
  onDryRunComplete?: () => void;
}

export function MedicationImportUploadPanel({
  onImportStarted,
  onDryRunComplete,
}: MedicationImportUploadPanelProps) {
  const [file, setFile] = React.useState<File | null>(null);
  const [sourceVersion, setSourceVersion] = React.useState("");
  const [mode, setMode] = React.useState<"apply" | "dry_run">("apply");
  const [limit, setLimit] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [dryRunSummary, setDryRunSummary] = React.useState<string | null>(null);
  const [startedBatchId, setStartedBatchId] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDryRunSummary(null);
    setStartedBatchId(null);

    if (!file) {
      setError("Select a .zip archive containing BDPM flat files.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await uploadBdpmMedicationArchive({
        file,
        sourceVersion: sourceVersion.trim() || undefined,
        mode,
        limit: limit.trim() ? Number(limit) : undefined,
      });

      if (result.kind === "dry_run") {
        const s = result.report.stats;
        setDryRunSummary(
          `Dry-run OK: parsed=${s.parsed}, would insert=${s.inserted}, update=${s.updated}, skip=${s.skipped}, conflicts=${s.conflicts}, errors=${s.errors}.`,
        );
        onDryRunComplete?.();
      } else {
        setStartedBatchId(result.batchId);
        onImportStarted?.(result.batchId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card data-testid="medication-import-upload">
      <CardHeader>
        <CardTitle>Load national databank (BDPM)</CardTitle>
        <CardDescription>
          Upload an ANSM BDPM flat-file archive (.zip). Only superadmin can load
          the global reference catalog; pharmacists and doctors use it read-only.
          The zip must contain <code className="text-xs">CIS_CIP_bdpm.txt</code>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bdpm-zip">BDPM archive (.zip)</Label>
            <Input
              id="bdpm-zip"
              type="file"
              accept=".zip,application/zip"
              disabled={submitting}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="source-version">Source version label</Label>
              <Input
                id="source-version"
                placeholder="bdpm-2026-05-15"
                value={sourceVersion}
                disabled={submitting}
                onChange={(e) => setSourceVersion(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <Select
                value={mode}
                onValueChange={(v) => setMode(v as "apply" | "dry_run")}
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="apply">Apply to catalog (background)</SelectItem>
                  <SelectItem value="dry_run">Validate only (dry-run)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5 sm:max-w-xs">
            <Label htmlFor="import-limit">Row limit (optional smoke test)</Label>
            <Input
              id="import-limit"
              type="number"
              min={1}
              placeholder="e.g. 1500"
              value={limit}
              disabled={submitting}
              onChange={(e) => setLimit(e.target.value)}
            />
          </div>

          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          {dryRunSummary ? (
            <p className="text-sm text-muted-foreground" role="status">
              {dryRunSummary}
            </p>
          ) : null}
          {startedBatchId ? (
            <p className="text-sm text-muted-foreground" role="status">
              Import started — batch{" "}
              <Link
                to={`/superadmin/medication-imports/${startedBatchId}`}
                className="text-primary underline underline-offset-2"
              >
                {startedBatchId.slice(0, 8)}…
              </Link>
              . Status updates as rows are applied; refresh this page to see progress.
            </p>
          ) : null}

          <Button type="submit" disabled={submitting || !file}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {mode === "dry_run" ? "Validating…" : "Starting import…"}
              </>
            ) : (
              <>
                <Upload className="mr-2 h-4 w-4" />
                {mode === "dry_run" ? "Validate archive" : "Upload and import"}
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
