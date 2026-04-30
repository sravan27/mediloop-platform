import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/use-toast";
import { UserPlus, UserMinus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { getAccessToken } from "@/lib/activeContext";
import {
  fetchDoctorPatientConnectionsApi,
  deleteDoctorPatientConnectionApi,
  setDoctorPatientConnectionPrimaryGpApi,
  type DoctorPatientConnectionRow,
} from "@/services/clinicalApi";

const DoctorManagement = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();

  const { data: connections, isLoading: connectionsLoading } = useQuery({
    queryKey: ["doctorConnections", user?.id],
    queryFn: async (): Promise<DoctorPatientConnectionRow[]> => {
      const token = getAccessToken();
      if (token) {
        const rows = await fetchDoctorPatientConnectionsApi();
        return rows.filter(
          (c) => c.status === "accepted" || c.status === "pending",
        );
      }

      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session?.user?.id) return [];

      const { data, error: qErr } = await supabase
        .from("doctor_patient_connections")
        .select(
          `
          *,
          doctor:profiles!doctor_id(id, full_name, license_number, city)
        `,
        )
        .eq("patient_id", session.user.id)
        .in("status", ["accepted", "pending"])
        .is("deleted_at", null);

      if (qErr) throw qErr;
      type LegacyRow = {
        id: string;
        doctor_id: string;
        patient_id: string;
        status: string;
        doctor: {
          id: string;
          full_name: string;
          license_number: string | null;
          city: string | null;
        };
      };
      return (data ?? []).map((row: LegacyRow & { created_at?: string; updated_at?: string }) => ({
        id: row.id,
        doctor_id: row.doctor_id,
        patient_id: row.patient_id,
        status: row.status as DoctorPatientConnectionRow["status"],
        created_at: row.created_at ?? "",
        updated_at: row.updated_at ?? "",
        doctor: {
          id: row.doctor.id,
          full_name: row.doctor.full_name,
          email: null,
          license_number: row.doctor.license_number,
        },
        patient: { id: row.patient_id, full_name: "", email: null },
        _legacyCity: row.doctor.city,
      })) as (DoctorPatientConnectionRow & { _legacyCity?: string | null })[];
    },
    enabled: Boolean(user?.id),
  });

  const setPrimaryGpMutation = useMutation({
    mutationFn: async (connectionId: string) => {
      const token = getAccessToken();
      if (!token) throw new Error("Not authenticated");
      return setDoctorPatientConnectionPrimaryGpApi(connectionId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["doctorConnections"] });
      toast({
        title: "GP updated",
        description: "Your designated GP has been saved.",
      });
    },
    onError: (err: Error) => {
      toast({
        variant: "destructive",
        title: "Could not update GP",
        description: err.message || "Try again later.",
      });
    },
  });

  const removeDoctorMutation = useMutation({
    mutationFn: async (connectionId: string) => {
      const token = getAccessToken();
      if (token) {
        await deleteDoctorPatientConnectionApi(connectionId);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.id) throw new Error("Not authenticated");

      const { error } = await supabase
        .from("doctor_patient_connections")
        .update({
          deleted_at: new Date().toISOString(),
          status: "pending" as const,
        })
        .eq("id", connectionId)
        .eq("patient_id", session.user.id)
        .is("deleted_at", null);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["doctorConnections"] });
      toast({
        title: "Connection updated",
        description: "Your doctor list has been refreshed.",
      });
    },
    onError: (err: Error) => {
      toast({
        variant: "destructive",
        title: "Could not remove",
        description: err.message || "Try again later.",
      });
    },
  });

  const handleChangeDoctor = () => {
    navigate("/find-doctor");
  };

  if (authLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">Loading session…</div>
    );
  }

  if (!user?.id) {
    return <div>Please log in to manage your doctor connections.</div>;
  }

  if (connectionsLoading) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        Loading connections…
      </div>
    );
  }

  const accepted =
    connections?.filter((c) => c.status === "accepted") ?? [];
  const pending =
    connections?.filter((c) => c.status === "pending") ?? [];
  const hasAny = accepted.length > 0 || pending.length > 0;

  const renderConnectionRow = (
    connection: DoctorPatientConnectionRow,
    opts: { mode: "accepted" | "pending" },
  ) => {
    const doc = connection.doctor;
    const legacyCity = (
      connection as DoctorPatientConnectionRow & {
        _legacyCity?: string | null;
      }
    )._legacyCity;
    if (!doc?.id) return null;
    return (
      <div
        key={connection.id}
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 border rounded-lg"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{doc.full_name}</span>
            {opts.mode === "pending" && (
              <Badge variant="secondary">Awaiting doctor</Badge>
            )}
            {opts.mode === "accepted" && connection.is_primary_gp && (
              <Badge variant="default">Your GP</Badge>
            )}
          </div>
          <div className="text-sm text-gray-600">
            License: {doc.license_number ?? "—"}
          </div>
          <div className="text-sm text-gray-600">
            City: {legacyCity ?? "—"}
          </div>
          {opts.mode === "pending" && (
            <p className="text-sm text-muted-foreground mt-2 max-w-xl">
              They need to log in to Mediloop and accept your request before this
              appears as your connected GP. You can withdraw the request below if
              you chose the wrong doctor.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {opts.mode === "accepted" ? (
            <>
              {!connection.is_primary_gp && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setPrimaryGpMutation.mutate(connection.id)
                  }
                  disabled={
                    setPrimaryGpMutation.isPending &&
                    setPrimaryGpMutation.variables === connection.id
                  }
                >
                  Set as my GP
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleChangeDoctor}
              >
                <UserPlus className="mr-2 h-4 w-4" />
                Find another doctor
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => removeDoctorMutation.mutate(connection.id)}
                disabled={
                  removeDoctorMutation.isPending &&
                  removeDoctorMutation.variables === connection.id
                }
              >
                <UserMinus className="mr-2 h-4 w-4" />
                Remove
              </Button>
            </>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => removeDoctorMutation.mutate(connection.id)}
              disabled={
                removeDoctorMutation.isPending &&
                removeDoctorMutation.variables === connection.id
              }
            >
              <UserMinus className="mr-2 h-4 w-4" />
              Withdraw request
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {pending.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Outgoing requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              These doctors are registered on Mediloop but have not accepted yet.
            </p>
            {pending
              .filter((c) => c.doctor?.id)
              .map((c) => renderConnectionRow(c, { mode: "pending" }))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Your doctors</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            You can connect with several specialists. Use{" "}
            <span className="font-medium">Set as my GP</span> so we know which
            doctor is your general practitioner.
          </p>
          {!hasAny ? (
            <div className="text-center py-4">
              <p className="text-gray-500">No GP connected yet.</p>
              <Button className="mt-2" onClick={handleChangeDoctor}>
                <UserPlus className="mr-2 h-4 w-4" />
                Find a GP
              </Button>
            </div>
          ) : accepted.length === 0 ? (
            <div className="text-center py-2 space-y-3">
              <p className="text-sm text-muted-foreground">
                No accepted GP yet. When a doctor accepts your request, they will
                appear here.
              </p>
              <Button variant="outline" onClick={handleChangeDoctor}>
                <UserPlus className="mr-2 h-4 w-4" />
                Find another doctor
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {accepted
                .filter((c) => c.doctor?.id)
                .map((c) => renderConnectionRow(c, { mode: "accepted" }))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default DoctorManagement;
