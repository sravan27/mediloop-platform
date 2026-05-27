import { useNavigate } from "react-router-dom";
import { ArrowLeft, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccessDeniedPage } from "@/components/routing/AccessDeniedPage";

/**
 * Authenticated users who lack permission for a route (e.g. `RequireRoleGuard`).
 * For sensitive patient / prescription / tenant resources, prefer a generic **404**
 * (`NotFound`) so existence is not revealed to unauthorized callers.
 */
const UnauthorizedPage = () => {
  const navigate = useNavigate();

  return (
    <AccessDeniedPage
      title="Access Denied"
      description={
        <>
          You don&apos;t have permission to access this page. Please contact an
          administrator if you believe this is an error.
        </>
      }
      actions={
        <>
          <Button
            type="button"
            variant="outline"
            className="border-slate-300 bg-white"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Go Back
          </Button>
          <Button
            type="button"
            className="bg-emerald-700 text-white hover:bg-emerald-800"
            onClick={() => navigate("/")}
          >
            <Home className="mr-2 h-4 w-4" />
            Return to Home
          </Button>
        </>
      }
    />
  );
};

export default UnauthorizedPage;
