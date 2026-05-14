import { RecruitmentHeader } from "../components/RecruitmentHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Calendar } from "../components/ui/calendar";
import { 
  Calendar as CalendarIcon, 
  Clock, 
  Video,
  MapPin,
  User,
  FileText,
  Download,
  ExternalLink,
  CheckCircle2,
  Bell
} from "lucide-react";
import { useEffect, useState } from "react";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";

export function InterviewSchedule() {
  const { user, isAuthenticated } = useAuth();
  const api = useRecruitmentAPI();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [interviews, setInterviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      window.location.href = '#/login';
      return;
    }

    // Fetch interviews
    const fetchData = async () => {
      try {
        setLoading(true);
        const data = await api.fetchInterviews();
        setInterviews(data);
      } catch (error) {
        console.error('Error fetching interviews:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAuthenticated]);

  if (!isAuthenticated || !user) {
    return null;
  }

  // Separate upcoming and past interviews
  const now = new Date();
  const upcomingInterviews = interviews.filter(interview => 
    interview.status === 'scheduled' && new Date(interview.date) > now
  );
  const pastInterviews = interviews.filter(interview => 
    interview.status === 'completed' || new Date(interview.date) <= now
  );

  const interviewDates = upcomingInterviews.map(interview => new Date(interview.date));

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-teal-50">
      <RecruitmentHeader />
      
      <main className="max-w-7xl mx-auto px-6 lg:px-8 py-12">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl text-gray-900 mb-2">
            Interview Schedule
          </h1>
          <p className="text-gray-600">
            Manage your upcoming and past interviews
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Calendar Sidebar */}
          <div className="lg:col-span-1">
            <Card className="p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Calendar</h2>
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                className="rounded-md border"
                modifiers={{
                  interview: interviewDates
                }}
                modifiersStyles={{
                  interview: {
                    backgroundColor: '#0d9488',
                    color: 'white',
                    fontWeight: 'bold'
                  }
                }}
              />
              <div className="mt-4 p-3 bg-teal-50 rounded-lg border border-teal-200">
                <div className="flex items-center gap-2 text-sm">
                  <div className="w-4 h-4 rounded bg-teal-600"></div>
                  <span className="text-gray-700">Interview scheduled</span>
                </div>
              </div>
            </Card>

            {/* Quick Tips */}
            <Card className="p-6 mt-6">
              <h3 className="font-semibold text-gray-900 mb-3">Interview Tips</h3>
              <ul className="space-y-2 text-sm text-gray-600">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 text-teal-600 flex-shrink-0" />
                  <span>Test your video and audio 10 minutes before</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 text-teal-600 flex-shrink-0" />
                  <span>Research the company and role thoroughly</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 text-teal-600 flex-shrink-0" />
                  <span>Prepare questions to ask the interviewer</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 mt-0.5 text-teal-600 flex-shrink-0" />
                  <span>Have examples ready using the STAR method</span>
                </li>
              </ul>
            </Card>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Upcoming Interviews */}
            <div>
              <h2 className="text-xl text-gray-900 mb-4">Upcoming Interviews</h2>
              <div className="space-y-6">
                {upcomingInterviews.map((interview) => (
                  <Card key={interview.id} className="p-6 border-teal-200">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="text-xl text-gray-900 mb-1">{interview.position}</h3>
                        <p className="text-sm text-gray-600">{interview.type}</p>
                      </div>
                      <Badge className={
                        interview.status === 'confirmed' 
                          ? 'bg-green-100 text-green-700 border-green-200'
                          : 'bg-yellow-100 text-yellow-700 border-yellow-200'
                      }>
                        {interview.status === 'confirmed' ? 'Confirmed' : 'Pending Confirmation'}
                      </Badge>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                      <div className="flex items-start gap-3">
                        <CalendarIcon className="w-5 h-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-600">Date & Time</p>
                          <p className="font-medium text-gray-900">{interview.date}</p>
                          <p className="text-sm text-gray-700">{interview.time}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <Video className="w-5 h-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-600">Format</p>
                          <p className="font-medium text-gray-900">{interview.format}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <User className="w-5 h-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-600">Interviewer</p>
                          <p className="font-medium text-gray-900">{interview.interviewer}</p>
                          <p className="text-sm text-gray-600">{interview.interviewerTitle}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <MapPin className="w-5 h-5 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-600">Location</p>
                          <p className="font-medium text-gray-900">{interview.location}</p>
                        </div>
                      </div>
                    </div>

                    {/* Notes */}
                    {interview.notes && (
                      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                        <p className="text-sm font-medium text-blue-900 mb-1">Interview Notes</p>
                        <p className="text-sm text-blue-800">{interview.notes}</p>
                      </div>
                    )}

                    {/* Documents */}
                    {interview.documents && (
                      <div className="mb-4">
                        <p className="text-sm font-medium text-gray-700 mb-2">Interview Materials</p>
                        <div className="flex flex-wrap gap-2">
                          {interview.documents.map((doc, index) => (
                            <Button key={index} variant="outline" size="sm">
                              <Download className="w-3 h-3 mr-1" />
                              {doc.name}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-3">
                      {interview.link && (
                        <Button 
                          className="bg-teal-600 hover:bg-teal-700 text-white"
                          onClick={() => window.open(interview.link, '_blank')}
                        >
                          <Video className="w-4 h-4 mr-2" />
                          Join Interview
                        </Button>
                      )}
                      <Button variant="outline">
                        <Bell className="w-4 h-4 mr-2" />
                        Set Reminder
                      </Button>
                      <Button variant="outline">
                        <CalendarIcon className="w-4 h-4 mr-2" />
                        Add to Calendar
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            {/* Past Interviews */}
            <div>
              <h2 className="text-xl text-gray-900 mb-4">Past Interviews</h2>
              <div className="space-y-4">
                {pastInterviews.map((interview) => (
                  <Card key={interview.id} className="p-6">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="text-lg text-gray-900 mb-1">{interview.position}</h3>
                        <p className="text-sm text-gray-600">{interview.type}</p>
                      </div>
                      <Badge className="bg-gray-100 text-gray-700 border-gray-200">
                        Completed
                      </Badge>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-gray-600 mb-3">
                      <span className="flex items-center gap-1">
                        <CalendarIcon className="w-4 h-4" />
                        {interview.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        {interview.time}
                      </span>
                      <span className="flex items-center gap-1">
                        <User className="w-4 h-4" />
                        {interview.interviewer}
                      </span>
                    </div>

                    {interview.feedback && (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                        <p className="text-sm font-medium text-green-900 mb-1">Feedback</p>
                        <p className="text-sm text-green-800">{interview.feedback}</p>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default InterviewSchedule;