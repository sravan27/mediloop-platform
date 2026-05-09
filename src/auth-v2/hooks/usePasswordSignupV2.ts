
import { useState } from 'react';
import { authClient } from '@/services/authClient';
import { toast } from '@/components/ui/use-toast';
import {
  isConnectivityError,
  isLikelyConnectivityFailure,
  isNavigatorOffline,
} from '@/lib/network/connectivity';
import { getPublicAppOrigin } from '@/lib/publicAppUrl';

interface SignupState {
  isLoading: boolean;
  error: string | null;
  isSuccess: boolean;
}

export const usePasswordSignupV2 = () => {
  const [state, setState] = useState<SignupState>({
    isLoading: false,
    error: null,
    isSuccess: false,
  });

  /**
   * Slice 9a — `workplaceKind` is forwarded to the backend so the new tenant
   * row gets the right `tenant_type` (doctor_cabinet | clinic | pharmacy).
   * Doctors choose between cabinet and clinic; pharmacists pass 'pharmacy';
   * patients can omit it (defaults to personal_health server-side).
   */
  const signup = async (
    email: string,
    password: string,
    fullName: string,
    role: string = 'patient',
    options?: {
      workplaceKind?: 'cabinet' | 'clinic' | 'pharmacy' | 'personal_health';
      workplaceName?: string;
      pharmacyName?: string;
    },
  ) => {
    setState({ isLoading: true, error: null, isSuccess: false });

    try {
      console.log('V2 Signup: Attempting registration with JWT auth service');
      const response = await authClient.register(
        email,
        password,
        fullName,
        role,
        options,
      );

      console.log("V2 Signup: Registration successful", {
        user: response.user,
        tokenExists: Boolean(response.access_token),
        requiresVerification: response.requiresVerification,
      });

      setState({ isLoading: false, error: null, isSuccess: true });

      toast({
        title: "Registration successful",
        description:
          response.requiresVerification !== false
            ? "Check your email to verify your account, then sign in."
            : "Welcome! Your account has been created.",
      });

      const origin = getPublicAppOrigin();
      if (response.requiresVerification !== false) {
        window.location.href = `${origin}/verify-email?email=${encodeURIComponent(email)}`;
      } else {
        window.location.href = `${origin}/dashboard`;
      }
      
      return { success: true, user: response.user };
    } catch (error) {
      console.error('V2 Signup: Registration failed', error);

      if (isConnectivityError(error) || isLikelyConnectivityFailure(error)) {
        const msg =
          error instanceof Error
            ? error.message
            : "Check your internet connection and try again.";
        toast({
          variant: "destructive",
          title: "Connection problem",
          description: msg,
        });
        setState({
          isLoading: false,
          error: msg,
          isSuccess: false,
        });
        return { success: false, error: msg };
      }

      if (isNavigatorOffline()) {
        const msg =
          "You appear to be offline. Check your internet connection and try again.";
        toast({
          variant: "destructive",
          title: "Connection problem",
          description: msg,
        });
        setState({
          isLoading: false,
          error: msg,
          isSuccess: false,
        });
        return { success: false, error: msg };
      }

      const errorMessage = error instanceof Error ? error.message : 'Registration failed';
      
      // Show more helpful error messages
      let userFriendlyMessage = errorMessage;
      if (errorMessage.includes('An account with this email already exists')) {
        userFriendlyMessage = 'An account with this email already exists. Please use a different email or try logging in.';
      } else if (errorMessage.includes('Password must')) {
        userFriendlyMessage = errorMessage; // Password validation messages are already user-friendly
      } else if (errorMessage.includes('Invalid email format')) {
        userFriendlyMessage = 'Please enter a valid email address.';
      }
      
      toast({
        variant: 'destructive',
        title: 'Registration failed',
        description: userFriendlyMessage
      });
      
      setState({ isLoading: false, error: userFriendlyMessage, isSuccess: false });
      return { success: false, error: userFriendlyMessage };
    }
  };

  const resetState = () => {
    setState({ isLoading: false, error: null, isSuccess: false });
  };

  return {
    ...state,
    signup,
    resetState,
  };
};
