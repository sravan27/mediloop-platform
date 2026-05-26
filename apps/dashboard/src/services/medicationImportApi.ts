import { buildAuthHeaders } from "@/lib/activeContext";

const API_BASE = import.meta.env.VITE_API_URL ?? "";

export type MedicationImportBatchRollbackMeta = {
  deactivatedAt: string;
  reason: string;
  affectedCatalogCount: number;
  fhirEventsEmitted: number;
  marker: "deactivated_by_rollback";
};

export type MedicationImportBatchStats = {
  parsed: number;
  inserted: number;
  updated: number;
  skipped: number;
  conflicts: number;
  errors: number;
  filesProcessed?: string[];
  warnings?: string[];
  conflictSourceIdentifiers?: string[];
  rollback?: MedicationImportBatchRollbackMeta;
};

export type MedicationImportBatchListItem = {
  id: string;
  sourceSystem: string;
  sourceVersion: string;
  dryRun: boolean;
  runMode: "dry_run" | "apply";
  status: string;
  stats: MedicationImportBatchStats;
  filesProcessed: string[];
  warnings: string[];
  conflictCount: number;
  conflictSourceIdentifiers: string[];
  errorSummary: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string | null;
  rollbackDeactivated: boolean;
  rollback?: MedicationImportBatchRollbackMeta;
};

export type MedicationImportConflictDetail = {
  sourceIdentifier: string;
  contentHash: string;
  errorMessage: string | null;
  medicationCatalogId: string | null;
  summary: {
    code: string;
    codeSystem: string;
    name: string;
    activeSubstance?: string | null;
    atcCode?: string | null;
    strength?: string | null;
  };
};

export type MedicationImportBatchDetail = MedicationImportBatchListItem & {
  conflicts: MedicationImportConflictDetail[];
};

export type MedicationSourceRecordListItem = {
  id: string;
  sourceSystem: string;
  sourceIdentifier: string;
  contentHash: string;
  applyStatus: string;
  errorMessage: string | null;
  medicationCatalogId: string | null;
  createdAt: string;
  summary: {
    code: string;
    codeSystem: string;
    name: string;
    activeSubstance?: string | null;
    atcCode?: string | null;
    strength?: string | null;
  };
};

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export async function fetchMedicationImportBatches(): Promise<{
  batches: MedicationImportBatchListItem[];
  total: number;
}> {
  const res = await fetch(`${API_BASE}/api/medication/import-batches?limit=100`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseJson<{
    batches?: MedicationImportBatchListItem[];
    total?: number;
    message?: string;
  }>(res);
  if (!res.ok) {
    throw new Error(data.message ?? res.statusText);
  }
  return { batches: data.batches ?? [], total: data.total ?? 0 };
}

export async function fetchMedicationImportBatch(
  batchId: string,
): Promise<MedicationImportBatchDetail> {
  const res = await fetch(`${API_BASE}/api/medication/import-batches/${batchId}`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseJson<{
    batch?: MedicationImportBatchDetail;
    message?: string;
  }>(res);
  if (!res.ok) {
    throw new Error(data.message ?? res.statusText);
  }
  if (!data.batch) throw new Error("Batch not found");
  return data.batch;
}

export type MedicationImportDryRunReport = {
  batchId: string;
  sourceSystem: string;
  sourceVersion: string;
  dryRun: boolean;
  stats: MedicationImportBatchStats;
  conflictSourceIdentifiers: string[];
  errorMessages: string[];
  filesProcessed?: string[];
  warnings?: string[];
};

export type UploadBdpmArchiveParams = {
  file: File;
  sourceVersion?: string;
  mode: "apply" | "dry_run";
  limit?: number;
  chunkSize?: number;
};

export type UploadBdpmArchiveResult =
  | { kind: "apply"; batchId: string; status: string; message: string }
  | { kind: "dry_run"; report: MedicationImportDryRunReport };

export async function uploadBdpmMedicationArchive(
  params: UploadBdpmArchiveParams,
): Promise<UploadBdpmArchiveResult> {
  const form = new FormData();
  form.append("file", params.file);
  if (params.sourceVersion) form.append("sourceVersion", params.sourceVersion);
  form.append("mode", params.mode);
  if (params.limit != null) form.append("limit", String(params.limit));
  if (params.chunkSize != null) form.append("chunkSize", String(params.chunkSize));

  const res = await fetch(`${API_BASE}/api/medication/import-batches/bdpm-upload`, {
    method: "POST",
    headers: buildAuthHeaders(),
    body: form,
  });

  const data = (await res.json().catch(() => ({}))) as {
    batchId?: string;
    status?: string;
    message?: string;
    dryRun?: boolean;
    report?: MedicationImportDryRunReport;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      (data as { message?: string }).message ??
        (data as { error?: string }).error ??
        `Upload failed (${res.status})`,
    );
  }

  if (data.dryRun && data.report) {
    return { kind: "dry_run", report: data.report };
  }

  if (!data.batchId) {
    throw new Error("Import started but no batch id returned.");
  }

  return {
    kind: "apply",
    batchId: data.batchId,
    status: data.status ?? "running",
    message: data.message ?? "Import started.",
  };
}

export async function fetchMedicationImportSourceRecords(
  batchId: string,
  applyStatus?: string,
): Promise<{ records: MedicationSourceRecordListItem[]; total: number }> {
  const params = new URLSearchParams({ limit: "200" });
  if (applyStatus) params.set("applyStatus", applyStatus);
  const res = await fetch(
    `${API_BASE}/api/medication/import-batches/${batchId}/source-records?${params}`,
    { headers: buildAuthHeaders() },
  );
  const data = await parseJson<{
    records?: MedicationSourceRecordListItem[];
    total?: number;
    message?: string;
  }>(res);
  if (!res.ok) {
    throw new Error(data.message ?? res.statusText);
  }
  return { records: data.records ?? [], total: data.total ?? 0 };
}
