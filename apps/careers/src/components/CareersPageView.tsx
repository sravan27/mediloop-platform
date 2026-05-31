"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Search,
  MapPin,
  Briefcase,
  Clock,
  DollarSign,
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
  Bookmark,
  BookmarkCheck,
  Share2,
  Mail,
  Facebook,
} from "lucide-react";
import {
  Button,
  Card,
  Badge,
  Input,
  cn,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@mediloop/ui";
import { Label } from "@/components/ui/label";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import { fetchPublicJobs } from "@mediloop/public-jobs-api";
import { getActiveJobs, jobSlug, type JobListing } from "@/lib/jobs";
import { mapPublicJobToListing } from "@/lib/jobsLive";
import { getWebsiteHomeUrl } from "@/lib/publicAppUrls";

const SAVED_JOBS_KEY = "mediloop-saved-jobs";
const JOBS_PER_PAGE = 10;

const benefits = [
  {
    icon: <Heart className="w-6 h-6" />,
    title: "Health Insurance",
    description: "Comprehensive health coverage for you and your family",
    color: "bg-rose-100 text-rose-600",
  },
  {
    icon: <Clock className="w-6 h-6" />,
    title: "Flexible Hours",
    description: "Work when you're most productive",
    color: "bg-blue-100 text-blue-600",
  },
  {
    icon: <Globe className="w-6 h-6" />,
    title: "Remote Work",
    description: "Work from anywhere in Europe",
    color: "bg-teal-100 text-teal-600",
  },
  {
    icon: <GraduationCap className="w-6 h-6" />,
    title: "Learning Budget",
    description: "€2,000/year for courses and conferences",
    color: "bg-purple-100 text-purple-600",
  },
  {
    icon: <Award className="w-6 h-6" />,
    title: "Stock Options",
    description: "Own a part of Mediloop's success",
    color: "bg-amber-100 text-amber-600",
  },
  {
    icon: <Users className="w-6 h-6" />,
    title: "Team Events",
    description: "Regular team building and social activities",
    color: "bg-indigo-100 text-indigo-600",
  },
];

const values = [
  {
    icon: <Heart className="w-8 h-8" />,
    title: "Patient First",
    description: "Every decision we make puts patient wellbeing at the center.",
  },
  {
    icon: <Users className="w-8 h-8" />,
    title: "Collaborative",
    description: "We work together across teams to achieve our mission.",
  },
  {
    icon: <TrendingUp className="w-8 h-8" />,
    title: "Innovation",
    description: "We embrace new ideas and technologies to improve healthcare.",
  },
  {
    icon: <Globe className="w-8 h-8" />,
    title: "Inclusive",
    description: "We celebrate diversity and create opportunities for all.",
  },
];

const sortOptions = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "title-asc", label: "Title (A-Z)" },
  { value: "title-desc", label: "Title (Z-A)" },
];

function getJobApplyUrl(job: JobListing): string {
  return `/jobs/${jobSlug(job)}/apply`;
}

function getCultureUrl(): string {
  const base = getWebsiteHomeUrl().replace(/\/+$/, "");
  return `${base}/#/culture`;
}

function scrollToOpenPositions() {
  document.getElementById("open-positions")?.scrollIntoView({ behavior: "smooth" });
}

type CareersPageViewProps = {
  scrollToJobsOnMount?: boolean;
};

export function CareersPageView({ scrollToJobsOnMount = false }: CareersPageViewProps) {
  const [jobs, setJobs] = useState<JobListing[]>(() => getActiveJobs());
  const [jobsLoadError, setJobsLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await fetchPublicJobs({ status: "active" });
      if (cancelled) return;
      if (result.success && result.jobs.length > 0) {
        setJobs(result.jobs.map(mapPublicJobToListing));
        setJobsLoadError(null);
      } else if (result.error) {
        setJobsLoadError(result.error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const specialties = useMemo(
    () => ["all", ...Array.from(new Set(jobs.map((j) => j.specialty))).sort()],
    [jobs],
  );
  const locations = useMemo(
    () => ["all", ...Array.from(new Set(jobs.map((j) => j.location))).sort()],
    [jobs],
  );
  const departments = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.department))).sort(),
    [jobs],
  );
  const employmentTypes = useMemo(
    () => Array.from(new Set(jobs.map((j) => j.type))).sort(),
    [jobs],
  );

  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedSpecialty, setSelectedSpecialty] = useState("all");
  const [selectedLocation, setSelectedLocation] = useState("all");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedEmploymentType, setSelectedEmploymentType] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const [savedJobs, setSavedJobs] = useState<string[]>([]);
  const [shareMenuOpen, setShareMenuOpen] = useState<string | null>(null);

  useEffect(() => {
    if (scrollToJobsOnMount) {
      scrollToOpenPositions();
    }
  }, [scrollToJobsOnMount]);

  useEffect(() => {
    const saved = localStorage.getItem(SAVED_JOBS_KEY);
    if (saved) {
      try {
        setSavedJobs(JSON.parse(saved) as string[]);
      } catch (error) {
        console.error("Failed to parse saved jobs:", error);
      }
    }
  }, []);

  const filteredJobs = useMemo(() => {
    return jobs
      .filter((job) => {
        const matchesKeyword =
          searchKeyword === "" ||
          job.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
          job.description.toLowerCase().includes(searchKeyword.toLowerCase()) ||
          job.department.toLowerCase().includes(searchKeyword.toLowerCase());

        const matchesSpecialty =
          selectedSpecialty === "all" ||
          job.specialty.toLowerCase() === selectedSpecialty.toLowerCase();

        const matchesLocation =
          selectedLocation === "all" || job.location === selectedLocation;

        const matchesDepartment =
          selectedDepartment === "all" || job.department === selectedDepartment;

        const matchesEmploymentType =
          selectedEmploymentType === "all" || job.type === selectedEmploymentType;

        return (
          matchesKeyword &&
          matchesSpecialty &&
          matchesLocation &&
          matchesDepartment &&
          matchesEmploymentType
        );
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "oldest":
            return a.id.localeCompare(b.id);
          case "title-asc":
            return a.title.localeCompare(b.title);
          case "title-desc":
            return b.title.localeCompare(a.title);
          case "newest":
          default:
            return b.id.localeCompare(a.id);
        }
      });
  }, [
    jobs,
    searchKeyword,
    selectedSpecialty,
    selectedLocation,
    selectedDepartment,
    selectedEmploymentType,
    sortBy,
  ]);

  const totalPages = Math.ceil(filteredJobs.length / JOBS_PER_PAGE);
  const startIndex = (currentPage - 1) * JOBS_PER_PAGE;
  const endIndex = startIndex + JOBS_PER_PAGE;
  const currentJobs = filteredJobs.slice(startIndex, endIndex);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchKeyword,
    selectedSpecialty,
    selectedLocation,
    selectedDepartment,
    selectedEmploymentType,
    sortBy,
  ]);

  const hasActiveFilters =
    searchKeyword !== "" ||
    selectedSpecialty !== "all" ||
    selectedLocation !== "all" ||
    selectedDepartment !== "all" ||
    selectedEmploymentType !== "all";

  const clearFilters = () => {
    setSearchKeyword("");
    setSelectedSpecialty("all");
    setSelectedLocation("all");
    setSelectedDepartment("all");
    setSelectedEmploymentType("all");
  };

  const handleSaveJob = (jobId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const isSaved = savedJobs.includes(jobId);
    const newSavedJobs = isSaved
      ? savedJobs.filter((id) => id !== jobId)
      : [...savedJobs, jobId];

    setSavedJobs(newSavedJobs);
    localStorage.setItem(SAVED_JOBS_KEY, JSON.stringify(newSavedJobs));
  };

  const handleShareJob = (job: JobListing, platform: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const slug = jobSlug(job);
    const jobUrl = `${window.location.origin}/jobs/${slug}`;
    const shareText = `Check out this job at Mediloop: ${job.title}`;
    const shareTextEncoded = encodeURIComponent(shareText);
    const urlEncoded = encodeURIComponent(jobUrl);

    let shareUrl = "";

    switch (platform) {
      case "email":
        shareUrl = `mailto:?subject=${encodeURIComponent(`Job Opportunity: ${job.title}`)}&body=${shareTextEncoded}%0A%0A${urlEncoded}`;
        break;
      case "whatsapp":
        shareUrl = `https://wa.me/?text=${shareTextEncoded}%20${urlEncoded}`;
        break;
      case "facebook":
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${urlEncoded}`;
        break;
      case "x":
        shareUrl = `https://twitter.com/intent/tweet?text=${shareTextEncoded}&url=${urlEncoded}`;
        break;
      case "teams":
        shareUrl = `https://teams.microsoft.com/share?href=${urlEncoded}&msgText=${shareTextEncoded}`;
        break;
      case "linkedin":
        shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${urlEncoded}`;
        break;
      default:
        void navigator.clipboard.writeText(jobUrl);
        setShareMenuOpen(null);
        return;
    }

    if (shareUrl) {
      window.open(shareUrl, "_blank", "noopener,noreferrer");
      setShareMenuOpen(null);
    }
  };

  const getPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const maxPagesToShow = 5;

    if (totalPages <= maxPagesToShow) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else if (currentPage <= 3) {
      for (let i = 1; i <= 4; i++) {
        pages.push(i);
      }
      pages.push("ellipsis");
      pages.push(totalPages);
    } else if (currentPage >= totalPages - 2) {
      pages.push(1);
      pages.push("ellipsis");
      for (let i = totalPages - 3; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      pages.push(1);
      pages.push("ellipsis");
      for (let i = currentPage - 1; i <= currentPage + 1; i++) {
        pages.push(i);
      }
      pages.push("ellipsis");
      pages.push(totalPages);
    }

    return pages;
  };

  const goToPage = (page: number) => {
    setCurrentPage(page);
    scrollToOpenPositions();
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section */}
      <div className="relative bg-gradient-to-br from-teal-50 via-white to-blue-50 overflow-hidden">
        <div className="absolute inset-0 bg-grid-pattern opacity-5 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-32">
          <div className="flex justify-center mb-8">
            <Badge className="bg-teal-600 hover:bg-teal-600 text-white px-4 py-2 inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              APPLY NOW
            </Badge>
          </div>

          <div className="bg-gradient-to-r from-slate-800 to-slate-700 rounded-3xl overflow-hidden shadow-2xl">
            <div className="grid lg:grid-cols-2 gap-0 items-center">
              <div className="relative h-full min-h-[280px] lg:min-h-[420px]">
                <Image
                  src="/images/careers-hero.png"
                  alt="Mediloop Career Center Team"
                  fill
                  className="object-cover"
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              </div>

              <div className="p-8 sm:p-12 lg:p-16 space-y-8">
                <div className="space-y-6">
                  <h1 className="text-4xl sm:text-5xl lg:text-6xl text-white">Find your role</h1>
                  <p className="text-lg text-gray-300 max-w-xl leading-relaxed">
                    Explore jobs that match your skills and experience. Search by technology, team
                    or location to find an opening that&apos;s right for you.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <Button
                    size="lg"
                    className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 rounded-xl group"
                    onClick={scrollToOpenPositions}
                  >
                    View jobs
                    <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
                  </Button>
                </div>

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
              {filteredJobs.length} Open Position{filteredJobs.length !== 1 ? "s" : ""}
            </Badge>
            <h2 className="text-4xl sm:text-5xl text-gray-900 mb-4">Find Your Role</h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              Search through our open positions and find the perfect fit for your skills and
              passion.
            </p>
          </div>

          <Card className="rounded-3xl border-gray-200 shadow-xl p-6 mb-8">
            <div className="flex flex-col gap-4">
              <div className="flex-1">
                <Label htmlFor="search" className="sr-only">
                  Search jobs
                </Label>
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

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <Label htmlFor="specialty-filter" className="text-gray-600 mb-2 block">
                    Specialty
                  </Label>
                  <Select value={selectedSpecialty} onValueChange={setSelectedSpecialty}>
                    <SelectTrigger id="specialty-filter" className="rounded-xl h-11">
                      <SelectValue placeholder="All specialties" />
                    </SelectTrigger>
                    <SelectContent>
                      {specialties.map((specialty) => (
                        <SelectItem key={specialty} value={specialty}>
                          {specialty === "all" ? "All Specialties" : specialty}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="location-filter" className="text-gray-600 mb-2 block">
                    Location
                  </Label>
                  <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                    <SelectTrigger id="location-filter" className="rounded-xl h-11">
                      <SelectValue placeholder="All locations" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((location) => (
                        <SelectItem key={location} value={location}>
                          {location === "all" ? "All Locations" : location}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="department-filter" className="text-gray-600 mb-2 block">
                    Department
                  </Label>
                  <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                    <SelectTrigger id="department-filter" className="rounded-xl h-11">
                      <SelectValue placeholder="All departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Departments</SelectItem>
                      {departments.map((department) => (
                        <SelectItem key={department} value={department}>
                          {department}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="sort-filter" className="text-gray-600 mb-2 block">
                    Sort by
                  </Label>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger id="sort-filter" className="rounded-xl h-11">
                      <SelectValue placeholder="Sort" />
                    </SelectTrigger>
                    <SelectContent>
                      {sortOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {employmentTypes.length > 1 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <span className="text-sm text-gray-600 self-center mr-1">Employment type:</span>
                  <button
                    type="button"
                    onClick={() => setSelectedEmploymentType("all")}
                    className={cn(
                      "rounded-full px-3 py-1 text-sm transition-colors",
                      selectedEmploymentType === "all"
                        ? "bg-teal-600 text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200",
                    )}
                  >
                    All
                  </button>
                  {employmentTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSelectedEmploymentType(type)}
                      className={cn(
                        "rounded-full px-3 py-1 text-sm transition-colors",
                        selectedEmploymentType === type
                          ? "bg-teal-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200",
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {hasActiveFilters && (
              <div className="mt-4 pt-4 border-t border-gray-200 flex items-center gap-2 flex-wrap">
                <span className="text-sm text-gray-600">Active filters:</span>
                {searchKeyword !== "" && (
                  <Badge variant="secondary" className="rounded-full">
                    Keyword: {searchKeyword}
                    <button
                      type="button"
                      onClick={() => setSearchKeyword("")}
                      className="ml-1 hover:text-gray-900"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm text-teal-600 hover:text-teal-700 ml-2"
                >
                  Clear all
                </button>
              </div>
            )}
          </Card>

          {filteredJobs.length > 0 && (
            <div className="flex items-center justify-between text-sm text-gray-600 mb-4">
              <p>
                Showing{" "}
                <span className="text-gray-900">
                  {startIndex + 1}-{Math.min(endIndex, filteredJobs.length)}
                </span>{" "}
                of <span className="text-gray-900">{filteredJobs.length}</span> position
                {filteredJobs.length !== 1 ? "s" : ""}
              </p>
              {totalPages > 1 && (
                <p>
                  Page {currentPage} of {totalPages}
                </p>
              )}
            </div>
          )}

          <div className="space-y-6" data-testid="careers-jobs-list">
            {filteredJobs.length === 0 ? (
              <Card className="rounded-3xl border-gray-200 p-12 text-center">
                <div className="max-w-md mx-auto space-y-4">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
                    <Search className="w-8 h-8 text-gray-400" />
                  </div>
                  <h3 className="text-xl text-gray-900">No positions found</h3>
                  <p className="text-gray-600">
                    Try adjusting your filters or search terms to find more opportunities.
                  </p>
                  <Button onClick={clearFilters} variant="outline" className="rounded-xl">
                    Clear Filters
                  </Button>
                </div>
              </Card>
            ) : (
              currentJobs.map((job) => {
                const maxRequirements = 4;
                const displayRequirements = job.requirements.slice(0, maxRequirements);
                const hasMoreRequirements = job.requirements.length > maxRequirements;
                const slug = jobSlug(job);
                const detailHref = `/jobs/${slug}`;
                const applyHref = getJobApplyUrl(job);

                return (
                  <Card
                    key={job.id}
                    className="rounded-3xl border-gray-200 p-8 hover:shadow-2xl transition-all duration-300 group min-h-[460px] flex flex-col"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 flex-1">
                      <div className="flex-1 space-y-4 flex flex-col">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link href={detailHref}>
                                <h3 className="text-2xl text-gray-900 group-hover:text-teal-600 transition-colors">
                                  {job.title}
                                </h3>
                              </Link>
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
                              <Badge
                                variant="secondary"
                                className="rounded-full bg-gray-200 text-gray-600"
                              >
                                +{job.requirements.length - maxRequirements} more
                              </Badge>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-sm">
                          <DollarSign className="w-4 h-4 text-gray-400" />
                          <span className="text-gray-600">{job.salary}</span>
                        </div>

                        <div className="flex items-center gap-3 pt-2">
                          <button
                            type="button"
                            onClick={(e) => handleSaveJob(job.id, e)}
                            className="flex items-center gap-2 text-sm text-gray-600 hover:text-teal-600 transition-colors"
                          >
                            {savedJobs.includes(job.id) ? (
                              <BookmarkCheck className="w-5 h-5 text-teal-600" />
                            ) : (
                              <Bookmark className="w-5 h-5" />
                            )}
                            <span>{savedJobs.includes(job.id) ? "Saved" : "Save"}</span>
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShareMenuOpen(shareMenuOpen === job.id ? null : job.id);
                              }}
                              className="flex items-center gap-2 text-sm text-gray-600 hover:text-teal-600 transition-colors"
                            >
                              <Share2 className="w-5 h-5" />
                              <span>Share</span>
                            </button>
                            {shareMenuOpen === job.id && (
                              <div className="absolute z-10 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-2">
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "email", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <Mail className="w-4 h-4" />
                                  Email
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "whatsapp", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center">💬</span>
                                  WhatsApp
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "teams", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center">👥</span>
                                  Teams
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "x", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center">𝕏</span>
                                  X (Twitter)
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "facebook", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <Facebook className="w-4 h-4" />
                                  Facebook
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "linkedin", e)}
                                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-teal-50 flex items-center gap-2"
                                >
                                  <span className="w-4 h-4 flex items-center justify-center">in</span>
                                  LinkedIn
                                </button>
                                <div className="border-t border-gray-200 my-1" />
                                <button
                                  type="button"
                                  onClick={(e) => handleShareJob(job, "copy", e)}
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
                          asChild
                          className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl group/btn w-full lg:w-auto"
                        >
                          <Link href={detailHref}>
                            View Details
                            <ArrowRight className="w-4 h-4 ml-2 group-hover/btn:translate-x-1 transition-transform" />
                          </Link>
                        </Button>
                        <Button
                          asChild
                          variant="outline"
                          className="rounded-xl w-full lg:w-auto border-teal-600 text-teal-700 hover:bg-teal-50"
                        >
                          <Link href={applyHref}>
                            Apply Now
                            <Briefcase className="w-4 h-4 ml-2" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          {filteredJobs.length > 0 && totalPages > 1 && (
            <div className="mt-12">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      onClick={() => {
                        if (currentPage > 1) {
                          goToPage(currentPage - 1);
                        }
                      }}
                      className={currentPage === 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                    />
                  </PaginationItem>

                  {getPageNumbers().map((pageNum, index) =>
                    pageNum === "ellipsis" ? (
                      <PaginationItem key={`ellipsis-${index}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={pageNum}>
                        <PaginationLink
                          onClick={() => goToPage(pageNum as number)}
                          isActive={currentPage === pageNum}
                          className="cursor-pointer"
                        >
                          {pageNum}
                        </PaginationLink>
                      </PaginationItem>
                    ),
                  )}

                  <PaginationItem>
                    <PaginationNext
                      onClick={() => {
                        if (currentPage < totalPages) {
                          goToPage(currentPage + 1);
                        }
                      }}
                      className={
                        currentPage === totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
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
              Join a mission-driven team that&apos;s transforming healthcare across Europe.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mb-16">
            {values.map((value, index) => (
              <Card
                key={index}
                className="rounded-3xl border-gray-200 p-8 text-center hover:shadow-xl transition-all duration-300 group"
              >
                <div className="w-16 h-16 bg-gradient-to-br from-teal-100 to-cyan-100 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                  <div className="text-teal-600">{value.icon}</div>
                </div>
                <h3 className="text-xl text-gray-900 mb-3">{value.title}</h3>
                <p className="text-gray-600 leading-relaxed">{value.description}</p>
              </Card>
            ))}
          </div>

          <div className="mb-16">
            <h3 className="text-3xl text-gray-900 text-center mb-12">What We Offer</h3>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {benefits.map((benefit, index) => (
                <Card
                  key={index}
                  className="rounded-3xl border-gray-200 p-6 hover:shadow-xl transition-all duration-300"
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-12 h-12 ${benefit.color} rounded-xl flex items-center justify-center flex-shrink-0`}
                    >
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
            <h2 className="text-4xl sm:text-5xl text-white">Ready to Make an Impact?</h2>
            <p className="text-xl text-teal-50 max-w-2xl mx-auto">
              Join our team and help us revolutionize healthcare for millions of people across
              Europe.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button
                size="lg"
                className="bg-white text-teal-600 hover:bg-gray-100 px-8 py-6 rounded-xl group"
                onClick={scrollToOpenPositions}
              >
                Browse Open Positions
                <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-white text-white px-8 py-6 rounded-xl gradient-button-hover-white"
              >
                <a href={getCultureUrl()} target="_blank" rel="noopener noreferrer">
                  Learn About Our Culture
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
