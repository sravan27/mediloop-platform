import React from "react";
import { Outlet } from "react-router-dom";

import PatientLayout from "@/components/layout/PatientLayout";

/**
 * Patient prescriptions workspace — sidebar + nested list/detail routes.
 */
const PatientPrescriptionsShellLayout: React.FC = () => {
  return (
    <PatientLayout>
      <div className="container mx-auto max-w-5xl px-4 md:px-6">
        <Outlet />
      </div>
    </PatientLayout>
  );
};

export default PatientPrescriptionsShellLayout;
