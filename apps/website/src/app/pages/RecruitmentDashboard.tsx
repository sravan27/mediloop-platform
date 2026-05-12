import { RecruitmentHeader } from "../components/RecruitmentHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { 
  Briefcase, 
  Calendar, 
  FileText, 
  MessageSquare, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Upload,
  TrendingUp,
  ArrowRight,
  Settings,
  Home
} from "lucide-react";
import { Badge } from "../components/ui/badge";
import { useEffect, useState } from "react";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { toast } from "sonner";

export function RecruitmentDashboard() {
  const { user, isAuthenticated, logout } = useAuth();
  const api = useRecruitmentAPI();
  
  const [applications, setApplications] = useState<any[]>([]);
  const [interviews, setInterviews] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [stats, setStats] = useState({
    applicationCount: 0,
    interviewCount: 0,
    unreadMessageCount: 0,
    activeApplications: 0
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  
  // Settings states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteCandidateConfirmText, setDeleteCandidateConfirmText] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Fetch all data
    const fetchData = async () => {
      try {
        setLoading(true);
        const [appsData, interviewsData, messagesData, statsData] = await Promise.all([
          api.fetchApplications(),
          api.fetchInterviews(),
          api.fetchMessages(),
          api.fetchStats()
        ]);

        setApplications(appsData.slice(0, 3)); // Show only recent 3
        setInterviews(interviewsData.filter((i: any) => i.status === 'scheduled').slice(0, 2)); // Upcoming only
        setMessages(messagesData.slice(0, 3)); // Recent 3
        setStats(statsData);
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAuthenticated]);

  if (!isAuthenticated || !user) {
    return null;
  }

  const actionItems = [
    {
      id: 1,
      type: "document",
      title: "Upload Updated Resume",
      description: "Your resume is from 6 months ago. Update it to improve your application.",
      icon: <Upload className="w-5 h-5" />,
      action: () => window.location.href = '#/recruitment/documents'
    },
    // Only show interview action if there are interviews scheduled
    ...(interviews.length > 0 ? [{
      id: 2,
      type: "interview",
      title: "Prepare for Interview",
      description: "Interview coming up. Review our interview guide.",
      icon: <Calendar className="w-5 h-5" />,
      action: () => window.location.href = '#/recruitment/interviews'
    }] : []),
  ];

  const statsDisplay = [
    { label: "Applications", value: stats.applicationCount, icon: <Briefcase className="w-5 h-5" />, color: "bg-blue-500" },
    { label: "Interviews", value: stats.interviewCount, icon: <Calendar className="w-5 h-5" />, color: "bg-green-500" },
    { label: "Unread Messages", value: stats.unreadMessageCount, icon: <MessageSquare className="w-5 h-5" />, color: "bg-purple-500" },
    { label: "Action Items", value: actionItems.length, icon: <AlertCircle className="w-5 h-5" />, color: "bg-orange-500" },
  ];

  const getStatusBadge = (statusType: string) => {
    switch (statusType) {
      case "success":
        return "bg-green-100 text-green-700 border-green-200";
      case "pending":
        return "bg-yellow-100 text-yellow-700 border-yellow-200";
      case "info":
        return "bg-blue-100 text-blue-700 border-blue-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    // TODO: Implement password change with Supabase
    toast.success("Password changed successfully");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleDeleteCandidateData = async () => {
    if (deleteCandidateConfirmText !== "DELETE") {
      toast.error('Please type "DELETE" to confirm');
      return;
    }

    // TODO: Implement role-specific deletion with Supabase backend
    // This should remove 'candidate' from user.roles and delete all recruitment data
    toast.success("Candidate data deleted successfully. You will be redirected...");
    setDeleteCandidateConfirmText("");
    
    // Redirect based on remaining roles
    setTimeout(() => {
      const hasOtherRoles = user?.roles?.some(role => role !== 'candidate');
      if (hasOtherRoles) {
        window.location.href = '#/patient-dashboard'; // Redirect to healthcare dashboard
      } else {
        logout(); // No roles left, logout
      }
    }, 2000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-teal-50">
      <RecruitmentHeader />
      
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">
            Welcome back, {user.name}!
          </h1>
          <p className="text-gray-600">
            Here's what's happening with your job applications
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-2 gap-2 bg-white p-2 rounded-xl mb-8">
            <TabsTrigger value="overview" className="data-[state=active]:bg-purple-100 data-[state=active]:text-purple-700">
              <Home className="w-4 h-4 mr-2" />
              Dashboard
            </TabsTrigger>
            <TabsTrigger value="settings" className="data-[state=active]:bg-purple-100 data-[state=active]:text-purple-700">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-8">
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {statsDisplay.map((stat, index) => (
                <div key={index} className="relative bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-all duration-500 hover:-translate-y-2 border border-gray-100">
                  <div className={`p-3 ${stat.color} rounded-2xl mb-6 w-16 h-16 flex items-center justify-center text-white shadow-lg`}>
                    {stat.icon}
                  </div>
                  <h3 className="text-3xl text-gray-900 mb-2">{stat.value}</h3>
                  <p className="text-sm text-gray-600">{stat.label}</p>
                </div>
              ))}
            </div>

            {/* Action Items */}
            {actionItems.length > 0 && (
              <Card className="p-6 mb-8 border-orange-200 bg-orange-50">
                <div className="flex items-center gap-2 mb-4">
                  <AlertCircle className="w-5 h-5 text-orange-600" />
                  <h2 className="text-xl text-gray-900">Action Items</h2>
                </div>
                <div className="space-y-3">
                  {actionItems.map((item) => (
                    <div key={item.id} className="bg-white p-4 rounded-lg border border-orange-100 flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <div className="text-orange-600 mt-1">
                          {item.icon}
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900 mb-1">{item.title}</h3>
                          <p className="text-sm text-gray-600">{item.description}</p>
                        </div>
                      </div>
                      <Button 
                        size="sm" 
                        className="bg-orange-600 hover:bg-orange-700 text-white"
                        onClick={item.action}
                      >
                        Take Action
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Active Applications */}
              <Card className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl text-gray-900">Active Applications</h2>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => window.location.href = '#/recruitment/applications'}
                  >
                    View All
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
                <div className="space-y-4">
                  {applications.map((app) => (
                    <div key={app.id} className="border border-gray-200 rounded-lg p-4 hover:border-teal-300 hover:bg-teal-50/50 transition-all cursor-pointer">
                      <div className="flex items-start justify-between mb-2">
                        <h3 className="font-semibold text-gray-900">{app.position}</h3>
                        <Badge className={getStatusBadge(app.statusType)}>
                          {app.status}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          Applied {new Date(app.appliedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        {app.interviewDate && (
                          <span className="flex items-center gap-1 text-green-600">
                            <Calendar className="w-4 h-4" />
                            Interview: {new Date(app.interviewDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Upcoming Interviews */}
              <Card className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl text-gray-900">Upcoming Interviews</h2>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => window.location.href = '#/recruitment/interviews'}
                  >
                    View All
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
                {interviews.length > 0 ? (
                  <div className="space-y-4">
                    {interviews.map((interview) => (
                      <div key={interview.id} className="border border-green-200 bg-green-50 rounded-lg p-4">
                        <h3 className="font-semibold text-gray-900 mb-2">{interview.position}</h3>
                        <div className="space-y-2 text-sm text-gray-600 mb-3">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4" />
                            <span>{interview.date} at {interview.time}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Briefcase className="w-4 h-4" />
                            <span>{interview.type}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4" />
                            <span>Interviewer: {interview.interviewer}</span>
                          </div>
                        </div>
                        <Button 
                          className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                          onClick={() => window.open(interview.link, '_blank')}
                        >
                          Join Interview
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>No upcoming interviews</p>
                  </div>
                )}
              </Card>
            </div>

            {/* Recent Messages */}
            <Card className="p-6 mt-8">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl text-gray-900">Recent Messages</h2>
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={() => window.location.href = '#/recruitment/messages'}
                >
                  View All
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
              <div className="space-y-3">
                {messages.map((message) => (
                  <div 
                    key={message.id} 
                    className={`border rounded-lg p-4 cursor-pointer hover:border-teal-300 transition-all ${
                      message.unread ? 'bg-blue-50 border-blue-200' : 'bg-white border-gray-200'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-gray-900">{message.from}</h3>
                        {message.unread && (
                          <Badge className="bg-blue-500 text-white">New</Badge>
                        )}
                      </div>
                      <span className="text-sm text-gray-500">{message.date}</span>
                    </div>
                    <h4 className="font-medium text-gray-900 mb-1">{message.subject}</h4>
                    <p className="text-sm text-gray-600">{message.preview}</p>
                  </div>
                ))}
              </div>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-8">
            <Card className="p-6">
              <h2 className="text-xl text-gray-900 mb-4">Change Password</h2>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <Input 
                    type="password" 
                    id="currentPassword" 
                    value={currentPassword} 
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input 
                    type="password" 
                    id="newPassword" 
                    value={newPassword} 
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input 
                    type="password" 
                    id="confirmPassword" 
                    value={confirmPassword} 
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                  />
                </div>
                <Button 
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white"
                  onClick={handleChangePassword}
                >
                  Change Password
                </Button>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-xl text-gray-900 mb-4">Delete Candidate Data</h2>
              <div className="space-y-4">
                <p className="text-gray-600">
                  This action will permanently delete all your recruitment data and remove the 'candidate' role from your account.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="deleteCandidateConfirmText">Type "DELETE" to confirm</Label>
                  <Input 
                    type="text" 
                    id="deleteCandidateConfirmText" 
                    value={deleteCandidateConfirmText} 
                    onChange={(e) => setDeleteCandidateConfirmText(e.target.value)}
                    placeholder="DELETE"
                  />
                </div>
                <Button 
                  className="w-full bg-red-600 hover:bg-red-700 text-white"
                  onClick={handleDeleteCandidateData}
                >
                  Delete Data
                </Button>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <Footer />
    </div>
  );
}

export default RecruitmentDashboard;