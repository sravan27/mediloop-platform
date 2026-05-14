import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/components/ui/use-toast";
import { UserRole } from "./SignupForm";
import { usePasswordSignupV2 } from "@/auth-v2/hooks/usePasswordSignupV2";

const RATE_LIMIT_KEY = "signup_rate_limit";

export const useSignup = () => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rateLimitExpiresAt, setRateLimitExpiresAt] = useState<number | null>(
    () => {
      const stored = localStorage.getItem(RATE_LIMIT_KEY);
      return stored ? parseInt(stored, 10) : null;
    },
  );
  const navigate = useNavigate();

  const v2Signup = usePasswordSignupV2();

  const handleSignup = async (
    email: string,
    password: string,
    name: string,
    role: UserRole,
    licenseNumber?: string,
    onRegistrationComplete?: (userId: string, role: string) => void,
  ) => {
    try {
      if (rateLimitExpiresAt && Date.now() < rateLimitExpiresAt) {
        toast({
          title: "Too many attempts",
          description: "Please wait before trying again",
          variant: "destructive",
        });
        return;
      }

      setIsSubmitting(true);

      const result = await v2Signup.signup(email, password, name, role);

      if (result.success) {
        if (
          (role === "pharmacist" || role === "doctor") &&
          onRegistrationComplete &&
          result.user
        ) {
          onRegistrationComplete(result.user.id, role);
        } else {
          navigate("/");
        }
      }
    } catch (error) {
      console.error("Signup error:", error);

      const signupFailures = parseInt(
        localStorage.getItem("signup_failures") || "0",
        10,
      );
      localStorage.setItem(
        "signup_failures",
        (signupFailures + 1).toString(),
      );

      if (signupFailures >= 2) {
        const expiresAt = Date.now() + 5 * 60 * 1000;
        localStorage.setItem(RATE_LIMIT_KEY, expiresAt.toString());
        setRateLimitExpiresAt(expiresAt);
      }

      let errorMessage = "An error occurred during signup. Please try again.";
      if (error instanceof Error) {
        errorMessage = error.message;
      }

      toast({
        title: "Signup failed",
        description: errorMessage,
        variant: "destructive",
      });

      throw error;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    handleSignup,
    isSubmitting,
    rateLimitExpiresAt,
  };
};
