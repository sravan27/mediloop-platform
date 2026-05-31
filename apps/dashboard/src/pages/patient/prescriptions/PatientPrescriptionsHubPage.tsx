import React from "react";
import { Link } from "react-router-dom";
import { FileText, Pill, Upload } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const hubCards = [
  {
    title: "E-prescriptions",
    description:
      "Digital prescriptions issued by your Mediloop doctors — signed and shared with you in the platform.",
    href: "/patient/prescriptions/electronic",
    icon: Pill,
    cta: "View e-prescriptions",
  },
  {
    title: "Uploaded prescriptions",
    description:
      "Paper prescriptions you photograph or scan. Mediloop tracks integrity and can request doctor attestation — without claiming automatic authenticity.",
    href: "/patient/prescriptions/uploaded",
    icon: Upload,
    cta: "Manage uploads",
  },
] as const;

export function PatientPrescriptionsHubPageInner() {
  return (
    <div className="space-y-8 py-2" data-testid="patient-prescriptions-hub">
      <div>
        <h1 className="text-3xl font-bold">Prescriptions</h1>
        <p className="mt-2 text-muted-foreground">
          E-prescriptions from your doctors and paper prescriptions you upload
          are managed separately so trust status stays clear.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {hubCards.map((card) => (
          <Card key={card.href} className="flex flex-col">
            <CardHeader className="space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <card.icon className="h-5 w-5 text-primary" />
              </div>
              <CardTitle className="text-xl">{card.title}</CardTitle>
            </CardHeader>
            <CardContent className="mt-auto space-y-4">
              <p className="text-sm text-muted-foreground">{card.description}</p>
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link to={card.href}>{card.cta}</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center gap-3 py-4 text-sm text-muted-foreground">
          <FileText className="h-4 w-4 shrink-0" />
          <span>
            Mediloop never labels a patient upload as certified or legally
            validated unless a trust provider explicitly supports that level.
          </span>
        </CardContent>
      </Card>
    </div>
  );
}

export default PatientPrescriptionsHubPageInner;
