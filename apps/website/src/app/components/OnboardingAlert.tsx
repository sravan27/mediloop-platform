import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { UserPlus, Building2, X } from "lucide-react";
import { useState } from "react";

interface OnboardingAlertProps {
  isAuthenticated?: boolean;
}

export function OnboardingAlert({ isAuthenticated = false }: OnboardingAlertProps) {
  const [isDismissed, setIsDismissed] = useState(false);

  // Don't show if user is authenticated or has dismissed
  if (isAuthenticated || isDismissed) {
    return null;
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 mt-6">
      <Alert className="bg-gradient-to-r from-teal-50 to-cyan-50 border-teal-200 relative">
        <button
          onClick={() => setIsDismissed(true)}
          className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 transition-colors"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
        
        <AlertDescription className="pr-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-2">
              <p className="font-medium text-gray-900">
                Get started with Mediloop
              </p>
              <p className="text-sm text-gray-700">
                To unlock the full experience, connect to your GP and find your default pharmacy.
              </p>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 flex-shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="bg-white hover:bg-gray-50 border-teal-300 text-teal-700 hover:text-teal-800"
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Connect to GP
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-white hover:bg-gray-50 border-teal-300 text-teal-700 hover:text-teal-800"
              >
                <Building2 className="w-4 h-4 mr-2" />
                Find Pharmacy
              </Button>
            </div>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}