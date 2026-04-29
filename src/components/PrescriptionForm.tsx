import React, { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { useSetRecoilState } from "recoil";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { toast } from "@/components/ui/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import ViewPrescription from "./ViewPrescription";
import PrescriptionHeader from "./prescription/PrescriptionHeader";
import PatientSection from "./prescription/PatientSection";
import DoctorSection from "./prescription/DoctorSection";
import MedicationsSection from "./prescription/MedicationsSection";
import { createPrescriptionApi } from "@/services/clinicalApi";
import { useDoctorPatients } from "@/hooks/teleconsultation/useDoctorPatients";
import { useAuth } from "@/hooks/auth/useAuth";
import { refreshV2SessionAfterProfessionalAsset } from "@/hooks/auth/refreshV2SessionAfterProfessionalAsset";
import { authState } from "@/store/auth/atoms";
import {
  resolveProfessionalStampSettingsPath,
  type CreatePrescriptionLocationState,
} from "@/utils/dashboard/professionalStampSettingsPath";

interface PrescriptionFormData {
  patient_id: string;
  patientName: string;
  patientAddress: string;
  doctorName: string;
  doctorAddress: string;
  patientPhone?: string;
  medications: {
    name: string;
    frequency: "daily" | "weekly";
    dosesPerFrequency: "1" | "2" | "3";
    quantity: string;
  }[];
}

const PrescriptionForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useSetRecoilState(authState);
  const { userRole, profile, isLoading: authLoading } = useAuth();
  const createRxState = location.state as CreatePrescriptionLocationState | null;
  const [profileBootstrapping, setProfileBootstrapping] = useState(true);
  const [submittedData, setSubmittedData] = useState<
    (PrescriptionFormData & {
      createdAt: string;
      doctorLogoUrl?: string;
      doctorSignatureUrl?: string;
      prescriptionIds?: string[];
    }) | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  /** Same source as Professional settings + fresh signed R2 URLs after upload. */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await refreshV2SessionAfterProfessionalAsset(setAuth);
      } finally {
        if (!cancelled) setProfileBootstrapping(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setAuth]);

  const doctorProfile = profile?.id
    ? {
        id: profile.id,
        full_name: profile.full_name ?? "",
        doctor_logo_url: profile.doctor_logo_url ?? null,
        doctor_signature_url: profile.doctor_signature_url ?? null,
      }
    : null;

  const { patients, loading: patientsLoading } = useDoctorPatients(
    doctorProfile?.id,
  );

  const form = useForm<PrescriptionFormData>({
    defaultValues: {
      patient_id: "",
      patientName: "",
      patientAddress: "",
      doctorName: doctorProfile?.full_name || "",
      doctorAddress: "",
      medications: [
        {
          name: "",
          frequency: "daily",
          dosesPerFrequency: "1",
          quantity: "",
        },
      ],
    },
  });

  useEffect(() => {
    if (doctorProfile?.full_name) {
      form.setValue("doctorName", doctorProfile.full_name);
    }
  }, [doctorProfile?.full_name, form]);

  const onSubmit = async (data: PrescriptionFormData) => {
    if (!data.patient_id?.trim()) {
      toast({
        variant: "destructive",
        title: "Select a patient",
        description: "Choose a connected patient before creating prescriptions.",
      });
      return;
    }

    const meds = data.medications.filter((m) => m.name.trim().length > 0);
    if (meds.length === 0) {
      toast({
        variant: "destructive",
        title: "Add medication",
        description: "Enter at least one medication name.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const ids: string[] = [];
      for (const m of meds) {
        const created = await createPrescriptionApi({
          patient_id: data.patient_id.trim(),
          medication_name: m.name.trim(),
          dosage: `${m.dosesPerFrequency} dose(s)`,
          frequency: m.frequency,
          duration: m.quantity.trim() || "as directed",
          notes: null,
          status: "active",
        });
        const id = created.id;
        if (typeof id === "string") ids.push(id);
      }

      setSubmittedData({
        ...data,
        medications: meds,
        createdAt: new Date().toLocaleString(),
        doctorLogoUrl: doctorProfile?.doctor_logo_url ?? undefined,
        doctorSignatureUrl: doctorProfile?.doctor_signature_url ?? undefined,
        prescriptionIds: ids,
      });
      toast({
        title: "Prescription saved",
        description: `${ids.length} line(s) recorded.`,
      });
    } catch (e) {
      console.error(e);
      toast({
        variant: "destructive",
        title: "Could not save",
        description: e instanceof Error ? e.message : "Try again",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const addMedication = () => {
    const medications = form.getValues("medications");
    form.setValue("medications", [
      ...medications,
      {
        name: "",
        frequency: "daily",
        dosesPerFrequency: "1",
        quantity: "",
      },
    ]);
  };

  if (submittedData) {
    return <ViewPrescription data={submittedData} />;
  }

  if (profileBootstrapping || (authLoading && !profile)) {
    return (
      <Card className="w-full shadow-lg max-w-4xl mx-auto">
        <CardContent className="p-6">
          <p className="text-muted-foreground text-center py-8">Loading profile…</p>
        </CardContent>
      </Card>
    );
  }

  if (!doctorProfile) {
    return (
      <Card className="w-full shadow-lg max-w-4xl mx-auto">
        <CardContent className="p-6">
          <p className="text-muted-foreground text-center py-8">
            Could not load your profile. Please sign in again.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!doctorProfile.doctor_logo_url || !doctorProfile.doctor_signature_url) {
    return (
      <Card className="w-full shadow-lg">
        <CardContent className="p-6">
          <div className="text-center py-8">
            <h2 className="text-xl font-semibold text-red-600 mb-4">
              Missing required information
            </h2>
            <p className="text-gray-600 mb-4">
              Upload both your official stamp and signature before creating prescriptions.
            </p>
            <Button
              onClick={() =>
                navigate(
                  resolveProfessionalStampSettingsPath(
                    userRole,
                    createRxState?.settingsReturnBase,
                  ),
                )
              }
              variant="outline"
            >
              Go to professional settings
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 animate-fade-in">
      <Card className="w-full shadow-lg">
        <PrescriptionHeader />
        <CardContent className="p-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-2">
                <Label>Patient</Label>
                <Select
                  disabled={patientsLoading || patients.length === 0}
                  value={form.watch("patient_id") || undefined}
                  onValueChange={(patientId) => {
                    form.setValue("patient_id", patientId);
                    const p = patients.find((x) => x.id === patientId);
                    if (p) {
                      form.setValue(
                        "patientName",
                        p.full_name ?? p.name ?? "",
                      );
                    }
                  }}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={
                        patients.length === 0
                          ? "No connected patients — add connections first"
                          : "Select a patient"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.full_name ?? p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {patients.length === 0 && !patientsLoading && (
                  <p className="text-sm text-muted-foreground">
                    Connect with patients from your dashboard to prescribe here.
                  </p>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <PatientSection form={form} />
                <DoctorSection form={form} />
              </div>

              <div className="text-right text-sm text-gray-600">
                Date: {new Date().toLocaleDateString()}
              </div>

              <MedicationsSection form={form} onAddMedication={addMedication} />

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Saving…" : "Create prescription"}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
};

export default PrescriptionForm;
