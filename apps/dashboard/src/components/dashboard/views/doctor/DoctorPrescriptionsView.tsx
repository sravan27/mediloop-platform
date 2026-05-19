/**
 * Legacy doctor dashboard section — redirects to the modern prescriptions workspace.
 */

import { Navigate } from "react-router-dom";

const DoctorPrescriptionsView = () => <Navigate to="/prescriptions" replace />;

export default DoctorPrescriptionsView;
