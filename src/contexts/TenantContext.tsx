
import React, { createContext, useState, useEffect, useContext } from 'react';
import { Tenant, getTenantFromHostname, fetchTenantInfo, fetchUserTenant } from '@/utils/tenancy';
import { useAuth } from "@/hooks/auth/useAuth";

interface TenantContextType {
  currentTenant: Tenant | null;
  isLoading: boolean;
  error: Error | null;
  isPreviewMode: boolean;
  switchTenant: (domain: string) => Promise<boolean>;
}

const TenantContext = createContext<TenantContextType>({
  currentTenant: null,
  isLoading: true,
  error: null,
  isPreviewMode: false,
  switchTenant: async () => false,
});

interface TenantProviderProps {
  children: React.ReactNode;
}

export const TenantProvider: React.FC<TenantProviderProps> = ({ children }) => {
  const [currentTenant, setCurrentTenant] = useState<Tenant | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);
  const { user, isAuthenticated } = useAuth();
  
  const initTenant = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      // Check if we're in a preview environment
      const isPreview = window.location.hostname.includes('lovable.app');
      setIsPreviewMode(isPreview);
      
      // Get tenant from hostname first
      const tenantDomain = getTenantFromHostname(window.location.hostname);
      
      if (tenantDomain) {
        console.debug("Detected tenant domain from hostname:", tenantDomain);
        
        // Fetch tenant information by domain
        const tenant = await fetchTenantInfo(tenantDomain);
        
        if (tenant) {
          console.debug("Setting current tenant from domain:", tenant);
          setCurrentTenant(tenant);
          
          // If user is authenticated, set tenant in profile
          if (isAuthenticated && user?.id) {
            await setTenantInSession(tenant.id, tenant.schema);
          }
          
          setIsLoading(false);
          return;
        }
      }
      
      // If no domain-based tenant found and user is authenticated, try user-based tenant
      if (isAuthenticated && user?.id) {
        console.debug("Resolving user tenant for:", user.id);
        
        const userTenant = await fetchUserTenant(user.id);
        
        if (userTenant) {
          console.debug("Setting current tenant from user:", userTenant);
          setCurrentTenant(userTenant);
          await setTenantInSession(userTenant.id, userTenant.schema);
        } else {
          console.debug("No tenant found for user, continuing without tenant context");
        }
      } else {
        console.debug("No authenticated user, continuing without tenant context");
      }
      
    } catch (err) {
      console.error('Error initializing tenant:', err);
      console.debug("Continuing without tenant context after error");
    } finally {
      setIsLoading(false);
    }
  };
  
  // Initialize tenant when component mounts or auth state changes
  useEffect(() => {
    initTenant();
  }, [isAuthenticated, user?.id]);
  
  // Helper function to set tenant in user profile
  const setTenantInSession = async (tenantId: string, tenantSchema: string): Promise<boolean> => {
    try {
      if (user?.id) {
        // For now, just log until API endpoints are implemented
        console.debug("setTenantInSession (stub):", {
          tenantId,
          tenantSchema,
          userId: user.id,
        });
      }
      
      return true;
    } catch (error) {
      console.error('Exception when setting tenant in session:', error);
      return false;
    }
  };
  
  const switchTenant = async (domain: string): Promise<boolean> => {
    try {
      setIsLoading(true);
      
      // Fetch new tenant information
      const tenant = await fetchTenantInfo(domain);
      
      if (!tenant) {
        setError(new Error(`Tenant "${domain}" not found or inactive`));
        return false;
      }
      
      // Set new tenant
      setCurrentTenant(tenant);
      
      // If user is authenticated, update profile
      if (isAuthenticated && user?.id) {
        await setTenantInSession(tenant.id, tenant.schema);
      }
      
      return true;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error switching tenant'));
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <TenantContext.Provider
      value={{
        currentTenant,
        isLoading,
        error,
        isPreviewMode,
        switchTenant,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
};

export const useTenant = () => useContext(TenantContext);

export default TenantContext;
