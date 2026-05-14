import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { fetchJobById } from "../utils/api/jobsAPI";
import recruiterImage from "figma:asset/00c4057f10220df4691870932530c194f20acf51.png";
import { toast } from "sonner";
import { JobApplicationForm } from "./JobApplicationForm";
import { Button } from "./ui/button";
import { ArrowLeft, CheckCircle } from "lucide-react";

export function JobApplicationPage() {
  const { id } = useParams<{ id: string }>();  // ✅ Changed from jobId to id to match route
  const navigate = useNavigate();
  const [jobTitle, setJobTitle] = useState("Position");
  const [isLoading, setIsLoading] = useState(true);

  // CRITICAL: Block rendering if ID is invalid
  if (!id || id === '0' || id.trim() === '') {
    console.error('❌ BLOCKED: Invalid job ID:', id);
    toast.error('Invalid job ID. Redirecting to careers page...');
    navigate('/careers', { replace: true });
    return null;  // Prevent any rendering
  }

  // Validate that we have a job ID
  useEffect(() => {
    if (!id || id === '0') {
      console.error('❌ No valid job ID found in URL');
      toast.error('Invalid job ID');
      navigate('/careers');
    }
  }, [id, navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Fetch job title
  useEffect(() => {
    const fetchJob = async () => {
      if (!id) return;  // ✅ Changed from jobId to id
      
      console.log('🔍 JobApplicationPage: Fetching job with id:', id);
      
      try {
        setIsLoading(true);
        const response = await fetchJobById(id);  // ✅ Changed from jobId to id
        if (response.success && response.job) {
          setJobTitle(response.job.title);
          console.log('✅ JobApplicationPage: Loaded job:', { id, title: response.job.title });
        }
      } catch (error) {
        console.error('Error fetching job:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchJob();
  }, [id]);  // ✅ Changed from jobId to id

  const handleClose = () => {
    navigate(`/jobs/${id}`);  // ✅ Fixed: was /careers/${jobId}, now /jobs/${id}
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-teal-50/30 to-cyan-50/30">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <Button
            variant="ghost"
            onClick={handleClose}
            className="mb-4 hover:bg-gray-100 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Job Details
          </Button>
          <div>
            <h1 className="text-3xl text-gray-900">Apply for {jobTitle}</h1>
            <p className="text-gray-600 mt-2">
              Join the Mediloop team and help transform healthcare delivery
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Unified Card */}
        <div className="bg-white rounded-3xl shadow-lg overflow-hidden">
          <div className="grid lg:grid-cols-[400px_1fr]">
            {/* Left Side - Image & Benefits */}
            <div className="hidden lg:flex lg:flex-col bg-gradient-to-br from-teal-50/30 to-cyan-50/30 border-r border-gray-100">
              <div className="overflow-hidden">
                <img
                  src={recruiterImage}
                  alt="Join our team at Mediloop"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="p-6 flex-1">
                <h3 className="text-lg text-gray-900 mb-3">Why Join Mediloop?</h3>
                <div className="space-y-2.5">
                  {[
                    "Make a real impact on healthcare delivery across Europe",
                    "Work with cutting-edge technology and innovative solutions",
                    "Collaborative, inclusive, and mission-driven culture",
                    "Competitive compensation and comprehensive benefits",
                    "Professional growth and development opportunities"
                  ].map((benefit, index) => (
                    <div key={index} className="flex items-start gap-2.5">
                      <div className="flex-shrink-0 w-4 h-4 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full flex items-center justify-center mt-0.5">
                        <CheckCircle className="w-2.5 h-2.5 text-white" />
                      </div>
                      <p className="text-sm text-gray-600 leading-snug">{benefit}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Side - Application Form */}
            <div className="p-8 lg:p-12">
              {id ? (
                <JobApplicationForm
                  jobId={id}
                  jobTitle={jobTitle}
                  onClose={handleClose}
                />
              ) : (
                <div className="text-center p-8">
                  <p className="text-gray-600">Loading application form...</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}