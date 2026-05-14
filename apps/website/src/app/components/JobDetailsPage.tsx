import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { AuthDialog } from "./AuthDialog";
import { fetchJobById, type Job } from "../utils/api/jobsAPI";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { Separator } from "./ui/separator";
import {
  MapPin,
  Clock,
  DollarSign,
  Building2,
  Users,
  ArrowLeft,
  ArrowRight,
  Share2,
  Heart,
  Bookmark,
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  AlertCircle,
  MoreHorizontal,
  Linkedin,
  Twitter,
  Mail,
} from "lucide-react";
import { toast } from "sonner";

export function JobDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [job, setJob] = useState<Job | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  // Fetch job details
  useEffect(() => {
    const abortController = new AbortController();
    
    const fetchJob = async () => {
      if (!id) return;
      
      try {
        setIsLoading(true);
        const response = await fetchJobById(id, abortController.signal);
        
        // Check if aborted
        if (abortController.signal.aborted) {
          return;
        }
        
        if (response.success && response.job) {
          setJob(response.job);
        } else {
          // Don't show error if aborted
          if (response.error === 'Request aborted') {
            return;
          }
          
          console.error('Failed to fetch job:', response.error);
          toast.error('Failed to load job details. Please try again.');
          navigate('/careers');
        }
      } catch (error) {
        // Don't show error if aborted
        if (abortController.signal.aborted) {
          return;
        }
        
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }
        
        console.error('Error fetching job:', error);
        toast.error('Failed to load job details. Please try again.');
        navigate('/careers');
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchJob();
    
    // Cleanup
    return () => {
      abortController.abort();
    };
  }, [id, navigate]);

  const handleApplyClick = () => {
    // Navigate to application page
    navigate(`/jobs/${id}/apply`);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-3xl text-gray-900 mb-4">Loading Job Details</h1>
          <p className="text-gray-600 mb-6">Please wait while we load the job details.</p>
          <Button
            onClick={() => navigate("/careers")}
            className="bg-teal-600 hover:bg-teal-700 text-white"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Careers
          </Button>
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-3xl text-gray-900 mb-4">Job Not Found</h1>
          <p className="text-gray-600 mb-6">The position you're looking for doesn't exist or has been filled.</p>
          <Button
            onClick={() => navigate("/careers")}
            className="bg-teal-600 hover:bg-teal-700 text-white"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Careers
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-gray-50 to-white">
      {/* Header Navigation */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            onClick={() => navigate("/careers")}
            className="text-teal-600 hover:text-teal-700 hover:bg-teal-50"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Careers
          </Button>
        </div>
      </div>

      {/* Job Header */}
      <div className="bg-gradient-to-br from-teal-50 via-cyan-50 to-blue-50 border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="mb-6">
            <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100 mb-4">
              {job.department}
            </Badge>
            <h1 className="text-4xl sm:text-5xl text-gray-900 mb-4">
              {job.title}
            </h1>
            <p className="text-xl text-gray-600 mb-6">
              {job.description}
            </p>
          </div>

          <div className="flex flex-wrap gap-4 text-gray-700">
            <div className="flex items-center gap-2">
              <MapPin className="w-5 h-5 text-teal-600" />
              <span>{job.location}</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-teal-600" />
              <span>{job.type}</span>
            </div>
            <div className="flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-teal-600" />
              <span>{job.salary}</span>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-teal-600" />
              <span>{job.department}</span>
            </div>
          </div>

          <div className="flex gap-3 mt-8">
            <Button
              onClick={handleApplyClick}
              className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 text-lg"
            >
              Apply Now
            </Button>
            <Button variant="outline" className="border-teal-600 text-teal-600 hover:bg-teal-50 px-6">
              <BookmarkPlus className="w-4 h-4 mr-2" />
              Save Job
            </Button>
            <Button variant="outline" className="border-gray-300 hover:bg-gray-50 px-6">
              <Share2 className="w-4 h-4 mr-2" />
              Share
            </Button>
          </div>
        </div>
      </div>

      {/* Job Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* About the Role */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">About the Role</h2>
              <div className="space-y-4">
                {job.aboutRole && Array.isArray(job.aboutRole) ? job.aboutRole.map((paragraph, index) => (
                  <p key={index} className="text-gray-700 leading-relaxed">
                    {paragraph}
                  </p>
                )) : (
                  <p className="text-gray-700 leading-relaxed">
                    {job.description || 'No description available.'}
                  </p>
                )}
              </div>
            </section>

            <Separator />

            {/* Key Responsibilities */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">Key Responsibilities</h2>
              <ul className="space-y-3">
                {job.responsibilities && Array.isArray(job.responsibilities) ? job.responsibilities.map((item, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{item}</span>
                  </li>
                )) : (
                  <li className="text-gray-700">No responsibilities listed.</li>
                )}
              </ul>
            </section>

            <Separator />

            {/* Requirements */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">Requirements</h2>
              <ul className="space-y-3">
                {job.requirements && Array.isArray(job.requirements) && job.requirements.length > 0 ? job.requirements.map((item, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                    <span className="text-gray-700">{item}</span>
                  </li>
                )) : (
                  <li className="text-gray-700">No requirements listed.</li>
                )}
              </ul>
            </section>

            <Separator />

            {/* Nice to Have */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">Nice to Have</h2>
              <ul className="space-y-3">
                {job.niceToHave && Array.isArray(job.niceToHave) && job.niceToHave.length > 0 ? job.niceToHave.map((item, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="w-5 h-5 flex-shrink-0 mt-0.5">
                      <div className="w-2 h-2 rounded-full bg-gray-400 mt-1.5 ml-1.5" />
                    </div>
                    <span className="text-gray-600">{item}</span>
                  </li>
                )) : (
                  <li className="text-gray-700">No additional preferences listed.</li>
                )}
              </ul>
            </section>

            <Separator />

            {/* Benefits */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">Benefits & Perks</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {job.benefits && Array.isArray(job.benefits) && job.benefits.length > 0 ? job.benefits.map((benefit, index) => (
                  <div key={index} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-600 flex-shrink-0 mt-1" />
                    <span className="text-sm text-gray-700">{benefit}</span>
                  </div>
                )) : (
                  <div className="text-gray-700">Benefits information coming soon.</div>
                )}
              </div>
            </section>

            <Separator />

            {/* Hiring Process */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">Our Hiring Process</h2>
              <div className="space-y-4">
                {job.hiringProcess && Array.isArray(job.hiringProcess) && job.hiringProcess.length > 0 ? job.hiringProcess.map((step, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center">
                        {index + 1}
                      </div>
                    </div>
                    <div className="flex-1 pt-1">
                      <p className="text-gray-700">{step}</p>
                    </div>
                  </div>
                )) : (
                  <p className="text-gray-700">Our hiring process information will be shared with applicants.</p>
                )}
              </div>
            </section>

            <Separator />

            {/* Team Info */}
            <section>
              <h2 className="text-2xl text-gray-900 mb-4">About the Team</h2>
              <p className="text-gray-700 leading-relaxed">
                {job.teamInfo || 'Information about our team will be shared during the interview process.'}
              </p>
            </section>

            {/* Apply CTA */}
            <Card className="rounded-3xl border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 p-8">
              <div className="text-center">
                <h3 className="text-2xl text-gray-900 mb-3">Ready to Make an Impact?</h3>
                <p className="text-gray-600 mb-6">
                  Join us in transforming healthcare delivery across Europe
                </p>
                <Button
                  onClick={handleApplyClick}
                  className="bg-teal-600 hover:bg-teal-700 text-white px-8 py-6 text-lg"
                >
                  Apply for this Position
                </Button>
                <p className="text-sm text-gray-500 mt-4">
                  We review applications on a rolling basis
                </p>
              </div>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            <div className="sticky top-24 space-y-6">
              {/* Quick Apply */}
              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="text-lg text-gray-900 mb-4">Quick Apply</h3>
                <Button
                  onClick={handleApplyClick}
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white mb-3"
                >
                  Apply Now
                </Button>
                <Button variant="outline" className="w-full border-gray-300 hover:bg-gray-50">
                  <BookmarkPlus className="w-4 h-4 mr-2" />
                  Save for Later
                </Button>
              </Card>

              {/* Job Details */}
              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="text-lg text-gray-900 mb-4">Job Details</h3>
                <div className="space-y-4">
                  <div>
                    <div className="text-sm text-gray-500 mb-1">Location</div>
                    <div className="text-gray-900">{job.location}</div>
                  </div>
                  <Separator />
                  <div>
                    <div className="text-sm text-gray-500 mb-1">Job Type</div>
                    <div className="text-gray-900">{job.type}</div>
                  </div>
                  <Separator />
                  <div>
                    <div className="text-sm text-gray-500 mb-1">Department</div>
                    <div className="text-gray-900">{job.department}</div>
                  </div>
                  <Separator />
                  <div>
                    <div className="text-sm text-gray-500 mb-1">Salary Range</div>
                    <div className="text-gray-900">{job.salary}</div>
                  </div>
                </div>
              </Card>

              {/* Share Job */}
              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="text-lg text-gray-900 mb-4">Share this Job</h3>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1">
                    <Linkedin className="w-4 h-4 mr-2" />
                    LinkedIn
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1">
                    <Twitter className="w-4 h-4 mr-2" />
                    Twitter
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1">
                    <Mail className="w-4 h-4 mr-2" />
                    Email
                  </Button>
                </div>
              </Card>

              {/* Contact */}
              <Card className="rounded-3xl border-gray-200 p-6">
                <h3 className="text-lg text-gray-900 mb-3">Questions?</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Have questions about this role? Our recruiting team is here to help.
                </p>
                <Button variant="outline" className="w-full border-teal-600 text-teal-600 hover:bg-teal-50">
                  Contact Recruiting
                </Button>
              </Card>
            </div>
          </div>
        </div>
      </div>

      {/* Auth Dialog */}
      <AuthDialog
        open={isAuthDialogOpen}
        onOpenChange={setIsAuthDialogOpen}
        title="Sign in to apply"
        description="Create an account or sign in to apply for this position"
      />
    </div>
  );
}