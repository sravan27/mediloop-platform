import { useState } from "react";
import { authClient } from "@/services/authClient";
import { toast } from "@/components/ui/use-toast";
import {
  isSupplierPortalIntent,
  resolvePostLoginPath,
} from "@/lib/auth/resolvePostLoginPath";
import {
  fetchMyContexts,
  getStoredActiveContext,
  resolveDefaultContext,
} from "@/lib/activeContext";
import { applySupplierPortalContext } from "@/lib/auth/applySupplierPortalContext";
import {
  isConnectivityError,
  isLikelyConnectivityFailure,
  isNavigatorOffline,
} from "@/lib/network/connectivity";

interface LoginState {
  isLoading: boolean;
  error: string | null;
  isSuccess: boolean;
}

export const usePasswordLoginV2 = () => {
  const [state, setState] = useState<LoginState>({
    isLoading: false,
    error: null,
    isSuccess: false,
  });

  const login = async (email: string, password: string) => {
    setState({ isLoading: true, error: null, isSuccess: false });
    
    try {
      console.log('V2 Login: Attempting login with JWT auth service');
      const response = await authClient.login(email, password);
      
      console.log('V2 Login: Login successful', { 
        user: response.user,
        tokenExists: !!response.access_token 
      });
      
      setState({ isLoading: false, error: null, isSuccess: true });
      
      // Show success message
      toast({
        title: 'Login successful',
        description: 'Welcome back!'
      });
      
      const params =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      const returnTo = params.get("returnTo");
      const intent = params.get("intent");
      let memberships: Awaited<ReturnType<typeof fetchMyContexts>>["memberships"] =
        [];
      try {
        const contexts = await fetchMyContexts();
        memberships = contexts.memberships ?? [];
      } catch {
        // Fall back to JWT role only when contexts are unavailable.
      }
      const supplierContext = isSupplierPortalIntent(intent)
        ? applySupplierPortalContext(memberships)
        : null;
      const storedContext = getStoredActiveContext();
      const activeContext =
        supplierContext ??
        storedContext ??
        resolveDefaultContext(memberships, null, {
          preferPharmacyWorkspace: false,
        });
      const destination = resolvePostLoginPath({
        returnTo,
        intent,
        role: response.user?.role,
        memberships,
        activeContext,
      });
      window.location.href = destination;
      
      return { success: true, user: response.user };
    } catch (error) {
      console.error('V2 Login: Login failed', error);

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

      const errorMessage = error instanceof Error ? error.message : 'Login failed';
      
      // Show more helpful error messages
      let userFriendlyMessage = errorMessage;
      if (errorMessage.includes('No account found with this email address')) {
        userFriendlyMessage = 'No account found with this email address. Please sign up first or check your email address.';
      } else if (errorMessage.includes('Invalid email or password')) {
        userFriendlyMessage = 'Invalid email or password. Please check your credentials and try again.';
      } else if (errorMessage.includes('Please confirm your email')) {
        userFriendlyMessage = 'Please check your email and confirm your account before signing in.';
      }
      
      toast({
        variant: 'destructive',
        title: 'Login failed',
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
    login,
    resetState,
  };
};
