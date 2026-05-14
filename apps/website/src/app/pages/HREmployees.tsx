import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Users } from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";
import { toast } from "sonner";

export function HREmployees() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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

    fetchEmployees();
  }, [isAuthenticated]);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const data = await api.fetchEmployees();
      setEmployees(data);
    } catch (error) {
      console.error('Error fetching employees:', error);
      toast.error('Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <HRHeader />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 lg:px-6 py-12">
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">Employees</h1>
          <p className="text-lg text-gray-600">
            Manage your company's employees
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : employees.length === 0 ? (
          <Card className="p-12 text-center bg-white border-gray-200">
            <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">No employees yet</h3>
            <p className="text-gray-600">
              Convert hired candidates to employees from the Candidates page
            </p>
          </Card>
        ) : (
          <Card className="bg-white border-gray-200">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Employee</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Position</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Department</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Hire Date</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {employees.map((employee) => (
                    <tr key={employee.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center text-white">
                            E
                          </div>
                          <div>
                            <p className="text-sm text-gray-900">Employee {employee.id.slice(0, 8)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-gray-900">{employee.position || 'N/A'}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-gray-600">{employee.department || 'N/A'}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-gray-600">
                          {new Date(employee.hireDate).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <Badge className="bg-green-100 text-green-700">
                          {employee.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </main>

      <Footer />
    </div>
  );
}
