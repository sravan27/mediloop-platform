import { Link } from "react-router-dom";
import { Handshake, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/hooks/auth/useAuth";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import { getWebsiteHomeUrl } from "@/lib/websiteHomeUrl";

export default function SupplierAccessDeniedPage() {
  const { profile } = useAuth();
  const dashboardPath = getDashboardRouteByRole(
    profile?.role,
    profile?.dashboard_route,
  );
  const applyUrl = `${getWebsiteHomeUrl()}#/become-partner/apply`;

  return (
    <div className="container mx-auto flex min-h-[60vh] max-w-lg items-center justify-center py-10">
      <Card className="w-full" data-testid="supplier-access-denied">
        <CardHeader>
          <CardTitle>Supplier access not active</CardTitle>
          <CardDescription>
            Your Mediloop account is signed in, but it is not linked to an
            approved supplier workspace yet. Supplier portal access requires an
            active supplier membership — we do not use your doctor, patient, or
            pharmacy session for this area.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="default">
            <a href={applyUrl}>
              <Handshake className="mr-2 h-4 w-4" />
              Apply to become a supplier
            </a>
          </Button>
          <Button asChild variant="outline">
            <Link to={dashboardPath}>
              <LayoutDashboard className="mr-2 h-4 w-4" />
              Return to dashboard
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
