/**
 * Legacy prescription URLs → modern workflow routes.
 */

import { Navigate, useLocation, useParams } from "react-router-dom";

export function LegacyCreatePrescriptionRedirect() {
  const location = useLocation();
  return (
    <Navigate
      to="/prescriptions/new"
      replace
      state={location.state}
    />
  );
}

export function LegacyEditPrescriptionRedirect() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  return (
    <Navigate
      to={id ? `/prescriptions/${id}/edit` : "/prescriptions"}
      replace
      state={location.state}
    />
  );
}
