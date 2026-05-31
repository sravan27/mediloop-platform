import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function PatientUploadedPrescriptionsPageInner() {
  return (
    <div className="space-y-6 py-2" data-testid="patient-uploaded-prescriptions">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
            <Link to="/patient/prescriptions">
              <ArrowLeft className="mr-2 h-4 w-4" />
              All prescriptions
            </Link>
          </Button>
          <h1 className="text-3xl font-bold">Uploaded prescriptions</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Paper prescriptions you share with Mediloop. Each upload is stored
            unchanged and can progress through integrity checks and optional
            doctor attestation — Mediloop does not treat uploads as automatically
            authentic.
          </p>
        </div>
        <Button asChild>
          <Link to="/patient/prescriptions/uploaded/new">
            <Upload className="mr-2 h-4 w-4" />
            Upload a prescription
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Your uploads</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg bg-muted/50 p-8 text-center">
            <p className="text-lg">No uploaded prescriptions yet</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Upload a photo or PDF of a paper prescription from a doctor who
              is not on Mediloop, or one you received outside the platform.
            </p>
            <Button asChild className="mt-6" variant="outline">
              <Link to="/patient/prescriptions/uploaded/new">
                Upload your first prescription
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default PatientUploadedPrescriptionsPageInner;
