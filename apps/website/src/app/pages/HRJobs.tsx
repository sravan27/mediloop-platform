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
  Briefcase, 
  Plus,
  Edit,
  Eye,
  Send,
  Trash2
} from "lucide-react";
import { useHRAPI } from "../hooks/useHRAPI";
import { toast } from "sonner";

export function HRJobs() {
  const { user, isAuthenticated } = useAuth();
  const api = useHRAPI();
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  
  // Job form
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [location, setLocation] = useState("");
  const [type, setType] = useState("full-time");
  const [description, setDescription] = useState("");
  const [requirements, setRequirements] = useState("");
  const [salary, setSalary] = useState("");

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

    fetchJobs();
  }, [isAuthenticated]);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const data = await api.fetchJobs();
      setJobs(data);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      toast.error('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateJob = async () => {
    if (!title || !department || !location) {
      toast.error('Please fill all required fields');
      return;
    }
    
    try {
      await api.createJob({
        title,
        department,
        location,
        type,
        description,
        requirements: requirements.split('\n').filter(r => r.trim()),
        salary
      });
      
      toast.success('Job created successfully');
      setShowCreateDialog(false);
      fetchJobs();
      
      // Reset form
      setTitle("");
      setDepartment("");
      setLocation("");
      setType("full-time");
      setDescription("");
      setRequirements("");
      setSalary("");
    } catch (error) {
      console.error('Error creating job:', error);
      toast.error('Failed to create job');
    }
  };

  const handlePublishJob = async (jobId: string) => {
    try {
      await api.publishJob(jobId);
      toast.success('Job published successfully');
      fetchJobs();
    } catch (error) {
      console.error('Error publishing job:', error);
      toast.error('Failed to publish job');
    }
  };

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-gray-50 via-teal-50/30 to-blue-50/30">
      <HRHeader />

      <main className="flex-1 max-w-[1400px] mx-auto w-full px-4 lg:px-6 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl text-gray-900 mb-2">Job Postings</h1>
            <p className="text-lg text-gray-600">
              Create and manage job advertisements
            </p>
          </div>
          <Button 
            onClick={() => setShowCreateDialog(true)}
            className="bg-teal-600 hover:bg-teal-700"
          >
            <Plus className="w-4 h-4 mr-2" />
            Create Job
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600"></div>
          </div>
        ) : jobs.length === 0 ? (
          <Card className="p-12 text-center bg-white border-gray-200">
            <Briefcase className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">No jobs yet</h3>
            <p className="text-gray-600 mb-6">Create your first job posting to start attracting candidates</p>
            <Button 
              onClick={() => setShowCreateDialog(true)}
              className="bg-teal-600 hover:bg-teal-700"
            >
              <Plus className="w-4 h-4 mr-2" />
              Create Your First Job
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jobs.map((job) => (
              <Card key={job.id} className="p-6 bg-white border-gray-200 hover:shadow-lg transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg text-gray-900 mb-2">{job.title}</h3>
                    <p className="text-sm text-gray-600">{job.department}</p>
                  </div>
                  <Badge 
                    className={
                      job.status === 'published' ? 'bg-green-100 text-green-700' :
                      'bg-gray-100 text-gray-700'
                    }
                  >
                    {job.status}
                  </Badge>
                </div>
                
                <div className="space-y-2 mb-4">
                  <p className="text-sm text-gray-600">📍 {job.location}</p>
                  <p className="text-sm text-gray-600">💼 {job.type}</p>
                  {job.salary && <p className="text-sm text-gray-600">💰 {job.salary}</p>}
                  {job.applicants !== undefined && (
                    <p className="text-sm text-teal-600">{job.applicants} applicants</p>
                  )}
                </div>
                
                <div className="flex gap-2">
                  {job.status === 'draft' && (
                    <Button 
                      size="sm" 
                      className="flex-1 bg-teal-600 hover:bg-teal-700"
                      onClick={() => handlePublishJob(job.id)}
                    >
                      <Send className="w-4 h-4 mr-1" />
                      Publish
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="flex-1">
                    <Edit className="w-4 h-4 mr-1" />
                    Edit
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Create Job Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Job</DialogTitle>
            <DialogDescription>
              Create a new job posting to attract candidates
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Job Title *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Senior Full Stack Developer"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Department *</Label>
                <Input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g., Engineering"
                />
              </div>
              <div className="space-y-2">
                <Label>Location *</Label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Luxembourg City"
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Employment Type</Label>
                <Select value={type} onValueChange={setType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full-time">Full-time</SelectItem>
                    <SelectItem value="part-time">Part-time</SelectItem>
                    <SelectItem value="contract">Contract</SelectItem>
                    <SelectItem value="internship">Internship</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Salary Range</Label>
                <Input
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                  placeholder="e.g., €70,000 - €90,000"
                />
              </div>
            </div>
            
            <div className="space-y-2">
              <Label>Job Description</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the role, responsibilities, and what makes it exciting..."
                rows={4}
              />
            </div>
            
            <div className="space-y-2">
              <Label>Requirements (one per line)</Label>
              <Textarea
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="5+ years experience&#10;React, Node.js expertise&#10;Healthcare experience preferred"
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
            <Button onClick={handleCreateJob} className="bg-teal-600 hover:bg-teal-700">
              Create Job
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Footer />
    </div>
  );
}
