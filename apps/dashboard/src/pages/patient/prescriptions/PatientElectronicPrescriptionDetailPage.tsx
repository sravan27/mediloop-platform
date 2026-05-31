import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PrescriptionDetailInner } from "@/pages/PrescriptionDetail";

export function PatientElectronicPrescriptionDetailPageInner() {
  return (
    <div data-testid="patient-electronic-prescription-detail">
      <div className="mb-4 pt-2">
        <Button variant="ghost" size="sm" className="-ml-2" asChild>
          <Link to="/dashboard?view=prescriptions">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to e-prescriptions
          </Link>
        </Button>
      </div>
      <PrescriptionDetailInner embedded />
    </div>
  );
}

export default PatientElectronicPrescriptionDetailPageInner;
