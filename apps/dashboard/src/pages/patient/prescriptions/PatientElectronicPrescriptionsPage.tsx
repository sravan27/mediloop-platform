/**
 * Patient e-prescriptions list — modern `GET /api/prescriptions` client.
 */
import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { PrescriptionStatusBadge } from "@/components/prescriptions/PrescriptionStatusBadge";
import {
  listPrescriptions,
  type ApiPrescription,
  type PrescriptionStatus,
} from "@/services/prescriptionsApi";

const PAGE_LIMIT = 25;

const PATIENT_STATUS_OPTIONS: {
  value: PrescriptionStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All statuses" },
  { value: "signed", label: "Signed" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

function formatIssued(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

export function PatientElectronicPrescriptionsPageInner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get("status") ?? "all";
  const status: PrescriptionStatus | "all" = PATIENT_STATUS_OPTIONS.some(
    (o) => o.value === statusParam,
  )
    ? (statusParam as PrescriptionStatus | "all")
    : "all";

  const [cursorStack, setCursorStack] = React.useState<(string | null)[]>([
    null,
  ]);
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["patient-prescriptions", "electronic", status, currentCursor],
    queryFn: () =>
      listPrescriptions({
        limit: PAGE_LIMIT,
        cursor: currentCursor,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const onChangeStatus = (next: PrescriptionStatus | "all") => {
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
    setCursorStack([null]);
  };

  const onNext = () => {
    if (data?.nextCursor) {
      setCursorStack((prev) => [...prev, data.nextCursor]);
    }
  };

  const onPrev = () => {
    setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const items: ApiPrescription[] = data?.items ?? [];
  const pageIndex = cursorStack.length - 1;

  return (
    <div className="space-y-6 py-2" data-testid="patient-electronic-prescriptions">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
            <Link to="/patient/prescriptions">
              <ArrowLeft className="mr-2 h-4 w-4" />
              All prescriptions
            </Link>
          </Button>
          <h1 className="text-3xl font-bold">E-prescriptions</h1>
          <p className="mt-2 text-muted-foreground">
            Prescriptions issued by your doctors through Mediloop.
          </p>
        </div>
        <Select
          value={status}
          onValueChange={(v) => onChangeStatus(v as PrescriptionStatus | "all")}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            {PATIENT_STATUS_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            {status === "all" ? "All e-prescriptions" : `Status: ${status}`}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <LoadingPanel label="Loading prescriptions…" />
          ) : isError ? (
            <ErrorPanel error={error} onRetry={() => refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              title="No e-prescriptions yet"
              description={
                status === "all"
                  ? "Prescriptions from your Mediloop doctors will appear here once they are shared with you."
                  : `No prescriptions match the "${status}" filter.`
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prescriber</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Issued</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((rx) => (
                    <TableRow
                      key={rx.id}
                      data-prescription-id={rx.id}
                      className="cursor-pointer"
                      onClick={() =>
                        navigate(`/patient/prescriptions/electronic/${rx.id}`)
                      }
                    >
                      <TableCell className="font-medium">
                        {rx.prescriberDisplayName?.trim() ||
                          "Prescriber unavailable"}
                      </TableCell>
                      <TableCell className="capitalize">
                        {rx.recurrenceType === "recurring"
                          ? "Recurring"
                          : "One-off"}
                      </TableCell>
                      <TableCell>
                        <PrescriptionStatusBadge status={rx.status} />
                      </TableCell>
                      <TableCell>
                        {formatIssued(rx.signedAt ?? rx.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to={`/patient/prescriptions/electronic/${rx.id}`}
                          className="text-sm text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          View
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  Page {pageIndex + 1}
                  {isFetching ? " (refreshing…)" : ""}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onPrev}
                    disabled={pageIndex === 0}
                  >
                    <ArrowLeft className="mr-2 h-3 w-3" />
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={onNext}
                    disabled={!data?.nextCursor}
                  >
                    Next
                    <ArrowRight className="ml-2 h-3 w-3" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default PatientElectronicPrescriptionsPageInner;
