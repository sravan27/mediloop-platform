import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { 
  Users, 
  Briefcase, 
  Calendar, 
  TrendingUp, 
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  ArrowRight,
  Building2
} from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";

export function HRDashboard() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [stats, setStats] = useState<any>(null);
  const [recentCandidates, setRecentCandidates] = useState<any[]>([]);
  const [upcomingInterviews, setUpcomingInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Check if user has HR permissions
    const roles = user?.roles || [];
    if (!roles.includes('hr') && !roles.includes('superadmin')) {
      window.location.href = '#/';
      return;
    }

    fetchData();
  }, [isAuthenticated]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [statsData, candidates] = await Promise.all([
        api.fetchStats(),
        api.fetchCandidates()
      ]);
      
      setStats(statsData);
      
      // Get most recent candidates
      const sorted = candidates.sort((a: any, b: any) => 
        new Date(b.appliedDate).getTime() - new Date(a.appliedDate).getTime()
      );
      setRecentCandidates(sorted.slice(0, 5));
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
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
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-4xl text-gray-900 mb-2">
            Welcome back, {user.name}!
          </h1>
          <p className="text-lg text-gray-600">
            Here's what's happening with your recruitment today.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <Card className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-blue-100 rounded-xl">
                    <Users className="w-6 h-6 text-blue-600" />
                  </div>
                  <TrendingUp className="w-5 h-5 text-green-500" />
                </div>
                <h3 className="text-2xl text-gray-900 mb-1">{stats?.activeApplications || 0}</h3>
                <p className="text-sm text-gray-600">Active Applications</p>
              </Card>

              <Card className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-teal-100 rounded-xl">
                    <Briefcase className="w-6 h-6 text-teal-600" />
                  </div>
                  <TrendingUp className="w-5 h-5 text-green-500" />
                </div>
                <h3 className="text-2xl text-gray-900 mb-1">{stats?.publishedJobs || 0}</h3>
                <p className="text-sm text-gray-600">Published Jobs</p>
              </Card>

              <Card className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-purple-100 rounded-xl">
                    <Calendar className="w-6 h-6 text-purple-600" />
                  </div>
                  <Clock className="w-5 h-5 text-orange-500" />
                </div>
                <h3 className="text-2xl text-gray-900 mb-1">{stats?.todayInterviews || 0}</h3>
                <p className="text-sm text-gray-600">Interviews Today</p>
              </Card>

              <Card className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-center justify-between mb-4">
                  <div className="p-3 bg-green-100 rounded-xl">
                    <Building2 className="w-6 h-6 text-green-600" />
                  </div>
                  <TrendingUp className="w-5 h-5 text-green-500" />
                </div>
                <h3 className="text-2xl text-gray-900 mb-1">{stats?.activeEmployees || 0}</h3>
                <p className="text-sm text-gray-600">Active Employees</p>
              </Card>
            </div>

            {/* Quick Actions */}
            <div className="mb-8">
              <h2 className="text-2xl text-gray-900 mb-6">Quick Actions</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="p-6 bg-gradient-to-br from-teal-500 to-blue-600 text-white hover:shadow-xl transition-shadow cursor-pointer"
                  onClick={() => window.location.href = '#/hr/jobs'}>
                  <Briefcase className="w-8 h-8 mb-4" />
                  <h3 className="text-xl mb-2">Post New Job</h3>
                  <p className="text-sm opacity-90 mb-4">Create and publish a new job opening</p>
                  <Button variant="ghost" className="text-white hover:bg-white/20 w-full">
                    Get Started <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Card>

                <Card className="p-6 bg-gradient-to-br from-purple-500 to-pink-600 text-white hover:shadow-xl transition-shadow cursor-pointer"
                  onClick={() => window.location.href = '#/hr/candidates'}>
                  <Users className="w-8 h-8 mb-4" />
                  <h3 className="text-xl mb-2">Review Candidates</h3>
                  <p className="text-sm opacity-90 mb-4">View and manage candidate applications</p>
                  <Button variant="ghost" className="text-white hover:bg-white/20 w-full">
                    View Candidates <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Card>

                <Card className="p-6 bg-gradient-to-br from-orange-500 to-red-600 text-white hover:shadow-xl transition-shadow cursor-pointer"
                  onClick={() => window.location.href = '#/hr/interviews'}>
                  <Calendar className="w-8 h-8 mb-4" />
                  <h3 className="text-xl mb-2">Schedule Interview</h3>
                  <p className="text-sm opacity-90 mb-4">Set up interviews with candidates</p>
                  <Button variant="ghost" className="text-white hover:bg-white/20 w-full">
                    Schedule Now <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Card>
              </div>
            </div>

            {/* Recent Candidates */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl text-gray-900">Recent Applications</h2>
                <Button variant="outline" onClick={() => window.location.href = '#/hr/candidates'}>
                  View All <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
              <Card className="bg-white border-gray-200">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="text-left px-6 py-4 text-sm text-gray-600">Candidate</th>
                        <th className="text-left px-6 py-4 text-sm text-gray-600">Position</th>
                        <th className="text-left px-6 py-4 text-sm text-gray-600">Applied Date</th>
                        <th className="text-left px-6 py-4 text-sm text-gray-600">Status</th>
                        <th className="text-right px-6 py-4 text-sm text-gray-600">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {recentCandidates.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                            No applications yet
                          </td>
                        </tr>
                      ) : (
                        recentCandidates.map((candidate) => (
                          <tr key={candidate.id} className="hover:bg-gray-50">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white">
                                  {candidate.firstName?.[0] || 'C'}
                                </div>
                                <div>
                                  <p className="text-sm text-gray-900">{candidate.firstName} {candidate.lastName}</p>
                                  <p className="text-xs text-gray-500">{candidate.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <p className="text-sm text-gray-900">{candidate.jobTitle}</p>
                              <p className="text-xs text-gray-500">{candidate.department}</p>
                            </td>
                            <td className="px-6 py-4">
                              <p className="text-sm text-gray-600">
                                {new Date(candidate.appliedDate).toLocaleDateString()}
                              </p>
                            </td>
                            <td className="px-6 py-4">
                              <Badge 
                                className={
                                  candidate.status === 'submitted' ? 'bg-blue-100 text-blue-700' :
                                  candidate.status === 'screening' ? 'bg-yellow-100 text-yellow-700' :
                                  candidate.status === 'interview' ? 'bg-purple-100 text-purple-700' :
                                  candidate.status === 'hired' ? 'bg-green-100 text-green-700' :
                                  'bg-gray-100 text-gray-700'
                                }
                              >
                                {candidate.status}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <Button 
                                variant="ghost" 
                                size="sm"
                                onClick={() => window.location.href = `#/hr/candidates/${candidate.id}`}
                              >
                                View Details
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
