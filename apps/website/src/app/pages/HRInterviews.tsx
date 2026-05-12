import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect } from "react";
import { Card } from "../components/ui/card";
import { Calendar } from "lucide-react";

export function HRInterviews() {
  const { user, isAuthenticated } = useAuth();

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    const roles = user?.roles || [];
    if (!roles.includes('hr') && !roles.includes('superadmin')) {
      window.location.href = '#/';
      return;
    }
  }, [isAuthenticated]);

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <HRHeader />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 lg:px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">Interviews</h1>
          <p className="text-lg text-gray-600">
            Manage interview schedules and feedback
          </p>
        </div>

        <Card className="p-12 text-center bg-white border-gray-200">
          <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl text-gray-900 mb-2">Interview Management</h3>
          <p className="text-gray-600">
            Schedule and manage interviews from the Candidates page
          </p>
        </Card>
      </main>

      <Footer />
    </div>
  );
}
