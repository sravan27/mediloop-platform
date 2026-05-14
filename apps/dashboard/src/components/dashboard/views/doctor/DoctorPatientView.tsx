
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  fetchDoctorPatientConnectionsApi,
  patchDoctorPatientConnectionApi,
} from "@/services/clinicalApi";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/use-toast";
import { UserCircle, Mail, ImageIcon, ExternalLink } from "lucide-react";
import MedicalImagingWebPage from "@/components/clinical/imaging/MedicalImagingWebPage";

interface Patient {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  connection_status: "pending" | "accepted" | "rejected";
  connection_id: string;
  created_at: string;
}

const DoctorPatientView = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightPatientId = searchParams.get("patientId");
  const didScrollPatient = useRef<string | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);

  useEffect(() => {
    if (!highlightPatientId) didScrollPatient.current = null;
  }, [highlightPatientId]);
  const [activeTab, setActiveTab] = useState<string>("active");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!highlightPatientId || loading) return;
    const p = patients.find((x) => x.id === highlightPatientId);
    if (!p) return;
    if (p.connection_status === "pending") {
      setActiveTab("pending");
    } else {
      setActiveTab("active");
    }
    if (didScrollPatient.current === highlightPatientId) return;
    didScrollPatient.current = highlightPatientId;
    const t = window.setTimeout(() => {
      document
        .getElementById(`doctor-patient-row-${highlightPatientId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => window.clearTimeout(t);
  }, [highlightPatientId, loading, patients]);

  useEffect(() => {
    if (!profile?.id) return;

    const fetchPatients = async () => {
      try {
        setLoading(true);
        const connections = await fetchDoctorPatientConnectionsApi();
        const formattedPatients: Patient[] = connections.map((c) => ({
          id: c.patient?.id ?? c.patient_id,
          full_name: c.patient?.full_name ?? "Unknown",
          email: c.patient?.email ?? "",
          avatar_url: null,
          connection_status: c.status as Patient["connection_status"],
          connection_id: c.id,
          created_at: c.created_at,
        }));
        setPatients(formattedPatients);
      } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to load patients. Please try again.",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchPatients();
  }, [profile?.id]);

  const handleAcceptPatient = async (connectionId: string) => {
    try {
      await patchDoctorPatientConnectionApi(connectionId, "accepted");
      setPatients((prev) =>
        prev.map((patient) =>
          patient.connection_id === connectionId
            ? { ...patient, connection_status: "accepted" }
            : patient,
        ),
      );
      toast({
        title: "Success",
        description: "Patient connection accepted.",
      });
    } catch (error) {
      console.error("Error accepting patient:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to accept patient. Please try again.",
      });
    }
  };

  const handleRejectPatient = async (connectionId: string) => {
    try {
      await patchDoctorPatientConnectionApi(connectionId, "rejected");
      setPatients((prev) =>
        prev.map((patient) =>
          patient.connection_id === connectionId
            ? { ...patient, connection_status: "rejected" }
            : patient,
        ),
      );
      toast({
        title: "Success",
        description: "Patient connection rejected.",
      });
    } catch (error) {
      console.error("Error rejecting patient:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to reject patient. Please try again.",
      });
    }
  };

  const renderPatientCard = (patient: Patient) => (
    <Card
      key={patient.id}
      id={`doctor-patient-row-${patient.id}`}
      className={`mb-4 ${
        highlightPatientId === patient.id ? "ring-2 ring-primary" : ""
      }`}
    >
      <CardContent className="pt-6">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
            {patient.avatar_url ? (
              <img
                src={patient.avatar_url}
                alt={patient.full_name}
                className="h-full w-full rounded-full object-cover"
              />
            ) : (
              <UserCircle className="h-8 w-8 text-primary" />
            )}
          </div>
          <div className="flex-1">
            <h3 className="font-semibold">{patient.full_name}</h3>
            <div className="flex items-center text-sm text-muted-foreground">
              <Mail className="mr-1 h-3 w-3" /> {patient.email}
            </div>
          </div>
          <div className="flex gap-2">
            {patient.connection_status === "pending" ? (
              <>
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => handleAcceptPatient(patient.connection_id)}
                >
                  Accept
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleRejectPatient(patient.connection_id)}
                >
                  Deny
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(
                    `/dashboard?section=patients&patientId=${encodeURIComponent(patient.id)}`,
                  )
                }
              >
                View Details
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  const renderContent = () => {
    if (loading) {
      return (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="py-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-12 w-12 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-9 w-20" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      );
    }

    const filteredPatients = patients.filter((patient) => {
      if (activeTab === "pending") return patient.connection_status === "pending";
      if (activeTab === "active") return patient.connection_status === "accepted";
      return true;
    });

    if (filteredPatients.length === 0) {
      return (
        <div className="text-center py-12">
          <p className="text-muted-foreground mb-4">
            {activeTab === "pending"
              ? "No pending patient requests"
              : activeTab === "active"
                ? "No active patients yet"
                : "No patients found"}
          </p>
        </div>
      );
    }

    return filteredPatients.map(renderPatientCard);
  };

  const recordPatient =
    highlightPatientId
      ? patients.find(
        (p) =>
          p.id === highlightPatientId && p.connection_status === "accepted",
      )
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">My Patients</h1>
        <p className="text-muted-foreground">
          Manage your patient connections and view their information
        </p>
      </div>

      <Tabs
        defaultValue="active"
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="active">Active Patients</TabsTrigger>
          <TabsTrigger value="pending">Pending Requests</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="space-y-4">
          {renderContent()}
        </TabsContent>
      </Tabs>

      {recordPatient && (
        <Card className="border-primary/20">
          <CardContent className="pt-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-5 w-5 text-primary" />
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">
                    Medical imaging
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {recordPatient.full_name} — studies on the chart
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() =>
                  navigate(
                    `/dashboard?section=medical-imaging&patientId=${encodeURIComponent(recordPatient.id)}`,
                  )
                }
              >
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                Open full page
              </Button>
            </div>
            <MedicalImagingWebPage
              mode="doctor"
              initialPatientId={recordPatient.id}
              embedInPatientRecord
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default DoctorPatientView;
