import { useState, useEffect } from "react";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Separator } from "./ui/separator";
import { CheckCircle2, Upload, X, ArrowRight, ArrowLeft, Briefcase, User, FileText, Globe, Heart, Send, Lock, Eye, EyeOff, Save } from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "./ui/checkbox";
import { useAuth } from "./AuthContext";
import { projectId, publicAnonKey } from "../utils/supabase/client";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import {
  getCareersHomeUrl,
  getCareersLoginUrl,
} from "../../lib/publicAppUrls";

interface JobApplicationFormProps {
  jobId: string;
  jobTitle: string;
  onClose: () => void;
  onSuccess?: () => void;
}

interface ApplicationData {
  // Personal Information
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  portfolio: string;

  // Documents
  cv: File | null;
  coverLetter: string;

  // Background
  nationality: string;
  isVeteran: string;
  hasDisability: string;

  // Diversity (Optional for GDPR compliance)
  ageRange: string;
  ethnicity: string;
  gender: string;

  // About You
  knowAboutMediloop: string;
  whyWorkHere: string;

  // Consent
  diversityConsent: boolean;
}

const INITIAL_DATA: ApplicationData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  location: "",
  linkedin: "",
  portfolio: "",
  cv: null,
  coverLetter: "",
  nationality: "",
  isVeteran: "",
  hasDisability: "",
  ageRange: "",
  ethnicity: "",
  gender: "",
  knowAboutMediloop: "",
  whyWorkHere: "",
  diversityConsent: false,
};

export function JobApplicationForm({ jobId, jobTitle, onClose, onSuccess }: JobApplicationFormProps) {
  // CRITICAL: Immediate validation - block rendering if jobId is invalid
  if (!jobId || jobId === '0' || jobId.trim() === '') {
    console.error('❌ CRITICAL: JobApplicationForm received invalid jobId:', jobId);
    toast.error('Invalid job ID. Cannot load application form.');
    setTimeout(() => onClose(), 100); // Delay to allow toast to show
    return (
      <div className="text-center p-8">
        <p className="text-red-600">Invalid job ID. Redirecting...</p>
      </div>
    );
  }

  console.log('✅ JobApplicationForm: Rendering with valid jobId:', jobId);
  
  const { isAuthenticated, signUp, signIn, user } = useAuth();
  const navigate = useNavigate();
  
  // Validate jobId is provided and not empty
  useEffect(() => {
    if (!jobId || jobId.trim() === '' || jobId === '0') {
      console.error('❌ JobApplicationForm: Invalid jobId detected in useEffect:', jobId);
      toast.error('Invalid job ID. Please try again.');
      onClose();
    } else {
      console.log('✅ JobApplicationForm: Validated jobId in useEffect:', jobId);
    }
  }, [jobId, onClose]);
  
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<ApplicationData>(INITIAL_DATA);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Helper to get API URL for Supabase functions
  const getApiUrl = (path: string) => {
    return `https://${projectId}.supabase.co/functions/v1/make-server-0d065801${path}`;
  };

  // Helper to get headers with auth
  const getHeaders = () => ({
    "Content-Type": "application/json",
    "Authorization": `Bearer ${publicAnonKey}`,
  });

  // Load draft on mount
  useEffect(() => {
    const abortController = new AbortController();
    
    // Clean up any invalid drafts from localStorage
    const cleanupInvalidDrafts = () => {
      try {
        const keysToRemove: string[] = [];
        
        // Check all localStorage keys for invalid drafts
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith('job-application-draft-')) {
            const draftJobId = key.replace('job-application-draft-', '');
            
            // Mark invalid drafts for removal
            if (!draftJobId || draftJobId === '0' || draftJobId.trim() === '') {
              keysToRemove.push(key);
              console.warn('⚠️ Found invalid draft in localStorage:', key);
            }
          }
        }
        
        // Remove all invalid drafts
        keysToRemove.forEach(key => {
          localStorage.removeItem(key);
          console.log('✅ Removed invalid draft:', key);
        });
        
        if (keysToRemove.length > 0) {
          toast.info(`Cleaned up ${keysToRemove.length} invalid draft(s)`);
        }
      } catch (error) {
        console.error('Error cleaning up invalid drafts:', error);
      }
    };
    
    // Run cleanup first
    cleanupInvalidDrafts();
    
    const loadDraft = async () => {
      // Don't load draft if jobId is invalid
      if (!jobId || jobId === '0' || jobId.trim() === '') {
        console.error('❌ Cannot load draft: Invalid jobId:', jobId);
        return;
      }
      
      if (isAuthenticated && user?.email) {
        // Load from backend for authenticated users
        try {
          const response = await fetch(
            getApiUrl(`/api/job-applications/draft?jobId=${jobId}&email=${user.email}`),
            { 
              headers: getHeaders(),
              signal: abortController.signal 
            }
          );
          
          if (abortController.signal.aborted) return;
          
          if (response.ok) {
            const draft = await response.json();
            
            if (abortController.signal.aborted) return;
            
            if (draft) {
              // Verify the draft's jobId matches the current jobId
              if (draft.jobId !== jobId) {
                console.warn('⚠️ Draft jobId mismatch. Expected:', jobId, 'Got:', draft.jobId);
                toast.warning('Draft is for a different job. Starting fresh.');
                return;
              }
              
              // Restore form data from draft
              setFormData({
                ...draft.formData,
                cv: null, // Files can't be restored from JSON
              });
              setCurrentStep(draft.currentStep || 1);
              setDraftId(draft.id);
              setLastSaved(new Date(draft.updatedAt));
              toast.success("Your draft application has been loaded!");
            }
          }
        } catch (error: any) {
          if (error.name === 'AbortError') {
            return;
          }
          console.error("Error loading draft:", error);
        }
      } else {
        // Load from localStorage for anonymous users
        try {
          const localDraftKey = `job-application-draft-${jobId}`;
          const localDraft = localStorage.getItem(localDraftKey);
          if (localDraft) {
            const draft = JSON.parse(localDraft);
            
            // Verify the draft's jobId matches the current jobId
            if (draft.jobId && draft.jobId !== jobId) {
              console.warn('⚠️ LocalStorage draft jobId mismatch. Expected:', jobId, 'Got:', draft.jobId);
              toast.warning('Draft is for a different job. Starting fresh.');
              localStorage.removeItem(localDraftKey);
              return;
            }
            
            setFormData({
              ...draft.formData,
              cv: null, // Files can't be restore
            });
            setCurrentStep(draft.currentStep || 1);
            setLastSaved(new Date(draft.updatedAt));
            toast.success("Your draft application has been loaded from your browser!");
          }
        } catch (error) {
          console.error("Error loading draft from localStorage:", error);
        }
      }
    };

    loadDraft();
    
    return () => {
      abortController.abort();
    };
  }, [jobId, isAuthenticated, user]);

  // Auto-save draft every 30 seconds (for both authenticated and anonymous users)
  useEffect(() => {
    const interval = setInterval(() => {
      saveDraft(true); // Silent auto-save
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [formData, currentStep, isAuthenticated, user]);

  // Trigger confetti when success modal opens
  useEffect(() => {
    if (showSuccessModal) {
      // Fire confetti from multiple angles for celebration effect
      const duration = 3000;
      const animationEnd = Date.now() + duration;
      const defaults = { 
        startVelocity: 30, 
        spread: 360, 
        ticks: 60, 
        zIndex: 9999,
        colors: ['#14b8a6', '#06b6d4', '#0891b2', '#0e7490', '#0d9488']
      };

      const randomInRange = (min: number, max: number) => {
        return Math.random() * (max - min) + min;
      };

      const interval = setInterval(() => {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);
        
        // Fire confetti from left
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 }
        });
        
        // Fire confetti from right
        confetti({
          ...defaults,
          particleCount,
          origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 }
        });
      }, 250);

      return () => clearInterval(interval);
    }
  }, [showSuccessModal]);

  // Save draft function - supports both localStorage and backend
  const saveDraft = async (silent = false) => {
    setIsSavingDraft(true);

    try {
      const draftPayload = {
        id: draftId,
        jobId,
        jobTitle,
        formData: {
          ...formData,
          cv: null, // Don't save file in draft
        },
        currentStep,
        updatedAt: new Date().toISOString(),
      };

      if (isAuthenticated && user?.email) {
        // Save to backend for authenticated users
        const response = await fetch(getApiUrl("/api/job-applications/draft"), {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            ...draftPayload,
            email: user.email,
          }),
        });

        if (!response.ok) {
          throw new Error("Failed to save draft");
        }

        const savedDraft = await response.json();
        setDraftId(savedDraft.id);
        setLastSaved(new Date());
        
        if (!silent) {
          toast.success("Draft saved to your account!");
        }
      } else {
        // Save to localStorage for anonymous users
        const localDraftKey = `job-application-draft-${jobId}`;
        localStorage.setItem(localDraftKey, JSON.stringify(draftPayload));
        setLastSaved(new Date());
        
        if (!silent) {
          toast.success("Draft saved to your browser!");
        }
      }
    } catch (error) {
      console.error("Error saving draft:", error);
      if (!silent) {
        toast.error("Failed to save draft");
      }
    } finally {
      setIsSavingDraft(false);
    }
  };

  // Delete draft after successful submission
  const deleteDraft = async () => {
    if (isAuthenticated && draftId && user?.email) {
      // Delete from backend
      try {
        await fetch(getApiUrl(`/api/job-applications/draft/${draftId}?email=${user.email}`), {
          method: "DELETE",
          headers: getHeaders(),
        });
      } catch (error) {
        console.error("Error deleting draft:", error);
      }
    } else {
      // Delete from localStorage
      try {
        const localDraftKey = `job-application-draft-${jobId}`;
        localStorage.removeItem(localDraftKey);
      } catch (error) {
        console.error("Error deleting draft from localStorage:", error);
      }
    }
  };

  // Migrate localStorage draft to backend when user creates account
  const migrateLocalDraftToBackend = async (email: string) => {
    try {
      const localDraftKey = `job-application-draft-${jobId}`;
      const localDraft = localStorage.getItem(localDraftKey);
      
      if (localDraft) {
        const draft = JSON.parse(localDraft);
        
        // Save to backend
        const response = await fetch(getApiUrl("/api/job-applications/draft"), {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({
            ...draft,
            email: email,
          }),
        });

        if (response.ok) {
          const savedDraft = await response.json();
          setDraftId(savedDraft.id);
          
          // Remove from localStorage after successful migration
          localStorage.removeItem(localDraftKey);
          
          toast.success("Your draft has been saved to your account!");
        }
      }
    } catch (error) {
      console.error("Error migrating draft to backend:", error);
    }
  };

  // Calculate total steps - 7 if not authenticated, 6 if authenticated
  const totalSteps = isAuthenticated ? 6 : 7;

  const steps = isAuthenticated
    ? [
        { number: 1, title: "Personal Info", icon: User },
        { number: 2, title: "Documents", icon: FileText },
        { number: 3, title: "Background", icon: Globe },
        { number: 4, title: "Diversity", icon: Heart },
        { number: 5, title: "About You", icon: Briefcase },
        { number: 6, title: "Review", icon: Eye },
      ]
    : [
        { number: 1, title: "Personal Info", icon: User },
        { number: 2, title: "Documents", icon: FileText },
        { number: 3, title: "Background", icon: Globe },
        { number: 4, title: "Diversity", icon: Heart },
        { number: 5, title: "About You", icon: Briefcase },
        { number: 6, title: "Review", icon: Eye },
        { number: 7, title: "Create Account", icon: Lock },
      ];

  const ageRanges = [
    "18-27",
    "28-37",
    "38-47",
    "48-57",
    "58+",
    "Prefer not to say"
  ];

  const ethnicities = [
    "Asian",
    "Black or African",
    "Hispanic or Latino",
    "Middle Eastern or North African",
    "Native American or Alaska Native",
    "Native Hawaiian or Pacific Islander",
    "White or Caucasian",
    "Two or more ethnicities",
    "Other",
    "Prefer not to say"
  ];

  const genders = [
    "Male",
    "Female",
    "Non-binary",
    "Prefer to self-describe",
    "Prefer not to say"
  ];

  const yesNoOptions = [
    "Yes",
    "No",
    "Prefer not to say"
  ];

  // Common European nationalities
  const nationalities = [
    "Afghan", "Albanian", "Algerian", "American", "Andorran", "Angolan", "Argentine", "Armenian",
    "Australian", "Austrian", "Azerbaijani", "Bangladeshi", "Belgian", "Bolivian", "Bosnian",
    "Brazilian", "British", "Bulgarian", "Canadian", "Chilean", "Chinese", "Colombian", "Croatian",
    "Cuban", "Cypriot", "Czech", "Danish", "Dominican", "Dutch", "Ecuadorian", "Egyptian",
    "Estonian", "Ethiopian", "Filipino", "Finnish", "French", "German", "Ghanaian", "Greek",
    "Guatemalan", "Haitian", "Honduran", "Hungarian", "Icelandic", "Indian", "Indonesian", "Iranian",
    "Iraqi", "Irish", "Israeli", "Italian", "Jamaican", "Japanese", "Jordanian", "Kenyan",
    "Korean", "Latvian", "Lebanese", "Libyan", "Lithuanian", "Luxembourgish", "Macedonian",
    "Malaysian", "Maltese", "Mexican", "Moldovan", "Moroccan", "Nepali", "New Zealander",
    "Nigerian", "Norwegian", "Pakistani", "Palestinian", "Panamanian", "Peruvian", "Polish",
    "Portuguese", "Romanian", "Russian", "Saudi Arabian", "Serbian", "Singaporean", "Slovak",
    "Slovenian", "South African", "Spanish", "Swedish", "Swiss", "Syrian", "Taiwanese", "Thai",
    "Tunisian", "Turkish", "Ukrainian", "United Arab Emirates", "Uruguayan", "Venezuelan",
    "Vietnamese", "Other"
  ];

  const updateFormData = (field: keyof ApplicationData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error for this field when user starts typing
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};

    switch (step) {
      case 1: // Personal Information
        if (!formData.firstName.trim()) newErrors.firstName = "First name is required";
        if (!formData.lastName.trim()) newErrors.lastName = "Last name is required";
        if (!formData.email.trim()) {
          newErrors.email = "Email is required";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
          newErrors.email = "Please enter a valid email";
        }
        if (!formData.phone.trim()) newErrors.phone = "Phone number is required";
        if (!formData.location.trim()) newErrors.location = "Location is required";
        break;

      case 2: // Documents
        if (!formData.cv) newErrors.cv = "CV/Resume is required";
        if (!formData.coverLetter.trim()) newErrors.coverLetter = "Cover letter is required";
        if (formData.coverLetter.trim() && formData.coverLetter.trim().length < 100) {
          newErrors.coverLetter = "Cover letter should be at least 100 characters";
        }
        break;

      case 3: // Background
        if (!formData.nationality) newErrors.nationality = "Nationality is required";
        if (!formData.isVeteran) newErrors.isVeteran = "Please select an option";
        if (!formData.hasDisability) newErrors.hasDisability = "Please select an option";
        break;

      case 4: // Diversity - All optional but require consent
        // No required fields, but if any diversity field is filled, consent is needed
        const hasDiversityData = formData.ageRange || formData.ethnicity || formData.gender;
        if (hasDiversityData && !formData.diversityConsent) {
          newErrors.diversityConsent = "Please consent to diversity data collection";
        }
        break;

      case 5: // About You
        if (!formData.knowAboutMediloop.trim()) {
          newErrors.knowAboutMediloop = "This field is required";
        } else if (formData.knowAboutMediloop.trim().length < 50) {
          newErrors.knowAboutMediloop = "Please provide at least 50 characters";
        }
        if (!formData.whyWorkHere.trim()) {
          newErrors.whyWorkHere = "This field is required";
        } else if (formData.whyWorkHere.trim().length < 100) {
          newErrors.whyWorkHere = "Please provide at least 100 characters";
        }
        break;

      case 6: // Review
        // No validation needed, just a review step
        break;

      case 7: // Create Account
        if (!password.trim()) newErrors.password = "Password is required";
        if (!confirmPassword.trim()) newErrors.confirmPassword = "Confirm password is required";
        if (password.trim() && confirmPassword.trim() && password !== confirmPassword) {
          newErrors.confirmPassword = "Passwords do not match";
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, totalSteps));
    } else {
      toast.error("Please fill in all required fields correctly");
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(prev - 1, 1));
  };

  const handleStepClick = (stepNumber: number) => {
    // Allow navigation to previous steps or completed steps
    if (stepNumber < currentStep) {
      setCurrentStep(stepNumber);
    } 
    // Allow navigation to next step only if current step is valid
    else if (stepNumber === currentStep + 1) {
      if (validateStep(currentStep)) {
        setCurrentStep(stepNumber);
      } else {
        toast.error("Please complete the current step first");
      }
    }
    // Don't allow skipping steps
    else if (stepNumber > currentStep + 1) {
      toast.error("Please complete the previous steps first");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error("File size must be less than 5MB");
        return;
      }
      // Validate file type
      const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ];
      if (!allowedTypes.includes(file.type)) {
        toast.error("Please upload a PDF or Word document");
        return;
      }
      updateFormData("cv", file);
    }
  };

  const handleRemoveFile = () => {
    updateFormData("cv", null);
  };

  const handleSubmit = async () => {
    if (!validateStep(currentStep)) {
      toast.error("Please fill in all required fields correctly");
      return;
    }

    setIsSubmitting(true);

    try {
      // Convert file to base64 for storage
      let cvBase64 = "";
      if (formData.cv) {
        const reader = new FileReader();
        cvBase64 = await new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(formData.cv as File);
        });
      }

      const applicationPayload = {
        jobId,
        jobTitle,
        ...formData,
        cv: cvBase64,
        cvFileName: formData.cv?.name || "",
        submittedAt: new Date().toISOString(),
      };

      // Send to backend - authenticated user already has account
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/recruitment/applications`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify({
          jobId,
          jobTitle,
          applicationData: applicationPayload
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to submit application");
      }

      const result = await response.json();
      console.log("✅ Application submitted successfully:", result);

      // Delete draft after successful submission
      deleteDraft();

      // Show success modal
      setShowSuccessModal(true);
    } catch (error) {
      console.error("Error submitting application:", error);
      toast.error(`Failed to submit application: ${error instanceof Error ? error.message : 'Please try again'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAccount = async () => {
    if (!validateStep(currentStep)) {
      toast.error("Please fill in all required fields correctly");
      return;
    }

    setIsSubmitting(true);

    try {
      // Convert file to base64 for storage
      let cvBase64 = "";
      if (formData.cv) {
        const reader = new FileReader();
        cvBase64 = await new Promise((resolve) => {
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(formData.cv as File);
        });
      }

      const applicationPayload = {
        jobId,
        jobTitle,
        ...formData,
        cv: cvBase64,
        cvFileName: formData.cv?.name || "",
        submittedAt: new Date().toISOString(),
      };

      // Validate jobId before submission
      if (!jobId || jobId.trim() === '' || jobId === '0') {
        console.error('❌ BLOCKED SUBMISSION: jobId is invalid:', { 
          jobId, 
          type: typeof jobId,
          isEmpty: jobId === '',
          isZero: jobId === '0'
        });
        toast.error('Invalid job ID. Cannot submit application.');
        setIsSubmitting(false);
        return;
      }

      console.log('✅ Pre-submission validation passed. JobId:', jobId);

      // Prepare submission payload
      const submissionPayload = {
        email: formData.email,
        password: password,
        name: `${formData.firstName} ${formData.lastName}`,
        jobId,
        jobTitle,
        applicationData: applicationPayload
      };

      // Log what we're sending
      console.log('🚀 Sending application submission:');
      console.log('   JobId:', jobId);
      console.log('   JobId type:', typeof jobId);
      console.log('   JobId === "0":', jobId === '0');
      console.log('   JobId === 0:', jobId === 0);
      console.log('   JobTitle:', jobTitle);
      console.log('   Email:', formData.email);
      console.log('   Full payload:', JSON.stringify(submissionPayload, null, 2));

      // Submit application to backend (creates user + application)
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-0d065801/recruitment/applications/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${publicAnonKey}`
        },
        body: JSON.stringify(submissionPayload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to submit application");
      }

      const result = await response.json();
      console.log("✅ Application submitted successfully:", result);
      
      // Check if user already existed
      if (result.userExisted) {
        toast.success("Application submitted! Your application has been added to your existing account.");
      }

      // Migrate localStorage draft to backend (if any exists for other jobs)
      await migrateLocalDraftToBackend(formData.email);

      // Delete draft after successful submission
      deleteDraft();

      // Show success modal
      setShowSuccessModal(true);
    } catch (error) {
      console.error("Error submitting application:", error);
      toast.error("Failed to submit application. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Personal Information</h3>
              <p className="text-gray-600">Let's start with your basic information</p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="firstName">
                  First Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="firstName"
                  value={formData.firstName}
                  onChange={(e) => updateFormData("firstName", e.target.value)}
                  className={`rounded-xl ${errors.firstName ? "border-red-500" : ""}`}
                  placeholder="John"
                />
                {errors.firstName && (
                  <p className="text-sm text-red-500">{errors.firstName}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="lastName">
                  Last Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="lastName"
                  value={formData.lastName}
                  onChange={(e) => updateFormData("lastName", e.target.value)}
                  className={`rounded-xl ${errors.lastName ? "border-red-500" : ""}`}
                  placeholder="Doe"
                />
                {errors.lastName && (
                  <p className="text-sm text-red-500">{errors.lastName}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">
                Email Address <span className="text-red-500">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => updateFormData("email", e.target.value)}
                className={`rounded-xl ${errors.email ? "border-red-500" : ""}`}
                placeholder="john.doe@example.com"
              />
              {errors.email && (
                <p className="text-sm text-red-500">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">
                Phone Number <span className="text-red-500">*</span>
              </Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => updateFormData("phone", e.target.value)}
                className={`rounded-xl ${errors.phone ? "border-red-500" : ""}`}
                placeholder="+352 123 456 789"
              />
              {errors.phone && (
                <p className="text-sm text-red-500">{errors.phone}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="location">
                Current Location <span className="text-red-500">*</span>
              </Label>
              <Input
                id="location"
                value={formData.location}
                onChange={(e) => updateFormData("location", e.target.value)}
                className={`rounded-xl ${errors.location ? "border-red-500" : ""}`}
                placeholder="Luxembourg City, Luxembourg"
              />
              {errors.location && (
                <p className="text-sm text-red-500">{errors.location}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="linkedin">LinkedIn Profile (Optional)</Label>
              <Input
                id="linkedin"
                value={formData.linkedin}
                onChange={(e) => updateFormData("linkedin", e.target.value)}
                className="rounded-xl"
                placeholder="https://linkedin.com/in/yourprofile"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="portfolio">Portfolio/Website (Optional)</Label>
              <Input
                id="portfolio"
                value={formData.portfolio}
                onChange={(e) => updateFormData("portfolio", e.target.value)}
                className="rounded-xl"
                placeholder="https://yourportfolio.com"
              />
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Documents</h3>
              <p className="text-gray-600">Upload your CV and write a cover letter</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cv">
                CV/Resume <span className="text-red-500">*</span>
              </Label>
              <p className="text-sm text-gray-500">Upload your CV in PDF or Word format (max 5MB)</p>
              
              {!formData.cv ? (
                <div className="relative">
                  <input
                    id="cv"
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  <label
                    htmlFor="cv"
                    className={`flex items-center justify-center gap-3 w-full p-8 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${
                      errors.cv
                        ? "border-red-500 bg-red-50 hover:bg-red-100"
                        : "border-gray-300 bg-gray-50 hover:bg-gray-100"
                    }`}
                  >
                    <Upload className="w-6 h-6 text-gray-400" />
                    <div className="text-center">
                      <p className="text-gray-700">Click to upload your CV</p>
                      <p className="text-sm text-gray-500">PDF or Word document</p>
                    </div>
                  </label>
                </div>
              ) : (
                <Card className="p-4 rounded-xl border-teal-200 bg-teal-50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-teal-600 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="text-gray-900">{formData.cv.name}</p>
                        <p className="text-sm text-gray-500">
                          {(formData.cv.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleRemoveFile}
                      className="hover:bg-red-100 hover:text-red-600"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>
              )}
              {errors.cv && (
                <p className="text-sm text-red-500">{errors.cv}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="coverLetter">
                Cover Letter / Motivation Letter <span className="text-red-500">*</span>
              </Label>
              <p className="text-sm text-gray-500">
                Tell us why you're interested in this position (minimum 100 characters)
              </p>
              <Textarea
                id="coverLetter"
                value={formData.coverLetter}
                onChange={(e) => updateFormData("coverLetter", e.target.value)}
                className={`rounded-xl min-h-[200px] ${errors.coverLetter ? "border-red-500" : ""}`}
                placeholder="Write your cover letter here..."
              />
              <div className="flex items-center justify-between text-sm">
                <span className={`${
                  formData.coverLetter.length < 100 ? "text-red-500" : "text-teal-600"
                }`}>
                  {formData.coverLetter.length} / 100 characters minimum
                </span>
              </div>
              {errors.coverLetter && (
                <p className="text-sm text-red-500">{errors.coverLetter}</p>
              )}
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Background Information</h3>
              <p className="text-gray-600">Help us understand your background</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="nationality">
                Nationality <span className="text-red-500">*</span>
              </Label>
              <Select
                value={formData.nationality}
                onValueChange={(value) => updateFormData("nationality", value)}
              >
                <SelectTrigger
                  id="nationality"
                  className={`rounded-xl ${errors.nationality ? "border-red-500" : ""}`}
                >
                  <SelectValue placeholder="Select your nationality" />
                </SelectTrigger>
                <SelectContent>
                  {nationalities.map((nat) => (
                    <SelectItem key={nat} value={nat}>
                      {nat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.nationality && (
                <p className="text-sm text-red-500">{errors.nationality}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="isVeteran">
                Are you a veteran? <span className="text-red-500">*</span>
              </Label>
              <Select
                value={formData.isVeteran}
                onValueChange={(value) => updateFormData("isVeteran", value)}
              >
                <SelectTrigger
                  id="isVeteran"
                  className={`rounded-xl ${errors.isVeteran ? "border-red-500" : ""}`}
                >
                  <SelectValue placeholder="Select an option" />
                </SelectTrigger>
                <SelectContent>
                  {yesNoOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.isVeteran && (
                <p className="text-sm text-red-500">{errors.isVeteran}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="hasDisability">
                Do you have a disability? <span className="text-red-500">*</span>
              </Label>
              <p className="text-sm text-gray-500">
                This information helps us ensure we can provide appropriate accommodations
              </p>
              <Select
                value={formData.hasDisability}
                onValueChange={(value) => updateFormData("hasDisability", value)}
              >
                <SelectTrigger
                  id="hasDisability"
                  className={`rounded-xl ${errors.hasDisability ? "border-red-500" : ""}`}
                >
                  <SelectValue placeholder="Select an option" />
                </SelectTrigger>
                <SelectContent>
                  {yesNoOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.hasDisability && (
                <p className="text-sm text-red-500">{errors.hasDisability}</p>
              )}
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Diversity & Inclusion</h3>
              <p className="text-gray-600">All fields in this section are optional</p>
            </div>

            <Card className="p-6 rounded-xl bg-teal-50 border-teal-200">
              <div className="flex gap-3">
                <Heart className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="text-sm text-gray-900">
                    <strong>Why we collect this data:</strong> We're committed to building a diverse and inclusive workplace. 
                    This information helps us monitor our progress and identify areas for improvement.
                  </p>
                  <p className="text-sm text-gray-600">
                    In compliance with GDPR (Luxembourg & France), this data is:
                  </p>
                  <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                    <li>Completely optional</li>
                    <li>Stored separately from your application</li>
                    <li>Used only for diversity monitoring</li>
                    <li>Never used in hiring decisions</li>
                  </ul>
                </div>
              </div>
            </Card>

            <div className="space-y-2">
              <Label htmlFor="ageRange">Age Range (Optional)</Label>
              <Select
                value={formData.ageRange}
                onValueChange={(value) => updateFormData("ageRange", value)}
              >
                <SelectTrigger id="ageRange" className="rounded-xl">
                  <SelectValue placeholder="Select your age range" />
                </SelectTrigger>
                <SelectContent>
                  {ageRanges.map((range) => (
                    <SelectItem key={range} value={range}>
                      {range}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ethnicity">Ethnicity (Optional)</Label>
              <Select
                value={formData.ethnicity}
                onValueChange={(value) => updateFormData("ethnicity", value)}
              >
                <SelectTrigger id="ethnicity" className="rounded-xl">
                  <SelectValue placeholder="Select your ethnicity" />
                </SelectTrigger>
                <SelectContent>
                  {ethnicities.map((eth) => (
                    <SelectItem key={eth} value={eth}>
                      {eth}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="gender">Gender Identity (Optional)</Label>
              <Select
                value={formData.gender}
                onValueChange={(value) => updateFormData("gender", value)}
              >
                <SelectTrigger id="gender" className="rounded-xl">
                  <SelectValue placeholder="Select your gender identity" />
                </SelectTrigger>
                <SelectContent>
                  {genders.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {(formData.ageRange || formData.ethnicity || formData.gender) && (
              <div className="space-y-2">
                <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-xl">
                  <Checkbox
                    id="diversityConsent"
                    checked={formData.diversityConsent}
                    onCheckedChange={(checked) => updateFormData("diversityConsent", checked)}
                    className={errors.diversityConsent ? "border-red-500" : ""}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="diversityConsent" className="cursor-pointer">
                      I consent to the collection and processing of this diversity data for 
                      monitoring purposes only <span className="text-red-500">*</span>
                    </Label>
                    {errors.diversityConsent && (
                      <p className="text-sm text-red-500">{errors.diversityConsent}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case 5:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Tell Us About Yourself</h3>
              <p className="text-gray-600">Help us understand your motivation and fit</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="knowAboutMediloop">
                What do you know about Mediloop? <span className="text-red-500">*</span>
              </Label>
              <p className="text-sm text-gray-500">
                Tell us what you've learned about our company and mission (minimum 50 characters)
              </p>
              <Textarea
                id="knowAboutMediloop"
                value={formData.knowAboutMediloop}
                onChange={(e) => updateFormData("knowAboutMediloop", e.target.value)}
                className={`rounded-xl min-h-[150px] ${errors.knowAboutMediloop ? "border-red-500" : ""}`}
                placeholder="Share your understanding of Mediloop's mission, products, and impact..."
              />
              <div className="flex items-center justify-between text-sm">
                <span className={`${
                  formData.knowAboutMediloop.length < 50 ? "text-red-500" : "text-teal-600"
                }`}>
                  {formData.knowAboutMediloop.length} / 50 characters minimum
                </span>
              </div>
              {errors.knowAboutMediloop && (
                <p className="text-sm text-red-500">{errors.knowAboutMediloop}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="whyWorkHere">
                Why do you want to work for Mediloop? <span className="text-red-500">*</span>
              </Label>
              <p className="text-sm text-gray-500">
                Explain your motivation for joining our team (minimum 100 characters)
              </p>
              <Textarea
                id="whyWorkHere"
                value={formData.whyWorkHere}
                onChange={(e) => updateFormData("whyWorkHere", e.target.value)}
                className={`rounded-xl min-h-[200px] ${errors.whyWorkHere ? "border-red-500" : ""}`}
                placeholder="Tell us what excites you about this opportunity and why you'd be a great fit for Mediloop..."
              />
              <div className="flex items-center justify-between text-sm">
                <span className={`${
                  formData.whyWorkHere.length < 100 ? "text-red-500" : "text-teal-600"
                }`}>
                  {formData.whyWorkHere.length} / 100 characters minimum
                </span>
              </div>
              {errors.whyWorkHere && (
                <p className="text-sm text-red-500">{errors.whyWorkHere}</p>
              )}
            </div>

            <Card className="p-6 rounded-xl bg-gradient-to-br from-teal-50 to-cyan-50 border-teal-200">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-teal-600" />
                  <p className="text-gray-900">Review Your Application</p>
                </div>
                <p className="text-sm text-gray-600">
                  Before submitting, please review all the information you've provided. 
                  You can go back to any step to make changes.
                </p>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Personal information is complete
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    CV and cover letter uploaded
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Background information provided
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Ready to submit
                  </li>
                </ul>
              </div>
            </Card>
          </div>
        );

      case 6:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Review Your Application</h3>
              <p className="text-gray-600">Please review all information before submitting</p>
            </div>

            {/* Personal Information */}
            <Card className="p-6 rounded-xl">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <User className="w-5 h-5 text-teal-600" />
                  <h4 className="text-gray-900">Personal Information</h4>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(1)}
                  className="text-teal-600 hover:text-teal-700 hover:bg-teal-50 rounded-xl"
                >
                  Edit
                </Button>
              </div>
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Name</p>
                  <p className="text-gray-900">{formData.firstName} {formData.lastName}</p>
                </div>
                <div>
                  <p className="text-gray-500">Email</p>
                  <p className="text-gray-900">{formData.email}</p>
                </div>
                <div>
                  <p className="text-gray-500">Phone</p>
                  <p className="text-gray-900">{formData.phone}</p>
                </div>
                <div>
                  <p className="text-gray-500">Location</p>
                  <p className="text-gray-900">{formData.location}</p>
                </div>
                {formData.linkedin && (
                  <div>
                    <p className="text-gray-500">LinkedIn</p>
                    <p className="text-gray-900 truncate">{formData.linkedin}</p>
                  </div>
                )}
                {formData.portfolio && (
                  <div>
                    <p className="text-gray-500">Portfolio</p>
                    <p className="text-gray-900 truncate">{formData.portfolio}</p>
                  </div>
                )}
              </div>
            </Card>

            {/* Documents */}
            <Card className="p-6 rounded-xl">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-teal-600" />
                  <h4 className="text-gray-900">Documents</h4>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(2)}
                  className="text-teal-600 hover:text-teal-700 hover:bg-teal-50 rounded-xl"
                >
                  Edit
                </Button>
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-gray-500 mb-2">CV/Resume</p>
                  {formData.cv && (
                    <div className="flex items-center gap-3 p-3 bg-teal-50 rounded-lg border border-teal-200">
                      <FileText className="w-5 h-5 text-teal-600" />
                      <div>
                        <p className="text-gray-900">{formData.cv.name}</p>
                        <p className="text-xs text-gray-500">
                          {(formData.cv.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-gray-500 mb-2">Cover Letter</p>
                  <div className="p-4 bg-gray-50 rounded-lg max-h-40 overflow-y-auto">
                    <p className="text-gray-900 text-sm whitespace-pre-wrap">
                      {formData.coverLetter}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Background */}
            <Card className="p-6 rounded-xl">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Globe className="w-5 h-5 text-teal-600" />
                  <h4 className="text-gray-900">Background Information</h4>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(3)}
                  className="text-teal-600 hover:text-teal-700 hover:bg-teal-50 rounded-xl"
                >
                  Edit
                </Button>
              </div>
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Nationality</p>
                  <p className="text-gray-900">{formData.nationality}</p>
                </div>
                <div>
                  <p className="text-gray-500">Veteran Status</p>
                  <p className="text-gray-900">{formData.isVeteran}</p>
                </div>
                <div>
                  <p className="text-gray-500">Disability Status</p>
                  <p className="text-gray-900">{formData.hasDisability}</p>
                </div>
              </div>
            </Card>

            {/* Diversity Data - Only show if any field is filled */}
            {(formData.ageRange || formData.ethnicity || formData.gender) && (
              <Card className="p-6 rounded-xl bg-teal-50 border-teal-200">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Heart className="w-5 h-5 text-teal-600" />
                    <h4 className="text-gray-900">Diversity Information (Optional)</h4>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCurrentStep(4)}
                    className="text-teal-600 hover:text-teal-700 hover:bg-teal-100 rounded-xl"
                  >
                    Edit
                  </Button>
                </div>
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  {formData.ageRange && (
                    <div>
                      <p className="text-gray-500">Age Range</p>
                      <p className="text-gray-900">{formData.ageRange}</p>
                    </div>
                  )}
                  {formData.ethnicity && (
                    <div>
                      <p className="text-gray-500">Ethnicity</p>
                      <p className="text-gray-900">{formData.ethnicity}</p>
                    </div>
                  )}
                  {formData.gender && (
                    <div>
                      <p className="text-gray-500">Gender Identity</p>
                      <p className="text-gray-900">{formData.gender}</p>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* About You */}
            <Card className="p-6 rounded-xl">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-teal-600" />
                  <h4 className="text-gray-900">Motivation</h4>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentStep(5)}
                  className="text-teal-600 hover:text-teal-700 hover:bg-teal-50 rounded-xl"
                >
                  Edit
                </Button>
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-gray-500 mb-2">What do you know about Mediloop?</p>
                  <div className="p-4 bg-gray-50 rounded-lg max-h-32 overflow-y-auto">
                    <p className="text-gray-900 text-sm whitespace-pre-wrap">
                      {formData.knowAboutMediloop || <span className="text-gray-400 italic">Not provided</span>}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-gray-500 mb-2">Why do you want to work for Mediloop?</p>
                  <div className="p-4 bg-gray-50 rounded-lg max-h-32 overflow-y-auto">
                    <p className="text-gray-900 text-sm whitespace-pre-wrap">
                      {formData.whyWorkHere || <span className="text-gray-400 italic">Not provided</span>}
                    </p>
                  </div>
                </div>
              </div>
            </Card>

            {/* Submission Notice */}
            {isAuthenticated ? (
              <Card className="p-6 rounded-xl bg-gradient-to-br from-teal-50 to-cyan-50 border-teal-200">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    <p className="text-gray-900">Ready to Submit</p>
                  </div>
                  <p className="text-sm text-gray-600">
                    Click "Send Application" below to submit your application for {jobTitle}.
                    We'll review your application and get back to you within 5-7 business days.
                  </p>
                </div>
              </Card>
            ) : (
              <Card className="p-6 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-blue-600" />
                    <p className="text-gray-900">Almost Done!</p>
                  </div>
                  <p className="text-sm text-gray-600">
                    Click "Next Step" below to create your account and submit your application for {jobTitle}.
                  </p>
                </div>
              </Card>
            )}
          </div>
        );

      case 7:
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-2xl text-gray-900 mb-2">Create Account</h3>
              <p className="text-gray-600">Create an account to save your application</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">
                Password <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`rounded-xl pr-10 ${errors.password ? "border-red-500" : ""}`}
                  placeholder="Enter a strong password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="text-sm text-red-500">{errors.password}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">
                Confirm Password <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`rounded-xl pr-10 ${errors.confirmPassword ? "border-red-500" : ""}`}
                  placeholder="Re-enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-sm text-red-500">{errors.confirmPassword}</p>
              )}
            </div>

            <Card className="p-6 rounded-xl bg-gradient-to-br from-teal-50 to-cyan-50 border-teal-200">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-teal-600" />
                  <p className="text-gray-900">Review Your Application</p>
                </div>
                <p className="text-sm text-gray-600">
                  Before submitting, please review all the information you've provided. 
                  You can go back to any step to make changes.
                </p>
                <ul className="space-y-2 text-sm text-gray-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Personal information is complete
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    CV and cover letter uploaded
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Background information provided
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    Ready to submit
                  </li>
                </ul>
              </div>
            </Card>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-8">
      {/* Stepper Header */}
      <div className="space-y-4">
        <div className="flex items-center">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isCompleted = currentStep > step.number;
            const isCurrent = currentStep === step.number;

            return (
              <div key={step.number} className="flex items-center flex-1">
                <div className="flex flex-col items-center w-full">
                  <button
                    type="button"
                    onClick={() => handleStepClick(step.number)}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                      isCompleted
                        ? "bg-teal-600 text-white hover:bg-teal-700 cursor-pointer"
                        : isCurrent
                        ? "bg-teal-600 text-white ring-4 ring-teal-100"
                        : step.number === currentStep + 1
                        ? "bg-gray-200 text-gray-400 hover:bg-gray-300 cursor-pointer"
                        : "bg-gray-200 text-gray-400 cursor-not-allowed"
                    }`}
                    disabled={step.number > currentStep + 1}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="w-6 h-6" />
                    ) : (
                      <Icon className="w-6 h-6" />
                    )}
                  </button>
                  <p
                    className={`text-xs mt-2 text-center hidden sm:block ${
                      isCurrent ? "text-teal-600" : "text-gray-500"
                    }`}
                  >
                    {step.title}
                  </p>
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`h-1 flex-1 mx-2 rounded-full transition-all ${
                      isCompleted ? "bg-teal-600" : "bg-gray-200"
                    }`}
                    style={{ alignSelf: "center", marginTop: "-28px" }}
                  />
                )}
              </div>
            );
          })}
        </div>
        
        {/* Mobile step indicator */}
        <div className="sm:hidden text-center">
          <Badge className="bg-teal-600 text-white">
            Step {currentStep} of {totalSteps}: {steps[currentStep - 1].title}
          </Badge>
        </div>
      </div>

      <Separator />

      {/* Draft indicator - show for both authenticated and anonymous users */}
      {lastSaved && (
        <div className="text-center">
          <p className="text-sm text-gray-500">
            Draft auto-saved at {lastSaved.toLocaleTimeString()}
            {!isAuthenticated && " (saved in your browser)"}
          </p>
        </div>
      )}

      {/* Form Content */}
      <div className="min-h-[400px]">{renderStepContent()}</div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between pt-6 border-t border-gray-200">
        <Button
          variant="outline"
          onClick={currentStep === 1 ? onClose : handleBack}
          className="rounded-xl"
          disabled={isSubmitting}
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          {currentStep === 1 ? "Cancel" : "Back"}
        </Button>

        <div className="flex items-center gap-3">
          {/* Save as Draft button - available for everyone */}
          {currentStep < totalSteps && (
            <Button
              variant="outline"
              onClick={() => saveDraft(false)}
              className="rounded-xl border-teal-600 text-teal-600 hover:bg-teal-50"
              disabled={isSavingDraft || isSubmitting}
            >
              {isSavingDraft ? (
                <>
                  <div className="w-4 h-4 border-2 border-teal-600 border-t-transparent rounded-full animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Save as Draft
                </>
              )}
            </Button>
          )}

          {/* Show different buttons based on current step and auth status */}
          {currentStep === 6 && isAuthenticated ? (
            // Review step for authenticated users - show Send Application
            <Button
              onClick={handleSubmit}
              className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl px-8"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Submitting...
                </>
              ) : (
                <>
                  Send Application
                  <Send className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          ) : currentStep === 7 ? (
            // Final step for non-authenticated users - Create Account & Submit
            <Button
              onClick={handleCreateAccount}
              className="bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl px-8"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Submitting...
                </>
              ) : (
                <>
                  Create Account & Submit
                  <Send className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          ) : (
            // All other steps - show Next Step
            <Button
              onClick={handleNext}
              className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
              disabled={isSubmitting}
            >
              Next Step
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          )}
        </div>
      </div>

      {/* Success Modal */}
      <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
        <DialogContent className="sm:max-w-[600px] p-0 overflow-hidden">
          <DialogTitle className="sr-only">Application Submitted Successfully</DialogTitle>
          <DialogDescription className="sr-only">
            Your job application for {jobTitle} has been successfully submitted to Mediloop. {isCreatingAccount ? "A new account has been created for you." : "The application has been added to your existing account."}
          </DialogDescription>
          <div className="relative">
            {/* Confetti effect background */}
            <div className="absolute inset-0 bg-gradient-to-br from-teal-50 via-cyan-50 to-blue-50 opacity-50"></div>
            
            <div className="relative p-8 sm:p-12 text-center space-y-6">
              {/* Success Icon */}
              <div className="mx-auto w-20 h-20 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full flex items-center justify-center animate-bounce">
                <CheckCircle2 className="w-12 h-12 text-white" />
              </div>

              {/* Success Message */}
              <div className="space-y-3">
                <h2 className="text-3xl sm:text-4xl text-gray-900">🎉 Application Submitted!</h2>
                <p className="text-lg text-gray-600 max-w-md mx-auto">
                  Thank you for applying to <span className="text-teal-600">{jobTitle}</span> at Mediloop!
                </p>
              </div>

              {/* Info Cards */}
              <div className="space-y-3 text-left bg-white rounded-2xl p-6 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 bg-teal-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Send className="w-4 h-4 text-teal-600" />
                  </div>
                  <div>
                    <h3 className="text-sm text-gray-900 mb-1">We've received your application</h3>
                    <p className="text-sm text-gray-600">
                      Our recruitment team will review it carefully and get back to you within 5-7 business days.
                    </p>
                  </div>
                </div>

                {isCreatingAccount && (
                  <div className="flex items-start gap-3 pt-3 border-t border-gray-100">
                    <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Lock className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <h3 className="text-sm text-gray-900 mb-1">Your account has been created</h3>
                      <p className="text-sm text-gray-600">
                        We've sent a verification email to <span className="text-teal-600">{formData.email}</span>. 
                        Please check your inbox and verify your email to activate your account.
                      </p>
                      <p className="text-xs text-gray-500 mt-2">
                        💡 Don't see the email? Check your spam folder.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-3 pt-4">
                {isCreatingAccount ? (
                  <>
                    <Button
                      onClick={() => {
                        setShowSuccessModal(false);
                        // Set flag to redirect to candidate portal after login
                        localStorage.setItem('mediloop_post_login_action', 'candidate_portal');
                        window.location.href = getCareersLoginUrl();
                      }}
                      className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6"
                    >
                      Go to Login
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                    <Button
                      onClick={() => {
                        setShowSuccessModal(false);
                        window.location.href = getCareersHomeUrl();
                      }}
                      variant="outline"
                      className="flex-1 border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl py-6"
                    >
                      Browse More Jobs
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      onClick={() => {
                        setShowSuccessModal(false);
                        window.location.href = getCareersHomeUrl();
                      }}
                      className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-700 hover:to-cyan-700 text-white rounded-xl py-6"
                    >
                      Browse More Jobs
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </Button>
                    <Button
                      onClick={() => {
                        setShowSuccessModal(false);
                        // Set flag to redirect to candidate portal after login
                        localStorage.setItem('mediloop_post_login_action', 'candidate_portal');
                        window.location.href = getCareersLoginUrl();
                      }}
                      variant="outline"
                      className="flex-1 border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl py-6"
                    >
                      Login to Your Account
                    </Button>
                  </>
                )}
              </div>

              {/* Footer Note */}
              <p className="text-xs text-gray-500 pt-4 border-t border-gray-200">
                Questions about your application? Contact us at <a href="mailto:careers@mediloop.com" className="text-teal-600 hover:underline">careers@mediloop.com</a>
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}