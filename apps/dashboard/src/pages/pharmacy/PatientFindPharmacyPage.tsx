/**
 * Patient default-pharmacy picker — stays inside the authenticated dashboard shell.
 */

import React from "react";
import { Link } from "react-router-dom";
import { useRecoilState } from "recoil";
import { ArrowLeft } from "lucide-react";
import PatientLayout from "@/components/layout/PatientLayout";
import { PharmacyFinderContent } from "@/components/pharmacy/finder/PharmacyFinderContent";
import { Button } from "@/components/ui/button";
import { userLocationState, isUsingLocationState } from "@/store/location/atoms";

const PROFILE_PHARMACY_PATH = "/dashboard?view=profile&profileTab=pharmacy";

export default function PatientFindPharmacyPage() {
  const [userLocation, setUserLocation] = useRecoilState(userLocationState);
  const [isUsingLocation, setIsUsingLocation] = useRecoilState(
    isUsingLocationState,
  );

  return (
    <PatientLayout>
      <div className="container max-w-6xl py-6 px-4 md:px-6">
        <Button variant="ghost" size="sm" className="mb-4 -ml-2" asChild>
          <Link to={PROFILE_PHARMACY_PATH}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to profile
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight mb-6">
          Choose your default pharmacy
        </h1>
        <PharmacyFinderContent
          userLocation={userLocation}
          isUsingLocation={isUsingLocation}
          onUserLocationChange={setUserLocation}
          onUsingLocationChange={setIsUsingLocation}
          title="Search pharmacies"
        />
      </div>
    </PatientLayout>
  );
}
