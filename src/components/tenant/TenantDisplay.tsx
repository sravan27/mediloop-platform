
import React from 'react';
import { useTenant } from '@/contexts/TenantContext';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { chatAppHeaderControlClass } from '@/lib/chatAppChrome';

export const TenantDisplay = () => {
  const { currentTenant, error, isPreviewMode } = useTenant();
  
  // Only show error in development mode
  if (error && process.env.NODE_ENV === 'development') {
    return (
      <Alert variant="destructive" className="mb-4">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Tenant Error</AlertTitle>
        <AlertDescription>
          {error.message}
        </AlertDescription>
      </Alert>
    );
  }
  
  // If loading, no tenant, or in preview mode, return null (render nothing)
  if (!currentTenant || isPreviewMode) {
    return null;
  }
  
  // If we have a tenant, show the tenant info
  return (
    <Badge
      variant="outline"
      className={cn(chatAppHeaderControlClass, "h-9 max-w-[min(100%,280px)] truncate px-3 py-0 font-normal")}
    >
      {currentTenant.name} ({currentTenant.domain})
    </Badge>
  );
};

export default TenantDisplay;
