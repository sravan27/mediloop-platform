import { Navigate } from "react-router-dom";

/** @deprecated Use `/dashboard?view=prescriptions` */
const MyPrescriptions = () => (
  <Navigate to="/dashboard?view=prescriptions" replace />
);

export default MyPrescriptions;
