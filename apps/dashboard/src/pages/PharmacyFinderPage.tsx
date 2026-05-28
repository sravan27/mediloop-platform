/**
 * Public pharmacy finder with a patient-friendly layout when logged in as a patient.
 */

import React from "react";
import { useRecoilState } from "recoil";
import UnifiedHeader from "@/components/layout/UnifiedHeader";
import Footer from "@/components/layout/Footer";
import PatientLayout from "@/components/layout/PatientLayout";
import { PharmacyFinderContent } from "@/components/pharmacy/finder/PharmacyFinderContent";
import { useAuth } from "@/hooks/auth/useAuth";
import { userLocationState, isUsingLocationState } from "@/store/location/atoms";
import { Loader } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

function isPatientLikeRole(role: string | null | undefined): boolean {
  const r = (role ?? "").toLowerCase();
  return r === "patient" || r === "user";
}

export default function PharmacyFinderPage() {
  const { isAuthenticated, userRole, isLoading } = useAuth();
  const [userLocation, setUserLocation] = useRecoilState(userLocationState);
  const [isUsingLocation, setIsUsingLocation] = useRecoilState(
    isUsingLocationState,
  );

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isAuthenticated && isPatientLikeRole(userRole)) {
    return (
      <PatientLayout>
        <div className="container max-w-6xl py-6 px-4 md:px-6">
          <Button variant="ghost" size="sm" className="mb-4 -ml-2" asChild>
            <Link to="/dashboard?view=profile&profileTab=pharmacy">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to profile
            </Link>
          </Button>
          <PharmacyFinderContent
            userLocation={userLocation}
            isUsingLocation={isUsingLocation}
            onUserLocationChange={setUserLocation}
            onUsingLocationChange={setIsUsingLocation}
          />
        </div>
      </PatientLayout>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <UnifiedHeader />
      <main className="flex-1 w-full">
        <div className="container mx-auto py-8 px-4">
          <PharmacyFinderContent
            userLocation={userLocation}
            isUsingLocation={isUsingLocation}
            onUserLocationChange={setUserLocation}
            onUsingLocationChange={setIsUsingLocation}
          />
        </div>
      </main>
      <Footer />
    </div>
  );
}
