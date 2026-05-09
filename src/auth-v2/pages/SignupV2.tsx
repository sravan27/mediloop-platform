/**
 * Slice 9-followup — `SignupV2` page.
 *
 * Pre-rewrite this page had a "step 2" that, after a successful
 * registration, showed `WorkplaceSelection` to pharmacists and doctors
 * so they could pick a workplace from a Supabase-backed table. After
 * Slice 9a the new tenant is created server-side at registration time
 * (with the right `tenant_type` for cabinet/clinic/pharmacy), so step 2
 * is now redundant — and the Supabase tables it queried don't even
 * exist on Neon, so it was actively broken.
 *
 * The page is therefore reduced to just rendering the new
 * `SignupFormV2` (a real two-step email→fields form that wires
 * Slice 9a's `workplaceKind` toggle into the registration payload).
 * `usePasswordSignupV2` handles the post-signup redirect to
 * `/verify-email`.
 */
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useSearchParams } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SignupFormV2 } from "../components/SignupFormV2";

const SignupV2 = () => {
  const [searchParams] = useSearchParams();
  const practiceInviteToken = searchParams.get("invite");

  return (
    <div className="container mx-auto flex items-center justify-center min-h-screen p-4">
      <Card className="w-full max-w-lg origin-center transform transition-all duration-700 ease-in-out hover:shadow-xl animate-[scale-in_0.7s_ease-out] motion-reduce:transition-none motion-reduce:hover:transform-none">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold">
            Create an Account
          </CardTitle>
          <CardDescription>
            Choose your account type and fill in your details
          </CardDescription>
        </CardHeader>
        <CardContent>
          {practiceInviteToken ? (
            <Alert className="mb-4">
              <AlertTitle>Practice invitation</AlertTitle>
              <AlertDescription>
                This signup link came from a Mediloop patient who invited your
                practice. When you register, choose <strong>Doctor</strong> as
                your account type so you can complete professional onboarding.
              </AlertDescription>
            </Alert>
          ) : null}
          <SignupFormV2 />
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <div className="text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary hover:underline">
              Login
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default SignupV2;
