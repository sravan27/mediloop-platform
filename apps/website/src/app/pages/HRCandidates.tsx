import { HRHeader } from "../components/HRHeader";
import { Footer } from "../components/Footer";
import { useAuth } from "../components/AuthContext";
import { useEffect, useState } from "react";
import { Card } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { 
  Users, 
  Search, 
  Filter,
  Mail,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  MessageSquare
} from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";
import { toast } from "sonner";

export function HRCandidates() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [candidates, setCandidates] = useState<any[]>([]);
  const [filteredCandidates, setFilteredCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const [showInterviewDialog, setShowInterviewDialog] = useState(false);
  const [showMessageDialog, setShowMessageDialog] = useState(false);
  
  // Status update form
  const [newStatus, setNewStatus] = useState("");
  const [feedback, setFeedback] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  
  // Interview form
  const [interviewDate, setInterviewDate] = useState("");
  const [interviewTime, setInterviewTime] = useState("");
  const [interviewType, setInterviewType] = useState("video");
  const [interviewer, setInterviewer] = useState("");
  
  // Message form
  const [message, setMessage] = useState("");
  const [messageSubject, setMessageSubject] = useState("");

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

    fetchCandidates();
  }, [isAuthenticated]);

  useEffect(() => {
    filterCandidates();
  }, [searchTerm, statusFilter, candidates]);

  const fetchCandidates = async () => {
    try {
      setLoading(true);
      const data = await api.fetchCandidates();
      setCandidates(data);
    } catch (error) {
      console.error('Error fetching candidates:', error);
      toast.error('Failed to load candidates');
    } finally {
      setLoading(false);
    }
  };

  const filterCandidates = () => {
    let filtered = [...candidates];
    
    if (searchTerm) {
      filtered = filtered.filter(c => 
        c.firstName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.lastName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.jobTitle?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    if (statusFilter !== 'all') {
      filtered = filtered.filter(c => c.status === statusFilter);
    }
    
    setFilteredCandidates(filtered);
  };

  const handleUpdateStatus = async () => {
    if (!selectedCandidate || !newStatus) return;
    
    try {
      await api.updateCandidateStatus(selectedCandidate.id, newStatus, feedback, nextSteps);
      toast.success('Candidate status updated');
      setShowStatusDialog(false);
      fetchCandidates();
      setNewStatus("");
      setFeedback("");
      setNextSteps("");
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Failed to update status');
    }
  };

  const handleScheduleInterview = async () => {
    if (!selectedCandidate || !interviewDate || !interviewTime) {
      toast.error('Please fill all required fields');
      return;
    }
    
    try {
      await api.createInterview(selectedCandidate.id, {
        date: `${interviewDate}T${interviewTime}`,
        type: interviewType,
        interviewer,
        position: selectedCandidate.jobTitle
      });
      toast.success('Interview scheduled successfully');
      setShowInterviewDialog(false);
      setInterviewDate("");
      setInterviewTime("");
      setInterviewer("");
    } catch (error) {
      console.error('Error scheduling interview:', error);
      toast.error('Failed to schedule interview');
    }
  };

  const handleSendMessage = async () => {
    if (!selectedCandidate || !message) {
      toast.error('Please enter a message');
      return;
    }
    
    try {
      await api.sendMessage(selectedCandidate.id, message, messageSubject);
      toast.success('Message sent successfully');
      setShowMessageDialog(false);
      setMessage("");
      setMessageSubject("");
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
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
          <h1 className="text-4xl text-gray-900 mb-2">Candidates</h1>
          <p className="text-lg text-gray-600">
            Manage and review all candidate applications
          </p>
        </div>

        {/* Filters and Search */}
        <Card className="p-6 mb-8 bg-white border-gray-200">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <Input
                placeholder="Search candidates..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full md:w-[200px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="screening">Screening</SelectItem>
                <SelectItem value="interview">Interview</SelectItem>
                <SelectItem value="offer">Offer</SelectItem>
                <SelectItem value="hired">Hired</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Card>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : (
          <Card className="bg-white border-gray-200">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Candidate</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Position</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Applied</th>
                    <th className="text-left px-6 py-4 text-sm text-gray-600">Status</th>
                    <th className="text-right px-6 py-4 text-sm text-gray-600">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredCandidates.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                        No candidates found
                      </td>
                    </tr>
                  ) : (
                    filteredCandidates.map((candidate) => (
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
                              candidate.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              'bg-gray-100 text-gray-700'
                            }
                          >
                            {candidate.status}
                          </Badge>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setSelectedCandidate(candidate);
                                setShowStatusDialog(true);
                              }}
                            >
                              <CheckCircle className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setSelectedCandidate(candidate);
                                setShowInterviewDialog(true);
                              }}
                            >
                              <Calendar className="w-4 h-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm"
                              onClick={() => {
                                setSelectedCandidate(candidate);
                                setShowMessageDialog(true);
                              }}
                            >
                              <MessageSquare className="w-4 h-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </main>

      {/* Update Status Dialog */}
      <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Candidate Status</DialogTitle>
            <DialogDescription>
              Update the status for {selectedCandidate?.firstName} {selectedCandidate?.lastName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>New Status</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="screening">Screening</SelectItem>
                  <SelectItem value="interview">Interview</SelectItem>
                  <SelectItem value="offer">Offer</SelectItem>
                  <SelectItem value="hired">Hired</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Feedback</Label>
              <Textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Enter feedback for the candidate..."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Next Steps</Label>
              <Input
                value={nextSteps}
                onChange={(e) => setNextSteps(e.target.value)}
                placeholder="e.g., Schedule technical interview"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowStatusDialog(false)}>Cancel</Button>
            <Button onClick={handleUpdateStatus} className="bg-teal-600 hover:bg-teal-700">
              Update Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Schedule Interview Dialog */}
      <Dialog open={showInterviewDialog} onOpenChange={setShowInterviewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Schedule Interview</DialogTitle>
            <DialogDescription>
              Schedule an interview with {selectedCandidate?.firstName} {selectedCandidate?.lastName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Date</Label>
                <Input
                  type="date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Time</Label>
                <Input
                  type="time"
                  value={interviewTime}
                  onChange={(e) => setInterviewTime(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Interview Type</Label>
              <Select value={interviewType} onValueChange={setInterviewType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="video">Video Call</SelectItem>
                  <SelectItem value="phone">Phone Call</SelectItem>
                  <SelectItem value="in-person">In-Person</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Interviewer</Label>
              <Input
                value={interviewer}
                onChange={(e) => setInterviewer(e.target.value)}
                placeholder="Enter interviewer name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowInterviewDialog(false)}>Cancel</Button>
            <Button onClick={handleScheduleInterview} className="bg-teal-600 hover:bg-teal-700">
              Schedule Interview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send Message Dialog */}
      <Dialog open={showMessageDialog} onOpenChange={setShowMessageDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Message</DialogTitle>
            <DialogDescription>
              Send a message to {selectedCandidate?.firstName} {selectedCandidate?.lastName}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Subject</Label>
              <Input
                value={messageSubject}
                onChange={(e) => setMessageSubject(e.target.value)}
                placeholder="Message subject"
              />
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message..."
                rows={5}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowMessageDialog(false)}>Cancel</Button>
            <Button onClick={handleSendMessage} className="bg-teal-600 hover:bg-teal-700">
              Send Message
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
