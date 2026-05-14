/**
 * Slice 9-followup — `SignupFormV2`.
 *
 * The previous version of this file was a one-line passthrough to the
 * legacy `components/signup/SignupForm` (which itself routed through
 * `useSignup` and never passed Slice 9a's `workplaceKind` to the
 * register call). That meant the cabinet/clinic/pharmacy toggle we
 * added in Slice 9a never reached the user — the new tenant always
 * landed in Neon with `tenant_type = NULL`.
 *
 * This rewrite mirrors `LoginFormV2`'s two-step pattern:
 *   1. Email step    — single email input + OAuth buttons.
 *   2. Fields step   — `SignupFieldsV2` (which collects password,
 *                      full name, role and the new workplaceKind /
 *                      workplaceName / pharmacyName fields, and posts
 *                      to `/api/auth/register` via `usePasswordSignupV2`).
 *
 * The hook handles the post-signup redirect (`/verify-email?email=...`
 * or `/dashboard`) so this component doesn't navigate itself.
 */
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { SignupFieldsV2 } from "./SignupFieldsV2";
import { OAuthButtonsV2 } from "./OAuthButtonsV2";

interface SignupFormV2Props {
  /**
   * Callback invoked after the fields step submits successfully.
   * Optional — `usePasswordSignupV2` handles the navigation itself,
   * so this is mostly useful for tests / callers that want to also
   * close a modal or fire telemetry.
   */
  onSuccess?: () => void;
}

export const SignupFormV2 = ({ onSuccess }: SignupFormV2Props) => {
  const [email, setEmail] = useState("");
  const [showFields, setShowFields] = useState(false);
  const { toast } = useToast();

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      toast({
        variant: "destructive",
        title: "Email required",
        description: "Please enter your email address.",
      });
      return;
    }
    setEmail(trimmed);
    setShowFields(true);
  };

  const handleBackToEmail = () => {
    setShowFields(false);
  };

  const handleSignupSuccess = () => {
    onSuccess?.();
  };

  if (showFields) {
    return (
      <div className="space-y-4 text-left !text-start w-full">
        <Button
          type="button"
          variant="ghost"
          className="p-0 h-auto font-normal hover:bg-transparent mb-4"
          onClick={handleBackToEmail}
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to email
        </Button>

        <SignupFieldsV2
          email={email}
          onSuccess={handleSignupSuccess}
          onBack={handleBackToEmail}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 text-left !text-start w-full">
      <form onSubmit={handleContinue} className="space-y-4">
        <div className="space-y-2 text-start">
          <Label htmlFor="signup-email" className="text-start block">
            Email
          </Label>
          <Input
            id="signup-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <button
          type="submit"
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2"
        >
          Continue with Email
        </button>
      </form>

      <div className="mt-10">
        <OAuthButtonsV2 />
      </div>
    </div>
  );
};

export default SignupFormV2;
