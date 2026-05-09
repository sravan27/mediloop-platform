
import ProtectedRoute from '@/components/routing/ProtectedRoute';
import DoctorProfilePage from '@/pages/doctor/DoctorProfilePage';

const ProtectedDoctorProfilePage = () => (
  <ProtectedRoute
    allowedRoles={["doctor", "cabinet_owner", "doctor_owner", "superadmin"]}
  >
    <DoctorProfilePage />
  </ProtectedRoute>
);

export default ProtectedDoctorProfilePage;
