import { Link, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginFormV2 } from "../components/LoginFormV2";
import { useAuth } from "@/hooks/auth/useAuth";
import { Loader } from "lucide-react";
import {
  isSupplierPortalIntent,
  resolvePostLoginPath,
} from "@/lib/auth/resolvePostLoginPath";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useSupplierPortalEntry } from "@/hooks/auth/useSupplierPortalEntry";
import {
  fetchMyContexts,
  getStoredActiveContext,
  resolveDefaultContext,
} from "@/lib/activeContext";

const LoginV2 = () => {
  const { isAuthenticated, isLoading, profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const intent = searchParams.get("intent");
  const enterSupplierPortal = useSupplierPortalEntry();
  const [resolvingSupplier, setResolvingSupplier] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !profile?.role) return;

    if (isSupplierPortalIntent(intent)) {
      setResolvingSupplier(true);
      void enterSupplierPortal().finally(() => setResolvingSupplier(false));
      return;
    }

    void (async () => {
      let memberships: Awaited<ReturnType<typeof fetchMyContexts>>["memberships"] =
        [];
      try {
        const data = await fetchMyContexts();
        memberships = data.memberships ?? [];
      } catch {
        // Fall back to JWT role only when contexts are unavailable.
      }
      const storedContext = getStoredActiveContext();
      const activeContext =
        storedContext ??
        resolveDefaultContext(memberships, null, {
          preferPharmacyWorkspace: false,
        });
      const destination = resolvePostLoginPath({
        returnTo,
        role: profile.role,
        dbDashboardRoute: profile.dashboard_route,
        memberships,
        activeContext,
        intent,
      });
      navigate(destination, {
        replace: true,
        state: { preserveAuth: true },
      });
    })();
  }, [
    isAuthenticated,
    profile,
    navigate,
    returnTo,
    intent,
    enterSupplierPortal,
  ]);

  if (isLoading || resolvingSupplier) {
    return (
      <div className="container mx-auto flex items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-lg">
          <CardHeader className="space-y-1 text-center">
            <div className="flex flex-col items-center justify-center space-y-4">
              <Loader className="h-8 w-8 animate-spin text-primary" />
              <CardTitle className="text-2xl">Loading...</CardTitle>
              <CardDescription>
                Please wait while we load your profile
              </CardDescription>
            </div>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (isAuthenticated) {
    return (
      <div className="container mx-auto flex items-center justify-center min-h-screen p-4">
        <Card className="w-full max-w-lg">
          <CardHeader className="space-y-1 text-center">
            <div className="flex flex-col items-center justify-center space-y-4">
              <Loader className="h-8 w-8 animate-spin text-primary" />
              <CardTitle className="text-2xl">Redirecting...</CardTitle>
              <CardDescription>
                Please wait while we redirect you to your dashboard
              </CardDescription>
            </div>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto flex items-center justify-center min-h-screen p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="space-y-1 text-left">
          <CardTitle className="text-2xl font-bold text-left">Login (V2)</CardTitle>
          <CardDescription className="text-left">
            Enter your email to get started
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginFormV2 />
        </CardContent>
        <CardFooter className="flex flex-col items-start space-y-2">
          <div className="text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to="/signup" className="text-primary hover:underline">
              Sign up
            </Link>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};

export default LoginV2;
