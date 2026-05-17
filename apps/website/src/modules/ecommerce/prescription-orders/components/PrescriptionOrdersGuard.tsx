import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getAccessToken } from "../../lib/mediloopApi.ts";

const DASHBOARD_URL = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:3000";

export function PrescriptionOrdersGuard({ children }: { children: ReactNode }) {
  const token = getAccessToken();

  if (!token) {
    return (
      <div className="mx-auto max-w-lg py-16 px-4 text-center space-y-4">
        <h1 className="text-2xl font-semibold text-gray-900">
          Sign in to view prescription orders
        </h1>
        <p className="text-gray-600 text-sm">
          Prescription payments are managed through your Mediloop patient
          account. Sign in on the patient portal, then return here to track
          pharmacy preparation and payment status.
        </p>
        <Button
          asChild
          className="bg-gradient-to-r from-teal-600 to-cyan-600"
        >
          <a href={`${DASHBOARD_URL}/login`}>Sign in to Mediloop</a>
        </Button>
        <p className="text-xs text-gray-500">
          Marketplace cart checkout is separate from pharmacy prescription
          orders.
        </p>
        <Button variant="link" asChild>
          <Link to="/products">Browse wellness products</Link>
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
