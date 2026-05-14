import { ImageWithFallback } from "./figma/ImageWithFallback";
import { getAllLocalDrafts, hasLocalDraft, formatTimeAgo, type DraftInfo } from "../utils/draftUtils";
import { toast } from "sonner";
import { fetchJobs, type Job } from "../utils/api/jobsAPI";
import { seedNewJobs } from "../utils/seedNewJobs";
import careerCenterImage from "figma:asset/998458c9ec0027b2736fdc48c926cff9a48ca0f3.png";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, PaginationEllipsis } from "./ui/pagination";
import { Checkbox } from "./ui/checkbox";
import { JobFilterSidebar } from "./JobFilterSidebar";
import { LoginModal } from "./LoginModal";
import { 
  Search, 
  MapPin, 
  Briefcase, 
  Clock, 
  DollarSign, 
  Filter, 
  X,
  ArrowRight,
  Heart,
  Globe,
  GraduationCap,
  Award,
  Users,
  TrendingUp,
  Sparkles,
  Building2,
  SlidersHorizontal,
  Save,
  Tag,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  Share2,
  Mail,
  Facebook
} from "lucide-react";

export function CareersPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedSpecialty, setSelectedSpecialty] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [savedDrafts, setSavedDrafts] = useState<DraftInfo[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savedJobs, setSavedJobs] = useState<string[]>([]);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [jobToSave, setJobToSave] = useState<string | null>(null);
  const [shareMenuOpen, setShareMenuOpen] = useState<string | null>(null);
  
  // Advanced Filter States
  const [sortBy, setSortBy] = useState("newest");
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedEmploymentTypes, setSelectedEmploymentTypes] = useState<string[]>([]);
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [showFilterSidebar, setShowFilterSidebar] = useState(true);
  
  const jobsPerPage = 10;

  const specialties = [
    "All Specialties",
    "Engineering",
    "Product",
    "Design",
    "Business",
    "Customer Success",
    "Operations",
    "Marketing",
    "Legal"
  ];

  const locations = [
    "All Locations",
    "Luxembourg City, Luxembourg",
    "Paris, France",
    "Remote"
  ];
  
  // Filter Options
  const departments = ["Engineering", "Product", "Design", "Business", "Customer Success", "Operations", "Marketing", "Legal"];
  const allLocations = ["Luxembourg City, Luxembourg", "Paris, France", "Remote"];
  const employmentTypes = ["Full-time", "Part-time", "Contract", "Internship"];
  const jobTags = ["React", "TypeScript", "Node.js", "Python", "Healthcare", "UX/UI", "Data", "DevOps", "Mobile", "Leadership"];
  const sortOptions = [
    { value: "newest", label: "Newest First" },
    { value: "oldest", label: "Oldest First" },
    { value: "title-asc", label: "Title (A-Z)" },
    { value: "title-desc", label: "Title (Z-A)" }
  ];

  const benefits = [
    {
      icon: <Heart className="w-6 h-6" />,
      title: "Health Insurance",
      description: "Comprehensive health coverage for you and your family",
      color: "bg-rose-100 text-rose-600"
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: "Flexible Hours",
      description: "Work when you're most productive",
      color: "bg-blue-100 text-blue-600"
    },
    {
      icon: <Globe className="w-6 h-6" />,
      title: "Remote Work",
      description: "Work from anywhere in Europe",
      color: "bg-teal-100 text-teal-600"
    },
    {
      icon: <GraduationCap className="w-6 h-6" />,
      title: "Learning Budget",
      description: "€2,000/year for courses and conferences",
      color: "bg-purple-100 text-purple-600"
    },
    {
      icon: <Award className="w-6 h-6" />,
      title: "Stock Options",
      description: "Own a part of Mediloop's success",
      color: "bg-amber-100 text-amber-600"
    },
    {
      icon: <Users className="w-6 h-6" />,
      title: "Team Events",
      description: "Regular team building and social activities",
      color: "bg-indigo-100 text-indigo-600"
    }
  ];

  const values = [
    {
      icon: <Heart className="w-8 h-8" />,
      title: "Patient First",
      description: "Every decision we make puts patient wellbeing at the center."
    },
    {
      icon: <Users className="w-8 h-8" />,
      title: "Collaborative",
      description: "We work together across teams to achieve our mission."
    },
    {
      icon: <TrendingUp className="w-8 h-8" />,
      title: "Innovation",
      description: "We embrace new ideas and technologies to improve healthcare."
    },
    {
      icon: <Globe className="w-8 h-8" />,
      title: "Inclusive",
      description: "We celebrate diversity and create opportunities for all."
    }
  ];

  const filteredJobs = jobs.filter((job) => {
    const matchesKeyword = searchKeyword === "" || 
      job.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      job.description.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      job.department.toLowerCase().includes(searchKeyword.toLowerCase());
    
    const matchesSpecialty = selectedSpecialty === "all" || 
      job.specialty.toLowerCase() === selectedSpecialty.toLowerCase();
    
    const matchesLocation = selectedLocation === "all" || 
      job.location === selectedLocation;
    
    // Advanced filters
    const matchesDepartments = selectedDepartments.length === 0 || 
      selectedDepartments.includes(job.department);
    
    const matchesTags = selectedTags.length === 0 || 
      selectedTags.some(tag => 
        job.requirements.some(req => req.toLowerCase().includes(tag.toLowerCase()))
      );
    
    const matchesEmploymentTypes = selectedEmploymentTypes.length === 0 || 
      selectedEmploymentTypes.includes(job.type);
    
    const matchesLocations = selectedLocations.length === 0 || 
      selectedLocations.includes(job.location);
    
    return matchesKeyword && matchesSpecialty && matchesLocation && 
           matchesDepartments && matchesTags && matchesEmploymentTypes && matchesLocations;
  }).sort((a, b) => {
    // Apply sorting
    switch (sortBy) {
      case "newest":
        return new Date(b.posted_at || Date.now()).getTime() - new Date(a.posted_at || Date.now()).getTime();
      case "oldest":
        return new Date(a.posted_at || 0).getTime() - new Date(b.posted_at || 0).getTime();
      case "title-asc":
        return a.title.localeCompare(b.title);
      case "title-desc":
        return b.title.localeCompare(a.title);
      default:
        return 0;
    }
  });

  // Calculate pagination
  const totalPages = Math.ceil(filteredJobs.length / jobsPerPage);
  const startIndex = (currentPage - 1) * jobsPerPage;
  const endIndex = startIndex + jobsPerPage;
  const currentJobs = filteredJobs.slice(startIndex, endIndex);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchKeyword, selectedSpecialty, selectedLocation, selectedDepartments, selectedTags, selectedEmploymentTypes, selectedLocations, sortBy]);

  // Load drafts on page load and show toast
  useEffect(() => {
    const drafts = getAllLocalDrafts();
    console.log('🔍 Loading drafts from localStorage:', drafts);
    console.log('📦 Total localStorage items:', localStorage.length);
    console.log('🔑 localStorage keys:', Object.keys(localStorage));
    
    // Filter out invalid drafts (where jobId is missing, empty, or 0)
    const validDrafts = drafts.filter(draft => {
      const isValid = draft.jobId && 
                     draft.jobId !== '0' && 
                     draft.jobId !== 0 && 
                     draft.jobId.trim() !== '';
      
      if (!isValid) {
        console.warn('⚠️ Found invalid draft, removing:', draft);
        // Clean up invalid draft from localStorage
        if (draft.draftId) {
          localStorage.removeItem(`job-application-draft-${draft.draftId}`);
        }
      }
      
      return isValid;
    });
    
    console.log('✅ Valid drafts after filtering:', validDrafts);
    setSavedDrafts(validDrafts);
    
    // Show toast if there are valid drafts
    if (validDrafts.length > 0) {
      toast.info(`📝 You have ${validDrafts.length} saved draft${validDrafts.length !== 1 ? 's' : ''}. Scroll down to continue your application${validDrafts.length !== 1 ? 's' : ''}.`, {
        duration: 5000,
      });
    }
    
    // Load saved jobs from localStorage
    const saved = localStorage.getItem('mediloop-saved-jobs');
    if (saved) {
      try {
        setSavedJobs(JSON.parse(saved));
      } catch (error) {
        console.error('Failed to parse saved jobs:', error);
      }
    }
  }, []);

  const handleDraftClick = (draft: DraftInfo) => {
    // Double-check jobId is valid before navigating
    if (!draft.jobId || draft.jobId === '0' || draft.jobId === 0) {
      console.error('❌ Cannot navigate: Invalid jobId in draft:', draft);
      toast.error('This draft has an invalid job ID. Please start a new application.');
      return;
    }
    
    console.log('✅ Navigating to draft application:', draft.jobId);
    navigate(`/jobs/${draft.jobId}/apply`);
  };

  const clearFilters = () => {
    setSearchKeyword("");
    setSelectedSpecialty("all");
    setSelectedLocation("all");
  };

  const hasActiveFilters = searchKeyword !== "";
  
  // Save/Unsave job handler
  const handleSaveJob = (jobId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (!isAuthenticated) {
      setJobToSave(jobId);
      setShowLoginModal(true);
      return;
    }
    
    const isSaved = savedJobs.includes(jobId);
    let newSavedJobs: string[];
    
    if (isSaved) {
      newSavedJobs = savedJobs.filter(id => id !== jobId);
      toast.success('Job removed from saved jobs');
    } else {
      newSavedJobs = [...savedJobs, jobId];
      toast.success('Job saved successfully! 🔖');
    }
    
    setSavedJobs(newSavedJobs);
    localStorage.setItem('mediloop-saved-jobs', JSON.stringify(newSavedJobs));
  };
  
  // Share job handler
  const handleShareJob = (job: Job, platform: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    const jobUrl = `${window.location.origin}${window.location.pathname}#/jobs/${job.id}`;
    const shareText = `Check out this job at Mediloop: ${job.title}`;
    const shareTextEncoded = encodeURIComponent(shareText);
    const urlEncoded = encodeURIComponent(jobUrl);
    
    let shareUrl = '';
    
    switch (platform) {
      case 'email':
        shareUrl = `mailto:?subject=${encodeURIComponent(`Job Opportunity: ${job.title}`)}&body=${shareTextEncoded}%0A%0A${urlEncoded}`;
        break;
      case 'whatsapp':
        shareUrl = `https://wa.me/?text=${shareTextEncoded}%20${urlEncoded}`;
        break;
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${urlEncoded}`;
        break;
      case 'x':
        shareUrl = `https://twitter.com/intent/tweet?text=${shareTextEncoded}&url=${urlEncoded}`;
        break;
      case 'teams':
        shareUrl = `https://teams.microsoft.com/share?href=${urlEncoded}&msgText=${shareTextEncoded}`;
        break;
      case 'linkedin':
        shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${urlEncoded}`;
        break;
      default:
        // Copy to clipboard as fallback
        navigator.clipboard.writeText(jobUrl);
        toast.success('Job link copied to clipboard!');
        setShareMenuOpen(null);
        return;
    }
    
    if (shareUrl) {
      window.open(shareUrl, '_blank', 'noopener,noreferrer');
      toast.success(`Sharing via ${platform}...`);
      setShareMenuOpen(null);
    }
  };
  
  const handleLoginSuccess = () => {
    if (jobToSave) {
      const newSavedJobs = [...savedJobs, jobToSave];
      setSavedJobs(newSavedJobs);
      localStorage.setItem('mediloop-saved-jobs', JSON.stringify(newSavedJobs));
      toast.success('Job saved successfully! 🔖');
      setJobToSave(null);
    }
  };
  
  // Advanced filter handlers
  const clearAllFilters = () => {
    setSortBy("newest");
    setSelectedDepartments([]);
    setSelectedTags([]);
    setSelectedEmploymentTypes([]);
    setSelectedLocations([]);
    setSearchKeyword("");
    setSelectedSpecialty("all");
    setSelectedLocation("all");
    toast.success("All filters cleared!");
  };
  
  const handleApplyFilters = () => {
    // Filters are applied automatically through state changes
    toast.success("Filters applied successfully!");
  };

  // Generate page numbers for pagination
  const getPageNumbers = () => {
    const pages = [];
    const maxPagesToShow = 5;
    
    if (totalPages <= maxPagesToShow) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push('ellipsis');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('ellipsis');
        for (let i = totalPages - 3; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push('ellipsis');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pages.push(i);
        }
        pages.push('ellipsis');
        pages.push(totalPages);
      }
    }
    
    return pages;
  };

  // Fetch jobs on page load
  useEffect(() => {
    const abortController = new AbortController();
    
    const fetchAndSetJobs = async () => {
      try {
        console.log('🔍 CareersPage: Starting to fetch jobs...');
        console.log('📍 Calling fetchJobs API with filter: { status: "active" }');
        setIsLoading(true);
        const response = await fetchJobs({ status: 'active' }, abortController.signal);
        
        // Check if the request was aborted
        if (abortController.signal.aborted) {
          console.log('⚠️ Request was aborted');
          return;
        }
        
        console.log('📥 CareersPage: Received response:', response);
        
        if (response.success && response.jobs) {
          console.log(`✅ CareersPage: Successfully loaded ${response.jobs.length} jobs`);
          setJobs(response.jobs);
        } else {
          console.error('❌ CareersPage: Failed to fetch jobs');
          console.error('Error details:', {
            success: response.success,
            error: response.error,
            jobsReceived: response.jobs,
            fullResponse: response
          });
          
          // Don't show error if request was aborted
          if (response.error === 'Request aborted') {
            return;
          }
          
          // Show more specific error messages
          if (response.error && response.error.includes('Database not configured')) {
            toast.error('Database not configured. Please set up the database first.');
          } else if (response.error && response.error.includes('does not exist')) {
            toast.error('Database tables not created. Please run migrations.');
          } else {
            toast.error(`Failed to load jobs: ${response.error || 'Unknown error'}`);
          }
        }
      } catch (error) {
        // Don't show error if request was aborted
        if (abortController.signal.aborted) {
          console.log('⚠️ Request was aborted, ignoring error');
          return;
        }
        
        console.error('❌ CareersPage: Exception while fetching jobs:', error);
        console.error('Exception details:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          fullError: error
        });
        
        // Only show toast if it's not an abort error
        if (error instanceof Error && error.name !== 'AbortError') {
          toast.error('Failed to load jobs. Please check console for details.');
        }
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoading(false);
          console.log('🏁 CareersPage: Job fetching completed');
        }
      }
    };

    fetchAndSetJobs();
    
    // Cleanup function to abort the request if component unmounts
    return () => {
      abortController.abort();
    };
  }, []);

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none"></div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          {/* Badge - Centered above container */}
          <div className="flex justify-center mb-8">
            <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              APPLY NOW
            </Badge>
          </div>

          {/* Hero Container with dark background */}
          <div className="bg-gradient-to-r from-slate-800 to-slate-700 rounded-3xl overflow-hidden shadow-2xl">
            <div className="grid lg:grid-cols-2 gap-0 items-center">
              {/* Left side - Image */}
              <div className="relative h-full">
                <img
                  src={careerCenterImage}
                  alt="Mediloop Career Center Team"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Right side - Content */}
              <div className="p-8 sm:p-12 lg:p-16 space-y-8">
                <div className="space-y-6">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl text-white">
                    Find your role
                  </h1>
                  
                  <p className="text-lg text-gray-300 max-w-xl leading-relaxed">
                    Explore jobs that match your skills and experience. Search by technology, 
                    team or location to find an opening that's right for you.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <Button 
                    size="lg" 
                    className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 rounded-xl group"
                    onClick={() => document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    View jobs
                    <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </div>

                {/* Trust Stats */}
                <div className="grid grid-cols-3 gap-6 pt-8 border-t border-gray-600">
                  <div>
                    <div className="text-3xl text-teal-400">150+</div>
                    <div className="text-sm text-gray-400">Team Members</div>
                  </div>
                  <div>
                    <div className="text-3xl text-teal-400">12</div>
                    <div className="text-sm text-gray-400">Nationalities</div>
                  </div>
                  <div>
                    <div className="text-3xl text-teal-400">4.8/5</div>
                    <div className="text-sm text-gray-400">Employee Rating</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filter Section */}
      <section id="open-positions" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <Badge className="bg-gradient-to-r from-teal-100 to-cyan-100 text-teal-700 px-4 py-2 mb-4">
              {filteredJobs.length} Open Position{filteredJobs.length !== 1 ? 's' : ''}
            </Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-4">Find Your Role</h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Search through our open positions and find the perfect fit for your skills and passion.
            </p>
          </div>

          {/* Search Bar */}
          <Card className="rounded-3xl border-gray-200 shadow-xl p-6 mb-8">
            <div className="flex flex-col lg:flex-row gap-4">
              {/* Keyword Search */}
              <div className="flex-1">
                <Label htmlFor="search" className="sr-only">Search jobs</Label>
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="search"
                    type="text"
                    placeholder="Search by title, keyword, or department..."
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    className="pl-12 !h-14 rounded-xl border-gray-200 focus:border-teal-500 focus:ring-teal-500"
                  />
                </div>
              </div>
            </div>

            {/* Active Filters Display */}
            {hasActiveFilters && (
              <div className="mt-4 pt-4 border-t border-gray-200 flex items-center gap-2 flex-wrap">
                <span className="text-sm text-gray-600">Active filters:</span>
                {searchKeyword !== "" && (
                  <Badge variant="secondary" className="rounded-full">
                    Keyword: {searchKeyword}
                    <button
                      onClick={() => setSearchKeyword("")}
                      className="ml-1 hover:text-gray-900"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                )}
                <button
                  onClick={clearFilters}
                  className="text-sm text-teal-600 hover:text-teal-700 ml-2"
                >
                  Clear all
                </button>
              </div>
            )}
          </Card>

          {/* Results Summary */}
          {filteredJobs.length > 0 && (
            <div className="flex items-center justify-between text-sm text-gray-600 mb-4">
              <p>
                Showing <span className="text-gray-900">{startIndex + 1}-{Math.min(endIndex, filteredJobs.length)}</span> of <span className="text-gray-900">{filteredJobs.length}</span> position{filteredJobs.length !== 1 ? 's' : ''}
              </p>
              {totalPages > 1 && (
                <p>
                  Page {currentPage} of {totalPages}
                </p>
              )}
            </div>
          )}

          {/* My Drafts Section */}
          {savedDrafts.length > 0 && (
            <Card className="rounded-3xl border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-6 mb-8">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-amber-500 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Briefcase className="w-6 h-6 text-white" />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl text-gray-900 mb-2">📝 Your Saved Applications ({savedDrafts.length})</h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Continue where you left off. Your drafts are automatically saved.
                  </p>
                  <div className="space-y-3">
                    {savedDrafts.map((draft) => (
                      <div 
                        key={draft.jobId} 
                        className="bg-white rounded-2xl p-4 flex items-center justify-between gap-4 hover:shadow-md transition-shadow cursor-pointer group"
                        onClick={() => handleDraftClick(draft)}
                      >
                        <div className="flex-1">
                          <h4 className="text-gray-900 group-hover:text-teal-600 transition-colors">
                            {draft.jobTitle}
                          </h4>
                          <p className="text-sm text-gray-500">
                            Last saved {formatTimeAgo(draft.updatedAt)} • Step {draft.currentStep} of 5
                          </p>
                        </div>
                        <Button 
                          size="sm"
                          className="bg-amber-500 hover:bg-amber-600 text-white rounded-lg"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDraftClick(draft);
                          }}
                        >
                          Continue
                          <ArrowRight className="w-4 h-4 ml-1" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Two Column Layout: Filter Sidebar + Job Listings */}
          <div className="grid lg:grid-cols-[320px_1fr] gap-8">
            {/* Left Sidebar - Desktop Only */}
            <div className="hidden lg:block">
              <JobFilterSidebar
                sortBy={sortBy}
                setSortBy={setSortBy}
                selectedDepartments={selectedDepartments}
                setSelectedDepartments={setSelectedDepartments}
                selectedTags={selectedTags}
                setSelectedTags={setSelectedTags}
                selectedEmploymentTypes={selectedEmploymentTypes}
                setSelectedEmploymentTypes={setSelectedEmploymentTypes}
                selectedLocations={selectedLocations}
                setSelectedLocations={setSelectedLocations}
                departments={departments}
                allLocations={allLocations}
                employmentTypes={employmentTypes}
                jobTags={jobTags}
                sortOptions={sortOptions}
                onClearAll={clearAllFilters}
                onApplyFilters={handleApplyFilters}
              />
            </div>

            {/* Right Column - Job Listings */}
            <div className="flex-1">
              {/* Job Listings */}
              <div className="space-y-6">
                {isLoading ? (
                  <Card className="rounded-3xl border-gray-200 p-12 text-center">
                    <div className="max-w-md mx-auto space-y-4">
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
                        <Search className="w-8 h-8 text-gray-400" />
                      </div>
                      <h3 className="text-xl text-gray-900">Loading jobs...</h3>
                      <p className="text-gray-600">
                        Please wait while we fetch the latest job openings.
                      </p>
                    </div>
                  </Card>
                ) : filteredJobs.length === 0 ? (
                  <Card className="rounded-3xl border-gray-200 p-12 text-center">
                    <div className="max-w-md mx-auto space-y-4">
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
                        <Search className="w-8 h-8 text-gray-400" />
                      </div>
                      <h3 className="text-xl text-gray-900">No positions found</h3>
                      <p className="text-gray-600">
                        Try adjusting your filters or search terms to find more opportunities.
                      </p>
                      <Button
                        onClick={clearFilters}
                        variant="outline"
                        className="rounded-xl"
                      >
                        Clear Filters
                      </Button>
                    </div>
                  </Card>
                ) : (
                  currentJobs.map((job) => {
                    const maxRequirements = 4;
                    const displayRequirements = job.requirements.slice(0, maxRequirements);
                    const hasMoreRequirements = job.requirements.length > maxRequirements;
                    
                    return (
                    <Card 
                      key={job.id} 
                      className="rounded-3xl border-gray-200 p-8 hover:shadow-2xl transition-all duration-300 group cursor-pointer min-h-[460px] flex flex-col"
                      onClick={() => navigate(`/jobs/${job.id}`)}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 flex-1">
                        <div className="flex-1 space-y-4 flex flex-col">
                          <div className="flex items-start justify-between gap-4">
                            <div className="space-y-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-2xl text-gray-900 group-hover:text-teal-600 transition-colors">
                                  {job.title}
                                </h3>
                                {hasLocalDraft(job.id) && (
                                  <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                                    📝 Draft Saved
                                  </Badge>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600">
                                <div className="flex items-center gap-1">
                                  <Building2 className="w-4 h-4" />
                                  {job.department}
                                </div>
                                <span>•</span>
                                <div className="flex items-center gap-1">
                                  <MapPin className="w-4 h-4" />
                                  {job.location}
                                </div>
                                <span>•</span>
                                <div className="flex items-center gap-1">
                                  <Clock className="w-4 h-4" />
                                  {job.type}
                                </div>
                              </div>
                            </div>
                            <Badge className="bg-teal-100 text-teal-700 hover:bg-teal-100">
                              {job.specialty}
                            </Badge>
                          </div>

                          <p className="text-gray-600 leading-relaxed line-clamp-2">
                            {job.description}
                          </p>

                          <div className="space-y-2">
                            <p className="text-sm text-gray-900">Key Requirements:</p>
                            <div className="flex flex-wrap gap-2">
                              {displayRequirements.map((req, index) => (
                                <Badge key={index} variant="secondary" className="rounded-full">
                                  {req}
                                </Badge>
                              ))}
                              {hasMoreRequirements && (
                                <Badge variant="secondary" className="rounded-full bg-gray-200 text-gray-600">
                                  +{job.requirements.length - maxRequirements} more
                                </Badge>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 text-sm">
                            <DollarSign className="w-4 h-4 text-gray-400" />
                            <span className="text-gray-600">{job.salary}</span>
                          </div>
                          
                          {/* Action Buttons Row */}
                          <div className="flex items-center gap-3 pt-2">
                            {/* Save Job Button */}
                            <button
                              onClick={(e) => handleSaveJob(job.id, e)}
                              className="flex items-center gap-2 text-sm text-gray-600 hover:text-teal-600 transition-colors"
                            >
                              {savedJobs.includes(job.id) ? (
                                <BookmarkCheck className="w-5 h-5 text-teal-600" />
                              ) : (
                                <Bookmark className="w-5 h-5" />
                              )}
                              <span>{savedJobs.includes(job.id) ? 'Saved' : 'Save'}</span>
                            </button>
                            
                            {/* Share Job Button */}
                            <div className="relative">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShareMenuOpen(shareMenuOpen === job.id ? null : job.id);
                                }}
                                className="flex items-center gap-2 text-sm text-gray-600 hover:text-teal-600 transition-colors"
                              >
                                <Share2 className="w-5 h-5" />
                                <span>Share</span>
                              </button>
                              {/* Share Dropdown Menu */}
                              {shareMenuOpen === job.id && (
                                <div className="absolute z-10 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-2">
                                  <button
                                    onClick={(e) => handleShareJob(job, 'email', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <Mail className="w-4 h-4" />
                                    Email
                                  </button>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'whatsapp', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center">💬</span>
                                    WhatsApp
                                  </button>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'teams', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center">👥</span>
                                    Teams
                                  </button>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'x', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center">𝕏</span>
                                    X (Twitter)
                                  </button>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'facebook', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <Facebook className="w-4 h-4" />
                                    Facebook
                                  </button>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'linkedin', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center">in</span>
                                    LinkedIn
                                  </button>
                                  <div className="border-t border-gray-200 my-1"></div>
                                  <button
                                    onClick={(e) => handleShareJob(job, 'copy', e)}
                                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                  >
                                    <span className="w-4 h-4 flex items-center justify-center">🔗</span>
                                    Copy Link
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="lg:pt-0 flex flex-col gap-3">
                          <Button 
                            className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl group/btn w-full lg:w-auto"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/jobs/${job.id}`);
                            }}
                          >
                            {hasLocalDraft(job.id) ? 'Continue Application' : 'View Details'}
                            <ArrowRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                  })
                )}
              </div>

              {/* Pagination */}
              {filteredJobs.length > 0 && totalPages > 1 && (
                <div className="mt-12">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious 
                          onClick={() => {
                            if (currentPage > 1) {
                              setCurrentPage(currentPage - 1);
                              document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                      
                      {getPageNumbers().map((pageNum, index) => (
                        pageNum === 'ellipsis' ? (
                          <PaginationItem key={`ellipsis-${index}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={pageNum}>
                            <PaginationLink
                              onClick={() => {
                                setCurrentPage(pageNum as number);
                                document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              isActive={currentPage === pageNum}
                              className="cursor-pointer"
                            >
                              {pageNum}
                            </PaginationLink>
                          </PaginationItem>
                        )
                      ))}
                      
                      <PaginationItem>
                        <PaginationNext 
                          onClick={() => {
                            if (currentPage < totalPages) {
                              setCurrentPage(currentPage + 1);
                              document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Why Mediloop Section */}
      <section id="why-mediloop" className="py-20 bg-gradient-to-b from-gray-50 to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <Badge className="bg-gradient-to-r from-teal-100 to-cyan-100 text-teal-700 px-4 py-2 mb-4">
              Why Mediloop?
            </Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-4">More Than Just a Job</h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Join a mission-driven team that's transforming healthcare across Europe.
            </p>
          </div>

          {/* Values Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mb-16">
            {values.map((value, index) => (
              <Card 
                key={index} 
                className="rounded-3xl border-gray-200 p-8 text-center hover:shadow-xl transition-all duration-300 group"
              >
                <div className="w-16 h-16 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                  <div className="text-teal-600">
                    {value.icon}
                  </div>
                </div>
                <h3 className="text-xl text-gray-900 mb-3">{value.title}</h3>
                <p className="text-gray-600 leading-relaxed">{value.description}</p>
              </Card>
            ))}
          </div>

          {/* Benefits Grid */}
          <div className="mb-16">
            <h3 className="text-3xl text-gray-900 text-center mb-12">What We Offer</h3>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {benefits.map((benefit, index) => (
                <Card 
                  key={index} 
                  className="rounded-3xl border-gray-200 p-6 hover:shadow-xl transition-all duration-300"
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 ${benefit.color} rounded-xl flex items-center justify-center flex-shrink-0`}>
                      {benefit.icon}
                    </div>
                    <div>
                      <h4 className="text-lg text-gray-900 mb-2">{benefit.title}</h4>
                      <p className="text-sm text-gray-600">{benefit.description}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-br from-teal-600 to-blue-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="space-y-6">
            <h2 className="text-4xl sm:text-5xl text-white">
              Ready to Make an Impact?
            </h2>
            <p className="text-xl text-teal-50 max-w-2xl mx-auto">
              Join our team and help us revolutionize healthcare for millions of people across Europe.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button 
                size="lg" 
                className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 rounded-xl group"
                onClick={() => document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Browse Open Positions
                <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
              <Button 
                size="lg" 
                variant="outline" 
                className="border-white text-white px-8 py-6 rounded-xl gradient-button-hover-white"
                onClick={() => navigate('/culture')}
              >
                Learn About Our Culture
              </Button>
            </div>
          </div>
        </div>
      </section>
      
      {/* Login Modal */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onLoginSuccess={handleLoginSuccess}
        title="Login Required"
        description="Please log in to save jobs to your profile"
      />
    </div>
  );
}