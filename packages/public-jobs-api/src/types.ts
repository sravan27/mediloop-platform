export interface PublicJob {
  id: string;
  title: string;
  department: string;
  location: string;
  type: string;
  specialty: string;
  description: string;
  aboutRole: string[];
  responsibilities: string[];
  requirements: string[];
  niceToHave: string[];
  benefits: string[];
  hiringProcess: string[];
  teamInfo: string;
  salary: string;
  createdAt?: string;
  updatedAt?: string;
  status: "active" | "paused" | "closed";
  tags: string[];
  likes?: number;
  shares?: number;
  views?: number;
}

export interface JobFilters {
  specialty?: string;
  location?: string;
  type?: string;
  department?: string;
  search?: string;
  status?: "active" | "paused" | "closed";
  sortBy?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

export interface JobApplicationPayload {
  jobId: string;
  jobTitle: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  linkedin?: string;
  portfolio?: string;
  coverLetter: string;
  whyWorkHere: string;
  knowAboutMediloop?: string;
  nationality?: string;
  isVeteran?: string;
  hasDisability?: string;
  ageRange?: string;
  ethnicity?: string;
  gender?: string;
  diversityConsent?: boolean;
  cvBase64: string;
  cvFileName: string;
}

export interface GuestJobApplicationPayload extends JobApplicationPayload {
  password: string;
}
