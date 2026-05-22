/**
 * Doctor refill review detail — /doctor/refill-requests/:requestId
 */

import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { DoctorRefillReviewPanel } from "@/components/doctor/refill/DoctorRefillReviewPanel";
import { useAuth } from "@/hooks/auth/useAuth";
import { getRefillReviewContext } from "@/services/refillReviewApi";

function DoctorRefillReviewInner() {
  const { requestId } = useParams<{ requestId: string }>();
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["refill-review", requestId],
    queryFn: () => getRefillReviewContext(requestId ?? ""),
    enabled: !!requestId,
  });

  const handleMutated = () => {
    void queryClient.invalidateQueries({ queryKey: ["refill-review-queue"] });
    void queryClient.invalidateQueries({
      queryKey: ["refill-review", requestId],
    });
  };

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/doctor/refill-requests")}
        >
          <ArrowLeft className="mr-2 h-3 w-3" />
          Back to refill queue
        </Button>

        {isLoading ? (
          <LoadingPanel label="Loading refill review…" />
        ) : isError ? (
          <ErrorPanel error={error} onRetry={() => refetch()} />
        ) : !data ? (
          <EmptyState
            title="Refill request not found"
            description="This request may have been resolved or is outside your workspace."
          />
        ) : (
          <DoctorRefillReviewPanel
            review={data}
            role={userRole}
            onMutated={() => {
              handleMutated();
              if (data.request.status !== "pending_doctor_approval") {
                navigate("/doctor/refill-requests");
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

export default function DoctorRefillRequestReviewPage() {
  return (
    <ProtectedRoute
      allowedRoles={[
        "doctor",
        "doctor_owner",
        "cabinet_owner",
        "veterinarian",
        "superadmin",
      ]}
    >
      <DoctorRefillReviewInner />
    </ProtectedRoute>
  );
}
