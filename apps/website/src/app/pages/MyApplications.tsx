import { RecruitmentHeader } from "../components/RecruitmentHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { 
  Briefcase, 
  Calendar, 
  Clock, 
  MapPin,
  Eye,
  Download,
  ExternalLink,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2
} from "lucide-react";
import { useEffect, useState } from "react";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";
import { InterviewBookingDialog } from "../components/InterviewBookingDialog";

export function MyApplications() {
  const { user, isAuthenticated } = useAuth();
  const api = useRecruitmentAPI();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<any>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Fetch applications
    fetchData();
  }, [isAuthenticated]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const data = await api.fetchApplications();
      setApplications(data);
    } catch (error) {
      console.error('Error fetching applications:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleBookInterview = (app: any) => {
    setSelectedApplication(app);
    setBookingDialogOpen(true);
  };

  const handleInterviewBooked = () => {
    fetchData(); // Refresh applications
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  // Separate active and past applications
  const activeApplications = applications.filter(app => 
    ['submitted', 'review', 'interview'].includes(app.statusType)
  );
  const pastApplications = applications.filter(app => 
    ['rejected', 'withdrawn', 'offer'].includes(app.statusType)
  );

  const getStatusBadge = (statusType: string) => {
    switch (statusType) {
      case "interview":
        return { className: "bg-green-100 text-green-700 border-green-200", icon: <Calendar className="w-3 h-3" /> };
      case "review":
        return { className: "bg-yellow-100 text-yellow-700 border-yellow-200", icon: <Loader2 className="w-3 h-3 animate-spin" /> };
      case "submitted":
        return { className: "bg-blue-100 text-blue-700 border-blue-200", icon: <CheckCircle2 className="w-3 h-3" /> };
      case "rejected":
        return { className: "bg-red-100 text-red-700 border-red-200", icon: <XCircle className="w-3 h-3" /> };
      case "withdrawn":
        return { className: "bg-gray-100 text-gray-700 border-gray-200", icon: <AlertCircle className="w-3 h-3" /> };
      default:
        return { className: "bg-gray-100 text-gray-700 border-gray-200", icon: <AlertCircle className="w-3 h-3" /> };
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-teal-50">
      <RecruitmentHeader />
      
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">
            My Applications
          </h1>
          <p className="text-gray-600">
            Track the status of all your job applications
          </p>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="active" className="w-full">
          <TabsList className="mb-8">
            <TabsTrigger value="active">
              Active Applications ({activeApplications.length})
            </TabsTrigger>
            <TabsTrigger value="history">
              Application History ({pastApplications.length})
            </TabsTrigger>
          </TabsList>

          {/* Active Applications */}
          <TabsContent value="active">
            <div className="space-y-6">
              {activeApplications.map((app) => {
                const badge = getStatusBadge(app.statusType);
                return (
                  <Card key={app.id} className="p-6 hover:shadow-lg transition-shadow">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h2 className="text-2xl text-gray-900">{app.position}</h2>
                          <Badge className={badge.className}>
                            <span className="flex items-center gap-1">
                              {badge.icon}
                              {app.status}
                            </span>
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          <span className="flex items-center gap-1">
                            <Briefcase className="w-4 h-4" />
                            {app.department}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {app.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            {app.type}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm">
                          <Eye className="w-4 h-4 mr-2" />
                          View Application
                        </Button>
                        <Button variant="outline" size="sm">
                          <Download className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Timeline */}
                    <div className="border-t border-gray-200 pt-4">
                      <h3 className="text-sm font-semibold text-gray-700 mb-4">Application Timeline</h3>
                      <div className="relative">
                        <div className="absolute left-4 top-2 bottom-2 w-0.5 bg-gray-200"></div>
                        <div className="space-y-4">
                          {app.timeline.map((stage, index) => (
                            <div key={index} className="relative flex items-start gap-4 pl-0">
                              <div className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center ${
                                stage.completed 
                                  ? 'bg-green-500 text-white' 
                                  : stage.upcoming 
                                  ? 'bg-blue-500 text-white animate-pulse' 
                                  : 'bg-gray-200 text-gray-500'
                              }`}>
                                {stage.completed ? (
                                  <CheckCircle2 className="w-4 h-4" />
                                ) : stage.upcoming ? (
                                  <Clock className="w-4 h-4" />
                                ) : (
                                  <div className="w-2 h-2 rounded-full bg-gray-400" />
                                )}
                              </div>
                              <div className="flex-1 pt-0.5">
                                <div className="flex items-center justify-between">
                                  <span className={`font-medium ${
                                    stage.completed ? 'text-gray-900' : 'text-gray-500'
                                  }`}>
                                    {stage.stage}
                                  </span>
                                  {stage.date && (
                                    <span className="text-sm text-gray-500">
                                      {new Date(stage.date).toLocaleDateString('en-US', { 
                                        month: 'short', 
                                        day: 'numeric',
                                        year: 'numeric'
                                      })}
                                    </span>
                                  )}
                                </div>
                                {stage.upcoming && (
                                  <p className="text-sm text-blue-600 mt-1">Scheduled for {stage.date}</p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t border-gray-200 mt-4 pt-4 flex items-center justify-between text-sm text-gray-600">
                      <div className="flex items-center gap-4">
                        <span>Applied: {new Date(app.appliedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span>Last Updated: {new Date(app.lastUpdate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {/* Show Book Interview button if status is submitted or review */}
                        {(app.statusType === 'submitted' || app.statusType === 'review') && !app.interviewDate && (
                          <Button 
                            size="sm"
                            className="bg-teal-600 hover:bg-teal-700 text-white"
                            onClick={() => handleBookInterview(app)}
                          >
                            <Calendar className="w-4 h-4 mr-2" />
                            Book Interview
                          </Button>
                        )}
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => window.location.href = `#/careers/${app.id}`}
                        >
                          View Job Posting
                          <ExternalLink className="w-3 h-3 ml-1" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* Application History */}
          <TabsContent value="history">
            <div className="space-y-4">
              {pastApplications.map((app) => {
                const badge = getStatusBadge(app.statusType);
                return (
                  <Card key={app.id} className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h2 className="text-xl text-gray-900">{app.position}</h2>
                          <Badge className={badge.className}>
                            <span className="flex items-center gap-1">
                              {badge.icon}
                              {app.status}
                            </span>
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          <span className="flex items-center gap-1">
                            <Briefcase className="w-4 h-4" />
                            {app.department}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {app.location}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            {app.type}
                          </span>
                        </div>
                        <div className="mt-3 text-sm text-gray-600">
                          Applied: {new Date(app.appliedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • 
                          Last Updated: {new Date(app.lastUpdate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm">
                          <Eye className="w-4 h-4 mr-2" />
                          View Details
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </main>

      {/* Interview Booking Dialog */}
      {selectedApplication && (
        <InterviewBookingDialog
          open={bookingDialogOpen}
          onOpenChange={setBookingDialogOpen}
          application={selectedApplication}
          onBooked={handleInterviewBooked}
        />
      )}

      <Footer />
    </div>
  );
}

export default MyApplications;