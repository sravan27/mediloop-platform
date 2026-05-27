import { Handshake, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccessDeniedPage } from "@/components/routing/AccessDeniedPage";
import { getWebsiteHomeUrl } from "@/lib/websiteHomeUrl";

/** Supplier portal entry without an active supplier tenant membership. */
export default function SupplierAccessDeniedPage() {
  const websiteHomeUrl = getWebsiteHomeUrl();
  const applyUrl = `${websiteHomeUrl}#/become-partner/apply`;

  return (
    <AccessDeniedPage
      testId="supplier-access-denied"
      title="Supplier access not active"
      description={
        <>
          Your Mediloop account is signed in, but it is not linked to an approved
          supplier workspace yet. Supplier portal access requires an active
          supplier membership — we do not use your doctor, patient, or pharmacy
          session for this area.
        </>
      }
      actions={
        <>
          <Button
            asChild
            className="bg-emerald-700 text-white hover:bg-emerald-800"
          >
            <a href={applyUrl}>
              <Handshake className="mr-2 h-4 w-4" />
              Apply to become a supplier
            </a>
          </Button>
          <Button asChild variant="outline" className="border-slate-300 bg-white">
            <a href={websiteHomeUrl}>
              <Home className="mr-2 h-4 w-4" />
              Back to home
            </a>
          </Button>
        </>
      }
    />
  );
}
