import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Upload wizard shell — file upload API wired in a follow-up PR.
 */
export function PatientUploadedPrescriptionNewPageInner() {
  return (
    <div className="space-y-6 py-2" data-testid="patient-upload-prescription-new">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link to="/patient/prescriptions/uploaded">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to uploads
        </Link>
      </Button>

      <div>
        <h1 className="text-3xl font-bold">Upload a prescription</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Share a photo or PDF of a paper prescription. The original file will
          be stored unchanged and you can track integrity and attestation status
          from your uploads list.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Document upload</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>
            Upload will be enabled in the next release once the secure document
            store and trust pipeline are connected.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>JPEG, PNG, or PDF — one prescription per upload</li>
            <li>Document hash and integrity proof created on upload</li>
            <li>Optional doctor attestation via secure email link</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export default PatientUploadedPrescriptionNewPageInner;
